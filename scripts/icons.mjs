import sharp from 'sharp';
import { mkdir, readFile } from 'node:fs/promises';

await mkdir('output/icon.iconset', { recursive: true });
const tray = await readFile('src/assets/tray.svg', 'utf8');
const colors = { offline: '#9baeb8', connecting: '#ffb435', online: '#16d479' };
for (const [state, color] of Object.entries(colors)) {
  const svg = tray.replaceAll(colors.online, color);
  await sharp(Buffer.from(svg)).png().toFile(`output/tray-${state}.png`);
}

const logo = sharp('node_modules/gnutonium/logo.png');
await logo
  .clone()
  .extract({ left: 200, top: 170, width: 1776, height: 374 })
  .resize(720)
  .png()
  .toFile('output/brand.png');
const icon = await logo
  .extract({ left: 164, top: 100, width: 512, height: 512 })
  .png()
  .toBuffer();
for (const size of [16, 32, 128, 256, 512]) {
  for (const scale of [1, 2]) {
    await sharp(icon)
      .resize(size * scale)
      .png()
      .toFile(`output/icon.iconset/icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`);
  }
}
