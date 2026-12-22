
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// VALIDATION
const passwordSchema = z.string()
  .min(8)
  .refine(
    (value) => Buffer.byteLength(value, 'utf8') <= 72,
    'Password must not exceed 72 bytes'
  );

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),

  email: z.string()
    .trim()
    .email()
    .max(150)
    .transform(value => value.toLowerCase()),

  phone: z.string().trim().min(10).max(20),

  password: passwordSchema
});

const loginSchema = z.object({
  email: z.string()
    .trim()
    .email()
    .max(150)
    .transform(value => value.toLowerCase()),

  password: passwordSchema
});

// CREATE JWT TOKEN

function createToken(user) {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters');
  }

  return jwt.sign(



    {
      id: user.id,
      email: user.email,
      role: user.role
    },
    process.env.JWT_SECRET,
    {
      expiresIn: '7d',
      algorithm: 'HS256'
    }
  );
}

// USER REGISTRATION
router.post('/register', async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid registration information',
        errors: parsed.error.issues
      });
    }

    const { name, email, phone, password } = parsed.data;

    // CHECK EXISTING EMAIL
    const existing = await query(
      'SELECT id FROM users WHERE email = $1',
      [email]
    );

    if (existing.rows.length) {
      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      });
    }

    // HASH PASSWORD
    const passwordHash = await bcrypt.hash(password, 12);

    // CREATE CUSTOMER
    const result = await query(
      `INSERT INTO users
       (name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, $4, 'customer')
       RETURNING id, name, email, phone, role`,
      [
        name,
        email,
        phone,
        passwordHash
      ]
    );

    const user = result.rows[0];

    res.status(201).json({
      success: true,
      message: 'Registration successful',
      token: createToken(user),
      user
    });

  } catch (error) {
    // HANDLE DUPLICATE EMAIL RACE CONDITION
    if (error.code === '23505') {
      return res.status(409).json({
        success: false,
        message: 'Email already registered'
      });
    }

    next(error);
  }
});

// USER LOGIN
router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    const { email, password } = parsed.data;

    const result = await query(
      `SELECT
         id,
         name,
         email,
         phone,
         role,
         password_hash
       FROM users
       WHERE email = $1`,
      [email]
    );

    const user = result.rows[0];

    if (
      !user ||
      !(await bcrypt.compare(password, user.password_hash))
    ) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // REMOVE PASSWORD HASH
    const {
      password_hash,
      ...safeUser
    } = user;

    res.json({
      success: true,
      message: 'Login successful',
      token: createToken(user),
      user: safeUser
    });

  } catch (error) {
    next(error);
  }
});

// GET LOGGED-IN USER PROFILE
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const result = await query(
      `SELECT
         id,
         name,
         email,
         phone,
         role,
         created_at
       FROM users
       WHERE id = $1`,
      [req.user.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.json({
      success: true,
      user: result.rows[0]
    });

  } catch (error) {
    next(error);
  }
});

export default router;
