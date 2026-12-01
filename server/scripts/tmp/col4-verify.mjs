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
for (const ci of [4]) {
  const col = plan.valueColumns[ci];
  const slices = plan.valueRowBandSlicesPerColumn[ci];
  const minSize = rowBandMinExtractSize(plan, col.width, meta.width ?? 0);
  const pngs = await extractSharedLabelColumnPngsByRowBands(bytes, col, slices, minSize);
  const imgs = [];
  for (const png of pngs) imgs.push((await buildRowBandOcrVariants(png))[0]);
  const { texts } = await recognizeTesseractBatch(imgs, os.tmpdir(), [PSM.SINGLE_LINE], 'col'+ci);
  console.log('=== col'+ci+' (stripped) ===');
  texts.forEach((t,i)=>console.log(i, JSON.stringify(t.trim())));
}
