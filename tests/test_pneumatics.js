// Pneumatics pages: the built viewer matches its sources, and its text and parts table are consistent.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
global.window = globalThis; global.document = undefined;
const here = path.join(__dirname, '..'), R = f => fs.readFileSync(path.join(here, f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
if (fs.existsSync(path.join(here, 'pneumatics'))) {
  const tmp = path.join(require('os').tmpdir(), 'pneu_' + process.pid + '.js');
  execFileSync('node', [path.join(here, 'pneumatics/build.js'), tmp]);
  // compare without the packed data, because gzip output can differ between Node versions
  const strip = s => s.replace(/const DATA='[^']*';/, '');
  ok(strip(fs.readFileSync(tmp, 'utf8')) === strip(R('src/pneumatics3d.js')), 'src/pneumatics3d.js is built from pneumatics/'); fs.unlinkSync(tmp);
}
if (fs.existsSync(path.join(here, 'pneumatics'))) {
  const { spawnSync } = require('child_process'), r = spawnSync('node', [path.join(here, 'pneumatics/check_bends.js')], { encoding: 'utf8' });
  ok(r.status === 0, 'tubing keeps a 1 in bend radius: ' + r.stdout.trim() + r.stderr);
}
require('../src/pneumatics3d.js');
const { views, bom } = window.Pneumatics3D;
ok(views.length === 10 && views.every(v => v.steps.length), `${views.length} views, ${views.reduce((n, v) => n + v.steps.length, 0)} steps`);
const q = views.flatMap(v => v.steps).filter(s => s.quiz).map(s => ({ ...s.quiz, see: s.see }));
ok(q.length === 6 && q.every(x => x.o[x.a] && x.why && x.hint && x.see), 'condition check: 6 questions, each with an answer, reason, hint and text description');
const text = JSON.stringify([views, bom]) + (fs.existsSync(path.join(here, 'src/learn_pneumatics.js')) ? R('src/learn_pneumatics.js') : '');
ok(!/[\u2013\u2014]/.test(text), 'no en or em dashes');
ok([...text.matchAll(/needle valve[^.]*\./gi)].every(m => /vents air/.test(m[0])), 'every needle valve mention warns that it vents air');
ok(Object.values(bom).every(b => b.n && b.pn && b.s), 'every part has a name, a part number and a seal');
process.exit(bad ? 1 : 0);
