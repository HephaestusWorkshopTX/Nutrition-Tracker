import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { recognizeTesseractBatch } from '../../dist/integrations/tesseractOcr.js';
import { PSM } from 'tesseract.js';
import os from 'node:os';

const dir = '/home/user/Documents/Projects/Apps/Nutrition-Tracker/local/diagnostics/row-band-ocr-crops';
const col = process.argv[2] || 'label';
const files = readdirSync(path.join(dir,col)).filter(f=>f.endsWith('.png')).sort()
  .map(f=>path.join(dir,col,f));
const bufs = files.map(f=>readFileSync(f));
const { texts } = await recognizeTesseractBatch(bufs, os.tmpdir(), [PSM.SINGLE_LINE], col);
texts.forEach((t,i)=>console.log(`${col} row-${String(i).padStart(2,'0')}: ${JSON.stringify(t.trim())}`));
