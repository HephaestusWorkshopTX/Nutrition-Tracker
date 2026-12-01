import { readFileSync, writeFileSync } from 'node:fs';
import { runVarietyPackGridPipeline } from '../../dist/integrations/varietyPackGridPipeline.js';
const bytes = readFileSync('/home/user/Documents/Projects/Apps/Nutrition-Tracker/local/test-images/costco-candy.jpg');
const p = await runVarietyPackGridPipeline(bytes, { maxColumns: 14 });
const plan = p.plan;
const out = {
  lastOkStep: p.lastOkStep,
  band: plan.band,
  labelColumn: plan.labelColumn,
  nutrientBodyTop: plan.nutrientBodyTop,
  nutrientBodyHeight: plan.nutrientBodyHeight,
  rowSurfaceMode: plan.rowSurfaceMode,
  rowPitchPx: plan.rowPitchPx,
  valueColumns: plan.valueColumns.map(c=>({left:c.left,top:c.top,width:c.width,height:c.height})),
  labelRowBandSlices: plan.labelRowBandSlices.map(s=>({top:s.top,height:s.height,rowIndex:s.rowIndex})),
  valueRowBandSlicesPerColumn: plan.valueRowBandSlicesPerColumn.map(col=>col.map(s=>({top:s.top,height:s.height,rowIndex:s.rowIndex,topSkewPx:s.topSkewPx,bottomSkewPx:s.bottomSkewPx}))),
  valueColumnGlareMasks: plan.valueColumnGlareMasks.map(m=>({y0:m.y0,y1:m.y1,bandCount:m.bandCount,untrusted:m.untrusted,glareMassFraction:m.glareMassFraction,columnGlareWarpSuspect:m.columnGlareWarpSuspect})),
  valueColumnWarpProbes: (plan.valueColumnWarpProbes||[]).map(pr=>({warp:pr.warp,fullRuleYs:pr.fullRuleYs,leftRuleYs:pr.leftRuleYs,rightRuleYs:pr.rightRuleYs})),
};
writeFileSync('/tmp/costco-plan.json', JSON.stringify(out,null,1));
console.log('wrote /tmp/costco-plan.json, cols:', plan.valueColumns.length);
