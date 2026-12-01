import { readFileSync } from 'node:fs';
import os from 'node:os';
import sharp from 'sharp';
import { recognizeTesseractBatch } from '../../dist/integrations/tesseractOcr.js';
import { buildRowBandOcrVariants } from '../../dist/integrations/ocrPreprocess.js';
import { scoreRowBandCellText } from '../../dist/domain/rowBandCellScore.js';
import { runVarietyPackGridPipeline } from '../../dist/integrations/varietyPackGridPipeline.js';
import { extractSharedLabelColumnPngsByRowBands, rowBandMinExtractSize } from '../../dist/integrations/sharedLabelValueGrid.js';
import { PSM } from 'tesseract.js';

const bytes = readFileSync('../local/test-images/costco-candy.jpg');
const res = await runVarietyPackGridPipeline(bytes, { maxColumns: 12 });
const plan = res.plan;
const meta = await sharp(bytes).rotate().metadata();
const targets = [[0,2],[4,2],[4,3],[5,8],[0,11],[5,2],[6,2],[1,9]];
const imgs = [], labels = [];
for (const [ci, ri] of targets) {
  const col = plan.valueColumns[ci];
  const slices = plan.valueRowBandSlicesPerColumn[ci];
  const minSize = rowBandMinExtractSize(plan, col.width, meta.width ?? 0);
  const pngs = await extractSharedLabelColumnPngsByRowBands(bytes, col, [slices[ri]], minSize);
  const variants = await buildRowBandOcrVariants(pngs[0]);
  variants.forEach((v, vi) => { imgs.push(v); labels.push(`c${ci}r${ri}v${vi}`); });
}
const r = await recognizeTesseractBatch(imgs, os.tmpdir(), [PSM.SINGLE_LINE], 'cand');
r.texts.forEach((t, i) => {
  const s = scoreRowBandCellText(t.trim());
  console.log(labels[i], 'score', s, '=>', JSON.stringify(t.trim()));
});
