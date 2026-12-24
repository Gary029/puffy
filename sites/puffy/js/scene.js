import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { Puffy } from "./puffy.js";
import { COLOR, smooth, Studio } from "./studio.js";
import { buildSimple } from "./simple.js";

// The cabinet: width, height, middle, front and back. PANEL is the face of the control panel.
const CASE = { w: 1.78, h: 2.28, y: 1.5, front: 0.66, back: -0.72 }; const PANEL = CASE.front + 0.03;
const FRONT_AWAY = [-0.6, 0, 1.75]; // where the front goes when the machine opens
const ballHeight = (flow) => 1.84 + Math.min(5.5, Math.max(0, flow)) * 0.092;
// The air tube from the outlet to the floor, as it should hang and with a sharp bend in it.
const HOSE = [[0.26, 1.95, 0.2], [0.28, 1.91, 0.36], [0.36, 1.5, 0.46], [0.4, 1.0, 0.46], [0.36, 0.5, 0.46], [0.22, 0.12, 0.52], [-0.1, 0.04, 0.62], [-0.5, 0.04, 0.64], [-0.78, 0.04, 0.42]];
const BENT = [[0.26, 1.95, 0.2], [0.28, 1.91, 0.36], [0.33, 1.5, 0.46], [0.36, 1.2, 0.5], [0.62, 1.08, 0.56], [0.34, 0.98, 0.5], [0.22, 0.4, 0.5], [-0.1, 0.04, 0.62], [-0.5, 0.04, 0.64], [-0.78, 0.04, 0.42]];
const onPanel = (points) => points.map(([x, y, z]) => [x, y, z + PANEL]);

function rounded(w, h, r) {
  const s = new THREE.Shape(); const x = w / 2 - r; const y = h / 2 - r;
  s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI); s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2); s.closePath();
  return s;
}

/** Does this browser draw 3D without a graphics chip? Then one full picture can block the page for seconds. */
function drawsSlowly() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2"); if (!gl) return false;
    const info = gl.getExtension("WEBGL_debug_renderer_info"); const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch { return false; }
}

/** The machine in 3D: the detailed oxygen concentrator, or a simple one made from a guide. It opens to show the fault. Puffy stands beside it on the same canvas. */
export class MachineScene extends Studio {
  constructor(host, { onLabel } = {}) {
    const slow = drawsSlowly(); const r = new THREE.WebGLRenderer({ antialias: !slow, alpha: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.autoClear = false;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.VSMShadowMap;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.1;
    r.domElement.setAttribute("aria-hidden", "true");
    super(r);
    Object.assign(this, { host, onLabel, renderer: r, open: 0, openTarget: 0, focus: null, flow: 0, power: true, broken: true, time: 0, parts: {}, frames: 0, slow: 0, light: false, due: 0, turn: -0.5 });
    host.append(r.domElement);
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
    this.camera.position.setFromSphericalCoords(8.6, 1.43, -0.5).add(new THREE.Vector3(0, 1.4, 0));
    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, { enablePan: false, enableZoom: false, minPolarAngle: 0.95, maxPolarAngle: 1.6, minAzimuthAngle: -1.25, maxAzimuthAngle: 1.25, enableDamping: true });
    this.controls.target.set(0, 1.4, 0);
    this.controls.addEventListener("start", () => { this.turn = undefined; }); this.controls.addEventListener("change", () => { this.due = Math.max(this.due, 1); });
    // A tap on Puffy makes it puff. It is only for fun, so it needs no keyboard twin.
    let down = null;
    r.domElement.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
    r.domElement.addEventListener("pointerup", (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6 && this.onPuffy(e)) this.puffy.celebrate(); });
    this.puffy = new Puffy(r); this.build(); this.set({ mood: "sick" }); if (slow) this.lighten();
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    // Draw only while the view is on screen, so the chat further down gets the whole computer.
    new IntersectionObserver(([seen]) => r.setAnimationLoop(seen.isIntersecting ? (now) => this.frame(now / 1000) : null)).observe(host);
  }

  /** Add a part. `away` is where it goes when the machine comes apart, `when` is its place in the order. */
  part(key, away, when, ...meshes) {
    const group = new THREE.Group(); group.add(...meshes);
    group.userData = { away: new THREE.Vector3(...away), when };
    group.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = !o.userData.flat; o.userData.color = o.material.color.clone(); } });
    this.body.add(group); this.parts[key] = group; return group;
  }

  plastic(color = COLOR.case) { return this.mat(color, { roughness: 0.55, clearcoat: 0.15 }); }
  /** A flat plate with rounded corners and a small bevel. */
  plate(w, h, r, depth, material, x, y, z, bevel = 0.012) {
    const g = new THREE.ExtrudeGeometry(rounded(w - 2 * bevel, h - 2 * bevel, r - bevel), { depth: depth - 2 * bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 14 });
    return this.mesh(g, material, x, y, z + bevel);
  }
  /** Something round that points out of the control panel. */
  dial(r, h, material, x, y, z, bevel) { const m = this.cylinder(r, h, material, x, y, z, bevel); m.rotation.x = Math.PI / 2; return m; }
  text(words, x, y, z, w, h, size, color, weight = 800) {
    const c = document.createElement("canvas"); c.width = w * 900; c.height = h * 900; const g = c.getContext("2d");
    Object.assign(g, { fillStyle: color, font: `${weight} ${size * 900}px "Nunito Sans", sans-serif`, textBaseline: "middle" }); g.fillText(words, 0, c.height / 2);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const m = this.mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true }), x + w / 2, y, z); m.userData.flat = true; return m;
  }
  /** Half of the cabinet: a hollow ring closed by a soft-edged face. */
  shell(from, depth, faceAt, { w, h, y } = CASE) {
    const ring = rounded(w, h, 0.2); ring.holes.push(rounded(w - 0.14, h - 0.14, 0.14)); const b = 0.07;
    return [this.mesh(new THREE.ExtrudeGeometry(ring, { depth, bevelEnabled: false, curveSegments: 16 }), this.plastic(), 0, y, from),
      this.mesh(new THREE.ExtrudeGeometry(rounded(w - 2 * b, h - 2 * b, 0.2 - b), { depth: 0.02, bevelSize: b, bevelThickness: b, bevelSegments: 8, curveSegments: 16 }), this.plastic(), 0, y, faceAt)];
  }

  build() {
    this.body = new THREE.Group(); this.scene.add(this.body);
    const teal = () => this.mat(COLOR.teal); const copper = () => this.mat(COLOR.copper, { metalness: 0.85, roughness: 0.25 });
    const slats = (n, w, y, gap, z, material) => Array.from({ length: n }, (_, i) => this.mesh(new RoundedBoxGeometry(w, 0.043, 0.02, 3, 0.009), material(), 0, y + i * gap, z));

    // The front carries the control panel: flow meter, knob, oxygen outlet, power switch and two lamps.
    const lamp = (x) => { const m = this.mesh(new THREE.SphereGeometry(0.032, 20, 14), this.mat("#5e6d6e", { emissiveIntensity: 1 }), x, 2.37, PANEL + 0.012); m.scale.z = 0.5; return m; };
    this.lamps = { good: lamp(0.42), bad: lamp(0.54) };
    this.ball = this.mesh(new THREE.SphereGeometry(0.04, 24, 18), this.mat("#1c2b29", { roughness: 0.2 }), -0.52, ballHeight(0), PANEL + 0.07);
    const marks = [0, 1, 2, 3, 4, 5].flatMap((n) => [this.mesh(new THREE.BoxGeometry(n % 5 ? 0.04 : 0.06, 0.008, 0.004), this.mat(COLOR.panel), -0.43, ballHeight(n), PANEL + 0.032), ...(n ? [this.text(String(n), -0.4, ballHeight(n), PANEL + 0.034, 0.05, 0.07, 0.06, "#22302f")] : [])]);
    this.rocker = this.mesh(new RoundedBoxGeometry(0.11, 0.18, 0.05, 4, 0.015), this.mat("#1b2426", { roughness: 0.3 }), 0.54, 1.95, PANEL + 0.035);
    this.part("front", FRONT_AWAY, 0.22, ...this.shell(0, CASE.front - 0.05, CASE.front - 0.09),
      this.plate(1.42, 0.86, 0.09, 0.035, this.mat(COLOR.panel, { roughness: 0.5, clearcoat: 0.2 }), 0, 2.08, PANEL - 0.035),
      this.plate(0.3, 0.7, 0.05, 0.03, this.plastic("#f8faf7"), -0.48, 2.08, PANEL), this.cylinder(0.05, 0.56, this.mat("#e9fbf6", { transparent: true, opacity: 0.45, roughness: 0.05, clearcoat: 1 }), -0.52, 2.08, PANEL + 0.07), this.ball, ...marks,
      this.text("OC-04", -0.19, 2.36, PANEL + 0.012, 0.5, 0.13, 0.115, "#eef4f1"), this.text("Oxygen concentrator", -0.19, 2.25, PANEL + 0.012, 0.8, 0.09, 0.066, "#c9d8d3", 600), ...Object.values(this.lamps),
      this.dial(0.155, 0.03, this.steel(), -0.08, 1.95, PANEL + 0.012, 0.01), this.dial(0.035, 0.12, this.steel(), -0.08, 1.95, PANEL + 0.06, 0.01),
      this.plate(0.16, 0.24, 0.03, 0.03, this.plastic("#222d2f"), 0.54, 1.95, PANEL), this.rocker, ...slats(6, 1.05, 0.72, 0.1, CASE.front + 0.003, () => this.mat(COLOR.vent, { roughness: 0.9, clearcoat: 0 })));

    this.cap = new THREE.Group(); this.cap.position.set(-0.08, 1.95, PANEL + 0.07);
    this.cap.add(this.dial(0.125, 0.12, teal(), 0, 0, 0, 0.03), this.mesh(new RoundedBoxGeometry(0.024, 0.09, 0.014, 3, 0.006), this.mat("#ffffff"), 0, 0.045, 0.061));
    Object.assign(this.part("knob", FRONT_AWAY, 0.22, this.cap).userData, { off: new THREE.Vector3(0.05, 0, 0.5), above: true });
    this.part("outlet", FRONT_AWAY, 0.22, this.dial(0.1, 0.04, this.steel(), 0.26, 1.95, PANEL + 0.015, 0.01), this.dial(0.045, 0.2, this.steel(), 0.26, 1.95, PANEL + 0.1), this.dial(0.058, 0.03, this.steel(), 0.26, 1.95, PANEL + 0.15, 0.01)).userData.above = true;
    const hose = (points) => this.pipe(onPanel(points), 0.036, this.mat(COLOR.hose, { roughness: 0.12, transparent: true, opacity: 0.72 }));
    this.hoses = { good: hose(HOSE), bent: hose(BENT) };
    this.part("tube", FRONT_AWAY, 0.22, ...Object.values(this.hoses)).userData.mark = new THREE.Vector3(0.5, 1.14, 0.55 + PANEL);

    // The back has the filter panel a technician pulls off, and the handle.
    const bar = [[-0.42, 2.6], [-0.42, 2.76], [-0.32, 2.84], [0, 2.85], [0.32, 2.84], [0.42, 2.76], [0.42, 2.6]].map(([x, y]) => [x, y, -0.36]);
    this.part("back", [0.4, 0, -1.9], 0.22, ...this.shell(CASE.back + 0.05, -CASE.back - 0.05, CASE.back + 0.07),
      this.mesh(new RoundedBoxGeometry(0.84, 0.74, 0.07, 5, 0.03), this.plastic("#c9d0cc"), 0, 1.4, CASE.back - 0.02), ...slats(5, 0.6, 1.2, 0.1, CASE.back - 0.055, () => this.rubber()), this.pipe(bar, 0.052, this.mat(COLOR.panel)));

    const wheels = [-0.66, 0.66].flatMap((x) => [0.42, -0.48].flatMap((z) => { const tyre = this.cylinder(0.15, 0.12, this.rubber(), x, 0.15, z, 0.04); const hub = this.cylinder(0.06, 0.14, this.steel(), x, 0.15, z); tyre.rotation.z = hub.rotation.z = Math.PI / 2; return [tyre, hub, this.mesh(new RoundedBoxGeometry(0.1, 0.14, 0.14, 3, 0.02), this.plastic(COLOR.panel), x, 0.32, z)]; }));
    this.part("chassis", [0, 0, 0], 0, this.mesh(new RoundedBoxGeometry(1.6, 0.14, 1.2, 5, 0.05), this.plastic(COLOR.panel), 0, 0.45, -0.03), ...wheels);

    // The inside follows a real machine's air path (docs/REAL-MACHINE.md): inlet filter, twin-piston
    // pump on springs, heat exchanger with its fan, two sieve beds, oxygen tank and regulator.
    const inside = (key, away, ...m) => { const g = this.part(key, away, 0.35, ...m); g.userData.inside = true; return g; };
    const motor = this.cylinder(0.2, 0.42, this.mat(COLOR.rubber, { metalness: 0.5, roughness: 0.4 }), -0.22, 0.92, 0.12, 0.05); motor.rotation.z = Math.PI / 2;
    const heads = [-0.52, 0.08].flatMap((x) => [
      this.cylinder(0.12, 0.42, this.steel(), x, 0.94, 0.12, 0.03),
      ...[0, 1, 2, 3].map((i) => this.cylinder(0.165, 0.022, this.steel(), x, 1.0 + i * 0.048, 0.12, 0.007)),
      this.cylinder(0.14, 0.05, this.mat(COLOR.rubber), x, 1.2, 0.12, 0.02)]);
    const springs = [-0.42, -0.02].flatMap((x) => [-0.06, 0.3].map((z) => this.coil(x, 0.58, z, 0.045, 0.15, 5, 0.011, this.steel())));
    inside("compressor", [0, 0, 0], motor, ...heads, ...springs);

    const [hx, hy, hz] = [-0.36, 1.66, 0.12];
    const loops = this.coil(hx, hy - 0.2, hz - 0.12, 0.2, 0.4, 6, 0.026, copper());
    const ring = this.mesh(new THREE.TorusGeometry(0.25, 0.028, 12, 48), this.rubber(), hx, hy, hz + 0.16);
    this.fan = new THREE.Group(); this.fan.position.set(hx, hy, hz + 0.16);
    this.fan.add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), this.rubber()));
    for (let i = 0; i < 5; i += 1) { const arm = new THREE.Group(); const blade = this.mesh(new RoundedBoxGeometry(0.1, 0.17, 0.014, 3, 0.006), teal(), 0, 0.13, 0); blade.rotation.y = 0.5; arm.rotation.z = (i / 5) * Math.PI * 2; arm.add(blade); this.fan.add(arm); }
    const riser = this.pipe([[0.08, 1.24, 0.12], [0.06, 1.36, 0.1], [-0.08, 1.42, 0.02], [-0.16, 1.46, 0]], 0.03, copper());
    inside("cooler", [0, 0, 0], loops, ring, this.fan, riser);

    const beds = [0.3, -0.14].flatMap((z) => [
      this.cylinder(0.17, 1.2, this.mat(COLOR.bed, { roughness: 0.25, clearcoat: 0.9 }), 0.52, 1.3, z, 0.06),
      ...[0.74, 1.88].map((y) => this.cylinder(0.182, 0.09, this.steel(), 0.52, y, z, 0.015))]);
    inside("sieves", [0, 0, 0], ...beds, this.pipe([[0.52, 1.92, 0.3], [0.52, 2.03, 0.26], [0.52, 2.06, 0.08], [0.52, 2.03, -0.1], [0.52, 1.92, -0.14]], 0.03, copper()), this.pipe([[-0.16, 1.86, 0], [0.04, 1.94, 0.06], [0.2, 1.4, 0.2], [0.24, 0.78, 0.26], [0.4, 0.74, 0.3]], 0.026, copper()));
    const tank = this.cylinder(0.125, 0.78, this.mat("#f7fbfa", { roughness: 0.3 }), 0.16, 1.62, -0.3, 0.06); const cap = this.cylinder(0.135, 0.07, teal(), 0.16, 2.0, -0.3); const gauge = this.cylinder(0.06, 0.13, copper(), 0.16, 2.09, -0.3, 0.02);
    inside("tank", [0, 0, 0], tank, cap, gauge, this.pipe([[0.5, 1.96, -0.16], [0.42, 2.08, -0.26], [0.28, 2.1, -0.3], [0.17, 2.08, -0.3]], 0.022, copper()));

    // The filter stands upright in a rubber seat, right behind the panel.
    const [fx, fy, fz] = [0, 1.4, -0.58];
    const frame = [[0, 0.27, 0.62, 0.06], [-0.28, 0, 0.06, 0.52], [0.28, 0, 0.06, 0.52]].map(([x, y, w, h]) => this.mesh(new RoundedBoxGeometry(w, h, 0.17, 3, 0.02), this.mat("#f7fbfa"), fx + x, fy + y, fz));
    const seat = this.mesh(new RoundedBoxGeometry(0.68, 0.1, 0.24, 4, 0.04), this.rubber(), fx, fy - 0.29, fz);
    const pleats = Array.from({ length: 11 }, (_, i) => { const m = this.mesh(new RoundedBoxGeometry(0.03, 0.5, 0.14, 2, 0.012), this.mat(COLOR.foam, { roughness: 1, clearcoat: 0 }), fx - 0.23 + i * 0.046, fy, fz); m.rotation.y = i % 2 ? 0.45 : -0.45; return m; });
    inside("filter", [0.05, 0.06, -0.62], ...frame, seat, ...pleats);

    // A dashed line from a part to the place it came from.
    this.guide = new THREE.Line(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineDashedMaterial({ color: COLOR.fault, dashSize: 0.07, gapSize: 0.05, transparent: true, depthTest: false }));
    this.guide.frustumCulled = false; this.body.add(this.guide);
    this.airPath();
    this.oxygen = { body: this.body, parts: this.parts };
  }

  /** Swap the machine. Without a guide it is the oxygen concentrator. */
  use(guide) {
    if (guide === this.guideShown) return;
    this.scene.remove(this.body);
    if (this.guideShown) this.body.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.guideShown = guide; this.focus = null; this.open = this.openTarget = 0; this.turn = -0.5; this.due = 3;
    if (!guide) Object.assign(this, this.oxygen);
    else { this.body = new THREE.Group(); this.parts = {}; this.top = buildSimple(this, guide).top; this.born = this.still || this.light ? undefined : this.time + 0.35; }
    this.scene.add(this.body);
  }

  /** Air drawn as beads that follow the real order of the parts, and stop where the fault is. */
  airPath() {
    const front = (points) => onPanel(points).map(([x, y, z]) => [x + FRONT_AWAY[0], y, z + FRONT_AWAY[2]]);
    const route = (hose) => new THREE.CatmullRomCurve3([[0.3, 1.4, -2.5], [0.08, 1.42, -1.5], [0.05, 1.4, -1.0], [-0.1, 1.25, -0.4], [-0.5, 1.28, 0.12], [0.08, 1.3, 0.12], [-0.3, 1.55, 0.36], [-0.3, 1.9, 0.3], [0.1, 1.4, 0.4], [0.5, 0.75, 0.52], [0.52, 1.9, 0.5], [0.52, 2.12, 0.0], [0.16, 2.14, -0.3], [-0.05, 2.25, 0.4], [-0.3, 2.05, 1.5], ...front([[0.26, 1.95, -0.1], ...hose])].map((p) => new THREE.Vector3(...p)));
    const near = (path, point) => { const at = new THREE.Vector3(...point); let best = 0; for (let u = 0; u <= 1; u += 0.002) if (path.getPointAt(u).distanceTo(at) < path.getPointAt(best).distanceTo(at)) best = u; return best; };
    this.routes = { good: route(HOSE), bent: route(BENT) };
    this.stops = { filter: near(this.routes.good, [0.05, 1.4, -1.35]), outlet: near(this.routes.good, front([[0.26, 1.95, 0]])[0]), tube: near(this.routes.bent, front([BENT[4]])[0]) }; // where each fault stops the air
    this.beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.036, 14, 10), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 48);
    this.beads.frustumCulled = false; this.beads.visible = false; this.body.add(this.beads);
  }

  /** mood: Puffy's, sick, busy or happy. flow: what the flow meter shows. broken: the red lamp. open: show the inside. focus: the part to mark. */
  set({ mood, flow, power, broken, open, focus }) {
    this.due = 3;
    if (mood) this.puffy.set(mood);
    if (open !== undefined && this.openTarget !== Number(open)) { this.openTarget = Number(open); this.turn = open ? 0.74 : -0.5; }
    for (const [key, value] of Object.entries({ flow, power, broken, focus })) if (value !== undefined) this[key] = value;
    if (this.still) this.open = this.openTarget;
    const light = (m, on, color) => { m.userData.color.set(on ? color : "#5e6d6e"); m.material.emissive.set(on ? color : "#000000"); };
    light(this.lamps.good, this.power && !this.broken, "#2fbf71"); light(this.lamps.bad, this.power && this.broken, "#ff5b41");
    this.rocker.rotation.x = this.power ? 0.18 : -0.18;
    this.cap.rotation.z = this.focus === "knob" ? -0.7 : 0; // a broken knob slips
    this.hoses.bent.visible = this.focus === "tube"; this.hoses.good.visible = !this.hoses.bent.visible;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.host; if (!w || !h) return;
    this.due = 3; this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    // Puffy's own square, in the bottom right corner of the view.
    const size = Math.min(250, Math.max(150, h * 0.36)); this.corner = { x: w - size + size * 0.1, y: -size * 0.02, size };
  }
  onPuffy(e) {
    const box = this.host.getBoundingClientRect(); const { x, size } = this.corner;
    return Math.hypot(e.clientX - box.left - x - size / 2, e.clientY - box.bottom + size * 0.38) < size * 0.36;
  }

  /** Without a graphics card every picture takes long and blocks the page. Then draw still pictures, only when something changed. */
  keepUp(gap) {
    if (this.light || (this.frames += 1) < 4) return;
    this.slow = gap > 0.12 ? this.slow + 1 : 0;
    if (this.slow >= 4) this.lighten();
  }
  lighten() {
    this.light = true; this.due = 3; this.controls.enableDamping = false; this.open = this.openTarget;
    this.simplify(); this.puffy.simplify(); this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1));
  }

  frame(t) {
    this.keepUp(t - this.time);
    if (this.light && this.due <= 0) { this.time = t; return; }
    this.due -= 1;
    const dt = Math.min(Math.max(t - this.time, 0), 0.05); this.time = t;
    const ease = this.still ? 1 : 1 - Math.exp(-dt * 6);
    // Outside parts move first and inside parts follow; closing runs the same way back.
    const step = dt / 1.5; this.open += Math.max(-step, Math.min(step, this.openTarget - this.open));
    this.assemble(t);
    for (const [key, group] of Object.entries(this.parts)) {
      const { away, when, inside, off } = group.userData;
      group.position.copy(away).multiplyScalar(smooth(when, 1, this.open));
      if (off && key === this.focus) group.position.addScaledVector(off, smooth(0.6, 1, this.open));
      if (inside) group.visible = this.open > 0.22;
      const marked = key === this.focus && (this.open > 0.45 || group.userData.outside); const quiet = this.focus && !marked && inside && this.open > 0.45;
      group.traverse((o) => {
        if (!o.isMesh) return;
        if (marked) o.material.color.lerp(MachineScene.FAULT, ease);
        else o.material.color.lerp(quiet ? MachineScene.quiet(o.userData) : o.userData.color, ease);
      });
    }
    this.ball.position.y += (ballHeight(this.power ? this.flow : 0) - this.ball.position.y) * (this.still ? 1 : ease * 0.6);
    this.flowAir(t); this.view(ease); this.drawGuide(); this.puffy.update(t, dt); this.render(); this.label();
  }

  /** A machine that was just drafted from a manual builds itself, one part after the other: the frame first, then the parts, then the cover. */
  assemble(t) {
    if (this.born === undefined) return;
    const order = Object.entries(this.parts).sort(([a, g], [b, h]) => MachineScene.turnOf(a, g) - MachineScene.turnOf(b, h)); let busy = false;
    order.forEach(([, group], i) => {
      const u = Math.min(1, Math.max(0, (t - this.born - i * 0.16) / 0.45)); if (u < 1) busy = true;
      group.scale.setScalar(Math.max(0.001, this.light ? 1 : 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2)); // grows a little too big, then settles
    });
    if (!busy || this.light) { for (const g of Object.values(this.parts)) g.scale.setScalar(1); this.born = undefined; }
  }
  static turnOf(key, { userData }) { return key === "chassis" ? 0 : key === "back" ? 1 : userData.inside ? 2 : key === "front" ? 3 : 4; }

  /** Draw the machine, then Puffy in its corner on top. */
  render() {
    const r = this.renderer; const { clientWidth: w, clientHeight: h } = this.host; const { x, y, size } = this.corner;
    r.setScissorTest(false); r.setViewport(0, 0, w, h); r.clear(); r.render(this.scene, this.camera);
    r.setViewport(x, y, size, size); r.setScissor(x, y, size, size); r.setScissorTest(true); r.clearDepth(); r.render(this.puffy.scene, this.puffy.camera);
  }

  flowAir(t) {
    const end = this.flow < 4 ? this.stops[this.focus] ?? 1 : 1; const path = this.focus === "tube" ? this.routes.bent : this.routes.good;
    this.fan.rotation.z = this.still || !this.power ? 0 : -t * (this.focus === "filter" ? 1.2 : 5);
    this.beads.visible = this.open > 0.98 && !this.still && this.power;
    if (!this.beads.visible) return;
    const m = new THREE.Matrix4(); const n = this.beads.count;
    for (let i = 0; i < n; i += 1) {
      const u = (i / n + t * 0.03) % 1; const size = u > end ? 0 : smooth(0, 0.03, u) * (0.35 + 0.5 * smooth(0, 0.03, end - u));
      m.makeScale(size, size, size).setPosition(path.getPointAt(u)); this.beads.setMatrixAt(i, m);
    }
    this.beads.instanceMatrix.needsUpdate = true;
  }

  /** Keep the machine in the frame at any shape of window. Dragging always wins over the turn. */
  view(ease) {
    const apart = smooth(0.1, 0.95, this.open); const narrow = this.camera.aspect;
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const low = this.guideShown ? Math.min(1, (this.top + 0.75) / 3.1) : 1; // a low machine stands nearer and lower
    const width = (1.5 + apart * 1.5) * (low < 1 ? 0.94 : 1); const height = (1.78 + apart * 0.12) * Math.max(0.74, low);
    const angle = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    angle.radius = Math.max(height / half, width / (half * narrow)) + 0.9;
    if (this.turn !== undefined) {
      const k = this.still ? 1 : ease * 0.6; angle.theta += (this.turn - angle.theta) * k; angle.phi += (1.43 - angle.phi) * k;
      if (Math.abs(this.turn - angle.theta) + Math.abs(1.43 - angle.phi) < 0.006) this.turn = undefined;
    }
    this.controls.target.set(0, (1.4 + 0.1 * apart) * Math.max(0.66, low), 0.2 * apart);
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(angle));
    this.controls.update();
  }

  middle(group) { return new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3()); }

  drawGuide() {
    const group = this.focus && this.parts[this.focus]; const seen = smooth(0.7, 1, this.open);
    this.guide.visible = !this.guideShown && seen > 0 && (this.focus === "filter" || this.focus === "knob");
    if (!this.guide.visible) return;
    const { off, away } = group.userData; const to = this.middle(group); const from = to.clone().sub(off || away);
    const p = this.guide.geometry.attributes.position; p.setXYZ(0, from.x, from.y, from.z); p.setXYZ(1, to.x, to.y, to.z); p.needsUpdate = true;
    this.guide.computeLineDistances(); this.guide.material.opacity = seen;
  }

  label() {
    const found = this.focus ? this.parts[this.focus] : null; const group = found && (found.userData.outside || this.open > 0.85) ? found : null;
    if (!group) { this.onLabel?.(null); return; }
    const { mark, above } = group.userData; const box = new THREE.Box3().setFromObject(group); const at = mark ? mark.clone().add(group.position) : box.getCenter(new THREE.Vector3()).setY(box.max.y);
    const onScreen = (point) => { const v = point.clone().project(this.camera); return { x: (v.x * 0.5 + 0.5) * this.host.clientWidth, y: (-v.y * 0.5 + 0.5) * this.host.clientHeight }; };
    const spot = onScreen(at); const top = above ? onScreen(at.clone().setY(CASE.y + CASE.h / 2)).y : spot.y; // keep the words off the control panel
    this.onLabel?.({ x: spot.x, y: top, reach: spot.y - top });
  }

  static FAULT = new THREE.Color(COLOR.fault);
  static quiet(data) { data.quiet ||= data.color.clone().lerp(new THREE.Color("#e4ece9"), 0.3); return data.quiet; }
}
