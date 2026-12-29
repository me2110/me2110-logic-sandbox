# Working in this repo

- Served at `https://me2110.martinjacobson.com/me2110-logic-sandbox/` through the org site repo `me2110/me2110.github.io`, which owns the custom domain. Never add a `CNAME` file or a custom domain to this repo: every ME2110 tool must stay on that one origin, because the State Builder and Logic Sandbox hand sketches to each other through shared browser storage. Link the other tools at `https://me2110.martinjacobson.com/<repo>/`, never `me2110.github.io`.
- `pneumatics/` holds the pneumatic circuit assembly page and its sources, served at `/me2110-logic-sandbox/pneumatics/`. The landing page and the online manual link to it. It loads `src/pneumatics3d.js`, which `node pneumatics/build.js` writes.
