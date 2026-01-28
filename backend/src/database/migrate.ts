import fs from 'fs';
import path from 'path';
import pool from './db';
import { logger } from '../utils/logger';
import dotenv from 'dotenv';

dotenv.config();

async function migrate() {
  try {
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf-8');

    logger.info('Running database migrations...');
    await pool.query(schema);
    logger.info('Database migrations completed successfully');

    process.exit(0);
  } catch (error) {
    logger.error('Migration failed', error);
    process.exit(1);
  }
}

migrate();
