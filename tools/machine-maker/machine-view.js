import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { buildSimple } from "./simple.js";
import { COLOR, drawsSlowly, smooth, Studio } from "./studio.js";
import { readMachine } from "./machine-spec.js";

const FAULT = new THREE.Color(COLOR.fault); const PALE = new THREE.Color("#e4ece9");

/**
 * A machine in 3D, built from ready-made parts, in any element with a size.
 *
 * :param host: The element to draw in.
 * :param onLabel: Told {part, x, y} of the marked part while it can be seen, or null. Use it to place your own label.
 * :param onPart: Told the part a visitor clicked.
 */
export class MachineView extends Studio {
  constructor(host, { onLabel = () => {}, onPart = () => {} } = {}) {
    const slow = drawsSlowly(); const r = new THREE.WebGLRenderer({ antialias: !slow, alpha: true });
    r.setPixelRatio(Math.min(devicePixelRatio, slow ? 1 : 2)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.VSMShadowMap;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.1; r.domElement.setAttribute("aria-hidden", "true");
    super(r);
    Object.assign(this, { host, onLabel, onPart, renderer: r, parts: {}, machine: null, marked: null, isOpen: false, open: 0, time: 0, light: slow, due: 3 });
    host.append(r.domElement); this.body = new THREE.Group(); this.scene.add(this.body);
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60); this.camera.position.setFromSphericalCoords(8.6, 1.36, -0.5);
    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, { enablePan: false, enableZoom: false, minPolarAngle: 0.95, maxPolarAngle: 1.6, minAzimuthAngle: -1.25, maxAzimuthAngle: 1.25, enableDamping: !slow });
    this.controls.addEventListener("start", () => { this.turn = undefined; }); // dragging always wins over the turn
    this.controls.addEventListener("change", () => { this.due = Math.max(this.due, 1); });
    let down = null;
    r.domElement.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
    r.domElement.addEventListener("pointerup", (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; const part = this.partAt(e); if (part) this.onPart(part); });
    if (slow) this.simplify();
    this.sizes = new ResizeObserver(() => this.resize()); this.sizes.observe(host);
    this.seen = new IntersectionObserver(([on]) => r.setAnimationLoop(on.isIntersecting ? (now) => this.frame(now / 1000) : null)); this.seen.observe(host);
    this.resize();
  }

  /** Draw a machine. It builds itself part by part, unless the visitor asked for less motion. Returns what was really drawn. */
  show(spec) {
    const machine = readMachine(spec); this.clear();
    this.body = new THREE.Group(); this.parts = {}; this.machine = machine; this.top = buildSimple(this, machine).top; this.scene.add(this.body);
    this.marked = null; this.isOpen = false; this.open = 0; this.due = 3; this.turn = -0.5; this.born = this.still || this.light ? undefined : this.time + 0.2;
    return machine;
  }

  /** Take the machine apart, or put it back together. */
  setOpen(open) { this.isOpen = open; this.due = 3; this.turn = open ? -1.08 : -0.5; if (!open) this.marked = null; }

  /** Mark one part in red, and open the machine if the part is inside. Returns false when there is no such part. */
  point(id) {
    const part = this.machine?.parts.find((p) => p.id === id); if (!part) return false;
    this.marked = id; this.due = 3; if (part.place === "inside") this.setOpen(true); return true;
  }

  partAt({ clientX, clientY }) {
    const box = this.renderer.domElement.getBoundingClientRect(); const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2), this.camera);
    for (const { object } of ray.intersectObject(this.body)) {
      let o = object; while (o.parent && o.parent !== this.body) o = o.parent;
      if (!o.visible) continue; const id = Object.keys(this.parts).find((k) => this.parts[k] === o);
      return this.machine.parts.find((p) => p.id === id) ?? null; // the housing is not a part, and hides what is behind it
    }
    return null;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.host; if (!w || !h) return;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.due = 3;
  }

  frame(t) {
    const dt = Math.min(Math.max(t - this.time, 0), 0.05); this.time = t; if (!this.machine || (this.light && this.due <= 0)) return; this.due -= 1;
    const now = this.still || this.light; const ease = now ? 1 : 1 - Math.exp(-dt * 6); const goal = this.isOpen ? 1 : 0;
    this.open = now ? goal : this.open + Math.max(-dt / 1.5, Math.min(dt / 1.5, goal - this.open));
    for (const [id, group] of Object.entries(this.parts)) {
      const { away, when, inside } = group.userData; group.position.copy(away).multiplyScalar(smooth(when, 1, this.open)); if (inside) group.visible = this.open > 0.22;
      const on = id === this.marked; const quiet = this.marked && !on && inside;
      group.traverse((o) => { if (!o.isMesh) return; const own = o.userData.color; o.material.color.lerp(on ? FAULT : quiet ? own.clone().lerp(PALE, 0.3) : own, ease); });
    }
    this.assemble(t); // after the loop above, so the inside can be seen while the machine is being built
    this.look(ease); this.renderer.render(this.scene, this.camera); this.label();
  }

  /** The frame first, then the parts inside, then the cover, then what is on the outside. */
  assemble(t) {
    if (this.born === undefined) return;
    const turn = ([key, { userData }]) => key === "chassis" ? 0 : key === "back" ? 1 : userData.inside ? 2 : key === "front" ? 3 : 4; let busy = false;
    Object.entries(this.parts).sort((a, b) => turn(a) - turn(b)).forEach(([, group], i) => {
      const u = Math.min(1, Math.max(0, (t - this.born - i * 0.16) / 0.45)); if (u < 1) busy = true;
      group.scale.setScalar(Math.max(0.001, 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2));
      if (group.userData.inside) group.visible = true;
    });
    if (!busy) { this.born = undefined; for (const g of Object.values(this.parts)) if (g.userData.inside) g.visible = this.open > 0.22; }
  }

  /** Keep the whole machine in view at any shape of window. */
  look(ease) {
    const apart = smooth(0.1, 0.95, this.open); const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)); const low = Math.min(1, (this.top + 0.75) / 3.1);
    const angle = new THREE.Spherical().setFromVector3(this.camera.position.clone().sub(this.controls.target));
    if (this.turn !== undefined) { angle.theta += (this.turn - angle.theta) * (ease === 1 ? 1 : ease * 0.6); if (Math.abs(this.turn - angle.theta) < 0.006) this.turn = undefined; } // from the side, so the front does not hide the inside
    angle.radius = Math.max(((1.78 + apart * 0.12) * Math.max(0.74, low)) / half, (1.5 + apart * 1.5) / (half * this.camera.aspect)) + 0.9;
    this.controls.target.set(0, (1.4 + 0.1 * apart) * Math.max(0.6, low), 0.2 * apart);
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(angle)); this.controls.update();
  }

  label() {
    const group = this.marked && this.parts[this.marked]; if (!group || (group.userData.inside && this.open < 0.85)) { this.onLabel(null); return; }
    const box = new THREE.Box3().setFromObject(group); const { mark } = group.userData; const at = mark ? mark.clone().add(group.position) : box.getCenter(new THREE.Vector3()).setY(box.max.y);
    const v = at.project(this.camera);
    this.onLabel({ part: this.machine.parts.find((p) => p.id === this.marked), x: (v.x * 0.5 + 0.5) * this.host.clientWidth, y: (-v.y * 0.5 + 0.5) * this.host.clientHeight });
  }

  clear() { this.scene.remove(this.body); this.body.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
  /** Call this when your page removes the view. */
  dispose() { this.renderer.setAnimationLoop(null); this.sizes.disconnect(); this.seen.disconnect(); this.controls.dispose(); this.clear(); this.renderer.dispose(); this.renderer.domElement.remove(); }
}
