/**
 * Worker Process Entry Point
 *
 * This file starts all BullMQ workers to process background jobs.
 * Run this as a separate process: npm run workers
 *
 * Includes HTTP health endpoint for Cloud Run health checks (port 8080)
 */

import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

import { createServer } from 'http';
import { visionWorker, itemWorker } from './lib/queue/workers';

console.log('🚀 Starting BullMQ workers...');
console.log('✓ Vision worker started');
console.log('✓ Item worker started');

// Health check HTTP server for Cloud Run
const HEALTH_PORT = parseInt(process.env.HEALTH_PORT || '8080', 10);
let isShuttingDown = false;

const healthServer = createServer((req, res) => {
  if (req.url === '/health' && req.method === 'GET') {
    if (isShuttingDown) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'shutting_down' }));
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'healthy',
          workers: ['vision', 'item'],
          uptime: process.uptime(),
        })
      );
    }
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

healthServer.listen(HEALTH_PORT, () => {
  console.log(`✓ Health endpoint listening on port ${HEALTH_PORT}`);
  console.log('\nWorkers are running. Press Ctrl+C to stop.');
});

// Graceful shutdown
const gracefulShutdown = async () => {
  console.log('\n⏳ Shutting down workers...');
  isShuttingDown = true;

  // Close health server first
  healthServer.close();

  // Close workers
  await Promise.all([visionWorker.close(), itemWorker.close()]);

  console.log('✓ Workers shut down successfully');
  process.exit(0);
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);
