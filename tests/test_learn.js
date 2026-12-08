// Compiles and runs every Learn example sketch. State Builder patterns are tested in the me2110-state-builder repo.
global.window = globalThis; global.document = undefined;
require('../src/learn.js'); require('../src/learn_lib.js'); require('../src/learn_concepts.js');
const { compile } = require('../src/compiler.js'); const { Sim, S } = require('../src/runtime.js');
const L = window.SandboxLearn;
let bad = 0;
function run(name, src, script) {
  const c = compile(src);
  const errs = (c.diagnostics || c.errors || []).filter(d => (d.severity || d.level || 'error') === 'error');
  if (c.error || errs.length) { console.log('COMPILE FAIL', name, JSON.stringify(c.error || errs).slice(0, 400)); bad++; return; }
  const sim = new Sim(c, {}); const M = { start: 2 * S, end: 42 * S };
  sim.scheduleMatches([M], 0); sim.loadScript(script || [], [M]); sim.runUntil(12 * S);
  if (sim.error) { console.log('RUN FAIL', name, sim.error.line, sim.error.message); bad++; return; }
  const notes = [...sim.notes.values()].map(n => n.kind + ':' + n.msg).slice(0, 3);
  console.log('ok  ', name.padEnd(28), 'loops', sim.loopCount, 'serial', sim.serialCount, notes.length ? notes.join(' | ') : '');
}
for (const e of [...L.lib, ...L.con]) {
  if (e.code) run(e.id, e.code, e.script);
}
console.log(bad ? `${bad} failed` : 'all passed');

// static and runtime findings on each example, so reference code models good practice
const CK = require('../src/checks.js');
for (const e of [...L.lib, ...L.con]) {
  const srcs = [];
  if (e.code) srcs.push([e.id, e.code, e.script]);
  for (const [n, src, script] of srcs) {
    const c = compile(src), M = CK.standardMatch(2);
    const f = CK.staticChecks(src, c).map(x => `static ${x.sev}: ${x.title}`);
    const sim = CK.runScenario(c, { matches: M, script: script || [], end: M[0].end + 3e6 });
    f.push(...CK.runtimeFindings(sim, c, M).map(x => `run ${x.sev}: ${x.title}`));
    if (f.length) console.log('FINDINGS', n.padEnd(26), f.join(' | '));
  }
}
