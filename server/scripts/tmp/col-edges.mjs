import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { runVarietyPackGridPipeline } from '../../dist/integrations/varietyPackGridPipeline.js';

const bytes = readFileSync('../local/test-images/costco-candy.jpg');
const res = await runVarietyPackGridPipeline(bytes, { maxColumns: 12 });
const plan = res.plan;
if (!plan) { console.log('no plan', res.lastOkStep); process.exit(1); }
console.log('cols', plan.valueColumns.length, 'reconciled', plan.rowBandReconciledColumns);
const img = sharp(bytes).rotate();
const meta = await img.metadata();
const { data } = await img.greyscale().raw().toBuffer({ resolveWithObject: true });
const W = meta.width, H = meta.height;
for (const [i, col] of plan.valueColumns.entries()) {
  const left = Math.round(col.left), w = Math.round(col.width);
  // darkness profile in first 12px and last 12px of column, over body rows
  const y0 = Math.round(plan.nutrientBodyTop), y1 = y0 + Math.round(plan.nutrientBodyHeight);
  const edge = (x0, x1) => {
    let s = 0, n = 0;
    for (let y = y0; y < Math.min(y1, H); y += 4) for (let x = x0; x < Math.min(x1, W); x++) { s += 255 - data[y * W + x]; n++; }
    return (s / n).toFixed(0);
  };
  console.log(i, 'left', left, 'w', w, 'edgeL0-6', edge(left, left + 6), 'edgeL6-14', edge(left + 6, left + 14), 'edgeR-6', edge(left + w - 6, left + w), 'edgeR-14', edge(left + w - 14, left + w - 6));
}
