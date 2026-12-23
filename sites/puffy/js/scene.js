import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const COLOR = { shell: "#fff4df", lining: "#d8e6e0", base: "#12766c", ink: "#14211f", steel: "#d5dcda", rubber: "#2b3d3a", foam: "#8d9c97", bed: "#4f9ecb", copper: "#d98d5f", fault: "#e03a22", plaster: "#eda97f", tube: "#8fd6c6" };
const BODY = { y: 1.38, a: 1.1, b: 1.0, front: 0.9, back: 0.82, n: 2.75 };
// Where each fault stops the air, along the path in airPath().
const STOPS = { filter: 0.2, outlet: 0.94, tube: 0.97 };
const smooth = (from, to, x) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };

/** How far the front (or back) of the soft body is from its middle at x, y. */
function surface(x, y, depth = BODY.front) {
  const { a, b, n } = BODY;
  return depth * Math.max(0, 1 - Math.abs(x / a) ** n - Math.abs((y - BODY.y) / b) ** n) ** (1 / n);
}

/** One half of a soft, pillow-like shell. */
function halfShell(depth, scale = 1) {
  const { a, b, n } = BODY; const size = [a * scale, b * scale, Math.abs(depth) * scale];
  const g = new THREE.SphereGeometry(1, 96, 96, depth > 0 ? 0 : Math.PI, Math.PI);
  const p = g.attributes.position; const normal = g.attributes.normal; const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 1) {
    v.fromBufferAttribute(p, i);
    const r = size.reduce((sum, s, k) => sum + Math.abs(v.getComponent(k) / s) ** n, 0) ** (-1 / n);
    v.multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z);
    const [nx, ny, nz] = size.map((s, k) => Math.sign(v.getComponent(k)) * Math.abs(v.getComponent(k) / s) ** (n - 1) / s);
    v.set(nx, ny, nz).normalize(); normal.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
function outline(scale) {
  const { a, b, n } = BODY;
  return Array.from({ length: 160 }, (_, i) => {
    const t = (i / 160) * Math.PI * 2; const c = Math.cos(t); const s = Math.sin(t);
    return new THREE.Vector2(Math.sign(c) * Math.abs(c) ** (2 / n) * a * scale, Math.sign(s) * Math.abs(s) ** (2 / n) * b * scale);
  });
}

/** Puffy in 3D: a mascot that is also the machine, and comes apart to show the fault. */
export class PuffyScene {
  constructor(host, { onLabel } = {}) {
    Object.assign(this, { host, onLabel, mood: "", open: 0, openTarget: 0, focus: null, puff: 0, life: 0, time: 0, parts: {} });
    this.still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.VSMShadowMap;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.1;
    r.domElement.setAttribute("aria-hidden", "true");
    host.append(r.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
    this.camera.position.set(2.6, 2.4, 8.4);
    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, { enablePan: false, enableZoom: false, minPolarAngle: 0.95, maxPolarAngle: 1.6, minAzimuthAngle: -1.25, maxAzimuthAngle: 1.25, enableDamping: true });
    this.controls.target.set(0, 1.25, 0);
    this.controls.addEventListener("start", () => { this.turn = undefined; });
    // A tap on Puffy makes it puff. It is only for fun, so it needs no keyboard twin.
    let down = null;
    r.domElement.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
    r.domElement.addEventListener("pointerup", (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6 && !this.still && !this.openTarget) this.puff = 1; });
    this.studio(); this.build(); this.set({ mood: "sick" });
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    // Draw only while Puffy is on screen, so the chat further down gets the whole computer.
    new IntersectionObserver(([seen]) => r.setAnimationLoop(seen.isIntersecting ? (now) => this.frame(now / 1000) : null)).observe(host);
  }

  /** A photo studio made of light panels, so glossy parts reflect clean softboxes. */
  studio() {
    const room = new THREE.Scene();
    room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: "#b9c4bd", side: THREE.BackSide })));
    for (const [x, y, z, w, h, power, tint = "#ffffff"] of [[-6, 6, 7, 5, 6, 7], [8, 4, 3, 2.2, 7, 5, "#fff1dc"], [0, 10, 0, 9, 6, 4], [-8, 3, -5, 3, 7, 4, "#d8f4ee"], [5, 2, -8, 6, 4, 2.5]]) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(power), side: THREE.DoubleSide }));
      panel.position.set(x, y, z); panel.lookAt(0, 1.4, 0); room.add(panel);
    }
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(room, 0.012).texture; this.scene.environmentIntensity = 0.8; pmrem.dispose();
    const key = new THREE.DirectionalLight("#fff2e0", 2.0);
    key.position.set(-2.2, 6.4, 6.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 9; key.shadow.blurSamples = 20; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -2.5, near: 1, far: 18 });
    this.scene.add(key);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 64), new THREE.ShadowMaterial({ color: "#0b4a42", opacity: 0.2 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.scene.add(floor);
    // The dark patch right under the wheels, which makes Puffy sit on the floor.
    const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
    const fade = g.createRadialGradient(128, 128, 10, 128, 128, 126); fade.addColorStop(0, "rgba(6,54,48,.62)"); fade.addColorStop(0.55, "rgba(6,54,48,.26)"); fade.addColorStop(1, "rgba(6,54,48,0)");
    g.fillStyle = fade; g.fillRect(0, 0, 256, 256);
    this.contact = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 2.3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    this.contact.rotation.x = -Math.PI / 2; this.contact.position.set(0, 0.004, 0); this.scene.add(this.contact);
  }

  mat(color, extra = {}) { return new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.28, ...extra }); }
  steel() { return this.mat(COLOR.steel, { metalness: 0.9, roughness: 0.24, clearcoat: 0 }); }
  rubber() { return this.mat(COLOR.rubber, { roughness: 0.75, clearcoat: 0 }); }
  mesh(geometry, material, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); return m; }
  cylinder(r, h, material, x, y, z, bevel = 0.02) {
    const pts = [[0, -h / 2], [r - bevel, -h / 2], [r - bevel * 0.3, -h / 2 + bevel * 0.3], [r, -h / 2 + bevel], [r, h / 2 - bevel], [r - bevel * 0.3, h / 2 - bevel * 0.3], [r - bevel, h / 2], [0, h / 2]];
    return this.mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 56), material, x, y, z);
  }
  pipe(points, r, material, closed = false) { return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), closed ? 200 : 72, r, 14, closed), material); }
  /** A line drawn on Puffy's face, following its curve. */
  stroke(points, r, material) { return this.pipe(points.map(([x, y]) => [x, y, surface(x, y) + r * 0.3]), r, material); }

  /** Add a part. `away` is where it goes when Puffy comes apart, `when` is its place in the order. */
  part(key, away, when, ...meshes) {
    const group = new THREE.Group(); group.add(...meshes);
    group.userData = { away: new THREE.Vector3(...away), when };
    group.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = !o.userData.flat; o.userData.color = o.material.color.clone(); } });
    this.body.add(group); this.parts[key] = group; return group;
  }

  shell(depth) {
    const lining = this.mat(COLOR.lining, { side: THREE.BackSide, roughness: 0.8, clearcoat: 0 });
    const rim = new THREE.Shape(outline(1)); rim.holes.push(new THREE.Path(outline(0.93)));
    const edge = this.mesh(new THREE.ShapeGeometry(rim), this.mat(COLOR.shell, { side: THREE.DoubleSide }), 0, BODY.y, 0);
    return [this.mesh(halfShell(depth), this.mat(COLOR.shell), 0, BODY.y, 0), this.mesh(halfShell(depth, 0.93), lining, 0, BODY.y, 0), edge];
  }

  build() {
    this.body = new THREE.Group(); this.scene.add(this.body);
    const teal = () => this.mat(COLOR.base); const copper = () => this.mat(COLOR.copper, { metalness: 0.85, roughness: 0.25 });

    // Back cover, with the handle and the filter panel a technician pulls off.
    const seam = this.pipe(outline(1.004).map((p) => [p.x, p.y + BODY.y, 0]), 0.028, teal(), true);
    const handle = this.pipe([[-0.34, 2.24, -0.1], [-0.34, 2.46, -0.1], [-0.18, 2.62, -0.1], [0, 2.65, -0.1], [0.18, 2.62, -0.1], [0.34, 2.46, -0.1], [0.34, 2.24, -0.1]], 0.085, teal());
    const cuffs = [-0.34, 0.34].map((x) => this.cylinder(0.125, 0.1, this.steel(), x, 2.32, -0.1));
    const panel = this.mesh(new RoundedBoxGeometry(0.86, 0.72, 0.1, 6, 0.05), teal(), 0, 1.4, -BODY.back);
    const slots = Array.from({ length: 5 }, (_, i) => this.mesh(new RoundedBoxGeometry(0.6, 0.045, 0.03, 3, 0.014), this.rubber(), 0, 1.18 + i * 0.11, -BODY.back - 0.045));
    this.part("back", [0.45, 0, -1.95], 0, ...this.shell(-BODY.back), seam, handle, ...cuffs, panel, ...slots);

    this.part("front", [-0.5, 0, 1.5], 0, ...this.shell(BODY.front), ...this.face(), this.plaster(), this.lamp());

    const tray = new THREE.Mesh(new RoundedBoxGeometry(1.86, 0.36, 1.5, 10, 0.175), teal()); tray.position.set(0, 0.4, 0);
    const wheels = [[-0.64, 0.5], [0.64, 0.5], [-0.64, -0.5], [0.64, -0.5]].flatMap(([x, z]) => {
      const tyre = this.cylinder(0.19, 0.2, this.rubber(), x, 0.19, z, 0.07); const hub = this.cylinder(0.085, 0.22, this.steel(), x, 0.19, z); tyre.rotation.z = hub.rotation.z = Math.PI / 2; return [tyre, hub];
    });
    this.part("base", [0, 0, 0], 0, tray, ...wheels);

    // The nose is the flow knob.
    const ny = 1.24; const nz = surface(0, ny);
    const collar = this.cylinder(0.165, 0.05, this.steel(), 0, ny, nz + 0.01); const knob = this.cylinder(0.135, 0.16, teal(), 0, ny, nz + 0.085, 0.05);
    collar.rotation.x = knob.rotation.x = Math.PI / 2;
    const mark = this.mesh(new RoundedBoxGeometry(0.03, 0.09, 0.02, 3, 0.009), this.mat(COLOR.shell), 0, ny + 0.04, nz + 0.164);
    this.part("knob", [-0.5, 0, 2.0], 0.15, collar, knob, mark);

    const [ox, oy] = [0.62, 0.86]; const oz = surface(ox, oy);
    const spout = this.cylinder(0.065, 0.24, this.steel(), ox, oy, oz + 0.09); const nut = this.cylinder(0.115, 0.07, teal(), ox, oy, oz + 0.01); const lip = this.cylinder(0.082, 0.035, this.steel(), ox, oy, oz + 0.15);
    spout.rotation.x = nut.rotation.x = lip.rotation.x = Math.PI / 2;
    this.part("outlet", [0.1, -0.05, 0.75], 0.15, spout, nut, lip);
    const tube = this.pipe([[ox, oy, oz + 0.16], [ox + 0.02, 0.8, oz + 0.4], [0.82, 0.3, 1.36], [1.2, 0.055, 1.24], [1.6, 0.05, 0.76], [1.62, 0.05, 0.14], [1.34, 0.05, -0.3]], 0.047, this.mat(COLOR.tube, { roughness: 0.12, transmission: 0.25, thickness: 0.1 }));
    this.part("tube", [0.1, -0.05, 0.95], 0.2, tube);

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
    this.airPath(); this.rings();
  }

  /** A spring or a coiled pipe standing on y. */
  coil(x, y, z, radius, height, turns, r, material) {
    const pts = Array.from({ length: turns * 14 + 1 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return [x + Math.cos(a) * radius, y + (i / (turns * 14)) * height, z + Math.sin(a) * radius]; });
    return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), turns * 22, r, 8), material);
  }

  /** Air drawn as beads that follow the real order of the parts, and stop where the fault is. */
  airPath() {
    this.air = new THREE.CatmullRomCurve3([[0.3, 1.4, -2.5], [0.08, 1.42, -1.5], [0.05, 1.4, -1.0], [-0.1, 1.25, -0.4], [-0.5, 1.28, 0.12], [0.08, 1.3, 0.12], [-0.3, 1.55, 0.36], [-0.3, 1.9, 0.3], [0.1, 1.4, 0.4], [0.5, 0.75, 0.52], [0.52, 1.9, 0.5], [0.52, 2.12, 0.0], [0.16, 2.14, -0.3], [0.3, 1.7, 0.6], [0.7, 0.85, 1.3], [0.74, 0.8, 1.75]].map((p) => new THREE.Vector3(...p)));
    this.beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.036, 14, 10), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 34);
    this.beads.frustumCulled = false; this.beads.visible = false; this.body.add(this.beads);
  }

  /** The three soft rings Puffy blows when it puffs. */
  rings() {
    this.smoke = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 16, 48), new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0, roughness: 1, depthWrite: false })); m.visible = false; this.body.add(m); return m; });
  }

  face() {
    const ink = () => this.mat(COLOR.ink, { roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 });
    const line = () => this.mat(COLOR.ink, { roughness: 0.4 });
    this.eyes = []; const moods = { sick: [], busy: [], happy: [] }; const all = [];
    for (const side of [-1, 1]) {
      const x = side * 0.39; const y = 1.46; const z = surface(x, y);
      const eye = new THREE.Group(); eye.position.set(x, y, z - 0.012); eye.scale.set(0.175, 0.215, 0.085); eye.rotation.y = side * 0.2;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), ink());
      const shine = this.mesh(new THREE.SphereGeometry(0.2, 20, 14), this.mat("#ffffff", { emissive: "#ffffff", emissiveIntensity: 0.7 }), -0.28, 0.36, 0.86); shine.scale.set(1.35, 1.25, 0.3);
      const spark = this.mesh(new THREE.SphereGeometry(0.11, 16, 12), this.mat("#ffffff", { emissive: "#ffffff", emissiveIntensity: 0.6 }), 0.34, -0.36, 0.87); spark.scale.z = 0.3;
      const lid = new THREE.Mesh(new THREE.SphereGeometry(1.035, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), this.mat(COLOR.shell, { side: THREE.DoubleSide }));
      eye.add(ball, shine, spark, lid); this.eyes.push({ eye, lid, shine }); all.push(eye);
      const inner = -side; // brows lift in the middle, which reads as worried, not cross
      moods.sick.push(this.stroke([[x - 0.12, y + (inner > 0 ? 0.29 : 0.37)], [x, y + 0.35], [x + 0.12, y + (inner > 0 ? 0.37 : 0.29)]], 0.022, line()));
      moods.busy.push(this.stroke([[x - 0.1, y + 0.32], [x, y + 0.355], [x + 0.1, y + 0.32]], 0.022, line()));
      moods.happy.push(this.stroke([[x - 0.17, y - 0.06], [x - 0.11, y + 0.07], [x, y + 0.12], [x + 0.11, y + 0.07], [x + 0.17, y - 0.06]], 0.038, line()));
      const cx = side * 0.66; const cy = 1.13; const cheek = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), this.mat("#ff9c8a", { roughness: 0.9, clearcoat: 0 }));
      cheek.scale.set(0.15, 0.105, 0.02); cheek.position.set(cx, cy, surface(cx, cy) - 0.004); cheek.rotation.y = side * 0.5; cheek.rotation.x = 0.12; cheek.userData.flat = true; (this.cheeks ||= []).push(cheek); all.push(cheek);
    }
    moods.sick.push(this.stroke([[-0.13, 0.95], [-0.065, 0.995], [0, 0.965], [0.065, 0.995], [0.13, 0.95]], 0.024, line()));
    moods.busy.push(this.stroke([[-0.09, 0.985], [0, 0.955], [0.09, 0.985]], 0.024, line()));
    const mouth = new THREE.Shape(); mouth.moveTo(-0.17, 0.05); mouth.quadraticCurveTo(0, 0.0, 0.17, 0.05); mouth.bezierCurveTo(0.15, -0.17, -0.15, -0.17, -0.17, 0.05);
    const solid = (shape, color) => new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelSize: 0.016, bevelThickness: 0.014, bevelSegments: 5, curveSegments: 32 }), this.mat(color));
    const smile = solid(mouth, "#7e2019"); smile.position.set(0, 0.97, surface(0, 0.92) - 0.012); smile.rotation.x = 0.2;
    const tongue = this.mesh(new THREE.SphereGeometry(1, 28, 16), this.mat("#f0806b"), 0, 0.885, surface(0, 0.885) + 0.012); tongue.scale.set(0.075, 0.034, 0.012);
    moods.happy.push(smile, tongue);
    // One drop of sweat, only while Puffy is sick.
    const drop = new THREE.Mesh(new THREE.LatheGeometry([[0, -0.07], [0.045, -0.055], [0.06, -0.015], [0.045, 0.03], [0.015, 0.09], [0, 0.115]].map((p) => new THREE.Vector2(...p)), 28), this.mat("#8fd0ee", { roughness: 0.08, clearcoat: 1 }));
    drop.position.set(-0.8, 1.78, surface(-0.8, 1.78) + 0.03); moods.sick.push(drop); this.drop = drop;
    this.moods = moods;
    return [...all, ...Object.values(moods).flat()];
  }

  plaster() {
    const g = new THREE.Group(); const skin = () => this.mat(COLOR.plaster, { roughness: 0.85, clearcoat: 0 });
    g.add(new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.155, 0.036, 6, 0.017), skin()), this.mesh(new RoundedBoxGeometry(0.15, 0.115, 0.03, 4, 0.012), this.mat("#fae0cc", { roughness: 1, clearcoat: 0 }), 0, 0, 0.012));
    for (const x of [-0.17, -0.12, 0.12, 0.17]) for (const y of [-0.035, 0.035]) { const hole = this.mesh(new THREE.CircleGeometry(0.0085, 12), this.mat("#b8734f"), x, y, 0.0185); g.add(hole); }
    const x = 0.46; const y = 2.0; const z = surface(x, y); const e = 0.01;
    g.position.set(x, y, z + 0.012);
    const normal = new THREE.Vector3(-(surface(x + e, y) - z) / e, -(surface(x, y + e) - z) / e, 1).normalize();
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal); g.rotateZ(-0.5);
    return g;
  }

  lamp() {
    const g = new THREE.Group(); const x = -0.62; const y = 0.8; g.position.set(x, y, surface(x, y));
    const ring = this.cylinder(0.075, 0.04, this.steel(), 0, 0, 0); ring.rotation.x = Math.PI / 2;
    this.light = this.mesh(new THREE.SphereGeometry(0.05, 24, 16), this.mat("#ffffff", { emissive: COLOR.fault, emissiveIntensity: 1.2 }), 0, 0, 0.018);
    this.light.scale.z = 0.6; g.add(ring, this.light); return g;
  }

  /** mood: sick, busy or happy. open: show the inside. focus: the part to mark. */
  set({ mood, open, focus }) {
    if (mood && mood !== this.mood) {
      if (mood === "happy" && this.mood && !this.still) this.puff = 1;
      this.mood = mood;
      for (const [name, meshes] of Object.entries(this.moods)) for (const m of meshes) m.visible = name === mood;
      for (const { eye } of this.eyes) eye.visible = mood !== "happy";
      this.light.material.color.set(mood === "happy" ? "#2fbf71" : COLOR.fault); this.light.userData.color.copy(this.light.material.color);
      this.light.material.emissive.set(mood === "happy" ? "#1fae62" : COLOR.fault);
    }
    if (open !== undefined && this.openTarget !== Number(open)) { this.openTarget = Number(open); this.turn = open ? 0.74 : 0.3; }
    if (focus !== undefined) this.focus = focus;
    if (this.still) this.open = this.openTarget;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.host; if (!w || !h) return;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  frame(t) {
    const dt = Math.min(Math.max(t - this.time, 0), 0.05); this.time = t;
    const ease = this.still ? 1 : 1 - Math.exp(-dt * 6);
    // Outside parts move first and inside parts follow; closing runs the same way back.
    const step = dt / 1.5; this.open += Math.max(-step, Math.min(step, this.openTarget - this.open));
    const apart = smooth(0, 0.8, this.open);
    for (const [key, group] of Object.entries(this.parts)) {
      const { away, when, inside } = group.userData;
      group.position.copy(away).multiplyScalar(smooth(when, when + 0.62, this.open));
      if (inside) group.visible = this.open > 0.02;
      const marked = key === this.focus && this.open > 0.45; const quiet = this.focus && !marked && inside && this.open > 0.45;
      group.traverse((o) => {
        if (!o.isMesh) return;
        if (marked) o.material.color.lerp(PuffyScene.FAULT, ease);
        else o.material.color.lerp(quiet ? PuffyScene.quiet(o.userData) : o.userData.color, ease);
      });
    }
    this.life += ((this.mood === "happy" ? 1 : this.mood === "busy" ? 0.65 : 0) - this.life) * ease;
    this.puff = Math.max(0, this.puff - dt / 1.7);
    const pop = this.puff ? Math.exp(-(1 - this.puff) * 4.5) * Math.sin((1 - this.puff) * 20) * 0.13 : 0;
    const breath = this.still ? 0 : this.mood === "sick" ? Math.sin(t * 3.1) * 0.006 + Math.max(0, Math.sin(t * 0.8)) ** 14 * 0.03 : Math.sin(t * 1.6) * 0.011;
    const sag = (1 - this.life) * (1 - apart); const calm = 1 - apart * 0.85;
    this.body.scale.set(1 + sag * 0.045 - (breath * 0.5 + pop * 0.6) * calm, 1 - sag * 0.065 + (breath + pop) * calm, 1 + sag * 0.035 - pop * 0.6 * calm);
    this.body.rotation.z = sag * 0.05;
    const phase = (t + 1) % 4.4; const blink = !this.still && phase < 0.2 ? Math.sin((phase / 0.2) * Math.PI) : 0;
    for (const { lid } of this.eyes) { lid.rotation.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(-0.62, -1.3, smooth(0, 0.65, this.life)), 1.25, blink); }
    this.breathe(t);
    this.contact.scale.set(1 + sag * 0.05, 1, 1);
    this.view(ease); this.drawGuide(); this.renderer.render(this.scene, this.camera); this.label();
  }

  /** The signature move: cheeks fill, then three soft rings leave the nose. */
  breathe(t) {
    const run = this.puff ? 1 - this.puff : 0; const cheeks = this.puff ? Math.sin(Math.min(1, run * 2.4) * Math.PI) : 0;
    for (const cheek of this.cheeks) cheek.scale.set(0.15 + cheeks * 0.05, 0.105 + cheeks * 0.055, 0.02 + cheeks * 0.13);
    this.smoke.forEach((m, i) => {
      const u = Math.min(1, Math.max(0, (run - 0.3 - i * 0.12) / 0.45)); m.visible = u > 0 && u < 1 && this.open < 0.02;
      m.position.set(u * 0.25, 1.24 + u * 0.35, surface(0, 1.24) + 0.2 + u * 1.3); m.scale.setScalar(0.6 + u * 2.2); m.material.opacity = Math.sin(u * Math.PI) * 0.85;
    });
    if (!this.still) this.drop.position.y = 1.78 - ((t * 0.35) % 1) ** 3 * 0.16;
    const stopped = this.focus && this.mood !== "happy"; const end = stopped ? STOPS[this.focus] ?? 1 : 1;
    this.fan.rotation.z = this.still ? 0 : -t * (stopped && this.focus === "filter" ? 1.2 : 5);
    this.beads.visible = this.open > 0.9 && !this.still;
    if (!this.beads.visible) return;
    const m = new THREE.Matrix4(); const n = this.beads.count;
    for (let i = 0; i < n; i += 1) {
      const u = (i / n + t * 0.045) % 1; const size = u > end ? 0 : smooth(0, 0.03, u) * (0.35 + 0.65 * smooth(0, 0.04, end - u));
      m.makeScale(size, size, size).setPosition(this.air.getPointAt(u)); this.beads.setMatrixAt(i, m);
    }
    this.beads.instanceMatrix.needsUpdate = true;
  }

  /** Keep Puffy in the frame at any shape of window. Dragging always wins over the turn. */
  view(ease) {
    const apart = smooth(0, 0.8, this.open); const narrow = this.camera.aspect;
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const width = 1.72 + apart * 1.0; const height = 1.62 + apart * 0.05;
    const angle = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    angle.radius = Math.max(height / half, width / (half * narrow)) + 0.9;
    if (this.turn !== undefined) {
      angle.theta += (this.turn - angle.theta) * ease * 0.6; angle.phi += (1.43 - angle.phi) * ease * 0.6;
      if (Math.abs(this.turn - angle.theta) < 0.004) this.turn = undefined;
    }
    this.controls.target.set(0.14 - 0.16 * apart, 1.28 - 0.05 * apart, 0.34 * apart);
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(angle));
    this.controls.update();
  }

  middle(group) { return new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3()); }

  drawGuide() {
    const group = this.focus && this.parts[this.focus]; const seen = smooth(0.7, 1, this.open);
    this.guide.visible = Boolean(group) && seen > 0 && group.position.length() > 0.3 && this.focus !== "tube";
    if (!this.guide.visible) return;
    const to = this.body.worldToLocal(this.middle(group)); const from = to.clone().sub(group.position);
    const p = this.guide.geometry.attributes.position; p.setXYZ(0, from.x, from.y, from.z); p.setXYZ(1, to.x, to.y, to.z); p.needsUpdate = true;
    this.guide.computeLineDistances(); this.guide.material.opacity = seen;
  }

  label() {
    const group = this.focus && this.open > 0.85 ? this.parts[this.focus] : null;
    if (!group) { this.onLabel?.(null); return; }
    const box = new THREE.Box3().setFromObject(group); const at = box.getCenter(new THREE.Vector3()); at.y = box.max.y; at.project(this.camera);
    this.onLabel?.({ x: (at.x * 0.5 + 0.5) * this.host.clientWidth, y: (-at.y * 0.5 + 0.5) * this.host.clientHeight });
  }

  static FAULT = new THREE.Color(COLOR.fault);
  static quiet(data) { data.quiet ||= data.color.clone().lerp(new THREE.Color("#e4ece9"), 0.3); return data.quiet; }
}
