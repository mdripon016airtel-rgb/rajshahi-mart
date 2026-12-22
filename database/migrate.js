import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Client } = pg;

const currentDir = path.dirname(fileURLToPath(import.meta.url));

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production'
    ? { rejectUnauthorized: false }
    : false
});

async function runMigration() {
  try {
    if (!process.env.DATABASE_URL) {
      throw new Error('DATABASE_URL is missing');
    }

    await client.connect();

    console.log('Database connected');

    const schema = await fs.readFile(
      path.join(currentDir, 'schema.sql'),
      'utf8'
    );

    const seed = await fs.readFile(
      path.join(currentDir, 'seed.sql'),
      'utf8'
    );

    await client.query('BEGIN');

    await client.query(schema);
    console.log('Database schema created');

    await client.query(seed);
    console.log('Sample data inserted');

    await client.query('COMMIT');

    console.log('Migration completed successfully');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {}

    console.error('Migration failed:', error.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

runMigration();
