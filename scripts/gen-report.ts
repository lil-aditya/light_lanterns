import { addDays } from '../src/shared/calendar';
import { generatePuzzle, validateWalk, toPublic, type GenStats } from '../src/shared/puzzle';

const days = Number(process.argv[2] ?? 70);
const from = process.argv[3] ?? '2026-12-07';
const byStage = [0, 0, 0];
let worst = 0;
for (let i = 0; i < days; i++) {
  const date = addDays(from, i);
  const stats: GenStats = { stage: -1, tries: 0 };
  const t0 = performance.now();
  const p = generatePuzzle(date, stats);
  const ms = performance.now() - t0;
  worst = Math.max(worst, ms);
  byStage[stats.stage] = (byStage[stats.stage] ?? 0) + 1;
  const v = validateWalk(toPublic(p), p.solution);
  if (!v.ok || v.steps !== p.par) throw new Error(`bad solution ${date} ${JSON.stringify(v)}`);
  if (i < 7 || stats.stage > 0 || ms > 1500) {
    console.log(`${date} ${p.dayName.padEnd(10)} ${p.w}x${p.h} par=${p.par} L=${p.lanterns.length} stage=${stats.stage} tries=${stats.tries} ${ms.toFixed(0)}ms [${p.features.join(',')}]`);
  }
  if (i < 7 && process.argv.includes('--show')) {
    for (let y = 0; y < p.h; y++) console.log('   ' + p.grid.slice(y * p.w, y * p.w + p.w).split('').map((c, x) => p.solution.includes(y * p.w + x) && !'SELm|^>v<'.includes(c) ? '*' : c).join(' '));
  }
}
console.log('stages', byStage, 'worst ms', worst.toFixed(0));
