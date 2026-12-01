import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { runVarietyPackGridPipeline } from '../../dist/integrations/varietyPackGridPipeline.js';
import { extractSharedLabelColumnPngsByRowBands, rowBandMinExtractSize } from '../../dist/integrations/sharedLabelValueGrid.js';
import { buildRowBandOcrVariants } from '../../dist/integrations/ocrPreprocess.js';

const bytes = readFileSync('../local/test-images/costco-candy.jpg');
const res = await runVarietyPackGridPipeline(bytes, { maxColumns: 12 });
const plan = res.plan;
const meta = await sharp(bytes).rotate().metadata();
mkdirSync('/tmp/cell-peek', { recursive: true });
const targets = [[0,2],[4,2],[4,3]];
for (const [ci, ri] of targets) {
  const col = plan.valueColumns[ci];
  const slices = plan.valueRowBandSlicesPerColumn[ci];
  const minSize = rowBandMinExtractSize(plan, col.width, meta.width ?? 0);
  const pngs = await extractSharedLabelColumnPngsByRowBands(bytes, col, slices, minSize);
  const png = pngs[ri];
  const m = await sharp(png).metadata();
  writeFileSync(`/tmp/cell-peek/c${ci}-r${ri}-raw.png`, png);
  // upscaled versions for viewing
  await sharp(png).resize({width: 900}).png().toFile(`/tmp/cell-peek/c${ci}-r${ri}-view.png`);
  // luminance stats
  const {data} = await sharp(png).greyscale().raw().toBuffer({resolveWithObject:true});
  const px=[...data].sort((a,b)=>a-b);
  const q=f=>px[Math.floor(f*(px.length-1))];
  console.log(`c${ci} r${ri} ${m.width}x${m.height} p5=${q(.05)} p25=${q(.25)} p50=${q(.5)} p95=${q(.95)}`);
}
