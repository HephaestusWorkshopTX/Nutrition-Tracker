import { readFileSync } from 'node:fs';
import { runVarietyPackGridPipeline } from '../../dist/integrations/varietyPackGridPipeline.js';
import { extractSharedLabelGridBuffers } from '../../dist/integrations/sharedLabelValueGrid.js';
import sharp from 'sharp';
import { createWorker } from 'tesseract.js';

const colIndex = Number(process.argv[2] ?? 4);
const bytes = readFileSync('/home/user/Documents/Projects/Apps/Nutrition-Tracker/local/test-images/costco-candy.jpg');
const p = await runVarietyPackGridPipeline(bytes, { maxColumns: 14 });
const plan = p.plan;
const buffers = await extractSharedLabelGridBuffers(bytes, plan);
const png = buffers.valueColumns[colIndex];
const meta = await sharp(png).metadata();
console.log('col', colIndex, 'png', meta.width, 'x', meta.height, 'column.top=', plan.valueColumns[colIndex].top);
const worker = await createWorker('eng');
const { data } = await worker.recognize(png, {}, { text: true, blocks: true });
for (const b of data.blocks ?? []) for (const para of b.paragraphs ?? []) for (const line of para.lines ?? []) {
  const words = (line.words ?? []).map(w => w.text).join(' ');
  const bb = line.bbox;
  console.log(`y=${String(Math.round(bb.y0)).padStart(4)}-${String(Math.round(bb.y1)).padStart(4)}  ${words}`);
}
await worker.terminate();
