import { readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import sharp from 'sharp';
import { recognizeTesseractBatch } from '../../dist/integrations/tesseractOcr.js';
import { buildRowBandOcrVariants } from '../../dist/integrations/ocrPreprocess.js';
import { runVarietyPackGridPipeline } from '../../dist/integrations/varietyPackGridPipeline.js';
import { extractSharedLabelColumnPngsByRowBands, rowBandMinExtractSize } from '../../dist/integrations/sharedLabelValueGrid.js';
import { PSM } from 'tesseract.js';

const bytes = readFileSync('../local/test-images/costco-candy.jpg');
const res = await runVarietyPackGridPipeline(bytes, { maxColumns: 12 });
const plan = res.plan;
const meta = await sharp(bytes).rotate().metadata();
const out = {};
for (let ci = 0; ci < plan.valueColumns.length; ci++) {
  const col = plan.valueColumns[ci];
  const slices = plan.valueRowBandSlicesPerColumn[ci];
  const minSize = rowBandMinExtractSize(plan, col.width, meta.width ?? 0);
  const pngs = await extractSharedLabelColumnPngsByRowBands(bytes, col, slices, minSize);
  const imgs = [];
  for (const png of pngs) imgs.push((await buildRowBandOcrVariants(png))[0]);
  const r = await recognizeTesseractBatch(imgs, os.tmpdir(), [PSM.SINGLE_LINE], 'all'+ci);
  out['col'+ci] = r.texts.map(t => t.trim());
}
writeFileSync('/tmp/slice-texts.json', JSON.stringify(out, null, 1));
console.log('done', Object.keys(out).length, 'cols');
