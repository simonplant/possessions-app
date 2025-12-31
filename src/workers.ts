/**
 * Worker Process Entry Point
 *
 * This file starts all BullMQ workers to process background jobs.
 * Run this as a separate process: npm run workers
 */

import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

import { visionWorker, itemWorker, exportWorker } from './lib/queue/workers';

console.log('🚀 Starting BullMQ workers...');
console.log('✓ Vision worker started');
console.log('✓ Item worker started');
console.log('✓ Export worker started');
console.log('\nWorkers are running. Press Ctrl+C to stop.');

// Graceful shutdown
const gracefulShutdown = async () => {
  console.log('\n⏳ Shutting down workers...');

  await Promise.all([
    visionWorker.close(),
    itemWorker.close(),
    exportWorker.close(),
  ]);

  console.log('✓ Workers shut down successfully');
  process.exit(0);
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);
