import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { recognizeTesseractBatch } from '../../dist/integrations/tesseractOcr.js';
import { PSM } from 'tesseract.js';
import os from 'node:os';
import { extractEasyOcrTextsFromVariants } from '../../dist/integrations/easyOcr.js';

const files = process.argv.slice(2);
const modelDir = process.env.EASYOCR_MODEL_DIR;
const pres = {
  std: (i)=>i.greyscale().normalize(),
  sharp: (i)=>i.greyscale().normalize().sharpen({sigma:1.2}),
  contrast: (i)=>i.greyscale().normalize().linear(1.5,-40).sharpen({sigma:0.8}),
  dark: (i)=>i.greyscale().linear(1.9,-60).normalize(),
};
for (const f of files) {
  const raw = readFileSync(f);
  const meta = await sharp(raw).metadata();
  const scale = Math.max(900/(meta.width??1), 112/(meta.height??1), 1);
  const base = await sharp(raw).resize({width:Math.round((meta.width??1)*scale), height:Math.round((meta.height??1)*scale), kernel:sharp.kernel.lanczos3}).png().toBuffer();
  const imgs=[]; const tags=[];
  for (const [k,fn] of Object.entries(pres)) { imgs.push(await fn(sharp(base).clone()).png().toBuffer()); tags.push(k); }
  const {texts} = await recognizeTesseractBatch(imgs, os.tmpdir(), [PSM.SINGLE_LINE], f);
  console.log('===', f);
  texts.forEach((t,i)=>console.log(' ', tags[i], JSON.stringify(t.trim())));
  if (modelDir) {
    const easy = await extractEasyOcrTextsFromVariants(imgs.slice(0,2), modelDir, 'lines');
    easy.forEach(t=>console.log('  easy:', JSON.stringify(t.trim().slice(0,120))));
  }
}
