/**
 * Generate app icons for iOS and Android native builds
 *
 * This script generates PNG icons from the SVG source for all required sizes.
 * For production use, you would typically use a design tool like Figma or
 * a dedicated asset generation service.
 *
 * Requirements:
 * - sharp (npm install sharp --save-dev)
 *
 * Usage: npx tsx scripts/generate-native-icons.ts
 */

import { promises as fs } from 'fs';
import path from 'path';

interface IconSize {
  name: string;
  size: number;
  path: string;
}

// iOS icon sizes (requires all these for App Store)
const IOS_ICONS: IconSize[] = [
  // iPhone notification (iOS 7-14)
  { name: 'icon-20@2x', size: 40, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  { name: 'icon-20@3x', size: 60, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  // iPhone settings (iOS 7-14)
  { name: 'icon-29@2x', size: 58, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  { name: 'icon-29@3x', size: 87, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  // iPhone spotlight (iOS 7-14)
  { name: 'icon-40@2x', size: 80, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  { name: 'icon-40@3x', size: 120, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  // iPhone app (iOS 7-14)
  { name: 'icon-60@2x', size: 120, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  { name: 'icon-60@3x', size: 180, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  // iPad notifications (iOS 7-14)
  { name: 'icon-20', size: 20, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  // iPad settings (iOS 7-14)
  { name: 'icon-29', size: 29, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  // iPad spotlight (iOS 7-14)
  { name: 'icon-40', size: 40, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  // iPad app (iOS 7-14)
  { name: 'icon-76', size: 76, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  { name: 'icon-76@2x', size: 152, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  // iPad Pro (iOS 9-14)
  { name: 'icon-83.5@2x', size: 167, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
  // App Store
  { name: 'icon-1024', size: 1024, path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset' },
];

// Android icon sizes
const ANDROID_ICONS: IconSize[] = [
  // Launcher icons (standard)
  { name: 'ic_launcher', size: 48, path: 'android/app/src/main/res/mipmap-mdpi' },
  { name: 'ic_launcher', size: 72, path: 'android/app/src/main/res/mipmap-hdpi' },
  { name: 'ic_launcher', size: 96, path: 'android/app/src/main/res/mipmap-xhdpi' },
  { name: 'ic_launcher', size: 144, path: 'android/app/src/main/res/mipmap-xxhdpi' },
  { name: 'ic_launcher', size: 192, path: 'android/app/src/main/res/mipmap-xxxhdpi' },
  // Round icons (Android 7.1+)
  { name: 'ic_launcher_round', size: 48, path: 'android/app/src/main/res/mipmap-mdpi' },
  { name: 'ic_launcher_round', size: 72, path: 'android/app/src/main/res/mipmap-hdpi' },
  { name: 'ic_launcher_round', size: 96, path: 'android/app/src/main/res/mipmap-xhdpi' },
  { name: 'ic_launcher_round', size: 144, path: 'android/app/src/main/res/mipmap-xxhdpi' },
  { name: 'ic_launcher_round', size: 192, path: 'android/app/src/main/res/mipmap-xxxhdpi' },
  // Foreground icons for adaptive icons
  { name: 'ic_launcher_foreground', size: 108, path: 'android/app/src/main/res/mipmap-mdpi' },
  { name: 'ic_launcher_foreground', size: 162, path: 'android/app/src/main/res/mipmap-hdpi' },
  { name: 'ic_launcher_foreground', size: 216, path: 'android/app/src/main/res/mipmap-xhdpi' },
  { name: 'ic_launcher_foreground', size: 324, path: 'android/app/src/main/res/mipmap-xxhdpi' },
  { name: 'ic_launcher_foreground', size: 432, path: 'android/app/src/main/res/mipmap-xxxhdpi' },
];

async function ensureDir(dirPath: string): Promise<void> {
  try {
    await fs.mkdir(dirPath, { recursive: true });
  } catch {
    // Directory may already exist
  }
}

async function generateIcons(): Promise<void> {
  console.log('Generating native app icons...\n');

  // Check if sharp is available
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let sharpModule: any = null;
  try {
    sharpModule = await import('sharp');
  } catch {
    console.log('⚠️  Sharp is not installed. Generating placeholder icons.');
    console.log('   For production, install sharp: npm install sharp --save-dev');
    console.log('   Then re-run this script to generate proper PNG icons.\n');
  }

  const svgPath = path.join(process.cwd(), 'public/icons/icon.svg');
  let svgBuffer: Buffer | null = null;

  try {
    svgBuffer = await fs.readFile(svgPath);
  } catch {
    console.error('❌ Source SVG not found at:', svgPath);
    process.exit(1);
  }

  // Get sharp function if available
  const sharp = sharpModule?.default || sharpModule;

  // Generate iOS icons
  console.log('iOS Icons:');
  for (const icon of IOS_ICONS) {
    await ensureDir(icon.path);
    const outputPath = path.join(icon.path, `${icon.name}.png`);

    if (sharp) {
      await sharp(svgBuffer).resize(icon.size, icon.size).png().toFile(outputPath);
      console.log(`  ✓ ${icon.name}.png (${icon.size}x${icon.size})`);
    } else {
      // Create a placeholder file marker
      await fs.writeFile(
        outputPath + '.placeholder',
        `Placeholder for ${icon.size}x${icon.size} icon. Run with sharp installed to generate.`
      );
      console.log(`  ○ ${icon.name}.png (${icon.size}x${icon.size}) - placeholder`);
    }
  }

  // Generate Android icons
  console.log('\nAndroid Icons:');
  for (const icon of ANDROID_ICONS) {
    await ensureDir(icon.path);
    const outputPath = path.join(icon.path, `${icon.name}.png`);

    if (sharp) {
      await sharp(svgBuffer).resize(icon.size, icon.size).png().toFile(outputPath);
      console.log(`  ✓ ${icon.name}.png (${icon.size}x${icon.size})`);
    } else {
      await fs.writeFile(
        outputPath + '.placeholder',
        `Placeholder for ${icon.size}x${icon.size} icon. Run with sharp installed to generate.`
      );
      console.log(`  ○ ${icon.name}.png (${icon.size}x${icon.size}) - placeholder`);
    }
  }

  // Generate iOS Contents.json for asset catalog
  await generateIOSContentsJson();

  console.log('\n✓ Icon generation complete!');

  if (!sharpModule) {
    console.log('\nNext steps:');
    console.log('1. Install sharp: npm install sharp --save-dev');
    console.log('2. Re-run: npx tsx scripts/generate-native-icons.ts');
    console.log('   OR use Figma/design tool to export icons manually');
  }
}

async function generateIOSContentsJson(): Promise<void> {
  const contentsJson = {
    images: [
      { filename: 'icon-20@2x.png', idiom: 'iphone', scale: '2x', size: '20x20' },
      { filename: 'icon-20@3x.png', idiom: 'iphone', scale: '3x', size: '20x20' },
      { filename: 'icon-29@2x.png', idiom: 'iphone', scale: '2x', size: '29x29' },
      { filename: 'icon-29@3x.png', idiom: 'iphone', scale: '3x', size: '29x29' },
      { filename: 'icon-40@2x.png', idiom: 'iphone', scale: '2x', size: '40x40' },
      { filename: 'icon-40@3x.png', idiom: 'iphone', scale: '3x', size: '40x40' },
      { filename: 'icon-60@2x.png', idiom: 'iphone', scale: '2x', size: '60x60' },
      { filename: 'icon-60@3x.png', idiom: 'iphone', scale: '3x', size: '60x60' },
      { filename: 'icon-20.png', idiom: 'ipad', scale: '1x', size: '20x20' },
      { filename: 'icon-20@2x.png', idiom: 'ipad', scale: '2x', size: '20x20' },
      { filename: 'icon-29.png', idiom: 'ipad', scale: '1x', size: '29x29' },
      { filename: 'icon-29@2x.png', idiom: 'ipad', scale: '2x', size: '29x29' },
      { filename: 'icon-40.png', idiom: 'ipad', scale: '1x', size: '40x40' },
      { filename: 'icon-40@2x.png', idiom: 'ipad', scale: '2x', size: '40x40' },
      { filename: 'icon-76.png', idiom: 'ipad', scale: '1x', size: '76x76' },
      { filename: 'icon-76@2x.png', idiom: 'ipad', scale: '2x', size: '76x76' },
      { filename: 'icon-83.5@2x.png', idiom: 'ipad', scale: '2x', size: '83.5x83.5' },
      { filename: 'icon-1024.png', idiom: 'ios-marketing', scale: '1x', size: '1024x1024' },
    ],
    info: {
      author: 'xcode',
      version: 1,
    },
  };

  const outputDir = 'ios/App/App/Assets.xcassets/AppIcon.appiconset';
  await ensureDir(outputDir);
  await fs.writeFile(path.join(outputDir, 'Contents.json'), JSON.stringify(contentsJson, null, 2));
  console.log('\n  ✓ iOS Contents.json generated');
}

// Run the script
generateIcons().catch(console.error);
