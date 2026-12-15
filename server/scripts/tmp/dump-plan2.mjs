import { readFileSync, writeFileSync } from 'node:fs';
import { runVarietyPackGridPipeline } from '../../dist/integrations/varietyPackGridPipeline.js';
const bytes = readFileSync(new URL('../../../local/test-images/costco-candy.jpg', import.meta.url));
const p = await runVarietyPackGridPipeline(bytes, { maxColumns: 14 });
const plan = p.plan;
const out = {
  reconciled: plan.rowBandReconciledColumns,
  mode: plan.rowSurfaceMode,
  probes: (plan.valueColumnWarpProbes??[]).map(pr=>({warp:pr.warp, usedSkewedInk:pr.usedSkewedInk, colIndex:pr.colIndex})),
};
console.log(JSON.stringify(out));
