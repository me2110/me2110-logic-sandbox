# Changelog

## v0.6 preview (December 2026)

### Pneumatics in Learn
- Three new Concepts pages on an interactive 3D model of the kit: **The pneumatic circuit** (air path and an exploded view with bill of materials numbers), **Sealing and assembly** (animated steps for every joint) and **Condition and leak checks** (six parts to judge, a hold test and a soap test).
- G (BSPP) threads seal on a ring and take no tape. The 1/4 NPT valve ports take tape and have no ring.
- The Valve view has an animated cutaway of the air flow. It cycles between output on (P to A) and output off (A to R, vented at port 3).
- The 3D model has the reflective finish and dark part outlines used on Mechanical concepts. Labels, section cuts and tubing colors are unchanged.
- Tubing in the 3D model keeps a 1 in minimum bend radius, like the real tubing. When zoomed in, labels for parts outside the view are hidden.
- Tank pressure: the text states that the course sets no limit, and that a fitting can fail above 100 psi.
- The model sources are in `pneumatics/`. The app grows by about 0.9 MB and still runs offline from one file.

### Simulator follows library v1.3.0 inputs
- The LIDAR kit test sketch matches the library example again: it now prints "The #3 Power Switch" in its wiring messages.
- **Switches.** With `debounceInputs()` set, the simulator filters every switch once per millisecond, as the library's timer does. A closure longer than the window that starts and ends between two `readButton()` calls is reported once. The report lasts one debounce window, so a second read of the same switch in one pass of `loop()` does not miss it. A closure shorter than the window is ignored. A closure while the sketch is not reading that switch is not reported later.
- **Range sensors.** `readUltrasonic()` and `readLIDAR()` return the latest finished measurement without holding up `loop()`. A sketch that reads either sensor on every pass now runs near 1000 passes per second, and the "loop() slowed" finding no longer appears for sensor reads.
- **New finding:** a range sensor read more than once in one pass of `loop()` returns the same measurement each time. The finding names the line and says how to average instead.
- **`robot.ultrasonicReady()` and `robot.lidarReady()`.** Each returns true once for every new measurement, a missed echo or failed read included, so a sketch can average or count misses without repeats. A check made in two places in one pass of `loop()` is a finding, because the second one returns false. Needs library v1.3.0 on the Teensy.
- Learn pages for `debounceInputs()`, `readUltrasonic()`, `readLIDAR()`, How loop() runs, and Smoothing are updated to match. New Learn page for the two checks.
- Learn pages for `watch()` and `telemetry()`: library v1.3.0 sends a watched number at most every 20 ms, with its latest value always following, and sends every change of a bool or enum. An output commanded from an interrupt is reported on the next library call from `loop()`. The `doEncoder()` page says to keep range sensor reads out of interrupt handlers.

### Robustness (December 9, 2026)
- **Names Arduino already uses are refused.** Declaring `int index`, `int PI`, `int class`, a function named `round`, an enum member named `LOW` and similar is a compile error in the sandbox, with a message that says to rename it. Before, these simulated cleanly and failed in the Arduino IDE with a message that did not name the cause. Local variables that only hide a core function (`int index` inside a function) are legal C++ and stay allowed.
- **`competitionMode(true)` called again while it is on** is a finding that names the line. The simulator follows library v1.3.0, which ignores the repeat. Older library versions kept every output off when it was called in `loop()`.

### Open SD card logs
- **Open SD log** on the Hardware tab opens a `RUN_nnnn.TXT` file from a Teensy's SD card (me2110 library v1.3.0) and shows it on the timeline, board and Variables panel exactly as a USB recording. It also opens files from **Save raw data**. Works in any browser, no Teensy needed.
- The end of the data is found automatically after a power cut: a line cut short is dropped, and the card's unused space is ignored.
- The Hardware tab shows the logger's own measurements for the file: longest card write, buffer overruns and longest gap between library calls.
- A file holding more than one power-up (raw data files only) opens the longest one.

### Stress tests
- **Track dropout mid-match** now runs two dropouts at 15 s: 50 ms (a loose banana plug), then 0.5 s (a robot bumped off the track for a moment). The result names the shortest one that changed the sequence. A sketch that resets on a 0.5 s opening is told so directly.
- **Bump before the match** shorts the plugs 10 s before activation, then 0.5 s before. The second catches a sketch that takes a short just before the start as the start of the match.
- Hardware view: a sketch from the State Builder that rides through track dropouts gets a note that its machines can stay in their match states briefly after the Track row shows open.

### Export a run for a report
- **Report figure** above the Analysis timeline previews and saves the run as a landscape 11 x 8.5 in SVG page: the rows on screen (including plotted variables and states) over the time range on screen, with time counted from the match start, and a key. **Crop to the figure** (on by default) trims the empty page around it. The Hardware tab has its own **Report figure** for the whole recording from a Teensy. Patterns and line styles back up the colors for black and white prints.

### Address
- The sandbox now opens at [me2110.martinjacobson.com/me2110-logic-sandbox](https://me2110.martinjacobson.com/me2110-logic-sandbox/), from `index.html`. `dist/logic-sandbox.html` stays as a copy so old links keep working.

### The State Builder moved to its own app
- The State Builder page, its guided tour and the Program switch are gone. The [ME2110 State Builder](https://me2110.martinjacobson.com/me2110-state-builder/) now holds them, with a new Timeline mode for beginners. Its diagrams, examples and tours carry on there.
- A **State Builder** link in the top bar opens it in a new tab.
- A sketch sent with **Open in Logic Sandbox** in the State Builder opens on the Code page, ready for Quick Match. **Restore previous** brings back the sketch it replaced.
- A sketch made in the State Builder shows a banner: **Open in the State Builder** sends it back there to edit its timeline or diagram.
- Learn: State Builder patterns open in the State Builder app.
- Hardware: enum state names come from the sketch on the Code page, or from names typed or pasted in the Hardware tab.
- The input script is stored on its own. A script saved with a v0.5 State Builder project carries over once.

## v0.5 preview (December 2026)

### Board drawing labels
- Connector numbers match the Mechatronics Manual, Fig. 2: track input **#1**, one 12 V input **#2**. Switch **#5** reads NOT USED: it is disconnected on current boards. The second 12 V block and the old #0 label from the earlier board mapping are gone.

### State Builder: switch edges
- Switch and Track conditions add **just closed (rising edge)** and **just opened (falling edge)**. Each is true for one pass of loop(), the moment the switch changes, so holding a switch closed fires once. The generated code keeps the previous reading (`button2Before`) and starts it from the current reading in `setup()`, so a switch already closed at power on is not a change.

### Hardware: a real Teensy, live
- Hardware tab on the Analysis page. With me2110 library v1.2.0 and `robot.telemetry(true)`, a running Teensy streams over USB (Web Serial, Chrome or Edge): commanded outputs, the competition gate, the track, the inputs the sketch read, the encoder, and variables named with `robot.watch()`.
- The board, timeline, Serial Monitor, Variables panel and State Builder diagram follow the real robot. Enum states show by name from the sketch on the page, or from names typed or pasted in the Hardware tab.
- Connection health: build time of the running sketch, frames per second, dropped frames and a warning when loop() is blocked.
- State Builder setting **Telemetry** adds the telemetry and watch lines to the generated code.
- Learn entries for `telemetry()` and `watch()`.
- Save raw data on the Hardware tab downloads the last few minutes of frames and text from the Teensy, for bug reports.
- With a Teensy connected, the board is read-only: switches and sliders show what the sketch read, sensors the sketch never reads say not read, and the board header shows the time between library calls instead of a loop rate. Back to simulator runs a Quick Match; Show live data returns to the Teensy.

### Analysis page
- The Simulation page is now **Analysis**. Findings and Stress tests sit under the timeline instead of on their own tabs.
- Quick Match and Stress tests open the Analysis page on the timeline. A run that stops on an error stays on the editor page, where the error line is marked.
- The **Simulate** switch moved from the top bar to the Analysis page and the board window.

### Guided tour
- 21 steps from inputs and outputs to the same program as code. Live mode steps for the track circuit, gold arrows at the control each step needs, a blinking + handle and a gold X for drawing arrows, and animations in the cards.
- The tour resumes where it was left, with a Restart option. The card stays clear of the editors and the timeline.

### LIDAR
- The simulated LIDAR works to 1000 mm. Past 1000 mm, or with No reflection set, a read returns 8190, which the sandbox treats as no reflection, the LIDAR version of no echo. The board slider stops at 1000 mm. The timeline row auto-scales like the other rows, with values above 1000 mm clipped to its top edge so 8190 cannot stretch the scale.
- State Builder code skips 8190 the same way it skips -1: in conditions (`lidar >= 0 && lidar < 8190 && ...`) and in the moving average.
- The readLIDAR() Learn page describes the 1000 mm range and 8190.

### Fixes
- The first click after typing a state name in the State Builder no longer gets lost.
- A state's screen reader name no longer goes stale when its timer label clears.
- After Live mode stops, the run summary reads Live run, not Match complete.
- The settings gear icon is centered.
- Hardware: the board's match clock no longer flickers to match over while the track is closed, and the timeline draws a match end marker only once the track opens.
- Hardware: the connection no longer starts a new session every 4 s while data is flowing. A retry timer kept asking the Teensy for its hello line, and each answer reset the timeline.

## v0.4 preview (December 2026)
- State Builder is the first page. Pages: State Builder, Code and Simulation, with a switch that picks which program runs.
- Copy for Arduino IDE on the Code page.
- Guided tour, first version.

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
