# Changelog

## v0.3 preview (December 2026)

### Learn
- Learn window with a reference for every me2110 function and a set of mechatronics concepts: the loop, timing with millis(), state machines, parallel machines, edge detection, debouncing, smoothing, hysteresis and timeouts.
- Each entry has a live demo, example code that opens in the Code tab, and State Builder patterns where they apply.

### State Builder
- Generated code sets every output on every pass through loop(), so competition mode can stop outputs the moment the track opens.
- State declarations come first in the generated sketch. The Arduino IDE places its automatic function prototypes above the first function, and the earlier order failed to compile there.

### Checks
- New error finding: code the Arduino IDE will not compile because a function uses an enum, struct or class declared below the first function.

### Accessibility
- WCAG 2.1 AA pass on the default interface: keyboard use throughout, screen reader names and live status, timeline as a text table, contrast, reflow at 320 px. See [ACCESSIBILITY.md](ACCESSIBILITY.md).
- Motor indicators follow the system reduced-motion setting, with a Spin option in the board menu.

### Interface
- The driver board scales cleanly. Below 700 px wide the controls move to a panel under the board. On phones the board starts minimized at the bottom of the screen.
- Timeline scrollbar, plus sideways trackpad swipe and Shift + wheel to scroll through time.
- Smooth dragging and closing of windows on tablets.
- Copy buttons show a brief "Copied" confirmation.

## v0.2 (November 25, 2026)
- State Builder tab: parallel state machines in lanes, ANY_STATE arrows, timed and held conditions, sensor smoothing, variables.
- Generated code is plain C++ and always visible. The diagram travels inside the sketch as a comment block and also saves as a .json file.
- Run marks on the diagram: active state, time in state, states never entered.
- Floating driver board window with controls at their connectors, results dock, status bar.
- Five State Builder examples, ending with a four-machine robot.

## v0.1 (November 19, 2026)
- Quick Match and Live mode on a virtual driver board.
- Timeline with click-to-line attribution, sensor reads and plotted variables.
- Findings: compile errors with did-you-mean, logic-mistake warnings, coverage.
- Stress tests, input scripts, sensor noise and contact bounce.
- Arduino IDE style editor with autocomplete, parameter hints and auto-indent.
