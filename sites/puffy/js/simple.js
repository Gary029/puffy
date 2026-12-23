import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { COLOR } from "./studio.js";

// A simple machine put together from ready-made parts. A manual names the parts; nobody measured them, so it is not to scale.
const SIZE = { tall: { w: 1.6, h: 2.0 }, box: { w: 1.7, h: 1.35 }, flat: { w: 2.0, h: 0.85 } };
const DEPTH = 0.62; const AWAY = [-0.6, 0, 1.75]; const BACK = [0.4, 0, -1.9];

/** Each shape stands around its own middle and fits in a box about 0.5 wide. `s` is the studio with the modelling tools. */
const SHAPES = {
  pump: (s) => [...[-0.13, 0.13].flatMap((x) => [s.cylinder(0.1, 0.4, s.steel(), x, 0.04, 0, 0.03), ...[0, 1, 2].map((i) => s.cylinder(0.128, 0.022, s.steel(), x, 0.06 + i * 0.05, 0, 0.007)), s.cylinder(0.11, 0.05, s.rubber(), x, 0.25, 0, 0.02)]), s.mesh(new RoundedBoxGeometry(0.5, 0.14, 0.28, 4, 0.04), s.mat(COLOR.teal), 0, -0.2, 0)],
  motor: (s) => { const body = s.cylinder(0.17, 0.4, s.mat(COLOR.rubber, { metalness: 0.5, roughness: 0.4 }), 0, 0, 0, 0.05); const shaft = s.cylinder(0.03, 0.54, s.steel(), 0, 0, 0); body.rotation.z = shaft.rotation.z = Math.PI / 2; return [body, shaft, ...[-0.1, 0, 0.1].map((x) => { const r = s.cylinder(0.178, 0.02, s.steel(), x, 0, 0, 0.006); r.rotation.z = Math.PI / 2; return r; }), s.mesh(new RoundedBoxGeometry(0.34, 0.07, 0.24, 3, 0.02), s.steel(), 0, -0.2, 0)]; },
  fan: (s) => [s.mesh(new THREE.TorusGeometry(0.23, 0.028, 12, 48), s.rubber()), s.mesh(new THREE.SphereGeometry(0.055, 20, 14), s.rubber()), ...[0, 1, 2, 3, 4].map((i) => { const a = (i / 5) * Math.PI * 2; const m = s.mesh(new RoundedBoxGeometry(0.09, 0.16, 0.014, 3, 0.006), s.mat(COLOR.teal), Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0); m.rotation.set(0, 0.45, -a); return m; })],
  filter: (s) => [s.cylinder(0.17, 0.2, s.mat("#f7fbfa", { transparent: true, opacity: 0.55, roughness: 0.1 }), 0, 0, 0, 0.05), s.cylinder(0.145, 0.05, s.mat(COLOR.foam, { roughness: 1, clearcoat: 0 }), 0, 0, 0), ...[-1, 1].map((k) => s.cylinder(0.045, 0.14, s.mat("#f7fbfa"), 0, k * 0.16, 0))],
  tank: (s) => [s.cylinder(0.17, 0.62, s.mat(COLOR.bed, { roughness: 0.25, clearcoat: 0.9 }), 0, 0, 0, 0.07), s.cylinder(0.06, 0.1, s.mat(COLOR.copper, { metalness: 0.85, roughness: 0.25 }), 0, 0.34, 0)],
  jar: (s) => [s.cylinder(0.25, 0.62, s.mat("#dff5f0", { transparent: true, opacity: 0.4, roughness: 0.05, clearcoat: 1 }), 0, 0, 0, 0.06), s.cylinder(0.225, 0.16, s.mat("#c9a26b", { transparent: true, opacity: 0.75, roughness: 0.2 }), 0, -0.2, 0, 0.04), s.cylinder(0.27, 0.09, s.mat(COLOR.teal), 0, 0.34, 0, 0.03), ...[-0.1, 0.1].map((x) => s.cylinder(0.035, 0.12, s.steel(), x, 0.43, 0)), ...[-0.1, 0, 0.1].map((y) => s.mesh(new THREE.BoxGeometry(0.09, 0.008, 0.004), s.mat(COLOR.panel), 0.05, y, 0.25))],
  coil: (s) => [s.coil(0, -0.2, 0, 0.18, 0.4, 6, 0.026, s.mat(COLOR.copper, { metalness: 0.85, roughness: 0.25 }))],
  board: (s) => [s.mesh(new RoundedBoxGeometry(0.44, 0.52, 0.03, 3, 0.012), s.mat("#1f6b4f", { roughness: 0.5 })), ...[[-0.1, 0.12, 0.13], [0.12, 0.05, 0.09], [-0.08, -0.12, 0.09]].map(([x, y, w]) => s.mesh(new RoundedBoxGeometry(w, w, 0.04, 2, 0.008), s.rubber(), x, y, 0.03)), ...[0.06, 0.15].map((x) => { const c = s.cylinder(0.032, 0.1, s.steel(), x, -0.15, 0.06); c.rotation.x = Math.PI / 2; return c; })],
  battery: (s) => [s.mesh(new RoundedBoxGeometry(0.44, 0.3, 0.26, 4, 0.03), s.mat(COLOR.panel), 0, 0, 0), s.mesh(new RoundedBoxGeometry(0.445, 0.07, 0.265, 3, 0.02), s.mat(COLOR.teal), 0, 0.05, 0), ...[-0.12, 0.12].map((x) => s.cylinder(0.035, 0.06, s.steel(), x, 0.17, 0))],
  box: (s) => [s.mesh(new RoundedBoxGeometry(0.42, 0.36, 0.28, 4, 0.04), s.plastic("#c9d0cc")), s.mesh(new RoundedBoxGeometry(0.3, 0.05, 0.01, 2, 0.004), s.mat(COLOR.panel), 0, 0.06, 0.143)],
  valve: (s) => { const pipe = s.cylinder(0.05, 0.42, s.steel(), 0, 0, 0); pipe.rotation.z = Math.PI / 2; return [pipe, s.cylinder(0.1, 0.18, s.steel(), 0, 0, 0, 0.03), s.cylinder(0.03, 0.16, s.steel(), 0, 0.14, 0), s.mesh(new THREE.TorusGeometry(0.1, 0.022, 12, 36), s.mat(COLOR.teal), 0, 0.22, 0)].map((m, i) => { if (i === 3) m.rotation.x = Math.PI / 2; return m; }); },
  gauge: (s) => [s.dial(0.2, 0.09, s.steel(), 0, 0, 0.045, 0.02), s.dial(0.17, 0.01, s.mat("#ffffff"), 0, 0, 0.092, 0.003), ...Array.from({ length: 9 }, (_, i) => { const a = (-0.75 + i * 0.1875) * Math.PI; const m = s.mesh(new THREE.BoxGeometry(0.01, 0.035, 0.004), s.mat(COLOR.panel), Math.sin(a) * 0.137, Math.cos(a) * 0.137, 0.1); m.rotation.z = -a; return m; }), ...(() => { const n = s.mesh(new RoundedBoxGeometry(0.016, 0.13, 0.008, 2, 0.003), s.mat(COLOR.fault), -0.04, 0.035, 0.105); n.rotation.z = 0.85; return [n]; })(), s.dial(0.02, 0.02, s.mat(COLOR.panel), 0, 0, 0.108, 0.005)],
  knob: (s) => [s.dial(0.15, 0.03, s.steel(), 0, 0, 0.015, 0.01), s.dial(0.12, 0.12, s.mat(COLOR.teal), 0, 0, 0.08, 0.03), s.mesh(new RoundedBoxGeometry(0.024, 0.09, 0.014, 3, 0.006), s.mat("#ffffff"), 0, 0.045, 0.142)],
  switch: (s) => { const r = s.mesh(new RoundedBoxGeometry(0.13, 0.2, 0.05, 4, 0.015), s.mat(COLOR.teal, { roughness: 0.3 }), 0, 0, 0.045); r.rotation.x = 0.16; return [s.plate(0.19, 0.27, 0.03, 0.03, s.plastic("#222d2f"), 0, 0, 0), r]; },
  screen: (s) => [s.plate(0.46, 0.32, 0.04, 0.04, s.plastic("#222d2f"), 0, 0, 0), s.mesh(new RoundedBoxGeometry(0.38, 0.24, 0.012, 2, 0.005), s.mat("#bfe9dc", { roughness: 0.15 }), 0, 0, 0.042), ...[0.05, -0.01, -0.06].map((y, i) => s.mesh(new THREE.BoxGeometry([0.26, 0.2, 0.14][i], 0.016, 0.004), s.mat(COLOR.panel), [-0.03, -0.06, -0.09][i], y, 0.05))],
  lamp: (s) => [s.dial(0.07, 0.03, s.steel(), 0, 0, 0.015, 0.01), s.mesh(new THREE.SphereGeometry(0.05, 20, 14), s.mat("#e8a13c", { roughness: 0.2 }), 0, 0, 0.035)],
  port: (s) => [s.dial(0.1, 0.04, s.steel(), 0, 0, 0.02, 0.01), s.dial(0.045, 0.2, s.steel(), 0, 0, 0.1), s.dial(0.058, 0.03, s.steel(), 0, 0, 0.15, 0.01)],
};
const FACES = new Set(["gauge", "knob", "switch", "screen", "lamp", "port"]); // flat against a wall

/** The air tube starts at a port and lies down on the floor. */
function tube(s, [x, y, z]) {
  const side = x > 0 ? 1 : -1; const end = Math.min(x + side * 0.1, 0.8);
  return [...SHAPES.port(s).map((m) => { m.position.add(new THREE.Vector3(x, y, z)); return m; }),
    s.pipe([[x, y, z + 0.18], [x, y - 0.04, z + 0.34], [end, y * 0.6, z + 0.44], [end, 0.25, z + 0.46], [end - side * 0.2, 0.05, z + 0.56], [end - side * 0.7, 0.04, z + 0.6], [end - side * 1.05, 0.04, z + 0.4]], 0.036, s.mat(COLOR.hose, { roughness: 0.12, transparent: true, opacity: 0.72 }))];
}

/** Where every part goes. The order in the manual decides, and nothing overlaps. */
function layout({ parts }, { w, h }, floor) {
  const at = {}; const pick = (place) => parts.filter((p) => p.place === place);
  const middle = floor + h / 2; const face = DEPTH + 0.03;
  const front = pick("front"); const cols = Math.min(4, Math.ceil(front.length / (h > 1 ? 2 : 1))); const rows = Math.ceil(front.length / Math.max(1, cols));
  front.forEach((p, i) => { const r = Math.floor(i / cols); const n = Math.min(cols, front.length - r * cols); at[p.id] = [((i % cols) - (n - 1) / 2) * Math.min(0.5, (w - 0.3) / n), floor + h * 0.7 - (r - (rows - 1) / 2) * 0.42, face]; });
  const inner = pick("inside"); const deep = inner.length > 3 ? 2 : 1; const across = Math.ceil(inner.length / deep);
  inner.forEach((p, i) => { const r = Math.floor(i / across); const n = Math.min(across, inner.length - r * across); at[p.id] = [((i % across) - (n - 1) / 2) * Math.min(0.62, (w - 0.35) / n), floor + 0.42 + r * Math.max(0, Math.min(0.62, h - 0.9)), deep === 2 ? (r ? -0.22 : 0.26) : 0.05]; });
  pick("top").forEach((p, i, all) => { at[p.id] = [(i - (all.length - 1) / 2) * 0.55 + (all.length === 1 ? -0.45 : 0), floor + h + (FACES.has(p.shape) ? 0.2 : 0.25), 0.18]; });
  pick("side").forEach((p, i, all) => { const right = i % 2 === 0; const row = Math.floor(i / 2); const stack = Math.ceil(all.length / 2); at[p.id] = [(right ? 1 : -1) * (w / 2 + 0.32), middle + 0.05 + ((stack - 1) / 2 - row) * 0.7, 0.2]; });
  return at;
}

/** Build the machine into the scene's current body. It opens the same way as the oxygen machine. */
export function buildSimple(s, guide) {
  const { look, parts, name } = guide; const size = SIZE[look.case]; const { w, h } = size; const floor = look.wheels ? 0.46 : 0.16; const y = floor + h / 2;
  const at = layout(guide, size, floor); const box = { w, h, y };
  s.part("front", AWAY, 0.22, ...s.shell(0, DEPTH - 0.05, DEPTH - 0.09, box),
    s.plate(w - 0.24, Math.min(h - 0.2, h > 1 ? 0.95 : 0.6), 0.09, 0.035, s.mat("#dfe7e2", { roughness: 0.5, clearcoat: 0.2 }), 0, floor + h * 0.7 - (h > 1 ? 0.02 : 0.04), DEPTH - 0.005),
    ...Array.from({ length: h > 1.5 ? 5 : 0 }, (_, i) => s.mesh(new RoundedBoxGeometry(w * 0.6, 0.043, 0.02, 3, 0.009), s.mat(COLOR.vent, { roughness: 0.9, clearcoat: 0 }), 0, floor + 0.24 + i * 0.1, DEPTH + 0.003)));
  const bar = (k) => [[-k, 0], [-k, 0.16], [-k + 0.1, 0.24], [k - 0.1, 0.24], [k, 0.16], [k, 0]].map(([x, up]) => [x, floor + h + up, -0.36]);
  s.part("back", BACK, 0.22, ...s.shell(-DEPTH, DEPTH, -DEPTH, box), ...(look.handle ? [s.pipe(bar(Math.min(0.5, w * 0.3)), 0.05, s.mat(COLOR.panel))] : []));
  const feet = [-1, 1].flatMap((i) => [0.4, -0.42].flatMap((z) => {
    const x = i * (w / 2 - 0.2); if (!look.wheels) return [s.cylinder(0.08, 0.1, s.rubber(), x, 0.05, z, 0.02)];
    const tyre = s.cylinder(0.15, 0.12, s.rubber(), x, 0.15, z, 0.04); const hub = s.cylinder(0.06, 0.14, s.steel(), x, 0.15, z); tyre.rotation.z = hub.rotation.z = Math.PI / 2;
    return [tyre, hub, s.mesh(new RoundedBoxGeometry(0.1, 0.14, 0.14, 3, 0.02), s.plastic(COLOR.panel), x, 0.32, z)];
  }));
  s.part("chassis", [0, 0, 0], 0, s.mesh(new RoundedBoxGeometry(w - 0.12, 0.12, 1.1, 5, 0.05), s.plastic(COLOR.panel), 0, floor - 0.02, 0), ...feet);
  for (const p of parts) {
    const spot = at[p.id]; const group = new THREE.Group();
    if (p.shape === "tube") group.add(...tube(s, spot)); else { group.add(...(SHAPES[p.shape] || SHAPES.box)(s)); group.position.set(...spot); }
    const extra = [];
    if (p.place === "side") { const k = Math.sign(spot[0]); extra.push(s.mesh(new RoundedBoxGeometry(0.34, 0.06, 0.12, 3, 0.02), s.steel(), k * (w / 2 + 0.1), spot[1] + (p.shape === "jar" ? 0.12 : 0), 0.05)); }
    if (p.place === "inside") extra.push(s.cylinder(0.04, Math.max(0.05, spot[1] - floor - 0.1), s.steel(), spot[0], (spot[1] + floor) / 2 - 0.1, spot[2]));
    // Parts on the front go with it when the machine opens. Side and top parts stay with the back half.
    const away = p.place === "front" ? AWAY : p.place === "inside" ? [0, 0, 0] : BACK;
    const made = s.part(p.id, away, p.place === "inside" ? 0.35 : 0.22, group, ...extra);
    made.userData.inside = p.place === "inside"; made.userData.outside = p.place !== "inside";
    if (p.shape === "tube") made.userData.mark = new THREE.Vector3(Math.min(spot[0] + (spot[0] > 0 ? 0.1 : -0.1), 0.8), spot[1] * 0.6, spot[2] + 0.44);
  }
  return { name, top: floor + h };
}
