# Pneumatic circuit model

Sources for `src/pneumatics3d.js`, the 3D viewer used on the Learn pages here, in the Mechatronics Trainer (me2110-tasks) and in the online manual.

The page is served at https://me2110.martinjacobson.com/me2110-logic-sandbox/pneumatics/. The ME2110 landing page and the online manual link to it, so keep this path.

| File | Holds |
|---|---|
| `index.html` | The standalone page. Loads `../src/pneumatics3d.js` |
| `parts_pneu.py` | CadQuery model of the fittings, rings, tape, gauge, valve, tank and tubing |
| `export_pneu.py` | Tessellates the parts into `parts.json` and STEP files. The cylinder and tank clip meshes come from the kit SolidWorks files, which are not in this repo |
| `outlines.py` | Run after the export. Keeps outlines only where surfaces meet at more than 28 degrees, the rule Mechanical concepts uses, so tangent edges get no line |
| `clash_pneu.py` | Interference check of the seated joints |
| `views.js` | Parts table with bill of materials numbers, every step, its text and the condition check |
| `check_bends.js` | Fails if any tube in any step bends tighter than 1 in (25.4 mm) at the inside of the bend. `npm test` runs it |
| `viewer.js` | WebGL 2 renderer and controls, no libraries. The finish (`FS`, `FIN`, `LAMP`) uses the numbers of the studio engine that Mechanical concepts also uses, so change them together |
| `build.js` | `node pneumatics/build.js` rebuilds `src/pneumatics3d.js` |

After a change: rebuild, copy `src/pneumatics3d.js` to me2110-tasks, then rebuild both apps.

The 3V210-08 valve, its spool and the NPT fitting are representative shapes. Port functions come from the valve literature (P in, A out, R exhaust). The position of P and R along the body still needs a check against a kit valve. Threads are drawn as rings, and the valve thread gap is drawn oversize so the tape shows in a section.
