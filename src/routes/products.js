
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../config/database.js';

const router = Router();

// GET ALL PRODUCTS WITH SEARCH, CATEGORY FILTER AND PAGINATION
router.get('/', async (req, res, next) => {
  try {
    const requestedPage = Number(req.query.page) || 1;
    const requestedLimit = Number(req.query.limit) || 12;

    const page = Math.min(
      1000000,
      Math.max(1, Math.floor(requestedPage))
    );

    const limit = Math.min(
      50,
      Math.max(1, Math.floor(requestedLimit))
    );

    const offset = (page - 1) * limit;

    const search = String(req.query.search || '')
      .trim()
      .slice(0, 100);

    const category = String(req.query.category || '').trim();

    // COUNT TOTAL PRODUCTS
    const countResult = await query(
      `SELECT COUNT(*)::int AS total
       FROM products p
       WHERE p.is_active = TRUE
         AND ($1 = '' OR p.name ILIKE '%' || $1 || '%')
         AND ($2 = '' OR p.category_id::text = $2)`,
      [search, category]
    );

    const totalProducts = countResult.rows[0].total;
    const totalPages = Math.ceil(totalProducts / limit);

    // GET PRODUCTS
    const result = await query(
      `SELECT
         p.id,
         p.name,
         p.slug,
         p.description,
         p.price,
         p.compare_price,
         p.stock,
         p.image_url,
         p.category_id,
         p.created_at
       FROM products p
       WHERE p.is_active = TRUE
         AND ($1 = '' OR p.name ILIKE '%' || $1 || '%')
         AND ($2 = '' OR p.category_id::text = $2)
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT $3 OFFSET $4`,
      [search, category, limit, offset]
    );

    res.json({
      success: true,

      pagination: {
        page,
        limit,
        totalProducts,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1
      },

      products: result.rows
    });

  } catch (error) {
    next(error);
  }
});

// GET SINGLE PRODUCT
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
      `SELECT
         id,
         name,
         slug,
         description,
         price,
         compare_price,
         stock,
         image_url,
         category_id
       FROM products
       WHERE id = $1
         AND is_active = TRUE`,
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
