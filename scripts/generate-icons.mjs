import sharp from 'sharp';

const logoBuffer = await sharp('public/logo-ferme.jpg')
  .resize(512, 512, { fit: 'cover', position: 'centre', background: '#ffffff' })
  .jpeg({ quality: 95 })
  .toBuffer();

// Generate 192x192 icon
await sharp(logoBuffer)
  .resize(192, 192)
  .png()
  .toFile('public/icon-192.png');

// Generate 512x512 icon
await sharp(logoBuffer)
  .resize(512, 512)
  .png()
  .toFile('public/icon-512.png');

// iOS uses the apple-touch-icon when the app is added from Safari.
await sharp(logoBuffer)
  .resize(180, 180)
  .png()
  .toFile('public/apple-touch-icon.png');

await sharp(logoBuffer)
  .resize(32, 32)
  .png()
  .toFile('public/favicon.png');

console.log('✅ Icons generated: icon-192.png, icon-512.png, apple-touch-icon.png, favicon.png');
