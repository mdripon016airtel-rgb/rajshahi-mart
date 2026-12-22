import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import categoryRoutes from './routes/categories.js';
import { checkDatabase } from './config/database.js';

import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import orderRoutes from './routes/orders.js';
import adminRoutes from './routes/admin.js';

import { errorHandler, notFound } from './middleware/errors.js';

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

app.disable('x-powered-by');

app.use(helmet({
  contentSecurityPolicy: false
}));

app.use(cors({
  origin: process.env.APP_BASE_URL || false,
  credentials: true
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  standardHeaders: 'draft-8',
  legacyHeaders: false
}));

app.use(express.static(path.join(rootDir, 'public')));

app.get('/api/health', async (req, res) => {
  try {
    await checkDatabase();

    res.status(200).json({
      success: true,
      server: 'online',
      database: 'connected',
      message: 'Rajshahi-Mart is healthy'
    });

  } catch (error) {
    console.error('Health check failed:', error.message);

    res.status(503).json({
      success: false,
      server: 'online',
      database: 'disconnected',
      message: 'Database connection failed'
    });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
