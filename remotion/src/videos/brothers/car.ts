// The two sculpted cars: paint with drawn panel gaps, glass, lamps, four turning wheels.
import * as THREE from "three";
import { Raw, loadRaw, occluded } from "./actor";

export type CarName = "sport" | "hatch";
export const loadCar = (n: CarName) => loadRaw(n as never);
type M = { parts: { name: string; mat: string; nv: number; ni: number; pos: number; nor: number; col: number; idx: number }[]; wz: number[]; wr: number; wx: number };
const canvas = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = false) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")!); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
type Pt = [number, number];
/** panel gaps seen from the side (z, y) and from above (x, z), metres */
const GAPS: Record<CarName, { side: Pt[][]; top: Pt[][]; handles: Pt[] }> = {
  sport: { side: [[[0.72, 0.9], [0.74, 0.55], [0.66, 0.3]], [[0.66, 0.3], [-0.62, 0.3]], [[-0.62, 0.3], [-0.78, 0.55], [-0.7, 0.93]], [[-1.95, 0.9], [-1.93, 0.62], [-2.3, 0.56]]], top: [[[0.8, 0.74], [0.78, 1.4], [0.58, 1.98], [0, 2.1]], [[0.72, -0.98], [0.66, -2.0], [0, -2.08]], [[0.72, -0.98], [0, -0.98]]], handles: [[-0.45, 0.74]] },
  hatch: { side: [[[0.98, 0.94], [0.95, 0.6], [0.86, 0.28]], [[0.86, 0.28], [-0.15, 0.27]], [[-0.15, 0.27], [-0.15, 1.4]], [[-0.15, 0.27], [-0.78, 0.28], [-0.92, 0.62], [-1.07, 0.75], [-1.07, 1.36]], [[0.86, 1.0], [0.34, 1.385], [-0.95, 1.4]], [[1.5, 0.62], [1.42, 0.3]], [[-1.56, 0.62], [-1.5, 0.3]]], top: [[[0.72, 1.0], [0.7, 1.5], [0.58, 1.72], [0, 1.82]], [[0.72, 1.0], [0, 1.02]]], handles: [[-0.02, 0.83], [-0.93, 0.85]] },
};
const plate = (txt: string, yellow = false) => canvas(512, 112, (g) => { g.fillStyle = yellow ? "#f2c230" : "#f4f3ee"; g.fillRect(0, 0, 512, 112); g.fillStyle = "#1d3f9c"; g.fillRect(0, 0, 44, 112); g.fillStyle = "#111"; g.font = "bold 88px 'DejaVu Sans', Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(txt, 278, 60, 430); }, true);
export class Car {
  root = new THREE.Group(); body = new THREE.Group(); wheels: THREE.Group[] = []; steer: THREE.Group[] = []; wr: number; plateF = new THREE.Group(); lampMat?: THREE.MeshPhysicalMaterial; tailMat?: THREE.MeshPhysicalMaterial;
  constructor(raw: Raw, public name: CarName) {
    const m = raw.meta as unknown as M, buf = raw.buf; this.wr = m.wr; this.root.add(this.body); const wheelParts: THREE.Mesh[] = [], gaps = GAPS[name];
    const side = canvas(2400, 800, (g) => { const S = ([z, y]: Pt): Pt => [(z / 4.8 + 0.5) * 2400, (1 - y / 1.6) * 800]; g.fillStyle = "#fff"; g.fillRect(0, 0, 2400, 800); g.strokeStyle = "#161616"; g.lineWidth = 4; g.lineJoin = "round"; for (const l of gaps.side) { g.beginPath(); l.forEach((p, i) => { const [a, b] = S(p), pr = l[i - 1], nx = l[i + 1]; if (!i) g.moveTo(a, b); else if (!nx) g.lineTo(a, b); else { const q = S(nx); g.quadraticCurveTo(a, b, (a + q[0]) / 2, (b + q[1]) / 2); } void pr; }); g.stroke(); }
      for (const h of gaps.handles) { const [a, b] = S(h); g.fillStyle = "#1c1c1c"; g.beginPath(); if (name === "hatch") g.ellipse(a, b, 27, 23, 0, 0, 7); else g.roundRect(a - 45, b - 11, 90, 22, 11); g.fill(); g.fillStyle = name === "hatch" ? "#4a4a4a" : "#fff"; g.beginPath(); if (name === "hatch") g.ellipse(a, b - 5, 22, 12, 0, 0, 7); else g.roundRect(a - 41, b - 8, 82, 16, 8); g.fill(); } });
    const top = canvas(1000, 2400, (g) => { const S = ([x, z]: Pt, s: number): Pt => [((s * x) / 2 + 0.5) * 1000, (1 - (z / 4.8 + 0.5)) * 2400]; g.fillStyle = "#fff"; g.fillRect(0, 0, 1000, 2400); g.strokeStyle = "#161616"; g.lineWidth = 4; for (const l of gaps.top) for (const s of [1, -1]) { g.beginPath(); l.forEach((p, i) => { const q = S(p, s); i ? g.lineTo(...q) : g.moveTo(...q); }); g.stroke(); } });
    const P = (p: THREE.MeshPhysicalMaterialParameters) => occluded(new THREE.MeshPhysicalMaterial(p)), cache: Record<string, THREE.Material> = {};
    const make: Record<string, () => THREE.Material> = {
      paint: () => { const k = P({ roughness: name === "sport" ? 0.3 : 0.34, metalness: name === "sport" ? 0 : 0.45, clearcoat: 1, clearcoatRoughness: name === "sport" ? 0.03 : 0.09 }), old = k.onBeforeCompile; k.onBeforeCompile = (s, r) => { old(s, r); s.uniforms.sideT = { value: side }; s.uniforms.topT = { value: top };
        s.vertexShader = s.vertexShader.replace("varying vec3 vRest;", "varying vec3 vRest; varying vec3 vRN;").replace("vRest = position;", "vRest = position; vRN = normal;");
        s.fragmentShader = s.fragmentShader.replace("varying vec3 vRest;", "varying vec3 vRest; varying vec3 vRN; uniform sampler2D sideT; uniform sampler2D topT;").replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
          { float a = smoothstep(.5, .6, abs(vRN.x)), b = smoothstep(.62, .72, vRN.y); diffuseColor.rgb *= mix(vec3(1.), texture2D(sideT, vec2(vRest.z / 4.8 + .5, vRest.y / 1.6)).rgb, a) * mix(vec3(1.), texture2D(topT, vec2(vRest.x / 2. + .5, vRest.z / 4.8 + .5)).rgb, b); }`); }; k.customProgramCacheKey = () => "paint"; return k; },
      paintw: () => P({ roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.05, metalness: name === "sport" ? 0 : 0.45 }), trim: () => P({ roughness: 0.55 }), leather: () => P({ roughness: 0.5 }), fabric: () => P({ roughness: 0.95 }), rubber: () => P({ roughness: 0.85 }), gloss: () => P({ roughness: 0.15, clearcoat: 1 }), metal: () => P({ roughness: 0.3, metalness: 0.9 }), rim: () => P({ roughness: 0.35, metalness: 0.3 }),
      lamp: () => (this.lampMat = P({ roughness: 0.08, clearcoat: 1, metalness: 0.5, emissive: 0xfff2d8, emissiveIntensity: 0.15 })), tail: () => (this.tailMat = P({ roughness: 0.15, clearcoat: 1, emissive: 0xff1005, emissiveIntensity: 0.15 })),
      glass: () => new THREE.MeshPhysicalMaterial({ color: 0x1c2a2e, roughness: 0.03, transparent: true, opacity: 0.2, clearcoat: 1, side: THREE.FrontSide, depthWrite: false }), plate: () => P({ roughness: 0.4 }),
    };
    for (const q of m.parts) {
      const g = new THREE.BufferGeometry(), F = (o: number, n: number) => new THREE.BufferAttribute(new Float32Array(buf, o, n * q.nv), n); g.setAttribute("position", F(q.pos, 3)); g.setAttribute("normal", F(q.nor, 3)); g.setAttribute("paint", F(q.col, 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, q.idx, q.ni), 1));
      const mesh = new THREE.Mesh(g, (cache[q.mat] ??= make[q.mat]())); mesh.name = q.name; mesh.castShadow = q.mat !== "glass"; mesh.receiveShadow = q.mat !== "glass"; if (q.mat === "glass") mesh.renderOrder = 5;
      if (["tyre", "rim", "disc", "caliper"].includes(q.name)) wheelParts.push(mesh); else this.body.add(mesh);
      if (q.mat === "plate") { const front = q.name === "plateF", d = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.105), new THREE.MeshStandardMaterial({ map: plate(name === "sport" ? "R1CH 01" : "HU 57 LE", name === "sport"), roughness: 0.4 })); g.computeBoundingBox(); const b = g.boundingBox!; d.position.set(0, (b.min.y + b.max.y) / 2, front ? b.max.z + 0.002 : b.min.z - 0.002); if (!front) { d.rotation.y = Math.PI; this.body.add(d); } else { const pv = this.plateF; pv.position.set(0.22, (b.min.y + b.max.y) / 2, b.max.z); mesh.position.copy(pv.position).negate(); d.position.sub(pv.position); pv.add(mesh, d); this.body.add(pv); } }
    }
    for (const z of m.wz) for (const s of [1, -1]) { const st = new THREE.Group(), sp = new THREE.Group(); st.position.set(s * m.wx, m.wr, z); for (const w of wheelParts) { const c = w.clone(); (c.name === "caliper" ? st : sp).add(c); } if (s < 0) st.scale.x = -1; st.add(sp); this.root.add(st); this.wheels.push(sp); if (z > 0) this.steer.push(st); }
  }
  /** rolled = metres driven; pitch/bounce of the body on its springs */
  update(rolled: number, turn = 0, pitch = 0, bounce = 0, roll = 0) { for (const w of this.wheels) w.rotation.x = rolled / this.wr; for (const s of this.steer) s.rotation.y = THREE.MathUtils.degToRad(turn); this.body.rotation.set(THREE.MathUtils.degToRad(pitch), 0, THREE.MathUtils.degToRad(roll)); this.body.position.y = bounce; }
}
