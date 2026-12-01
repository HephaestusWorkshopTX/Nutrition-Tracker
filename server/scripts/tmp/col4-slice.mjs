import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { runVarietyPackGridPipeline } from '../../dist/integrations/varietyPackGridPipeline.js';
import { extractSharedLabelColumnPngsByRowBands, rowBandMinExtractSize } from '../../dist/integrations/sharedLabelValueGrid.js';

const bytes = readFileSync('../local/test-images/costco-candy.jpg');
const res = await runVarietyPackGridPipeline(bytes, { maxColumns: 12 });
const plan = res.plan;
const col = plan.valueColumns[4];
const slices = plan.valueRowBandSlicesPerColumn[4];
const meta = await sharp(bytes).rotate().metadata();
const minSize = rowBandMinExtractSize(plan, col.width, meta.width ?? 0);
const pngs = await extractSharedLabelColumnPngsByRowBands(bytes, col, slices, minSize);
console.log('col', JSON.stringify(col), 'slices', slices.length, 'png0 size', (await sharp(pngs[0]).metadata()).width);
writeFileSync('/tmp/col4-row07.png', pngs[7]);
writeFileSync('/tmp/col4-row07-full.png', pngs[7]);
// ascii of left 60px
const {data,info}=await sharp(pngs[7]).greyscale().raw().toBuffer({resolveWithObject:true});
console.log('size',info.width+'x'+info.height);
for(let y=0;y<info.height;y+=2){
  let line='';
  for(let x=0;x<Math.min(80,info.width);x+=2){
    let s=0,n=0;
    for(let dy=0;dy<2&&y+dy<info.height;dy++)for(let dx=0;dx<2&&x+dx<info.width;dx++){s+=255-data[(y+dy)*info.width+x+dx];n++;}
    const v=s/n; line+= v>140?'#':v>90?'+':v>50?'.':' ';
  }
  console.log(line);
}
