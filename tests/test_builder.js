// Headless tests for the State Builder code generator: node test_builder.js
const fs = require('fs');
require('../src/buildergen.js');
const G = globalThis.SandboxBuilderGen;
const { compile } = require('../src/compiler.js');
const { Sim, S } = require('../src/runtime.js');
const C = require('../src/checks.js');

const projects = [...G.EXAMPLES];
let fail = 0;
for (const p of projects) {
  console.log('\n=====', p.name);
  const v = G.validate(p);
  for (const x of v) console.log('  validate', x.sev, x.msg);
  const g = G.generate(p);
  const file = require('path').join(require('os').tmpdir(), 'builder_' + p.name.replace(/\W+/g, '_') + '.ino');
  fs.writeFileSync(file, g.code);
  let c;
  try { c = compile(g.code); } catch (e) { console.log('  COMPILE ERROR line', e.line, e.message); console.log(g.code.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n')); fail++; continue; }
  if (c.info.warnings && c.info.warnings.length) console.log('  compiler warnings', JSON.stringify(c.info.warnings));
  const M = C.standardMatch(2);
  const sim = new Sim(c, { pot: 512, buttons: {} });
  sim.scheduleMatches(M, 0);
  sim.loadScript(p.script || [], M);
  sim.runUntil(45 * S);
  if (sim.error) { console.log('  RUNTIME ERROR', sim.error.line, sim.error.message); fail++; }
  const ev = [];
  for (const [id, edges] of Object.entries(sim.tl.sig)) if (!id.startsWith('LED')) for (const e of edges) if (e[0] > 0) ev.push([e[0], id, e[1], e[2]]);
  ev.sort((a, b) => a[0] - b[0]);
  for (const e of ev) console.log('  ', (e[0] / S).toFixed(3).padStart(8), e[1].padEnd(4), String(e[2]).padStart(4), 'line', e[3]);
  console.log('  states:', Object.keys(sim.tl.state).join(', '), '| stateVars:', c.info.stateVars.map(s => s.name).join(', '));
  const F = C.runtimeFindings(sim, c, M);
  for (const f of [...C.staticChecks(g.code, c), ...F]) console.log('  finding', f.sev, f.title);
  const round = G.readDiagram(G.withDiagram(g.code, p));
  if (!round || G.generate(round).code !== g.code) { console.log('  DIAGRAM ROUND TRIP FAILED'); fail++; }
  console.log('  code lines', g.code.split('\n').length, 'embedded block lines', G.withDiagram(g.code, p).split('\n').length - g.code.split('\n').length);
}
console.log(fail ? `\n${fail} FAILED` : '\nall passed');
