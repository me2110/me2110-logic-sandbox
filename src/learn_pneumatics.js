// Pneumatics: assembly, sealing and leak checks, shown on the 3D kit model (src/pneumatics3d.js).
// Kept apart from learn_concepts.js, which stays identical in the Logic Sandbox and the State Builder.
const L = window.SandboxLearn, add = e => L.con.push(e);
const view = views => box => { const v = window.Pneumatics3D.mount(box, { views }); return { stop() { v.destroy(); } }; };

add({
  id: 'pneu-circuit', group: 'Pneumatics', title: 'The pneumatic circuit', keys: 'pneumatic air tank valve cylinder gauge tee tube exploded view bill of materials bom parts pressure exhaust',
  sum: 'Stored air moves from the tank through a tee to two valves, and each valve drives one cylinder. Follow the air, then take the circuit apart to see every part.',
  demoTitle: '3D model', demoHint: 'Drag to turn, pinch or + to zoom', demo: view(['circuit', 'exploded']),
  how: [
    'Each valve has three ports. With the output off, port P is closed and port A is open to port R, so the cylinder vents and its spring holds the rod in. With the output on, P connects to A and the rod extends.',
    'One digital output runs one valve. [[digital|robot.digital(1, 1)]] turns on DO1 and extends the cylinder on that valve, and [[digital|robot.digital(1, 0)]] vents it.',
    'The tank is the only supply during a run. Every stroke and every leak draws from it, so the force falls with each stroke.',
  ],
  watch: ['Fill to 100 psi. The course sets no tank pressure limit. Above 100 psi, the team accepts a risk that a fitting fails, although no such failure is known in the course.', 'Leave port R open on both valves. A plug there traps air, and the rod stays out.', 'Pull the 4 mm pump tube out of the one-way fitting before disconnecting the pump.', 'A needle valve slows a cylinder, but it is risky: it vents air to create the proportional drop in pressure, so the tank empties sooner.'],
  see: ['pneu-seal', 'pneu-check', 'digital', 'competitionMode'],
});

add({
  id: 'pneu-seal', group: 'Pneumatics', title: 'Sealing and assembly', keys: 'leak seal sealing ring gasket face seal tape ptfe teflon bsp bspp g1/4 g1/8 npt thread fitting assembly torque wrench push-in tube',
  sum: 'The kit uses two kinds of thread, and they seal in different ways. G threads seal on a ring and never take tape. NPT threads take tape and have no ring.',
  demoTitle: 'Assembly steps', demoHint: 'Press Next to follow the order', demo: view(['seal', 'gauge', 'outlet', 'cylinder', 'valve', 'tube']),
  how: [
    'A G (BSPP) thread is parallel. It only pulls the fitting down, and the ring between the shoulder and the port face makes the seal. Tape on this thread holds the ring off the face and causes the leak it was meant to stop.',
    'An NPT thread is tapered. It wedges tighter as it turns, and tape fills the spiral gap that remains. In this circuit only the valve ports are NPT.',
  ],
  table: { head: ['Joint', 'Thread', 'Seal', 'Tighten'], rows: [
    ['Adapter to tank', 'G1/4', 'OK-1/4 ring', '11 N·m, 17 mm wrench'],
    ['Distributor to adapter', 'G1/8', 'Its own ring', 'Until the ring closes, side ports up and down'],
    ['Gauge to distributor', 'G1/8', 'OL-1/8 ring', '6 N·m, 14 mm wrench on the hex'],
    ['One-way fitting to distributor', 'G1/8', 'Built into the fitting', '5.4 N·m, 13 mm wrench'],
    ['6 mm fitting to adapter or cylinder', 'G1/8', 'Its own ring', '5.4 N·m, 13 mm wrench'],
    ['6 mm fitting to valve P or A', '1/4 NPT', '2 to 3 turns of tape', '1.5 to 2 turns past finger tight, 14 mm wrench'],
    ['Tube to any push-in fitting', 'None', 'Rubber seal in the fitting', 'Push in 17 mm, then tug'],
  ] },
  watch: ['Remove old tape from every G thread and port before assembly. One shred under a ring is enough to leak.', 'Start every thread by hand. A thread that binds in the first turns is crossed.', 'To align a part, only tighten. Backing off opens a ring and breaks a tape seal.', 'An older gauge with a tapered stem has no ring and needs tape. Check the stem first.'],
  see: ['pneu-circuit', 'pneu-check'],
});

add({
  id: 'pneu-check', group: 'Pneumatics', title: 'Condition and leak checks', keys: 'leak check hold test soapy water bubbles pressure drop inspect worn ring condition repair troubleshooting',
  sum: 'Inspect each part before assembly, then prove the finished circuit holds pressure before mounting it.',
  demoTitle: 'Checks', demoHint: 'Six parts to judge, then the leak check', demo: view(['check', 'leak']),
  how: ['The hold test separates a leak from normal cooling. Pumping heats the air, so the reading falls slightly in the first two minutes in a sealed tank. After that, a steady fall is a leak.', 'Work from the tank toward the cylinders. A joint above a valve holds pressure only while that valve is on, so test it with the output on.'],
  steps: ['Inspect every ring, thread and tube end.', 'Fill to 100 psi with both valves off and pull out the pump tube.', 'Wait 2 minutes, read the gauge, wait 10 more minutes and read it again. A drop under 5 psi passes.', 'If it fails, brush soapy water on one joint at a time and watch for bubbles.', 'Release the pressure, repair the joint and repeat the test.', 'Turn each output on and check port A and the cylinder fitting.'],
  watch: ['Wear safety glasses and point the rods away from people.', 'Never tighten or open a joint under pressure.', 'Keep soapy water off the valve coils, the wiring and the driver board.'],
  see: ['pneu-seal', 'pneu-circuit'],
});
