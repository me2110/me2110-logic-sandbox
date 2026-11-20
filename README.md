# ME2110 Logic Sandbox v0.1

Released November 19, 2026. Browser tool that runs ME2110 Arduino/Teensy sketches on a virtual driver board
(me2110 library v1.1.0 behavior) to separate code-logic problems from hardware problems.

## Build
    node build.js        # writes dist/logic-sandbox.html (single self-contained file)

## Layout
- src/compiler.js      C++ subset to JavaScript (generators with virtual-time hooks), diagnostics, did-you-mean
- src/runtime.js       Virtual clock, Arduino/Teensy API, me2110 v1.1.0 model, noise, contact bounce, input scripts
- src/checks.js        Static checks, runtime findings, stress tests
- src/board.js         Driver board drawing (Mechatronics Manual Fig. 2 and Fig. 31)
- src/autocomplete.js  Autocomplete, parameter hints, auto-indent
- src/app.js           UI: editor, timeline, inputs, script, variables, Live mode
- src/template.html    Page, styles (Material Design 3, GT colors), help text
- examples/            Demo sketches; examples/kit/ holds the ME2110 kit test sketches

## v0.1 contents
- Quick Match (40 s match in under a second) and Live mode with Start Live Match
- Virtual board with manual LED positions and simulator-only indicators
- Timeline with click-to-line attribution, sensor reads, plotted variables
- Findings: compile errors with did-you-mean, syntax hints, logic-mistake warnings, coverage
- Seven stress tests based on competition conditions
- Input scripts (timed and output-triggered), sensor noise and contact bounce on by default
- Arduino IDE dark editor with autocomplete, parameter hints and auto-indent

## Known limits
- Tests code logic only; wiring, power and sensor faults are not simulated
- Simulator resolution: one loop() pass takes at least 1 ms
- Not supported: pointers, references, structs/classes, libraries other than me2110
- Bench checks still pending: LIDAR out-of-range value (8190) and setup() start delay (~0.3 s)
