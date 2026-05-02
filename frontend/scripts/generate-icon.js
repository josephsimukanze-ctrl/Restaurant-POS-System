const { Jimp, JimpMime } = require('jimp');
const path = require('path');
const fs   = require('fs');

async function run() {
  const SIZE   = 256;
  const NAVY   = 0x0d1b4bff;
  const RADIUS = SIZE / 2;

  // 1. Create navy circle background
  const bg = new Jimp({ width: SIZE, height: SIZE, color: 0x00000000 });
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x - RADIUS;
      const dy = y - RADIUS;
      if (dx * dx + dy * dy <= RADIUS * RADIUS) {
        bg.setPixelColor(NAVY, x, y);
      }
    }
  }

  // 2. Load logo, resize to 78% of circle size
  const logoSize = Math.round(SIZE * 0.78);
  const logo = await Jimp.read(path.join(__dirname, '../public/hub-icon.png'));
  logo.resize({ w: logoSize, h: logoSize });

  // 3. Remove white/near-white pixels from logo (make transparent)
  for (let y = 0; y < logo.height; y++) {
    for (let x = 0; x < logo.width; x++) {
      const c = logo.getPixelColor(x, y);
      const r = (c >> 24) & 0xff;
      const g = (c >> 16) & 0xff;
      const b = (c >> 8)  & 0xff;
      const a = c & 0xff;
      if (a < 10) continue;
      const brightness = (r + g + b) / 3;
      if (brightness > 230 && Math.abs(r - g) < 15 && Math.abs(g - b) < 15) {
        logo.setPixelColor(0x00000000, x, y);
      }
    }
  }

  // 4. Composite centred on navy circle
  const offset = Math.round((SIZE - logoSize) / 2);
  bg.composite(logo, offset, offset);

  // 5. Save navy PNG
  const outPng = path.join(__dirname, '../public/hub-icon-navy.png');
  const pngBuf = await bg.getBuffer(JimpMime.png);
  fs.writeFileSync(outPng, pngBuf);
  console.log('✓ hub-icon-navy.png saved');

  // 6. Copy as main hub-icon.png used in splash + sidebar
  fs.copyFileSync(outPng, path.join(__dirname, '../public/hub-icon.png'));
  fs.copyFileSync(outPng, path.join(__dirname, '../electron/hub-icon.png'));
  console.log('✓ hub-icon.png + electron/hub-icon.png updated');

  // 7. Generate multi-size ICO for taskbar/start menu
  const sizes = [16, 32, 48, 256];
  const icoImages = [];
  for (const s of sizes) {
    const img = bg.clone();
    img.resize({ w: s, h: s });
    icoImages.push(await img.getBuffer(JimpMime.png));
  }

  // Build ICO file manually (ICONDIR + ICONDIRENTRY + image data)
  const numImages = icoImages.length;
  const headerSize = 6 + numImages * 16;
  let offset2 = headerSize;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);      // reserved
  header.writeUInt16LE(1, 2);      // type = 1 (icon)
  header.writeUInt16LE(numImages, 4);

  const entries = [];
  for (let i = 0; i < numImages; i++) {
    const s = sizes[i];
    const entry = Buffer.alloc(16);
    entry.writeUInt8(s === 256 ? 0 : s, 0);   // width (0 = 256)
    entry.writeUInt8(s === 256 ? 0 : s, 1);   // height
    entry.writeUInt8(0, 2);                    // color count
    entry.writeUInt8(0, 3);                    // reserved
    entry.writeUInt16LE(1, 4);                 // planes
    entry.writeUInt16LE(32, 6);                // bits per pixel
    entry.writeUInt32LE(icoImages[i].length, 8);  // image size
    entry.writeUInt32LE(offset2, 12);          // offset
    entries.push(entry);
    offset2 += icoImages[i].length;
  }

  const icoBuffer = Buffer.concat([header, ...entries, ...icoImages]);
  const icoPath = path.join(__dirname, '../public/icon.ico');
  fs.writeFileSync(icoPath, icoBuffer);
  console.log('✓ icon.ico written with sizes:', sizes.join(', '));
}

run().catch(e => { console.error('Error:', e.message); process.exit(1); });
