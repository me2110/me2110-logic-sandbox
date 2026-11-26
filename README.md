# ME2110 Logic Sandbox v0.2

Released November 25, 2026. Browser tool that runs ME2110 Arduino/Teensy sketches on a virtual driver board
(me2110 library v1.1.0 behavior) to separate code-logic problems from hardware problems. v0.2 adds the
State Builder, a state-diagram editor that generates plain C++ for the same simulator.

## Build
    node build.js        # writes dist/logic-sandbox.html (single self-contained file)
    node test_builder.js # generates, compiles and simulates every State Builder example

## Layout
- src/compiler.js      C++ subset to JavaScript (generators with virtual-time hooks), diagnostics, did-you-mean
- src/runtime.js       Virtual clock, Arduino/Teensy API, me2110 v1.1.0 model, noise, contact bounce, input scripts
- src/checks.js        Static checks, runtime findings, stress tests
- src/board.js         Driver board drawing and the stage layout for on-board input controls
- src/autocomplete.js  Autocomplete, parameter hints, auto-indent
- src/buildergen.js    State Builder model, validation, examples and C++ code generation
- src/builder.js       State Builder diagram editor
- src/app.js           UI: tabs, editor, floating board window, timeline, dock, Live mode
- src/template.html    Page, styles (Roboto Flex, GT colors), help text
- examples/            Demo sketches; examples/kit/ holds the ME2110 kit test sketches

## v0.2 contents
- State Builder tab: parallel state machines in lanes, ANY_STATE arrows, timed and held conditions,
  sensor smoothing, variables, one-click conditions and actions in a pop-up editor
- Generated code is plain C++ (enum, switch/case, millis()) and always visible in the Generated code tab
- The diagram travels inside the sketch as a comment block; diagrams also save and open as .json files
- Run marks on the diagram: active state and time in state, states never entered, lines that never ran
- Both tabs share Quick Match, stress tests and Live mode, with separate results, findings and scripts per tab
- App layout: one-screen workspace with a resizable, collapsible results dock and a status bar
- Floating driver board window: move, resize, minimize; switches, sensors and track controls sit at their connectors
- STATE readout on the board during Live mode (up to five machines)
- Five State Builder examples, ending with a four-machine competition-style robot

## Known limits
- Tests code logic only; wiring, power and sensor faults are not simulated
- Simulator resolution: one loop() pass takes at least 1 ms
- Not supported: pointers, references, structs/classes, libraries other than me2110
- The State Builder does not convert hand-written code into diagrams
- Bench checks still pending: LIDAR out-of-range value (8190), setup() start delay (~0.3 s),
  Teensyduino compile of library v1.1.0
