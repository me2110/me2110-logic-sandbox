// ME2110 Logic Sandbox: guided first-run tour.
// A floating card walks through inputs and outputs, builds a small state machine with the student,
// makes a deliberate mistake the State Builder flags, fixes it, then reads the results.
// Each step can point at a part of the screen (a ring around it), give one task that is checked
// automatically, offer "Do it for me", and link to the matching Learn page.
'use strict';
(function () {
  const T = window.SandboxTour = {};
  let H = null;                 // hooks from app.js
  let card, ring, live;         // DOM
  let idx = -1, timer = 0, ctx = {}, doneShown = false, taskShown = '', manual = null, autoT = 0, pin = null, pinMode = null;
  const AUTO_MS = 1400;   // a finished task shows Done this long, then the tour moves on by itself
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // ---------------------------------------------------------------- the tour diagram
  const P = () => H.SB.project();
  const mach = () => P().machines.find(m => m.id === ctx.m) || P().machines[0];
  const stateNamed = n => { const m = mach(); return m && m.states.find(s => s.name.toUpperCase() === n); };
  const notWait = () => { const m = mach(); return m ? m.states.filter(s => s.id !== m.init) : []; };
  const fwdState = () => { const m = mach(); if (!m) return null; return stateNamed('FORWARD') || m.states.find(s => s.id !== m.init && s.actions.some(a => a.k === 'motor' && a.o === 'M1' && a.dir === 'fwd')) || notWait()[0]; };
  const stopState = () => { const m = mach(), f = fwdState(); if (!m) return null; return stateNamed('STOP') || m.states.find(s => s.id !== m.init && (!f || s.id !== f.id)); };
  const arrow = (a, b) => { const m = mach(); return m && a && b && m.trans.find(t => t.from === a.id && t.to === b.id); };
  const motorFwd = s => !!s && s.actions.some(a => a.k === 'motor' && a.o === 'M1' && a.dir === 'fwd' && +a.spd > 0);
  const stateEl = s => s && document.querySelector(`#bsvg g.st[data-s="${s.id}"]:not([data-any])`);
  // the machine's states and arrow labels: the part of the lane that holds the drawing
  const laneEl = () => {
    const m = mach(); if (!m) return $('#bcanvas');
    const ids = new Set(m.states.map(s => s.id));
    const els = [...document.querySelectorAll('#bsvg g.st[data-s]:not([data-any])')].filter(e => ids.has(e.dataset.s));
    els.push(...document.querySelectorAll('#bsvg g.trl'));
    return els.length ? els : $('#bcanvas');
  };
  const bumpRow = () => (H.SB.scriptRef() || []).find(r => r.input === 'B4' && r.ref === 'match' && Math.abs(+r.t - 5) < 0.001 && r.action === 'pulse');
  const m1Line = () => { const i = H.codeText().split('\n').findIndex(l => /moveMotor\(\s*1\s*,\s*1\s*,\s*[1-9]/.test(l)); return i < 0 ? 0 : i + 1; };
  const hasM2 = () => /moveMotor\(\s*2\s*,\s*1\s*,\s*[1-9]/.test(H.codeText());
  function fixGuide() {
    const f = fwdState(), s = stopState(), a = arrow(f, s), b = arrow(s, f);
    if (!a || !b) return null;
    const popSel = q => document.querySelector('#bpop.show ' + q);
    if (!a.conds.some(c => c.k === 'button' && +c.n === 4)) {
      if (!editing('t:' + a.id)) return { el: trlEl(a), text: 'Click the label of the <b>FORWARD → STOP</b> arrow to open its editor.' };
      if (!a.conds.some(c => c.k === 'button')) return { el: chip('+ Switch'), text: 'Press <b>+ Switch</b>.' };
      return { el: popSel('select[aria-label="Switch"]'), text: 'Choose <b>switch 4</b> in the switch list.' };
    }
    if (!b.conds.some(c => c.k === 'time' && Math.abs(+c.sec - 2) < 0.01)) {
      if (!editing('t:' + b.id)) return { el: trlEl(b), text: 'Switch 4 is set. Now click the label of the <b>STOP → FORWARD</b> arrow.' };
      if (!b.conds.some(c => c.k === 'time')) return { el: chip('+ Time'), text: 'Press <b>+ Time</b>.' };
      return { el: popSel('input[aria-label="Seconds"]'), text: 'Type <b>2</b> in the seconds box.' };
    }
    return null;
  }
  const errors = () => { H.SB.fresh(); return H.SB.problems().filter(p => p.sev === 'error'); };
  // pieces of the page the gold pointers aim at
  const popOpen = () => !!document.querySelector('#bpop.show');
  const editing = key => popOpen() && H.SB.selected && H.SB.selected() === key;
  const chip = text => [...document.querySelectorAll('#bpop button')].find(b => b.textContent.trim() === text);
  const arrowTo = () => [...document.querySelectorAll('#bpop select')].find(x => x.options[0] && /Arrow to/.test(x.options[0].textContent));
  const trlEl = t => t && document.querySelector(`#bsvg g.trl[data-t="${t.id}"]`);
  const handleEl = st => st && document.querySelector(`#bsvg g.handle[data-s="${st.id}"]`);
  // draw an arrow from a to b: blink a's + handle, an arrow showing the drag, an X on the destination.
  // With a's editor open, the "+ Arrow to" list does the same job.
  const dragHint = (a, b) => {
    if (!a || !b) return [];
    if (editing('s:' + a.id) && arrowTo()) return [{ el: arrowTo(), dir: 'right' }, { el: stateEl(b), kind: 'x' }];
    return [{ el: handleEl(a), kind: 'plus' }, { el: handleEl(a), dir: 'right', after: true }, { el: stateEl(b), kind: 'x' }];
  };
  // a state that needs a name: its box until the editor is open, then the name field
  const nameHint = (st, name) => (st && st.name.trim().toUpperCase() !== name ? (editing('s:' + st.id) ? [{ el: $('#bpop .stin'), dir: 'right' }] : [{ el: stateEl(st), dir: 'down' }]) : null);
  function buildTour() {
    if (!ctx.built) { H.SB.open(starter(), 'Opened a fresh diagram for the tour. The diagram that was open before is saved: ⋯ menu, Restore previous diagram.'); ctx.built = true; }
    ctx.m = P().machines[0] && P().machines[0].id;
  }
  function starter() {
    const p = H.SG.newProject('Tour: drive and stop');
    p.desc = 'Built in the guided tour';
    p.machines[0].name = 'DRIVE';
    p.script = [];
    return p;
  }

  // ---------------------------------------------------------------- steps
  // page: page to show on entry; target(): element to ring; task: text; done(): check; doIt(): fallback
  const STEPS = [
    {
      title: 'Welcome to the Logic Sandbox',
      anim: 'loop',
      body: `<p>This tour takes about 10 minutes. It builds a tiny robot program from scratch, runs it in a simulated match, breaks it on purpose, and fixes it.</p>
        <p>Every robot program does the same three things, over and over:</p>
        <ol class="tsteps"><li><b>Read the inputs</b>: switches and sensors.</li><li><b>Decide</b> what to do next.</li><li><b>Set the outputs</b>: motors and other powered devices.</li></ol>
        <p>The sandbox runs that loop on a virtual ME2110 driver board, so the logic can be tested before anything is wired.</p>`,
      enter() { H.setPage('builder'); },
    },
    {
      title: 'Inputs and outputs',
      dock: 'auto',
      body: `<p>This is the virtual <b>driver board</b>. It matches the real one.</p>
        <ul><li><b>Inputs</b> tell the program what is happening: switches 2 to 9 (limit switches, bumpers, buttons), the ultrasonic and LIDAR distance sensors, the potentiometer and the encoder.</li>
        <li><b>Outputs</b> do the work: Motor 1 and Motor 2, and four MOSFET outputs for solenoids, pumps or lights.</li></ul>
        <p>The checkboxes and sliders beside each connector set what the inputs read before a run starts.</p>`,
      learn: [['robot', 'The me2110 robot object']],
      enter() { H.board('show'); },
      target: () => $('#boardwin #board') || $('#boardwin'),
    },
    {
      title: 'The track circuit',
      dock: 'auto',
      anim: 'tracklive',
      body: `<p>On the competition track, two contacts under the robot close a circuit when the match starts and open it when the match ends. The program reads this as the <b>track circuit</b> input.</p>
        <p>With <b>competition mode</b> on, the library blocks every output while the track is open. A robot can be powered on the track during setup without moving until the match begins.</p>
        <p>The board is in <b>Live mode</b> for this step, so the track switch works the way the real track does. The trace shows what the program reads.</p>`,
      task: 'Click the <b>Track</b> switch on the board to close the track, then click it again to open it.',
      learn: [['competitionMode', 'competitionMode()'], ['trackCircuit', 'trackCircuit()']],
      enter() { buildTour(); H.setPage('builder'); H.board('show'); H.live(true); ctx.tClosed = false; ctx.tOpened = false; },
      leave() { H.live(false); },
      watch() { const t = H.liveTrack(); if (t === null) H.live(true); else if (t) ctx.tClosed = true; else if (ctx.tClosed) ctx.tOpened = true; },
      done: () => !!ctx.tOpened,
      doIt() { H.setTrack(true); ctx.tClosed = true; ctx.tOpened = true; setTimeout(() => H.setTrack(false), 1200); },
      target: () => $('#trackchip'),
      point: () => [{ el: $('#trackchip'), dir: 'down' }],
    },
    {
      title: 'States: one thing at a time',
      anim: 'states',
      body: `<p>The <b>State Builder</b> page describes the robot's logic as a <b>state machine</b>. A <b>state</b> is what the robot is doing right now, such as waiting or driving. Each state lists the outputs that are on while the machine is in it.</p>
        <p>A fresh diagram is open for the tour: one machine named <b>DRIVE</b> with one state, <b>WAIT</b>. The black dot marks the state the machine starts in. Any diagram that was open before is saved, and <b>Restore previous diagram</b> in the ⋯ menu brings it back.</p>`,
      learn: [['statemachine', 'State machines']],
      enter() {
        H.board('hide'); H.setPage('builder');
        buildTour();
      },
      target: () => document.querySelector('#bpop.show') || laneEl(),
    },
    {
      title: 'Add a state',
      body: '<p>The robot needs a second state for driving.</p>',
      task: 'Click <b>+ State</b> in the toolbar.',
      auto: true,
      done: () => notWait().length >= 1,
      point: () => [{ el: $('#badds'), dir: 'up' }],
      doIt() { H.SB.mutate(p => { const m = p.machines.find(x => x.id === ctx.m) || p.machines[0]; if (m.states.length < 2) m.states.push(H.SG.newState('FORWARD', 300, 40)); }); },
      target: () => $('#badds'),
    },
    {
      title: 'Make it drive',
      body: `<p>Clicking a state opens its editor. In the editor:</p>
        <ol class="tsteps"><li>Name the state <b>FORWARD</b>.</li><li>Under <b>In this state</b>, click <b>+ Motor</b>. It starts as Motor 1, forward, speed 200.</li></ol>
        <p>Speed runs from 0 (stopped) to 255 (full power). Clicking the state on the diagram reopens its editor.</p>
        <p>The yellow <b>Check</b> line above the diagram says no arrow leads to FORWARD yet. The next step fixes that.</p>`,
      task: 'Name the new state <b>FORWARD</b> and give it Motor 1 forward.',
      learn: [['moveMotor', 'moveMotor()']],
      auto: true,
      done: () => { const f = fwdState(); return motorFwd(f) && f.name.trim().toUpperCase() === 'FORWARD'; },
      point() {
        const f = fwdState(); if (!f) return [];
        if (!editing('s:' + f.id)) return [{ el: stateEl(f), dir: 'down' }];
        if (f.name.trim().toUpperCase() !== 'FORWARD') return [{ el: $('#bpop .stin'), dir: 'right' }];
        return motorFwd(f) ? [] : [{ el: chip('+ Motor'), dir: 'right' }];
      },
      doIt() { const f = fwdState(); if (!f) return; H.SB.mutate(() => { f.name = 'FORWARD'; f.actions = f.actions.filter(a => !(a.k === 'motor' && a.o === 'M1')); f.actions.push({ k: 'motor', o: 'M1', dir: 'fwd', spd: 200 }); }); H.SB.select('s:' + f.id); },
      enter() { const f = fwdState(); if (f && !document.querySelector('#bpop.show')) H.SB.select('s:' + f.id); },
      target: () => (document.querySelector('#bpop.show') || stateEl(fwdState())),
    },
    {
      title: 'Arrows decide when to move on',
      anim: 'passes',
      body: `<p>An <b>arrow</b> moves the machine to another state when its condition is true. The program checks every arrow out of the current state on every pass through <code>loop()</code>, about a thousand times a second.</p>
        <p>Draw an arrow from <b>WAIT</b> to <b>FORWARD</b>: drag from the <b>+</b> on the right edge of WAIT onto FORWARD. (Or click WAIT and pick FORWARD under <b>+ Arrow to…</b>.) In the arrow editor, click <b>+ Track</b>: it starts as <b>track closed</b>. The robot then waits until the match starts.</p>`,
      task: 'Arrow from WAIT to FORWARD when the track is closed.',
      learn: [['loop', 'How loop() runs']],
      done: () => { const m = mach(), w = m && m.states.find(s => s.id === m.init), t = arrow(w, fwdState()); return !!t && t.conds.some(c => c.k === 'track' && c.is === 'closed'); },
      doIt() { const m = mach(), w = m.states.find(s => s.id === m.init), f = fwdState(); H.SB.mutate(() => { m.trans = m.trans.filter(t => !(t.from === w.id && t.to === f.id)); m.trans.push(H.SG.newTrans(w.id, f.id, [{ k: 'track', is: 'closed', ms: 100 }])); }); H.SB.select('p'); },
      enter() { H.SB.select('p'); },
      target: () => { const m = mach(); return document.querySelector('#bpop.show') || stateEl(m && m.states.find(s => s.id === m.init)); },
      point() {
        const m = mach(), w = m && m.states.find(s => s.id === m.init), f = fwdState(), t = arrow(w, f);
        if (!t) return dragHint(w, f);
        if (t.conds.some(c => c.k === 'track')) return [];
        return editing('t:' + t.id) ? [{ el: chip('+ Track'), dir: 'down' }] : [{ el: trlEl(t), dir: 'down' }];
      },
    },
    {
      title: 'Close the track',
      anim: 'statelive',
      body: `<p>Time to see the program work. The board is in <b>Live mode</b> again: the program runs nonstop, as on a real Teensy, and the diagram marks the state the machine is in right now.</p>
        <p>Close the track with the button below. The arrow's condition turns true, the machine moves to <b>FORWARD</b>, and Motor 1 turns on.</p>
        <p>Then open the track. Motor 1 stops, because competition mode blocks outputs, but the machine stays in FORWARD: no arrow leads back.</p>`,
      task: () => (popOpen() ? 'Close the editor with its <b>×</b> to see the whole diagram.' : 'Press <b>Close track circuit</b> and watch the diagram.'),
      trackBtn: true,
      learn: [['loop', 'How loop() runs']],
      enter() { H.setPage('builder'); H.board('hide'); H.live(true); ctx.reachedF = false; },
      leave() { H.live(false); },
      watch() { if (H.liveTrack() === null) H.live(true); const f = fwdState(), m = mach(); if (!popOpen() && f && m && H.liveActive(m.id) === f.id) ctx.reachedF = true; },
      done: () => !!ctx.reachedF,
      doIt() { H.SB.select('p'); H.setTrack(true); },
      target: () => document.querySelector('#bpop.show') || laneEl(),
      point: () => (popOpen() ? [{ el: $('#bpopclose'), dir: 'left' }] : []),
    },
    {
      title: 'Now break it on purpose',
      body: `<p>A robot that never stops is not much use. Back on the State Builder page:</p>
        <ol class="tsteps"><li>Add a third state named <b>STOP</b>. Leave it with no actions, so Motor 1 is stopped.</li><li>Draw an arrow from <b>FORWARD</b> to <b>STOP</b>.</li><li>Draw an arrow from <b>STOP</b> back to <b>FORWARD</b>.</li></ol>
        <p>Leave both new arrows with <b>no conditions</b>. This is the mistake.</p>`,
      task: 'STOP state with arrows both ways and no conditions.',
      done: () => { const f = fwdState(), s = stopState(), a = arrow(f, s), b = arrow(s, f); return !!a && !!b && !a.conds.length && !b.conds.length; },
      doIt() {
        const m = mach(), f = fwdState();
        H.SB.mutate(() => {
          let s = stopState(); if (!s) { s = H.SG.newState('STOP', 540, 40); m.states.push(s); }
          s.name = 'STOP';
          m.trans = m.trans.filter(t => !((t.from === f.id && t.to === s.id) || (t.from === s.id && t.to === f.id)));
          m.trans.push(H.SG.newTrans(f.id, s.id, []), H.SG.newTrans(s.id, f.id, []));
        });
        H.SB.select('p');
      },
      enter() { H.setPage('builder'); },
      target: () => document.querySelector('#bpop.show') || laneEl(),
      point() {
        const f = fwdState(), s = stopState();
        if (!s) return [{ el: $('#badds'), dir: 'up' }];
        const n = nameHint(s, 'STOP'); if (n) return n;
        if (!arrow(f, s)) return dragHint(f, s);
        if (!arrow(s, f)) return dragHint(s, f);
        return [];
      },
    },
    {
      title: 'The State Builder flags it',
      anim: 'flip',
      body: `<p>The red <b>Fix</b> lines above the diagram are <b>problems</b>. The State Builder checks the diagram while it is being drawn, and a diagram with a problem does not run until it is fixed.</p>
        <p>Why? An arrow with no condition is always true. The program checks arrows about a thousand times a second, so the machine would jump FORWARD, STOP, FORWARD, STOP on every single pass. The motor would never really run or really stop.</p>
        <p>The same mistake in hand-written code compiles without complaint and only shows up as a twitching robot.</p>`,
      enter() { H.setPage('builder'); H.SB.select('p'); },
      target: () => $('#bprobs:not(:empty)') || laneEl(),
    },
    {
      title: 'Fix it with real conditions',
      body: `<p>Give each arrow a reason to fire:</p>
        <ol class="tsteps"><li><b>FORWARD to STOP</b>: <b>switch 4 closed</b>. Picture a bumper switch on the front of the robot that closes when it touches a wall.</li><li><b>STOP to FORWARD</b>: <b>after 2 s</b>, so the robot pauses, then tries again.</li></ol>
        <p>Click an arrow's label to open its editor. <b>+ Switch</b> adds a switch condition (change the number to 4). <b>+ Time</b> adds a wait (change it to 2 s).</p>`,
      task() {
        const g = fixGuide();
        return g ? g.text : 'Switch 4 on the first arrow, 2 s on the second.';
      },
      learn: [['readButton', 'readButton()'], ['timing', 'Doing several things at once']],
      done: () => { const f = fwdState(), s = stopState(), a = arrow(f, s), b = arrow(s, f); return !!a && !!b && a.conds.some(c => c.k === 'button' && +c.n === 4) && b.conds.some(c => c.k === 'time' && Math.abs(+c.sec - 2) < 0.01) && !errors().length; },
      doIt() {
        const f = fwdState(), s = stopState();
        H.SB.mutate(() => { const a = arrow(f, s), b = arrow(s, f); if (a) a.conds = [{ k: 'button', n: 4, is: 'closed' }]; if (b) b.conds = [{ k: 'time', sec: 2 }]; });
        H.SB.select('p');
      },
      target: () => document.querySelector('#bpop.show') || laneEl(),
      point() { const g = fixGuide(); return g && g.el ? [{ el: g.el, dir: 'down' }] : []; },
    },
    {
      title: 'Run a whole match',
      body: `<p>The diagram is fixed. Time to run a whole match.</p>
        <p>Live mode runs at the speed of a real clock. <b>Quick Match</b> runs a complete match in under a second instead: power on, 2 s of setup, the track closed for 40 s, then open again. Same program, same board, much faster.</p>
        <p>When it finishes, the <b>Analysis</b> page opens: the timeline of the whole match, and under it the <b>Findings</b>, anything to fix or check. No errors and nothing to check means the checks found nothing wrong.</p>`,
      pointDone: true,
      task: 'Press <b>Quick Match</b>, then read the Findings under the timeline.',
      done: () => H.runs() > ctx.runs0 && H.state().src === 'builder' && H.state().sim && H.state().page === 'sim',
      doIt() { H.setPage('builder'); H.quick(); },
      enter() { ctx.runs0 = H.runs(); H.SB.select('p'); },
      target: () => (H.runs() > ctx.runs0 && H.state().page === 'sim' ? $('#sec-findings') : $('#run')),
      point: () => (H.runs() > ctx.runs0 && H.state().page === 'sim' ? [{ el: $('#h-findings'), dir: 'down', at: 'start' }] : [{ el: $('#run'), dir: 'up' }]),
    },
    {
      title: 'Read the timeline',
      body: `<p>Each row of the <b>timeline</b> is one signal over the whole run.</p>
        <ul><li><b>Track (D37)</b>: the dark bar is the match.</li><li><b>Motor 1</b>: F200 means forward at speed 200.</li><li><b>driveState</b>: the state of the DRIVE machine.</li></ul>
        <p>Click any change on the timeline to see what caused it.</p>`,
      task: () => (H.state().page === 'sim' ? '' : 'Open the <b>Analysis</b> page.'),
      done: () => H.state().page === 'sim',
      doIt() { H.setPage('sim'); H.setDock('timeline'); },
      enter() { if (H.state().page === 'sim') H.setDock('timeline'); },
      point: () => (H.state().page === 'sim' ? [] : [{ el: $('#tab-sim'), dir: 'up' }]),
      target: () => (H.state().page === 'sim' ? (H.tlRows(['TRACK', 'M1', 'driveState']) || $('#timeline')) : $('#tab-sim')),
      after() { H.setDock('timeline'); },
    },
    {
      title: 'It runs, but STOP never happens',
      body: `<p>The match ran, yet the <b>driveState</b> row never reaches <b>STOP</b>. On the State Builder page, the diagram marks STOP as <b>never entered</b>. The program is correct, so why?</p>
        <p>Nothing pressed switch 4. In the simulator, switches only change when something changes them: the checkbox on the board, Live mode, or an <b>input script</b> that plays the part of the track and the robot. The next step scripts the bumper.</p>`,
      enter() { if (H.state().dirty || !H.state().sim) { H.run(); } H.setPage('sim'); H.setDock('timeline'); },
      target: () => H.tlRows(['B4', 'driveState']) || H.tlRows(['driveState']) || $('#timeline'),
    },
    {
      title: 'Script the bumper',
      body: `<p>The <b>Input script</b> on the Analysis page changes inputs during the match. Add a row that closes switch 4 five seconds into the match, as if the robot reached the wall:</p>
        <p><b>+ At a time</b>, then set: <b>At match time</b>, <b>5</b> s, <b>Button 4</b>, <b>pulses</b>, for <b>300</b> ms.</p>
        <p>The match reruns on its own after the script changes. The <b>Timeline</b> tab then shows switch 4 closing and the machine moving to STOP.</p>`,
      task: 'Add the row for Button 4, then open the <b>Timeline</b> tab.',
      done: () => !!bumpRow() && H.state().dock === 'timeline',
      doIt() { H.setPage('sim'); if (!bumpRow()) H.addScriptRow({ ref: 'match', t: 5, input: 'B4', action: 'pulse', dur: 300 }); H.setDock('timeline'); },
      enter() { H.setPage('sim'); if (!bumpRow()) H.setDock('script'); },
      target: () => (bumpRow() ? $('.docktabs .dtab[data-dock="timeline"]') : [$('#addrow'), ...document.querySelectorAll('#scriptrows .srow')].filter(Boolean)),
      point() {
        const rows = H.SB.scriptRef() || [], r = rows.find(x => x.input === 'B4') || rows[0];
        const tab = $('.docktabs .dtab[data-dock="timeline"]');
        if (bumpRow()) return H.state().dock === 'timeline' ? [] : [{ el: tab, dir: 'up' }];
        if (H.state().dock !== 'script') return [{ el: $('.docktabs .dtab[data-dock="script"]'), dir: 'up' }];
        if (!r) return [{ el: $('#addrow'), dir: 'down' }];
        const row = document.querySelectorAll('#scriptrows .srow')[rows.indexOf(r)], f = k => row && row.querySelector(`[data-k="${k}"]`);
        if (r.ref !== 'match') return [{ el: f('ref'), dir: 'down' }];
        if (Math.abs(+r.t - 5) > 0.001) return [{ el: f('t'), dir: 'down' }];
        if (r.input !== 'B4') return [{ el: f('input'), dir: 'down' }];
        if (r.action !== 'pulse') return [{ el: f('action'), dir: 'down' }];
        return [];
      },
    },
    {
      title: 'Switches bounce',
      anim: 'bounce',
      body: `<p>The timeline is zoomed in on the moment switch 4 closes. The <b>Button 4</b> row does not close cleanly: it flickers open and closed for a few milliseconds. Real metal contacts do this, and it is called <b>contact bounce</b>.</p>
        <p>To a program that checks a thousand times a second, each flicker looks like a separate press. The State Builder turns on the library's <b>debounce</b> (10 ms, in the ⚙ project settings), so <code>readButton()</code> reports one clean change. Without it, a press counter would count several presses for one touch.</p>`,
      learn: [['debounce', 'Debouncing'], ['debounceInputs', 'debounceInputs()']],
      enter() {
        H.setPage('sim'); H.setDock('timeline'); ctx.zSim = null;
        if (H.state().dirty || H.state().src !== 'builder') H.run();
      },
      // the zoom puts the press and the debounced change in the left part of the timeline; the card may sit over the rest
      clear: t => ({ left: t.left, right: t.left + t.width * 0.6, top: t.top, bottom: t.bottom }),
      // zoom on the first time switch 4 closes in the current run; a rerun (script edit) zooms again
      watch() { const sim = H.simRef(); if (sim && ctx.zSim !== sim && H.zoomEdge('B4', 0.003, 0.045)) ctx.zSim = sim; },
      target: () => H.tlRows(['B4']) || $('#timeline'),
    },
    {
      title: 'The same program, as code',
      body: `<p>Every diagram is also a normal Arduino sketch. The tour copied this one to the <b>Code</b> page, the page for sketches written by hand.</p>
        <p>The board can run either program. The <b>Simulate</b> switch on the board picks which: the State Builder diagram or the Code page.</p>`,
      task: 'Open the <b>Code</b> page, show the <b>Board</b>, and set the board\'s <b>Simulate</b> switch to <b>Code</b>.',
      enter() { H.live(false); H.codeFromDiagram(); },
      done: () => H.state().page === 'code' && H.boardShown() && H.state().src === 'code',
      doIt() { H.setPage('code'); H.board('show'); H.setSource('code'); },
      point() {
        if (H.state().page !== 'code') return [{ el: $('#tab-code'), dir: 'up' }];
        if (!H.boardShown()) return [{ el: $('#boardbtn'), dir: 'up' }];
        if (H.state().src !== 'code') return [{ el: $('#bsrc-code'), dir: 'down' }];
        return [];
      },
      target() {
        if (H.state().page !== 'code') return $('#tab-code');
        if (!H.boardShown()) return $('#boardbtn');
        return $('#bsrc-code');
      },
    },
    {
      title: 'Change the code, watch the board',
      anim: null,
      body: `<p>The board is in <b>Live mode</b>, running the Code page. <b>Start Live Match</b> closes the track for 40 s, as the real track does: the machine moves to FORWARD and Motor 1 turns. The highlighted lines in the editor are the ones running right now.</p>
        <p>Now change the program. In the FORWARD line <code>robot.moveMotor(1, 1, 200);</code> change the first <b>1</b> to <b>2</b>. Then press <b>Reset Teensy</b> on the board to load the change, the way an upload would, and start the match again. Motor 2 turns instead.</p>`,
      task() {
        if (!hasM2() && !ctx.m1) return 'Press <b>Start Live Match</b> on the board and watch Motor 1.';
        if (!hasM2()) return 'Change <code>moveMotor(1,</code> to <code>moveMotor(2,</code> in the FORWARD line.';
        if (H.liveStale()) return 'Press <b>Reset Teensy</b> on the board to load the change.';
        return 'Press <b>Start Live Match</b> again and watch Motor 2.';
      },
      learn: [['moveMotor', 'moveMotor()']],
      enter() { H.setPage('code'); H.board('show'); H.live(true, 'code'); ctx.m1 = false; ctx.m2 = false; setTimeout(() => H.revealLine(m1Line()), 60); },
      leave() { H.live(false); },
      watch() {
        if (H.liveTrack() === null && Date.now() - (ctx.lt || 0) > 3000) { ctx.lt = Date.now(); H.live(true, 'code'); }
        if (!hasM2() && H.liveMotor('M1')) ctx.m1 = true;
        if (hasM2() && !H.liveStale() && H.liveMotor('M2')) ctx.m2 = true;
      },
      done: () => !!ctx.m2,
      doIt() {
        const n = m1Line(); H.setCode(H.codeText().replace(/moveMotor\(\s*1\s*,\s*1\s*,\s*([1-9])/, 'moveMotor(2, 1, $1')); H.revealLine(n);
        H.live(false); H.live(true, 'code'); H.setTrack(true);
      },
      point() {
        const start = H.liveTrack() ? [] : [{ el: $('#startmatch'), dir: 'up' }];
        if (!hasM2() && !ctx.m1) return start;
        if (!hasM2()) { const n = m1Line(); return n ? [{ el: H.codeLineEl(n), dir: 'left', row: 560 }] : []; }
        if (H.liveStale()) return [{ el: $('#resetbtn'), dir: 'up' }];
        return start;
      },
      target() {
        if (!hasM2() && !ctx.m1) return $('#startmatch');
        if (!hasM2()) return H.codeLineEl(m1Line()) || $('#code');
        return H.liveStale() ? $('#resetbtn') : $('#startmatch');
      },
    },
    {
      title: 'Which lines ran',
      body: `<p>After a match, the line numbers on the Code page show <b>coverage</b>: which lines ran at least once. A line that never ran is marked red with a <b>never ran</b> tag, and the bar above the editor counts them.</p>
        <p>A line that never ran is either a case the match never reached, which an input script can test, or code that can never run at all. Either way, that line has not been tested.</p>
        <p>The checks under the editor also read the code. After the change to Motor 2, one reports <b>Motor 2 is started but never stopped</b>: WAIT and STOP still stop Motor 1. A change made by hand has to be carried through every line it touches.</p>`,
      task: () => (H.runs() > ctx.runs2 && H.state().page !== 'code' ? 'Quick Match opened the Analysis page. Go back to the <b>Code</b> page to read the coverage.' : 'Press <b>Quick Match</b>, then read the coverage bar above the editor.'),
      pointDone: true,
      enter() { H.live(false); H.board('hide'); H.setPage('code'); H.setSource('code'); ctx.runs2 = H.runs(); },
      done: () => H.runs() > ctx.runs2 && H.state().src === 'code' && H.state().sim && H.state().page === 'code',
      doIt() { H.runCode(); },
      target: () => (H.runs() <= ctx.runs2 ? $('#run') : H.state().page !== 'code' ? $('#tab-code') : $('#gutter')),
      point: () => (H.runs() <= ctx.runs2 ? [{ el: $('#run'), dir: 'up' }] : H.state().page !== 'code' ? [{ el: $('#tab-code'), dir: 'up' }] : [{ el: $('#covcount'), dir: 'up' }]),
    },
    {
      title: 'Back to the Arduino IDE',
      body: `<p><b>Copy for Arduino IDE</b> copies the whole sketch to paste into the Arduino IDE and upload to the Teensy. The diagram rides along in a comment at the end, so pasting the sketch back into the sandbox reopens it.</p>
        <p>The <b>Code</b> page is for sketches written by hand. The <b>Simulate</b> switch on the Analysis page and on the board picks which one runs.</p>`,
      enter() { H.live(false); H.board('hide'); H.setPage('builder'); H.setSource('builder'); H.showCode(true); },
      target: () => $('#bcopy'),
      point: () => [{ el: $('#bcopy'), dir: 'down' }],
    },
    {
      title: 'Tour complete',
      body: `<p>That covered inputs and outputs, states and arrows, a flagged mistake and its fix, the timeline, the input script, contact bounce, and the same program as code.</p>
        <p>Where to go next, marked in gold:</p>
        <ul><li><b>Learn</b>: every library function and mechatronics concept, each with a live demo.</li><li><b>Stress tests</b>: rerun a program under rough competition conditions.</li><li><b>Examples</b> on the State Builder page: five robots, from one machine to four.</li></ul>
        <p>The tour is always available from the <b>Tour</b> button. The diagram that was open before the tour is under ⋯, <b>Restore previous diagram</b>.</p>`,
      enter() { H.board('hide'); H.setPage('builder'); },
      point: () => [{ el: $('#learnbtn'), dir: 'up' }, { el: $('#stressbtn'), dir: 'up' }, { el: $('#bexamples'), dir: 'up' }],
    }
  ];


  // ---------------------------------------------------------------- small looping animations for the cards
  // Each draws one frame for time t (seconds) on a 2D context of size w x h. They loop, run only while
  // their card is open, start paused when the system asks for reduced motion, and never flash faster than twice a second.
  const NAVY = '#003057', GOLD = '#EAAA00', GRAY = '#9aa1ab', INK = '#1f2933', SOFT = '#eef1f5', GREEN = '#1e7b44', RED = '#b3261e';
  const FONT = (wt, px) => `${wt} ${px}px "Roboto Flex", Roboto, "Segoe UI", system-ui, sans-serif`;
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function box(c, x, y, w, h, label, on, sub) {
    rr(c, x, y, w, h, 8); c.fillStyle = on ? GOLD : '#fff'; c.fill(); c.lineWidth = on ? 2 : 1.25; c.strokeStyle = on ? '#a37800' : GRAY; c.stroke();
    c.fillStyle = on ? INK : NAVY; c.font = FONT(650, 12.5); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(label, x + w / 2, y + h / 2 - (sub ? 7 : 0));
    if (sub) { c.font = FONT(450, 10.5); c.fillStyle = on ? INK : '#5b6472'; c.fillText(sub, x + w / 2, y + h / 2 + 8); }
  }
  function arrowLine(c, x1, y1, x2, y2, col, lw) {
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = lw || 1.5; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    const a = Math.atan2(y2 - y1, x2 - x1); c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 - 8 * Math.cos(a - .4), y2 - 8 * Math.sin(a - .4)); c.lineTo(x2 - 8 * Math.cos(a + .4), y2 - 8 * Math.sin(a + .4)); c.closePath(); c.fill();
  }
  function label(c, txt, x, y, col, wt, px, align) { c.fillStyle = col || '#5b6472'; c.font = FONT(wt || 500, px || 11); c.textAlign = align || 'left'; c.textBaseline = 'middle'; c.fillText(txt, x, y); }
  // a digital trace: segs = [[t0, t1, level], ...] over a window of T seconds
  function trace(c, x, y, w, h, T, fn, col) {
    c.strokeStyle = col; c.lineWidth = 2; c.beginPath();
    const N = Math.max(2, Math.round(w)); let prev = null;
    for (let i = 0; i <= N; i++) { const t = i / N * T, v = fn(t) ? 1 : 0, px = x + i / N * w, py = y + h - v * h; if (prev === null) c.moveTo(px, py); else if (v !== prev) { c.lineTo(px, y + h - prev * h); c.lineTo(px, py); } else c.lineTo(px, py); prev = v; }
    c.stroke();
  }
  // rolling traces of the last few seconds of the live program, newest at the right
  const LIVE_SPAN = 8;
  let liveBuf = [], liveNow = 0, liveFor = -1;
  function liveRows(c, w, rows) {
    const x = 92, tw = w - x - 76, rowH = 26, y0 = 8, t0 = liveNow - LIVE_SPAN, X = tt => x + Math.max(0, (tt - t0) / LIVE_SPAN) * tw;
    if (!liveBuf.length) { label(c, 'Waiting for Live mode…', x, y0 + 12, '#5b6472', 500, 11.5); return; }
    const last = liveBuf[liveBuf.length - 1];
    rows.forEach(([name, key, col, fmt], i) => {
      const y = y0 + i * (rowH + 10);
      label(c, name, 4, y + rowH / 2, INK, 550, 11.5);
      c.fillStyle = SOFT; c.fillRect(x, y, tw, rowH);
      if (col) {
        const py = v => y + 5 + (v ? 0 : rowH - 10);
        c.strokeStyle = col; c.lineWidth = 2; c.beginPath();
        let prev = null;
        for (const smp of liveBuf) { const px = X(smp.t), v = !!smp[key]; if (prev === null) c.moveTo(px, py(v)); else { c.lineTo(px, py(prev)); c.lineTo(px, py(v)); } prev = v; }
        c.lineTo(x + tw, py(prev)); c.stroke();
      } else {
        // a band per state, named when there is room
        let i0 = 0;
        for (let j = 1; j <= liveBuf.length; j++) {
          if (j < liveBuf.length && liveBuf[j][key] === liveBuf[i0][key]) continue;
          const a = X(liveBuf[i0].t), b = j < liveBuf.length ? X(liveBuf[j].t) : x + tw, nm = liveBuf[i0][key];
          if (nm) { c.fillStyle = j === liveBuf.length ? '#e9dcf6' : '#f2ecf8'; c.fillRect(a, y + 2, Math.max(1, b - a - 1), rowH - 4); c.fillStyle = '#6b3fa0'; c.fillRect(a, y + 2, 2, rowH - 4); if (b - a > 54) label(c, nm, a + 6, y + rowH / 2, '#5a2d8c', 650, 11); }
          i0 = j;
        }
      }
      const v = last[key], txt = fmt(v);
      label(c, txt, x + tw + 8, y + rowH / 2, col ? (v ? col : '#5b6472') : '#5a2d8c', 650, 11.5);
    });
  }
  function wheel(c, x, y, r, ang, on) {
    c.save(); c.translate(x, y); c.beginPath(); c.arc(0, 0, r, 0, 2 * Math.PI); c.fillStyle = on ? '#e7f4ea' : SOFT; c.fill(); c.strokeStyle = on ? GREEN : GRAY; c.lineWidth = 1.5; c.stroke();
    c.rotate(ang); c.strokeStyle = on ? GREEN : GRAY; c.lineWidth = 2; for (let k = 0; k < 3; k++) { c.rotate(2 * Math.PI / 3); c.beginPath(); c.moveTo(0, 0); c.lineTo(r - 3, 0); c.stroke(); }
    c.restore();
  }
  const ANIMS = {
    // read, decide, set: the loop every program runs
    loop: {
      h: 120, period: 3,
      alt: 'Animation: a marker travels around three boxes in a loop, Read inputs, Decide, Set outputs, then back to Read inputs.',
      cap: 'loop() repeats this cycle about a thousand times a second.',
      draw(c, t, w) {
        const bw = (w - 60) / 3, y = 18, bh = 46, xs = [10, 10 + bw + 20, 10 + 2 * (bw + 20)];
        const ph = (t % 3) / 3, k = Math.floor(ph * 3);
        ['Read inputs', 'Decide', 'Set outputs'].forEach((n, i) => box(c, xs[i], y, bw, bh, n, i === k, ['switches, sensors', 'states, arrows', 'motors, outputs'][i]));
        arrowLine(c, xs[0] + bw + 2, y + bh / 2, xs[1] - 3, y + bh / 2, GRAY); arrowLine(c, xs[1] + bw + 2, y + bh / 2, xs[2] - 3, y + bh / 2, GRAY);
        c.strokeStyle = GRAY; c.lineWidth = 1.5; c.beginPath(); c.moveTo(xs[2] + bw / 2, y + bh + 2); c.lineTo(xs[2] + bw / 2, y + bh + 22); c.lineTo(xs[0] + bw / 2, y + bh + 22); c.stroke();
        arrowLine(c, xs[0] + bw / 2, y + bh + 22, xs[0] + bw / 2, y + bh + 4, GRAY);
        label(c, 'repeat', w / 2, y + bh + 31, '#5b6472', 500, 10.5, 'center');
      },
    },
    // competition mode: outputs follow the track
    track: {
      h: 132, period: 6,
      alt: 'Animation: a cursor sweeps across three signals. The track opens and closes, the sketch commands the motor on the whole time, and the motor only runs while the track is closed.',
      cap: 'The sketch says "run" the whole time. The motor runs only while the track is closed.',
      draw(c, t, w) {
        const T = 6, x = 92, tw = w - x - 34, rowH = 30, y0 = 10;
        const track = s => (s > 1 && s < 3.3) || (s > 3.6 && s < 5.4);
        const rows = [['Track', track, NAVY], ['Sketch: run', () => true, GRAY], ['Motor runs', s => track(s), GREEN]];
        rows.forEach(([n, f, col], i) => { const y = y0 + i * (rowH + 8); label(c, n, 4, y + rowH / 2, INK, 550, 11.5); c.fillStyle = SOFT; c.fillRect(x, y, tw, rowH); trace(c, x, y + 6, tw, rowH - 12, T, f, col); });
        const s = t % T, cx = x + s / T * tw;
        c.strokeStyle = RED; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx, y0 - 4); c.lineTo(cx, y0 + 3 * (rowH + 8) - 4); c.stroke();
        wheel(c, w - 16, y0 + 2 * (rowH + 8) + rowH / 2, 12, track(s) ? t * 9 : 0, track(s));
      },
    },
    // live traces from the running program (tour steps in Live mode)
    tracklive: {
      h: 92, live: true,
      alt: 'Live trace of the track circuit as the program reads it, and of whether outputs are allowed. Both step up while the track is closed.',
      cap: 'Live: what the program reads right now. Outputs are allowed only while the track is closed.',
      sample: () => ({ track: !!H.liveTrack() }),
      draw(c, t, w) { liveRows(c, w, [['Track', 'track', NAVY, v => (v ? 'closed' : 'open')], ['Outputs allowed', 'track', GREEN, v => (v ? 'yes' : 'no')]]); },
    },
    statelive: {
      h: 128, live: true,
      alt: 'Live trace of the track circuit, the state of the DRIVE machine and Motor 1. When the track closes, the state changes from WAIT to FORWARD and Motor 1 runs.',
      cap: 'Live: the track, the machine\'s state and Motor 1, as the program runs.',
      sample() {
        const m = mach(), f = fwdState(), a = m && H.liveActive(m.id), st = m && m.states.find(x => x.id === a), tr = !!H.liveTrack();
        return { track: tr, state: st ? st.name : '', motor: !!(f && a === f.id && tr) };
      },
      draw(c, t, w) { liveRows(c, w, [['Track', 'track', NAVY, v => (v ? 'closed' : 'open')], ['DRIVE state', 'state', null, v => v], ['Motor 1', 'motor', GREEN, v => (v ? 'on' : 'off')]]); },
    },
    // one machine, two states, the arrow fires when the track closes
    states: {
      h: 150, period: 6,
      alt: 'Animation: a machine sits in the WAIT state while the track trace below is open. When the track trace steps to closed, the arrow fires and the machine moves to FORWARD, where the motor turns. When the match ends the track opens again and the cycle restarts.',
      cap: 'One state at a time. When the track closes, the arrow fires and the machine moves to FORWARD.',
      draw(c, t, w) {
        const s = t % 6, closed = s >= 2 && s < 5.6, fwd = s >= 2.15 && s < 5.6, bw = 112, bh = 44, y = 20, x1 = 14, x2 = w - bw - 40;
        c.beginPath(); c.arc(x1 - 6, y + bh / 2, 4, 0, 7); c.fillStyle = INK; c.fill();
        box(c, x1, y, bw, bh, 'WAIT', !fwd, 'Motor 1 stopped'); box(c, x2, y, bw, bh, 'FORWARD', fwd, 'Motor 1 forward');
        const fire = s >= 2 && s < 2.6;
        arrowLine(c, x1 + bw + 4, y + bh / 2, x2 - 4, y + bh / 2, fire ? GOLD : GRAY, fire ? 3 : 1.5);
        label(c, 'track closed', (x1 + bw + x2) / 2, y - 9, fire ? '#7a5200' : '#5b6472', 600, 11, 'center');
        wheel(c, x2 + bw + 20, y + bh / 2, 12, fwd ? t * 9 : 0, fwd);
        // the track circuit over the same 6 s
        const tx = 62, tw = w - tx - 10, ty = y + bh + 26, th = 30;
        label(c, 'Track', 4, ty + th / 2, INK, 550, 11.5);
        c.fillStyle = SOFT; c.fillRect(tx, ty, tw, th);
        trace(c, tx, ty + 6, tw, th - 12, 6, u => u >= 2 && u < 5.6, NAVY);
        label(c, 'open', tx + 4, ty + th + 9, '#5b6472', 500, 10.5);
        label(c, 'closed', tx + (2 / 6) * tw + 4, ty + th + 9, closed ? GREEN : '#5b6472', 600, 10.5);
        const cx = tx + s / 6 * tw; c.strokeStyle = RED; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx, ty - 4); c.lineTo(cx, ty + th + 4); c.stroke();
      },
    },
    // arrows are checked on every pass through loop()
    passes: {
      h: 112, period: 6,
      alt: 'Animation: a row of tick marks, one per pass through loop(). Each pass checks the arrow. While the track is open the check is false. The first pass after the track closes is true and the machine moves to FORWARD.',
      cap: 'Each tick is one pass through loop(), slowed down about 100 times. Every pass checks the arrows out of the current state.',
      draw(c, t, w) {
        const s = t % 6, n = Math.floor(s * 10), x0 = 10, y = 30, step = (w - 20) / 60, closeAt = 34;
        label(c, 'passes through loop()', x0, 12, INK, 600, 11.5);
        for (let i = 0; i < Math.min(n, 60); i++) {
          const yes = i >= closeAt; c.fillStyle = yes ? GREEN : GRAY; c.fillRect(x0 + i * step, y, Math.max(2, step - 2), 22);
        }
        const st = n > closeAt ? 'FORWARD' : 'WAIT';
        label(c, `pass ${n}: track closed? ${n >= closeAt ? 'yes' : 'no'}`, x0, y + 40, n >= closeAt ? GREEN : '#5b6472', 600, 11.5);
        label(c, 'state: ' + st, w - 10, y + 40, n > closeAt ? '#7a5200' : NAVY, 650, 12, 'right');
        label(c, 'track closes here', x0 + closeAt * step, y + 62, '#5b6472', 500, 10.5, 'center');
        c.strokeStyle = GRAY; c.beginPath(); c.moveTo(x0 + closeAt * step, y + 24); c.lineTo(x0 + closeAt * step, y + 54); c.stroke();
      },
    },
    // two arrows with no conditions: the machine flips on every pass
    flip: {
      h: 134, period: 6,
      alt: 'Animation, slowed down: with no conditions on either arrow, the machine jumps between FORWARD and STOP on every pass, and the motor output switches on and off each time.',
      cap: 'Slowed down about 500 times. At full speed the motor would twitch a thousand times a second.',
      draw(c, t, w) {
        const k = Math.floor((t % 6) * 2), fwd = k % 2 === 0, bw = 110, bh = 42, y = 12, x1 = 14, x2 = w - bw - 14;
        box(c, x1, y, bw, bh, 'FORWARD', fwd, 'Motor 1 forward'); box(c, x2, y, bw, bh, 'STOP', !fwd, 'Motor 1 stopped');
        arrowLine(c, x1 + bw + 4, y + bh / 2 - 7, x2 - 4, y + bh / 2 - 7, fwd ? RED : GRAY, fwd ? 2.5 : 1.5);
        arrowLine(c, x2 - 4, y + bh / 2 + 7, x1 + bw + 4, y + bh / 2 + 7, !fwd ? RED : GRAY, !fwd ? 2.5 : 1.5);
        label(c, 'no condition on either arrow', w / 2, y + bh + 9, RED, 650, 10.5, 'center');
        const tx = 92, tw = w - tx - 10, ty = y + bh + 26;
        label(c, 'Motor 1', 4, ty + 12, INK, 550, 11.5); c.fillStyle = SOFT; c.fillRect(tx, ty, tw, 26);
        trace(c, tx, ty + 5, tw, 16, 12, u => Math.floor(u) % 2 === 0, RED);
        const cx = tx + ((t % 6) * 2) / 12 * tw; c.strokeStyle = NAVY; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx, ty - 3); c.lineTo(cx, ty + 29); c.stroke();
        label(c, `pass ${k + 1}: ${fwd ? 'FORWARD' : 'STOP'}`, tx, ty + 42, NAVY, 600, 11);
      },
    },
    // contact bounce and debouncing
    bounce: {
      h: 150, period: 5,
      alt: 'Animation: a cursor sweeps across two signals. The raw switch flickers several times when pressed, and a raw counter counts four or five presses. The debounced signal changes once and its counter counts one press.',
      cap: 'One press. The raw switch flickers for a few milliseconds. Debouncing waits until it holds steady.',
      draw(c, t, w) {
        const T = 5, x = 88, tw = w - x - 52, rowH = 34, y0 = 14;
        const edges = [1.0, 1.06, 1.12, 1.2, 1.26, 1.34, 1.42];   // raw flips (stretched for the eye)
        const raw = s => { let v = 0; for (const e of edges) if (s >= e) v ^= 1; return s >= 3.8 ? 0 : v; };
        const deb = s => s >= 1.6 && s < 3.9;
        const s = t % T;
        [['Raw switch', raw, RED], ['Debounced', deb, GREEN]].forEach(([n, f, col], i) => { const y = y0 + i * (rowH + 18); label(c, n, 4, y + rowH / 2, INK, 550, 11.5); c.fillStyle = SOFT; c.fillRect(x, y, tw, rowH); trace(c, x, y + 6, tw, rowH - 12, T, f, col); });
        const rawCount = edges.filter((e, i) => i % 2 === 0 && s >= e).length, debCount = s >= 1.6 ? 1 : 0;
        label(c, `${rawCount} press${rawCount === 1 ? '' : 'es'}`, w - 4, y0 + rowH / 2, rawCount > 1 ? RED : INK, 650, 11.5, 'right');
        label(c, `${debCount} press${debCount === 1 ? '' : 'es'}`, w - 4, y0 + rowH + 18 + rowH / 2, GREEN, 650, 11.5, 'right');
        const cx = x + s / T * tw; c.strokeStyle = NAVY; c.lineWidth = 1.5; c.beginPath(); c.moveTo(cx, y0 - 5); c.lineTo(cx, y0 + 2 * rowH + 23); c.stroke();
        label(c, 'flicker shown much slower than real (a few ms)', x, y0 + 2 * (rowH + 18) + 6, '#5b6472', 500, 10.5);
      },
    },
  };
  let anim = null, animRaf = 0, animT = 0, animLast = 0, animPaused = false;
  const reduceMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  function stopAnim() { cancelAnimationFrame(animRaf); animRaf = 0; anim = null; }
  function drawAnim() {
    if (!anim) return;
    const { cv, spec } = anim, dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = spec.h;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    try { spec.draw(c, animT, w, h); } catch (e) { console.error(e); }
  }
  function animFrame(ts) {
    if (!anim) return;
    animRaf = requestAnimationFrame(animFrame);
    const dt = animLast ? Math.min(0.05, (ts - animLast) / 1000) : 0; animLast = ts;
    if (!animPaused) animT += dt;
    if (anim.spec.live && !animPaused) {
      liveNow = ts / 1000;
      let smp = null; try { smp = anim.spec.sample(); } catch (_) { smp = null; }
      if (smp) { smp.t = liveNow; liveBuf.push(smp); }
      while (liveBuf.length > 2 && liveBuf[1].t < liveNow - LIVE_SPAN) liveBuf.shift();
    }
    drawAnim();
  }
  function startAnim(name) {
    stopAnim();
    const spec = ANIMS[name], cv = card.querySelector('.tanim canvas'), pb = card.querySelector('.tplay');
    if (!spec || !cv) return;
    if (liveFor !== idx) { liveBuf = []; liveFor = idx; }
    anim = { spec, cv, name };
    animT = spec.still || (spec.period || 6) * 0.55; animLast = 0;
    animPaused = spec.live ? false : reduceMotion();   // live traces show the program's state, so they run regardless
    const sync = () => { pb.textContent = animPaused ? 'Play' : 'Pause'; pb.setAttribute('aria-pressed', animPaused ? 'true' : 'false'); };
    pb.addEventListener('click', () => { animPaused = !animPaused; sync(); });
    sync(); drawAnim(); animRaf = requestAnimationFrame(animFrame);
  }

  // ---------------------------------------------------------------- card and ring
  function build() {
    ring = document.createElement('div'); ring.className = 'tourring'; ring.setAttribute('aria-hidden', 'true');
    card = document.createElement('div'); card.className = 'tourcard'; card.id = 'tourcard';
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'false'); card.setAttribute('aria-labelledby', 'tourtitle');
    live = document.createElement('div'); live.className = 'sr-only'; live.setAttribute('aria-live', 'polite');
    document.body.append(ring, card, live);
    card.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
  }
  function render() {
    const st = STEPS[idx], n = STEPS.length, last = idx === n - 1;
    const done = !st.done || safeDone(st);
    doneShown = done;
    const task = taskText(st); taskShown = task; coverShown = coverHint;
    const learn = (st.learn || []).map(([id, label]) => `<button class="tlearn" data-l="${id}"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5A2.5 2.5 0 0 1 7.5 2H20v16H7.5a.5.5 0 0 0 0 1H20v3H7.5A2.5 2.5 0 0 1 5 19.5zm2 0v12.55A2.5 2.5 0 0 1 7.5 17H18V4H7.5a.5.5 0 0 0-.5.5z"/></svg>Learn: ${esc(label)}</button>`).join('');
    card.innerHTML = `<div class="tchead"><span class="tcount">Step ${idx + 1} of ${n}</span><div class="tbar" aria-hidden="true"><i style="width:${((idx + 1) / n * 100).toFixed(1)}%"></i></div>${idx > 0 ? '<button class="trestart" title="Start the tour again from step 1 with a fresh diagram">Restart</button>' : ''}<button class="tclose" aria-label="Close the tour" title="Close the tour (Esc). The Tour button picks up from this step.">×</button></div>
      <h2 id="tourtitle" tabindex="-1">${esc(st.title)}</h2>
      <div class="tbody">${st.body}</div>
      ${st.anim && ANIMS[st.anim] ? `<figure class="tanim"><canvas role="img" aria-label="${esc(ANIMS[st.anim].alt)}" style="height:${ANIMS[st.anim].h}px"></canvas><figcaption><span>${esc(ANIMS[st.anim].cap)}</span><button class="btn small tplay" aria-pressed="false">Pause</button></figcaption></figure>` : ''}
      ${learn ? `<div class="tlearns">${learn}</div>` : ''}
      <div class="tdock">${coverHint ? '<p class="tcover">The open editor covers the part of the diagram this step needs. Close it with its <b>×</b>.</p>' : ''}${st.trackBtn ? '<div class="ttrackrow"><button class="btn small ttrack"></button><span class="ttrackst" aria-live="polite"></span></div>' : ''}${task ? `<div class="ttask ${done ? 'ok' : ''}"><span class="tmark" aria-hidden="true">${done ? '✓' : '○'}</span><span>${done ? '<b>Done.</b> ' : '<b>Try it:</b> '}${task}</span>${done && !last ? '<i class="tautobar" aria-hidden="true"></i>' : ''}</div>` : ''}
      <div class="tfoot">${idx > 0 ? '<button class="btn small tback">Back</button>' : '<button class="btn small tlater">Not now</button>'}<span class="grow"></span>
      ${st.task && !done && st.doIt ? '<button class="btn small tdo">Do it for me</button>' : ''}
      <button class="btn small primary tnext" ${st.task && !done ? 'disabled' : ''}>${idx === 0 ? 'Start the tour' : last ? 'Finish' : 'Next'}</button></div></div>`;
    card.querySelector('.tclose').addEventListener('click', close);
    const rs = card.querySelector('.trestart'); if (rs) rs.addEventListener('click', restart);
    if (window.SandboxLearn && window.SandboxLearn.drag) window.SandboxLearn.drag(card.querySelector('.tchead'), {
      threshold: 4, skip: e => !!e.target.closest('button'),
      start: () => { const b = card.getBoundingClientRect(); return { x: b.left, y: b.top }; },
      move: (dx, dy, c) => { manual = { x: Math.max(0, c.x + dx), y: Math.max(0, c.y + dy) }; place(); },
    });
    const b = card.querySelector('.tback'); if (b) b.addEventListener('click', () => go(idx - 1));
    const l = card.querySelector('.tlater'); if (l) l.addEventListener('click', close);
    const d = card.querySelector('.tdo'); if (d) d.addEventListener('click', () => { try { st.doIt(); } catch (e) { console.error(e); } setTimeout(tick, 120); });
    card.querySelector('.tnext').addEventListener('click', () => { if (st.after) st.after(); if (last) { finish(); } else go(idx + 1); });
    card.querySelectorAll('.tlearn').forEach(x => x.addEventListener('click', () => H.learn(x.dataset.l)));
    const tb = card.querySelector('.ttrack'); if (tb) { tb.addEventListener('click', () => { H.setTrack(!H.liveTrack()); setTimeout(syncTrack, 30); }); syncTrack(); }
    if (st.anim) startAnim(st.anim); else stopAnim();
    place();
  }
  function safeDone(st) { try { return !!st.done(); } catch (_) { return false; } }
  function taskText(st) { try { return typeof st.task === 'function' ? st.task() : st.task || ''; } catch (_) { return ''; } }
  function syncTrack() {
    const b = card && card.querySelector('.ttrack'); if (!b) return;
    const t = H.liveTrack(), blocked = popOpen() || t === null;
    const txt = t ? 'Open track circuit' : 'Close track circuit';
    if (b.textContent !== txt) b.textContent = txt;
    b.disabled = blocked; b.classList.toggle('primary', !blocked && !t); b.classList.toggle('pulse', !blocked && !t && !doneShown);
    const sp = card.querySelector('.ttrackst'), st = t === null ? 'Starting Live mode…' : 'Track: ' + (t ? 'closed' : 'open');
    if (sp.textContent !== st) sp.textContent = st;
  }
  // Bounding box of a target: one element, a list of elements, or a rectangle {left, top, width, height}.
  // Clipped to the window and to any scrolling container, so the ring never runs off what is visible.
  function rectOf(t) {
    const list = Array.isArray(t) ? t : [t];
    let L = Infinity, T = Infinity, R = -Infinity, B = -Infinity, radius = 8;
    for (const e of list) {
      if (!e) continue;
      const r = e.getBoundingClientRect ? e.getBoundingClientRect() : e;
      if (!r || !(r.width > 0) || !(r.height > 0)) continue;
      let l = r.left, tp = r.top, rr = r.left + r.width, bb = r.top + r.height;
      for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (/(auto|scroll|hidden)/.test(cs.overflow + cs.overflowX + cs.overflowY)) { const c = p.getBoundingClientRect(); l = Math.max(l, c.left); tp = Math.max(tp, c.top); rr = Math.min(rr, c.right); bb = Math.min(bb, c.bottom); }
      }
      if (rr <= l || bb <= tp) continue;
      L = Math.min(L, l); T = Math.min(T, tp); R = Math.max(R, rr); B = Math.max(B, bb);
      if (list.length === 1 && e instanceof Element && !(e instanceof SVGElement)) radius = parseFloat(getComputedStyle(e).borderTopLeftRadius) || 4;
    }
    if (!isFinite(L)) return null;
    L = Math.max(2, L); T = Math.max(2, T); R = Math.min(window.innerWidth - 2, R); B = Math.min(window.innerHeight - 2, B);
    if (R <= L || B <= T) return null;
    return { left: L, top: T, right: R, bottom: B, width: R - L, height: B - T, radius };
  }
  // Placement rules, in order:
  // 1. Never cover what the step needs: the ringed target, an open state or arrow editor, the board
  //    window, the Learn window, an open menu, and on the State Builder page the diagram itself.
  // 2. Stay put. The card keeps its last position, across steps too, while that position still obeys rule 1.
  // 3. Otherwise take the first clear spot from a fixed list: under the diagram at the left, under it
  //    beside the editor, then the free corners. On the Analysis page, the lower right corner first.
  function dockMode() {
    const st = STEPS[idx], pg = H.state().page;
    if (st.dock) return st.dock === 'auto' ? null : st.dock;
    if (pg === 'builder' && $('#bcanvas') && window.innerWidth >= 760) return 'chart';
    if (pg === 'sim' && window.innerWidth >= 760) return 'corner';
    return null;
  }
  const visRect = e => { if (!e) return null; const b = e.getBoundingClientRect(); return b.width && b.height ? b : null; };
  // ---------------------------------------------------------------- gold pointers
  // A gold arrow at the control the step needs next, a gold X on a destination state, and a blinking +
  // handle where an arrow starts. Recomputed on every tick, so they follow the student's progress.
  let pts = [], dyn = null, coverHint = false, coverShown = false;
  const ARROW = '<svg viewBox="0 0 34 22" aria-hidden="true"><path d="M2 7.5h17V2l13 9-13 9v-5.5H2z"/></svg>';
  const XMARK = '<svg viewBox="0 0 26 26" aria-hidden="true"><path class="o" d="M6 6l14 14M20 6L6 20"/><path d="M6 6l14 14M20 6L6 20"/></svg>';
  function hidePoints() { pts.forEach(e => { e.style.display = 'none'; }); if (dyn) dyn.textContent = ''; }
  function points(st) {
    let list = [];
    if (st.pointDone || !(st.done && safeDone(st))) { try { list = (st.point && st.point()) || []; } catch (_) { list = []; } }
    const vw = window.innerWidth, vh = window.innerHeight, popR = visRect(document.querySelector('#bpop.show'));
    let hidden = false;
    const shown = list.filter(p => {
      if (!p || !p.el || !p.el.isConnected) return false;
      const r = p.el.getBoundingClientRect(); if (!r.width && !r.height) return false;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (cx < 0 || cy < 0 || cx > vw || cy > vh) return false;
      // a diagram item hidden under an open editor gets no pointer
      if (popR && !p.el.closest('#bpop') && cx > popR.left && cx < popR.right && cy > popR.top && cy < popR.bottom) { hidden = true; return false; }
      return true;
    });
    // a diagram item the step needs is under an open editor: point at the editor's close button instead
    coverHint = !!(hidden && $('#bpopclose'));
    if (coverHint) { shown.length = 0; shown.push({ el: $('#bpopclose'), dir: 'left' }); }
    if (!dyn) { dyn = document.createElement('style'); document.head.appendChild(dyn); }
    const css = shown.filter(p => p.kind === 'plus').map(p => `#bsvg g.handle[data-s="${p.el.dataset.s}"]`).map(q => `${q} { opacity: 1; animation: tourblink 1.1s ease-in-out infinite; } ${q} circle { stroke: #EAAA00; stroke-width: 3; fill: #fff7d6; } ${q} path { stroke: #7a5200; }`).join('\n');
    if (dyn.textContent !== css) dyn.textContent = css;
    const marks = shown.filter(p => p.kind !== 'plus');
    while (pts.length < marks.length) { const e = document.createElement('div'); e.setAttribute('aria-hidden', 'true'); document.body.appendChild(e); pts.push(e); }
    const rects = [];
    marks.forEach((p, i) => {
      const e = pts[i], r = p.el.getBoundingClientRect(), cy = r.top + r.height / 2, cx = r.left + r.width / 2;
      rects.push(p.row ? { left: r.left, right: r.right + p.row, top: r.top - 2, bottom: r.bottom + 2 } : r);   // a code line: keep the card off the whole line
      if (p.kind === 'x') {
        if (e.dataset.k !== 'x') { e.className = 'tourx'; e.innerHTML = XMARK; e.dataset.k = 'x'; }
        e.style.left = Math.round(cx - 13) + 'px'; e.style.top = Math.round(cy - 13) + 'px'; e.style.transform = ''; e.style.display = 'block';
        return;
      }
      if (e.dataset.k !== 'a') { e.className = 'tourpt'; e.innerHTML = ARROW; e.dataset.k = 'a'; }
      const L = 34, dir = p.dir || 'down', ax = p.at === 'start' ? Math.min(r.right - 10, r.left + 40) : cx;
      const [dx, dy, tx, ty] = p.after ? [1, 0, r.right + 6 + L, cy]
        : dir === 'right' ? [1, 0, r.left - 4, cy] : dir === 'left' ? [-1, 0, r.right + 4, cy]
          : dir === 'up' ? [0, -1, ax, r.bottom + 4] : [0, 1, ax, r.top - 4];
      const mx = tx - dx * L / 2, my = ty - dy * L / 2;
      e.style.left = Math.round(mx - 17) + 'px'; e.style.top = Math.round(my - 11) + 'px';
      e.style.transform = `rotate(${Math.round(Math.atan2(dy, dx) * 180 / Math.PI)}deg)`; e.style.display = 'block';
    });
    for (let i = marks.length; i < pts.length; i++) pts[i].style.display = 'none';
    return rects;
  }
  function avoidRects(r, docked, extra) {
    const list = [r, ...(extra || [])];
    for (const q of ['#bpop.show', '#boardwin:not(.hidden)', '#learnwin:not(.hidden)', '.menu.open']) document.querySelectorAll(q).forEach(e => list.push(visRect(e)));
    if (docked === 'corner' && H.state().dock === 'timeline') { const st = STEPS[idx], t = visRect($('#timeline')); list.push(st.clear && t ? st.clear(t) : t); }   // the Analysis page: keep the timeline itself in view
    if (docked === 'chart') document.querySelectorAll('#bsvg .lanebg').forEach(e => { const b = visRect(e), cv = $('#bcanvas').getBoundingClientRect(); if (b) list.push({ left: cv.left, right: cv.right, top: b.top, bottom: b.bottom }); });
    return list.filter(Boolean);
  }
  function place() {
    if (idx < 0 || !card) return;
    const st = STEPS[idx], vw = window.innerWidth, vh = window.innerHeight;
    const docked = (st.target || idx > 0) && idx < STEPS.length - 1 ? dockMode() : null;
    if (pinMode !== docked) { pin = null; manual = null; pinMode = docked; }   // a new page starts from its own home spot
    const pop = visRect(document.querySelector('#bpop.show'));
    let t = null; try { t = st.target ? st.target() : null; } catch (_) { t = null; }
    const r = t ? rectOf(t) : null;
    // width: wide (text beside the animation) only for reading steps under a clear diagram; steps with a
    // task stay narrow so an editor opening beside the diagram does not force a resize
    const cv = docked === 'chart' ? $('#bcanvas').getBoundingClientRect() : null;
    const wide = docked === 'chart' && !st.task && !pop && cv.width >= 680;
    card.classList.toggle('wide', wide);
    card.classList.toggle('hasanim', !!st.anim);
    if (r) {
      const pad = 3;
      ring.style.display = 'block';
      ring.style.left = (r.left - pad) + 'px'; ring.style.top = (r.top - pad) + 'px'; ring.style.width = (r.width + 2 * pad) + 'px'; ring.style.height = (r.height + 2 * pad) + 'px';
      ring.style.borderRadius = (r.radius + pad) + 'px';
    } else ring.style.display = 'none';
    const avoid = avoidRects(r, docked, points(st)), gap = 12;
    let cw = 0, fullH = 0, minH = 0;
    const size = w => {
      cw = w; card.style.width = cw + 'px'; card.style.maxHeight = ''; card.classList.remove('fit');
      fullH = card.offsetHeight;
      const flexH = [...card.querySelectorAll('.tbody, .tanim, .tlearns')].reduce((n, e) => n + e.offsetHeight, 0);
      minH = Math.min(fullH, fullH - flexH + 72);   // at least a few lines of the text stay in view
    };
    // free height below (x, y) before the window edge or anything to avoid
    const room = (x, y) => {
      if (x < 8 || y < 8 || x + cw > vw - 8) return 0;
      let h = vh - 8 - y;
      for (const a of avoid) {
        if (Math.min(x + cw, a.right) - Math.max(x, a.left) <= 0 || a.bottom <= y) continue;
        if (a.top <= y) return 0;
        h = Math.min(h, a.top - 10 - y);
      }
      return h;
    };
    const put = (x, y, hMax) => {
      const h = Math.max(minH, Math.min(fullH, hMax === undefined ? room(x, y) : hMax));
      const fit = h < fullH - 1;
      card.classList.toggle('fit', fit); card.style.maxHeight = fit ? h + 'px' : '';
      card.classList.toggle('dragged', !!manual);
      card.style.left = Math.round(x) + 'px'; card.style.top = Math.round(y) + 'px'; pin = { x, y, w: cw, i: idx };
    };
    const full = wide ? Math.min(st.anim ? 760 : 620, cv.width - 24) : Math.min(420, vw - 16);
    // the same spot (and width) as last time, while it still has room
    const keepW = pin && pin.i === idx && pin.w < full ? pin.w : full;
    size(keepW);
    if (manual && room(manual.x, manual.y) >= minH) { put(manual.x, manual.y); return; }
    if (!docked && !r) { put(Math.max(8, (vw - cw) / 2), Math.max(8, (vh - fullH) / 2), vh - 16); return; }
    // stay put while the whole card fits there; a spot that fits it whole beats a squeezed card in the old spot
    if (pin && room(pin.x, pin.y) >= fullH) { put(pin.x, pin.y); return; }
    const pinFit = pin && room(pin.x, pin.y) >= minH, pinW = cw;
    const spots = () => {
      const c = [];
      if (docked === 'chart') {
        const lanes = [...document.querySelectorAll('#bsvg .lanebg')].map(visRect).filter(Boolean);
        const below = (lanes.length ? Math.max(...lanes.map(l => l.bottom)) : cv.top + 200) + gap;
        c.push([cv.left + 12, below]);
        if (pop) c.push([pop.right + gap, below], [pop.right + gap, pop.top], [pop.left - gap - cw, pop.top], [pop.left - gap - cw, below], [cv.left + 12, pop.bottom + gap]);
        c.push([cv.right - cw - 12, below]);
      } else if (docked === 'corner') {
        c.push([vw - cw - 16, vh - fullH - 40], [8, vh - fullH - 40], [vw - cw - 16, 60], [8, 60]);
      }
      if (r) {
        const cy = Math.min(Math.max(8, r.top), vh - fullH - 8), cx = Math.min(Math.max(8, r.left), vw - cw - 8);
        c.push([r.right + gap, cy], [r.left - gap - cw, cy], [cx, r.bottom + gap], [cx, r.top - gap - fullH]);
      }
      c.push([8, vh - fullH - 36], [vw - cw - 8, vh - fullH - 36], [vw - cw - 8, 60], [8, 60], [vw - cw - 8, 8], [8, 8]);
      return c.map(([x, y]) => [Math.min(Math.max(8, x), vw - cw - 8), Math.min(Math.max(8, y), Math.max(8, vh - minH - 8))]);
    };
    // first spot with room for the whole card, then for a shortened card; then the same with a narrower
    // card; last, the spot that covers the least
    size(full);
    { const whole = spots().find(([x, y]) => room(x, y) >= fullH); if (whole) { put(whole[0], whole[1]); return; } }
    if (pinFit) { size(pinW); put(pin.x, pin.y); return; }
    for (const w of [full, ...[360, 320].filter(n => n < full)]) {
      size(w);
      const ok = spots();
      const pick = ok.find(([x, y]) => room(x, y) >= fullH) || ok.find(([x, y]) => room(x, y) >= minH);
      if (pick) { put(pick[0], pick[1]); return; }
    }
    size(full);
    const ok = spots();
    const over = (x, y) => avoid.reduce((n, a) => n + (pop && a.left === pop.left && a.top === pop.top ? 10 : 1) * Math.max(0, Math.min(x + cw, a.right) - Math.max(x, a.left)) * Math.max(0, Math.min(y + minH, a.bottom) - Math.max(y, a.top)), 0);
    const pick = ok.reduce((b, c) => over(c[0], c[1]) < over(b[0], b[1]) ? c : b, ok[0]);
    put(pick[0], pick[1], vh - 8 - pick[1]);
  }
  function tick() {
    if (idx < 0) return;
    const st = STEPS[idx];
    try { if (st.watch) st.watch(); } catch (e) { console.error(e); }
    if (st.done) {
      const d = safeDone(st);
      if (d !== doneShown) {
        render(); clearTimeout(autoT); autoT = 0;
        if (d && st.auto && idx < STEPS.length - 1) {
          // quick build steps move on by themselves; steps with something to read or watch wait for Next
          const at = idx; card.classList.add('tauto');
          live.textContent = 'Done. The next step opens in a moment.';
          autoT = setTimeout(() => { autoT = 0; if (idx === at && safeDone(STEPS[at])) { if (STEPS[at].after) STEPS[at].after(); go(at + 1, true); } }, AUTO_MS);
        } else if (d) {
          live.textContent = 'Done. Press Next to continue.';
          const n = card.querySelector('.tnext'); if (n && !card.contains(document.activeElement)) n.classList.add('pulse');
        }
      } else if (taskText(st) !== taskShown) render();
    }
    syncTrack();
    place();
    if (coverHint !== coverShown) render();
  }
  function leaveStep() { const st = STEPS[idx]; if (st && st.leave) { try { st.leave(); } catch (e) { console.error(e); } } }
  function go(i, auto) {
    clearTimeout(autoT); autoT = 0; if (card) card.classList.remove('tauto');
    if (idx >= 0 && i !== idx) leaveStep();
    const focusCard = !auto || !document.activeElement || document.activeElement === document.body || (card && card.contains(document.activeElement));
    idx = Math.max(0, Math.min(STEPS.length - 1, i));
    H.store.set('tourStep', idx); H.store.set('tourCtx', { built: !!ctx.built, m: ctx.m || null });
    const st = STEPS[idx];
    try { if (st.enter) st.enter(); } catch (e) { console.error(e); }
    render();
    live.textContent = `Tour step ${idx + 1} of ${STEPS.length}: ${st.title}`;
    requestAnimationFrame(() => { place(); const h = card.querySelector('#tourtitle'); if (h && focusCard) h.focus({ preventScroll: true }); });
  }
  function show() {
    if (!card) build();
    card.classList.add('show'); document.body.classList.add('touring');
    H.store.set('tourSeen', true); H.store.set('tourOpen', true);
    clearInterval(timer); timer = setInterval(tick, 250);
  }
  function open(at) { show(); go(at || 0); }
  // Pick up where the student left off. Steps after the diagram is built need the tour diagram;
  // if it has been replaced since, the tour starts again from the step that opens a fresh one.
  function resume() {
    const at = H.store.get('tourStep', 0) | 0, saved = H.store.get('tourCtx', {}) || {};
    if (H.store.get('tourDone', false) || at <= 0 || at >= STEPS.length) { ctx = {}; manual = null; H.store.set('tourDone', false); open(0); return; }
    ctx = { built: !!saved.built, m: saved.m };
    const proj = H.SB.project(), here = ctx.m && proj.machines.some(m => m.id === ctx.m);
    let step = at;
    if (at > 3 && !here) { ctx = {}; step = 3; H.status('The tour diagram was replaced, so the tour picks up again from a fresh diagram.', 'warn'); }
    show(); go(step);
  }
  function restart() { ctx = {}; manual = null; pin = null; H.store.set('tourDone', false); go(0); }
  function finish() {
    H.store.set('tourDone', true); H.store.set('tourStep', 0);
    close();
    H.status('Tour complete. The Tour button in the top bar starts it again.', 'good');
  }
  function close() {
    leaveStep(); hidePoints(); coverHint = false;
    idx = -1; clearInterval(timer); stopAnim(); clearTimeout(autoT); autoT = 0;
    H.store.set('tourOpen', false);
    if (card) card.classList.remove('show');
    if (ring) ring.style.display = 'none';
    document.body.classList.remove('touring');
    const b = $('#tourbtn'); if (b) b.focus();
  }
  T.mount = hooks => { H = hooks; };
  T.open = open;
  T.resume = resume;
  T.restart = restart;
  // after a reload: reopen a tour that was open, at the same step
  T.boot = () => { if (!H.store.get('tourSeen', false)) open(0); else if (H.store.get('tourOpen', false)) resume(); };
  T.close = close;
  T.active = () => idx >= 0;
  T.step = () => idx;
  T.count = () => STEPS.length;
})();
