# ME2110 Logic Sandbox

A browser tool that runs ME2110 Teensy 4.1 sketches on a virtual driver board. It models the [me2110 library](https://github.com/me2110/me2110) v1.2.0, so code logic can be tested and fixed before anything is wired. With library v1.2.0 it also shows a real Teensy running live over USB. When the code passes here and the robot still misbehaves, the problem is in the hardware.

To build a program without typing code, on a timeline or as state machines, use the [ME2110 State Builder](https://me2110.github.io/me2110-state-builder/). Its **Open in Logic Sandbox** button sends the sketch here.

Current version: **v0.6 preview**. See [docs/CHANGELOG.md](docs/CHANGELOG.md).

## Use it

Open [me2110.martinjacobson.com/logic-sandbox](https://me2110.martinjacobson.com/logic-sandbox/) in a current web browser. The old address `dist/logic-sandbox.html` still works. The old `me2110.github.io/me2110-logic-sandbox/` address now opens the ME2110 landing page.

To run it offline, download [logic-sandbox/index.html](logic-sandbox/index.html) (open the file, then the download button). It is one self-contained file.

The **?** button in the top bar explains every part of the screen. The guided tours live in the State Builder. The **Learn** button opens the library reference and the mechatronics concepts, each with a live demo.

## What it does

- **Code page:** paste or write a sketch, with autocomplete and coverage marks for the lines that ran. A sketch made in the State Builder can go back there with **Open in the State Builder**.
- **Quick Match:** simulate a full 40 s match in under a second. The Analysis page opens on the timeline, which shows every input, output and state change. Clicking any change highlights the line of code that caused it.
- **Findings:** compile errors with suggestions, common logic mistakes, lines that never ran, and code the Arduino IDE will refuse to compile.
- **Stress tests:** the same sketch under bad conditions, such as contact bounce, a track dropout, an unplugged range sensor and a second match without a reset.
- **Live mode:** run in real time and flip switches, move sliders and open the track by hand.
- **Report figure:** preview and save the Analysis timeline of a run as a landscape 8.5 x 11 in page for a report, with the rows and time range on screen. It reads in black and white.
- **Hardware:** with library v1.2.0 and `robot.telemetry(true)`, watch a real Teensy on the same board and timeline (Chrome or Edge). State Builder sketches include the telemetry lines.
- **Accessibility:** built to WCAG 2.1 AA with full keyboard use, screen reader labels and a text table of the timeline. See [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md).

## Site layout

This repository is served at [me2110.martinjacobson.com](https://me2110.martinjacobson.com/) (see `CNAME`).

| Path | Contents |
|---|---|
| `index.html` | ME2110 landing page. Hand-edited. The build never writes it |
| `logic-sandbox/` | The Logic Sandbox app |
| `manual/` | ME2110 Teensy Mechatronics Manual (PDF) |
| `thumbs/` | Landing page card pictures |

Never rename or move a published path. Canvas pages link to them.

## Limits

- Tests code logic only. Wiring, power and sensor faults are not simulated.
- One pass through loop() takes at least 1 ms in the simulator.
- Not supported: pointers, references, structs and classes, and libraries other than me2110.

## Build from source

Requires Node.js 18 or later. No packages to install.

```
node build.js     # writes logic-sandbox/index.html and dist/logic-sandbox.html (the same file)
npm test          # compiler, Learn and Arduino IDE checks, Learn sync with the State Builder
npm run report    # findings and stress results for every example sketch
```

| Path | Contents |
|---|---|
| `src/compiler.js` | C++ subset to JavaScript, diagnostics, did-you-mean |
| `src/runtime.js` | Virtual clock, Arduino and Teensy API, me2110 v1.2.0 model, noise, contact bounce, input scripts |
| `src/checks.js` | Static checks, runtime findings, stress tests, Arduino IDE prototype check |
| `src/board.js` | Driver board drawing |
| `src/autocomplete.js` | Autocomplete, parameter hints, auto-indent |
| `src/learn.js`, `src/learn_lib.js`, `src/learn_concepts.js` | Learn window, library reference, mechatronics concepts. The same files as in the State Builder: `tests/test_learn_sync.js` fails when they drift |
| `src/telemetry.js` | Web Serial link and telemetry protocol for a real Teensy |
| `src/app.js` | Pages, editor, board window, timeline, Analysis page, Live mode, hardware view |
| `src/template.html` | Page, styles and help text |
| `examples/` | Demo sketches. `examples/kit/` holds the ME2110 kit test sketches |
| `tests/` | Headless tests run by `npm test` |

## License

MIT. See [LICENSE](LICENSE).
