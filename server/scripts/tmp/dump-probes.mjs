import { readFileSync, writeFileSync } from 'node:fs';
import { runVarietyPackGridPipeline } from '../../dist/integrations/varietyPackGridPipeline.js';
const bytes = readFileSync('/home/user/Documents/Projects/Apps/Nutrition-Tracker/local/test-images/costco-candy.jpg');
const p = await runVarietyPackGridPipeline(bytes, { maxColumns: 14 });
const plan = p.plan;
const out = {
  bodyTop: plan.nutrientBodyTop,
  consensus: plan.rowBandSlices.map(s=>({top:Math.round(s.top),h:Math.round(s.height)})),
  cols: plan.valueColumnWarpProbes.map((pr,i)=>({
    i, warp: pr.warp,
    left: pr.leftRuleYs.map(Math.round), right: pr.rightRuleYs.map(Math.round), full: pr.fullRuleYs.map(Math.round),
  })),
};
writeFileSync('/tmp/probes.json', JSON.stringify(out));
console.log('cols:', out.cols.length, 'consensus rows:', out.consensus.length);
