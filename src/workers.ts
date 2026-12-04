/**
 * Worker Process Entry Point
 *
 * This file starts all BullMQ workers to process background jobs.
 * Run this as a separate process: npm run workers
 * Health endpoint: GET /health on HEALTH_PORT (default 8080)
 */

import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

import { createServer } from 'http';
import { visionWorker, itemWorker, photoWorker } from './lib/queue/workers';

const workers = { vision: visionWorker, item: itemWorker, photo: photoWorker };

console.log('🚀 Starting BullMQ workers...');
for (const name of Object.keys(workers)) console.log(`✓ ${name} worker started`);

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
          workers: Object.keys(workers),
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
  await Promise.all(Object.values(workers).map((w) => w.close()));

  console.log('✓ Workers shut down successfully');
  process.exit(0);
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);
