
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

// CREATE ORDER
router.post('/', async (req, res, next) => {
  const parsed = orderSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: 'Invalid order information',
      errors: parsed.error.issues
    });
  }

  let client;
  let transactionStarted = false;

  try {
    client = await getClient();

    const { items, address, paymentMethod } = parsed.data;

    await client.query('BEGIN');
    transactionStarted = true;

    // COMBINE DUPLICATE PRODUCTS
    const quantities = new Map();

    for (const item of items) {
      const oldQuantity = quantities.get(item.productId) || 0;
      const newQuantity = oldQuantity + item.quantity;

      if (newQuantity > 100) {
        return res.status(400).json({
          success: false,
          message: 'Maximum quantity per product is 100'
        });
      }

      quantities.set(item.productId, newQuantity);
    }

    const productIds = [...quantities.keys()];

    // LOCK PRODUCTS AND CHECK STOCK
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
      return res.status(400).json({
        success: false,
        message: 'One or more products are unavailable'
      });
    }

    let totalCents = 0n;
    const orderItems = [];

    // VALIDATE STOCK AND CALCULATE TOTAL
    for (const product of productsResult.rows) {
      const quantity = quantities.get(product.id);
      const stock = Number(product.stock);

      if (!Number.isSafeInteger(stock) || stock < quantity) {
        return res.status(400).json({
          success: false,
          message: `${product.name} has insufficient stock`
        });
      }

      const price = String(product.price);
      const [whole, fraction = ''] = price.split('.');

      if (!/^\d+$/.test(whole) || !/^\d{1,2}$/.test(fraction)) {
        throw new Error('Invalid product price in database');
      }

      const priceInCents =
        BigInt(whole) * 100n +
        BigInt((fraction + '00').slice(0, 2));

      totalCents += priceInCents * BigInt(quantity);

      orderItems.push({
        productId: product.id,
        quantity,
        price
      });
    }

    // PREVENT INVALID TOTAL
    if (totalCents <= 0n) {
      return res.status(400).json({
        success: false,
        message: 'Invalid order total'
      });
    }

    const total = `${totalCents / 100n}.${String(
      totalCents % 100n
    ).padStart(2, '0')}`;

    // CREATE ORDER
    const orderResult = await client.query(
      `INSERT INTO orders
       (
         user_id,
         total_amount,
         shipping_address,
         payment_method,
         payment_status,
         order_status
       )
       VALUES ($1, $2, $3, $4, 'pending', 'pending')
       RETURNING
         id,
         total_amount,
         payment_method,
         payment_status,
         order_status,
         created_at`,
      [
        req.user.id,
        total,
        address,
        paymentMethod
      ]
    );

    const order = orderResult.rows[0];

    // SAVE ORDER ITEMS AND UPDATE STOCK
    for (const item of orderItems) {
      await client.query(
        `INSERT INTO order_items
         (
           order_id,
           product_id,
           quantity,
           unit_price
         )
         VALUES ($1, $2, $3, $4)`,
        [
          order.id,
          item.productId,
          item.quantity,
          item.price
        ]
      );

      const stockResult = await client.query(
        `UPDATE products
         SET stock = stock - $1,
             updated_at = NOW()
         WHERE id = $2
           AND stock >= $1`,
        [
          item.quantity,
          item.productId
        ]
      );

      if (stockResult.rowCount !== 1) {
        throw new Error('Product stock update failed');
      }
    }

    await client.query('COMMIT');
    transactionStarted = false;

    res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      order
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

// CUSTOMER ORDER HISTORY
router.get('/my-orders', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT
         id,
         total_amount,
         payment_method,
         payment_status,
         order_status,
         created_at
       FROM orders
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    res.json({
      success: true,
      count: result.rows.length,
      orders: result.rows
    });

  } catch (error) {
    next(error);
  }
});

// SINGLE ORDER DETAILS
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
         o.id,
         o.total_amount,
         o.shipping_address,
         o.payment_method,
         o.payment_status,
         o.order_status,
         o.created_at,

         COALESCE(
           json_agg(
             json_build_object(
               'productId', oi.product_id,
               'productName', COALESCE(p.name, 'Deleted Product'),
               'quantity', oi.quantity,
               'price', oi.unit_price
             )
           ) FILTER (WHERE oi.id IS NOT NULL),
           '[]'::json
         ) AS items

       FROM orders o

       LEFT JOIN order_items oi
         ON oi.order_id = o.id

       LEFT JOIN products p
         ON p.id = oi.product_id

       WHERE o.id = $1
         AND o.user_id = $2

       GROUP BY o.id`,
      [
        parsed.data,
        req.user.id
      ]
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
