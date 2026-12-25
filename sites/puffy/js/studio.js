import * as THREE from "three";

export const COLOR = { cream: "#ffefcf", case: "#eef0ea", panel: "#39474a", vent: "#93a09c", teal: "#12766c", ink: "#14211f", steel: "#d5dcda", rubber: "#2b3d3a", foam: "#8d9c97", bed: "#4f9ecb", copper: "#d98d5f", hose: "#9fdccd", fault: "#e03a22" };
export const smooth = (from, to, x) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };

function rounded(w, h, r) {
  const s = new THREE.Shape(); const x = w / 2 - r; const y = h / 2 - r;
  s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI); s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2); s.closePath();
  return s;
}

/** Does this browser draw 3D without a graphics chip? Then one full picture can block the page for seconds. */
export function drawsSlowly() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2"); if (!gl) return false;
    const info = gl.getExtension("WEBGL_debug_renderer_info"); const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch { return false; }
}

/** A lit scene and the tools to model things in it. The machine and Puffy each stand in their own. */
export class Studio {
  constructor(renderer) { this.scene = new THREE.Scene(); this.still = matchMedia("(prefers-reduced-motion: reduce)").matches; this.studio(renderer); }

  /** A photo studio made of light panels, so glossy parts reflect clean softboxes. */
  studio(renderer) {
    const room = new THREE.Scene();
    room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: "#b9c4bd", side: THREE.BackSide })));
    for (const [x, y, z, w, h, power, tint = "#ffffff"] of [[-6, 6, 7, 5, 6, 7], [8, 4, 3, 2.2, 7, 5, "#fff1dc"], [0, 10, 0, 9, 6, 4], [-8, 3, -5, 3, 7, 4, "#d8f4ee"], [5, 2, -8, 6, 4, 2.5]]) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(power), side: THREE.DoubleSide }));
      panel.position.set(x, y, z); panel.lookAt(0, 1.4, 0); room.add(panel);
    }
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pmrem.fromScene(room, 0.012).texture; this.scene.environmentIntensity = 0.8; pmrem.dispose();
    const key = new THREE.DirectionalLight("#fff2e0", 2.0);
    key.position.set(-2.2, 6.4, 6.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 9; key.shadow.blurSamples = 20; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -2.5, near: 1, far: 18 });
    this.key = key; this.scene.add(key);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 64), new THREE.ShadowMaterial({ color: "#0b4a42", opacity: 0.2 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; this.scene.add(floor);
    // The dark patch right under the body, which makes things sit on the floor.
    const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
    const fade = g.createRadialGradient(128, 128, 10, 128, 128, 126); fade.addColorStop(0, "rgba(6,54,48,.62)"); fade.addColorStop(0.55, "rgba(6,54,48,.26)"); fade.addColorStop(1, "rgba(6,54,48,0)");
    g.fillStyle = fade; g.fillRect(0, 0, 256, 256);
    this.contact = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.3), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    this.contact.rotation.x = -Math.PI / 2; this.contact.position.set(0, 0.004, 0); this.scene.add(this.contact);
  }

  /** Cheaper shadows for a computer that cannot keep up. */
  simplify() { const { shadow } = this.key; shadow.map?.dispose(); shadow.map = null; shadow.mapPass?.dispose(); shadow.mapPass = null; shadow.mapSize.set(512, 512); shadow.radius = 3; shadow.blurSamples = 6; this.still = true; }

  mat(color, extra = {}) { return new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.28, ...extra }); }
  steel() { return this.mat(COLOR.steel, { metalness: 0.9, roughness: 0.24, clearcoat: 0 }); }
  rubber() { return this.mat(COLOR.rubber, { roughness: 0.75, clearcoat: 0 }); }
  mesh(geometry, material, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); return m; }
  cylinder(r, h, material, x, y, z, bevel = 0.02) {
    const pts = [[0, -h / 2], [r - bevel, -h / 2], [r - bevel * 0.3, -h / 2 + bevel * 0.3], [r, -h / 2 + bevel], [r, h / 2 - bevel], [r - bevel * 0.3, h / 2 - bevel * 0.3], [r - bevel, h / 2], [0, h / 2]];
    return this.mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 56), material, x, y, z);
  }
  pipe(points, r, material, closed = false) { return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed), closed ? 200 : 72, r, 14, closed), material); }

  /** A spring or a coiled pipe standing on y. */
  coil(x, y, z, radius, height, turns, r, material) {
    const pts = Array.from({ length: turns * 14 + 1 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return [x + Math.cos(a) * radius, y + (i / (turns * 14)) * height, z + Math.sin(a) * radius]; });
    return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), turns * 22, r, 8), material);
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
  /** Something round that points out of a front panel. */
  dial(r, h, material, x, y, z, bevel) { const m = this.cylinder(r, h, material, x, y, z, bevel); m.rotation.x = Math.PI / 2; return m; }
  /** Half of a cabinet: a hollow ring closed by a soft-edged face. */
  shell(from, depth, faceAt, { w, h, y }) {
    const ring = rounded(w, h, 0.2); ring.holes.push(rounded(w - 0.14, h - 0.14, 0.14)); const b = 0.07;
    return [this.mesh(new THREE.ExtrudeGeometry(ring, { depth, bevelEnabled: false, curveSegments: 16 }), this.plastic(), 0, y, from),
      this.mesh(new THREE.ExtrudeGeometry(rounded(w - 2 * b, h - 2 * b, 0.2 - b), { depth: 0.02, bevelSize: b, bevelThickness: b, bevelSegments: 8, curveSegments: 16 }), this.plastic(), 0, y, faceAt)];
  }
}
