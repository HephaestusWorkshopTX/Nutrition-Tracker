import { readFileSync } from 'node:fs';
import os from 'node:os';
import sharp from 'sharp';
import { recognizeTesseractBatch } from '../../dist/integrations/tesseractOcr.js';
import { runVarietyPackGridPipeline } from '../../dist/integrations/varietyPackGridPipeline.js';
import { extractSharedLabelColumnPngsByRowBands, rowBandMinExtractSize } from '../../dist/integrations/sharedLabelValueGrid.js';
import { PSM } from 'tesseract.js';

const bytes = readFileSync('../local/test-images/costco-candy.jpg');
const res = await runVarietyPackGridPipeline(bytes, { maxColumns: 12 });
const plan = res.plan;
const meta = await sharp(bytes).rotate().metadata();
const targets = [[0,2],[0,3],[1,3],[2,0],[2,7],[3,0],[3,7],[5,2],[5,3]];
const imgs = [], labels = [];
for (const [ci, ri] of targets) {
  const col = plan.valueColumns[ci];
  const slices = plan.valueRowBandSlicesPerColumn[ci];
  const minSize = rowBandMinExtractSize(plan, col.width, meta.width ?? 0);
  const pngs = await extractSharedLabelColumnPngsByRowBands(bytes, col, [slices[ri]], minSize);
  const png = pngs[0];
  const m = await sharp(png).metadata();
  const w = m.width, h = m.height;
  const norm = (b) => sharp(b).greyscale().normalize().png().toBuffer();
  // A: old squash — width 900 then height 112
  const a = await norm(await sharp(png).resize({width:900,kernel:sharp.kernel.lanczos3}).resize({height:112,kernel:sharp.kernel.lanczos3}).png().toBuffer());
  // B: aspect tall (current)
  const sB = Math.max(900/w, 112/h, 1);
  const b = await norm(await sharp(png).resize({width:Math.round(w*sB),height:Math.round(h*sB),kernel:sharp.kernel.lanczos3}).png().toBuffer());
  // C: aspect capped height ~150
  const sC = Math.min(Math.max(900/w,112/h,1), 150/h);
  const c = await norm(await sharp(png).resize({width:Math.round(w*sC),height:Math.round(h*sC),kernel:sharp.kernel.lanczos3}).png().toBuffer());
  // D: aspect, width only (no min height)
  const sD = Math.max(900/w, 1);
  const d = await norm(await sharp(png).resize({width:Math.round(w*sD),height:Math.round(h*sD),kernel:sharp.kernel.lanczos3}).png().toBuffer());
  for (const [k,buf] of [['A-squash',a],['B-tall',b],['C-cap150',c],['D-width',d]]) {
    imgs.push(buf); labels.push(`c${ci}r${ri}-${k}`);
  }
}
const r = await recognizeTesseractBatch(imgs, os.tmpdir(), [PSM.SINGLE_LINE], 'scaletest');
r.texts.forEach((t,i)=>console.log(labels[i], '=>', JSON.stringify(t.trim())));
