import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/database.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));
    const offset = (page - 1) * limit;

    const search = String(req.query.search || '').trim();
    const category = String(req.query.category || '').trim();

    const result = await query(
      `SELECT
         p.id, p.name, p.slug, p.description,
         p.price, p.compare_price, p.stock,
         p.image_url, p.category_id, p.created_at
       FROM products p
       WHERE p.is_active = TRUE
         AND ($1 = '' OR p.name ILIKE '%' || $1 || '%')
         AND ($2 = '' OR p.category_id::text = $2)
       ORDER BY p.created_at DESC
       LIMIT $3 OFFSET $4`,
      [search, category, limit, offset]
    );

    res.json({
      success: true,
      page,
      limit,
      products: result.rows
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
        message: 'Invalid product ID'
      });
    }

    const result = await query(
      `SELECT id, name, slug, description, price,
              compare_price, stock, image_url, category_id
       FROM products
       WHERE id = $1 AND is_active = TRUE`,
      [parsed.data]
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

export default router;
