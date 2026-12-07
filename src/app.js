// ME2110 Logic Sandbox: application UI.
'use strict';
(function () {
  const { compile } = window.SandboxCompiler;
  const { Sim, S, MS } = window.SandboxRuntime;
  const C = window.SandboxChecks;
  const B = window.SandboxBoard;
  const $ = s => document.querySelector(s);
  const LH = 18; // editor line height (px)
  const END_US = 45 * S;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('me2110sandbox:' + k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem('me2110sandbox:' + k, JSON.stringify(v)); } catch (_) { } },
  };

  // ------------------------------------------------------------------ state
  const app = {
    compiled: null, sim: null, mainSim: null, mode: 'idle', cursor: 0,
    view: { t0: 0, t1: END_US }, findings: [], stress: [], sel: { lines: [], err: 0 },
    playing: false, speed: 1, live: null, viewing: null, dirty: true,
    script: store.get('script', null),
    watchVars: new Set(store.get('watchVars', [])),
    inputs: store.get('inputs', null),
  };
  // results per source (see setSource); the one not selected waits here
  const tabState = { code: {}, builder: {} };
  const defaultInputs = () => ({ buttons: { 2: false, 3: false, 4: false, 5: false, 6: false, 7: false, 8: false, 9: false }, pot: 512, us: { cm: 100, noTarget: false, unplugged: false, noise: true }, lidar: { mm: 500, noTarget: false, unplugged: false, noise: true }, enc: 0, chatter: true, v2: true, v3: true });
  if (!app.inputs) app.inputs = defaultInputs();
  // Contact bounce became the default in v1.1 of the sandbox; apply it once to saved settings.
  if (!app.inputs.v2) { app.inputs.chatter = true; app.inputs.v2 = true; store.set('inputs', app.inputs); }
  // Sensor noise became the default in a later update; apply it once to saved settings.
  if (!app.inputs.v3) { app.inputs.us = { ...app.inputs.us, noise: true }; app.inputs.lidar = { ...app.inputs.lidar, noise: true }; app.inputs.v3 = true; store.set('inputs', app.inputs); }

  // ------------------------------------------------------------------ editor
  const ta = $('#code'), gutter = $('#gutter'), hl = $('#hl'), codehl = $('#codehl');
  // Syntax colors follow the Arduino IDE 2 "Dark" theme token rules.
  const KW = new Set('if else switch case default break continue return while do for goto try catch throw new delete'.split(' '));
  const TY = new Set('void bool char short int long float double signed unsigned const static volatile enum struct class union auto register extern inline constexpr typedef size_t uint8_t int8_t uint16_t int16_t uint32_t int32_t uint64_t int64_t'.split(' '));
  const CONSTW = new Set(['true', 'false', 'nullptr']);
  const escH = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function highlight(src) {
    let out = '', i = 0, n = src.length, lineStart = true;
    const span = (cls, txt) => `<span class="${cls}">${escH(txt)}</span>`;
    const re = { id: /[A-Za-z_]\w*/y, num: /(?:0[xX][0-9a-fA-F]+|0[bB][01]+|\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)[uUlLfF]*/y, ws: /[ \t]+/y };
    while (i < n) {
      const c = src[i], d = src[i + 1];
      if (c === '\n') { out += c; i++; lineStart = true; continue; }
      if (c === ' ' || c === '\t') { re.ws.lastIndex = i; const m = re.ws.exec(src); out += m[0]; i += m[0].length; continue; }
      if (c === '/' && d === '/') { let j = src.indexOf('\n', i); if (j < 0) j = n; out += span('c', src.slice(i, j)); i = j; continue; }
      if (c === '/' && d === '*') { let j = src.indexOf('*/', i + 2); j = j < 0 ? n : j + 2; out += span('c', src.slice(i, j)); i = j; lineStart = false; continue; }
      if (c === '#' && lineStart) {
        const m = /#\s*(\w+)/y; m.lastIndex = i; const r = m.exec(src);
        if (r) {
          out += span('k', r[0]); i += r[0].length;
          if (r[1] === 'include') { const q = /\s*(<[^>\n]*>?|"[^"\n]*"?)/y; q.lastIndex = i; const rr = q.exec(src); if (rr) { const lead = rr[0].slice(0, rr[0].length - rr[1].length); out += lead + span('s', rr[1]); i += rr[0].length; } }
          if (r[1] === 'define' || r[1] === 'ifdef' || r[1] === 'ifndef' || r[1] === 'undef') { const q = /(\s*)([A-Za-z_]\w*)/y; q.lastIndex = i; const rr = q.exec(src); if (rr) { out += rr[1] + span('m', rr[2]); i += rr[0].length; } }
          lineStart = false; continue;
        }
      }
      lineStart = false;
      if (c === '"' || c === "'") {
        let j = i + 1; while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
        if (src[j] === c) j++;
        out += span('s', src.slice(i, j)); i = j; continue;
      }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(d))) { re.num.lastIndex = i; const m = re.num.exec(src); if (m) { out += span('s', m[0]); i += m[0].length; continue; } }
      if (/[A-Za-z_]/.test(c)) {
        re.id.lastIndex = i; const w = re.id.exec(src)[0]; i += w.length;
        if (KW.has(w)) out += span('k', w);
        else if (TY.has(w)) out += span('t', w);
        else if (CONSTW.has(w)) out += span('s', w);
        else { let j = i; while (src[j] === ' ' || src[j] === '\t') j++; out += src[j] === '(' ? span('f', w) : escH(w); }
        continue;
      }
      out += escH(c); i++;
    }
    return out + '\n';
  }
  let hlQueued = false;
  function renderCode() {
    if (hlQueued) return; hlQueued = true;
    requestAnimationFrame(() => { hlQueued = false; codehl.innerHTML = highlight(ta.value); syncScroll(); });
  }
  function lineCount() { return ta.value.split('\n').length; }
  function renderGutter() {
    const n = lineCount();
    // the editor always shows the Code source's results, even while the toggle is set to the State Builder
    const st = isB() ? { sim: null, compiled: null, stmtSet: null, dirty: true, sel: { lines: [], err: 0 }, ...tabState.code } : app;
    const live = isB() ? null : app.live, act = isB() ? null : app.activeLines;
    const showCov = app.showCov !== false && st.sim && !st.sim.error && !live && !st.dirty;
    const cov = showCov ? st.sim.cov : null;
    const stmt = st.compiled ? st.stmtSet : null;
    let html = '', nNever = 0;
    for (let i = 1; i <= n; i++) {
      let cls = 'gl', tip = '';
      if (st.sel.err === i) cls += ' err';
      else if (st.sel.lines.includes(i)) cls += ' sel';
      if (act && act.has(i)) { cls += ' act'; tip = 'Ran in the last 0.3 s'; }
      if (cov && stmt && stmt.has(i)) {
        if (cov[i]) { cls += ' ran'; tip = 'This line ran'; }
        else { cls += ' never'; tip = 'This line never ran in this run'; nNever++; }
      }
      html += `<div class="${cls}" data-l="${i}"${tip ? ` title="${tip}"` : ''}>${i}</div>`;
    }
    const cb = $('#covbar');
    if (cov && stmt) {
      cb.style.display = 'flex';
      $('#covcount').textContent = nNever ? `${nNever} line${nNever > 1 ? 's' : ''} never ran in this run` : 'Every line ran in this run';
      $('#covcount').className = nNever ? 'covn' : 'covok';
    } else if (app.showCov === false && st.sim && !live) { cb.style.display = 'flex'; $('#covcount').textContent = 'Coverage hidden'; $('#covcount').className = ''; }
    else cb.style.display = 'none';
    gutter.innerHTML = html;
    let h = '';
    const tags = [];
    for (let i = 1; i <= n; i++) {
      let cls = '';
      if (st.sel.err === i) cls = 'err';
      else if (st.sel.lines.includes(i)) cls = 'sel';
      else if (act && act.has(i)) cls = 'cur';
      else if (cov && stmt && stmt.has(i) && !cov[i]) cls = 'never';
      if (cls === 'never' || cls === 'cur') tags.push([i, cls]);
      if (cls) h += `<div class="hll ${cls}" style="top:${(i - 1) * LH}px"></div>`;
    }
    hl.innerHTML = h;
    app.lineTags = tags;
    placeTags();
    syncScroll();
  }
  // Line tags ("never ran", "running now") sit just past the end of the line's text; on long lines they pin to the right edge.
  const ltags = $('#ltags');
  let charW = 0;
  function measureChar() { const sp = document.createElement('span'); sp.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:inherit;letter-spacing:0'; sp.textContent = 'x'.repeat(100); ta.parentElement.appendChild(sp); charW = sp.getBoundingClientRect().width / 100; sp.remove(); }
  function placeTags() {
    if (!charW) measureChar();
    const lines = ta.value.split('\n');
    const visRight = ta.scrollLeft + ta.clientWidth - 12;
    let html = '';
    for (const [i, cls] of app.lineTags || []) {
      const label = cls === 'never' ? 'never ran' : 'running now', tw = label.length * 6 + 16;
      let col = 0; for (const ch of (lines[i - 1] || '').replace(/\s+$/, '')) col += ch === '\t' ? 2 - (col % 2) : 1;
      const x = Math.min(10 + col * charW + 16, visRight - tw);
      html += `<span class="${cls === 'never' ? 'nrtag' : 'rntag'}" style="left:${Math.max(10, x).toFixed(1)}px;top:${(i - 1) * LH + 1}px">${label}</span>`;
    }
    ltags.innerHTML = html;
  }
  window.addEventListener('resize', () => { charW = 0; placeTags(); });
  function syncScroll() {
    gutter.style.transform = `translateY(${-ta.scrollTop}px)`;
    hl.style.transform = `translateY(${-ta.scrollTop}px)`;
    codehl.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`;
    ltags.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`;
    if (ta.scrollLeft !== (app.lastScrollLeft || 0)) { app.lastScrollLeft = ta.scrollLeft; placeTags(); }
  }
  ta.addEventListener('scroll', syncScroll);
  ta.addEventListener('input', () => { checkImport(); renderCode(); store.set('src', ta.value); try { hwRenameSoon(); } catch (_) { } if (isB()) { tabState.code.dirty = true; tabState.code.sel = { lines: [], err: 0 }; } else { app.dirty = true; app.sel = { lines: [], err: 0 }; setStatus('Edited. Run a match to test the new code.'); } renderGutter(); });
  ta.addEventListener('keydown', e => {
    if (e.key === 'Escape') { ta._tabOut = true; return; }
    if (e.key === 'Tab') { if (ta._tabOut) { ta._tabOut = false; return; } e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
    else if (e.key !== 'Shift') ta._tabOut = false;
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runFromPage(); }
  });
  $('#covtoggle').addEventListener('change', e => { app.showCov = e.target.checked; renderGutter(); });
  window.SandboxAutocomplete.install(ta, { lineHeight: LH });
  gutter.addEventListener('click', e => { const l = +e.target.dataset.l; if (l) selectLines([l], false); });
  function selectLines(lines, scroll = true, err = 0) {
    if (isB()) { app.sel = { lines: lines.filter(Boolean), err }; SB.showLines([...lines, err].filter(Boolean)); return; }
    app.sel = { lines: lines.filter(Boolean), err };
    renderGutter();
    if (scroll && (lines[0] || err)) {
      const l = err || lines[0];
      const top = (l - 1) * LH, h = ta.clientHeight;
      if (top < ta.scrollTop + 10 || top > ta.scrollTop + h - 40) ta.scrollTop = Math.max(0, top - h / 3);
      syncScroll();
    }
  }

  // ------------------------------------------------------------------ examples
  const EX = window.SandboxExamples;
  const exSel = $('#examples');
  for (const ex of EX) { const o = document.createElement('option'); o.value = ex.name; o.textContent = ex.title; exSel.appendChild(o); }
  exSel.addEventListener('change', () => {
    const ex = EX.find(x => x.name === exSel.value); if (!ex) return;
    app.undo = { src: ta.value, script: JSON.parse(JSON.stringify(app.script || [])) };
    loadSketch(ex.src, ex.script || []);
    setStatus(`Loaded "${ex.title}". Press Quick Match. Restore previous sketch brings back the code that was replaced.`);
    $('#restore').style.display = '';
    exSel.value = '';
  });
  $('#restore').addEventListener('click', () => { if (!app.undo) return; loadSketch(app.undo.src, app.undo.script); app.undo = null; $('#restore').style.display = 'none'; });
  function loadSketch(src, script) {
    if (isB()) setSource('code');   // a sketch loaded into the editor is the program to run next
    stopLive();
    ta.value = src; ta.scrollTop = 0; store.set('src', src); renderCode();
    checkImport();
    if (script) setSharedScript(script);
    app.dirty = true; app.sim = null; app.findings = []; app.stress = []; app.sel = { lines: [], err: 0 };
    renderGutter(); renderFindings(); renderStress(); draw();
    setStatus('Sketch loaded. Press Quick Match.');
  }
  function tryScenarioPaste() {
    const v = ta.value.trim();
    if (!v.startsWith('{')) return false;
    try { const j = JSON.parse(v); if (typeof j.src !== 'string') return false; loadSketch(j.src, j.script || []); if (j.inputs) { app.inputs = j.inputs; store.set('inputs', j.inputs); renderInputs(); } return true; } catch (_) { return false; }
  }
  $('#fileinput').addEventListener('change', e => {
    const f = e.target.files[0]; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      if (f.name.endsWith('.json')) { try { const j = JSON.parse(r.result); loadSketch(j.src || '', j.script || []); if (j.inputs) { app.inputs = j.inputs; store.set('inputs', j.inputs); renderInputs(); } } catch (err) { setStatus('Could not read that scenario file.', 'bad'); } }
      else loadSketch(r.result, null);
    };
    r.readAsText(f); e.target.value = '';
  });
  $('#savescen').addEventListener('click', async () => {
    const text = JSON.stringify({ src: ta.value, script: app.script, inputs: app.inputs, saved: new Date().toISOString() });
    let copied = false;
    try { await navigator.clipboard.writeText(text); copied = true; } catch (_) { }
    try { const blob = new Blob([text], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'logic-sandbox-scenario.json'; document.body.appendChild(a); a.click(); a.remove(); } catch (_) { }
    flashCopied($('#savescen'), copied);
    setStatus(copied ? 'Scenario copied (sketch, input script and starting conditions). Paste it into the Sketch box and press Quick Match to restore it, or save it as a .json file.' : 'Copy was blocked by the browser. Select all text in the Sketch box to copy the code instead.', copied ? 'good' : 'warn');
  });

  $('#ccopy').addEventListener('click', async () => {
    if (!ta.value.trim()) { setStatus('The sketch is empty. Paste or write code first.', 'warn'); return; }
    let ok = false;
    try { await navigator.clipboard.writeText(ta.value); ok = true; } catch (_) { }
    flashCopied($('#ccopy'), ok);
    setStatus(ok ? 'Sketch copied. Paste it into the Arduino IDE.' : 'Copy was blocked by the browser. Click in the sketch, press Ctrl+A, then Ctrl+C.', ok ? 'good' : 'warn');
  });
  // brief "Copied" label on a copy button; the width is held so the toolbar does not shift
  function flashCopied(btn, ok) {
    if (!btn._label) btn._label = btn.innerHTML;
    clearTimeout(btn._flash);
    btn.style.minWidth = btn.offsetWidth + 'px';
    const check = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>';
    btn.innerHTML = (btn.querySelector('svg') ? check : '') + (ok ? 'Copied' : 'Copy blocked');
    btn.classList.add('copied');
    btn._flash = setTimeout(() => { btn.innerHTML = btn._label; btn.style.minWidth = ''; btn.classList.remove('copied'); }, 1600);
  }

  // ------------------------------------------------------------------ status
  // One status bar; each tab remembers its own last message.
  function setStatus(msg, kind) { app._st = [msg, kind || '']; showStatus(); }
  function showStatus() { const s = $('#status'), m = app._st || ['', '']; s.textContent = m[0]; s.title = m[0]; s.className = 'status ' + m[1]; }
  const isB = () => app.tab === 'builder';
  function srcText() { return isB() ? SB.generated().code : ta.value; }

  // ------------------------------------------------------------------ compile & run
  function doCompile() {
    if (isB()) {
      SB.fresh();
      const errs = SB.problems().filter(x => x.sev === 'error');
      if (errs.length) { setStatus(`Fix ${errs.length} problem${errs.length > 1 ? 's' : ''} in the diagram first: ${SG.plain(errs[0].msg)}`, 'bad'); SB.select(errs[0].ref); return null; }
    }
    try {
      const c = compile(srcText());
      app.compiled = c; app.stmtSet = C.stmtLines(c.js); app.dirty = false;
      return c;
    } catch (e) {
      app.compiled = null; app.sim = null;
      const line = e.line || 0;
      app.findings = [{ sev: 'error', id: 'compile', title: 'Compile error' + (line ? ` on line ${line}` : ''), msg: e.message, lines: line ? [line] : [] }];
      if (!e.line) console.error(e);
      selectLines([], true, line);
      renderFindings(); app.stress = []; renderStress(); draw(); setDock('findings');
      setStatus(`Compile error${line ? ` on line ${line}` : ''}: ${e.message}`, 'bad');
      return null;
    }
  }
  function simOpts() {
    const i = app.inputs;
    return { pot: i.pot, us: { ...i.us }, lidar: { ...i.lidar }, switchBounce: !!i.chatter, watchVars: [...app.watchVars] };
  }
  function scenarioCfg(matches, end) {
    const i = app.inputs;
    const extra = [];
    if (i.enc) extra.push({ ref: 'power', t: 0.001, input: 'ENC', action: 'set', value: i.enc });
    return { matches, script: app.script, inputs: simOpts(), buttons: { ...i.buttons }, chatterMs: 0, extra, end };
  }
  function recordInitial(sim) {
    const i = app.inputs;
    sim.recInput('TRACK', 0, 'init');
    for (let b = 2; b <= 9; b++) sim.recInput('B' + b, i.buttons[b] ? 1 : 0, 'init');
    sim.recInput('POT', i.pot, 'init'); sim.recInput('US', i.us.cm, 'init'); sim.recInput('LIDAR', i.lidar.mm, 'init'); sim.recInput('ENC', 0, 'init');
  }
  function runMatch() {
    stopLive();
    if (!isB() && tryScenarioPaste()) setStatus('Scenario restored from pasted text.');
    const c = doCompile(); if (!c) return;
    const M = C.standardMatch(2);
    const cfg = scenarioCfg(M, END_US);
    const sim = new Sim(c, { ...cfg.inputs, buttons: cfg.buttons });
    recordInitial(sim);
    sim.scheduleMatches(M, cfg.chatterMs);
    sim.loadScript([...cfg.script, ...cfg.extra], M);
    const t0 = performance.now();
    sim.runUntil(cfg.end);
    const wall = performance.now() - t0;
    app.sim = sim; app.mainSim = sim; app.viewing = null; app.runs = (app.runs || 0) + 1; app.fromLive = false;
    app.findings = [...C.staticChecks(srcText(), c), ...C.runtimeFindings(sim, c, M)];
    const order = { error: 0, warn: 1, info: 2 };
    app.findings.sort((a, b) => order[a.sev] - order[b.sev]);
    app.view = { t0: 0, t1: END_US };
    app.cursor = sim.error ? sim.now : M[0].start;
    app.mode = 'replay';
    app.stress = []; renderStress();
    if (sim.error) { selectLines([], true, sim.error.line); setStatus(`Stopped at ${C.sec(sim.now)} with an error on line ${sim.error.line}: ${sim.error.message}`, 'bad'); }
    else {
      selectLines([], false);
      const w = app.findings.filter(f => f.sev === 'warn').length;
      setStatus(`Match complete: 45 s simulated in ${Math.max(1, Math.round(wall))} ms. ${w ? `${w} to check.` : 'Nothing to check.'} ${app.page === 'sim' ? 'Drag the timeline or press Play to replay.' : 'The Analysis page has the timeline and full results.'}`, w ? 'warn' : 'good');
    }
    renderFindings(); renderBanner(); draw();
  }
  // Run from an editor page runs that page's program: the source toggle follows.
  // A run the student asked for opens the timeline, so the result is the first thing in view.
  // A run that stopped on an error stays on the editor page, where the error line is marked.
  function showResults() {
    if (!app.sim || app.sim.error || app.dirty) return;
    setPage('sim'); setDock('timeline');
    const p = $('#dp-timeline'); if (p) p.scrollTop = 0;
    setStatus((app._st || [''])[0].replace('The Analysis page has the timeline and full results.', 'Drag the timeline or press Play to replay.'), (app._st || [])[1]);
  }
  function runFromPage() { if (app.page !== 'sim' && app.page !== app.tab) setSource(app.page); runMatch(); showResults(); }
  $('#run').addEventListener('click', runFromPage);

  // ------------------------------------------------------------------ stress tests
  $('#stressbtn').addEventListener('click', () => {
    if (app.page !== 'sim' && app.page !== app.tab) setSource(app.page);
    stopLive();
    const c = doCompile(); if (!c) return;
    setStatus('Running stress tests…');
    $('#stresslist').innerHTML = '<div class="muted">Running the stress scenarios…</div>';
    if (app.sim && !app.sim.error) showResults(); else { setPage('sim'); setDock('timeline'); }
    setTimeout(() => {
      const cfg = scenarioCfg(C.standardMatch(2), END_US);
      const t0 = performance.now();
      try {
        app.stress = C.stressTests(c, [...cfg.script, ...cfg.extra], { ...cfg.inputs });
      } catch (e) { app.stress = [{ name: 'Stress tests', status: 'error', summary: e.message, lines: [] }]; console.error(e); }
      const ms = Math.round(performance.now() - t0);
      if (!app.sim) { const keep = app.stress; runMatch(); app.stress = keep; }
      const flags = app.stress.filter(r => r.status === 'flag').length;
      setStatus(`Stress tests finished in ${ms} ms: ${flags} flagged, ${app.stress.filter(r => r.status === 'pass').length} passed.`, flags ? 'warn' : 'good');
      renderStress(); showResults(); requestAnimationFrame(() => { const e = $('#sec-stress'); if (e) e.scrollIntoView({ block: 'nearest' }); });
    }, 30);
  });
  function renderStress() {
    updCounts(); renderFsum();
    const box = $('#stresslist');
    if (!app.stress.length) { box.innerHTML = '<div class="muted">Stress tests turn sensor noise and switch bounce off so the runs can be compared fairly. Seven scenarios based on competition conditions: consecutive trials without disconnecting power, a track dropout, a banana-plug short during setup, a 3-minute wait before activation, contact bounce, an unplugged sensor, and switches held during setup.</div>'; return; }
    box.innerHTML = '';
    for (const r of app.stress) {
      const d = document.createElement('div');
      d.className = 'sitem ' + r.status;
      d.innerHTML = `<div class="shead"><span class="badge ${r.status}">${{ pass: 'PASS', flag: 'CHECK', skip: 'SKIP', error: 'ERROR' }[r.status]}</span><b>${esc(r.name)}</b></div><div class="sdesc">${esc(r.desc || '')}</div><div class="smsg">${linkLines(esc(r.summary))}</div>${r.sim ? '<button class="mini view">View this run on the timeline</button>' : ''}`;
      d.querySelectorAll('.lref').forEach(a => a.addEventListener('click', ev => { ev.stopPropagation(); goLines([+a.dataset.l]); }));
      if (r.lines && r.lines.length) d.addEventListener('click', ev => { if (!ev.target.closest('.view')) goLines(r.lines.slice(0, 20)); });
      const vb = d.querySelector('.view');
      if (vb) vb.addEventListener('click', ev => {
        ev.stopPropagation();
        app.sim = r.sim; app.viewing = r.name; app.mode = 'replay';
        const end = r.sim.now;
        app.view = { t0: 0, t1: end }; app.cursor = r.at || 0;
        if (r.lines && r.lines.length) selectLines(r.lines.slice(0, 20)); else renderGutter();
        renderBanner(); setDock('timeline'); draw();
      });
      box.appendChild(d);
    }
  }
  function renderBanner() {
    const b = $('#viewbanner');
    if (app.viewing) { b.style.display = 'flex'; b.querySelector('span').textContent = `Viewing stress test: ${app.viewing}`; }
    else b.style.display = 'none';
  }
  $('#backmain').addEventListener('click', () => { app.sim = app.mainSim; app.viewing = null; app.view = { t0: 0, t1: END_US }; app.cursor = 2 * S; renderBanner(); renderGutter(); draw(); });

  // ------------------------------------------------------------------ findings
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
  function linkLines(html) {
    return html.replace(/\b([Ll]ines?) (\d+(?:\s*[–-]\s*\d+)?(?:(?:,| and) \d+(?:\s*[–-]\s*\d+)?)*)/g, (m, word, list) => word + ' ' + list.replace(/\d+/g, n => `<a class="lref" data-l="${n}">${n}</a>`));
  }
  // Select lines and show them: on the Analysis page this opens the page that holds the source.
  function goLines(lines, scroll = true) { selectLines(lines, scroll); if (app.page === 'sim') setPage(app.tab); }
  function renderFindings() {
    updCounts(); renderFsum();
    const box = $('#findings');
    if (!app.findings.length) { box.innerHTML = `<div class="muted">${app.sim ? 'No findings. Run the stress tests next.' : 'Findings appear here after a run: code checks, timing problems, and lines that never executed.'}</div>`; return; }
    box.innerHTML = '';
    for (const f of app.findings) {
      const d = document.createElement('div');
      d.className = 'fitem ' + f.sev;
      const chips = (f.lines || []).slice(0, 8).map(l => `<a class="lchip" data-l="${l}">${l}</a>`).join('') + ((f.lines || []).length > 8 ? '<span class="muted"> …</span>' : '');
      d.innerHTML = `<div class="fhead"><span class="sev ${f.sev}">${{ error: 'Error', warn: 'Check', info: 'Note' }[f.sev]}</span><b>${esc(f.title)}</b>${chips ? `<span class="chips">${f.id === 'coverage' ? '' : chips}</span>` : ''}</div><div class="fmsg">${linkLines(esc(f.msg))}</div>`;
      d.addEventListener('click', () => { if (f.t !== undefined && app.sim) { app.cursor = f.t; draw(); } if (f.lines && f.lines.length) goLines(f.lines.slice(0, 200), f.id !== 'coverage'); });
      d.querySelectorAll('.lchip,.lref').forEach(a => a.addEventListener('click', ev => { ev.stopPropagation(); goLines([+a.dataset.l]); }));
      box.appendChild(d);
    }
  }

  // ------------------------------------------------------------------ inputs panel
  function renderInputs() {
    const i = app.inputs;
    const bwrap = $('#btns'); bwrap.innerHTML = '';
    const [X0, , VW, VH] = B.STAGE;
    const pulseIc = '<svg viewBox="0 0 24 24"><path d="M2 16h5V7h7v9h8"/></svg>';
    for (let b = 2; b <= 9; b++) {
      const p = B.SWITCH_POS[b];
      const d = document.createElement('div'); d.className = 'ovl swc';
      d.style.cssText = `left:${((p.x - X0) / VW * 100).toFixed(3)}%;top:${(p.y / VH * 100).toFixed(3)}%;width:${(p.w / VW * 100).toFixed(3)}%;height:${(p.h / VH * 100).toFixed(3)}%`;
      d.innerHTML = `<button class="tog" data-b="${b}" aria-pressed="false" title="Switch ${b} on pin ${p.pin}: click to close or open"><span class="dot"></span>SW ${b} <span class="pn">${p.pin}</span></button><button class="mom" data-b="${b}" title="Pulse switch ${b} for 100 ms (while simulating)" aria-label="Pulse switch ${b}">${pulseIc}</button>`;
      bwrap.appendChild(d);
    }
    bwrap.querySelectorAll('.tog').forEach(btn => btn.addEventListener('click', () => {
      const b = +btn.dataset.b;
      if (app.live) { const v = !app.live.sim.buttons[b]; app.live.sim.setButton(b, v, 'user'); }
      else { i.buttons[b] = !i.buttons[b]; saveInputs(true); }
      syncInputs();
    }));
    bwrap.querySelectorAll('.mom').forEach(btn => btn.addEventListener('click', () => {
      const b = +btn.dataset.b;
      if (app.live) app.live.sim.applyAction({ input: 'B' + b, action: 'pulse', dur: 100 }, 'user');
      else setStatus('Pulse buttons work while simulating. For a scripted pulse, add a row to the input script.', 'warn');
    }));
    const bind = (id, get, set) => { const e = $(id); e.addEventListener('input', () => { set(e.type === 'checkbox' ? e.checked : +e.value); syncInputs(); saveInputs(e.type === 'checkbox'); }); e.addEventListener('change', () => saveInputs(true)); };
    bind('#pot', () => i.pot, v => { i.pot = v; if (app.live) app.live.sim.setAnalog('POT', v, 'user'); });
    bind('#uscm', () => i.us.cm, v => { i.us.cm = v; if (app.live) app.live.sim.setAnalog('US', v, 'user'); });
    bind('#usnt', () => i.us.noTarget, v => { i.us.noTarget = v; if (app.live) app.live.sim.setFlag('US', 'noTarget', v, 'user'); });
    bind('#usun', () => i.us.unplugged, v => { i.us.unplugged = v; if (app.live) app.live.sim.setFlag('US', 'unplugged', v, 'user'); });
    bind('#usno', () => i.us.noise, v => { i.us.noise = v; if (app.live) app.live.sim.inputs.us.noise = v; });
    bind('#lmm', () => i.lidar.mm, v => { i.lidar.mm = v; if (app.live) app.live.sim.setAnalog('LIDAR', v, 'user'); });
    bind('#lnt', () => i.lidar.noTarget, v => { i.lidar.noTarget = v; if (app.live) app.live.sim.setFlag('LIDAR', 'noTarget', v, 'user'); });
    bind('#lun', () => i.lidar.unplugged, v => { i.lidar.unplugged = v; if (app.live) app.live.sim.setFlag('LIDAR', 'unplugged', v, 'user'); });
    bind('#lno', () => i.lidar.noise, v => { i.lidar.noise = v; if (app.live) app.live.sim.inputs.lidar.noise = v; });
    bind('#enc', () => i.enc, v => { i.enc = v; if (app.live) app.live.sim.setAnalog('ENC', v, 'user'); });
    bind('#chatter', () => i.chatter, v => { i.chatter = v; });
    // motor spin: follows the system reduced-motion setting until the user picks
    const spinPref = store.get('spinmot', null);
    const spinOn = spinPref === null ? !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) : !!spinPref;
    document.documentElement.classList.toggle('nospin', !spinOn);
    $('#spinmot').checked = spinOn;
    $('#spinmot').addEventListener('change', e => { store.set('spinmot', e.target.checked); document.documentElement.classList.toggle('nospin', !e.target.checked); });
    syncInputs();
  }
  // Teensy mode: the board's controls show what the sketch read, and cannot be changed
  // Encoder readout: the count, which holds still when the shaft stops, and the way it is counting
  function encAt(sim, t) {
    const n = lastEdge(sim.tl.inp.ENCN || [], t), r = lastEdge(sim.tl.inp.ENC || [], t);
    return { count: n ? Math.round(n[1]) : 0, dir: r ? Math.sign(r[1]) : 0, moved: !!n && (sim.tl.inp.ENCN || []).length > 1 };
  }
  function encHtml(ec) {
    const d = ec.dir > 0 ? ['▲', 'counting up'] : ec.dir < 0 ? ['▼', 'counting down'] : null;
    return `${ec.count}${d ? ` <span aria-hidden="true">${d[0]}</span><span class="sr-only">${d[1]}</span>` : ''}`;
  }
  function hwBoardInputs(t) {
    const sim = app.sim, inp = sim.tl.inp, at = (rows, d) => lastEdge(rows || [], t) || d;
    document.querySelectorAll('#btns .tog').forEach(btn => {
      const e = at(inp['B' + btn.dataset.b]), on = !!(e && e[1]);
      btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const pot = at(inp.POT); $('#pot').value = pot ? pot[1] : 0; $('#potv').textContent = pot ? Math.round(pot[1]) : 'not read';
    const us = at(sim.tl.reads.US); $('#uscm').value = us && us[1] >= 0 ? us[1] : 0;
    $('#uscmv').textContent = !us ? 'not read' : us[1] < 0 ? 'no echo' : Math.round(us[1]) + ' cm';
    const li = at(sim.tl.reads.LIDAR), liBad = !!li && (li[1] < 0 || li[1] >= 8190); $('#lmm').value = li && !liBad ? li[1] : 0;
    $('#lmmv').textContent = !li ? 'not read' : li[1] < 0 ? 'no reading' : li[1] >= 8190 ? 'no reflection' : Math.round(li[1]) + ' mm';
    const enc = at(inp.ENC); $('#enc').value = enc ? enc[1] : 0; $('#encv').innerHTML = encHtml(encAt(sim, t));
    $('#uscm').closest('.ana2').classList.toggle('off', !!us && us[1] < 0);
    $('#lmm').closest('.ana2').classList.toggle('off', liBad);
  }
  function boardReadOnly(on) {
    document.querySelectorAll('#btns button, #boardwin .ana2 input, #trackchip').forEach(e => { e.disabled = on; });
    if (!on) syncInputs();
  }
  function syncInputs() {
    const i = app.inputs;
    const live = app.live && app.live.sim;
    document.querySelectorAll('#btns .tog').forEach(btn => { const b = +btn.dataset.b; const on = live ? live.buttons[b] : i.buttons[b]; btn.classList.toggle('on', !!on); btn.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    $('#pot').value = i.pot; $('#potv').textContent = i.pot;
    $('#uscm').value = i.us.cm; $('#uscmv').textContent = i.us.cm + ' cm';
    $('#usnt').checked = i.us.noTarget; $('#usun').checked = i.us.unplugged; $('#usno').checked = i.us.noise;
    $('#lmm').value = i.lidar.mm; $('#lmmv').textContent = i.lidar.mm + ' mm';
    $('#lnt').checked = i.lidar.noTarget; $('#lun').checked = i.lidar.unplugged; $('#lno').checked = i.lidar.noise;
    $('#enc').value = i.enc; $('#enc').setAttribute('aria-valuetext', `spins at ${i.enc} counts per second`); $('#enc').title = `Spin rate: ${i.enc > 0 ? '+' : ''}${i.enc} counts/s`;
    $('#encv').innerHTML = app.sim ? encHtml(encAt(app.sim, app.cursor)) : '0';
    $('#chatter').checked = i.chatter;
    $('#uscm').closest('.ana2').classList.toggle('off', i.us.noTarget || i.us.unplugged);
    $('#lmm').closest('.ana2').classList.toggle('off', i.lidar.noTarget || i.lidar.unplugged);
    if (i.us.unplugged) $('#uscmv').textContent = 'unplugged'; else if (i.us.noTarget) $('#uscmv').textContent = 'no target';
    if (i.lidar.unplugged) $('#lmmv').textContent = 'unplugged'; else if (i.lidar.noTarget) $('#lmmv').textContent = 'no reflection';
    $('#inputnote').textContent = app.live ? 'Live: board inputs apply immediately.' : 'Board inputs set the starting conditions. The input script changes them during a match.';
  }
  let rerunTimer = null;
  function saveInputs(rerun) {
    store.set('inputs', app.inputs);
    if (rerun && !app.live && app.sim && app.mode === 'replay' && !app.viewing) { clearTimeout(rerunTimer); rerunTimer = setTimeout(runMatch, 350); }
  }

  // ------------------------------------------------------------------ input script
  const IN_OPTS = [['TRACK', 'Track (D37)'], ...[2, 3, 4, 5, 6, 7, 8, 9].map(b => ['B' + b, 'Button ' + b]), ['POT', 'Potentiometer'], ['US', 'Ultrasonic'], ['LIDAR', 'LIDAR'], ['ENC', 'Encoder']];
  const actOpts = inp => (/^B|TRACK/.test(inp) ? [['on', 'closes (ON)'], ['off', 'opens (OFF)'], ['pulse', 'pulses'], ['chatter', 'chatters']]
    : inp === 'POT' ? [['set', 'set to'], ['ramp', 'ramps to']]
      : inp === 'ENC' ? [['set', 'spins at'], ['ramp', 'ramps to']]
        : [['set', 'set to'], ['ramp', 'ramps to'], ['notarget', 'sees no target'], ['target', 'sees target again'], ['unplug', 'unplugged'], ['plug', 'plugged in']]);
  const unitOf = inp => ({ POT: '(0–1023)', US: 'cm', LIDAR: 'mm', ENC: 'counts/s' })[inp] || '';
  const SIG_OPTS = [['M1', 'Motor 1'], ['M2', 'Motor 2'], ['D1', 'MOSFET 1'], ['D2', 'MOSFET 2'], ['D3', 'MOSFET 3'], ['D4', 'MOSFET 4']];
  const condOpts = sig => (sig[0] === 'M' ? [['fwd', 'runs forward'], ['rev', 'runs reverse'], ['stop', 'stops']] : [['on', 'turns ON'], ['off', 'turns OFF']]);
  const opt = (list, v) => list.map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${l}</option>`).join('');
  function renderScript() {
    if (!app.script) app.script = [];
    setTimeout(updCounts, 0);
    const body = $('#scriptrows'); body.innerHTML = '';
    if (!app.script.length) body.innerHTML = '<div class="muted">No scripted inputs. Add a row to press a switch at a set time, or when an output changes.</div>';
    app.script.forEach((r, idx) => {
      const d = document.createElement('div'); d.className = 'srow';
      const when = r.ref === 'trigger'
        ? `<select data-k="ref" aria-label="Timing reference">${opt([['match', 'At match time'], ['power', 'After power on'], ['trigger', 'When output']], r.ref)}</select><select data-k="sig" aria-label="Output to watch">${opt(SIG_OPTS, r.trigger.sig)}</select><select data-k="cond" aria-label="Output change">${opt(condOpts(r.trigger.sig), r.trigger.cond)}</select><label>wait<input data-k="delay" type="number" aria-label="Wait in milliseconds" min="0" step="10" value="${r.delay || 0}">ms</label>`
        : `<select data-k="ref" aria-label="Timing reference">${opt([['match', 'At match time'], ['power', 'After power on'], ['trigger', 'When output']], r.ref)}</select><label><input data-k="t" type="number" aria-label="Time in seconds" min="0" max="${r.ref === 'match' ? 40 : 600}" step="0.05" value="${r.t}">s</label>`;
      const acts = actOpts(r.input);
      if (!acts.some(a => a[0] === r.action)) r.action = acts[0][0];
      let val = '';
      if (r.action === 'pulse' || r.action === 'chatter') val = `<label>for<input data-k="dur" type="number" min="1" step="5" value="${r.dur || (r.action === 'pulse' ? 50 : 20)}">ms</label>`;
      if (r.action === 'set') val = `<label><input data-k="value" type="number" step="1" value="${r.value ?? 0}">${unitOf(r.input)}</label>`;
      if (r.action === 'ramp') val = `<label><input data-k="value" type="number" step="1" value="${r.value ?? 0}">${unitOf(r.input)}</label><label>over<input data-k="dur" type="number" min="10" step="100" value="${r.dur || 1000}">ms</label>`;
      d.innerHTML = `<div class="swhen">${when}</div><div class="swhat"><select data-k="input" aria-label="Input">${opt(IN_OPTS, r.input)}</select><select data-k="action" aria-label="Action">${opt(acts, r.action)}</select>${val}</div><button class="del" title="Remove row" aria-label="Remove row">×</button>`;
      d.querySelectorAll('[data-k]').forEach(e => e.addEventListener('change', () => {
        const k = e.dataset.k, v = e.type === 'number' ? +e.value : e.value;
        if (k === 'ref') { r.ref = v; if (v === 'trigger') { r.trigger = r.trigger || { sig: 'M1', cond: 'fwd' }; r.delay = r.delay || 0; } else if (r.t === undefined) r.t = 1; }
        else if (k === 'sig') { r.trigger.sig = v; r.trigger.cond = condOpts(v)[0][0]; }
        else if (k === 'cond') r.trigger.cond = v;
        else r[k] = v;
        saveScript(); renderScript();
      }));
      d.querySelector('.del').addEventListener('click', () => { app.script.splice(idx, 1); saveScript(); renderScript(); });
      body.appendChild(d);
    });
  }
  function saveScript() { SB.saveScript(); if (app.sim && !app.live && !app.viewing) { clearTimeout(rerunTimer); rerunTimer = setTimeout(runMatch, 500); } }
  // One input script for both sources: it describes the match and the robot, not the program.
  // It lives in the State Builder project so it also travels inside the generated sketch.
  function setSharedScript(rows) {
    const s = SB.scriptRef(); s.splice(0, s.length, ...JSON.parse(JSON.stringify(rows || [])));
    app.script = s; SB.saveScript();
    for (const k of ['code', 'builder']) if (tabState[k]) tabState[k].dirty = true;
    app.dirty = true; renderScript();
  }
  $('#addrow').addEventListener('click', () => { app.script.push({ ref: 'match', t: 3, input: 'B4', action: 'on' }); saveScript(); renderScript(); });
  $('#addtrig').addEventListener('click', () => { app.script.push({ ref: 'trigger', trigger: { sig: 'M2', cond: 'fwd' }, delay: 1500, input: 'B4', action: 'on' }); saveScript(); renderScript(); });

  // ------------------------------------------------------------------ live mode
  function startLive() {
    stopLive();
    const c = doCompile(); if (!c) return;
    const i = app.inputs;
    const sim = new Sim(c, { ...simOpts(), buttons: { ...i.buttons } });
    recordInitial(sim);
    sim.loadScript(app.script.filter(r => r.ref !== 'match'), []);
    sim.tl.matches = [];
    if (i.enc) sim.setAnalog('ENC', i.enc, 'init');
    app.live = { sim, last: performance.now(), raf: 0, src: isB() ? null : ta.value };
    app.sim = sim; app.mainSim = sim; app.viewing = null; app.mode = 'live';
    app.findings = C.staticChecks(srcText(), c); renderFindings(); app.stress = []; renderStress(); renderBanner();
    $('#livebtn').querySelector('span').textContent = 'Stop'; $('#liveic').setAttribute('d', 'M7 7h10v10H7z'); $('#livebtn').classList.add('on');
    document.body.classList.add('islive');
    setStatus('Live: power is connected, as during the setup window. Press Start Match to close the track for 40 s, or toggle inputs.', 'good');
    syncInputs();
    const frame = now => {
      if (!app.live) return;
      const dt = Math.min(0.1, (now - app.live.last) / 1000); app.live.last = now;
      sim.runUntil(sim.now + dt * app.speed * S);
      app.cursor = sim.now;
      const span = Math.max(20 * S, Math.min(app.view.t1 - app.view.t0, 60 * S));
      app.view = { t0: Math.max(0, sim.now - span * 0.85), t1: Math.max(span, sim.now + span * 0.15) };
      // lines that ran in the last 0.3 s of sim time; refresh the editor at most 5 times a second, and only on change
      if (now - (app.live.lastAct || 0) > 200) {
        app.live.lastAct = now;
        const act = new Set(), lt = sim.lastT, cutoff = sim.now - 300000;
        for (const l of app.stmtSet || []) if (lt[l] > 0 && lt[l] >= cutoff) act.add(l);
        const key = [...act].join(',');
        if (key !== app.live.actKey) { app.live.actKey = key; app.activeLines = act; renderGutter(); }
      }
      draw();
      if (sim.error) { setStatus(`Stopped with an error on line ${sim.error.line}: ${sim.error.message}`, 'bad'); selectLines([], true, sim.error.line); stopLive(true); return; }
      app.live.raf = requestAnimationFrame(frame);
    };
    app.live.raf = requestAnimationFrame(frame);
  }
  function stopLive(keep) {
    if (!app.live) return;
    cancelAnimationFrame(app.live.raf);
    const sim = app.live.sim;
    app.live = null; app.activeLines = null;
    document.body.classList.remove('islive');
    $('#livebtn').querySelector('span').textContent = 'Simulate'; $('#liveic').setAttribute('d', 'M8 5v14l11-7z'); $('#livebtn').classList.remove('on');
    app.mode = 'replay'; app.fromLive = true;
    app.view = { t0: 0, t1: Math.max(sim.now, 5 * S) };
    if (sim.tl.matches.length && app.compiled) {
      app.findings = [...C.staticChecks(srcText(), app.compiled), ...C.runtimeFindings(sim, app.compiled, sim.tl.matches)];
      renderFindings();
    }
    renderGutter(); syncInputs(); draw();
    if (!keep) setStatus('Simulation stopped. Drag the timeline to replay it.');
  }
  $('#livebtn').addEventListener('click', () => (app.live ? stopLive() : startLive()));
  $('#startmatch').addEventListener('click', () => {
    if (!app.live) { startLive(); }
    const sim = app.live.sim;
    const m = { start: sim.now + 1000, end: sim.now + 1000 + C.MATCH_LEN };
    sim.tl.matches.push(m);
    sim.schedule(m.start, () => sim.setTrack(true, 'match'));
    sim.schedule(m.end, () => sim.setTrack(false, 'match'));
    for (const r of app.script.filter(r => r.ref === 'match')) sim.schedule(m.start + r.t * S, () => sim.applyAction(r, 'script'));
    setStatus('Match started: the track is closed for 40 s.', 'good');
  });
  $('#trackchip').addEventListener('click', () => $('#tracktog').click());
  $('#tracktog').addEventListener('click', () => {
    if (!app.live) { setStatus('The track toggle works while simulating. Quick Match closes it automatically from 2 s to 42 s.', 'warn'); return; }
    const sim = app.live.sim; sim.setTrack(!sim.buttons[1], 'user');
  });
  $('#bwsim').addEventListener('click', () => { runMatch(); });
  $('#resetbtn').addEventListener('click', () => { if (app.live) startLive(); else runMatch(); });
  $('#speed').addEventListener('change', e => { app.speed = +e.target.value; });
  $('#speed').title = 'Playback and simulation speed';

  // ------------------------------------------------------------------ playback
  $('#play').addEventListener('click', () => {
    if (app.live || !app.sim) return;
    app.playing = !app.playing; $('#play').textContent = app.playing ? 'Pause' : 'Play';
    if (app.playing) {
      if (app.cursor >= app.sim.now - 1000) app.cursor = 0;
      let last = performance.now();
      const step = now => {
        if (!app.playing) return;
        app.cursor = Math.min(app.sim.now, app.cursor + (now - last) / 1000 * app.speed * S); last = now;
        if (app.cursor < app.view.t0 || app.cursor > app.view.t1) { const span = app.view.t1 - app.view.t0; app.view = { t0: Math.max(0, app.cursor - span * 0.1), t1: Math.max(0, app.cursor - span * 0.1) + span }; }
        draw();
        if (app.cursor >= app.sim.now) { app.playing = false; $('#play').textContent = 'Play'; return; }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
  });

  // ------------------------------------------------------------------ board + watch
  const svg = $('#board'); B.build(svg);
  function lastEdge(edges, t) {
    if (!edges || !edges.length) return null;
    let lo = 0, hi = edges.length - 1, ans = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (edges[mid][0] <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
    return ans >= 0 ? edges[ans] : null;
  }
  const valAt = (edges, t, d = 0) => { const e = lastEdge(edges, t); return e ? e[1] : d; };
  function boardState(t) {
    const sim = app.sim;
    const s = { leds: {}, motors: {}, mos: {}, inputs: {}, vals: {} };
    const powered = !!sim;
    for (const k of ['PWR_SENS', 'PWR_LCD', 'PWR_1', 'PWR_2', 'PWR_TEENSY', 'PWR_L298', 'PWR_GATE', 'PWR_ENC']) s.leds[k] = powered;
    if (!sim) return s;
    const sig = sim.tl.sig, inp = sim.tl.inp;
    s.leds.LED23 = !!valAt(sig.LED23, t); s.leds.LED22 = !!valAt(sig.LED22, t); s.leds.LED13 = !!valAt(sig.LED13, t);
    s.leds.TRACK = !!valAt(inp.TRACK, t);
    s.motors.M1 = valAt(sig.M1, t); s.motors.M2 = valAt(sig.M2, t);
    for (let d = 1; d <= 4; d++) s.mos['D' + d] = !!valAt(sig['D' + d], t);
    s.inputs.B1 = s.leds.TRACK;
    for (let b = 2; b <= 9; b++) s.inputs['B' + b] = !!valAt(inp['B' + b], t);
    const us = valAt(inp.US, t, app.inputs.us.cm), usU = valAt(inp['US:unplugged'], t, app.inputs.us.unplugged ? 1 : 0), usN = valAt(inp['US:noTarget'], t, app.inputs.us.noTarget ? 1 : 0);
    s.vals.US = usU ? 'unplugged' : usN ? 'no target' : Math.round(us) + ' cm';
    const lm = valAt(inp.LIDAR, t, app.inputs.lidar.mm), lU = valAt(inp['LIDAR:unplugged'], t, app.inputs.lidar.unplugged ? 1 : 0), lN = valAt(inp['LIDAR:noTarget'], t, app.inputs.lidar.noTarget ? 1 : 0);
    s.vals.LIDAR = lU ? 'unplugged' : lN ? 'no target' : Math.round(lm) + ' mm';
    s.vals.POT = '' + Math.round(valAt(inp.POT, t, app.inputs.pot));
    if (sim.hw) {
      // a Teensy: only what the sketch read, never the simulator's settings
      const rd = id => lastEdge(sim.tl.reads[id] || [], t);
      const us = rd('US'), li = rd('LIDAR'), pot = lastEdge(inp.POT || [], t);
      s.vals.US = !us ? 'not read' : us[1] < 0 ? 'no echo' : Math.round(us[1]) + ' cm';
      s.vals.LIDAR = !li ? 'not read' : li[1] < 0 ? 'no reading' : li[1] >= 8190 ? 'no reflection' : Math.round(li[1]) + ' mm';
      s.vals.POT = pot ? '' + Math.round(pot[1]) : 'not read';
    }
    const ec = encAt(sim, t);
    s.vals.ENC = ec.moved ? ec.count + (ec.dir > 0 ? ' ▲' : ec.dir < 0 ? ' ▼' : '') : '';
    s.states = boardStates(t);
    return s;
  }
  // State variables shown on the board: enum-typed, or an int switched on in the sketch
  function boardStates(t) {
    if (isHw()) return app.sim.watches.filter(w => w.machine).slice(0, 5).map(w => { const e = lastEdge(app.sim.tl.state[w.name] || [], t); return [w.name, e ? stName(w.name, e[1]) : '—']; });
    if (!app.compiled || !app.sim || !app.live) return [];
    const info = app.compiled.info, src = srcText();
    return info.stateVars
      .filter(v => v.enumName || new RegExp('switch\\s*\\(\\s*' + v.name + '\\s*\\)').test(src))
      .map(v => { const e = lastEdge(app.sim.tl.state[v.name] || [], t); return [v.name, e ? C.enumName(info, v.name, e[1]) : '—']; });
  }
  function renderBoardAndWatch() {
    const t = app.cursor;
    const bs = boardState(t); B.update(svg, bs);
    const trk = !!(bs.inputs && bs.inputs.B1); $('#trackchip').classList.toggle('on', trk); $('#trackchip').setAttribute('aria-pressed', trk ? 'true' : 'false'); $('#tracktxt').textContent = trk ? 'closed' : 'open';
    const sim = app.sim;
    const m = sim && sim.tl.matches.find(mm => t >= mm.start && t <= mm.end + 3 * S);
    let clock = '—';
    if (sim) {
      // a Teensy's match stays open until the track opens; its end only trails the newest frame
      if (m) clock = t <= m.end || m.open ? `${((t - m.start) / S).toFixed(3)} s` : 'match over';
      else clock = 'waiting for track';
    }
    $('#matchclock').textContent = clock;
    if (sim) { const eh = encHtml(encAt(sim, t)); if ($('#encv').innerHTML !== eh) $('#encv').innerHTML = eh; }
    $('#simclock').textContent = sim ? `${(t / S).toFixed(3)} s since power on` : 'not running';
    const gate = sim && sim.config.compMode !== undefined ? lastEdge(sim.tl.gate, t) : null;
    $('#gatestate').textContent = !sim ? '' : (sim.tl.gate.length ? (gate && gate[1] ? 'Outputs enabled' : 'Outputs blocked') : 'Comp mode off');
    $('#gatestate').title = !sim ? '' : (sim.tl.gate.length ? (gate && gate[1] ? 'Competition mode: outputs enabled' : 'Competition mode: outputs blocked until the track closes') : 'Competition mode is off');
    $('#gatestate').className = 'gate ' + (!sim ? '' : sim.tl.gate.length ? (gate && gate[1] ? 'open' : 'closed') : 'off');
    // loop rate at cursor
    let lr = '';
    if (sim && sim.hw) {
      // Telemetry does not count loop() passes; the gap between library calls is the nearest measure
      const g = sim.health ? sim.health.gap : 0, quiet = sim.health ? (performance.now() - sim.health.lastFrameAt) / 1000 : 0;
      const blocked = hw.status === 'streaming' && quiet > 1;
      $('#looprate').textContent = blocked ? 'calls blocked' : g ? `calls ${g} ms apart` : '';
      $('#looprate').className = 'lr ' + (blocked ? 'bad' : g > 50 ? 'warn' : 'good');
      $('#looprate').title = 'Time between me2110 library calls on the Teensy. Telemetry has no loop() count, and every pass through loop() makes library calls.';
      hwBoardInputs(t); updateWatch(t); return;
    }
    $('#looprate').title = '';
    if (sim) {
      const bi = Math.floor(t / 100000) - (app.live ? 1 : 0);
      let b = sim.tl.loops.find(x => x.b === bi);
      if (!b && t > 400000 && bi * 100000 < sim.now) b = { b: bi, n: 0 };
      if (b) { const hz = b.n * 10; lr = hz >= 1000 ? '≥ 1 kHz' : hz + ' Hz'; $('#looprate').className = 'lr ' + (hz < 100 ? 'bad' : hz < 500 ? 'warn' : 'good'); }
      else $('#looprate').className = 'lr';
    }
    $('#looprate').textContent = lr ? 'loop() ' + lr : '';
    updateWatch(t);
  }
  // ---- variables panel
  function watchableVars() {
    if (!app.compiled) return [];
    const info = app.compiled.info, states = new Set(info.stateVars.map(s => s.name));
    return Object.entries(info.globals)
      .filter(([n, g]) => !g.isConst && !/\[/.test(g.type) && !['me2110', 'IntervalTimer', 'elapsedMillis', 'elapsedMicros', 'String'].includes(g.type))
      .map(([n, g]) => ({ name: n, type: g.type, line: g.line, state: states.has(n), bool: g.type === 'bool' }));
  }
  function fmtNum(v) { return typeof v === 'number' && !Number.isInteger(v) ? String(+v.toFixed(3)) : String(v); }
  function buildWatch() {
    const w = $('#watch'), sim = app.sim;
    app.watchBuiltFor = sim;
    if (sim && sim.hw) {
      w.innerHTML = sim.watches.length ? '<div class="whead"><span></span><span>Variable</span><span>Value</span><span>Type</span><span>Source</span></div>' + sim.watches.map(x => `<div class="wrow" data-hw="${esc(x.name)}"><span></span><span class="wn">${esc(x.name)}</span><span class="wv">…</span><span class="wt">${{ E: 'enum', i: 'int', u: 'unsigned', f: 'float', b: 'bool' }[x.tag] || x.tag}</span><span class="wl"><span class="muted">Teensy</span></span></div>`).join('') : '<div class="muted">The running sketch watches no variables. Add robot.watch() calls in setup().</div>';
      return;
    }
    if (!sim || !app.compiled) { w.innerHTML = '<div class="muted">Global variables appear here after a run.</div>'; return; }
    const vars = watchableVars();
    let h = '<div class="whead"><span title="Show on the timeline">Plot</span><span>Variable</span><span>Value</span><span>Type</span><span>Set by</span></div>';
    for (const v of vars) {
      const always = v.state;
      h += `<div class="wrow" data-v="${esc(v.name)}"><label class="wchk" title="${always ? 'State variables are always on the timeline' : 'Show this variable on the timeline'}"><input type="checkbox"${always || app.watchVars.has(v.name) ? ' checked' : ''}${always ? ' disabled' : ''} aria-label="Show ${esc(v.name)} on the timeline"></label>`
        + `<span class="wn" title="${esc(v.name)}">${esc(v.name)}</span><span class="wv">…</span><span class="wt" title="${esc(v.type)}">${esc(v.type)}</span><span class="wl"></span></div>`;
    }
    if (sim.lib && app.compiled.info.libCalls.some(c => c.name === 'robot.encoderCount')) h += `<div class="wrow" data-enc="1"><span></span><span class="wn">encoderCount()</span><span class="wv">…</span><span class="wt">library</span><span class="wl"></span></div>`;
    w.innerHTML = vars.length || h.includes('data-enc') ? h : '<div class="muted">This sketch has no global variables to show.</div>';
    w.querySelectorAll('.wrow input[type=checkbox]').forEach(cb => cb.addEventListener('change', () => {
      const name = cb.closest('.wrow').dataset.v;
      if (cb.checked) app.watchVars.add(name); else app.watchVars.delete(name);
      store.set('watchVars', [...app.watchVars]);
      if (app.live) { app.live.sim.watch(name, cb.checked); draw(); }
      else if (app.sim && !app.viewing) runMatch();
      else draw();
    }));
    w.onclick = e => { const a = e.target.closest('.lref'); if (a) selectLines([+a.dataset.l]); };
  }
  function updateWatch(t) {
    if (app.watchBuiltFor !== app.sim || (app.sim && app.sim.hw && $('#watch').querySelectorAll('.wrow').length !== app.sim.watches.length)) buildWatch();
    const sim = app.sim;
    if (sim && sim.hw) {
      $('#watch').querySelectorAll('.wrow').forEach(row => {
        const w = sim.watches.find(x => x.name === row.dataset.hw); if (!w) return;
        const e = lastEdge((w.machine ? sim.tl.state : sim.tl.vars)[w.name] || [], t);
        const v = e ? e[1] : undefined, shown = v === undefined ? '—' : w.machine ? stName(w.name, v) : w.tag === 'b' ? (v ? 'true' : 'false') : fmtNum(v);
        const el = row.querySelector('.wv'); if (el.textContent !== shown) el.textContent = shown;
        el.classList.toggle('stv', w.machine);
      });
      return;
    }
    if (!sim || !app.compiled) return;
    const info = app.compiled.info, g0 = sim.prog.globals();
    $('#watch').querySelectorAll('.wrow').forEach(row => {
      const vEl = row.querySelector('.wv'), lEl = row.querySelector('.wl');
      if (row.dataset.enc) { vEl.textContent = sim.lib.encCount; lEl.innerHTML = `<span class="muted">${app.live ? 'now' : 'end'}</span>`; return; }
      const name = row.dataset.v;
      const hist = info.stateVars.some(s => s.name === name) ? sim.tl.state[name] : sim.tl.vars[name];
      let val, src;
      if (hist && hist.length) { const e = lastEdge(hist, t); val = e ? e[1] : hist[0][1]; src = e && e[2] ? `<a class="lref" data-l="${e[2]}">line ${e[2]}</a>` : ''; }
      else { val = name in sim.stateNow ? sim.stateNow[name] : g0[name]; src = `<span class="muted" title="${app.live ? 'Current value' : 'Value at the end of the run; check Plot to record its history'}">${app.live ? 'now' : 'end'}</span>`; }
      const shown = info.stateVars.some(s => s.name === name) ? C.enumName(info, name, val) : (typeof val === 'number' && /bool/.test(row.querySelector('.wt').textContent) ? (val ? 'true' : 'false') : fmtNum(val));
      if (vEl.textContent !== shown) vEl.textContent = shown;
      vEl.classList.toggle('stv', info.stateVars.some(s => s.name === name));
      if (lEl.innerHTML !== src) lEl.innerHTML = src;
    });
  }
  // serial monitor
  let lastSerialKey = '';
  function renderSerial() {
    const box = $('#serial');
    const sim = app.sim;
    if (!sim) { box.innerHTML = '<div class="muted">Serial Monitor output appears here, with the time each line was printed.</div>'; lastSerialKey = ''; return; }
    const lines = sim.tl.serial;
    let hi = lines.length;
    if (!app.live) { let lo = 0, h2 = lines.length; while (lo < h2) { const mid = (lo + h2) >> 1; if (lines[mid][0] <= app.cursor) lo = mid + 1; else h2 = mid; } hi = lo; }
    const key = sim.seq + ':' + hi + ':' + lines.length;
    if (key === lastSerialKey) return; lastSerialKey = key;
    const from = Math.max(0, hi - 250);
    let h = from > 0 ? `<div class="muted">${from} earlier lines</div>` : '';
    for (let k = from; k < hi; k++) { const [t, s, l] = lines[k]; h += `<div class="sl" data-l="${l}"><span class="st">${(t / S).toFixed(3)}</span>${esc(s) || '&nbsp;'}</div>`; }
    if (!hi) h = '<div class="muted">No serial output yet.</div>';
    box.innerHTML = h;
    box.scrollTop = box.scrollHeight;
  }
  $('#serial').addEventListener('click', e => { const d = e.target.closest('.sl'); if (d) selectLines([+d.dataset.l]); });

  // ------------------------------------------------------------------ timeline
  const cv = $('#timeline'), ctx = cv.getContext('2d');
  const LABEL_W = 132, ROW_H = 22, AXIS_H = 22;
  let rows = [];
  const COL = { navy: '#003057', gold: '#B3A369', buzz: '#EAAA00', red: '#c0392b', grid: '#e4e1d6', text: '#1d2733', muted: '#7a8590', gate: 'rgba(179,163,105,0.18)', blocked: 'rgba(192,57,43,0.08)' };
  function buildRows() {
    const sim = app.sim; rows = [];
    if (!sim) return;
    const info = app.compiled ? app.compiled.info : { stateVars: [] };
    rows.push({ id: 'TRACK', label: 'Track (D37)', kind: 'bin', src: 'inp' });
    for (let b = 2; b <= 9; b++) {
      const used = sim.inputUse['B' + b] || (sim.tl.inp['B' + b] || []).length > 1 || (b <= 3 && sim.isr[b]);
      if (used) rows.push({ id: 'B' + b, label: `Button ${b}`, kind: 'bin', src: 'inp' });
    }
    for (const [id, label, unit] of [['POT', 'Potentiometer', ''], ['US', 'Ultrasonic reads', 'cm'], ['LIDAR', 'LIDAR reads', 'mm'], ['ENCN', 'Encoder count', '']]) {
      if (sim.inputUse[id === 'ENCN' ? 'ENC' : id] || (sim.tl.inp[id] || []).length > 1) rows.push({ id, label, kind: 'ana', src: 'inp', unit, hgt: (id === 'US' || id === 'LIDAR') ? 54 : 30 });
    }
    rows.push({ sep: true });
    for (const id of C.OUT_IDS) rows.push({ id, label: C.OUT_NAME[id], kind: id[0] === 'M' ? 'mot' : 'bin', src: 'sig', out: true });
    if (sim.hw) {
      const ms = sim.watches.filter(w => w.machine && (sim.tl.state[w.name] || []).length), vs = sim.watches.filter(w => !w.machine && (sim.tl.vars[w.name] || []).length);
      if (ms.length || vs.length) rows.push({ sep: true });
      for (const w of ms) rows.push({ id: w.name, label: w.name, kind: 'state', src: 'state' });
      for (const w of vs) rows.push(w.tag === 'b' ? { id: w.name, label: w.name, kind: 'bin', src: 'vars' } : { id: w.name, label: w.name, kind: 'ana', src: 'vars', unit: '', hgt: 40 });
      rows.push({ sep: true });
      rows.push({ id: 'serial', label: 'Serial prints', kind: 'serial' });
      return;
    }
    const svs = info.stateVars.filter(sv => (sim.tl.state[sv.name] || []).length);
    if (svs.length) rows.push({ sep: true });
    for (const sv of svs) rows.push({ id: sv.name, label: sv.name, kind: 'state', src: 'state' });
    const wv = watchableVars().filter(v => !v.state && app.watchVars.has(v.name) && (sim.tl.vars[v.name] || []).length);
    if (wv.length && !svs.length) rows.push({ sep: true });
    for (const v of wv) rows.push(v.bool ? { id: v.name, label: v.name, kind: 'bin', src: 'vars' } : { id: v.name, label: v.name, kind: 'ana', src: 'vars', unit: '', hgt: 40 });
    rows.push({ sep: true });
    rows.push({ id: 'serial', label: 'Serial prints', kind: 'serial' });
    rows.push({ id: 'loops', label: 'Loop rate', kind: 'loops' });
  }
  function clipText(text, xa, w, top, h, color) {
    const pad = 3, avail = w - 2 * pad;
    if (avail < 8) return;
    let t = text;
    if (ctx.measureText(t).width > avail) {
      while (t.length > 1 && ctx.measureText(t + '…').width > avail) t = t.slice(0, -1);
      t = t.length > 1 ? t + '…' : '';
    }
    if (!t) return;
    ctx.save(); ctx.beginPath(); ctx.rect(xa, top, w, h); ctx.clip();
    ctx.fillStyle = color; ctx.textBaseline = 'middle'; ctx.fillText(t, xa + pad, top + h / 2 + 0.5);
    ctx.restore();
  }
  const rowH = r => (r.sep ? 6 : (r.hgt || ROW_H));
  function rowY(i) { let y = AXIS_H; for (let k = 0; k < i; k++) y += rowH(rows[k]); return y; }
  function tToX(t) { const w = cv.clientWidth - LABEL_W - 8; return LABEL_W + (t - app.view.t0) / (app.view.t1 - app.view.t0) * w; }
  function xToT(x) { const w = cv.clientWidth - LABEL_W - 8; return app.view.t0 + (x - LABEL_W) / w * (app.view.t1 - app.view.t0); }
  function drawTimeline() {
    buildRows();
    const dpr = window.devicePixelRatio || 1;
    const H = rows.reduce((a, r) => a + rowH(r), AXIS_H) + 6;
    const W = cv.clientWidth;
    cv.style.height = Math.max(H, 120) + 'px';
    cv.width = W * dpr; cv.height = Math.max(H, 120) * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.font = '11px "Roboto Flex", Roboto, system-ui, sans-serif';
    const sim = app.sim;
    if (!sim) { ctx.fillStyle = COL.muted; ctx.fillText('The timeline shows every input, output and state change after a run.', 16, 40); return; }
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    const x0 = LABEL_W, x1 = W - 8;
    // match windows and gate shading
    for (const m of sim.tl.matches) { const a = Math.max(x0, tToX(m.start)), b = Math.min(x1, tToX(m.end)); if (b > a) { ctx.fillStyle = 'rgba(0,48,87,0.05)'; ctx.fillRect(a, AXIS_H, b - a, H - AXIS_H); } }
    // axis
    const span = app.view.t1 - app.view.t0;
    const steps = [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10, 20, 30].map(s => s * S);
    const step = steps.find(s => span / s <= 12) || 60 * S;
    ctx.strokeStyle = COL.grid; ctx.fillStyle = COL.muted; ctx.lineWidth = 1;
    const mstart = sim.tl.matches.length ? sim.tl.matches[0].start : 0;
    for (let t = Math.ceil(app.view.t0 / step) * step; t <= app.view.t1; t += step) {
      const x = Math.round(tToX(t)) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, AXIS_H - 4); ctx.lineTo(x, H); ctx.stroke();
      const lbl = (t / S).toFixed(step < S ? (step < 0.1 * S ? 2 : 1) : 0) + 's';
      ctx.fillText(lbl, x + 3, 12);
    }
    for (const m of sim.tl.matches) {
      for (const [t, l] of m.open ? [[m.start, 'match start']] : [[m.start, 'match start'], [m.end, 'match end']]) {
        const x = tToX(t); if (x < x0 || x > x1) continue;
        ctx.strokeStyle = COL.gold; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, AXIS_H - 6); ctx.lineTo(x, H); ctx.stroke();
        ctx.fillStyle = COL.navy; ctx.font = 'bold 10px "Roboto Flex", Roboto, system-ui, sans-serif'; ctx.fillText(l, x + 3, AXIS_H - 1); ctx.font = '11px "Roboto Flex", Roboto, system-ui, sans-serif';
      }
    }
    ctx.lineWidth = 1;
    // rows
    rows.forEach((r, i) => {
      const y = rowY(i);
      if (r.sep) { ctx.fillStyle = COL.grid; ctx.fillRect(0, y + 2, W, 1); return; }
      ctx.fillStyle = r.out ? COL.navy : COL.text; ctx.font = (r.out ? 'bold ' : '') + '11px "Roboto Flex", Roboto, system-ui, sans-serif';
      ctx.fillText(r.label.length > 19 ? r.label.slice(0, 18) + '…' : r.label, 8, y + Math.round(rowH(r) / 2) + 4);
      ctx.font = '11px "Roboto Flex", Roboto, system-ui, sans-serif';
      const RH = rowH(r);
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y, x1 - x0, RH); ctx.clip();
      (() => {
      const top = y + 4, h = RH - 8;
      if (r.kind === 'serial') {
        ctx.fillStyle = COL.navy;
        const L = sim.tl.serial; let lastX = -9;
        for (const [t] of L) { if (t < app.view.t0 || t > app.view.t1) continue; const x = tToX(t); if (x - lastX < 1) continue; ctx.fillRect(x, top + 2, 1, h - 4); lastX = x; }
        return;
      }
      if (r.kind === 'loops') {
        const have = new Set(sim.tl.loops.map(b => b.b));
        const kEnd = Math.floor(sim.now / 100000);
        for (let k = Math.max(4, Math.floor(app.view.t0 / 100000)); k < kEnd && k * 100000 <= app.view.t1; k++) {
          if (have.has(k)) continue;
          const xa = tToX(k * 100000), xb = tToX((k + 1) * 100000);
          ctx.fillStyle = COL.red; ctx.fillRect(xa, top, Math.max(1, xb - xa), h);
        }
        for (const b of sim.tl.loops) {
          const t = b.b * 100000; if (t + 100000 < app.view.t0 || t > app.view.t1) continue;
          const hz = b.n * 10, xa = tToX(t), xb = tToX(t + 100000);
          const f = Math.min(1, Math.log10(Math.max(1, hz)) / 3);
          ctx.fillStyle = hz < 100 ? COL.red : hz < 500 ? COL.buzz : 'rgba(0,48,87,0.5)';
          ctx.fillRect(xa, top + h * (1 - f), Math.max(1, xb - xa - 0.5), h * f);
        }
        return;
      }
      const store = sim.tl[r.src] || {};
      const ed = store[r.id] || [];
      // gate shading behind outputs
      if (r.out && sim.tl.gate.length) {
        const g = sim.tl.gate;
        for (let k = 0; k < g.length; k++) {
          if (g[k][1]) continue;
          const a = Math.max(x0, tToX(g[k][0])), b = Math.min(x1, tToX(k + 1 < g.length ? g[k + 1][0] : sim.now));
          if (b > a) { ctx.fillStyle = COL.blocked; ctx.fillRect(a, y + 1, b - a, ROW_H - 2); }
        }
      }
      ctx.fillStyle = '#f3f1ea'; ctx.fillRect(x0, top, x1 - x0, h);
      const segs = [];
      for (let k = 0; k < ed.length; k++) {
        const ta = ed[k][0], tb = k + 1 < ed.length ? ed[k + 1][0] : sim.now;
        if (tb < app.view.t0 || ta > app.view.t1) continue;
        segs.push([ta, tb, ed[k][1], ed[k]]);
      }
      if (r.kind === 'ana') {
        const reads = (sim.tl.reads || {})[r.id];
        const bad = v => v < 0 || v >= 8190;
        // LIDAR: values past 1000 mm (8190 = no reflection, or a far read) are clipped to the top edge
        // so they cannot stretch the scale; everything else auto-scales like the other rows
        const cap = r.id === 'LIDAR' ? 1000 : Infinity;
        // auto-scale to the values in view, so noise on a steady reading is visible
        let mn = Infinity, mx = -Infinity;
        for (const [ta, tb, v] of segs) { const c = Math.min(v, cap); if (c < mn) mn = c; if (c > mx) mx = c; }
        if (reads) for (const q of reads) { if (q[0] < app.view.t0 || q[0] > app.view.t1 || bad(q[1])) continue; const c = Math.min(q[1], cap); if (c < mn) mn = c; if (c > mx) mx = c; }
        if (!isFinite(mn)) { mn = 0; mx = 1; }
        if (mx - mn < 2) { const c = (mx + mn) / 2; mn = c - 1; mx = c + 1; }
        const pad = (mx - mn) * 0.08; mn -= pad; mx += pad;
        const Y = v => top + h - (Math.min(mx, Math.max(mn, Math.min(v, cap))) - mn) / (mx - mn) * h;
        // true distance (set by the slider or script)
        ctx.strokeStyle = reads ? 'rgba(0,48,87,0.28)' : COL.navy; ctx.lineWidth = reads ? 1 : 1.5; ctx.setLineDash(reads ? [3, 3] : []); ctx.beginPath();
        segs.forEach(([ta, tb, v], k) => { const yy = Y(v); const xa = Math.max(x0, tToX(ta)), xb = Math.min(x1, tToX(tb)); if (k === 0) ctx.moveTo(xa, yy); else ctx.lineTo(xa, yy); ctx.lineTo(xb, yy); });
        ctx.stroke(); ctx.setLineDash([]);
        // what the sketch actually received
        if (reads) {
          ctx.strokeStyle = COL.navy; ctx.lineWidth = 1.3; ctx.beginPath();
          let pen = false, lastX = -1;
          for (const [t, v] of reads) {
            if (t < app.view.t0 || t > app.view.t1) { pen = false; continue; }
            const x = tToX(t);
            if (bad(v)) { pen = false; continue; }
            if (!pen) { ctx.moveTo(x, Y(v)); pen = true; } else ctx.lineTo(x, Y(v));
          }
          ctx.stroke();
          ctx.fillStyle = COL.red; lastX = -9;
          for (const [t, v] of reads) { if (!bad(v) || t < app.view.t0 || t > app.view.t1) continue; const x = tToX(t); if (x - lastX < 2) continue; ctx.fillRect(x, top, 1.5, h); lastX = x; }
        }
        // scale labels
        if (h >= 30) {
          ctx.font = '10px "Roboto Flex", Roboto, system-ui, sans-serif'; ctx.fillStyle = COL.muted; ctx.textBaseline = 'alphabetic';
          const u = r.unit ? ' ' + r.unit : '', allInt = segs.every(q => Number.isInteger(q[2])), f = v => (allInt || Math.abs(mx - mn) >= 20 ? Math.round(v) : v.toFixed(1)) + u;
          for (const [txt, yy] of [[f(mx - pad), top + 9], [f(mn + pad), top + h - 1]]) {
            const tw = ctx.measureText(txt).width;
            ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(x0 + 2, yy - 9, tw + 5, 11);
            ctx.fillStyle = COL.muted; ctx.fillText(txt, x0 + 4, yy);
          }
          ctx.font = '11px "Roboto Flex", Roboto, system-ui, sans-serif';
        }
        ctx.lineWidth = 1;
        return;
      }
      for (const [ta, tb, v] of segs) {
        const xa = Math.max(x0, tToX(ta)), xb = Math.min(x1, tToX(tb)), w = Math.max(1, xb - xa);
        if (r.kind === 'bin') { if (v) { ctx.fillStyle = r.out ? COL.buzz : COL.navy; ctx.fillRect(xa, top, w, h); } }
        else if (r.kind === 'mot') {
          if (v) {
            // full-height bar; speed shown by shade so the label always sits on the bar
            const f = Math.abs(v) / 255, a = 0.35 + 0.65 * f;
            ctx.globalAlpha = a; ctx.fillStyle = v > 0 ? COL.navy : COL.gold; ctx.fillRect(xa, top, w, h); ctx.globalAlpha = 1;
            const label = (v > 0 ? 'F' : 'R') + Math.abs(v);
            clipText(label, xa, w, top, h, v > 0 ? (a >= 0.6 ? '#fff' : COL.navy) : COL.navy);
          }
        } else if (r.kind === 'state') {
          ctx.fillStyle = (v % 2 === 0) ? '#6d2e9e' : '#e4d4f3';
          if (typeof v !== 'number') ctx.fillStyle = COL.muted;
          ctx.fillRect(xa, top, w, h);
          ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fillRect(xa, top, 1, h);
          const name = stName(r.id, v);
          if (w > 14) clipText(name, xa, w, top, h, (v % 2 === 0) ? '#fff' : '#6d2e9e');
          if (w > 14) { /* label drawn */ }
          else if (w <= 3 && tb - ta <= 2 * MS && tb < sim.now) {
            // a state that lasted 2 ms or less: red tick with a small arrow, inside the row
            ctx.fillStyle = COL.red; ctx.fillRect(xa - 1, top, 3, h);
            ctx.beginPath(); ctx.moveTo(xa - 5, y + 1); ctx.lineTo(xa + 6, y + 1); ctx.lineTo(xa + 0.5, top + 3); ctx.fill();
          }
        }
      }
      })();
      ctx.restore();
    });
    // cursor
    const cx = tToX(app.cursor);
    if (cx >= x0 && cx <= x1) { ctx.strokeStyle = COL.red; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, H); ctx.stroke(); ctx.lineWidth = 1; }
    if (app.hoverX && app.hoverX > x0) { ctx.strokeStyle = 'rgba(0,48,87,0.35)'; ctx.beginPath(); ctx.moveTo(app.hoverX, AXIS_H); ctx.lineTo(app.hoverX, H); ctx.stroke(); }
  }
  // screen rectangle covering the named timeline rows (the tour rings them)
  function tlRowsRect(ids) {
    if (app.page !== 'sim' || !rows.length) return null;
    const cr = cv.getBoundingClientRect(); let top = Infinity, bot = -Infinity;
    rows.forEach((r, i) => { if (ids.includes(r.id)) { const y = rowY(i); top = Math.min(top, y); bot = Math.max(bot, y + rowH(r)); } });
    if (!isFinite(top)) return null;
    return { left: cr.left, top: cr.top + top, width: cr.width - 8, height: bot - top };
  }
  function rowAt(y) { for (let i = 0; i < rows.length; i++) { const ry = rowY(i), h = rowH(rows[i]); if (y >= ry && y < ry + h) return rows[i]; } return null; }
  function edgeNear(r, t, tolUs) {
    const sim = app.sim; if (!sim || !r || r.sep) return null;
    if (r.kind === 'serial') { let best = null; for (const L of sim.tl.serial) { const d = Math.abs(L[0] - t); if (d <= tolUs && (!best || d < Math.abs(best[0] - t))) best = L; } return best ? { serial: best } : null; }
    if (r.kind === 'loops') return null;
    if (r.kind === 'ana' && sim.tl.reads && sim.tl.reads[r.id]) {
      let best = null; for (const q of sim.tl.reads[r.id]) { const d = Math.abs(q[0] - t); if (d <= tolUs * 3 && (!best || d < Math.abs(best[0] - t))) best = q; }
      if (best) return { read: best, truth: lastEdge(sim.tl.inp[r.id], best[0]) };
    }
    const ed = (sim.tl[r.src] || {})[r.id] || [];
    let best = null;
    for (const e of ed) { const d = Math.abs(e[0] - t); if (d <= tolUs && (!best || d < Math.abs(best[0] - t))) best = e; }
    if (best) return { edge: best };
    const e = lastEdge(ed, t);
    return e ? { during: e } : null;
  }
  function describeEdge(r, hit) {
    if (hit.serial) { const [t, s, l] = hit.serial; return `${(t / S).toFixed(3)} s · Serial: "${s}" · line ${l}`; }
    if (hit.read) {
      const [t, v, l, fn] = hit.read, unit = r.id === 'US' ? 'cm' : 'mm';
      const what = v < 0 ? '−1 (no reading)' : v >= 8190 ? `${v} (no reflection)` : `${v} ${unit}`;
      return `${r.label} read ${what} at ${(t / S).toFixed(3)} s · line ${l}${fn ? ' in ' + fn + '()' : ''}${hit.truth ? ` · true distance ${Math.round(hit.truth[1])} ${unit}` : ''}`;
    }
    const e = hit.edge || hit.during;
    const [t, v, line, fn, src] = e;
    let val;
    if (r.kind === 'mot') val = C.fmtOut(r.id, v);
    else if (r.kind === 'bin') val = r.out ? (v ? 'ON' : 'OFF') : r.src === 'vars' ? (v ? 'true' : 'false') : (v ? 'closed (1)' : 'open (0)');
    else if (r.kind === 'state') val = stName(r.id, v);
    else val = fmtNum(v);
    const who = r.src === 'inp' ? (src === 'script' ? 'input script' : src === 'trigger' ? 'script trigger' : src === 'match' ? 'match schedule' : src === 'user' ? 'manual toggle' : src === 'bounce' ? 'contact bounce' : 'starting condition') : (line ? `line ${line}${fn ? ' in ' + fn + '()' : ''}` : fn || '');
    return `${r.label} ${hit.edge ? 'became' : 'is'} ${val} at ${(t / S).toFixed(3)} s${who ? ' · ' + who : ''}`;
  }
  let drag = null;
  cv.addEventListener('pointerdown', e => { if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return; drag = { x: e.offsetX, t0: app.view.t0, t1: app.view.t1, moved: false, id: e.pointerId }; try { cv.setPointerCapture(e.pointerId); } catch (_) { } });
  cv.addEventListener('pointercancel', () => { drag = null; });
  cv.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (d.moved || !app.sim) return;
    const t = xToT(e.offsetX !== undefined && e.target === cv ? e.offsetX : d.x);
    if (d.x < LABEL_W) return;
    if (!app.live) app.cursor = Math.max(0, Math.min(app.sim.now, t));
    const r = rowAt(e.target === cv ? e.offsetY : -1);
    const hit = edgeNear(r, t, (app.view.t1 - app.view.t0) / cv.clientWidth * 8);
    if (hit) {
      const line = hit.serial ? hit.serial[2] : hit.read ? hit.read[2] : (hit.edge || hit.during)[2];
      if (line) selectLines([line]);
      const info = $('#tlinfo'); info.textContent = describeEdge(r, hit);
      if (line) { const b = document.createElement('button'); b.className = 'btn small tlgo'; b.textContent = isB() ? `Show line ${line} in the State Builder` : `Show line ${line} in the Code page`; b.addEventListener('click', () => goLines([line])); info.appendChild(b); }
    } else $('#tlinfo').textContent = `${(t / S).toFixed(3)} s`;
    draw();
  });
  cv.addEventListener('pointermove', e => {
    if (drag) {
      const dx = e.offsetX - drag.x; if (Math.abs(dx) > 3) drag.moved = true;
      if (drag.moved) { const w = cv.clientWidth - LABEL_W - 8, dt = -dx / w * (drag.t1 - drag.t0); let a = drag.t0 + dt, b = drag.t1 + dt; if (a < 0) { b -= a; a = 0; } app.view = { t0: a, t1: b }; draw(); }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    app.hoverX = e.offsetX;
    const r = rowAt(e.offsetY);
    const t = xToT(e.offsetX);
    const tip = $('#tltip');
    if (r && !r.sep && e.offsetX > LABEL_W && app.sim) {
      const hit = edgeNear(r, t, (app.view.t1 - app.view.t0) / cv.clientWidth * 8);
      tip.textContent = hit ? describeEdge(r, hit) : `${(t / S).toFixed(3)} s`;
      tip.style.display = 'block'; tip.style.left = Math.min(e.offsetX + 14, cv.clientWidth - 260) + 'px'; tip.style.top = (e.offsetY + 14) + 'px';
    } else tip.style.display = 'none';
    drawTimeline();
  });
  cv.addEventListener('pointerleave', () => { app.hoverX = 0; $('#tltip').style.display = 'none'; drawTimeline(); });
  cv.addEventListener('wheel', e => {
    if (!app.sim) return;
    e.preventDefault();
    // sideways swipe or Shift + wheel scrolls through time; the plain wheel zooms around the pointer
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (dx) { tlPanBy(dx * (e.deltaMode === 1 ? 16 : 1) / Math.max(1, cv.clientWidth - LABEL_W - 8) * (app.view.t1 - app.view.t0)); return; }
    if (!e.deltaY) return;
    const t = xToT(e.offsetX), f = e.deltaY > 0 ? 1.25 : 0.8;
    let a = t - (t - app.view.t0) * f, b = t + (app.view.t1 - t) * f;
    if (b - a < 5 * MS) return;
    if (a < 0) { b -= a; a = 0; }
    app.view = { t0: a, t1: b }; draw();
  }, { passive: false });
  cv.addEventListener('dblclick', () => { if (app.sim) { app.view = { t0: 0, t1: Math.max(app.sim.now, 5 * S) }; draw(); } });
  $('#zoomin').addEventListener('click', () => zoom(0.5));
  $('#zoomout').addEventListener('click', () => zoom(2));
  $('#zoomfit').addEventListener('click', () => { if (app.sim) { app.view = { t0: 0, t1: Math.max(app.sim.now, 5 * S) }; draw(); } });
  $('#zoommatch').addEventListener('click', () => { if (app.sim && app.sim.tl.matches.length) { const m = app.sim.tl.matches[app.sim.tl.matches.length - 1]; app.view = { t0: Math.max(0, m.start - 0.5 * S), t1: m.end + 1 * S }; draw(); } });
  // ---- horizontal scrollbar under the timeline: thumb = visible window, track = the whole run
  const tlTotal = () => Math.max(app.sim ? app.sim.now : 0, app.view.t1, 5 * S);
  function tlPanTo(t0) { const w = app.view.t1 - app.view.t0, a = Math.max(0, Math.min(t0, tlTotal() - w)); app.view = { t0: a, t1: a + w }; draw(); }
  function tlPanBy(dt) { tlPanTo(app.view.t0 + dt); }
  const tlScroll = $('#tlscroll'), tlTrack = $('#tltrack'), tlThumb = $('#tlthumb');
  function updScroll() {
    tlScroll.hidden = !app.sim;
    if (!app.sim) return;
    const T = tlTotal(), W = tlTrack.clientWidth, w = app.view.t1 - app.view.t0;
    const tw = Math.max(28, Math.min(W, w / T * W)), x = T > w ? app.view.t0 / (T - w) * (W - tw) : 0;
    tlThumb.style.width = tw + 'px'; tlThumb.style.left = x + 'px';
    const pct = T > w ? Math.round(app.view.t0 / (T - w) * 100) : 0;
    tlThumb.setAttribute('aria-valuenow', String(pct));
    tlThumb.setAttribute('aria-valuetext', `Showing ${(app.view.t0 / S).toFixed(1)} to ${(app.view.t1 / S).toFixed(1)} s of ${(T / S).toFixed(1)} s`);
  }
  window.SandboxLearn.drag(tlScroll, {
    start: e => {
      if (!app.sim) return null;
      const T = tlTotal(), W = tlTrack.clientWidth, w = app.view.t1 - app.view.t0, tw = tlThumb.offsetWidth;
      if (e.target !== tlThumb) { const r = tlTrack.getBoundingClientRect(); tlPanTo((e.clientX - r.left - tw / 2) / Math.max(1, W - tw) * (T - w)); }
      tlThumb.classList.add('drag');
      return { t0: app.view.t0, k: (T - w) / Math.max(1, W - tw) };
    },
    move: (dx, dy, c) => { if (c) tlPanTo(c.t0 + dx * c.k); },
    end: () => tlThumb.classList.remove('drag'),
  });
  tlThumb.addEventListener('keydown', e => {
    if (!app.sim) return;
    const w = app.view.t1 - app.view.t0;
    const m = { ArrowLeft: -0.1 * w, ArrowRight: 0.1 * w, PageUp: -w, PageDown: w }[e.key];
    if (m !== undefined) tlPanBy(m); else if (e.key === 'Home') tlPanTo(0); else if (e.key === 'End') tlPanTo(Infinity); else return;
    e.preventDefault();
  });
  function zoom(f) { if (!app.sim) return; const c = app.cursor >= app.view.t0 && app.cursor <= app.view.t1 ? app.cursor : (app.view.t0 + app.view.t1) / 2; let a = c - (c - app.view.t0) * f, b = c + (app.view.t1 - c) * f; if (a < 0) { b -= a; a = 0; } app.view = { t0: a, t1: b }; draw(); }
  window.addEventListener('resize', () => draw());

  // ------------------------------------------------------------------ draw all
  let drawQueued = false;
  // ------------------------------------------------------------------ timeline as text: event list, table view, keyboard cursor
  function tlEvents(t0, t1, cap = 600) {
    const sim = app.sim; if (!sim) return { list: [], more: 0 };
    if (!rows.length) buildRows();
    const out = [];
    for (const r of rows) {
      if (r.sep || r.kind === 'loops') continue;
      if (r.kind === 'serial') { for (const L of sim.tl.serial) if (L[0] >= t0 && L[0] <= t1) out.push({ t: L[0], text: `Serial: "${L[1]}"`, line: L[2] }); continue; }
      const ed = (sim.tl[r.src] || {})[r.id] || [];
      for (const e of ed) if (e[0] >= t0 && e[0] <= t1 && e[4] !== 'bounce') out.push({ t: e[0], text: describeEdge(r, { edge: e }).replace(/ at [\d.]+ s/, ''), line: r.src === 'inp' ? 0 : e[2] });
    }
    out.sort((a, b) => a.t - b.t);
    return { list: out.slice(0, cap), more: Math.max(0, out.length - cap) };
  }
  function matchTime(t) { const m = app.sim && app.sim.tl.matches.find(mm => t >= mm.start && t <= mm.end + 3 * S); return m ? ((t - m.start) / S).toFixed(3) + ' s' : ''; }
  function renderTlTable() {
    const box = $('#tltable'); if (box.hidden) return;
    if (!app.sim) { box.textContent = 'Run a match to list events.'; return; }
    const key = [app.sim.now, app.view.t0, app.view.t1, app.sim.tl.serial.length, rows.length].join(':');
    if (box._key === key) { box.querySelectorAll('tbody tr').forEach(tr => tr.classList.toggle('at', Math.abs(+tr.dataset.t - app.cursor) < 500)); return; }
    box._key = key;
    const { list, more } = tlEvents(app.view.t0, app.view.t1);
    const tbl = document.createElement('table');
    tbl.innerHTML = `<caption>${list.length} changes from ${(app.view.t0 / S).toFixed(2)} s to ${(app.view.t1 / S).toFixed(2)} s after power on${more ? `, first ${list.length} shown. Zoom in to see the rest.` : '.'} Contact bounce edges are left out.</caption><thead><tr><th scope="col">Time</th><th scope="col">Match time</th><th scope="col">Change</th><th scope="col">Line</th></tr></thead>`;
    const tb = document.createElement('tbody');
    for (const ev of list) {
      const tr = document.createElement('tr'); tr.dataset.t = ev.t; if (Math.abs(ev.t - app.cursor) < 500) tr.className = 'at';
      tr.innerHTML = `<td class="t"><button type="button" title="Move the cursor here">${(ev.t / S).toFixed(3)} s</button></td><td>${matchTime(ev.t)}</td><td></td><td>${ev.line || ''}</td>`;
      tr.children[2].textContent = ev.text.replace(/ · line \d+.*$/, '');
      tr.querySelector('button').addEventListener('click', () => { app.cursor = ev.t; if (ev.line) selectLines([ev.line]); draw(); });
      tb.append(tr);
    }
    tbl.append(tb); box.replaceChildren(tbl);
  }
  $('#tltablebtn').addEventListener('click', () => {
    const on = $('#tltable').hidden; $('#tltable').hidden = !on; document.body.classList.toggle('tltable-on', on);
    $('#tltablebtn').setAttribute('aria-pressed', on ? 'true' : 'false'); store.set('tltable', on); renderTlTable(); if (!on) draw();
  });
  if (store.get('tltable', false)) $('#tltablebtn').click();
  function cursorText() {
    if (!app.sim) return 'No run yet';
    const t = app.cursor, at = tlEvents(t - 500, t + 500, 6).list.map(e => e.text.replace(/ · line \d+.*$/, ''));
    return `${(t / S).toFixed(3)} s after power on${matchTime(t) ? ', match time ' + matchTime(t) : ''}${at.length ? '. ' + at.join('. ') : ''}`;
  }
  cv.addEventListener('keydown', e => {
    if (!app.sim || app.live) return;
    const all = tlEvents(0, app.sim.now, 100000).list, t = app.cursor; let n = null;
    if (e.key === 'ArrowRight') { const ev = all.find(x => x.t > t + 500); n = ev ? ev.t : app.sim.now; }
    else if (e.key === 'ArrowLeft') { const ev = [...all].reverse().find(x => x.t < t - 500); n = ev ? ev.t : 0; }
    else if (e.key === 'PageUp') n = t - S; else if (e.key === 'PageDown') n = t + S;
    else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = app.sim.now;
    else return;
    e.preventDefault();
    app.cursor = Math.max(0, Math.min(app.sim.now, n));
    if (app.cursor < app.view.t0 || app.cursor > app.view.t1) { const w = app.view.t1 - app.view.t0; app.view = { t0: Math.max(0, app.cursor - w / 2), t1: Math.max(0, app.cursor - w / 2) + w }; }
    const ev = all.find(x => Math.abs(x.t - app.cursor) < 500); if (ev && ev.line) selectLines([ev.line], false);
    $('#tlinfo').textContent = cursorText();
    draw();
  });
  function updateA11y() {
    cv.setAttribute('aria-valuemin', '0'); cv.setAttribute('aria-valuemax', String(app.sim ? Math.round(app.sim.now / 1000) : 0));
    cv.setAttribute('aria-valuenow', String(Math.round((app.cursor || 0) / 1000)));
    cv.setAttribute('aria-valuetext', cursorText());
    const bs = app.sim ? boardState(app.cursor) : null, sr = $('#boardsr');
    let txt = 'Board not running.';
    if (bs) {
      const mot = k => { const v = bs.motors[k]; return `${k === 'M1' ? 'Motor 1' : 'Motor 2'} ${C.fmtOut(k, v)}`; };
      const ins = [2, 3, 4, 5, 6, 7, 8, 9].filter(b => bs.inputs['B' + b]).map(b => 'switch ' + b);
      txt = `At ${(app.cursor / S).toFixed(2)} s: ${mot('M1')}, ${mot('M2')}. ` + [1, 2, 3, 4].map(d => `DO${d} ${bs.mos['D' + d] ? 'on' : 'off'}`).join(', ') + `. Track ${bs.inputs.B1 ? 'closed' : 'open'}. ${ins.length ? 'Closed: ' + ins.join(', ') + '.' : 'All switches open.'} Ultrasonic ${bs.vals.US}, LIDAR ${bs.vals.LIDAR}, pot ${bs.vals.POT}.` + (bs.states && bs.states.length ? ' State: ' + bs.states.map(x => x.join(' ')).join(', ') + '.' : '');
    }
    if (sr.textContent !== txt) sr.textContent = txt;
  }
  function draw() {
    if (drawQueued) return; drawQueued = true;
    requestAnimationFrame(() => {
      drawQueued = false;
      drawTimeline(); updScroll(); renderBoardAndWatch(); renderSerial(); markDiagram(); updateA11y(); renderTlTable();
      $('#play').disabled = !app.sim || !!app.live;
    });
  }

  // ------------------------------------------------------------------ help
  const helpOpen = on => { $('#help').classList.toggle('open', on); if (on) { $('#help').querySelector('.card').setAttribute('tabindex', '-1'); $('#helpclose').focus(); } else $('#helpbtn').focus(); };
  $('#helpbtn').addEventListener('click', () => helpOpen(!$('#help').classList.contains('open')));
  $('#helpclose').addEventListener('click', () => helpOpen(false));
  document.addEventListener('keydown', e => {
    const hp = $('#help'); if (!hp.classList.contains('open')) return;
    if (e.key === 'Escape') { e.preventDefault(); helpOpen(false); return; }
    if (e.key === 'Tab') { const f = [...hp.querySelectorAll('button, a[href], input, select, [tabindex="0"]')]; if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } else if (!hp.contains(document.activeElement)) { e.preventDefault(); a.focus(); } }
  });


  // ------------------------------------------------------------------ floating board window
  const bwin = $('#boardwin');
  // phone-sized screens start with the board minimized to its title bar so it does not cover the work area
  const BW = Object.assign({ w: 800, x: null, y: 64, open: true, min: window.innerWidth < 760 }, store.get('bwin', {}));
  const bwAspect = B.STAGE[3] / B.STAGE[2];
  function bwPlace() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const minW = Math.min(520, vw - 16), maxW = Math.max(minW, vw - 16);
    BW.w = Math.min(Math.max(minW, BW.w), maxW, Math.max(minW, (vh - 110) / bwAspect));
    if (vw < 760) { BW.w = vw - 16; BW.x = 8; }
    if (BW.x === null) BW.x = vw - BW.w - 16;
    const wNow = BW.min ? bwin.offsetWidth || 300 : BW.w;
    BW.x = Math.min(Math.max(8 - wNow + 120, BW.x), vw - 120);
    BW.y = Math.min(Math.max(0, BW.y), vh - 40);
    bwin.style.width = BW.w + 'px'; bwin.style.left = BW.x + 'px'; bwin.style.top = BW.y + 'px';
    // small screens: the minimized title bar docks at the bottom, clear of the wrapped top bar
    if (vw < 760 && BW.min && BW.open) { bwin.style.top = 'auto'; bwin.style.bottom = '8px'; } else bwin.style.bottom = '';
    bwin.classList.toggle('hidden', !BW.open); bwin.classList.toggle('min', !!BW.min);
    $('#boardbtn').setAttribute('aria-pressed', BW.open ? 'true' : 'false');
    $('#bwmin').setAttribute('aria-label', BW.min ? 'Restore the board' : 'Minimize the board');
    bwin.classList.toggle('compact', BW.w < 700);
    bwLayout(BW.w < 700, BW.w < 600);
    bwin.querySelectorAll('.swc').forEach(c => c.classList.toggle('narrow', BW.w < 640 && BW.w >= 700));
    // keep the window inside the screen: the body scrolls when the controls panel makes it tall
    bwin.style.maxHeight = Math.max(160, vh - BW.y - 8) + 'px';
  }
  // Compact layout: below 700 px the switch and sensor controls leave the board and stack in a panel
  // under it, and the board graphic crops its side margins so the board itself fills the width.
  // Below 600 px the smallest pin and LED labels (under about 9 px tall) hide as well.
  let bwSmall = null;
  function bwLayout(small, tiny) {
    bwin.classList.toggle('btiny', tiny);
    if (small === bwSmall) return; bwSmall = small;
    bwin.classList.toggle('bsmall', small);
    const stage = $('#bstage'), sw = $('#btns'), ana = [...document.querySelectorAll('#bstage .ana2, #bctlana .ana2')], tc = $('#trackchip');
    if (small) { $('#bctlsw').append(sw); $('#bctlana').append(...ana, tc); }
    else { stage.append(sw, ...ana, tc); }
    $('#bctl').hidden = !small;
    $('#board').setAttribute('viewBox', small ? '0 0 680 520' : B.STAGE.join(' '));
  }
  function bwSave() { store.set('bwin', { w: BW.w, x: BW.x, y: BW.y, open: BW.open, min: BW.min }); }
  function showBoard(on) { BW.open = on; if (on) BW.min = false; bwPlace(); bwSave(); }
  $('#boardbtn').addEventListener('click', () => showBoard(!BW.open || BW.min));
  $('#bwclose').addEventListener('click', () => showBoard(false));
  $('#bwmin').addEventListener('click', () => { BW.min = !BW.min; bwPlace(); bwSave(); });
  $('#bwhead').addEventListener('dblclick', e => { if (e.target.closest('button,.menu')) return; BW.min = !BW.min; bwPlace(); bwSave(); });
  const LD = window.SandboxLearn.drag;
  LD($('#bwhead'), {
    threshold: 4, skip: e => !!e.target.closest('button,.menu,select,input,label'),
    start: () => { bwin.classList.add('drag'); return { ox: BW.x, oy: BW.y }; },
    move: (dx, dy, c) => { BW.x = c.ox + dx; BW.y = c.oy + dy; bwPlace(); },
    end: () => { bwin.classList.remove('drag'); bwSave(); },
  });
  LD($('#bwgrip'), {
    start: () => { bwin.classList.add('resize'); return { ow: BW.w }; },
    move: (dx, dy, c) => { const ddy = dy / bwAspect; BW.w = c.ow + (Math.abs(dx) >= Math.abs(ddy) ? dx : ddy); bwPlace(); },
    end: () => { bwin.classList.remove('resize'); bwSave(); },
  });
  window.addEventListener('resize', () => bwPlace());
  // keyboard: the title moves the window (arrow keys) and resizes it (Shift + arrow keys)
  (() => {
    const t = $('#bwhead .bwtitle'); t.tabIndex = 0; t.setAttribute('role', 'button');
    t.setAttribute('aria-label', 'Driver board window. Arrow keys move it, Shift plus arrow keys resize it.');
    t.addEventListener('keydown', e => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return;
      e.preventDefault();
      if (e.shiftKey) BW.w += (d[0] || -d[1]) * 40; else { BW.x += d[0] * 40; BW.y += d[1] * 40; }
      bwPlace(); bwSave();
    });
  })();
  $('#livebtn').addEventListener('click', () => { if (app.live && (!BW.open || BW.min)) showBoard(true); });
  bwPlace();

  // ------------------------------------------------------------------ dock, sub-tabs, menus
  // Findings and Stress tests sit under the timeline: asking for either opens the timeline and scrolls to it
  function setDock(name) {
    const sec = { findings: '#sec-findings', stress: '#sec-stress' }[name];
    if (sec) { setDock('timeline'); requestAnimationFrame(() => { const e = $(sec); if (e) e.scrollIntoView({ block: 'nearest' }); }); return; }
    app.dock = name; store.set('dock', name);
    document.querySelectorAll('.dtab').forEach(b => { const on = b.dataset.dock === name; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
    document.querySelectorAll('.dpane').forEach(p => p.classList.toggle('on', p.id === 'dp-' + name));
    document.body.className = document.body.className.replace(/\bdock-(?!min\b)\w+/g, '').trim() + ' dock-' + name;
    if (name === 'timeline') requestAnimationFrame(() => draw());
  }
  document.querySelectorAll('.dtab').forEach(b => {
    b.id = 'dtab-' + b.dataset.dock; b.setAttribute('aria-controls', 'dp-' + b.dataset.dock);
    const p = $('#dp-' + b.dataset.dock); if (p) { p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', b.id); }
    b.addEventListener('click', () => { setDock(b.dataset.dock); if (b.dataset.dock === 'timeline') $('#dp-timeline').scrollTop = 0; });
  });
  // arrow keys move between tabs in a tab list (code/builder views and the results panel)
  document.querySelectorAll('[role=tablist]').forEach(tl => tl.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const tabs = [...tl.querySelectorAll('[role=tab]')].filter(t => t.offsetParent !== null), i = tabs.indexOf(document.activeElement); if (i < 0) return;
    e.preventDefault();
    const j = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    tabs[j].focus(); tabs[j].click();
  }));
  function setSub(name) { document.querySelectorAll('.stab').forEach(b => b.classList.toggle('on', b.dataset.sub === name)); document.querySelectorAll('.sub').forEach(p => p.classList.toggle('on', p.id === 'sub-' + name)); store.set('sub', name); }
  document.querySelectorAll('.stab').forEach(b => b.addEventListener('click', () => setSub(b.dataset.sub)));
  function setCount(id, n, kind) { const e = $('#' + id); e.textContent = n ? String(n) : ''; e.className = 'cnt' + (kind ? ' ' + kind : ''); }
  function updCounts() {
    const f = app.findings || [], st = app.stress || [];
    const err = f.filter(x => x.sev === 'error').length, warn = f.filter(x => x.sev === 'warn').length;
    setCount('cnt-findings', f.length, err ? 'bad' : warn ? 'warn' : '');
    setCount('cnt-tl', err + warn, err ? 'bad' : warn ? 'warn' : '');
    const flags = st.filter(r => r.status === 'flag' || r.status === 'error').length;
    setCount('cnt-stress', st.length ? (flags || st.length) : 0, st.length ? (flags ? 'warn' : 'good') : '');
    setCount('cnt-script', (app.script || []).length, '');
  }
  // drop-down menus ([data-menu] buttons)
  const closeMenus = (refocus) => document.querySelectorAll('.menu.open').forEach(x => {
    x.classList.remove('open'); const b = document.querySelector(`[data-menu="${x.id}"]`);
    if (b) { b.setAttribute('aria-expanded', 'false'); if (refocus && x.contains(document.activeElement)) b.focus(); }
  });
  document.querySelectorAll('[data-menu]').forEach(b => {
    b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', b.dataset.menu);
    b.addEventListener('click', e => {
      e.stopPropagation();
      const m = $('#' + b.dataset.menu), open = !m.classList.contains('open');
      closeMenus(false);
      m.classList.toggle('open', open); b.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open && e.detail === 0) { const f = m.querySelector('button, input, select, label.filebtn'); if (f) (f.tagName === 'LABEL' ? f.querySelector('input') || f : f).focus(); }
    });
  });
  document.addEventListener('click', e => { if (!e.target.closest('.menu')) closeMenus(false); });
  document.querySelectorAll('.menu .mitem').forEach(i => i.addEventListener('click', () => setTimeout(() => closeMenus(false), 0)));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('.menu.open')) closeMenus(true); });
  document.addEventListener('focusin', e => { document.querySelectorAll('.menu.open').forEach(m => { const b = document.querySelector(`[data-menu="${m.id}"]`); if (!m.contains(e.target) && e.target !== b) { m.classList.remove('open'); if (b) b.setAttribute('aria-expanded', 'false'); } }); });

  // ------------------------------------------------------------------ State Builder
  // Both tabs share one set of simulation panels. They move into the open tab, and each tab
  // keeps its own run, findings, stress results and input script.
  const SB = window.SandboxBuilder, SG = window.SandboxBuilderGen;
  // app.tab is the SOURCE that runs (the toggle in the top bar); app.page is the page on screen.
  // Each source keeps its own run, findings and stress results. The input script is shared.
  const TABKEYS = ['compiled', 'stmtSet', 'sim', 'mainSim', 'findings', 'stress', 'viewing', 'cursor', 'view', 'mode', 'fromLive', 'dirty', 'sel', '_st'];
  function defaults() {
    return { compiled: null, stmtSet: null, sim: null, mainSim: null, findings: [], stress: [], viewing: null, cursor: 0, view: { t0: 0, t1: END_US }, mode: 'replay', dirty: true, sel: { lines: [], err: 0 } };
  }
  function setSource(t) {
    const prev = app.tab, b = t === 'builder';
    if (prev && prev !== t) {
      stopLive(); app.playing = false; $('#play').textContent = 'Play';
      for (const k of TABKEYS) tabState[prev][k] = app[k];
      const next = { ...defaults(), ...tabState[t] };
      for (const k of TABKEYS) app[k] = next[k];
    }
    app.tab = t;
    app.script = SB.scriptRef();
    if (typeof hw !== 'undefined' && hw.follow && hw.session) { app.sim = hw.session; app.mainSim = hw.session; app.mode = 'hw'; app.viewing = null; hwResolve(); hwRender(); }
    document.body.classList.toggle('src-builder', b);
    document.querySelectorAll('.srcb').forEach(e => { const on = (e.dataset.src === 'builder') === b; e.classList.toggle('on', on); e.setAttribute('aria-checked', on ? 'true' : 'false'); e.tabIndex = on ? 0 : -1; });
    store.set('src2', t);
    if (!b) SB.markRun(null);
    showStatus();
    renderScript(); renderFindings(); renderStress(); renderBanner();
    requestAnimationFrame(() => { renderGutter(); draw(); });
  }
  function setPage(pg) {
    app.page = pg;
    document.body.classList.remove('page-builder', 'page-code', 'page-sim');
    document.body.classList.add('page-' + pg);
    for (const t of ['builder', 'code', 'sim']) { const e = $('#tab-' + t), on = t === pg; e.classList.toggle('on', on); e.setAttribute('aria-selected', on ? 'true' : 'false'); e.tabIndex = on ? 0 : -1; }
    store.set('page', pg);
    if (pg === 'builder') { SB.show(); if (isB() && app.sel.lines.length) SB.showLines(app.sel.lines); }
    renderFsum();
    requestAnimationFrame(() => {
      if (pg === 'code') { renderGutter(); const l = app.sel.err || app.sel.lines[0]; if (!isB() && l) { const top = (l - 1) * LH, h = ta.clientHeight; if (top < ta.scrollTop + 10 || top > ta.scrollTop + h - 40) ta.scrollTop = Math.max(0, top - h / 3); syncScroll(); } }
      if (pg === 'builder') markDiagram();
      draw();
    });
  }
  $('#tab-builder').addEventListener('click', () => setPage('builder'));
  $('#tab-code').addEventListener('click', () => setPage('code'));
  $('#tab-sim').addEventListener('click', () => setPage('sim'));
  // The Simulate switch: one on the Analysis page, one on the board. Both pick the same source.
  document.querySelectorAll('.srcb').forEach(e => e.addEventListener('click', () => { if (app.tab !== e.dataset.src) setSource(e.dataset.src); }));
  // radio group: arrow keys move the choice
  document.querySelectorAll('.srctog').forEach(g => g.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault(); const t = app.tab === 'builder' ? 'code' : 'builder'; setSource(t); const f = g.querySelector(`.srcb[data-src="${t}"]`); if (f) f.focus();
  }));
  // generated code beside the diagram: shown by default on wide screens
  function setBside(on) { $('#bside').hidden = !on; $('#bcodebtn').setAttribute('aria-pressed', on ? 'true' : 'false'); store.set('bside', on); }
  $('#bcodebtn').addEventListener('click', () => setBside($('#bside').hidden));
  setBside(store.get('bside', window.innerWidth >= 1100));
  // Show a page and make it the source when it holds a program
  function go(t) { setSource(t); setPage(t); }
  // Run summary under each editor: counts, the top findings, and the way to the Analysis page
  function renderFsum() {
    for (const t of ['code', 'builder']) {
      const box = $('#fsum-' + t); if (!box) continue;
      const st = t === app.tab ? app : tabState[t] || {};
      const f = st.findings || [], sr = st.stress || [];
      if (!st.sim && !f.length && !sr.length) { box.hidden = true; box.innerHTML = ''; continue; }
      box.hidden = false;
      const n = k => f.filter(x => x.sev === k).length, err = n('error'), warn = n('warn'), info = n('info');
      const flags = sr.filter(r => r.status === 'flag' || r.status === 'error').length, pass = sr.filter(r => r.status === 'pass').length;
      const parts = [];
      if (st.sim && st.sim.hw) {
        box.innerHTML = '<div class="fshead"><b>Showing the Teensy</b> <span>Live data over USB. Quick Match runs the simulator again.</span><span class="grow"></span><button class="btn small fsopen">Open Analysis</button></div>';
        box.querySelector('.fsopen').addEventListener('click', () => { setPage('sim'); setDock('hw'); });
        continue;
      }
      if (st.sim && !err) parts.push(st.viewing ? `<b>Viewing a stress test run</b>` : st.mode === 'live' || st.fromLive ? '<b>Live run</b>' : '<b>Match complete</b>');
      parts.push(err ? `<span class="sev error">${err} error${err > 1 ? 's' : ''}</span>` : '', warn ? `<span class="sev warn">${warn} to check</span>` : '', info ? `<span class="sev info">${info} note${info > 1 ? 's' : ''}</span>` : '');
      if (!err && !warn && st.sim) parts.push('No problems found');
      if (sr.length) parts.push(`Stress tests: ${flags ? `<b>${flags} to check</b>, ` : ''}${pass} passed`);
      const live = t === app.tab;
      box.innerHTML = `<div class="fshead">${parts.filter(Boolean).join(' ')}<span class="grow"></span>${live ? '' : '<span class="muted">Results from the last run of this page. The toggle is set to the other source.</span>'}<button class="btn small fsopen">Open Analysis</button></div>`;
      const top = f.filter(x => x.sev !== 'info').slice(0, 3);
      for (const x of top) {
        const r = document.createElement('button'); r.className = 'fsrow';
        r.innerHTML = `<span class="sev ${x.sev}">${{ error: 'Error', warn: 'Check' }[x.sev]}</span><span>${esc(x.title)}</span>`;
        r.addEventListener('click', () => { if (t !== app.tab) setSource(t); if (x.t !== undefined && app.sim) { app.cursor = x.t; draw(); } if (x.lines && x.lines.length) selectLines(x.lines.slice(0, 200)); });
        box.appendChild(r);
      }
      box.querySelector('.fsopen').addEventListener('click', () => { if (t !== app.tab) setSource(t); setPage('sim'); setDock(err || warn ? 'findings' : sr.length && flags ? 'stress' : 'timeline'); });
    }
  }
  function checkImport() { $('#importbanner').classList.toggle('show', ta.value.includes('ME2110 State Builder diagram') && !!SG.readDiagram(ta.value)); }
  // Current state of each machine at the timeline cursor, drawn on the diagram itself
  function markDiagram() {
    if (!isB()) return;
    const p = SB.project(), g = SB.generated(), sim = app.sim;
    if (!sim || (app.dirty && !sim.hw)) { SB.markRun(null); return; }
    const act = {}, tin = {}, visited = new Set();
    for (const m of p.machines) {
      const meta = g.meta[m.id]; if (!meta) continue;
      const hist = sim.tl.state[meta.stateVar] || [];
      const e = hist.length ? lastEdge(hist, app.cursor) : null;
      act[m.id] = e ? meta.states[e[1]] : (app.cursor > 0 ? m.init : null);
      tin[m.id] = e ? app.cursor - e[0] : null;
      visited.add(m.id + ':' + m.init);
      for (const h of hist) if (meta.states[h[1]]) visited.add(m.id + ':' + meta.states[h[1]]);
    }
    const ran = new Set(); if (sim.cov) for (const l in sim.cov) if (sim.cov[l]) ran.add(+l);
    SB.markRun({ active: act, timeIn: tin, visited, ran, stmts: sim.hw ? null : app.stmtSet });   // hardware does not report lines
  }
  $('#imp-open').addEventListener('click', () => {
    const p = SG.readDiagram(ta.value); if (!p) return;
    SB.open(p, `Opened "${p.name}" from the pasted sketch. Edit the diagram, then press Quick Match.`);
    go('builder');
  });
  $('#bascode').addEventListener('click', () => {
    const code = SB.fresh().code, script = JSON.parse(JSON.stringify(SB.scriptRef()));
    go('code');
    if (ta.value.trim() && ta.value !== code) { app.undo = { src: ta.value, script: JSON.parse(JSON.stringify(app.script || [])) }; $('#restore').style.display = ''; }
    loadSketch(code, script);
    setStatus('The generated code is now in the editor, ready to change by hand. The diagram stays in the State Builder. Restore previous sketch brings back the code that was here.', 'good');
  });
  document.addEventListener('keydown', e => { if (app.page !== 'code' && (e.ctrlKey || e.metaKey) && e.key === 'Enter' && !e.target.closest('textarea')) { e.preventDefault(); runFromPage(); } });
  SB.mount({
    highlight, store,
    status: (msg, kind) => setStatus(msg, kind),
    onChange: () => { if (isB()) { app.dirty = true; SB.markRun(null); } else tabState.builder.dirty = true; try { hwRenameSoon(); } catch (_) { } },
    onReplace: () => { app.script = SB.scriptRef(); renderScript(); if (isB()) app.dirty = true; else tabState.builder.dirty = true; try { hwRenameSoon(); } catch (_) { } },
  });

  // ------------------------------------------------------------------ Learn window
  window.SandboxLearn.mount({
    store, highlight, G: SG,
    openSketch(src, script, title) {
      go('code');
      if (ta.value.trim() && ta.value !== src) { app.undo = { src: ta.value, script: JSON.parse(JSON.stringify(app.script || [])) }; $('#restore').style.display = ''; }
      loadSketch(src, script || []);
      setStatus(`Loaded the example for ${title} into the Code page. Press Quick Match. Restore previous sketch brings back the code that was replaced.`, 'good');
    },
    openDiagram(p) {
      go('builder');
      SB.open(p, `Opened "${p.name}". ${p.desc || ''} Restore previous diagram brings back the one that was replaced.`);
    },
  });
  $('#learnbtn').addEventListener('click', () => window.SandboxLearn.toggle());


  // ------------------------------------------------------------------ hardware: live telemetry from a Teensy (library v1.2.0)
  // The link fills an HwSession, which has the same timeline (tl) as a simulation. While the
  // Hardware view is followed, app.sim is that session and the board, timeline, Serial Monitor
  // and diagram show the robot. A Quick Match or A simulation takes the display back; "Show live data" returns to it.
  const TMX = window.SandboxTelemetry;
  const hw = { link: null, session: null, follow: false, status: 'idle', detail: '', names: null, info: null, lastDraw: 0, raf: 0 };
  const isHw = () => !!(app.sim && app.sim.hw);
  // names for a state value: the sketch's enum, typed names, or the number
  function stName(name, v) {
    if (isHw()) { const r = hw.names && hw.names.byName[name]; return r && r.names[v] !== undefined ? r.names[v] : String(v); }
    return app.compiled ? C.enumName(app.compiled.info, name, v) : String(v);
  }
  // the program behind the names changed: work the names out again shortly after
  let hwRenameT = 0;
  function hwRenameSoon() { clearTimeout(hwRenameT); hwRenameT = setTimeout(() => { if (hw.session) { hwResolve(); hwRender(); draw(); } }, 400); }
  function hwCompileQuiet() {
    try { return compile(srcText()).info; } catch (_) { return null; }
  }
  // Work out names and which watches are state machines, then file each watch's history in tl.state or tl.vars to match.
  function hwResolve() {
    const sess = hw.session; if (!sess) return;
    hw.info = hwCompileQuiet();
    hw.names = TMX.resolve(hw.info, sess.watches, store.get('hwNames', {}));
    for (const w of sess.watches) {
      const r = hw.names.byName[w.name], want = !!(r && r.machine);
      if (w.machine === want) continue;
      const from = w.machine ? sess.tl.state : sess.tl.vars, to = want ? sess.tl.state : sess.tl.vars;
      if (from[w.name]) { to[w.name] = from[w.name]; delete from[w.name]; }
      w.machine = want;
    }
  }
  function hwFollow(on) {
    hw.follow = on;
    if (on && hw.session) {
      stopLive(); app.playing = false; $('#play').textContent = 'Play';
      app.sim = hw.session; app.mainSim = hw.session; app.viewing = null; app.mode = 'hw';
      app.findings = []; renderFindings(); app.stress = []; renderStress(); renderBanner();
      hwResolve();
      if (!hw.raf) hw.raf = requestAnimationFrame(hwFrame);
    }
    document.body.classList.toggle('ishw', on && !!hw.session);
    boardReadOnly(on && !!hw.session);
    hwRender();
  }
  function hwFrame(ts) {
    hw.raf = 0;
    if (!hw.follow) return;
    if (app.sim !== hw.session) { hwFollow(false); return; }   // a simulation took the display
    hw.raf = requestAnimationFrame(hwFrame);
    if (ts - hw.lastDraw < 50) return;                          // about 20 redraws a second
    hw.lastDraw = ts;
    const s = hw.session;
    s.tick();
    app.cursor = s.now;
    const span = Math.max(20 * S, Math.min(app.view.t1 - app.view.t0, 60 * S));
    app.view = { t0: Math.max(0, s.now - span * 0.85), t1: Math.max(span, s.now + span * 0.15) };
    draw();
    if (ts - (hw.lastHealth || 0) > 400) { hw.lastHealth = ts; hwHealth(); if (app.page === 'sim' && app.dock === 'hw') hwWatchTable(); }
  }
  function hwLink() {
    if (hw.link) return hw.link;
    hw.link = new TMX.Link({
      status: (st, detail) => { hw.status = st; hw.detail = detail; hwRender(); },
      session: (sess, why) => {
        const wasShown = hw.follow || !hw.session;
        hw.session = sess;
        if (wasShown) { hwFollow(true); setStatus(sess.textOnly ? 'Teensy connected. Telemetry is off in this sketch, so the Serial Monitor shows its text only.' : `Teensy streaming: sketch built ${fmtBuild(sess.hello.built)}.`, 'good'); }
        else hwRender();
      },
      text: () => { if (isHw()) draw(); },
      frame: () => { },
    });
    return hw.link;
  }
  function fmtBuild(b) {
    const d = new Date(String(b).replace(/\s+/g, ' '));
    return Number.isNaN(+d) ? (b || 'unknown') : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + ', ' + d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  }
  $('#hwconnect').addEventListener('click', async () => {
    const L = hwLink();
    if (['opening', 'waiting', 'nohello', 'streaming', 'lost'].includes(hw.status) || L.state !== 'idle') { await L.disconnect(); hwFollow(false); setStatus('Teensy disconnected. The recorded data stays on the timeline until the next run.'); return; }
    hw.follow = true;
    await L.connect();
  });
  $('#hwshow').addEventListener('click', () => { hwFollow(true); setPage('sim'); });
  $('#hwraw').addEventListener('click', () => {
    if (!hw.link) return;
    const a = document.createElement('a'), d = new Date(), p = n => String(n).padStart(2, '0');
    a.href = URL.createObjectURL(new Blob([hw.link.rawLog()], { type: 'text/plain' }));
    a.download = `teensy-raw-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.txt`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    setStatus('Saved the raw data from the Teensy: the last few minutes of frames and text.', 'good');
  });
  // with a Teensy streaming, the chip opens its timeline. Without one, the Hardware tab, where Connect is.
  $('#hwchip').addEventListener('click', () => { const on = !!hw.session && hw.status === 'streaming'; setPage('sim'); setDock(on ? 'timeline' : 'hw'); if (on && !hw.follow) hwFollow(true); });
  function hwRender() {
    const st = hw.status, sess = hw.session, conn = ['opening', 'waiting', 'nohello', 'streaming', 'reconnected', 'connected'].includes(st);
    $('#hwconnect').textContent = conn || st === 'lost' ? 'Disconnect' : 'Connect Teensy';
    $('#hwconnect').classList.toggle('primary', !(conn || st === 'lost'));
    $('#hwshow').hidden = !(sess && !hw.follow);
    $('#hwraw').hidden = !(hw.link && hw.link.raw && hw.link.raw.length);
    const txt = {
      idle: sess ? 'Not connected. The last hardware data stays on the timeline.' : 'Not connected',
      unsupported: 'This browser cannot open USB serial ports',
      cancelled: 'No Teensy picked', opening: 'Opening the port…', connected: 'Connected. Waiting for the sketch…', reconnected: 'Reconnected. Waiting for the sketch…',
      waiting: 'Connected. Waiting for the sketch…', nohello: 'Connected. No telemetry from this sketch',
      streaming: sess ? `Streaming · sketch built ${fmtBuild(sess.hello.built)} · library ${sess.hello.lib}` : 'Streaming',
      busy: 'The port is in use', lost: 'Connection lost', protocol: 'Protocol mismatch',
    }[st] || st;
    $('#hwstatus').textContent = txt;
    const live = st === 'streaming' && !!sess, waiting = ['opening', 'connected', 'reconnected', 'waiting', 'nohello', 'lost'].includes(st);
    $('#hwchip').querySelector('.hwdot').className = 'hwdot ' + (live ? 'on' : waiting ? 'wait' : 'off');
    $('#hwchip').classList.toggle('lit', live);
    $('#hwchip').title = live ? 'Live data from the Teensy: open the timeline' : waiting ? 'Teensy connected: open Analysis, Hardware' : 'Connect a Teensy: open Analysis, Hardware';
    $('#hwdot').className = 'hwdot ' + (live ? 'on' : waiting ? 'wait' : '');
    // notices
    const notes = [];
    if (st === 'unsupported' || !TMX.supported()) notes.push(['bad', 'Connecting a Teensy needs Chrome or Edge on a Windows, Mac, Linux or ChromeOS computer. Firefox, Safari, phones and tablets cannot open USB serial ports. Saved sketches and the simulator work in any browser.']);
    if (st === 'busy') notes.push(['bad', `The Teensy port is in use${hw.detail ? ` (${esc(hw.detail)})` : ''}. Close the Arduino IDE Serial Monitor, then press Connect Teensy again.`]);
    if (st === 'nohello') notes.push(['', 'Teensy connected. Telemetry is not enabled in this sketch. Add <code>robot.telemetry(true);</code> to <code>setup()</code> (me2110 library v1.2.0). State Builder sketches include it unless <b>Telemetry</b> is unchecked in the ⚙ settings. Until then the Serial Monitor tab shows the sketch\'s Serial.print text, and sensors, outputs and states stay blank. The sandbox checks for telemetry every 10 s, so a sketch that reads commands from Serial sees a few stray characters then.']);
    if (st === 'protocol' && hw.detail) notes.push(['bad', `Library ${esc(hw.detail.lib)} speaks telemetry protocol ${hw.detail.protocol}. This Logic Sandbox reads protocol 1. Update the Logic Sandbox.`]);
    if (st === 'lost') notes.push(['', esc(hw.detail || 'Connection lost.') + ' Data recorded so far stays on the timeline.']);
    if (sess && hw.names) {
      const where = isB() ? 'the State Builder diagram' : 'the sketch on the Code page';
      if (hw.names.mismatch.length && (hw.info || isB())) notes.push(['', `The running sketch does not match ${where}: ${hw.names.mismatch.map(esc).join(', ')} ${hw.names.mismatch.length > 1 ? 'are' : 'is'} not in it. Those values show as numbers or typed names. Switch the Program toggle, or load the uploaded sketch, to name them.`]);
      const ch = Object.entries(hw.names.byName).filter(([, r]) => r.changed && r.changed.length);
      for (const [n, r] of ch) notes.push(['', `${esc(n)}: the sketch's names replace the typed ones (${r.changed.map(esc).join(', ')}).`]);
    }
    const box = $('#hwnotice'); box.hidden = !notes.length;
    box.className = 'hwnotice' + (notes.some(n => n[0] === 'bad') ? ' bad' : '');
    box.innerHTML = notes.map(n => `<p>${n[1]}</p>`).join('');
    hwHealth(); hwWatchTable();
  }
  function hwHealth() {
    const sess = hw.session, box = $('#hwhealth');
    if (!sess) { box.innerHTML = ''; return; }
    if (sess.textOnly) { const html = `<span>Serial text only</span><span>Run time <b>${(sess.now / S).toFixed(1)} s</b></span>`; if (box._h !== html) { box._h = html; box.innerHTML = html; } return; }
    const h = sess.health, quiet = (performance.now() - h.lastFrameAt) / 1000, streaming = hw.status === 'streaming';
    const blocked = streaming && quiet > 1;
    const parts = [
      `Build <b>${esc(fmtBuild(sess.hello.built))}</b>`,
      `Stream <b>${streaming ? sess.rate().toFixed(0) + ' frames/s' : 'stopped'}</b>`,
      `Dropped <b>${h.dropped}</b>`,
      blocked ? `<span class="bad">No library calls for <b>${quiet.toFixed(1)} s</b>. The sketch is blocked, for example in delay() or a while loop.</span>` : `Library calls <b>${h.gap} ms</b> apart`,
      `Run time <b>${(sess.now / S).toFixed(1)} s</b>`,
    ];
    const html = parts.map(x => `<span>${x}</span>`).join('');
    if (box._h !== html) { box._h = html; box.innerHTML = html; }
  }
  // Watched variables: live value, state machine or plain, and names for state values
  function hwWatchTable() {
    const box = $('#hwwatch'), sess = hw.session;
    if (!sess || !sess.watches.length) { box.innerHTML = sess && !sess.textOnly ? '<p class="muted">This sketch watches no variables. Add <code>robot.watch("name", variable);</code> in setup() to see states and values here.</p>' : ''; return; }
    const keep = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.k : null;
    const tagName = { E: 'enum', i: 'whole number', u: 'whole number', f: 'decimal', b: 'true/false' };
    let h = '<table><thead><tr><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Value</th><th scope="col">State machine</th><th scope="col">State names</th></tr></thead><tbody>';
    for (const w of sess.watches) {
      const r = (hw.names && hw.names.byName[w.name]) || { names: {}, from: 'none', machine: w.machine };
      const v = sess.values[w.name];
      const shown = v === undefined ? '—' : w.tag === 'b' ? (v ? 'true' : 'false') : w.machine ? stName(w.name, v) : fmtNum(v);
      h += `<tr><th scope="row">${esc(w.name)}</th><td>${tagName[w.tag] || w.tag}</td><td class="v">${esc(shown)}</td>`
        + `<td><input type="checkbox" data-k="m:${esc(w.name)}" data-w="${esc(w.name)}" class="hwm" aria-label="${esc(w.name)} is a state machine"${w.machine ? ' checked' : ''}${w.tag === 'f' ? ' disabled' : ''}></td><td>`;
      if (w.machine) {
        const seen = new Set(Object.keys(r.names).map(Number));
        for (const e of sess.tl.state[w.name] || []) seen.add(e[1]);
        if (v !== undefined) seen.add(v);
        const vals = [...seen].filter(x => Number.isFinite(x)).sort((a, b) => a - b);
        const locked = r.from === 'sketch';
        h += `<details${keep && keep.startsWith('n:' + w.name) ? ' open' : ''}><summary>${locked ? 'From the sketch' : Object.keys(r.names).length ? 'Typed names' : 'Name states'}</summary><div class="hwnames">`;
        for (const x of vals) h += `<label for="hwn-${esc(w.name)}-${x}">${x}</label><input id="hwn-${esc(w.name)}-${x}" data-k="n:${esc(w.name)}:${x}" data-w="${esc(w.name)}" data-v="${x}" class="hwn" value="${esc(r.names[x] || '')}" placeholder="name for ${x}"${locked ? ' disabled' : ''}>`;
        h += '</div>';
        if (!locked) h += `<div class="hwpaste"><textarea data-k="p:${esc(w.name)}" data-w="${esc(w.name)}" class="hwp" aria-label="Paste the enum line for ${esc(w.name)}" placeholder="Paste the enum line, for example: enum DriveState { IDLE, APPROACH, STOPPED };"></textarea><button class="btn small hwpb" data-w="${esc(w.name)}">Use names</button></div>`;
        h += '</details>';
      } else h += '<span class="muted">—</span>';
      h += '</td></tr>';
    }
    h += '</tbody></table>';
    // rebuild only when the structure or a shown value changed, and never under the student's cursor
    if (box._h === h) return;
    if (keep && box.contains(document.activeElement) && document.activeElement.matches('input.hwn, textarea')) {
      box.querySelectorAll('td.v').forEach((td, i) => { const w = sess.watches[i]; if (!w) return; const v = sess.values[w.name]; td.textContent = v === undefined ? '—' : w.tag === 'b' ? (v ? 'true' : 'false') : w.machine ? stName(w.name, v) : fmtNum(v); });
      return;
    }
    box._h = h; box.innerHTML = h;
    if (keep) { const e = box.querySelector(`[data-k="${CSS.escape(keep)}"]`); if (e) e.focus(); }
  }
  function hwSaveNames(name, patch) {
    const all = store.get('hwNames', {}); all[name] = { ...(all[name] || {}), ...patch };
    if (patch.names) all[name].names = { ...((store.get('hwNames', {})[name] || {}).names || {}), ...patch.names };
    store.set('hwNames', all); hwResolve(); hwWatchTable(); draw();
  }
  $('#hwwatch').addEventListener('change', e => {
    const t = e.target;
    if (t.matches('input.hwm')) { hwSaveNames(t.dataset.w, { machine: t.checked }); hwRender(); }
    else if (t.matches('input.hwn')) { const nm = t.value.trim(), patch = {}; patch[t.dataset.v] = nm; const all = store.get('hwNames', {}); const cur = { ...((all[t.dataset.w] || {}).names || {}) }; if (nm) cur[t.dataset.v] = nm; else delete cur[t.dataset.v]; all[t.dataset.w] = { ...(all[t.dataset.w] || {}), names: cur }; store.set('hwNames', all); hwResolve(); draw(); }
  });
  $('#hwwatch').addEventListener('click', e => {
    const b = e.target.closest('.hwpb'); if (!b) return;
    const ta = $('#hwwatch').querySelector(`textarea[data-w="${CSS.escape(b.dataset.w)}"]`);
    const names = TMX.namesFromEnum(ta ? ta.value : '', compile);
    if (!names) { setStatus('That is not an enum line. Paste a line such as: enum DriveState { IDLE, APPROACH, STOPPED };', 'warn'); return; }
    const all = store.get('hwNames', {}); all[b.dataset.w] = { ...(all[b.dataset.w] || {}), names, machine: true }; store.set('hwNames', all);
    hwResolve(); hw.session && hwWatchTable(); draw();
    setStatus(`Named ${Object.keys(names).length} states of ${b.dataset.w}.`, 'good');
  });
  hwRender();

  // ------------------------------------------------------------------ guided tour
  const TOUR = window.SandboxTour;
  TOUR.mount({
    SB, SG, store,
    setPage, setDock,
    setSource,
    state: () => ({ page: app.page, src: app.tab, sim: !!app.sim && !app.dirty, dirty: app.dirty, live: !!app.live, dock: app.dock }),
    setCode: text => { ta.value = text; ta.dispatchEvent(new Event('input')); },
    runs: () => app.runs || 0,
    run: () => { setPage(app.page === 'code' ? 'builder' : app.page); setSource('builder'); runMatch(); },
    quick: () => { runFromPage(); },
    statusText: () => (app._st || [''])[0],
    status: (m, k) => setStatus(m, k),
    board: mode => { if (mode === 'show') { BW.open = true; BW.min = false; } else if (mode === 'hide') { BW.open = false; } bwPlace(); bwSave(); },
    addScriptRow: row => { app.script.push(row); saveScript(); renderScript(); },
    tlRows: ids => tlRowsRect(ids),
    zoomTo: (a, b, c) => { if (!app.sim) return; app.view = { t0: a * S, t1: b * S }; app.cursor = c * S; draw(); },
    showCode: on => setBside(on),
    // Simulate mode for the tour's track steps: the student flips the track and watches the program follow
    live: (on, src) => { if (on) { const t = src || 'builder'; if (app.tab !== t) setSource(t); if (!app.live) startLive(); } else if (app.live) { stopLive(true); setStatus('Simulation stopped.'); } },
    liveMotor: k => { if (!app.live) return false; const sim = app.live.sim; return !!valAt(sim.tl.sig[k], sim.now); },
    liveStale: () => !!(app.live && app.live.src !== null && app.live.src !== ta.value),
    boardShown: () => BW.open && !BW.min,
    codeText: () => ta.value,
    codeLineEl: n => gutter.querySelector(`.gl[data-l="${n}"]`),
    revealLine: n => { if (!n) return; ta.scrollTop = Math.max(0, (n - 1) * LH - ta.clientHeight * 0.18); syncScroll(); },
    runCode: () => { setPage('code'); setSource('code'); runMatch(); },
    // put the diagram's sketch on the Code page without changing the page or the source
    codeFromDiagram: () => {
      const code = SB.fresh().code; if (ta.value === code) return;
      if (ta.value.trim()) { app.undo = { src: ta.value, script: JSON.parse(JSON.stringify(app.script || [])) }; $('#restore').style.display = ''; }
      const prev = app.tab; loadSketch(code, null); if (prev !== 'code') setSource(prev);
      setStatus('The tour copied the diagram\'s sketch to the Code page. Restore previous sketch, on the Code page, brings back the code that was there.', 'good');
    },
    // zoom the timeline on the first time input k turns on in the current run
    zoomEdge: (k, before, after) => {
      const sim = app.sim; if (!sim || app.dirty || app.live) return null;
      const e = (sim.tl.inp[k] || []).find(x => x[1]); if (!e) return null;
      app.view = { t0: Math.max(0, e[0] - before * S), t1: e[0] + after * S }; app.cursor = e[0]; draw(); return sim;
    },
    simRef: () => app.sim,
    liveTrack: () => (app.live ? !!app.live.sim.buttons[1] : null),
    setTrack: v => { if (app.live) app.live.sim.setTrack(!!v, 'user'); },
    liveActive: mid => {
      if (!app.live) return null;
      const meta = SB.generated().meta[mid], sim = app.live.sim; if (!meta) return null;
      const v = sim.stateNow ? sim.stateNow[meta.stateVar] : undefined;
      return v === undefined ? null : meta.states[v];
    },
    learn: id => window.SandboxLearn.open(id),
  });
  $('#tourbtn').addEventListener('click', () => { if (TOUR.active()) TOUR.close(); else TOUR.resume(); });

  // ------------------------------------------------------------------ init
  const saved = store.get('src', null);
  const first = EX[0];
  ta.value = typeof saved === 'string' && saved.length > 8 ? saved : first.src;
  checkImport();
  // The input script is shared and stored with the State Builder project. Bring an older code-only script across once.
  app.script = SB.scriptRef();
  const oldScript = store.get('script', null);
  if (!app.script.length && Array.isArray(oldScript) && oldScript.length && !store.get('scriptMerged', false)) { app.script.push(...oldScript); SB.saveScript(); }
  store.set('scriptMerged', true);
  renderCode(); renderInputs(); bwPlace(); renderScript(); renderGutter(); renderFindings(); renderStress(); draw();
  setDock(['timeline', 'findings', 'stress', 'serial', 'watch', 'script', 'hw'].includes(store.get('dock', 'timeline')) ? store.get('dock', 'timeline') : 'timeline');
  // v0.3 kept the open tab under 'tab'; v0.4 stores the page and the source separately
  const oldTab = store.get('tab', null);
  const startPage = store.get('page', null) || (oldTab === 'code' ? 'code' : 'builder');
  const startSrc = store.get('src2', null) || (startPage === 'code' ? 'code' : startPage === 'builder' ? 'builder' : (oldTab || 'builder'));
  app.tab = startSrc;
  setSource(startSrc);
  setPage(startPage);
  setTimeout(() => TOUR.boot(), 400);
  setStatus(startSrc === 'builder' ? 'Build the robot logic as a state diagram, then press Quick Match to run it on the virtual board.' : 'Paste a sketch or pick an example, then press Quick Match (Ctrl+Enter).');
})();
