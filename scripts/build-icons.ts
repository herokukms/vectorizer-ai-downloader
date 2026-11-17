// scripts/build-icons.ts
import sharp from 'sharp';
import { mkdir } from 'fs/promises';
import { existsSync } from 'fs';

const ICON_SIZES = [16, 32, 48, 128, 256, 512];

async function buildIcons() {
  console.log('Building extension icons...');

  // Ensure icons directory exists
  await mkdir('icons', { recursive: true });

  for (const size of ICON_SIZES) {
    const outputPath = `icons/icon-${size}.png`;
    
    // Check if the file already exists to avoid unnecessary re-processing
    if (existsSync(outputPath)) {
      console.log(`✓ ${outputPath} already exists`);
      continue;
    }

    try {
      await sharp('icons/logo.png')
        .resize(size, size, {
          fit: 'contain',
          background: { r: 255, g: 255, b: 255, alpha: 0 }
        })
        .png({ quality: 100, compressionLevel: 0 })
        .toFile(outputPath);

      console.log(`✓ Generated ${outputPath} (${size}x${size})`);
    } catch (error) {
      console.error(`✗ Failed to generate ${outputPath}:`, error);
      process.exit(1);
    }
  }

  console.log('\nIcon build complete!');
}

buildIcons().catch(console.error);
