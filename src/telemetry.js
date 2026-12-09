// ME2110 Logic Sandbox: live telemetry from a Teensy running me2110 library v1.2.0.
// Web Serial transport, the protocol parser (version 1), and HwSession, which fills the same
// timeline structure (tl) the simulator fills, so the board, timeline, STATE readout and
// Serial Monitor show hardware data without knowing where it came from.
// Telemetry Architecture v0.4, phases 1 and 2.
'use strict';
(function () {
  const TM = window.SandboxTelemetry = {};
  const RS = '\x1e';
  const S = 1e6;
  const PROTOCOL = 1;
  TM.supported = () => typeof navigator !== 'undefined' && 'serial' in navigator;

  // ---------------------------------------------------------------- protocol parsing
  // "H 1 me2110=1.2.0 built=Dec  3 2026 21:14:02 w=drive:E,presses:i"
  function parseHello(line) {
    const m = /^H (\d+)(.*)$/.exec(line); if (!m) return null;
    const rest = m[2];
    const lib = (/ me2110=(\S+)/.exec(rest) || [])[1] || '?';
    const built = ((/ built=(.*?)(?= w=|$)/.exec(rest) || [])[1] || '').trim();
    const ws = (/ w=(\S*)/.exec(rest) || [])[1] || '';
    const watches = ws ? ws.split(',').filter(Boolean).map(x => { const [name, tag] = x.split(':'); return { name, tag: tag || 'i' }; }) : [];
    return { protocol: +m[1], lib, built, watches };
  }
  // "S 123456 c=1 g=1 tr=1 o=1,0,0,1 m1=1,200 ..." or "E 123401 w0=1>2"
  function parseFields(line) {
    const parts = line.split(' '), kind = parts[0], ms = +parts[1], f = {};
    for (let i = 2; i < parts.length; i++) { const p = parts[i], k = p.indexOf('='); if (k > 0) f[p.slice(0, k)] = p.slice(k + 1); }
    return { kind, ms, f };
  }
  const num = s => (s === undefined || s === '-' || s === '') ? null : +s;

  // ---------------------------------------------------------------- session: one boot of one sketch
  class HwSession {
    constructor(hello) {
      this.hw = true;
      this.hello = hello;
      this.textOnly = !!hello.textOnly;   // the sketch prints but does not stream: only its text is shown
      this.watches = hello.watches.map(w => ({ ...w, machine: w.tag === 'E' }));
      this.tl = { sig: {}, cmd: {}, inp: {}, state: {}, gate: [], serial: [], loops: [], matches: [], reads: {}, vars: {}, varsCapped: {} };
      this.now = 0; this.t0 = null; this.lastMs = null;
      this.inputUse = {}; this.isr = {}; this.cov = null; this.error = null; this.lib = null;
      this.config = {}; this.stateNow = {}; this.values = {};
      this.prog = { globals: () => ({ ...this.values }) };
      this.lastT = new Float64Array(1);
      this.cmdNow = { M1: 0, M2: 0, D1: 0, D2: 0, D3: 0, D4: 0 };
      this.gate = true; this.comp = false;
      this.enc = null;
      this.reads = { US: null, LIDAR: null };
      this.health = { frames: 0, stamps: [], dropped: 0, gap: 0, lastFrameAt: performance.now(), started: performance.now() };
    }
    time(ms) {
      if (this.t0 === null) this.t0 = ms;
      const t = Math.max(0, (ms - this.t0) * 1000);
      if (t > this.now) this.now = t;
      return t;
    }
    rec(store, id, v, t) {
      const s = store[id] || (store[id] = []);
      const last = s[s.length - 1];
      if (last && last[1] === v) return false;
      if (last && t < last[0]) t = last[0];
      if (last && last[0] === t) { s.pop(); const prev = s[s.length - 1]; if (prev && prev[1] === v) return true; }
      s.push([t, v, 0, 'hardware']);
      return true;
    }
    // what actually reaches the pins: the command, unless competition mode's gate is holding it off
    applyOutputs(t) {
      const pass = !this.comp || this.gate;
      for (const k of Object.keys(this.cmdNow)) this.rec(this.tl.sig, k, pass ? this.cmdNow[k] : 0, t);
    }
    setCmd(k, v, t) { this.cmdNow[k] = v; this.rec(this.tl.cmd, k, v, t); this.applyOutputs(t); }
    setGate(open, t) {
      if (!this.comp) return;
      this.gate = open;
      const g = this.tl.gate; if (!g.length || g[g.length - 1][1] !== open) g.push([t, open]);
      this.applyOutputs(t);
    }
    setWatch(i, v, t) {
      const w = this.watches[i]; if (!w) return;
      this.values[w.name] = v; this.stateNow[w.name] = v;
      this.rec(w.machine ? this.tl.state : this.tl.vars, w.name, v, t);
    }
    track(v, t) {
      if (!this.rec(this.tl.inp, 'TRACK', v, t)) { const m = this.tl.matches[this.tl.matches.length - 1]; if (m && m.open) m.end = this.now; return; }
      const M = this.tl.matches;
      if (v) M.push({ start: t, end: t, open: true });
      else if (M.length && M[M.length - 1].open) { M[M.length - 1].end = t; M[M.length - 1].open = false; }
    }
    snapshot(ms, f) {
      const t = this.time(ms);
      const h = this.health; h.frames++; h.lastFrameAt = performance.now(); h.stamps.push(h.lastFrameAt); while (h.stamps.length && h.lastFrameAt - h.stamps[0] > 2000) h.stamps.shift();
      if (f.c !== undefined) {
        const comp = f.c === '1';
        if (comp !== this.comp) { this.comp = comp; this.config.compMode = comp ? 1 : undefined; if (comp) { this.gate = f.g === '1'; this.tl.gate.push([t, this.gate]); } this.applyOutputs(t); }
      }
      if (this.comp && f.g !== undefined) this.setGate(f.g === '1', t);
      if (f.tr !== undefined) this.track(f.tr === '1' ? 1 : 0, t);
      if (f.o) f.o.split(',').forEach((v, i) => { if (i < 4) this.setCmd('D' + (i + 1), +v ? 1 : 0, t); });
      for (const m of ['m1', 'm2']) if (f[m]) { const [d, s] = f[m].split(',').map(Number); this.setCmd('M' + m[1], d === 2 ? -s : s, t); }
      if (f.b) f.b.split(',').forEach((v, i) => { const n = i + 1; if (n < 2 || v === '-') return; this.inputUse['B' + n] = 1; this.rec(this.tl.inp, 'B' + n, +v ? 1 : 0, t); });
      for (const [key, id] of [['u', 'US'], ['l', 'LIDAR']]) {
        if (!f[key] || f[key] === '-') continue;
        const [v, age] = f[key].split('@').map(Number), at = Math.max(0, t - (age || 0) * 1000);
        const last = this.reads[id];
        if (!last || Math.abs(last.at - at) > 500) {
          this.reads[id] = { v, at };
          const r = this.tl.reads[id] || (this.tl.reads[id] = []); if (r.length < 60000) r.push([at, v, 0, 'hardware']);
          this.inputUse[id] = 1;
          if (v >= 0) this.rec(this.tl.inp, id, v, at);
        }
      }
      if (num(f.p) !== null) { this.inputUse.POT = 1; this.rec(this.tl.inp, 'POT', num(f.p), t); }
      if (f.e) {
        const [count, dir] = f.e.split(',').map(Number);
        if (this.enc && t > this.enc.t) { const rate = (count - this.enc.count) / ((t - this.enc.t) / S); if (rate || this.enc.rate) { this.inputUse.ENC = 1; this.rec(this.tl.inp, 'ENC', Math.round(rate), t); } this.enc = { count, t, rate }; }
        else this.enc = { count, t, rate: 0 };
        this.values.encoderCount = count; this.values.encoderDir = dir;
        if (this.rec(this.tl.inp, 'ENCN', count, t) && (this.tl.inp.ENCN || []).length > 1) this.inputUse.ENC = 1;
      }
      if (f.w !== undefined && f.w !== '') f.w.split(',').forEach((v, i) => this.setWatch(i, +v, t));
      if (f.a !== undefined) h.gap = +f.a;
      if (f.d !== undefined) h.dropped += +f.d;
      const M = this.tl.matches[this.tl.matches.length - 1]; if (M && M.open) M.end = this.now;
    }
    event(ms, f) {
      const t = this.time(ms);
      for (const [k, v] of Object.entries(f)) {
        if (k[0] === 'w') { const i = +k.slice(1), nv = +(v.split('>')[1]); if (!Number.isNaN(nv)) this.setWatch(i, nv, t); }
        else if (k === 'm1' || k === 'm2') { const [d, s] = v.split(',').map(Number); this.setCmd('M' + k[1], d === 2 ? -s : s, t); }
        else if (k[0] === 'o') this.setCmd('D' + k.slice(1), +v ? 1 : 0, t);
        else if (k === 'g') this.setGate(v === '1', t);
      }
    }
    text(s) { this.tick(); const S_ = this.tl.serial; if (S_.length < 20000) S_.push([this.now, s, 0]); }
    // a text-only session has no frames to keep time, so it follows the clock
    tick() { if (this.textOnly) this.now = Math.max(this.now, (performance.now() - this.health.started) * 1000); }
    rate() { const h = this.health; return h.stamps.length > 1 ? (h.stamps.length - 1) / ((h.stamps[h.stamps.length - 1] - h.stamps[0]) / 1000) : 0; }
  }
  TM.HwSession = HwSession;

  // ---------------------------------------------------------------- recordings from a file
  // Opens an SD card log (RUN_nnnn.TXT, written by me2110 v1.3.0) or a Save raw data file.
  // An SD log is the USB byte stream itself: frames start with 0x1E, one per line. Lines starting
  // 0x1E# are logger diagnostics, kept in session.sd and never plotted. The card's unused space
  // after the data reads as 0x00 or 0xFF, which ends the log. A raw data file has tab columns:
  // ms, frame or text, line.
  // bytes: Uint8Array of the file. Returns { sessions: [HwSession...], format: 'sd' | 'raw', ignored }.
  TM.parseLog = function (bytes, fileName) {
    let end = bytes.length;
    for (let i = 0; i < bytes.length; i++) if (bytes[i] === 0x00 || bytes[i] === 0xff) { end = i; break; }
    let text = new TextDecoder('utf-8').decode(bytes.subarray(0, end));
    const cut = text.lastIndexOf('\n'); text = cut < 0 ? '' : text.slice(0, cut + 1);   // drop a line cut off by a power loss
    const lines = text.split('\n'); lines.pop();
    const raw = /^\d+\t(frame|text)\t/;
    const format = lines.length && lines.slice(0, 5).some(l => raw.test(l)) ? 'raw' : 'sd';
    const sessions = []; let sess = null, lastMs = null, ignored = 0;
    const sdInfo = () => sess.sd || (sess.sd = { file: fileName || '', open: null, stats: [], full: false });
    const start = h => { sess = new HwSession(h); sess.offline = true; sess.fileName = fileName || ''; sessions.push(sess); lastMs = null; };
    const fieldsOf = str => { const f = {}; for (const p of str.trim().split(/\s+/)) { const k = p.indexOf('='); if (k > 0) f[p.slice(0, k)] = p.slice(k + 1); } return f; };
    for (let line of lines) {
      line = line.replace(/\r$/, '');
      let kind = 'text';
      if (format === 'raw') { const m = raw.exec(line); if (!m) continue; kind = m[1]; line = line.slice(m[0].length); }
      else if (line[0] === RS) { kind = 'frame'; line = line.slice(1); }
      if (kind === 'text') { if (sess) sess.text(line); continue; }
      const c = line[0];
      if (c === 'H') {
        const h = parseHello(line); if (!h || h.protocol !== PROTOCOL) { ignored++; continue; }
        // The library writes a new hello when setup() adds a watch after the card opened.
        // Same sketch and the earlier watch list as a prefix: update the session in place.
        const same = sess && (!sess.hello.built || sess.hello.built === h.built) && sess.watches.every((w, i) => h.watches[i] && h.watches[i].name === w.name);
        if (same) {
          sess.hello = h;
          sess.watches = h.watches.map((w, i) => sess.watches[i] && sess.watches[i].name === w.name ? { ...sess.watches[i], tag: w.tag } : { ...w, machine: w.tag === 'E' });
        } else { const old = sess && sess.sd; start(h); if (old && format === 'sd') sess.sd = old; }
        continue;
      }
      if (c === '#') {
        if (!sess || !/^#sd\b/.test(line)) continue;
        const sd = sdInfo(), rest = line.slice(3).trim();
        if (/^open\b/.test(rest)) sd.open = fieldsOf(rest.slice(4));
        else if (/^full\b/.test(rest)) sd.full = true;
        else { const f = fieldsOf(rest); const st = {}; for (const k in f) st[k] = +f[k]; sd.stats.push(st); }
        continue;
      }
      if (c !== 'S' && c !== 'E') { ignored++; continue; }
      if (!sess) { ignored++; continue; }   // frames before any hello cannot be named
      const { kind: k, ms, f } = parseFields(line);
      if (!Number.isFinite(ms)) { ignored++; continue; }
      if (lastMs !== null && ms + 1000 < lastMs) { start(sess.hello); }   // millis() went back: the Teensy restarted
      lastMs = ms;
      if (k === 'S') sess.snapshot(ms, f); else sess.event(ms, f);
    }
    for (const s_ of sessions) {
      const M = s_.tl.matches[s_.tl.matches.length - 1]; if (M && M.open) { M.end = s_.now; }
      if (s_.sd) {   // totals for the summary: counters are cumulative, wmax and gapmax per 5 s
        const st = s_.sd.stats, last = st[st.length - 1] || {};
        s_.sd.summary = { sectors: last.wn || 0, overruns: last.over || 0, busy: last.busy || 0, maxWriteUs: Math.max(0, ...st.map(x => x.wmax_us || 0)), maxGapMs: Math.max(0, ...st.map(x => x.gapmax || 0)), peakBuffer: Math.max(0, ...st.map(x => x.hi || 0)) };
      }
    }
    return { sessions: sessions.filter(x => x.health.frames > 0), format, ignored };
  };
  TM.parseHello = parseHello;
  TM.parseFields = parseFields;

  // ---------------------------------------------------------------- link: Web Serial port, demux, commands
  // Events for the app: status(state, detail), hello(hello), session(sess), text(s), frame()
  class Link {
    constructor(on) {
      this.on = on; this.port = null; this.reader = null; this.state = 'idle'; this.session = null;
      this.textBuf = ''; this.frameBuf = ''; this.inFrame = false; this.helloTimer = 0; this.retry = 0; this.preText = [];
      this.decoder = null; this.closing = false; this.lastMs = null;
      if (TM.supported()) {
        navigator.serial.addEventListener('connect', e => { if (this.state === 'lost' && this.sameDevice(e.target)) { this.port = e.target; this.open(true); } });
        navigator.serial.addEventListener('disconnect', e => { if (this.port && e.target === this.port && this.state !== 'idle') this.lost('The Teensy disconnected. It reconnects on its own after an upload or when plugged back in.'); });
      }
    }
    sameDevice(p) { if (!this.info || !p.getInfo) return true; const i = p.getInfo(); return i.usbVendorId === this.info.usbVendorId && i.usbProductId === this.info.usbProductId; }
    async connect() {
      if (!TM.supported()) { this.on.status('unsupported'); return; }
      let port = null;
      try {
        const known = await navigator.serial.getPorts();
        port = known.find(p => { const i = p.getInfo ? p.getInfo() : {}; return i.usbVendorId === 0x16C0; }) || null;
        if (!port) port = await navigator.serial.requestPort({ filters: [{ usbVendorId: 0x16C0 }] });
      } catch (e) { this.on.status('cancelled', e && e.message); return; }
      this.port = port; this.info = port.getInfo ? port.getInfo() : null;
      await this.open(false);
    }
    async open(again) {
      this.state = 'opening'; this.on.status('opening');
      try { await this.port.open({ baudRate: 115200 }); }
      catch (e) {
        // already open (a second click), or held by another program
        if (!/already open/i.test(String(e && e.message))) { this.state = 'idle'; this.on.status('busy', e && e.message); return; }
      }
      try { await this.port.setSignals({ dataTerminalReady: true, requestToSend: true }); } catch (_) { }
      this.state = 'waiting'; this.closing = false; this.session = null; this.tries = 0;
      this.textBuf = ''; this.frameBuf = ''; this.inFrame = false; this.decoder = new TextDecoder();
      this.on.status(again ? 'reconnected' : 'connected');
      this.readLoop();
      this.ask();
    }
    // Ask for hello and the stream; repeat until the sketch answers (it listens during library calls).
    // Every hello starts a new session, so once frames flow the hello is never asked for again: a
    // Teensy that restarts is caught by millis() going back (frame), and a USB reconnect by open().
    // After four unanswered tries the sketch is taken to have telemetry off: its text is shown on its
    // own, and the check repeats every 10 s, since a sketch that reads Serial also receives these bytes.
    ask() {
      clearTimeout(this.helloTimer);
      this.tries = (this.tries || 0) + 1;
      this.send('?H').then(() => this.send('?S 50'));
      this.helloTimer = setTimeout(() => this.check(), this.tries < 4 ? 1500 : 10000);
    }
    check() {
      clearTimeout(this.helloTimer);
      if (this.state === 'waiting') {
        if (!this.session) this.textSession();
        this.on.status('nohello'); this.ask(); return;
      }
      // no frames for 3 s: the sketch may be blocked, or it restarted and stopped streaming.
      // ?S restarts the stream without a hello; a restarted Teensy then shows as millis() going back.
      if (this.state === 'streaming' && performance.now() - this.lastFrameAt > 3000) this.send('?S 50');
      if (this.state !== 'idle' && this.state !== 'lost') this.helloTimer = setTimeout(() => this.check(), 2000);
    }
    async send(cmd) {
      if (!this.port || !this.port.writable) return;
      let w = null;
      try { w = this.port.writable.getWriter(); await w.write(new TextEncoder().encode(RS + cmd + '\n')); }
      catch (_) { }
      finally { if (w) try { w.releaseLock(); } catch (_) { } }
    }
    async readLoop() {
      const port = this.port;
      while (port && port.readable && !this.closing) {
        let reader;
        try { reader = this.reader = port.readable.getReader(); } catch (_) { break; }
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) this.feed(this.decoder.decode(value, { stream: true }));
          }
        } catch (e) {
          if (!this.closing) { this.lost('The connection to the Teensy dropped.'); }
        } finally { try { reader.releaseLock(); } catch (_) { } }
        if (this.closing) break;
      }
    }
    // Split the byte stream: frames run from 0x1E to the end of the line, everything else is console text.
    feed(str) {
      for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (this.inFrame) {
          if (ch === '\n') { this.inFrame = false; const f = this.frameBuf; this.frameBuf = ''; this.frame(f); }
          else if (ch !== '\r') { this.frameBuf += ch; if (this.frameBuf.length > 4096) { this.inFrame = false; this.frameBuf = ''; } }
        } else if (ch === RS) { this.inFrame = true; this.frameBuf = ''; }
        else if (ch === '\n') { const s = this.textBuf; this.textBuf = ''; this.textLine(s); }
        else if (ch !== '\r') this.textBuf += ch;
      }
    }
    // the last few minutes of bytes as text, for a bug report: Hardware tab, Save raw data
    keep(kind, line) { const r = this.raw || (this.raw = []); r.push([performance.now(), kind, line]); if (r.length > 6000) r.splice(0, r.length - 6000); }
    rawLog() {
      const r = this.raw || [], t0 = r.length ? r[0][0] : 0;
      return ['# ME2110 Logic Sandbox raw telemetry log', '# columns: ms since first line, frame or text, the line as received (frames without the leading 0x1E)', ...r.map(([t, k, l]) => `${(t - t0).toFixed(0)}\t${k}\t${l}`)].join('\n') + '\n';
    }
    textLine(s) {
      this.keep('text', s);
      if (this.session) this.session.text(s);
      else { this.preText.push(s); if (this.preText.length > 200) this.preText.shift(); }
      this.on.text(s);
    }
    frame(line) {
      this.keep('frame', line);
      this.lastFrameAt = performance.now();
      if (line[0] === 'H') {
        const h = parseHello(line); if (!h) return;
        if (h.protocol !== PROTOCOL) { this.on.status('protocol', h); return; }
        // a new build, or the same build after a reset, starts a fresh session
        this.newSession(h, 'hello');
        return;
      }
      if (line[0] !== 'S' && line[0] !== 'E') return;
      const { kind, ms, f } = parseFields(line);
      if (!this.session || this.session.textOnly) { if (kind === 'S') this.send('?H'); return; }   // stream without a hello: ask for one
      if (this.lastMs !== null && ms + 1000 < this.lastMs) { this.send('?H'); this.lastMs = ms; return; }   // millis() went back: the Teensy restarted
      this.lastMs = ms;
      if (this.state !== 'streaming') { this.state = 'streaming'; this.on.status('streaming'); }
      if (kind === 'S') this.session.snapshot(ms, f); else this.session.event(ms, f);
      this.on.frame();
    }
    // telemetry is off in this sketch: show what it prints, timed by the clock
    textSession() {
      const s = new HwSession({ protocol: PROTOCOL, lib: '', built: '', watches: [], textOnly: true });
      for (const t of this.preText.splice(0)) s.text(t);
      this.session = s; this.lastMs = null;
      this.on.session(s, 'text');
    }
    newSession(h, why) {
      const s = new HwSession(h);
      for (const t of this.preText.splice(0)) s.text(t);
      this.session = s; this.lastMs = null;
      this.state = 'streaming';
      this.on.session(s, why);
      this.on.status('streaming');
    }
    lost(msg) {
      if (this.state === 'idle') return;
      this.state = 'lost'; clearTimeout(this.helloTimer);
      this.on.status('lost', msg);
    }
    async disconnect() {
      clearTimeout(this.helloTimer);
      if (!this.port) { this.state = 'idle'; this.on.status('idle'); return; }
      try { await this.send('?X'); } catch (_) { }
      this.closing = true; this.state = 'idle';
      try { if (this.reader) await this.reader.cancel(); } catch (_) { }
      try { await this.port.close(); } catch (_) { }
      this.on.status('idle');
    }
  }
  TM.Link = Link;

  // ---------------------------------------------------------------- names for what the Teensy sends
  // Order of trust: the sketch in the editor, then names the student typed, then plain numbers.
  // resolve(info, watches, stored) -> { byName: { watchName: { machine, names: {value: name}, from } }, mismatch: [...] }
  TM.resolve = function (info, watches, stored) {
    const out = { byName: {}, mismatch: [], matched: 0 };
    const map = {};
    if (info) {
      for (const w of info.watches || []) map[w.label] = w.var;
      for (const n of Object.keys(info.globals || {})) if (!(n in map)) map[n] = n;
    }
    for (const w of watches) {
      const st = (stored && stored[w.name]) || {};
      const r = { machine: st.machine !== undefined ? !!st.machine : w.tag === 'E', names: { ...(st.names || {}) }, from: Object.keys(st.names || {}).length ? 'typed' : 'none' };
      if (info) {
        const v = map[w.name];
        if (!v || !info.globals[v]) out.mismatch.push(w.name);
        else {
          out.matched++;
          const g = info.globals[v], sv = (info.stateVars || []).find(s => s.name === v);
          const en = sv && sv.enumName ? sv.enumName : (info.enumNames && info.enumNames[g.type] ? g.type : null);
          if (en && info.enumNames[en]) { r.names = { ...info.enumNames[en] }; r.from = 'sketch'; }
          if (st.machine === undefined) r.machine = !!sv || w.tag === 'E';
          if (r.from === 'sketch' && st.names) r.changed = Object.entries(st.names).filter(([k, n]) => r.names[k] !== undefined && r.names[k] !== n).map(([k, n]) => `${n} → ${r.names[k]}`);
        }
      }
      out.byName[w.name] = r;
    }
    return out;
  };
  // "enum DriveState { IDLE, APPROACH, STOPPED = 5 };" -> { 0: 'IDLE', 1: 'APPROACH', 5: 'STOPPED' }
  TM.namesFromEnum = function (text, compile) {
    const m = /enum\s+(?:class\s+)?(\w+)?\s*(?::\s*\w+\s*)?\{[^}]*\}/.exec(text);
    if (!m) return null;
    try {
      const c = compile(m[0].replace(/;?\s*$/, ';') + '\nvoid setup() {}\nvoid loop() {}\n');
      const en = c.info.enumNames || {};
      const k = Object.keys(en)[0];
      return k ? en[k] : null;
    } catch (_) { return null; }
  };
})();
