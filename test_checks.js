const { compile } = require('./src/compiler.js');
const C = require('./src/checks.js');
const fs = require('fs');
const only = process.argv[2];
for (const f of fs.readdirSync('sketches')) {
  if (only && !f.includes(only)) continue;
  const src = fs.readFileSync('sketches/' + f, 'utf8');
  const c = compile(src);
  console.log('\n######## ' + f);
  for (const x of C.staticChecks(src, c)) console.log(`  [static ${x.sev}] ${x.title} (lines ${x.lines.join(',')})`);
  const M = C.standardMatch(2);
  const sim = C.runScenario(c, { matches: M, script: [], end: M[0].end + 3e6 });
  for (const x of C.runtimeFindings(sim, c, M)) console.log(`  [run ${x.sev}] ${x.title} (lines ${x.lines.slice(0,8).join(',')})`);
  const t0 = Date.now();
  for (const r of C.stressTests(c, [], {})) console.log(`  [stress ${r.status}] ${r.name}: ${r.summary}`);
  console.log('  stress wall ms', Date.now() - t0);
}
