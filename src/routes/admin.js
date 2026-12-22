import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/database.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireAdmin);

const productSchema = z.object({
  name: z.string().trim().min(2).max(200),
  description: z.string().max(5000).optional().default(''),
  price: z.number().positive(),
  comparePrice: z.number().positive().nullable().optional(),
  stock: z.number().int().min(0),
  categoryId: z.string().uuid().nullable().optional(),
  imageUrl: z.string().url().nullable().optional()
});

router.get('/dashboard', async (req, res, next) => {
  try {
    const result = await query(`
      SELECT
        (SELECT COUNT(*) FROM users WHERE role = 'customer') AS customers,
        (SELECT COUNT(*) FROM products) AS products,
        (SELECT COUNT(*) FROM orders) AS orders,
        (SELECT COALESCE(SUM(total_amount), 0)
         FROM orders WHERE payment_status = 'paid') AS revenue
    `);

    res.json({
      success: true,
      dashboard: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
});

router.post('/products', async (req, res, next) => {
  try {
    const parsed = productSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        errors: parsed.error.issues
      });
    }

    const p = parsed.data;

    const result = await query(
      `INSERT INTO products
       (name, description, price, compare_price,
        stock, category_id, image_url, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
       RETURNING *`,
      [
        p.name,
        p.description,
        p.price,
        p.comparePrice ?? null,
        p.stock,
        p.categoryId ?? null,
        p.imageUrl ?? null
      ]
    );

    res.status(201).json({
      success: true,
      product: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
});

router.put('/products/:id', async (req, res, next) => {
  try {
    const id = z.string().uuid().safeParse(req.params.id);
    const parsed = productSchema.safeParse(req.body);

    if (!id.success || !parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product information'
      });
    }

    const p = parsed.data;

    const result = await query(
      `UPDATE products SET
        name = $1,
        description = $2,
        price = $3,
        compare_price = $4,
        stock = $5,
        category_id = $6,
        image_url = $7,
        updated_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [
        p.name,
        p.description,
        p.price,
        p.comparePrice ?? null,
        p.stock,
        p.categoryId ?? null,
        p.imageUrl ?? null,
        id.data
      ]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    res.json({
      success: true,
      product: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    const id = z.string().uuid().safeParse(req.params.id);

    if (!id.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product ID'
      });
    }

    const result = await query(
      `UPDATE products
       SET is_active = FALSE, updated_at = NOW()
       WHERE id = $1
       RETURNING id`,
      [id.data]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    res.json({
      success: true,
      message: 'Product deactivated successfully'
    });
  } catch (error) {
    next(error);
  }
});

router.get('/orders', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT o.*, u.name AS customer_name, u.phone
       FROM orders o
       JOIN users u ON u.id = o.user_id
       ORDER BY o.created_at DESC
       LIMIT 100`
    );

    res.json({
      success: true,
      orders: result.rows
    });
  } catch (error) {
    next(error);
  }
});

router.patch('/orders/:id/status', async (req, res, next) => {
  try {
    const id = z.string().uuid().safeParse(req.params.id);
    const status = z.enum([
      'pending',
      'confirmed',
      'processing',
      'shipped',
      'delivered',
      'cancelled'
    ]).safeParse(req.body.status);

    if (!id.success || !status.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order ID or status'
      });
    }

    const result = await query(
      `UPDATE orders
       SET order_status = $1
       WHERE id = $2
       RETURNING id, order_status`,
      [status.data, id.data]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    res.json({
      success: true,
      order: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
});

export default router;
