// A5 rasmlari -> xom RGB (numpy uchun): node scripts/blender/juft/rasm.mjs <chiqish papkasi>
import sharp from 'sharp'; import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
const D = process.env.A5 || 'C:/Users/User/Desktop/A5/', o = process.argv[2]; mkdirSync(o, { recursive: true });
for (const n of ['01-man-front', '02-man-left', '04-man-back', '05-woman-front', '06-woman-left', '08-woman-back', '29-man-shaved', '30-man-closed', '32-woman-front', '33-woman-left', '34-woman-closed', '36-man-crown', '37-woman-crown', '38-dark-hair', '39-copper-hair', '13-navy-knit', '14-rose-knit', '15-black-denim']) {
  if (existsSync(`${o}/${n}.raw`)) continue;
  const { data, info } = await sharp(`${D}${n}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  writeFileSync(`${o}/${n}.raw`, data); writeFileSync(`${o}/${n}.raw.txt`, `${info.width} ${info.height} 3`);
}
