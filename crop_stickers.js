const sharp = require('sharp');
const fs = require('fs');

async function main() {
  for (let i = 1; i <= 13; i++) {
    const file = 'frontend/public/brand/sticker' + i + '.jpg';
    const buf = fs.readFileSync(file);
    const resized = await sharp(buf)
      .resize(512, 512, { fit: 'contain', background: { r: 255, g: 255, b: 255 } })
      .jpeg({ quality: 93 })
      .toBuffer();
    fs.writeFileSync(file, resized);
    const meta = await sharp(buf).metadata();
    console.log('OK sticker' + i, meta.width + 'x' + meta.height, '-> 512x512');
  }
  console.log('Done!');
}
main().catch(e => console.error(e));
