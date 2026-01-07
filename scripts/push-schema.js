#!/usr/bin/env node

/**
 * Push schema to database with automatic confirmation
 */

const { spawn } = require('child_process');

const child = spawn('npm', ['run', 'db:push'], {
  stdio: ['pipe', 'inherit', 'inherit']
});

// Wait a bit for the prompt to appear, then send 'yes'
setTimeout(() => {
  child.stdin.write('\n'); // Move down to select "Yes"
  child.stdin.write('\n'); // Confirm
  child.stdin.end();
}, 3000);

child.on('close', (code) => {
  process.exit(code);
});
