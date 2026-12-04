# ME2110 Logic Sandbox

A browser tool that runs ME2110 Teensy 4.1 sketches on a virtual driver board. It models the [me2110 library](https://github.com/jacobsoninstruments-sketch/me2110) v1.2.0, so code logic can be tested and fixed before anything is wired. With library v1.2.0 it also shows a real Teensy running live over USB. When the code passes here and the robot still misbehaves, the problem is in the hardware.

Current version: **v0.5 preview**. See [docs/CHANGELOG.md](docs/CHANGELOG.md).

## Use it

1. Download [dist/logic-sandbox.html](dist/logic-sandbox.html) (open the file, then the download button).
2. Open it in a current web browser. It is one self-contained file and runs offline.

The guided **Tour** starts on first launch and walks through a small robot from inputs to code. The **?** button in the top bar explains every part of the screen. The **Learn** button opens the library reference and the mechatronics concepts, each with a live demo.

## What it does

- **State Builder page:** draw parallel state machines and get plain C++ (enum, switch/case, millis()) for the Arduino IDE. The diagram travels inside the sketch, so pasting the sketch back reopens it.
- **Code page:** paste or write a sketch, with autocomplete and coverage marks for the lines that ran.
- **Quick Match:** simulate a full 40 s match in under a second. The Analysis page opens on the timeline, which shows every input, output and state change. Clicking any change highlights the line of code that caused it.
- **Findings:** compile errors with suggestions, common logic mistakes, lines that never ran, and code the Arduino IDE will refuse to compile.
- **Stress tests:** the same sketch under bad conditions, such as contact bounce, a track dropout, an unplugged range sensor and a second match without a reset.
- **Live mode:** run in real time and flip switches, move sliders and open the track by hand.
- **Hardware:** with library v1.2.0 and `robot.telemetry(true)`, watch a real Teensy on the same board, timeline and diagram (Chrome or Edge).
- **Accessibility:** built to WCAG 2.1 AA with full keyboard use, screen reader labels and a text table of the timeline. See [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md).

## Limits

- Tests code logic only. Wiring, power and sensor faults are not simulated.
- One pass through loop() takes at least 1 ms in the simulator.
- Not supported: pointers, references, structs and classes, and libraries other than me2110.
- The State Builder does not convert hand-written code into diagrams.

## Build from source

Requires Node.js 18 or later. No packages to install.

```
node build.js     # writes dist/logic-sandbox.html
npm test          # compiler, State Builder, Learn and Arduino IDE checks
npm run report    # findings and stress results for every example sketch
```

| Path | Contents |
|---|---|
| `src/compiler.js` | C++ subset to JavaScript, diagnostics, did-you-mean |
| `src/runtime.js` | Virtual clock, Arduino and Teensy API, me2110 v1.2.0 model, noise, contact bounce, input scripts |
| `src/checks.js` | Static checks, runtime findings, stress tests, Arduino IDE prototype check |
| `src/board.js` | Driver board drawing |
| `src/autocomplete.js` | Autocomplete, parameter hints, auto-indent |
| `src/buildergen.js` | State Builder model, validation, examples and C++ generation |
| `src/builder.js` | State Builder diagram editor |
| `src/learn.js`, `src/learn_lib.js`, `src/learn_concepts.js` | Learn window, library reference, mechatronics concepts |
| `src/tour.js` | Guided tour |
| `src/telemetry.js` | Web Serial link and telemetry protocol for a real Teensy |
| `src/app.js` | Pages, editor, board window, timeline, Analysis page, Live mode, hardware view |
| `src/template.html` | Page, styles and help text |
| `examples/` | Demo sketches. `examples/kit/` holds the ME2110 kit test sketches |
| `tests/` | Headless tests run by `npm test` |

## License

MIT. See [LICENSE](LICENSE).
