
import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Client } = pg;

const currentDir = path.dirname(fileURLToPath(import.meta.url));

async function runMigration() {
  if (!process.env.DATABASE_URL) {
    console.error('Migration failed: DATABASE_URL is missing');
    process.exitCode = 1;
    return;
  }

  const client = new Client({
    connectionString: process.env.DATABASE_URL,

    ssl: process.env.NODE_ENV === 'production'
      ? { rejectUnauthorized: false }
      : false,

    connectionTimeoutMillis: 15000
  });

  let connected = false;
  let transactionStarted = false;

  try {
    // READ SQL FILES
    const schema = await fs.readFile(
      path.join(currentDir, 'schema.sql'),
      'utf8'
    );

    const seed = await fs.readFile(
      path.join(currentDir, 'seed.sql'),
      'utf8'
    );

    // CONNECT DATABASE
    await client.connect();
    connected = true;

    console.log('Database connected successfully');

    // START TRANSACTION
    await client.query('BEGIN');
    transactionStarted = true;

    // PREVENT SIMULTANEOUS MIGRATIONS
    await client.query(
      'SELECT pg_advisory_xact_lock($1)',
      [7262026]
    );

    // RUN SCHEMA
    await client.query(schema);

    console.log('Database schema processed successfully');

    // INSERT SAMPLE DATA
    await client.query(seed);

    console.log('Sample data processed successfully');

    // COMMIT TRANSACTION
    await client.query('COMMIT');
    transactionStarted = false;

    console.log('================================');
    console.log('Migration completed successfully');
    console.log('Rajshahi-Mart database is ready');
    console.log('================================');

  } catch (error) {
    if (connected && transactionStarted) {
      await client.query('ROLLBACK').catch(() => {});
      transactionStarted = false;
    }

    console.error('================================');
    console.error('Migration failed');
    console.error(error.message);
    console.error('================================');

    process.exitCode = 1;

  } finally {
    if (connected) {
      try {
        await client.end();
        console.log('Database connection closed');
      } catch (error) {
        console.error('Database closing error:', error.message);
        process.exitCode = 1;
      }
    }
  }
}

runMigration();
