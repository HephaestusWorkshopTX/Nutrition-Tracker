import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { recognizeTesseractBatch } from '../../dist/integrations/tesseractOcr.js';
import { buildRowBandOcrVariants } from '../../dist/integrations/ocrPreprocess.js';
import { runVarietyPackGridPipeline } from '../../dist/integrations/varietyPackGridPipeline.js';
import { extractSharedLabelColumnPngsByRowBands, rowBandMinExtractSize } from '../../dist/integrations/sharedLabelValueGrid.js';
import { PSM } from 'tesseract.js';
import os from 'node:os';

const bytes = readFileSync('../local/test-images/costco-candy.jpg');
const res = await runVarietyPackGridPipeline(bytes, { maxColumns: 12 });
const plan = res.plan;
const meta = await sharp(bytes).rotate().metadata();

// pipeline-faithful vs aspect-preserving, all 17 slices for cols 0 and 4
for (const ci of [0, 4]) {
  const col = plan.valueColumns[ci];
  const slices = plan.valueRowBandSlicesPerColumn[ci];
  const minSize = rowBandMinExtractSize(plan, col.width, meta.width ?? 0);
  const pngs = await extractSharedLabelColumnPngsByRowBands(bytes, col, slices, minSize);
  const pipeImgs = [], aspImgs = [];
  for (const png of pngs) {
    pipeImgs.push((await buildRowBandOcrVariants(png))[0]);
    const m = await sharp(png).metadata();
    const w = m.width ?? 1, h = m.height ?? 1;
    const scale = Math.max(900 / w, 112 / h, 1);
    const base = await sharp(png).resize({ width: Math.round(w * scale), height: Math.round(h * scale), kernel: sharp.kernel.lanczos3 }).png().toBuffer();
    aspImgs.push(await sharp(base).greyscale().normalize().png().toBuffer());
  }
  const [r1, r2] = await Promise.all([
    recognizeTesseractBatch(pipeImgs, os.tmpdir(), [PSM.SINGLE_LINE], 'pipe'+ci),
    recognizeTesseractBatch(aspImgs, os.tmpdir(), [PSM.SINGLE_LINE], 'asp'+ci),
  ]);
  console.log('=== col' + ci + ' ===');
  r1.texts.forEach((t, i) => {
    const a = r2.texts[i].trim(), p = t.trim();
    console.log(i, (p === a ? '  ' : '≠'), 'pipe:', JSON.stringify(p), '| asp:', JSON.stringify(a));
  });
}
