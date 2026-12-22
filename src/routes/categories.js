
import { Router } from 'express';
import { query } from '../config/database.js';

const router = Router();

// Get all active categories
router.get('/', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT id, name, slug, description, image_url
       FROM categories
       WHERE is_active = TRUE
       ORDER BY name ASC`
    );

    res.json({
      success: true,
      count: result.rows.length,
      categories: result.rows
    });
  } catch (error) {
    next(error);
  }
});

export default router;
