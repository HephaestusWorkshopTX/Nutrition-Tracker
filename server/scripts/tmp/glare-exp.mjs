import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { recognizeTesseractBatch } from '../../dist/integrations/tesseractOcr.js';
import { PSM } from 'tesseract.js';
import os from 'node:os';

const dir = '/home/user/Documents/Projects/Apps/Nutrition-Tracker/local/diagnostics/row-band-ocr-crops';
const col = process.argv[2] || 'label';
const rowsArg = process.argv[3] || '';
const wanted = rowsArg ? new Set(rowsArg.split(',').map(s=>s.padStart(2,'0'))) : null;

const preGlare = (img)=>img.greyscale().linear(1.65,-45).median(3).normalize().sharpen({sigma:0.5});
const preContrast = (img)=>img.greyscale().normalize().linear(1.4,-30).sharpen({sigma:0.8});
const preDark = (img)=>img.greyscale().linear(1.9,-60).normalize();
const preThresh = (img)=>img.greyscale().normalize().threshold(140);

const images=[]; const tags=[];
for (const f of readdirSync(path.join(dir,col)).filter(f=>f.endsWith('.png')).sort()) {
  const row = f.replace('row-','').replace('.png','');
  if (wanted && !wanted.has(row)) continue;
  const raw = readFileSync(path.join(dir,col,f));
  const meta0 = await sharp(raw).metadata();
  const w0 = meta0.width ?? 300, h0 = meta0.height ?? 30;
  const scale = Math.max(900/w0, 112/h0, 1);
  const base = await sharp(raw).rotate()
    .resize({width:Math.round(w0*scale), height:Math.round(h0*scale), kernel: sharp.kernel.lanczos3})
    .png().toBuffer();
  const mk = async (fn)=>fn(sharp(base).clone()).png().toBuffer();
  const vars = {
    std: await mk(i=>i.greyscale().normalize()),
    glare: await mk(preGlare),
    contrast: await mk(preContrast),
    dark: await mk(preDark),
    thresh: await mk(preThresh),
  };
  for (const k of ['std','glare','contrast','dark','thresh']) { images.push(vars[k]); tags.push(`${f}:${k}`); }
}
const { texts } = await recognizeTesseractBatch(images, os.tmpdir(), [PSM.SINGLE_LINE], col);
texts.forEach((t,i)=>console.log(`${tags[i]}: ${JSON.stringify(t.trim())}`));
