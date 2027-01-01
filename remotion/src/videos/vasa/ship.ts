// The Vasa in the final look: lofted oak hull, red upperworks, gold carvings, gunports that flip open, sails that
// unfurl, Swedish flags. Ship space: waterline y = 0, bow toward -z, port = -x (same axes and sizes as story.ts).
// Only 4 of her 10 sails were set in 1628: foresail, fore topsail, main topsail and the mizzen. The rest stay furled.
import * as THREE from "three";
import { Batch, V, boxGeo, lam, quad } from "../bridge/build";
import { beamHD, ctex, jit, planksHD, rep } from "../bridge/paint";
import { twoTone } from "../bridge/shade";
import { NOINK } from "../bridge/ink";
import type { ShipState } from "./story";

// ---------------- hull shape ----------------
const BOW = -27, STERN = 24, KEEL = -4.8, BEAM = 5.9;
const c01 = (x: number) => Math.max(0, Math.min(1, x));
const sstep = (x: number) => { const u = c01(x); return u * u * (3 - 2 * u); };
/** the lines of a wooden ship curve up toward both ends */
const sheer = (z: number) => 0.0019 * (z + 3) ** 2;
/** half breadth at station z, height y */
const half = (z: number, y: number) => {
  const sec = y < 1.5 ? Math.sin((Math.PI / 2) * c01((y - KEEL) / (1.5 - KEEL))) ** 0.62 : 1 - 0.021 * (y - 1.5); // round bilge, tumblehome
  const fb = c01((-6 - z) / (-6 - BOW));
  const bow = (1 - fb ** 2.3) ** (y > 1.5 ? 0.62 : 0.62 + 0.3 * c01((1.5 - y) / 6));
  const fs = c01((z - 8) / (STERN - 8));
  return BEAM * sec * bow * (1 - (y > 1.5 ? 0.14 : 0.14 + 0.5 * c01((1.5 - y) / 5)) * fs * fs);
};
/** decks from bow to stern: [z0, z1, deck height]; the bulwark is 1.25 m higher */
const LEVELS: [number, number, number][] = [[BOW, -14.5, 9.1], [-14.5, 3.5, 7.2], [3.5, 11, 9.7], [11, 17.5, 12.1], [17.5, STERN, 14.3]];
const WALL = 1.25;
export const DECK_Y = 7.2; // main deck, for the cast
export const PORTS: { z: number; y: number }[] = [2, 5].flatMap((y) => Array.from({ length: 10 }, (_, i) => ({ z: -11 + 3 * i, y })));
const MASTS = [{ z: -15.5, h: 31, d: 9.1 }, { z: 0, h: 38, d: 7.2 }, { z: 14.3, h: 21, d: 12.1 }];

// ---------------- paint ----------------
/** long painted strakes with seams and nail heads, 512 px = 2 m */
const boards = (key: string, cols: string[], seam: string) => ctex(key, 1024, 512, (g, r) => {
  for (let i = 0; i < 6; i++) {
    const y = (i * 512) / 6, h = 512 / 6;
    g.fillStyle = jit(r, cols[Math.floor(r() * cols.length)], 0.07, 3, 0.08); g.fillRect(0, y, 1024, h + 1);
    for (let k = 0; k < 5; k++) { g.fillStyle = r() < 0.4 ? "rgba(255,225,190,.10)" : "rgba(40,10,10,.12)"; g.fillRect(r() * 900, y + 10 + r() * (h - 20), 150 + r() * 350, 2.5); }
    g.fillStyle = "rgba(255,235,205,.28)"; g.fillRect(0, y + 4, 1024, 3);
    g.fillStyle = seam; g.fillRect(0, y - 2, 1024, 5);
    const j = 100 + r() * 800; g.fillRect(j, y, 4, h);
    for (const q of [-16, 20]) { g.beginPath(); g.arc(j + q, y + h / 2, 5, 0, 7); g.fill(); }
  }
});
const sailTex = () => ctex("vasaSail", 1024, 1024, (g, r) => {
  for (let i = 0; i < 9; i++) {
    const x = (i * 1024) / 9;
    g.fillStyle = jit(r, "#e9dcc0", 0.025, 3, 0.1); g.fillRect(x, 0, 115, 1024);
    g.fillStyle = "rgba(120,88,60,.55)"; g.fillRect(x - 1.5, 0, 3.5, 1024);
    g.fillStyle = "rgba(120,88,60,.22)"; g.fillRect(x + 9, 0, 2, 1024);
  }
  g.fillStyle = "rgba(125,92,62,.5)"; for (const y of [60, 960]) g.fillRect(0, y, 1024, 4);
  for (let i = 0; i < 18; i++) { g.fillStyle = "#8a6a48"; g.fillRect(24 + i * 57, 210, 5, 46); } // reef points
  for (const [x, y] of [[240, 620], [770, 430]]) { // two mended patches
    g.save(); g.translate(x, y); g.rotate(0.08); g.fillStyle = "#d8c6a0"; g.fillRect(0, 0, 120, 100); g.strokeStyle = "#8a6a48"; g.lineWidth = 4; g.setLineDash([12, 9]); g.strokeRect(5, 5, 110, 90); g.restore();
  }
});
/** blue with a gold cross: Sweden's flag in 1628 too */
const flagTex = () => ctex("vasaFlag", 512, 320, (g) => {
  g.fillStyle = "#2a5ca6"; g.fillRect(0, 0, 512, 320);
  g.fillStyle = "#f2b62c"; g.fillRect(0, 128, 512, 64); g.fillRect(150, 0, 64, 320);
  g.globalCompositeOperation = "destination-out"; // swallow-tailed war flag with a tongue
  for (const y of [128, 192]) { g.beginPath(); g.moveTo(512, y - 64); g.lineTo(512, y + 64); g.lineTo(360, y); g.closePath(); if (y === 128) { g.beginPath(); g.moveTo(512, 20); g.lineTo(512, 130); g.lineTo(370, 128); } else { g.beginPath(); g.moveTo(512, 190); g.lineTo(512, 300); g.lineTo(370, 192); } g.closePath(); g.fill(); }
});
/** shrouds with ratlines: a triangle of rope, u across the feet, v up */
const netTex = () => ctex("vasaNet", 512, 1024, (g) => {
  g.strokeStyle = "#2b2028"; g.lineCap = "round";
  for (let i = 0; i < 6; i++) { g.lineWidth = 9; g.beginPath(); g.moveTo(10 + i * 98.4, 1024); g.lineTo(226 + i * 12, 0); g.stroke(); }
  g.lineWidth = 5;
  for (let k = 1; k < 24; k++) { const v = k / 24, y = 1024 * (1 - v); g.beginPath(); g.moveTo(10 + 216 * v, y); g.quadraticCurveTo(256, y + 8, 502 - 216 * v, y); g.stroke(); }
});
/** leaded windows between gold figures on red, for the stern and the galleries */
const galleryTex = (key: string, n: number, rows: number) => ctex(key, 1024, 1024, (g) => {
  g.fillStyle = "#a33324"; g.fillRect(0, 0, 1024, 1024);
  const W = 1024 / n, H = 1024 / rows, ink = "#2a1620";
  for (let j = 0; j < rows; j++) {
    g.fillStyle = "#e0a32c"; g.fillRect(0, j * H, 1024, H * 0.1); g.fillStyle = ink; g.fillRect(0, j * H + H * 0.1, 1024, 5);
    for (let i = 0; i < n; i++) {
      const x = i * W + W / 2, y = j * H + H * 0.56;
      if ((i + j) % 2) { // window
        g.fillStyle = ink; g.fillRect(x - W * 0.36, y - H * 0.34, W * 0.72, H * 0.7);
        g.fillStyle = "#e0a32c"; g.fillRect(x - W * 0.33, y - H * 0.31, W * 0.66, H * 0.64);
        g.fillStyle = "#35506e"; g.fillRect(x - W * 0.26, y - H * 0.25, W * 0.52, H * 0.52);
        g.fillStyle = "rgba(190,225,245,.5)"; g.beginPath(); g.moveTo(x - W * 0.26, y + H * 0.1); g.lineTo(x + W * 0.05, y - H * 0.25); g.lineTo(x + W * 0.2, y - H * 0.25); g.lineTo(x - W * 0.26, y + H * 0.27); g.fill();
        g.strokeStyle = ink; g.lineWidth = 5; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(x + k * W * 0.09, y - H * 0.25); g.lineTo(x + k * W * 0.09, y + H * 0.27); g.stroke(); }
        g.beginPath(); g.moveTo(x - W * 0.26, y); g.lineTo(x + W * 0.26, y); g.stroke();
      } else { // carved figure
        g.fillStyle = "#efb73c"; g.strokeStyle = ink; g.lineWidth = 7; g.lineJoin = "round";
        g.beginPath(); g.moveTo(x - W * 0.2, y + H * 0.34); g.quadraticCurveTo(x - W * 0.06, y, x - W * 0.17, y - H * 0.1); g.lineTo(x + W * 0.17, y - H * 0.1); g.quadraticCurveTo(x + W * 0.06, y, x + W * 0.2, y + H * 0.34); g.closePath(); g.fill(); g.stroke();
        g.beginPath(); g.ellipse(x, y - H * 0.2, W * 0.12, H * 0.1, 0, 0, 7); g.fill(); g.stroke();
      }
    }
  }
});

const M = () => ({
  oak: lam("vasaOak", () => ({ map: beamHD(), color: "#cdb49a", side: THREE.DoubleSide })),
  wale: lam("vasaWale", () => ({ map: beamHD(), color: "#7d5a44" })),
  tar: lam("vasaTar", () => ({ map: beamHD(), color: "#5d4a44", side: THREE.DoubleSide })),
  red: lam("vasaRed", () => ({ map: boards("vasaRed", ["#a5402f", "#9c392b", "#ad4836"], "#4a1712"), side: THREE.DoubleSide })),
  deck: lam("planksHD", () => ({ map: planksHD() })),
  spar: lam("vasaSpar", () => ({ map: rep(beamHD(), 0.3, 0.5), color: "#c99a6c" })),
  rope: lam("vasaRope", () => ({ color: "#35282c" })),
  roll: lam("vasaRoll", () => ({ color: "#dccba8" })),
  hole: lam("vasaHole", () => ({ color: "#1b1216" })),
  lid: lam("vasaLid", () => ({ color: "#a23527" })),
  sail: lam("vasaSail", () => ({ map: sailTex(), side: THREE.DoubleSide })),
  stern: lam("vasaStern", () => ({ map: galleryTex("vasaStern", 7, 5), side: THREE.DoubleSide })),
  gal: lam("vasaGal", () => ({ map: galleryTex("vasaGal", 4, 2) })),
});
const phong = (color: string, specular: string, shininess: number) => twoTone(new THREE.MeshPhongMaterial({ color, specular, shininess }), 0.4);

// ---------------- geometry helpers ----------------
/** smooth grid P(u, v), u, v in 0..1, uv supplied by the caller; `flip` turns it inside out */
const grid = (nu: number, nv: number, P: (u: number, v: number) => THREE.Vector3, uv: (p: THREE.Vector3, u: number, v: number) => [number, number], flip = false) => {
  const pos: number[] = [], uvs: number[] = [], idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = P(i / nu, j / nv); pos.push(p.x, p.y, p.z); uvs.push(...uv(p, i / nu, j / nv)); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = b + nu + 1, d = a + nu + 1;
    if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
};
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const hullUV = (p: THREE.Vector3): [number, number] => [p.z / 5, (p.y - sheer(p.z)) / 2.1];
/** hull skin between two heights (above the sheer line) from z0 to z1, pushed out by `off` */
const skin = (b: Batch, mat: THREE.Material, z0: number, z1: number, y0: number, y1: number, off = 0) => {
  const nz = Math.max(2, Math.ceil((z1 - z0) / 1)), ny = Math.max(1, Math.ceil((y1 - y0) / 0.8));
  for (const s of [-1, 1]) b.add(grid(nz, ny, (u, v) => {
    const z = lerp(z0, z1, u), y = lerp(y0, y1, v) + (y0 > 0 ? sheer(z) : v * sheer(z));
    return V(s * (half(z, y) + off), y, z);
  }, hullUV, s > 0), mat);
};
/** raised strake following the sheer: outer face plus top and bottom. `soft` (m) bevels it so shallow that the crease
 *  ink skips it: thin ledges 100 m away otherwise draw dashed lines */
const wale = (b: Batch, mat: THREE.Material, z0: number, z1: number, y: number, h: number, t: number, soft = 0) => {
  skin(b, mat, z0, z1, y, y + h, t);
  const nz = Math.ceil(z1 - z0);
  for (const s of [-1, 1]) for (const top of [true, false]) b.add(grid(nz, 1, (u, v) => {
    const z = lerp(z0, z1, u), yy = (top ? y + h + soft * (1 - v) : y - soft * (1 - v)) + sheer(z);
    return V(s * (half(z, yy) + lerp(soft ? 0.005 : -0.12, t, v)), yy, z);
  }, (p) => [p.z / 4, p.x / 4], (s > 0) !== top), mat);
};
const rod = (a: THREE.Vector3, c: THREE.Vector3, r0: number, r1 = r0, seg = 10) => {
  const d = c.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), seg, 1);
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)));
  return g;
};
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);

type Sail = { mesh: THREE.Mesh; roll: THREE.Object3D; w0: number; w1: number; drop: number; belly: number; lateen: boolean };
type Flag = { mesh: THREE.Mesh; l: number; h: number };

export class Ship {
  root = new THREE.Group();
  private lids: THREE.InstancedMesh; private guns: THREE.InstancedMesh;
  private gold: THREE.InstancedMesh; private goldAt: THREE.Matrix4[] = []; private lion: THREE.Group;
  private sails: Sail[] = []; private flags: Flag[] = [];
  private m = new THREE.Matrix4(); private n = new THREE.Matrix4();

  constructor() {
    const R = this.root, m = M(), b = new Batch();
    const goldM = phong("#e0a22c", "#ffe9a8", 40), bronze = phong("#b9812f", "#ffe2a0", 50);

    // ---- hull: tarred bottom, oak sides, red upperworks stepped up to the stern ----
    skin(b, m.tar, BOW, STERN, KEEL, 0.55);
    skin(b, m.oak, BOW, STERN, 0.55, 7.1);
    for (const [z0, z1, d] of LEVELS) { skin(b, m.red, z0, z1, 7.1, d + WALL); wale(b, goldM, z0, z1, d + WALL - 0.02, 0.24, 0.16); }
    for (const [y, h] of [[0.45, 0.42], [3.35, 0.38], [6.75, 0.42]]) wale(b, m.wale, BOW + 0.15, STERN, y, h, 0.17, 0.42);
    wale(b, goldM, 3.5, STERN, 9.55, 0.2, 0.13); wale(b, goldM, 11, STERN, 11.95, 0.2, 0.13);
    // vertical ribs on the red upperworks
    for (const [z0, z1, d] of LEVELS) for (let z = Math.ceil((z0 + 0.8) / 2.1) * 2.1; z < z1 - 0.5; z += 2.1) for (const s of [-1, 1]) {
      const y0 = 7.2 + sheer(z), y1 = d + WALL + sheer(z), x = (y: number) => s * (half(z, y) + 0.07);
      if (half(z, y0) > 1.2) b.add(rod(V(x(y0), y0, z), V(x(y1), y1, z), 0.13, 0.13, 4), m.lid);
    }
    b.add(rod(V(0, KEEL, BOW + 1.5), V(0, 11.6, BOW - 0.1), 0.42, 0.34, 6), m.wale); // stem post

    // ---- decks, bulkheads, stern ----
    for (const [z0, z1, d] of LEVELS) {
      b.add(grid(Math.ceil(z1 - z0), 1, (u, v) => { const z = lerp(z0, z1, u), y = d + sheer(z); return V((v * 2 - 1) * Math.max(0.01, half(z, y) - 0.1), y, z); }, (p) => [p.x / 2, p.z / 2]), m.deck);
    }
    const bulk = (z: number, y0: number, y1: number, dir: number) => {
      const w = half(z, y0) - 0.08, w1 = half(z, y1) - 0.08, a = V(-w, y0, z), c = V(w, y0, z), d = V(w1, y1, z), e = V(-w1, y1, z);
      b.add(dir > 0 ? quad(a, c, d, e, w / 2, 1) : quad(c, a, e, d, w / 2, 1), m.red);
      b.add(at(new THREE.BoxGeometry(1.3, 1.9, 0.16), 0, y0 + 0.95, z), m.wale);
      b.add(at(new THREE.BoxGeometry(2 * w1, 0.2, 0.3), 0, y1, z), goldM);
    };
    LEVELS.forEach(([z0, , d], i) => { if (i) { const p = LEVELS[i - 1][2]; bulk(z0, Math.min(p, d) + sheer(z0), Math.max(p, d) + sheer(z0), p > d ? 1 : -1); } });
    const sternW = (y: number) => half(STERN, y), SY = 15.55 + sheer(STERN);
    b.add(grid(10, 12, (u, v) => { const y = lerp(2.2, SY, v); return V(-(u * 2 - 1) * sternW(y), y, STERN); }, (_p, u, v) => [u, v], true), m.stern);
    b.add(grid(10, 6, (u, v) => { const y = lerp(KEEL, 2.2, v); return V(-(u * 2 - 1) * sternW(y), y, STERN); }, (p) => [p.x / 5, p.y / 2.1], true), m.tar);
    b.add(grid(14, 2, (u, v) => { const a = Math.PI * u, w = sternW(SY); return V(Math.cos(a) * w * v, SY + Math.sin(a) * 2.4 * v, STERN); }, (_p, u, v) => [u, v * 0.2], true), goldM);
    b.add(boxGeo(V(-0.3, KEEL, STERN), V(0.3, 4.5, STERN + 1.3), 3, true), m.wale); // rudder
    // quarter galleries with little domes
    for (const s of [-1, 1]) {
      const x = half(20, 9), g0 = (y0: number, y1: number, w: number, z0: number, z1: number, mat: THREE.Material) =>
        b.add(boxGeo(V(s > 0 ? x - 0.5 : -x - w, y0, z0), V(s > 0 ? x + w : -x + 0.5, y1, z1), 0, true), mat);
      g0(7.9, 11.3, 1.15, 17.2, 23.4, m.gal); g0(7.5, 7.9, 1.35, 17, 23.6, goldM); g0(11.3, 11.65, 1.4, 16.9, 23.7, goldM);
      for (const z of [18.5, 22.1]) {
        b.add(at(new THREE.SphereGeometry(1.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.25, 1), s * (x + 0.25), 11.65, z), m.lid);
        b.add(at(new THREE.ConeGeometry(0.28, 1.0, 8), s * (x + 0.25), 13.5, z), goldM);
      }
      b.add(at(new THREE.ConeGeometry(1.2, 2.6, 10).scale(0.8, 1, 2).rotateX(Math.PI), s * (x + 0.1), 6.2, 20.3), goldM);
    }
    // beakhead: rails sweeping forward from the bow, grating on top
    const tip = V(0, 9.3, BOW - 7.5);
    for (const s of [-1, 1]) for (const [y, r] of [[8.0, 0.2], [9.9, 0.17]]) b.add(rod(V(s * half(-25, y), y, -25), tip.clone().add(V(s * 0.25, (y - 8) * 0.35, 0)), r, r * 0.8, 6), y > 9 ? goldM : m.wale);
    b.add(rod(V(0, 6.2, BOW + 0.3), tip, 0.5, 0.3, 6), m.wale);
    b.add(quad(V(-2.1, 8.9, -25.4), V(2.1, 8.9, -25.4), V(0.25, 9.4, tip.z), V(-0.25, 9.4, tip.z), 1.5, 3), m.deck);
    // deck fittings: gratings, capstan, stern lantern
    for (const z of [-10.5, -6.5, -2.8]) { b.add(boxGeo(V(-1.3, 7.2, z - 0.9), V(1.3, 7.5, z + 0.9), 1.6), m.wale); b.add(boxGeo(V(-1.05, 7.5, z - 0.68), V(1.05, 7.54, z + 0.68), 0), m.hole); }
    b.add(at(new THREE.CylinderGeometry(0.35, 0.55, 1.1, 10), 0, 7.8, 2.0), m.wale); b.add(at(new THREE.CylinderGeometry(0.65, 0.65, 0.3, 10), 0, 8.45, 2.0), m.spar);
    b.add(rod(V(0, SY + 2.2, STERN), V(0, SY + 3.6, STERN + 0.9), 0.1), goldM);
    b.add(at(new THREE.CylinderGeometry(0.75, 0.5, 1.4, 8), 0, SY + 4.3, STERN + 1), phong("#f6dc8c", "#ffffff", 60)); b.add(at(new THREE.ConeGeometry(0.9, 0.8, 8), 0, SY + 5.4, STERN + 1), goldM);

    // ---- gunports: dark openings in red frames; lids and bronze guns are posed in update() ----
    for (const p of PORTS) for (const s of [-1, 1]) {
      const y = p.y + sheer(p.z), x = s * half(p.z, y);
      b.add(at(new THREE.BoxGeometry(0.3, 1.45, 1.45), x, y, p.z), m.lid);
      b.add(at(new THREE.BoxGeometry(0.36, 1.1, 1.1), x, y, p.z), m.hole);
    }
    const inst = (g: THREE.BufferGeometry, mat: THREE.Material, n: number) => { const i = new THREE.InstancedMesh(g, mat, n); i.castShadow = i.receiveShadow = true; i.frustumCulled = false; R.add(i); return i; };
    this.lids = inst(at(new THREE.BoxGeometry(0.16, 1.2, 1.25), 0, -0.6, 0), m.lid, 40);
    const barrel = new THREE.LatheGeometry(([[0, 0], [0.3, 0], [0.34, 0.12], [0.29, 0.3], [0.24, 1.55], [0.33, 1.68], [0.35, 1.85], [0.28, 1.95], [0.15, 1.95], [0.13, 1.6], [0, 1.6]] as const).map(([x, y]) => new THREE.Vector2(x, y)), 12);
    this.guns = inst(barrel.rotateZ(-Math.PI / 2), bronze, 40); // muzzle toward +x

    // ---- carvings: robed figures along the upperworks, lion at the bow ----
    const robe = new THREE.LatheGeometry(([[0, 0], [0.42, 0], [0.34, 0.25], [0.2, 0.75], [0.3, 1.05], [0.27, 1.2], [0.1, 1.28], [0.1, 1.3], [0.22, 1.42], [0.25, 1.6], [0.18, 1.78], [0.2, 1.84], [0.05, 2.02], [0, 2.02]] as const).map(([x, y]) => new THREE.Vector2(x, y)), 10);
    const put = (x: number, y: number, z: number, k: number) => this.goldAt.push(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion(), V(k, k, k)));
    for (const s of [-1, 1]) {
      const row = (z0: number, z1: number, dz: number, y: number, k: number, off = 0.2) => { for (let z = z0; z <= z1; z += dz) { const yy = y + sheer(z); put(s * (half(z, yy + 0.8) + off), yy, z, k); } };
      row(4.6, 16.4, 1.5, 7.55, 0.9); row(4.6, 10.4, 1.45, 11.1, 0.62, -0.1); row(12.2, 23.4, 1.5, 9.95, 0.9); row(11.8, 17, 1.3, 13.5, 0.62, -0.1); row(18.4, 23.6, 1.3, 12.35, 1.15); row(18.2, 23.8, 1.4, 15.7, 0.75, -0.1);
      for (const z of [17.3, 19.3, 21.3, 23.3]) put(s * (half(20, 9) + 1.25), 8.2, z, 1.2);
      row(-25, -15.5, 1.9, 7.6, 0.75);
    }
    for (let i = 0; i < 7; i++) { const a = (Math.PI * (i + 0.5)) / 7; put(Math.cos(a) * sternW(SY) * 0.97, SY + Math.sin(a) * 2.3, STERN, 0.95); }
    this.gold = inst(robe, goldM, this.goldAt.length);
    this.lion = new THREE.Group(); this.lion.position.copy(tip).add(V(0, 0.3, 0.2));
    const lg = new Batch();
    lg.add(new THREE.CapsuleGeometry(0.55, 1.7, 5, 12).rotateX(-0.75).translate(0, 0.5, 0.5), goldM); // body, rearing forward
    lg.add(new THREE.IcosahedronGeometry(0.95, 0).scale(1, 1.05, 0.7).translate(0, 1.65, -0.6), phong("#c07a22", "#ffd890", 30)); // mane
    lg.add(new THREE.SphereGeometry(0.58, 14, 10).translate(0, 1.65, -1.05), goldM); lg.add(new THREE.SphereGeometry(0.27, 10, 8).scale(1.2, 0.8, 1).translate(0, 1.48, -1.55), goldM);
    for (const s of [-1, 1]) { lg.add(new THREE.SphereGeometry(0.08, 8, 6).translate(s * 0.24, 1.85, -1.54), m.hole); lg.add(rod(V(s * 0.45, 0.9, -0.2), V(s * 0.5, 0.55, -1.5), 0.2, 0.17, 8), goldM); }
    lg.build(this.lion); R.add(this.lion);

    // ---- masts, yards, tops, rigging ----
    const ropes = new Batch(), nets = new THREE.Group(), BR = -0.2; // yards braced round for wind on the starboard quarter
    const netM = lam("vasaNet", () => ({ map: netTex(), alphaTest: 0.4, side: THREE.DoubleSide }));
    const yard = (z: number, y: number, len: number, drop: number, w1: number, set: boolean, belly: number) => {
      const g = new THREE.Group(); g.position.set(0, y, z - 0.75); g.rotation.y = BR; R.add(g);
      const yb = new Batch();
      for (const s of [-1, 1]) yb.add(rod(V(0, 0, 0), V(s * len / 2, 0, 0), 0.3, 0.13, 8), m.spar);
      yb.build(g);
      const roll = new THREE.Group(), rb = new Batch(); // furled sail: a lumpy roll lashed to the yard
      const nl = Math.round(len / 1.5);
      for (let i = 0; i < nl; i++) rb.add(new THREE.SphereGeometry(0.5, 10, 8).scale(2.3, 0.85 + 0.12 * (i % 2), 0.9).translate((i - (nl - 1) / 2) * 1.35, -0.25, -0.1), m.roll);
      for (let i = 1; i < nl; i++) rb.add(new THREE.CylinderGeometry(0.47, 0.47, 0.1, 10).rotateZ(Math.PI / 2).translate((i - nl / 2) * 1.35, -0.22, -0.1), m.rope); // gaskets
      rb.build(roll); g.add(roll);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 14, 14), m.sail); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.visible = set; g.add(mesh);
      if (set) this.sails.push({ mesh, roll, w0: len * 0.92, w1, drop, belly, lateen: false });
    };
    for (const [i, k] of MASTS.entries()) {
      const d = k.d + sheer(k.z), top = d + k.h * 0.52;
      b.add(rod(V(0, d - 1, k.z), V(0, top + 1, k.z), i === 2 ? 0.36 : 0.52, i === 2 ? 0.28 : 0.38, 12), m.spar);
      b.add(rod(V(0, top - 1, k.z - 0.3), V(0, d + k.h, k.z - 0.3), i === 2 ? 0.24 : 0.32, 0.12, 10), m.spar);
      for (let q = 1; q < 6; q++) b.add(at(new THREE.CylinderGeometry(0.56, 0.56, 0.22, 12).scale(i === 2 ? 0.7 : 1, 1, i === 2 ? 0.7 : 1), 0, d + q * k.h * 0.085, k.z), m.rope); // rope wooldings
      const tr = i === 2 ? 1.1 : 1.7;
      b.add(at(new THREE.CylinderGeometry(tr, tr * 0.6, 0.9, 14), 0, top, k.z), m.wale); b.add(at(new THREE.CylinderGeometry(tr + 0.1, tr + 0.1, 0.18, 14), 0, top + 0.5, k.z), goldM);
      b.add(at(new THREE.SphereGeometry(0.28, 10, 8), 0, d + k.h, k.z - 0.3), goldM);
      for (const s of [-1, 1]) {
        const y = 7.4 + sheer(k.z), x = s * (half(k.z, y) + 0.55), w = i === 2 ? 2.2 : 3.2; // lower shrouds down to the channels
        b.add(boxGeo(V(Math.min(x, x - s * 0.7), y - 0.12, k.z - 0.4), V(Math.max(x, x - s * 0.7), y + 0.08, k.z + w * 1.9), 3, true), m.wale);
        const net = (p0: THREE.Vector3, p1: THREE.Vector3, hw: number) => { // the texture already tapers, so the quad stays full width
          const a = p0.clone().add(V(0, 0, -hw)), c = p0.clone().add(V(0, 0, hw)), e = p1.clone().add(V(0, 0, hw)), f = p1.clone().add(V(0, 0, -hw));
          const me = new THREE.Mesh(quad(a, c, e, f), netM); me.layers.set(NOINK); me.castShadow = true; nets.add(me);
        };
        net(V(x, y, k.z + w * 0.75), V(s * 0.35, top, k.z + 0.1), w); net(V(s * tr * 0.95, top + 0.5, k.z + 0.1), V(s * 0.15, d + k.h * 0.86, k.z - 0.2), i === 2 ? 0.8 : 1.3);
      }
    }
    R.add(nets);
    const Y = (i: number, q: number) => MASTS[i].d + sheer(MASTS[i].z) + MASTS[i].h * q;
    yard(-15.5, Y(0, 0.43), 15.5, 9.2, 15, true, 2.3); yard(-15.5, Y(0, 0.82), 9.5, 10.2, 14, true, 2.0);
    yard(0, Y(1, 0.43), 18, 11, 17, false, 2.4); yard(0, Y(1, 0.82), 11, 12.6, 16, true, 2.3);
    // mizzen: lateen yard and its triangular sail, in the fore-and-aft plane
    const ly = Y(2, 0.4), la = V(-0.75, ly - 6.2, 5.6), lb = V(-0.75, ly + 7.4, 21.5);
    b.add(rod(la, la.clone().lerp(lb, 0.5), 0.14, 0.26, 8), m.spar); b.add(rod(la.clone().lerp(lb, 0.5), lb, 0.26, 0.1, 8), m.spar);
    const lat = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 12, 10), m.sail); lat.castShadow = lat.receiveShadow = true; lat.frustumCulled = false; R.add(lat);
    const lroll = new THREE.Group(), lr = new Batch(); for (let i = 0; i < 12; i++) { const p = la.clone().lerp(lb, 0.08 + i * 0.075); lr.add(new THREE.SphereGeometry(0.42, 8, 6).scale(0.9, 0.9, 2.6).rotateX(-0.708).translate(p.x - 0.35, p.y - 0.3, p.z), m.roll); } lr.build(lroll); R.add(lroll);
    this.sails.push({ mesh: lat, roll: lroll, w0: 0, w1: 0, drop: 0, belly: 1.1, lateen: true });
    lat.userData = { a: la.clone().lerp(lb, 0.05), b: la.clone().lerp(lb, 0.95), c: V(-0.9, 16.6, 22.5) };
    // bowsprit with its furled spritsail, stays
    const bs0 = V(0, 9.6, -21), bs1 = V(0, 16.8, -39.5);
    b.add(rod(bs0, bs1, 0.46, 0.2, 10), m.spar); yard(-34.6, 14.3, 9, 5, 9, false, 1);
    const stay = (a: THREE.Vector3, c: THREE.Vector3) => ropes.add(rod(a, c, 0.075, 0.075, 5), m.rope);
    stay(bs1, V(0, Y(0, 0.5), -15.5)); stay(bs1, V(0, Y(0, 0.9), -15.8)); stay(V(0, 10.5, -19), V(0, Y(1, 0.5), 0)); stay(V(0, Y(0, 0.53), -15.5), V(0, Y(1, 0.9), -0.3)); stay(V(0, 9, 2.5), V(0, Y(2, 0.5), 14.3));
    for (const s of [-1, 1]) { stay(V(s * 7.3, Y(0, 0.43), -16.5), V(s * 4.9, 9.6, 1)); stay(V(s * 8.6, Y(1, 0.43), -1), V(s * 4.3, 12.5, 11)); }
    const rg = new THREE.Group(); ropes.build(rg); rg.traverse((o) => o.layers.set(NOINK)); R.add(rg);
    b.build(R);

    // ---- flags ----
    const flagM = lam("vasaFlagM", () => ({ map: flagTex(), alphaTest: 0.5, side: THREE.DoubleSide }));
    const flag = (x: number, y: number, z: number, l: number, h: number) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(l, h, 16, 2), flagM); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.frustumCulled = false; R.add(mesh); this.flags.push({ mesh, l, h }); };
    b.add(rod(V(0, SY + 1.5, STERN - 0.6), V(0, SY + 8.6, STERN + 1.2), 0.13, 0.08, 8), m.spar); b.build(R);
    flag(0, SY + 7.0, STERN + 0.9, 6.2, 3.6);
    MASTS.forEach((k, i) => flag(0, k.d + sheer(k.z) + k.h - 1.1, k.z - 0.3, i === 1 ? 5.5 : 4, i === 1 ? 1.9 : 1.5));
  }

  /** pose for one frame; `wind` 0..1 fills the sails, t only drives the cloth */
  update(s: ShipState, t: number, wind = 0.6) {
    const R = this.root;
    R.position.set(s.pos[0], s.pos[1] - s.sink, s.pos[2]); R.rotation.set(0, 0, THREE.MathUtils.degToRad(s.heel));
    // gunports: the lid swings up 105 deg, then the gun runs out
    PORTS.forEach((p, i) => [-1, 1].forEach((sd, j) => {
      const k = i * 2 + j, y = p.y + sheer(p.z), x = sd * (half(p.z, y) + 0.2), lid = sstep(s.guns * 1.6), run = sstep(s.guns * 1.8 - 0.8);
      this.m.makeTranslation(x, y + 0.62, p.z).multiply(this.n.makeRotationZ(sd * 1.83 * lid)); this.lids.setMatrixAt(k, this.m);
      this.m.makeTranslation(x + sd * (-1.95 + 1.45 * run), y - 0.1, p.z); if (sd < 0) this.m.multiply(this.n.makeRotationY(Math.PI));
      this.guns.setMatrixAt(k, this.m);
    }));
    this.lids.instanceMatrix.needsUpdate = this.guns.instanceMatrix.needsUpdate = true;
    // carvings pop up one after the other with a small overshoot
    const pop = (u: number) => { const x = c01(u); return x <= 0 ? 0.0001 : 1 + 0.35 * Math.sin(x * Math.PI) * (1 - x) - (1 - x) ** 3; };
    this.goldAt.forEach((g, i) => { const k = pop(s.sculpt * 1.7 - 0.7 * ((i * 0.618) % 1)); this.gold.setMatrixAt(i, this.m.copy(g).multiply(this.n.makeScale(k, k, k))); });
    this.gold.instanceMatrix.needsUpdate = true; this.lion.scale.setScalar(1.15 * pop(s.sculpt * 1.4));
    // sails: cloth grids hung from their yards
    for (const [q, a] of this.sails.entries()) {
      const k = c01(s.sails), p = a.mesh.geometry.attributes.position as THREE.BufferAttribute, flap = (u: number, v: number) => 0.14 * Math.sin(t * 7 + u * 5 + v * 4 + q);
      a.mesh.visible = k > 0.02; a.roll.visible = k < 0.9; a.roll.scale.setScalar(1 - 0.5 * k);
      if (a.lateen) {
        const { a: A, b: B, c: C } = a.mesh.userData as Record<"a" | "b" | "c", THREE.Vector3>;
        for (let j = 0, i = 0; j <= 10; j++) for (let h = 0; h <= 12; h++, i++) {
          const u = h / 12, v = (j / 10) * k, tx = lerp(A.x, B.x, u), ty = lerp(A.y, B.y, u), tz = lerp(A.z, B.z, u);
          p.setXYZ(i, lerp(tx, C.x, v) - (a.belly * (0.4 + wind) * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1))) + 0.5 * flap(u, v), lerp(ty, C.y, v), lerp(tz, C.z, v));
        }
      } else for (let j = 0, i = 0; j <= 14; j++) for (let h = 0; h <= 14; h++, i++) {
        const u = h / 14, v = j / 14, w = lerp(a.w0, a.w1, v * k), arch = 0.9 * v * k * Math.sin(Math.PI * u); // foot curves up in the middle
        const bell = a.belly * (0.35 + 1.1 * wind) * Math.sin(Math.PI * (0.06 + 0.88 * u)) ** 0.8 * Math.sin(Math.PI * Math.min(1, 0.08 + 0.8 * v));
        p.setXYZ(i, (u - 0.5) * w, -0.15 - a.drop * v * k + arch, -0.15 - bell * k + flap(u, v) * v * k);
      }
      p.needsUpdate = true; a.mesh.geometry.computeVertexNormals();
    }
    for (const [q, f] of this.flags.entries()) { // streaming forward and to port, like the wind
      const p = f.mesh.geometry.attributes.position as THREE.BufferAttribute; f.mesh.rotation.y = Math.PI * 0.66;
      for (let j = 0, i = 0; j <= 2; j++) for (let h = 0; h <= 16; h++, i++) { const u = h / 16; p.setXYZ(i, u * f.l, (0.5 - j / 2) * f.h - 0.35 * u * u * (1.2 - wind), 0.09 * f.l * Math.sqrt(u) * Math.sin(u * 7 - t * 8 + q)); }
      p.needsUpdate = true; f.mesh.geometry.computeVertexNormals();
    }
  }
}
