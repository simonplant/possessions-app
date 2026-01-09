/**
 * Icon Generator Script
 *
 * Generates PNG icons for PWA manifest from a base design.
 * Run with: npx tsx scripts/generate-icons.ts
 *
 * This creates simple placeholder icons. In production, replace with properly designed icons.
 */

import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';

const outputDir = path.join(__dirname, '../public/icons');

// Icon sizes needed for PWA
const sizes = [
  { name: 'icon-192.png', size: 192 },
  { name: 'icon-512.png', size: 512 },
  { name: 'icon-maskable-192.png', size: 192, maskable: true },
  { name: 'icon-maskable-512.png', size: 512, maskable: true },
  { name: 'apple-touch-icon.png', size: 180 },
];

// CRC32 calculation for PNG
function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c;
  }
  for (let i = 0; i < data.length; i++) {
    crc = table[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crcData = Buffer.concat([typeBuffer, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcData));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function createPNG(size: number, maskable: boolean = false): Buffer {
  // PNG signature
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  // IHDR chunk (image header)
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(size, 0); // width
  ihdrData.writeUInt32BE(size, 4); // height
  ihdrData.writeUInt8(8, 8); // bit depth
  ihdrData.writeUInt8(2, 9); // color type (RGB)
  ihdrData.writeUInt8(0, 10); // compression
  ihdrData.writeUInt8(0, 11); // filter
  ihdrData.writeUInt8(0, 12); // interlace
  const ihdr = createChunk('IHDR', ihdrData);

  // Create image data - blue background with white "P"
  const scanlineWidth = size * 3 + 1; // RGB + filter byte
  const rawData = Buffer.alloc(size * scanlineWidth);

  // Theme color: #3b82f6 (blue)
  const bgR = 0x3b,
    bgG = 0x82,
    bgB = 0xf6;
  const fgR = 0xff,
    fgG = 0xff,
    fgB = 0xff;

  // For maskable icons, add safe zone padding (10% on each side)
  const padding = maskable ? 0.1 : 0;

  for (let y = 0; y < size; y++) {
    const rowOffset = y * scanlineWidth;
    rawData[rowOffset] = 0; // filter type: none

    for (let x = 0; x < size; x++) {
      const pixelOffset = rowOffset + 1 + x * 3;

      // Adjust coordinates for safe zone
      const relX = (x / size - padding) / (1 - 2 * padding);
      const relY = (y / size - padding) / (1 - 2 * padding);

      let isP = false;

      // Only draw P inside the content area
      if (relX >= 0 && relX <= 1 && relY >= 0 && relY <= 1) {
        // P stem (left vertical bar): x: 0.25-0.35, y: 0.2-0.8
        if (relX >= 0.25 && relX <= 0.35 && relY >= 0.2 && relY <= 0.8) {
          isP = true;
        }
        // P top bar: x: 0.25-0.65, y: 0.2-0.3
        if (relX >= 0.25 && relX <= 0.65 && relY >= 0.2 && relY <= 0.3) {
          isP = true;
        }
        // P middle bar: x: 0.25-0.65, y: 0.45-0.55
        if (relX >= 0.25 && relX <= 0.65 && relY >= 0.45 && relY <= 0.55) {
          isP = true;
        }
        // P right curve (simplified as vertical bar): x: 0.55-0.65, y: 0.2-0.55
        if (relX >= 0.55 && relX <= 0.65 && relY >= 0.2 && relY <= 0.55) {
          isP = true;
        }
      }

      if (isP) {
        rawData[pixelOffset] = fgR;
        rawData[pixelOffset + 1] = fgG;
        rawData[pixelOffset + 2] = fgB;
      } else {
        rawData[pixelOffset] = bgR;
        rawData[pixelOffset + 1] = bgG;
        rawData[pixelOffset + 2] = bgB;
      }
    }
  }

  // Compress with zlib
  const compressed = zlib.deflateSync(rawData);

  const idat = createChunk('IDAT', compressed);

  // IEND chunk
  const iend = createChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([signature, ihdr, idat, iend]);
}

// Ensure output directory exists
if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

// Generate icons
for (const icon of sizes) {
  const filepath = path.join(outputDir, icon.name);
  const png = createPNG(icon.size, icon.maskable);
  fs.writeFileSync(filepath, png);
  console.log(`Generated: ${icon.name} (${icon.size}x${icon.size})`);
}

console.log('\nAll icons generated successfully!');
console.log('\nTo regenerate icons, run: npx tsx scripts/generate-icons.ts');
