import * as THREE from "three";
import { COLOR, Studio } from "./studio.js";

// Puffy full of air, and how flat it goes when it is sick.
const BODY = { a: 1.2, b: 1.18, c: 1.14, y: 1.18, n: 2.15 };
const FLAT = { a: 1.32, b: 0.58, c: 1.12 };

/** Where a point of the full body goes when Puffy is flat: lower, and wider at the bottom. */
function flatten(x, y, z) {
  const up = (y - BODY.y) / BODY.b; const spread = 0.92 - 0.2 * up;
  return new THREE.Vector3((x / BODY.a) * FLAT.a * spread, FLAT.b * (1 + up), (z / BODY.c) * FLAT.c * spread);
}
/** A point on the front of the skin at x, y. `sag` is 0 when full and 1 when flat. */
function skin(x, y, sag) {
  const { a, b, c, n } = BODY;
  const z = c * Math.max(0, 1 - Math.abs(x / a) ** n - Math.abs((y - BODY.y) / b) ** n) ** (1 / n);
  return new THREE.Vector3(x, y, z).lerp(flatten(x, y, z), sag);
}

/** The round body. It also carries its flat shape, so Puffy can deflate. */
function balloon() {
  const { a, b, c, n } = BODY; const size = [a, b, c];
  const g = new THREE.SphereGeometry(1, 96, 96);
  const p = g.attributes.position; const normal = g.attributes.normal; const v = new THREE.Vector3();
  const flat = p.clone(); const flatNormal = normal.clone();
  for (let i = 0; i < p.count; i += 1) {
    v.fromBufferAttribute(p, i);
    const r = size.reduce((sum, s, k) => sum + Math.abs(v.getComponent(k) / s) ** n, 0) ** (-1 / n);
    v.multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z);
    const f = flatten(v.x, v.y + BODY.y, v.z); flat.setXYZ(i, f.x, f.y - BODY.y, f.z);
    const [nx, ny, nz] = size.map((s, k) => Math.sign(v.getComponent(k)) * Math.abs(v.getComponent(k) / s) ** (n - 1) / s);
    v.set(nx, ny, nz).normalize(); normal.setXYZ(i, v.x, v.y, v.z);
    // The flat shape is close to a squashed one, tipped up a little by the wide bottom.
    v.set(nx * (a / FLAT.a), ny * (b / FLAT.b) + 0.16, nz * (c / FLAT.c)).normalize(); flatNormal.setXYZ(i, v.x, v.y, v.z);
  }
  g.morphAttributes.position = [flat]; g.morphAttributes.normal = [flatNormal];
  return g;
}

/** Puffy, the small helper beside the machine: flat when the machine is broken, round when it works. */
export class Puffy extends Studio {
  constructor(renderer) {
    super(renderer);
    Object.assign(this, { mood: "", sag: 1, rise: 0, pins: [], puff: 0, gaze: { x: 0, y: 0 }, lean: { x: 0, v: 0 }, whip: { x: 0, v: 0 } });
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);
    this.camera.position.set(-2.2, 2.6, 8.4); this.camera.lookAt(0, 1.45, 0);
    this.body = new THREE.Group(); this.scene.add(this.body);
    this.skin = this.mesh(balloon(), this.mat(COLOR.cream, { roughness: 0.5, clearcoat: 0.25 }), 0, BODY.y, 0);
    const teal = this.mat(COLOR.teal); const nut = new THREE.Group(); nut.add(this.cylinder(0.185, 0.09, this.steel(), 0, 0, 0, 0.03));
    this.body.add(this.skin, this.pin(nut, 0, BODY.y + BODY.b), this.pin(this.neckGroup = this.neck(teal), 0, BODY.y + BODY.b));
    this.face();
    this.body.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    this.rings(); this.shape();
  }

  /** Keep something on Puffy's skin at x, y, whatever shape the body has. */
  pin(object, x, y, { flatY = y, looks = 1 } = {}) { this.pins.push({ object, x, y, flatY, looks }); return object; }

  /** The tube in two shapes, upright and flopped over, with a rolled lip at its end. */
  neck(material) {
    const line = (points) => new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(...q)));
    this.upright = line([[0, -0.04, 0], [0, 0.1, 0], [0.01, 0.22, 0], [0.02, 0.34, 0]]); this.flopped = line([[0, -0.04, 0], [0.04, 0.17, 0], [0.3, 0.27, 0.05], [0.52, 0.12, 0.1]]);
    const g = new THREE.TubeGeometry(this.upright, 48, 0.125, 28); const f = new THREE.TubeGeometry(this.flopped, 48, 0.125, 28);
    g.morphAttributes.position = [f.attributes.position]; g.morphAttributes.normal = [f.attributes.normal];
    this.hose = new THREE.Mesh(g, material); this.lip = new THREE.Group();
    this.lip.add(new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.04, 20, 48), material), this.mesh(new THREE.CircleGeometry(0.13, 40), this.mat("#0a2a27", { side: THREE.DoubleSide, roughness: 1, clearcoat: 0 })));
    const group = new THREE.Group(); group.add(this.hose, this.lip); return group;
  }

  /** The three soft rings that leave the tube when Puffy puffs. */
  rings() {
    this.smoke = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 16, 48), new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0, roughness: 1, depthWrite: false })); m.visible = false; m.rotation.x = Math.PI / 2; this.body.add(m); return m; });
  }

  /** Two eyes and a mouth. Nothing else, so the shape of the body does the talking. */
  face() {
    const ink = () => this.mat(COLOR.ink, { roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 });
    const moods = { sick: [], busy: [], happy: [] }; this.eyes = [];
    const arc = (up) => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.034, 16, 40, Math.PI), ink()); if (!up) m.rotation.z = Math.PI; g.add(m);
      for (const x of [-0.12, 0.12]) g.add(this.mesh(new THREE.SphereGeometry(0.034, 16, 12), ink(), x, 0, 0)); return g; };
    for (const side of [-1, 1]) {
      const eye = new THREE.Group(); const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), ink()); ball.scale.set(0.15, 0.195, 0.075);
      const shine = this.mesh(new THREE.SphereGeometry(1, 20, 14), this.mat("#ffffff", { emissive: "#ffffff", emissiveIntensity: 0.7 }), -0.045, 0.08, 0.062); shine.scale.set(0.043, 0.043, 0.016);
      eye.add(ball, shine); this.eyes.push(eye); this.pin(eye, side * 0.36, 1.345);
      const shut = new THREE.Group(); const lash = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.2, 8, 20), ink()); lash.rotation.z = Math.PI / 2 - side * 0.3; lash.scale.z = 0.6; shut.add(lash);
      moods.sick.push(this.pin(shut, side * 0.36, 1.32, { flatY: 1.2 }));
    }
    const flat = new THREE.Group(); const line = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.12, 8, 16), ink()); line.rotation.z = Math.PI / 2; flat.add(line);
    moods.sick.push(this.pin(arc(true), 0, 0.96, { flatY: 0.68, looks: 0.7 })); moods.busy.push(this.pin(flat, 0, 1.0, { looks: 0.7 })); moods.happy.push(this.pin(arc(false), 0, 1.03, { looks: 0.7 }));
    this.moods = moods;
    this.body.add(...this.eyes, ...Object.values(moods).flat());
  }

  /** mood: sick, busy or happy. */
  set(mood) {
    if (mood === this.mood) return;
    if (mood === "happy" && this.mood) this.celebrate();
    this.mood = mood;
    for (const [name, meshes] of Object.entries(this.moods)) for (const m of meshes) m.visible = name === mood;
    for (const eye of this.eyes) eye.visible = mood !== "sick";
  }
  celebrate() { if (!this.still) this.puff = 1; }

  /** Where Puffy looks: at you most of the time, then at the machine, the words or up in the air. A new look every couple of seconds. */
  looking(t) {
    const spots = { sick: [[0, 0], [-0.1, -0.03], [0, 0], [0.08, -0.03]], busy: [[0.1, 0.05], [-0.22, 0.04], [0.06, 0.1], [-0.1, 0]], happy: [[0, 0], [-0.2, 0.05], [0, 0.02], [0.08, 0.05], [-0.08, 0]] }[this.mood] || [[0, 0]];
    return spots[Math.floor(t / (this.mood === "busy" ? 1.3 : 2.1)) % spots.length];
  }
  /** Follow a target like a soft spring, so things swing a little past it and settle. */
  spring(s, target, dt, stiff, damp) { s.v += ((target - s.x) * stiff - s.v * damp) * dt; s.x += s.v * dt; return s.x; }

  update(t, dt) {
    const { still, mood } = this; const target = { sick: 1, busy: 0.3, happy: 0 }[mood];
    // Now and then a flat Puffy tries to blow itself up, and sinks back with a sigh.
    const u = ((t + 2.2) % 5.6) / 1.9; const tries = !still && mood === "sick" && u < 1 ? Math.sin(u * Math.PI) ** 2 * 0.24 : 0;
    this.rise += (target - this.rise) * (still ? 1 : 1 - Math.exp(-dt * 3.6)); this.sag = this.rise - tries;
    const [lookX, lookY] = still ? [0, 0] : this.looking(t); const turn = 1 - Math.exp(-dt * 11);
    this.gaze.x += (lookX - this.gaze.x) * turn; this.gaze.y += (lookY - this.gaze.y) * turn;

    // The signature move: crouch, jump, land, wobble, and three soft rings leave the tube.
    this.puff = Math.max(0, this.puff - dt / 1.9); const run = this.puff ? 1 - this.puff : 0; let hop = 0; let squash = 0;
    if (this.puff) {
      if (run < 0.1) squash = -0.2 * Math.sin((run / 0.1) * Math.PI * 0.5);
      else if (run < 0.36) { const k = (run - 0.1) / 0.26; hop = Math.sin(k * Math.PI) * 0.42; squash = 0.15 * Math.cos(k * Math.PI) ** 2 * (k < 0.5 ? 1 : 0.6); }
      else { const k = run - 0.36; squash = -0.2 * Math.exp(-k * 8) * Math.cos(k * 26); }
    }
    // Small moves that never stop: breathing, little bounces while it works, a slow happy sway.
    const beat = still ? 0 : mood === "busy" ? Math.abs(Math.sin(t * 3.1)) : 0; hop += beat * 0.05; if (mood === "busy" && !still) squash += (beat - 0.5) * 0.045;
    const breath = still ? 0 : mood === "sick" ? Math.max(0, Math.sin(t * 1.3)) ** 3 * 0.035 : Math.sin(t * 2.1) * 0.022;
    const sway = still ? 0 : (mood === "happy" ? Math.sin(t * 1.7) * 0.06 : mood === "busy" ? Math.sin(t * 3.1) * 0.045 : Math.sin(t * 0.8) * 0.02) - this.gaze.x * 0.22;
    const lean = still ? 0 : this.spring(this.lean, sway, dt, 60, 7);
    const whip = still ? 0 : this.spring(this.whip, -lean * 1.5 - this.lean.v * 0.12, dt, 110, 6);
    const tall = 1 + breath + squash; const wide = 1 - (breath + squash) * 0.55;
    this.body.scale.set(wide, tall, wide); this.body.position.y = hop; this.body.rotation.set(0, this.gaze.x * 0.9, lean);
    this.shape(); this.neckGroup.rotation.z = Math.max(-0.7, Math.min(0.7, whip));

    // Blinks, sometimes two in a row. While it jumps the eyes are wide open.
    const cycle = t + 1; const two = Math.floor(cycle / 3.7) % 3 === 1; const phase = cycle % 3.7; const at = phase < 0.17 ? phase : two && phase > 0.3 && phase < 0.47 ? phase - 0.3 : 0;
    const blink = still ? 0 : Math.sin((at / 0.17) * Math.PI); const wideOpen = hop > 0.12 ? 1.1 : 1;
    for (const eye of this.eyes) eye.scale.set(1, (1 - blink * 0.9) * wideOpen, 1);
    const grin = 1 + (hop > 0.1 ? 0.25 : 0); for (const m of this.moods.happy) m.scale.setScalar(grin);
    this.smoke.forEach((m, i) => {
      const k = Math.min(1, Math.max(0, (run - 0.25 - i * 0.14) / 0.45)); m.visible = k > 0 && k < 1;
      m.position.set(0.04 + k * 0.1, THREE.MathUtils.lerp(BODY.y + BODY.b, FLAT.b * 2, this.sag) + 0.4 + k * 0.75, 0); m.scale.setScalar(0.9 + k * 1.3); m.material.opacity = Math.sin(k * Math.PI) * 0.95;
    });
    this.contact.scale.setScalar((1 + this.sag * 0.12) * (1 - hop * 0.45)); this.contact.material.opacity = 1 - hop * 0.7;
  }

  /** Give the skin, the face and the tube the shape that fits the mood. */
  shape() {
    const { sag } = this; const e = 0.02; const forward = new THREE.Vector3(0, 0, 1); const top = BODY.y + BODY.b;
    this.skin.morphTargetInfluences[0] = this.hose.morphTargetInfluences[0] = sag;
    for (const { object, x: homeX, y: fullY, flatY, looks } of this.pins) {
      const x = fullY < top ? homeX + this.gaze.x * looks : homeX; const y = THREE.MathUtils.lerp(fullY, flatY, sag) + (fullY < top ? this.gaze.y * looks : 0);
      if (fullY >= top) { object.position.set(0, THREE.MathUtils.lerp(top, FLAT.b * 2, sag) - 0.01, 0); continue; }
      const normal = skin(x + e, y, sag).sub(skin(x - e, y, sag)).cross(skin(x, y + e, sag).sub(skin(x, y - e, sag))).normalize();
      object.position.copy(skin(x, y, sag)); object.quaternion.setFromUnitVectors(forward, normal);
    }
    const end = this.upright.getPoint(1).lerp(this.flopped.getPoint(1), sag); const way = this.upright.getTangent(1).lerp(this.flopped.getTangent(1), sag).normalize();
    this.lip.position.copy(end); this.lip.quaternion.setFromUnitVectors(forward, way);
  }
}
