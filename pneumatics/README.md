# Pneumatic circuit model

Sources for `src/pneumatics3d.js`, the 3D viewer used on the Learn pages here, in the Mechatronics Trainer (me2110-tasks) and in the online manual.

| File | Holds |
|---|---|
| `parts_pneu.py` | CadQuery model of the fittings, rings, tape, gauge, valve, tank and tubing |
| `export_pneu.py` | Tessellates the parts into `parts.json` and STEP files. The cylinder and tank clip meshes come from the kit SolidWorks files, which are not in this repo |
| `clash_pneu.py` | Interference check of the seated joints |
| `views.js` | Parts table with bill of materials numbers, every step, its text and the condition check |
| `viewer.js` | WebGL 2 renderer and controls, no libraries |
| `build.js` | `node pneumatics/build.js` rebuilds `src/pneumatics3d.js` |

After a change: rebuild, copy `src/pneumatics3d.js` to me2110-tasks, then rebuild both apps.

The 3V210-08 valve and the NPT fitting are representative shapes. Threads are drawn as rings, and the valve thread gap is drawn oversize so the tape shows in a section.
