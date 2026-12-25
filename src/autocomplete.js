// ME2110 Logic Sandbox: IDE-style autocomplete and parameter hints for the code editor.
'use strict';
(function () {
  // ---------------------------------------------------------------- vocabulary
  // kind: f = function, m = method, c = constant, k = keyword/type, v = variable, e = enum state
  const ME2110 = [
    ['digital', 'output, state', 'Turns MOSFET output 1 to 4 on (1) or off (0).'],
    ['moveMotor', 'motor, direction, speed', 'Runs motor 1 or 2. Direction 1 = forward, 2 = reverse. Speed 0 to 255; 0 stops.'],
    ['readButton', 'input', 'Returns 1 when switch input 1 to 9 is closed. Input 1 is the track (D37).'],
    ['trackCircuit', '', 'Returns 1 while the track activation circuit is closed.'],
    ['readPOT', '', 'Returns the potentiometer position, 0 to 1023.'],
    ['readUltrasonic', '', 'Returns the latest distance in cm, or -1 if no echo. Does not wait: a new measurement arrives about every 60 ms.'],
    ['readLIDAR', '', 'Returns the latest distance in mm, or -1 on error. Does not wait: a new measurement arrives about every 33 ms.'],
    ['ultrasonicReady', '', 'Returns true once for each new ultrasonic measurement, a missed echo included. Use it to average or count misses (library v1.3.0).'],
    ['lidarReady', '', 'Returns true once for each new LIDAR measurement, a failed one included. Use it to average or count misses (library v1.3.0).'],
    ['debounceInputs', 'milliseconds', 'Sets the debounce window for readButton(), in ms. 15 suits most switches. 0 turns it off.'],
    ['competitionMode', 'enabled', 'true: outputs run only while the track is closed (20 ms filtered).'],
    ['telemetry', 'enabled', 'true: let the Logic Sandbox Hardware view stream this robot over USB (library v1.2.0).'],
    ['watch', 'name, variable', 'Show a global number, bool or enum by name in the Hardware view. Up to 16 (library v1.2.0).'],
    ['doEncoder', '', 'Call from the encoder interrupt handler to update the count.'],
    ['encoderCount', '', 'Returns the encoder count.'],
    ['encoderDir', '', 'Returns the last encoder direction: 1 or -1.'],
  ];
  const SERIAL = [
    ['begin', 'baud', 'Starts the USB serial port. The baud rate is ignored on the Teensy.'],
    ['print', 'value', 'Prints a value without starting a new line.'],
    ['println', 'value', 'Prints a value and starts a new line.'],
    ['printf', 'format, ...', 'Prints formatted text, for example printf("x = %d\\n", x).'],
    ['available', '', 'Returns the number of bytes waiting to be read.'],
    ['read', '', 'Returns the next incoming byte, or -1.'],
    ['write', 'byte', 'Sends one byte.'],
    ['flush', '', 'Waits until outgoing data has been sent.'],
  ];
  const TIMER = [
    ['begin', 'function, microseconds', 'Runs the function every period. Returns false if all four timers are in use.'],
    ['update', 'microseconds', 'Changes the period.'],
    ['end', '', 'Stops the timer and frees it.'],
    ['priority', 'number', 'Sets the interrupt priority (0 = highest).'],
  ];
  const STRING = [
    ['length', '', 'Number of characters.'], ['toInt', '', 'Converts the text to an integer.'], ['toFloat', '', 'Converts the text to a float.'],
    ['indexOf', 'text', 'Position of the text, or -1.'], ['substring', 'from, to', 'Part of the string.'], ['equals', 'other', 'True if the strings match.'],
    ['charAt', 'index', 'One character.'], ['startsWith', 'text', 'True if the string starts with the text.'], ['endsWith', 'text', 'True if the string ends with the text.'],
  ];
  const BUILTINS = [
    ['pinMode', 'pin, mode', 'Sets a pin to INPUT, OUTPUT or INPUT_PULLUP.'],
    ['digitalWrite', 'pin, value', 'Sets a pin HIGH or LOW. Board outputs should use robot.digital().'],
    ['digitalRead', 'pin', 'Returns HIGH or LOW.'],
    ['analogRead', 'pin', 'Returns 0 to 1023.'],
    ['analogWrite', 'pin, value', 'PWM output, 0 to 255.'],
    ['millis', '', 'Milliseconds since power on.'],
    ['micros', '', 'Microseconds since power on.'],
    ['delay', 'milliseconds', 'Pauses everything, including input checks. Prefer a millis() timer.'],
    ['delayMicroseconds', 'microseconds', 'Short pause.'],
    ['attachInterrupt', 'digitalPinToInterrupt(pin), function, mode', 'Runs the function when the pin changes. Mode: CHANGE, RISING or FALLING.'],
    ['detachInterrupt', 'pin', 'Stops an interrupt.'],
    ['digitalPinToInterrupt', 'pin', 'Converts a pin number for attachInterrupt().'],
    ['noInterrupts', '', 'Pauses interrupts.'], ['interrupts', '', 'Resumes interrupts.'],
    ['min', 'a, b', 'Smaller of two values.'], ['max', 'a, b', 'Larger of two values.'], ['abs', 'x', 'Absolute value.'],
    ['constrain', 'x, low, high', 'Limits x to the range low to high.'],
    ['map', 'value, fromLow, fromHigh, toLow, toHigh', 'Re-scales a value from one range to another.'],
    ['sq', 'x', 'x squared.'], ['sqrt', 'x', 'Square root.'], ['pow', 'base, exponent', 'Power.'],
    ['sin', 'radians', 'Sine.'], ['cos', 'radians', 'Cosine.'], ['tan', 'radians', 'Tangent.'], ['atan2', 'y, x', 'Angle of a vector.'],
    ['round', 'x', 'Nearest whole number.'], ['floor', 'x', 'Round down.'], ['ceil', 'x', 'Round up.'],
    ['random', 'max', 'Random number from 0 to max - 1. Also random(min, max).'], ['randomSeed', 'seed', 'Seeds the random generator.'],
    ['pulseIn', 'pin, level, timeout', 'Measures a pulse length in microseconds.'],
  ];
  const CONSTANTS = ['HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'CHANGE', 'RISING', 'FALLING', 'LED_BUILTIN', 'true', 'false', 'A0', 'A1', 'A2', 'PI'];
  const KEYWORDS = ['void', 'int', 'long', 'unsigned', 'bool', 'float', 'double', 'char', 'byte', 'String', 'const', 'static', 'volatile', 'enum',
    'switch', 'case', 'default', 'break', 'return', 'while', 'for', 'if', 'else', 'elapsedMillis', 'elapsedMicros', 'IntervalTimer', 'me2110', 'Serial',
    'uint8_t', 'uint16_t', 'uint32_t', 'int16_t', 'int32_t', 'setup', 'loop'];
  const KEYWORD_SET = new Set(KEYWORDS.concat(['do', 'struct', 'class', 'sizeof', 'continue', 'include', 'define', 'signed', 'short', 'true', 'false']));

  const mk = (list, kind) => list.map(([name, params, doc]) => ({ name, params, doc, kind }));
  const LISTS = { me2110: mk(ME2110, 'm'), Serial: mk(SERIAL, 'm'), IntervalTimer: mk(TIMER, 'm'), String: mk(STRING, 'm') };
  const GLOBAL = [...mk(BUILTINS, 'f'), ...CONSTANTS.map(n => ({ name: n, kind: 'c' })), ...KEYWORDS.map(n => ({ name: n, kind: 'k' }))];
  const ALL_FN = new Map([...mk(BUILTINS, 'f').map(x => [x.name, x])]);

  // ---------------------------------------------------------------- sketch symbols
  function sketchSymbols(src) {
    const code = src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ').replace(/"(?:\\.|[^"\\\n])*"/g, '""');
    const objs = {};
    const typeRe = /\b(me2110|IntervalTimer|String|elapsedMillis|elapsedMicros)\s+([A-Za-z_]\w*)/g; let m;
    while ((m = typeRe.exec(code))) objs[m[2]] = m[1];
    const fns = [];
    const fnRe = /\b(?:void|int|long|bool|boolean|float|double|byte|char|unsigned\s+long|unsigned\s+int|unsigned|String|[A-Z]\w*)\s+([A-Za-z_]\w*)\s*\(([^;{)]*)\)\s*\{/g;
    while ((m = fnRe.exec(code))) if (!['if', 'while', 'for', 'switch'].includes(m[1])) fns.push({ name: m[1], params: m[2].trim() === 'void' ? '' : m[2].trim(), kind: 'f', doc: 'Function in this sketch.' });
    const enums = [];
    const enRe = /\benum\s+(?:class\s+)?\w*\s*\{([^}]*)\}/g;
    while ((m = enRe.exec(code))) for (const it of m[1].split(',')) { const n = it.split('=')[0].trim(); if (/^[A-Za-z_]\w*$/.test(n)) enums.push({ name: n, kind: 'e', doc: 'Enum state.' }); }
    // #define names
    const defs = [];
    const dRe = /^[ \t]*#[ \t]*define[ \t]+([A-Za-z_]\w*)/gm;
    while ((m = dRe.exec(code))) defs.push({ name: m[1], kind: 'c', doc: '#define in this sketch.' });
    return { objs, fns, enums, defs, code };
  }
  // Variables declared before `upto`: type words (including the sketch's enum names) followed by one or more declarators.
  const TYPE_WORDS = 'int|long|short|char|byte|bool|boolean|float|double|String|word|size_t|u?int(?:8|16|32|64)_t|elapsedMillis|elapsedMicros|IntervalTimer|me2110';
  function declaredVars(code, upto, enumTypes) {
    const head = code.slice(0, upto);
    const types = enumTypes.length ? `${TYPE_WORDS}|${enumTypes.join('|')}` : TYPE_WORDS;
    const re = new RegExp(`(?:^|[;{}(,\\n]|\\b(?:const|static|volatile|unsigned|signed|long|short)\\b)\\s*(?:(?:const|static|volatile|unsigned|signed|long|short)\\s+)*(?:${types})\\b\\s*\\*?\\s*([^;(){}]*)`, 'g');
    const out = new Map(); let m;
    while ((m = re.exec(head))) {
      // split "a = 1, b[3], c" at top-level commas and take each leading name
      let depth = 0, part = '', parts = [];
      for (const c of m[1]) { if (c === '(' || c === '[' || c === '{') depth++; else if (c === ')' || c === ']' || c === '}') depth--; if (c === ',' && depth === 0) { parts.push(part); part = ''; } else part += c; }
      parts.push(part);
      for (const p of parts) {
        // a real declarator is a name followed by nothing, =, [ or ( ; anything else (like name.member) is not a declaration
        const nm = /^\s*\*?\s*([A-Za-z_]\w*)\s*(?=$|=|\[|\()/.exec(p);
        if (nm && !/^(const|static|volatile|unsigned|signed|long|short|int)$/.test(nm[1])) out.set(nm[1], true);
      }
    }
    return [...out.keys()];
  }
  function enumTypeNames(code) { const out = []; const re = /\benum\s+(?:class\s+)?([A-Za-z_]\w*)\s*\{/g; let m; while ((m = re.exec(code))) out.push(m[1]); const td = /typedef\s+enum\s*\{[^}]*\}\s*([A-Za-z_]\w*)/g; while ((m = td.exec(code))) out.push(m[1]); return out; }

  // ---------------------------------------------------------------- popup UI
  function install(ta, opts) {
    const wrap = ta.parentElement;
    const pop = document.createElement('div'); pop.className = 'ac-pop'; pop.setAttribute('role', 'listbox'); pop.hidden = true;
    const hint = document.createElement('div'); hint.className = 'ac-hint'; hint.hidden = true;
    wrap.appendChild(pop); wrap.appendChild(hint);
    const LH = opts.lineHeight, PADX = 10, PADY = 8;
    let charW = 7.8;
    const measure = () => { const s = document.createElement('span'); s.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:inherit;letter-spacing:0'; s.textContent = 'x'.repeat(100); wrap.appendChild(s); charW = s.getBoundingClientRect().width / 100 || charW; s.remove(); };
    measure(); window.addEventListener('resize', measure);
    let items = [], sel = 0, start = 0, suppress = false, hintFor = null;

    const caretXY = pos => {
      const before = ta.value.slice(0, pos), line = before.split('\n').length - 1;
      const lineText = before.slice(before.lastIndexOf('\n') + 1);
      let col = 0; for (const ch of lineText) col += ch === '\t' ? 2 - (col % 2) : 1;
      return { x: PADX + col * charW - ta.scrollLeft, y: PADY + line * LH - ta.scrollTop, line };
    };
    const inCommentOrString = pos => {
      const before = ta.value.slice(0, pos), lineText = before.slice(before.lastIndexOf('\n') + 1);
      if (/^\s*#/.test(lineText)) return true;
      let inStr = false;
      for (let i = 0; i < lineText.length; i++) { const c = lineText[i]; if (c === '\\') { i++; continue; } if (c === '"') inStr = !inStr; if (!inStr && c === '/' && lineText[i + 1] === '/') return true; }
      if (inStr) return true;
      const lastOpen = before.lastIndexOf('/*'), lastClose = before.lastIndexOf('*/');
      return lastOpen > lastClose;
    };
    function context() {
      const pos = ta.selectionStart;
      if (pos !== ta.selectionEnd || inCommentOrString(pos)) return null;
      const before = ta.value.slice(0, pos);
      const mm = /([A-Za-z_]\w*)\s*\.\s*([A-Za-z_]\w*)?$/.exec(before);
      if (mm) {
        const sym = sketchSymbols(ta.value);
        const cls = mm[1] === 'Serial' ? 'Serial' : sym.objs[mm[1]];
        const list = cls && LISTS[cls];
        if (!list) return null;
        const prefix = mm[2] || '';
        return { prefix, start: pos - prefix.length, list, member: true };
      }
      const wm = /[A-Za-z_]\w*$/.exec(before);
      if (!wm) return null;
      const prefix = wm[0];
      const sym = sketchSymbols(ta.value);
      const own = new Map();
      for (const f of sym.fns) own.set(f.name, f);
      for (const e of sym.enums) if (!own.has(e.name)) own.set(e.name, e);
      for (const d of sym.defs) if (!own.has(d.name)) own.set(d.name, d);
      for (const t of enumTypeNames(sym.code)) if (!own.has(t)) own.set(t, { name: t, kind: 'k', doc: 'Enum type in this sketch.' });
      // only variables declared before the cursor (comments and strings already removed from sym.code)
      const cleanBefore = sym.code.slice(0, Math.min(sym.code.length, pos - prefix.length));
      for (const v of declaredVars(cleanBefore, cleanBefore.length, enumTypeNames(sym.code))) {
        if (own.has(v) || KEYWORD_SET.has(v) || ALL_FN.has(v) || CONSTANTS.includes(v)) continue;
        own.set(v, { name: v, kind: 'v', doc: sym.objs[v] ? `${sym.objs[v]} object.` : 'Variable in this sketch.' });
      }
      // parameters of the function the cursor is in
      const fnHead = /\b[A-Za-z_]\w*\s+[A-Za-z_]\w*\s*\(([^;{)]*)\)\s*\{[^]*$/.exec(cleanBefore);
      if (fnHead) for (const p of fnHead[1].split(',')) { const nm = /([A-Za-z_]\w*)\s*(?:\[\s*\])?\s*$/.exec(p.trim()); if (nm && !own.has(nm[1]) && !KEYWORD_SET.has(nm[1])) own.set(nm[1], { name: nm[1], kind: 'v', doc: 'Parameter.' }); }
      return { prefix, start: pos - prefix.length, list: [...own.values(), ...GLOBAL], member: false };
    }
    function rank(list, prefix) {
      const p = prefix.toLowerCase();
      const out = [];
      for (const it of list) {
        const n = it.name.toLowerCase();
        if (it.name === prefix) continue;
        let score;
        if (n.startsWith(p)) score = it.name.startsWith(prefix) ? 0 : 1;
        else if (p.length >= 2 && n.includes(p)) score = 2;
        else continue;
        out.push({ it, score });
      }
      const kindOrder = { m: 0, v: 1, e: 1, f: 2, c: 3, k: 4 };
      out.sort((a, b) => a.score - b.score || kindOrder[a.it.kind] - kindOrder[b.it.kind] || a.it.name.length - b.it.name.length || a.it.name.localeCompare(b.it.name));
      return out.slice(0, 12).map(o => o.it);
    }
    const esc = t => String(t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    const KIND_LABEL = { f: 'f', m: 'f', c: 'c', k: 'k', v: 'v', e: 'e' };
    function render() {
      pop.innerHTML = items.map((it, i) => {
        const sig = it.kind === 'f' || it.kind === 'm' ? `(${esc(it.params || '')})` : '';
        return `<div class="ac-item${i === sel ? ' sel' : ''}" data-i="${i}" role="option"><span class="ac-k k-${it.kind}">${KIND_LABEL[it.kind]}</span><span class="ac-n">${esc(it.name)}</span><span class="ac-s">${sig}</span></div>`;
      }).join('') + (items[sel] && items[sel].doc ? `<div class="ac-doc">${esc(items[sel].doc)}</div>` : '');
      const it = pop.querySelector('.ac-item.sel'); if (it) it.scrollIntoView({ block: 'nearest' });
    }
    function place(el, pos, above) {
      const { x, y } = caretXY(pos);
      const wr = wrap.getBoundingClientRect();
      el.style.left = Math.max(4, Math.min(x, wr.width - el.offsetWidth - 8)) + 'px';
      const below = y + LH + 2;
      el.style.top = (above || below + el.offsetHeight > wrap.clientHeight - 4 ? Math.max(2, y - el.offsetHeight - 2) : below) + 'px';
    }
    function open(force) {
      const ctx = context();
      if (!ctx || (!force && !ctx.member && ctx.prefix.length < 2)) return close();
      items = rank(ctx.list, ctx.prefix);
      if (!items.length) return close();
      start = ctx.start; sel = 0;
      pop.hidden = false; render(); place(pop, start);
    }
    function close() { pop.hidden = true; items = []; }
    // A call ends a statement when nothing follows it on the line and it is not inside ( ) such as an if condition or arguments.
    function endsStatement(wordStart, pos) {
      const v = ta.value;
      const lineStart = v.lastIndexOf('\n', wordStart - 1) + 1;
      let lineEnd = v.indexOf('\n', pos); if (lineEnd < 0) lineEnd = v.length;
      const after = v.slice(pos, lineEnd).replace(/\/\/.*$/, '');
      if (after.trim() !== '') return false;
      let depth = 0;
      for (const c of v.slice(lineStart, wordStart)) { if (c === '(') depth++; else if (c === ')') depth--; }
      if (depth > 0) return false;
      const lead = v.slice(lineStart, wordStart).trim();
      return !/^(if|while|for|switch|return\s*$|case|else\s+if)\b/.test(lead) || /^return\b/.test(lead);
    }
    function accept() {
      const it = items[sel]; if (!it) return;
      const pos = ta.selectionStart;
      const isFn = it.kind === 'f' || it.kind === 'm';
      const nextCh = ta.value[pos];
      const addParens = isFn && nextCh !== '(';
      const addSemi = addParens && endsStatement(start, pos);
      const text = it.name + (addParens ? '()' : '') + (addSemi ? ';' : '');
      suppress = true;
      ta.focus(); ta.setSelectionRange(start, pos);
      let ok = false; try { ok = document.execCommand('insertText', false, text); } catch (_) { }
      if (!ok) { ta.setRangeText(text, start, pos, 'end'); ta.dispatchEvent(new Event('input')); }
      // cursor inside the parentheses when the function takes arguments, otherwise after the inserted text
      const caret = addParens && it.params ? start + it.name.length + 1 : start + text.length;
      ta.setSelectionRange(caret, caret);
      close();
      if (isFn && it.params) showHint(it, caret);
      suppress = false;
    }
    // ---------------------------------------------------------------- parameter hint
    function showHint(it, pos) {
      hintFor = { it, line: caretXY(pos).line };
      hint.innerHTML = `<b>${esc(it.name)}</b>(${esc(it.params)})${it.doc ? `<div>${esc(it.doc)}</div>` : ''}`;
      hint.hidden = false; place(hint, pos, true);
    }
    function updateHint() {
      const pos = ta.selectionStart;
      const before = ta.value.slice(0, pos);
      // find the function whose ( is still open before the caret, on this line
      const lineText = before.slice(before.lastIndexOf('\n') + 1);
      let depth = 0, i = lineText.length - 1;
      for (; i >= 0; i--) { const c = lineText[i]; if (c === ')') depth++; else if (c === '(') { if (depth === 0) break; depth--; } }
      if (i < 0) { hint.hidden = true; hintFor = null; return; }
      const nm = /([A-Za-z_]\w*)\s*\.\s*([A-Za-z_]\w*)\s*$|([A-Za-z_]\w*)\s*$/.exec(lineText.slice(0, i));
      if (!nm) { hint.hidden = true; return; }
      let it = null;
      if (nm[2]) { const sym = sketchSymbols(ta.value); const cls = nm[1] === 'Serial' ? 'Serial' : sym.objs[nm[1]]; it = cls && LISTS[cls].find(x => x.name === nm[2]); }
      else { it = ALL_FN.get(nm[3]) || sketchSymbols(ta.value).fns.find(f => f.name === nm[3]); }
      if (!it || !it.params) { hint.hidden = true; return; }
      // highlight the current argument
      const args = lineText.slice(i + 1); let d = 0, argIx = 0;
      for (const c of args) { if (c === '(') d++; else if (c === ')') d--; else if (c === ',' && d === 0) argIx++; }
      const ps = it.params.split(',').map(s => s.trim());
      hint.innerHTML = `<b>${esc(it.name)}</b>(${ps.map((p, k) => (k === argIx ? `<span class="cur">${esc(p)}</span>` : esc(p))).join(', ')})${it.doc ? `<div>${esc(it.doc)}</div>` : ''}`;
      hint.hidden = false; place(hint, before.length - lineText.length + i, true);
    }

    // ---------------------------------------------------------------- events
    ta.addEventListener('input', e => {
      if (suppress) return;
      const ch = e.data;
      if (ch && /[A-Za-z_0-9.]/.test(ch)) open(false); else close();
      updateHint();
    });
    const insert = text => { let ok = false; try { ok = document.execCommand('insertText', false, text); } catch (_) { } if (!ok) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); } };
    const INDENT = '  ';
    ta.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key === ' ') { e.preventDefault(); open(true); return; }
      if (pop.hidden) {
        if (e.key === 'Escape') { hint.hidden = true; return; }
        if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
          // keep the current indentation; one level deeper after {; a } right after the caret moves to its own line
          e.preventDefault();
          const v = ta.value, pos = ta.selectionStart;
          const lineStart = v.lastIndexOf('\n', pos - 1) + 1;
          const base = /^[ \t]*/.exec(v.slice(lineStart, pos))[0];
          const beforeTrim = v.slice(lineStart, pos).replace(/\/\/.*$/, '').trimEnd();
          const opens = beforeTrim.endsWith('{');
          const closesNext = /^[ \t]*\}/.test(v.slice(pos, v.indexOf('\n', pos) < 0 ? v.length : v.indexOf('\n', pos)));
          suppress = true;
          if (opens && closesNext) {
            // strip spaces between caret and }, then open a blank indented line
            const m = /^[ \t]*/.exec(v.slice(pos))[0];
            if (m) ta.setSelectionRange(pos, pos + m.length);
            insert('\n' + base + INDENT + '\n' + base);
            const c = pos + 1 + base.length + INDENT.length; ta.setSelectionRange(c, c);
          } else insert('\n' + base + (opens ? INDENT : ''));
          suppress = false; close(); hint.hidden = true;
          return;
        }
        if (e.key === '}' && !e.ctrlKey && !e.metaKey) {
          const v = ta.value, pos = ta.selectionStart, lineStart = v.lastIndexOf('\n', pos - 1) + 1;
          const lead = v.slice(lineStart, pos);
          if (/^[ \t]+$/.test(lead) && ta.selectionStart === ta.selectionEnd) {
            e.preventDefault();
            const cut = lead.endsWith(INDENT) ? INDENT.length : 1;
            suppress = true; ta.setSelectionRange(pos - cut, pos); insert('}'); suppress = false;
          }
        }
        return;
      }
      if (e.key === 'ArrowDown') { e.preventDefault(); e.stopImmediatePropagation(); sel = (sel + 1) % items.length; render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopImmediatePropagation(); sel = (sel - 1 + items.length) % items.length; render(); }
      else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); accept(); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    }, true);
    ta.addEventListener('keyup', e => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) { close(); updateHint(); } });
    ta.addEventListener('click', () => { close(); updateHint(); });
    ta.addEventListener('blur', () => setTimeout(() => { close(); hint.hidden = true; }, 150));
    ta.addEventListener('scroll', () => { close(); hint.hidden = true; });
    pop.addEventListener('mousedown', e => { const d = e.target.closest('.ac-item'); if (d) { e.preventDefault(); sel = +d.dataset.i; accept(); } });
  }
  window.SandboxAutocomplete = { install };
})();
