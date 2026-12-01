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
const targets = [[0,2],[5,2],[6,2],[8,5],[0,11]];
const pres = {
  squashed: async (b) => { const m = await sharp(b).metadata(); const w=m.width,h=m.height; return sharp(b).resize({width:900,kernel:sharp.kernel.lanczos3}).resize({height:112,kernel:sharp.kernel.lanczos3}).greyscale().normalize().png().toBuffer(); },
  aspect: async (b) => { const m = await sharp(b).metadata(); const w=m.width,h=m.height; const s=Math.max(900/w,112/h,1); return sharp(b).resize({width:Math.round(w*s),height:Math.round(h*s),kernel:sharp.kernel.lanczos3}).greyscale().normalize().png().toBuffer(); },
  dark: async (b) => { const m = await sharp(b).metadata(); const w=m.width,h=m.height; const s=Math.max(900/w,112/h,1); return sharp(b).resize({width:Math.round(w*s),height:Math.round(h*s),kernel:sharp.kernel.lanczos3}).greyscale().linear(1.9,-60).normalize().png().toBuffer(); },
  thresh: async (b) => { const m = await sharp(b).metadata(); const w=m.width,h=m.height; const s=Math.max(900/w,112/h,1); return sharp(b).resize({width:Math.round(w*s),height:Math.round(h*s),kernel:sharp.kernel.lanczos3}).greyscale().normalize().threshold(140).png().toBuffer(); },
  inv: async (b) => { const m = await sharp(b).metadata(); const w=m.width,h=m.height; const s=Math.max(900/w,112/h,1); return sharp(b).resize({width:Math.round(w*s),height:Math.round(h*s),kernel:sharp.kernel.lanczos3}).greyscale().normalize().negate().png().toBuffer(); },
};
const imgs=[], labels=[];
for (const [ci,ri] of targets) {
  const col=plan.valueColumns[ci], slices=plan.valueRowBandSlicesPerColumn[ci];
  const minSize=rowBandMinExtractSize(plan,col.width,meta.width??0);
  const pngs=await extractSharedLabelColumnPngsByRowBands(bytes,col,[slices[ri]],minSize);
  for (const [k,fn] of Object.entries(pres)) { imgs.push(await fn(pngs[0])); labels.push(`c${ci}r${ri}-${k}`); }
}
const r=await recognizeTesseractBatch(imgs,os.tmpdir(),[PSM.SINGLE_LINE],'mv');
r.texts.forEach((t,i)=>console.log(labels[i],'=>',JSON.stringify(t.trim())));
