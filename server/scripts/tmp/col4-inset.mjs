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
const col = plan.valueColumns[4];
const slices = plan.valueRowBandSlicesPerColumn[4];
const meta = await sharp(bytes).rotate().metadata();
const minSize = rowBandMinExtractSize(plan, col.width, meta.width ?? 0);
const pngs = await extractSharedLabelColumnPngsByRowBands(bytes, col, slices, minSize);

const variantsList = [];
for (const inset of [0, 14, 20]) {
  const imgs = [];
  for (const png of pngs) {
    let v = png;
    if (inset > 0) {
      const m = await sharp(png).metadata();
      v = await sharp(png).extract({left: inset, top: 0, width: Math.max(1,(m.width??1)-inset), height: m.height}).png().toBuffer();
    }
    imgs.push((await buildRowBandOcrVariants(v))[0]);
  }
  const { texts } = await recognizeTesseractBatch(imgs, os.tmpdir(), [PSM.SINGLE_LINE], 'col4-inset'+inset);
  console.log('=== inset', inset, '===');
  texts.forEach((t,i)=>console.log(i, JSON.stringify(t.trim())));
}
