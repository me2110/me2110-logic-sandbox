// SD card log import (me2110 v1.3.0 RUN files and Save raw data files): node tests/test_sdlog.js
global.window = {};
require('../src/telemetry.js');
const TM = window.SandboxTelemetry;
const RS = '\x1e';
let fail = 0;
const ok = (name, cond) => { if (!cond) fail++; console.log((cond ? 'ok   ' : 'FAIL ') + name); };
const bytes = s => new TextEncoder().encode(s);
const join = (...b) => { const out = new Uint8Array(b.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of b) { out.set(x, i); i += x.length; } return out; };

// A card file: hello before setup() registers watches, a second hello after, diagnostics,
// a line cut off by the power cut, then erased space (0xFF on this card).
const card = [
  `${RS}H 1 me2110=1.3.0 built= w=`,
  `${RS}#sd open file=RUN_0004.TXT fat=32 mount_ms=40 erase_ms=9 prealloc=16777216 trimmed=RUN_0003.TXT:52224`,
  `${RS}S 1000 c=1 g=0 tr=0 o=0,0,0,0 m1=1,0 m2=1,0 b=-,-,-,-,-,-,-,-,- u=- l=- p=- e=0,0 w= a=0 d=0`,
  `${RS}H 1 me2110=1.3.0 built=Dec  9 2026 08:41:17 w=drive:E,bumps:i`,
  `${RS}S 1050 c=1 g=0 tr=1 o=0,0,0,0 m1=1,0 m2=1,0 b=1,-,-,0,-,-,-,-,- u=- l=- p=- e=0,0 w=0,0 a=1 d=0`,
  `${RS}E 1070 g=1`,
  `${RS}E 1070 w0=0>1`,
  `${RS}E 1070 m1=1,200`,
  `${RS}S 1100 c=1 g=1 tr=1 o=0,0,0,0 m1=1,200 m2=1,0 b=1,-,-,0,-,-,-,-,- u=- l=- p=- e=0,0 w=1,0 a=1 d=0`,
  `${RS}#sd t=5000 wn=31 wmax_us=11 busy=2 over=0 hi=1024 gapmax=3`,
  `${RS}E 1400 w0=1>2`,
  `${RS}S 1450 c=1 g=1 tr=0 o=0,0,0,0 m1=1,0 m2=1,0 b=0,-,-,1,-,-,-,-,- u=- l=- p=- e=0,0 w=2,1 a=1 d=2`,
  `${RS}#sd t=10000 wn=60 wmax_us=14 busy=5 over=2 hi=2048 gapmax=4`,
].join('\n') + `\n${RS}S 1500 c=1 g=0 tr=0 o=0,0`;
const r = TM.parseLog(join(bytes(card), new Uint8Array(2048).fill(0xff)), 'RUN_0004.TXT');
const s = r.sessions[0];
ok('card file: one session', r.format === 'sd' && r.sessions.length === 1);
ok('card file: second hello merged, watches named', s.hello.built.includes('Dec') && s.watches.map(w => w.name).join() === 'drive,bumps');
ok('card file: enum watch is a state machine', s.watches[0].machine === true);
ok('card file: cut-off last line ignored', s.health.frames === 4 && s.now === 450e3);
ok('card file: drive states 0,1,2', (s.tl.state.drive || []).map(x => x[1]).join() === '0,1,2');
ok('card file: one track closure', s.tl.matches.length === 1);
ok('card file: motor driven while gate open', (s.tl.sig.M1 || []).some(x => x[1] === 200));
ok('card file: dropped count summed', s.health.dropped === 2);
ok('card file: SD summary', s.sd && s.sd.open.file === 'RUN_0004.TXT' && s.sd.summary.maxWriteUs === 14 && s.sd.summary.overruns === 2 && s.sd.summary.maxGapMs === 4);
ok('card file: diagnostics not plotted as text', s.tl.serial.length === 0);

// Erased space reading as 0x00 also ends the log.
const r0 = TM.parseLog(join(bytes(card.split('\n').slice(0, 9).join('\n') + '\n'), new Uint8Array(512)), 'RUN_0005.TXT');
ok('card file with 0x00 tail', r0.sessions.length === 1 && r0.sessions[0].health.frames === 3);

// Save raw data format, with a reset between two boots.
const raw = ['# ME2110 Logic Sandbox raw telemetry log', '# columns: ms since first line, frame or text, the line as received (frames without the leading 0x1E)',
  '0\tframe\tH 1 me2110=1.2.0 built=Dec  9 2026 08:41:17 w=drive:E',
  '10\tframe\tS 5000 c=0 g=1 tr=0 o=0,0,0,0 m1=1,0 m2=1,0 b=-,-,-,-,-,-,-,-,- u=- l=- p=- e=0,0 w=0 a=1 d=0',
  '20\ttext\tDRIVE -> FORWARD',
  '60\tframe\tS 5050 c=0 g=1 tr=0 o=0,0,0,0 m1=1,0 m2=1,0 b=-,-,-,-,-,-,-,-,- u=- l=- p=- e=0,0 w=1 a=1 d=0',
  '900\tframe\tH 1 me2110=1.2.0 built=Dec  9 2026 09:00:00 w=drive:E',
  '910\tframe\tS 100 c=0 g=1 tr=0 o=0,0,0,0 m1=1,0 m2=1,0 b=-,-,-,-,-,-,-,-,- u=- l=- p=- e=0,0 w=0 a=1 d=0'].join('\n') + '\n';
const rr = TM.parseLog(bytes(raw), 'teensy-raw.txt');
ok('raw file: two sessions for two builds', rr.format === 'raw' && rr.sessions.length === 2);
ok('raw file: Serial text kept', rr.sessions[0].tl.serial.length === 1);

ok('not a log: no sessions', TM.parseLog(bytes('hello world\n'), 'x.txt').sessions.length === 0);
console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
