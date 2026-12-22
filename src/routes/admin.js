
import { Router } from 'express';
import { z } from 'zod';
import { getClient, query } from '../config/database.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth, requireAdmin);

// PRODUCT VALIDATION
const productSchema = z.object({
  name: z.string().trim().min(2).max(200),
  description: z.string().max(5000).optional().default(''),
  price: z.number().positive(),
  comparePrice: z.number().positive().nullable().optional(),
  stock: z.number().int().min(0),
  categoryId: z.string().uuid().nullable().optional(),
  imageUrl: z.string().url().nullable().optional()
});

// DASHBOARD
router.get('/dashboard', async (req, res, next) => {
  try {
    const result = await query(`
      SELECT
        (SELECT COUNT(*) FROM users
         WHERE role = 'customer') AS customers,

        (SELECT COUNT(*) FROM products
         WHERE is_active = TRUE) AS products,

        (SELECT COUNT(*) FROM orders) AS orders,

        (SELECT COALESCE(SUM(total_amount), 0)
         FROM orders
         WHERE payment_status = 'paid'
           AND order_status != 'cancelled') AS revenue,

        (SELECT COUNT(*) FROM orders
         WHERE order_status = 'pending') AS pending_orders
    `);

    res.json({
      success: true,
      dashboard: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
});

// GET ALL PRODUCTS
router.get('/products', async (req, res, next) => {
  try {
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const limit = Math.min(50, Math.max(1, Math.floor(Number(req.query.limit) || 20)));
    const offset = (page - 1) * limit;

    const countResult = await query(
      'SELECT COUNT(*)::int AS total FROM products'
    );

    const result = await query(
      `SELECT *
       FROM products
       ORDER BY created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    const total = countResult.rows[0].total;

    res.json({
      success: true,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      },
      products: result.rows
    });
  } catch (error) {
    next(error);
  }
});

// ADD PRODUCT
router.post('/products', async (req, res, next) => {
  try {
    const parsed = productSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid product information',
        errors: parsed.error.issues
      });
    }

    const p = parsed.data;

    const result = await query(
      `INSERT INTO products
       (name, description, price, compare_price, stock,
        category_id, image_url, is_active)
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
      message: 'Product added successfully',
      product: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
});

// UPDATE PRODUCT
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
      message: 'Product updated successfully',
      product: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
});

// SOFT DELETE PRODUCT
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
       SET is_active = FALSE,
           updated_at = NOW()
       WHERE id = $1 AND is_active = TRUE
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

// GET ALL ORDERS
router.get('/orders', async (req, res, next) => {
  try {
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const limit = Math.min(50, Math.max(1, Math.floor(Number(req.query.limit) || 20)));
    const offset = (page - 1) * limit;

    const countResult = await query(
      'SELECT COUNT(*)::int AS total FROM orders'
    );

    const result = await query(
      `SELECT
         o.*,
         u.name AS customer_name,
         u.email AS customer_email,
         u.phone AS customer_phone
       FROM orders o
       JOIN users u ON u.id = o.user_id
       ORDER BY o.created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    const total = countResult.rows[0].total;

    res.json({
      success: true,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      },
      orders: result.rows
    });
  } catch (error) {
    next(error);
  }
});

// UPDATE ORDER STATUS
router.patch('/orders/:id/status', async (req, res, next) => {
  let client;
  let transactionStarted = false;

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

    client = await getClient();

    await client.query('BEGIN');
    transactionStarted = true;

    const orderResult = await client.query(
      `SELECT id, order_status
       FROM orders
       WHERE id = $1
       FOR UPDATE`,
      [id.data]
    );

    if (!orderResult.rows.length) {
      const error = new Error('Order not found');
      error.status = 404;
      throw error;
    }

    const oldStatus = orderResult.rows[0].order_status;
    const newStatus = status.data;

    if (oldStatus === 'cancelled' && newStatus !== 'cancelled') {
      const error = new Error(
        'Cancelled orders cannot be reopened'
      );
      error.status = 400;
      throw error;
    }

    if (oldStatus === 'delivered' && newStatus !== 'delivered') {
      const error = new Error(
        'Delivered orders cannot be changed'
      );
      error.status = 400;
      throw error;
    }

    // RESTORE STOCK ONLY ON FIRST CANCELLATION
    if (oldStatus !== 'cancelled' && newStatus === 'cancelled') {
      const itemsResult = await client.query(
        `SELECT product_id, quantity
         FROM order_items
         WHERE order_id = $1
         ORDER BY product_id`,
        [id.data]
      );

      for (const item of itemsResult.rows) {
        if (!item.product_id) continue;

        await client.query(
          `UPDATE products
           SET stock = stock + $1,
               updated_at = NOW()
           WHERE id = $2`,
          [item.quantity, item.product_id]
        );
      }
    }

    const result = await client.query(
      `UPDATE orders
       SET order_status = $1
       WHERE id = $2
       RETURNING id, order_status`,
      [newStatus, id.data]
    );

    await client.query('COMMIT');
    transactionStarted = false;

    res.json({
      success: true,
      message: 'Order status updated successfully',
      order: result.rows[0]
    });

  } catch (error) {
    if (client && transactionStarted) {
      await client.query('ROLLBACK').catch(() => {});
    }

    next(error);

  } finally {
    client?.release();
  }
});

// GET ALL CUSTOMERS
router.get('/customers', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT id, name, email, phone, created_at
       FROM users
       WHERE role = 'customer'
       ORDER BY created_at DESC
       LIMIT 100`
    );

    res.json({
      success: true,
      count: result.rows.length,
      customers: result.rows
    });
  } catch (error) {
    next(error);
  }
});

export default router;
