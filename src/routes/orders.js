import { Router } from 'express';
import { z } from 'zod';
import { getClient, query } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const orderSchema = z.object({
  items: z.array(
    z.object({
      productId: z.string().uuid(),
      quantity: z.number().int().min(1).max(100)
    })
  ).min(1).max(30),

  address: z.string().trim().min(10).max(500),

  paymentMethod: z.enum(['cod', 'bkash', 'nagad'])
});

router.use(requireAuth);

router.post('/', async (req, res, next) => {
  const parsed = orderSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: 'Invalid order information',
      errors: parsed.error.issues
    });
  }

  const client = await getClient();

  try {
    const { items, address, paymentMethod } = parsed.data;

    await client.query('BEGIN');

    const quantities = new Map();

    for (const item of items) {
      quantities.set(
        item.productId,
        (quantities.get(item.productId) || 0) + item.quantity
      );
    }

    const productIds = [...quantities.keys()];

    const productsResult = await client.query(
      `SELECT id, name, price, stock
       FROM products
       WHERE id = ANY($1::uuid[])
         AND is_active = TRUE
       ORDER BY id
       FOR UPDATE`,
      [productIds]
    );

    if (productsResult.rows.length !== productIds.length) {
      await client.query('ROLLBACK');

      return res.status(400).json({
        success: false,
        message: 'One or more products are unavailable'
      });
    }

    let total = 0;
    const orderItems = [];

    for (const product of productsResult.rows) {
      const quantity = quantities.get(product.id);
      const price = Number(product.price);

      if (product.stock < quantity) {
        await client.query('ROLLBACK');

        return res.status(400).json({
          success: false,
          message: `${product.name} is out of stock`
        });
      }

      total += price * quantity;

      orderItems.push({
        productId: product.id,
        quantity,
        price
      });
    }

    const orderResult = await client.query(
      `INSERT INTO orders
       (user_id, total_amount, shipping_address,
        payment_method, payment_status, order_status)
       VALUES ($1, $2, $3, $4, 'pending', 'pending')
       RETURNING id, total_amount, order_status, payment_status`,
      [req.user.id, total, address, paymentMethod]
    );

    const order = orderResult.rows[0];

    for (const item of orderItems) {
      await client.query(
        `INSERT INTO order_items
         (order_id, product_id, quantity, unit_price)
         VALUES ($1, $2, $3, $4)`,
        [order.id, item.productId, item.quantity, item.price]
      );

      await client.query(
        `UPDATE products
         SET stock = stock - $1
         WHERE id = $2`,
        [item.quantity, item.productId]
      );
    }

    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      order
    });

  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
});

router.get('/my-orders', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT id, total_amount, payment_method,
              payment_status, order_status, created_at
       FROM orders
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    res.json({
      success: true,
      orders: result.rows
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const parsed = z.string().uuid().safeParse(req.params.id);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order ID'
      });
    }

    const result = await query(
      `SELECT
         o.id, o.total_amount, o.shipping_address,
         o.payment_method, o.payment_status,
         o.order_status, o.created_at,
         COALESCE(
           json_agg(
             json_build_object(
               'productId', oi.product_id,
               'productName', p.name,
               'quantity', oi.quantity,
               'price', oi.unit_price
             )
           ) FILTER (WHERE oi.id IS NOT NULL),
           '[]'
         ) AS items
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       LEFT JOIN products p ON p.id = oi.product_id
       WHERE o.id = $1 AND o.user_id = $2
       GROUP BY o.id`,
      [parsed.data, req.user.id]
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
