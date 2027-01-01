// Loads a sculpted character (modeling/brothers) and puppets it: bones, eyes with lids, brows, a mouth that talks.
import * as THREE from "three";
import { staticFile } from "remotion";

export type Who = "fade" | "curly" | "rich" | "lady";
type Part = { name: string; mat: string; nv: number; ni: number; pos: number; nor: number; col: number; si: number; sw: number; idx: number };
type Meta = { bones: { name: string; parent: string | null; head: number[] }[]; parts: Part[]; facemap: { x0: number; x1: number; y0: number; y1: number; nx: number; ny: number; z: number[] } };
export type Raw = { meta: Meta; buf: ArrayBuffer };
export const loadRaw = async (who: Who): Promise<Raw> => {
  const [meta, buf] = await Promise.all([fetch(staticFile(`brothers/${who}.json`)).then((r) => r.json()), fetch(staticFile(`brothers/${who}.bin`)).then((r) => r.arrayBuffer())]);
  return { meta, buf };
};
const D = THREE.MathUtils.degToRad, clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, HB = 1.62;

/** vertex alpha = baked occlusion: darkens the ambient light fully and the sun a little; skin gets a warm terminator */
export const occluded = <M extends THREE.MeshStandardMaterial>(m: M, skin = 0): M => {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 paint; varying vec4 vPaint; varying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPaint = paint; vRest = position;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vPaint; varying vec3 vRest;")
      .replace("#include <color_fragment>", "diffuseColor.rgb *= vPaint.rgb;" + (m.userData.weave ? `{ vec3 w = vRest * ${m.userData.weave}.0; float fw = clamp(1.0 - fwidth(w.y) * .5, 0.0, 1.0); diffuseColor.rgb *= 1.0 + fw * .16 * sin(w.x + w.z) * sin(w.y); }` : ""))
      .replace("#include <aomap_fragment>", `float occ = vPaint.a; reflectedLight.indirectDiffuse *= ${skin ? "mix(vec3(occ), vec3(1.0), vec3(.5,.32,.25)) * 1.15" : "occ"}; reflectedLight.indirectSpecular *= occ * occ; reflectedLight.directDiffuse *= mix(.55, 1.0, occ); reflectedLight.directSpecular *= occ;`);
    if (skin) s.fragmentShader = s.fragmentShader.replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { float nl = dot(normal, directionalLights[0].direction); float band = smoothstep(-.35, .05, nl) * (1.0 - smoothstep(.05, .45, nl)); reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(.15, .05, .03) * band; }
      #endif`);
  };
  m.customProgramCacheKey = () => `occ${skin}${m.userData.weave ?? 0}`; return m;
};
export const LOGO = "GanpeR";
let logoTex: THREE.Texture | undefined;
const logo = () => { if (logoTex) return logoTex; const c = document.createElement("canvas"); c.width = 512; c.height = 128; const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.font = "bold 104px Georgia, 'DejaVu Serif', serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(LOGO, 256, 66, 500); logoTex = new THREE.CanvasTexture(c); logoTex.anisotropy = 8; return logoTex; };
/** embroidered word at the chest or down the thigh, projected from the front in the rest pose */
const printed = (m: THREE.MeshPhysicalMaterial, where: "chest" | "leg") => { const old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old(s, r); s.uniforms.logo = { value: logo() };
  const uv = where === "chest" ? "vec2((vRest.x + .155) / .115, (vRest.y - 1.318) / .029)" : "vec2((.80 - vRest.y) / .125, (vRest.x + .168) / .031)";
  s.fragmentShader = s.fragmentShader.replace("varying vec3 vRest;", "varying vec3 vRest; uniform sampler2D logo;").replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
  { vec2 q = ${uv}; float k = texture2D(logo, clamp(q, 0., 1.)).a * step(0., q.x) * step(q.x, 1.) * step(0., q.y) * step(q.y, 1.) * step(.0, vRest.z); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9), k); }`); }; m.customProgramCacheKey = () => "print" + where; return m; };
const phys = (p: THREE.MeshPhysicalMaterialParameters, skin = 0, weave = 0) => { const m = new THREE.MeshPhysicalMaterial(p); if (weave) m.userData.weave = weave; return occluded(m, skin); };
const MATS: Record<string, () => THREE.Material> = {
  skin: () => phys({ roughness: 0.5, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color(1, 0.55, 0.4) }, 1),
  hair: () => phys({ roughness: 0.42, sheen: 0.35, sheenRoughness: 0.35, sheenColor: new THREE.Color(0.5, 0.42, 0.36) }),
  fabric: () => phys({ roughness: 0.92, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color(0.14, 0.11, 0.1) }, 0, 900),
  suit: () => phys({ roughness: 0.8, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.5, 0.4, 0.28) }, 0, 1300),
  shirt: () => phys({ roughness: 0.75 }), leather: () => phys({ roughness: 0.38 }), rubber: () => phys({ roughness: 0.7 }),
  gold: () => phys({ roughness: 0.22, metalness: 1 }), gloss: () => phys({ roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 }),
};
const eyeTexture = (iris: string, who = "") => {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d")!; g.fillStyle = "#f4efe9"; g.fillRect(0, 0, 1024, 512);
  const cx = 256, cy = 256, r = 76; // centre of the texture's +z point on a three sphere (u = .25)
  const k = g.createRadialGradient(cx, cy, 8, cx, cy, r); k.addColorStop(0, iris); k.addColorStop(0.72, iris); k.addColorStop(1, "#120803"); g.fillStyle = k; g.beginPath(); g.ellipse(cx, cy, r, r, 0, 0, 7); g.fill();
  g.globalAlpha = 0.35; g.strokeStyle = "#c98a4b"; for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.283; g.beginPath(); g.moveTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34); g.lineTo(cx + Math.cos(a) * 64, cy + Math.sin(a) * 64); g.lineWidth = 2; g.stroke(); } g.globalAlpha = 1;
  g.fillStyle = "#050303"; g.beginPath(); g.ellipse(cx, cy, 34, 34, 0, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};

export type Face = { open?: number; wide?: number; smile?: number; browUp?: number; browIn?: number; lid?: number; lowLid?: number; lookX?: number; lookY?: number };
/** joint angles in degrees; arms: [raise forward, raise sideways, twist]; missing joints rest */
export type Pose = { y?: number; lean?: number; tilt?: number; turn?: number; chest?: number; chestTurn?: number; nod?: number; yaw?: number; roll?: number;
  armL?: V; armR?: V; foreL?: V; foreR?: V; handL?: V; handR?: V; legL?: V; legR?: V; shinL?: number; shinR?: number; footL?: number; footR?: number };
export type V = [number, number, number];

const NU = 25, RINGS = 9; // mouth: rings of the lips from the outside in, then the cavity
export class Actor {
  root = new THREE.Group(); private hole = { value: new THREE.Vector4(0.03, 0, -0.07, 0) }; bones: Record<string, THREE.Bone> = {}; eyes: THREE.Mesh[] = []; lids: THREE.Mesh[] = []; lows: THREE.Mesh[] = []; brows: THREE.Object3D[] = [];
  private mouth: THREE.Mesh; private teeth: THREE.Mesh; private tongue: THREE.Mesh; private fm: Meta["facemap"]; private rest: Record<string, THREE.Vector3> = {};
  constructor(raw: Raw, public who: Who) {
    const { meta, buf } = raw, list: THREE.Bone[] = []; this.fm = meta.facemap;
    for (const b of meta.bones) { const o = new THREE.Bone(); o.name = b.name; const h = new THREE.Vector3(...(b.head as V)), p = b.parent ? this.rest[b.parent] : new THREE.Vector3(); this.rest[b.name] = h; o.position.copy(h).sub(p); (b.parent ? this.bones[b.parent] : this.root).add(o); this.bones[b.name] = o; list.push(o); }
    this.root.updateMatrixWorld(true); const skel = new THREE.Skeleton(list), mats: Record<string, THREE.Material> = {};
    for (const q of meta.parts) {
      const g = new THREE.BufferGeometry(), F = (o: number, n: number) => new Float32Array(buf, o, n * q.nv);
      g.setAttribute("position", new THREE.BufferAttribute(F(q.pos, 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(F(q.nor, 3), 3)); g.setAttribute("paint", new THREE.BufferAttribute(F(q.col, 4), 4)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, q.idx, q.ni), 1));
      const pr = q.mat === "fabric" && (q.name === "hoodie" ? "chest" : q.name === "pants" ? "leg" : 0), m = pr ? printed(MATS.fabric() as THREE.MeshPhysicalMaterial, pr) : (mats[q.mat] ??= MATS[q.mat]()); let mesh: THREE.Mesh;
      if (q.name.startsWith("brow")) { // brows move on their own pivot
        mesh = new THREE.Mesh(g, m); const s = q.name === "browL" ? 1 : -1, pv = new THREE.Group(); pv.position.set(s * 0.045, HB + 0.07, 0.11).sub(this.rest.head); mesh.position.set(-s * 0.045, -HB - 0.07, -0.11); pv.add(mesh); pv.userData.y = pv.position.y; this.bones.head.add(pv); this.brows.push(pv);
      } else {
        g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint16Array(buf, q.si, 4 * q.nv), 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(F(q.sw, 4), 4));
        const sm = new THREE.SkinnedMesh(g, m); sm.bind(skel, new THREE.Matrix4()); sm.frustumCulled = false; mesh = sm; this.root.add(sm);
      }
      if (q.name === "head" || q.name === "beard") mesh.material = this.cut(q.mat); mesh.castShadow = mesh.receiveShadow = true; mesh.name = q.name;
    }
    const skinc = { fade: [0.6, 0.3, 0.165], curly: [0.56, 0.275, 0.15], rich: [0.66, 0.36, 0.215], lady: [0.55, 0.28, 0.2] }[who] as V, head = this.bones.head, off = new THREE.Vector3(0, HB, 0).sub(this.rest.head);
    const white = (g: THREE.BufferGeometry, ao = 1) => { const n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([1, 1, 1, ao], i * 4); g.setAttribute("paint", new THREE.BufferAttribute(a, 4)); return g; };
    const ball = new THREE.SphereGeometry(0.0275, 40, 28), em = new THREE.MeshPhysicalMaterial({ map: eyeTexture(who === "rich" ? "#5b3a1e" : "#4a2a14"), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.02 });
    const cap = (top: boolean) => white(new THREE.SphereGeometry(0.0296, 36, 18, 0, Math.PI * 2, top ? 0 : Math.PI / 2, Math.PI / 2), 0.8), lm = MATS.skin() as THREE.MeshPhysicalMaterial; lm.color.setRGB(...(skinc.map((v) => v * 0.97) as V)); lm.side = THREE.DoubleSide;
    for (const s of [1, -1]) {
      const c = new THREE.Vector3(s * 0.0455, 0.02, 0.0965).add(off), e = new THREE.Mesh(ball, em); e.position.copy(c); e.rotation.order = "YXZ"; head.add(e); this.eyes.push(e);
      for (const top of [true, false]) { const l = new THREE.Mesh(cap(top), lm); l.position.copy(c); l.castShadow = false; head.add(l); (top ? this.lids : this.lows).push(l);
        if (top) { const r = new THREE.Mesh(white(new THREE.TorusGeometry(0.0297, who === "lady" ? 0.0022 : 0.0013, 6, 40, Math.PI)), new THREE.MeshStandardMaterial({ color: 0x0b0605, roughness: 0.6 })); r.rotation.x = Math.PI / 2; l.add(r); } }
    }
    const lip = MATS.skin() as THREE.MeshPhysicalMaterial; lip.color.setRGB(...({ fade: [0.33, 0.11, 0.075], curly: [0.31, 0.1, 0.07], rich: [0.5, 0.2, 0.14], lady: [0.55, 0.045, 0.05] }[who] as V)); lip.roughness = who === "lady" ? 0.25 : 0.42; lip.side = THREE.DoubleSide;
    const g = new THREE.BufferGeometry(), n = NU * 2 * RINGS, col = new Float32Array(n * 4), ix: number[] = [];
    for (let r = 0; r < RINGS; r++) for (let i = 0; i < NU * 2; i++) { const d = r < 6 ? 1 : [0.25, 0.08, 0.03][r - 6]; col.set([d, d, d, r < 6 ? 1 : 0.3], (r * NU * 2 + i) * 4); }
    for (let r = 0; r < RINGS - 1; r++) for (let i = 0; i < NU * 2; i++) { const a = r * NU * 2 + i, b = r * NU * 2 + ((i + 1) % (NU * 2)); ix.push(a, b, a + NU * 2, b, b + NU * 2, a + NU * 2); }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("paint", new THREE.BufferAttribute(col, 4)); g.setIndex(ix);
    this.mouth = new THREE.Mesh(g, lip); this.mouth.position.copy(off); this.mouth.frustumCulled = false; head.add(this.mouth);
    this.teeth = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.011, 28, 1, false, -1.25, 2.5), new THREE.MeshStandardMaterial({ color: 0xf3ece0, roughness: 0.3, side: THREE.DoubleSide })); head.add(this.teeth);
    this.tongue = new THREE.Mesh(new THREE.SphereGeometry(0.017, 20, 14), new THREE.MeshStandardMaterial({ color: 0x9c3a35, roughness: 0.4 })); this.tongue.scale.set(1.1, 0.5, 1.1); head.add(this.tongue); this.teeth.userData.o = off;
    this.pose({}); this.face({});
  }
  /** material whose pixels behind the open lips are cut away, so the mouth is a real hole */
  private cut(mat: string) { const m = MATS[mat]() as THREE.MeshPhysicalMaterial, old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old(s, r); s.uniforms.hole = this.hole; s.fragmentShader = s.fragmentShader.replace("varying vec3 vRest;", "varying vec3 vRest; uniform vec4 hole;").replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
    { float s = vRest.x / hole.x, c = 1. - s * s; if (hole.y > .0008 && c > 0. && vRest.z > .05 && abs(vRest.y - ${HB} - hole.z - hole.w * s * s) < hole.y * pow(c, .375) * 1.02 + .0012) discard; }`); }; m.customProgramCacheKey = () => "cut" + mat; return m; }
  private z(x: number, y: number) { const f = this.fm, u = clamp(((x - f.x0) / (f.x1 - f.x0)) * (f.nx - 1), 0, f.nx - 1.001), v = clamp(((y - f.y0) / (f.y1 - f.y0)) * (f.ny - 1), 0, f.ny - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, Z = (p: number, q: number) => f.z[q * f.nx + p]; return mix(mix(Z(i, j), Z(i + 1, j), a), mix(Z(i, j + 1), Z(i + 1, j + 1), a), b); }
  face(f: Face) {
    const open = clamp(f.open ?? 0, 0, 1), wide = f.wide ?? 0, smile = f.smile ?? 0.35, lady = this.who === "lady";
    const w = 0.0265 * (1 + 0.28 * wide + 0.3 * Math.max(0, smile)), h = open * 0.0165, y0 = -0.0715 - h * 0.45, full = lady ? 1.25 : 1, P = this.mouth.geometry.attributes.position as THREE.BufferAttribute;
    // rings: height of the lip outline (0 = opening edge, 1 = outer edge) and how far it stands out
    const R = [[1.12, -0.003], [1, 0.0005], [0.72, 0.0045], [0.4, 0.006], [0.12, 0.0045], [0, 0.0005], [0, -0.006], [-0.1, -0.022], [-1, -0.036]];
    for (let r = 0; r < RINGS; r++) for (let i = 0; i < NU * 2; i++) {
      const top = i < NU, u = top ? i / (NU - 1) : 1 - (i - NU) / (NU - 1), s = u * 2 - 1, c = Math.sqrt(Math.max(0, 1 - s * s)), bow = top ? 1 - 0.22 * Math.exp(-((s / 0.16) ** 2)) + 0.1 * Math.exp(-(((Math.abs(s) - 0.28) / 0.16) ** 2)) : 1.12;
      const [k, out] = R[r], thick = 0.0074 * full * bow * Math.pow(c, 0.8), x = s * w * (1 + 0.03 * Math.max(0, k)), corner = smile * 0.0105 * s * s * (s * s > 0 ? 1 : 0), edge = (top ? 1 : -1) * (h * Math.pow(c, 0.75) + 0.0002 + Math.max(0, k) * thick) * (k < 0 ? Math.max(0, 1 + k) : 1);
      const y = y0 + edge + corner; P.setXYZ(r * NU * 2 + i, x, y, this.z(x, clamp(y, -0.13, -0.03)) + out * (r < 6 ? Math.pow(c, 0.5) * full : 1));
    }
    P.needsUpdate = true; this.hole.value.set(w, h, y0, smile * 0.0105); this.mouth.geometry.computeVertexNormals();
    const o = this.teeth.userData.o as THREE.Vector3, zc = this.z(0, -0.0715); this.teeth.visible = this.tongue.visible = open > 0.12; this.teeth.scale.set(w / 0.036, 1, 1); this.teeth.position.set(0, -0.0715 + h * 0.5 - 0.0035 + 0.2 * smile * 0.006, zc - 0.038).add(o); this.tongue.position.set(0, y0 - h * 0.95, zc - 0.022).add(o);
    const lx = D((f.lookX ?? 0) * 1), ly = D(-(f.lookY ?? 0)); for (const e of this.eyes) e.rotation.set(ly, lx, 0);
    const lid = clamp(f.lid ?? 0.34, 0, 1), low = clamp(f.lowLid ?? 0.22 + 0.15 * Math.max(0, smile), 0, 1);
    for (const l of this.lids) l.rotation.x = D(mix(-52, 24, lid)) + ly * 0.5 * (1 - lid); for (const l of this.lows) l.rotation.x = D(mix(50, 4, low));
    this.brows.forEach((b, i) => { const s = i ? -1 : 1; b.position.y = b.userData.y + 0.011 * (f.browUp ?? 0); b.rotation.z = s * D(14 * (f.browIn ?? 0)); });
  }
  pose(p: Pose) {
    const b = this.bones, R = (n: string, v?: V) => { const a = v ?? [0, 0, 0], s = n.endsWith("L") ? 1 : -1; b[n].rotation.set(D(-a[0]), D(s * a[2]), D(s * a[1]), "ZXY"); };
    b.hips.position.y = this.rest.hips.y + (p.y ?? 0); b.hips.rotation.set(0, 0, D(p.tilt ?? 0)); b.spine.rotation.set(D(p.lean ?? 0), D(p.turn ?? 0), 0); b.chest.rotation.set(D(p.chest ?? 0), D(p.chestTurn ?? 0), D(-(p.tilt ?? 0)));
    b.neck.rotation.set(D((p.nod ?? 0) * 0.4), D((p.yaw ?? 0) * 0.4), D((p.roll ?? 0) * 0.4)); b.head.rotation.set(D((p.nod ?? 0) * 0.6), D((p.yaw ?? 0) * 0.6), D((p.roll ?? 0) * 0.6));
    for (const n of ["armL", "armR", "foreL", "foreR", "handL", "handR", "legL", "legR"] as const) R(n, p[n]);
    b.shinL.rotation.x = D(p.shinL ?? 0); b.shinR.rotation.x = D(p.shinR ?? 0); b.footL.rotation.x = D(p.footL ?? 0); b.footR.rotation.x = D(p.footR ?? 0);
  }
}
