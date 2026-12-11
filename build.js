// Build dist/logic-sandbox.html and logic-sandbox/index.html: one self-contained file.
const fs = require('fs');
const path = require('path');
const R = p => fs.readFileSync(path.join(__dirname, p), 'utf8');
const kit = path.join(__dirname, 'examples/kit');
const ex = [
  { name: 'demo-sm', title: 'Demo: state machine (works)', file: 'examples/Demo_State_Machine.ino',
    script: [{ ref: 'trigger', trigger: { sig: 'M2', cond: 'fwd' }, delay: 1500, input: 'B4', action: 'on' }, { ref: 'trigger', trigger: { sig: 'M2', cond: 'stop' }, delay: 300, input: 'B4', action: 'off' }] },
  { name: 'demo-bugs', title: 'Demo: state machine (common bugs)', file: 'examples/Demo_Common_Bugs.ino',
    script: [{ ref: 'trigger', trigger: { sig: 'M2', cond: 'fwd' }, delay: 1500, input: 'B4', action: 'on' }, { ref: 'trigger', trigger: { sig: 'M2', cond: 'stop' }, delay: 300, input: 'B4', action: 'off' }] },
  { name: 'kit-act', title: 'Kit test: Actuators and Inputs', file: kit + '/ME2110_Actuator_and_Inputs.ino',
    script: [{ ref: 'power', t: 3, input: 'B4', action: 'pulse', dur: 500 }, { ref: 'power', t: 5, input: 'B8', action: 'on' }, { ref: 'power', t: 7, input: 'B8', action: 'off' }] },
  { name: 'kit-enc', title: 'Kit test: Encoder', file: kit + '/ME2110_Encoder_Test.ino',
    script: [{ ref: 'power', t: 1, input: 'ENC', action: 'set', value: 200 }, { ref: 'power', t: 4, input: 'ENC', action: 'set', value: -400 }, { ref: 'power', t: 7, input: 'ENC', action: 'set', value: 0 }] },
  { name: 'kit-pot', title: 'Kit test: Potentiometer', file: kit + '/ME2110_Potentiometer_Test.ino',
    script: [{ ref: 'power', t: 1, input: 'POT', action: 'ramp', value: 1023, dur: 5000 }] },
  { name: 'kit-us', title: 'Kit test: Ultrasonic', file: kit + '/ME2110_Ultrasonic_Test.ino',
    script: [{ ref: 'power', t: 1, input: 'US', action: 'ramp', value: 10, dur: 5000 }, { ref: 'power', t: 8, input: 'US', action: 'notarget' }] },
  { name: 'kit-lidar', title: 'Kit test: LIDAR', file: kit + '/ME2110_LIDAR_Test.ino',
    script: [{ ref: 'power', t: 4, input: 'LIDAR', action: 'ramp', value: 100, dur: 5000 }] },
];
const examples = ex.map(e => ({ name: e.name, title: e.title, script: e.script, src: fs.readFileSync(path.isAbsolute(e.file) ? e.file : path.join(__dirname, e.file), 'utf8').replace(/\r\n?/g, '\n') }));
const exJs = `window.SandboxExamples = ${JSON.stringify(examples).replace(/<\//g, '<\\/')};`;
const scripts = [R('src/compiler.js'), R('src/runtime.js'), R('src/checks.js'), R('src/board.js'), R('src/autocomplete.js'), exJs, R('src/learn.js'), R('src/learn_lib.js'), R('src/learn_concepts.js'), R('src/reportsvg.js'), R('src/telemetry.js'), R('src/app.js')]
  .map(s => '(function(){\n' + s.replace(/<\/script/gi, '<\\/script') + '\n})();').join('\n');
const html = R('src/template.html').replace('/*__SCRIPTS__*/', () => scripts);
fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'dist/logic-sandbox.html'), html);
fs.mkdirSync(path.join(__dirname, 'logic-sandbox'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'logic-sandbox/index.html'), html);   // served at me2110.martinjacobson.com/logic-sandbox/
// index.html at the root is the ME2110 landing page. The build never writes it.
console.log('built', (html.length / 1024).toFixed(0), 'KB');
