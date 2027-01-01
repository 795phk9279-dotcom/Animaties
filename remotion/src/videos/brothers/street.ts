// The sunny street set: road along z, pavements, two rows of houses with shops, trees, lamps, sky and light.
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { occluded } from "./actor";
const rng = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
type C = [number, number, number];
const paint = (g: THREE.BufferGeometry, c: C, ao: number | ((x: number, y: number, z: number) => number) = 1) => { const p = g.attributes.position, a = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) a.set([...c, typeof ao === "number" ? ao : ao(p.getX(i), p.getY(i), p.getZ(i))], i * 4); g.setAttribute("paint", new THREE.BufferAttribute(a, 4)); g.deleteAttribute("uv"); return g.index ? g.toNonIndexed() : g; };
const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: C, ao?: Parameters<typeof paint>[2]) => paint(new THREE.BoxGeometry(w, h, d, 1, ao && typeof ao !== "number" ? 6 : 1, 1).translate(x, y, z), c, ao);
const SKYTOP = new THREE.Color(0.16, 0.38, 0.78), SKYLOW = new THREE.Color(1.0, 0.78, 0.55);
export const SUN = new THREE.Vector3(0.27, 0.66, 0.85).normalize();
const skyMat = (env = false) => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { top: { value: SKYTOP }, low: { value: SKYLOW }, sun: { value: SUN }, env: { value: env ? 1 : 0 } },
  vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
  fragmentShader: `varying vec3 d; uniform vec3 top, low, sun; uniform float env;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); } float fb(vec2 p){ return .5*n(p)+.25*n(p*2.1)+.125*n(p*4.3)+.06*n(p*8.7); }
  void main(){ vec3 v = normalize(d); float y = max(v.y, 0.); vec3 c = mix(low, top, pow(smoothstep(0., .62, y), .7)); vec2 q = v.xz / (y + .18) * 1.5; float k = smoothstep(.46, .66, fb(q + 3.)) * smoothstep(.02, .2, y); c = mix(c, vec3(1.05, .97, .9), k * .75);
    float s = max(dot(v, sun), 0.); c += vec3(1., .7, .4) * (pow(s, 8.) * .18 + pow(s, 90.) * .5); if (env > .5) { c += vec3(1., .8, .55) * pow(s, 60.) * 6.; if (v.y < 0.) c = mix(vec3(.50, .38, .29), vec3(.34, .28, .24), smoothstep(0., -.5, v.y)); } gl_FragColor = vec4(c, 1.); }` });
/** material with a brick / slab / asphalt pattern drawn from world position; fades out when too small to see */
const surf = (kind: "brick" | "slab" | "road" | "plain", p: THREE.MeshStandardMaterialParameters) => { const m = occluded(new THREE.MeshStandardMaterial(p)), old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old(s, r);
  const code = { plain: "", brick: `vec2 q = vec2(abs(vRest.x) > 6.49 && abs(vRest.x) < 6.53 ? vRest.z : vRest.x + vRest.z, vRest.y) / vec2(.25, .085); q.x += .5 * mod(floor(q.y), 2.); vec2 f = fract(q), w = fwidth(q) * 1.2 + .06; float mo = max(1. - smoothstep(.0, w.x * .6, min(f.x, 1. - f.x)), 1. - smoothstep(.0, w.y * 1.1, min(f.y, 1. - f.y))); float fd = clamp(1.25 - fwidth(q.y) * 1.3, 0., 1.); diffuseColor.rgb *= 1. + fd * (.22 * (hh(floor(q)) - .5) + .28 * mo);`,
    slab: `vec2 q = vRest.xz / .9; vec2 f = fract(q), w = fwidth(q) + .012; float mo = max(1. - smoothstep(.0, w.x, min(f.x, 1. - f.x)), 1. - smoothstep(.0, w.y, min(f.y, 1. - f.y))); diffuseColor.rgb *= (1. - .35 * mo) * (.94 + .12 * hh(floor(q))) * (.97 + .06 * hh(floor(vRest.xz * 90.)));`,
    road: `float fd = clamp(1.3 - fwidth(vRest.z * 70.), 0., 1.); diffuseColor.rgb *= 1. + fd * .35 * (hh(floor(vRest.xz * 70.)) - .5) + .18 * (nn(vRest.xz * .8) - .5);` }[kind];
  s.fragmentShader = s.fragmentShader.replace("varying vec3 vRest;", "varying vec3 vRest; float hh(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } float nn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }").replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n{ ${code} }`); }; m.customProgramCacheKey = () => "surf" + kind; return m; };

export class Street {
  root = new THREE.Group(); sun = new THREE.DirectionalLight(0xffdcae, 3.1); private sky: THREE.Mesh;
  constructor() {
    const R = rng(77), walls: THREE.BufferGeometry[] = [], trim: THREE.BufferGeometry[] = [], glass: THREE.BufferGeometry[] = [], add = (l: THREE.BufferGeometry[], ...a: Parameters<typeof box>) => { l.push(box(...a)); };
    const WALL: C[] = [[0.56, 0.24, 0.16], [0.74, 0.58, 0.40], [0.50, 0.33, 0.25], [0.72, 0.44, 0.28], [0.62, 0.56, 0.48], [0.44, 0.20, 0.15], [0.76, 0.64, 0.46]], AWN: C[] = [[0.62, 0.10, 0.08], [0.08, 0.28, 0.26], [0.75, 0.42, 0.08], [0.10, 0.18, 0.36]], cream: C = [0.80, 0.74, 0.64];
    for (const s of [-1, 1]) { let z = -74, i = s < 0 ? 0 : 3;
      while (z < 84) { const w = 6.2 + R() * 2.4, h = 7.4 + R() * 3.6, c = WALL[i++ % WALL.length], X = s * 6.5, out = (d: number) => s * (6.5 - d), zc = z + w / 2; z += w;
        add(walls, X + s * 3, h / 2, zc, 6, h, w - 0.02, c, (_x, y) => 0.72 + 0.28 * Math.min(1, (y + 0.1) / 2.5)); add(trim, out(0.12), h + 0.1, zc, 0.5, 0.28, w, cream); add(trim, out(0.05), 3.35, zc, 0.24, 0.22, w, cream); add(trim, out(0.03), 0.25, zc, 0.12, 0.5, w, [0.30, 0.27, 0.25]);
        const n = w > 7.3 ? 3 : 2; for (let f = 0; f < 2 + (h > 9.6 ? 1 : 0); f++) for (let k = 0; k < n; k++) { const wz = zc + ((k + 0.5) / n - 0.5) * w * 0.9, wy = 4.75 + f * 2.35; if (wy + 1 > h) continue; add(trim, out(0.04), wy, wz, 0.16, 1.62, 1.16, cream); add(glass, out(0.09), wy, wz, 0.1, 1.42, 0.96, [0.10, 0.15, 0.2], (_x, y) => 0.5 + (y - wy) * 0.4); add(trim, out(0.15), wy, wz, 0.04, 1.42, 0.05, cream); add(trim, out(0.15), wy + 0.2, wz, 0.04, 0.05, 0.96, cream); add(trim, out(0.16), wy - 0.86, wz, 0.34, 0.09, 1.3, cream); }
        // shop front with a striped awning
        const a = AWN[(i * 2 + (s > 0 ? 1 : 0)) % AWN.length], sw = w * 0.62, sz = zc - w * 0.14; add(trim, out(0.05), 1.6, sz, 0.18, 2.7, sw + 0.3, a); add(glass, out(0.11), 1.65, sz, 0.1, 2.05, sw, [0.16, 0.14, 0.11], 0.8); for (let k = 1; k < 3; k++) add(trim, out(0.17), 1.65, sz + (k / 3 - 0.5) * sw, 0.06, 2.05, 0.07, a);
        for (let k = 0; k < 10; k++) { const g = new THREE.BoxGeometry(1.25, 0.05, sw / 10); g.rotateZ(s * 0.42); trim.push(paint(g.translate(out(0.7), 2.78, sz + ((k + 0.5) / 10 - 0.5) * sw), k % 2 ? cream : a)); }
        const dz = zc + w * 0.33; add(trim, out(0.05), 1.25, dz, 0.16, 2.5, 1.25, cream); add(trim, out(0.1), 1.15, dz, 0.14, 2.2, 0.95, [0.22, 0.12, 0.07]); add(glass, out(0.18), 1.65, dz, 0.02, 0.8, 0.55, [0.2, 0.2, 0.2]);
      }
      add(trim, s * 3.62, 0.06, 5, 0.26, 0.24, 160, [0.60, 0.56, 0.50]);
      for (let l = -3; l < 6; l++) { const x = s * 4.15, zz = l * 13 + (s > 0 ? 9 : 3.4); for (const [r, y, h] of [[0.045, 2.2, 4.2], [0.09, 0.45, 0.9]] as const) trim.push(paint(new THREE.CylinderGeometry(r, r * 1.15, h, 12).translate(x, y, zz), [0.03, 0.045, 0.045])); add(trim, x - s * 0.35, 4.3, zz, 0.8, 0.05, 0.05, [0.03, 0.045, 0.045]); trim.push(paint(new THREE.SphereGeometry(0.17, 16, 12).translate(x - s * 0.72, 4.12, zz), [0.95, 0.85, 0.65])); }
    }
    const slab = (x: number, w: number, y: number, c: C) => paint(new THREE.PlaneGeometry(w, 170, 40, 1).rotateX(-Math.PI / 2).translate(x, y, 5), c, (px) => 0.55 + 0.45 * Math.min(1, (6.6 - Math.abs(px)) / 1.2));
    const M = (g: THREE.BufferGeometry[], m: THREE.Material, cast = true) => { const o = new THREE.Mesh(mergeGeometries(g), m); o.castShadow = cast; o.receiveShadow = true; this.root.add(o); return o; };
    M(walls, surf("brick", { roughness: 0.9 })); M(trim, surf("plain", { roughness: 0.65 })); M(glass, surf("plain", { roughness: 0.06, metalness: 0.2 })); M([slab(-5.1, 2.9, 0.16, [0.52, 0.45, 0.38]), slab(5.1, 2.9, 0.16, [0.52, 0.45, 0.38])], surf("slab", { roughness: 0.85 }), false);
    M([paint(new THREE.PlaneGeometry(7.3, 170).rotateX(-Math.PI / 2).translate(0, 0, 5), [0.155, 0.145, 0.14])], surf("road", { roughness: 0.82 }), false);
    const dash: THREE.BufferGeometry[] = []; for (let z = -70; z < 84; z += 4) dash.push(paint(new THREE.PlaneGeometry(0.13, 1.8).rotateX(-Math.PI / 2).translate(0, 0.006, z), [0.72, 0.68, 0.6])); M(dash, surf("plain", { roughness: 0.8 }), false);
    // trees: lumpy crowns covered with leaves
    const leaf = new THREE.PlaneGeometry(0.2, 0.13), crowns: THREE.Matrix4[] = [], cols: THREE.Color[] = [], trunk: THREE.BufferGeometry[] = [], lumps: THREE.BufferGeometry[] = [], o = new THREE.Object3D();
    for (const s of [-1, 1]) for (let l = -3; l < 6; l++) { const x = s * 4.5, z = l * 13 + (s > 0 ? 2.4 : -3.2); trunk.push(paint(new THREE.CylinderGeometry(0.09, 0.16, 3.2, 10).translate(x, 1.7, z), [0.20, 0.13, 0.08]));
      for (let k = 0; k < 9; k++) { const c = new THREE.Vector3(x + (R() - 0.5) * 1.6, 3.7 + R() * 1.9, z + (R() - 0.5) * 1.8), r = 0.6 + R() * 0.4; lumps.push(paint(new THREE.IcosahedronGeometry(r * 0.86, 2).translate(c.x, c.y, c.z), [0.07, 0.15, 0.035], 0.6));
        for (let q = 0; q < 150; q++) { const u = R() * 2 - 1, a = R() * 6.283, b = Math.sqrt(1 - u * u), d = new THREE.Vector3(b * Math.cos(a), u, b * Math.sin(a)); o.position.copy(c).addScaledVector(d, r * (0.85 + R() * 0.25)); o.lookAt(o.position.clone().add(d).add(new THREE.Vector3(R() - 0.5, R() * 0.8, R() - 0.5))); o.rotateZ(R() * 6); o.scale.setScalar(0.8 + R() * 0.6); o.updateMatrix(); crowns.push(o.matrix.clone()); cols.push(new THREE.Color().setRGB(0.16 + R() * 0.14, 0.30 + R() * 0.12, 0.05 + R() * 0.03)); } } }
    M(trunk, surf("plain", { roughness: 0.95 })); M(lumps, surf("plain", { roughness: 0.95 }));
    const lv = new THREE.InstancedMesh(leaf, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6, emissive: 0x1c2c06, emissiveIntensity: 0.5 }), crowns.length); crowns.forEach((m, i) => { lv.setMatrixAt(i, m); lv.setColorAt(i, cols[i]); }); lv.receiveShadow = true; lv.frustumCulled = false; this.root.add(lv);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 24), skyMat()); this.root.add(this.sky);
    const S = this.sun; S.castShadow = true; S.shadow.mapSize.set(2048, 2048); S.shadow.bias = -0.0003; S.shadow.normalBias = 0.015; S.shadow.radius = 4; this.root.add(S, S.target);
  }
  env(gl: THREE.WebGLRenderer) { const sc = new THREE.Scene(); sc.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), skyMat(true))); const wall = (x: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(40, 5), new THREE.MeshBasicMaterial({ color: 0x8a5a3c, side: THREE.DoubleSide })); m.position.set(x, 1, 0); m.rotation.y = Math.PI / 2; sc.add(m); }; wall(5); wall(-5); const p = new THREE.PMREMGenerator(gl); return p.fromScene(sc, 0.02, 0.1, 50).texture; }
  /** shadow box of half-size r round the point of interest */
  update(c: THREE.Vector3, r: number, cam: THREE.Camera) { const S = this.sun, k = S.shadow.camera; S.target.position.copy(c); S.position.copy(c).addScaledVector(SUN, 40); if (k.right !== r) { k.left = k.bottom = -r; k.right = k.top = r; k.near = 5; k.far = 75; k.updateProjectionMatrix(); } this.sky.position.copy(cam.position); }
}
/** parcel: brown cardboard with tape */
export const parcel = (w: number, h: number, d: number) => { const b: C = [0.50, 0.32, 0.17], t: C = [0.68, 0.52, 0.32], g = mergeGeometries([box(0, 0, 0, w, h, d, b, (_x, y) => 0.75 + (0.25 * (y + h / 2)) / h), box(0, 0.001, 0, w * 0.16, h + 0.004, d + 0.004, t), box(-w * 0.28, h * 0.1, d / 2 + 0.001, w * 0.24, h * 0.3, 0.004, [0.85, 0.83, 0.78])]); const m = new THREE.Mesh(g, surf("plain", { roughness: 0.85 })); m.castShadow = m.receiveShadow = true; return m; };
void mergeVertices;
