const { compile } = require('./src/compiler.js');
const fs = require('fs');
for (const f of fs.readdirSync(__dirname + '/sketches')) {
  try { const r = compile(fs.readFileSync(__dirname + '/sketches/' + f, 'utf8')); console.log('OK  ', f, r.js.length, 'chars'); }
  catch (e) { console.log('FAIL', f, 'line', e.line, e.message); if (!e.line) console.log(e.stack); }
}
