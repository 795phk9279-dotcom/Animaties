// "Two seats left": a rich couple mocks two hard-working brothers, until their sports car gives up. 30 s, 1080x1920.
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, getInputProps, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import { LensBlur } from "../bridge/lensblur";
import { Actor, Face, Pose, Raw, V, Who, loadRaw } from "./actor";
import { Car, loadCar } from "./car";
import { Street, parcel } from "./street";
import LIPS from "./lips.json";

export const FPS = 30, FRAMES = 900;
type Line = { who: string; start: number; dur: number; open: number[]; wide: number[] };
const L = LIPS as unknown as Record<string, Line>, CAST: Who[] = ["fade", "curly", "rich", "lady"];
const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (x: number) => { x = cl(x); return x * x * x * (x * (x * 6 - 15) + 10); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** 0..1..0 window in seconds with soft edges */
const win = (t: number, a: number, b: number, i = 0.25, o = 0.3) => ease((t - a) / i) * (1 - ease((t - b) / o));
const noise = (t: number, s: number) => Math.sin(t * 1.3 + s) * 0.5 + Math.sin(t * 2.17 + s * 1.7) * 0.3 + Math.sin(t * 3.9 + s * 2.3) * 0.2;
export const T = { stop: 2.3, bang: 16.55, pull: 20.45, drive: 25.55, last: 27.75 };
export const CUTS = [0, 2.65, 4.35, 7.02, 8.85, 11.25, 13.55, 16.05, 17.85, 20.5, 22.4, 24.0, 25.55, 27.75, 30];

const mixV = (a: V, b: V, k: number): V => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const blend = (a: Pose, b: Pose, k: number): Pose => { const o: Record<string, unknown> = { ...a }; for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = (a as Record<string, number | V>)[key], y = (b as Record<string, number | V>)[key]; o[key] = Array.isArray(x ?? y) ? mixV((x as V) ?? [0, 0, 0], (y as V) ?? [0, 0, 0], k) : mix((x as number) ?? 0, (y as number) ?? 0, k); } return o as Pose; };
const STAND: Pose = { armL: [2, -21, 0], armR: [2, -21, 0], foreL: [16, -10, 0], foreR: [16, -10, 0], handL: [6, -8, 0], handR: [6, -8, 0], legL: [0, 2, 0], legR: [0, 2, 0] };
const CARRY: Pose = { ...STAND, armL: [34, -18, 0], armR: [34, -18, 0], foreL: [62, -28, 0], foreR: [62, -28, 0], handL: [8, 0, 0], handR: [8, 0, 0], lean: -4 };
const CROSS: Pose = { ...STAND, armL: [-10, -6, 0], armR: [-10, -6, 0], foreL: [34, -36, 0], foreR: [34, -36, 0], handL: [0, -6, 0], handR: [0, -6, 0] }; // hands in the pockets
const HIP: Pose = { ...STAND, armL: [-16, 18, 0], foreL: [20, -62, 0], handL: [0, -20, 0] };
const POINT: Pose = { ...HIP, armR: [66, -6, 0], foreR: [14, -4, 0], handR: [0, 0, 0] };
const SIT: Pose = { legL: [82, 4, 0], legR: [82, 4, 0], shinL: 62, shinR: 62, lean: -8, armL: [12, -16, 0], armR: [12, -16, 0], foreL: [58, -16, 0], foreR: [58, -16, 0] };
const DRIVE: Pose = { ...SIT, armL: [44, -14, 0], armR: [44, -14, 0], foreL: [30, -24, 0], foreR: [30, -24, 0], handL: [20, 0, 0], handR: [20, 0, 0] };

type P3 = [number, number, number];
const SPORT: P3 = [1.22, 0, 0.6], HATCH: P3 = [-2.12, 0, 0.2];

class Smoke { // puffs rising from the bonnet, pure function of time
  root = new THREE.Group(); list: THREE.Sprite[] = [];
  constructor() { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!; for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 26 * Math.sqrt(i / 26), k = g.createRadialGradient(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 2, 64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 32); k.addColorStop(0, "rgba(255,255,255,.16)"); k.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = k; g.fillRect(0, 0, 128, 128); } const t = new THREE.CanvasTexture(c);
    for (let i = 0; i < 90; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.renderOrder = 9; this.list.push(s); this.root.add(s); } }
  update(t: number, rate: number, cam: THREE.Vector3) { this.list.forEach((s, i) => { const burst = i < 34, life = burst ? 1.7 + (i % 5) * 0.2 : 3.2, born = burst ? (i % 7) * 0.012 : 0.25 + ((i - 34) / 56) * life, age = burst ? t - born : t < born ? -1 : (t - born) % life, u = age / life, a = i * 2.39996; s.visible = age > 0 && u < 1; if (!s.visible) return;
    const sp = burst ? 1 - Math.exp(-age * 4) : 0; s.position.set(Math.cos(a) * (0.15 + sp * (0.35 + (i % 4) * 0.13)) + 0.05 * Math.sin(age * 2 + i), 0.05 + (burst ? sp * (0.25 + (i % 6) * 0.13) : 0) + age * (0.42 + (i % 3) * 0.07), Math.sin(a) * (0.15 + sp * 0.35) + age * 0.04); s.position.x += age * 0.12; s.scale.setScalar(0.35 + 0.95 * Math.sqrt(u) + (i % 3) * 0.08); s.material.rotation = a + age * 0.3; s.material.opacity = (burst ? 0.85 : 0.5 * rate) * Math.min(1, u * 9) * (1 - u) ** 1.2; s.material.opacity *= cl((s.position.clone().add(this.root.position).distanceTo(cam) - 0.9) / 1.3); const g = 0.42 + 0.35 * u; s.material.color.setRGB(g * 1.05, g, g * 0.95); }); }
}

const Inner: React.FC<{ raws: Raw[]; cars: Raw[] }> = ({ raws, cars }) => {
  const f = useCurrentFrame(), t = f / FPS, { camera, scene, gl } = useThree(), cam = camera as THREE.PerspectiveCamera;
  const w = useMemo(() => {
    const act = raws.map((r, i) => new Actor(r, CAST[i])), street = new Street(), sport = new Car(cars[0], "sport"), hatch = new Car(cars[1], "hatch"), smoke = new Smoke(), group = new THREE.Group(), fill = new THREE.PointLight(0xffdcb8, 0, 9, 1.6);
    hatch.root.scale.setScalar(1.12); sport.root.scale.setScalar(1.05); const boxes = ([[0.46, 0.34, 0.36], [0.46, 0.34, 0.36], [0.6, 0.45, 0.5], [0.5, 0.36, 0.42], [0.42, 0.3, 0.36], [0.5, 0.42, 0.3], [0.34, 0.3, 0.3]] as P3[]).map((b) => parcel(...b));
    group.add(fill, street.root, sport.root, hatch.root, smoke.root, ...boxes, ...act.map((a) => a.root)); return { act, street, sport, hatch, smoke, boxes, group, fill };
  }, [raws, cars]);
  const fx = useMemo(() => {
    scene.environment = w.street.env(gl); scene.environmentIntensity = 0.8; scene.fog = new THREE.Fog(new THREE.Color(0.95, 0.76, 0.58), 30, 130);
    const bloom = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.45, luminanceThreshold: 0.95, luminanceSmoothing: 0.25, mipmapBlur: true, levels: 6, radius: 0.65 });
    return { lens: new LensBlur({ maxCoC: 24, nearScale: 1.1 }), bloom, tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), vig: new VignetteEffect({ offset: 0.28, darkness: 0.42 }) };
  }, [scene, gl, w]);
  const { act, sport, hatch, smoke, boxes, street } = w, [fade, curly, rich, lady] = act;
  let shot = CUTS.findIndex((c, i) => t >= c && t < (CUTS[i + 1] ?? 99)); if (shot < 0) shot = 12; const s0 = CUTS[shot], u = (t - s0) / (CUTS[shot + 1] - s0), is = (...n: number[]) => n.includes(shot);

  // ---- cars
  const after = t > T.bang, arrive = 1 - Math.pow(1 - cl(t / T.stop), 2.2), sz = SPORT[2] - 24 * (1 - arrive), dip = t < T.stop ? 2.2 * ease((t - 1.1) / 0.8) : 2.2 * Math.exp(-(t - T.stop) * 5) * Math.cos((t - T.stop) * 13);
  const idle = after ? 0 : 0.0016 * Math.sin(t * 70), sh = after ? Math.exp(-(t - T.bang) * 5) : 0, rev = win(t, 16.1, T.bang, 0.12, 0.05), sag = after ? ease((t - T.bang) / 0.5) : 0;
  sport.root.position.set(SPORT[0], 0, sz); sport.update(sz, 0, dip + sag * 1.4 + rev * 0.5 * Math.sin(t * 90) + sh * 2.5 * Math.sin(t * 60), idle + rev * 0.006 * Math.sin(t * 110) - sag * 0.03 + sh * 0.05 * Math.abs(Math.sin(t * 30)));
  { const a = t - 6.25, k = a < 0 ? 0 : 1 - Math.exp(-a * 4) * Math.cos(a * 15); hatch.plateF.rotation.z = -0.42 * k; }
  let hz = HATCH[2], hx = HATCH[0], hp = 0; if (shot >= 9) { const a = cl((t - T.pull) / 1.1); hz = HATCH[2] - 1.9 * (1 - a) ** 2 + 0.5; hp = 1.0 * Math.sin(Math.PI * a) * a; } if (is(12)) { hz = 6 + (t - T.drive) * 8; hx = -1.7; } if (is(13)) { const a = t - T.last; hz = 3 + a * 4.6 + a * a * 0.8; hx = -1.7; }
  const bump = is(12, 13) ? 0.012 * noise(t * 9, 2) : after && shot >= 9 ? 0.002 * Math.sin(t * 60) : 0; hatch.root.position.set(hx, 0, hz); hatch.update(hz, 0, hp, bump, is(12, 13) ? 0.7 * noise(t * 4, 5) : 0);
  if (sport.lampMat) sport.lampMat.emissiveIntensity = after ? 0.02 : 1.3; if (hatch.lampMat) hatch.lampMat.emissiveIntensity = shot >= 9 ? 1.2 : 0.1; if (hatch.tailMat) hatch.tailMat.emissiveIntensity = is(13) ? 0.7 : 0.1; if (sport.tailMat) sport.tailMat.emissiveIntensity = after ? 0.05 : 0.8;

  // ---- who sits or stands where
  const seat = (a: Actor, c: Car, x: number, y: number, z: number) => { if (a.root.parent !== c.body) c.body.add(a.root); const k = 1 / c.root.scale.x; a.root.scale.setScalar(k); a.root.position.set(x, y, z); a.root.rotation.set(0, 0, 0); };
  const stand = (a: Actor, x: number, z: number, ry: number) => { if (a.root.parent !== w.group) w.group.add(a.root); a.root.scale.setScalar(1); a.root.position.set(x, 0.0, z); a.root.rotation.set(0, THREE.MathUtils.degToRad(ry), 0); };
  const inHatch = shot >= 9, walkout = is(3, 5), guests = is(12, 13);
  if (inHatch) { { const k = guests ? 0.39 : 0.34; seat(fade, hatch, k, -0.30, 0.08); seat(curly, hatch, -k, -0.30, 0.08); } } else if (is(0)) { stand(fade, -2.5, 3.2, 14); stand(curly, -1.68, 3.0, 20); } else if (is(2)) { stand(fade, -3.5, 1.2, 60); stand(curly, -3.42, 2.75, 50); } else { stand(fade, -2.42, 3.75, 24); stand(curly, -1.74, 3.55, 30); }
  if (guests) { seat(rich, hatch, 0.165, -0.20, -0.72); seat(lady, hatch, -0.165, -0.24, -0.72); } else if (walkout) { stand(rich, 1.55, 4.0, -26); stand(lady, 0.82, 4.15, -14); } else { seat(rich, sport, 0.37, -0.25, -0.22); seat(lady, sport, -0.37, -0.25, -0.22); }

  // leave out whoever is behind the camera (saves half the work)
  const noBros = is(1, 3, 5, 7, 8, 11) || (is(2) && t < 5.75), noPair = is(4, 6, 9, 10) || (is(2) && t >= 5.75); fade.root.visible = curly.root.visible = !noBros; rich.root.visible = lady.root.visible = !noPair; hatch.root.visible = !is(1, 3, 5, 8, 11); sport.root.visible = !is(4, 6, 9, 10, 12);

  // ---- acting
  const talk = (who: Who) => { for (const l of Object.values(L)) { if (l.who !== who) continue; const i = (t - l.start) * FPS, k = Math.floor(i); if (i < 0 || k >= l.open.length - 1) continue; const a = i - k; return { open: mix(l.open[k], l.open[k + 1], a), wide: mix(l.wide[k], l.wide[k + 1], a) }; } return { open: 0, wide: 0 }; };
  const blink = (s: number) => { const k = (t + s * 1.37) % (2.3 + s * 0.31); return k < 0.16 ? Math.sin((k / 0.16) * Math.PI) : 0; };
  const go = (a: Actor, i: number, p: Pose, fc: Face) => { const m = talk(a.who), n = (k: number) => noise(t * 1.1, i * 7 + k), e = m.open; a.pose({ ...p, nod: (p.nod ?? 0) + 1.6 * n(1) + 3.5 * e, yaw: (p.yaw ?? 0) + 2 * n(2), roll: (p.roll ?? 0) + 1.4 * n(3) + 1.5 * e * Math.sin(t * 5), chest: (p.chest ?? 0) + 0.9 * Math.sin(t * 1.9 + i) + 1.2 * e });
    const b = blink(i), lid = fc.lid ?? 0.3; a.face({ ...fc, open: Math.max(fc.open ?? 0, e), wide: (fc.wide ?? 0) + 0.6 * m.wide, lid: mix(lid, 1, b), lowLid: mix(fc.lowLid ?? 0.28, 0.6, b), browUp: (fc.browUp ?? 0) + 0.5 * e, lookX: (fc.lookX ?? 0) + (p.yaw ? 0 : 1.5 * n(4)) }); };
  const laugh = win(t, 7.05, 8.75, 0.15, 0.3), ha = Math.sin(t * 27), sad = is(4) ? 1 - win(t, 9.3, 11.2, 0.5) * 0.6 : 0;

  // the brothers
  if (inHatch) {
    const ask = win(t, 21.3, 22.4, 0.3, 0.3), two = win(t, 22.45, 25.4, 0.3, 0.3), ride = is(12, 13) ? 1 : 0;
    go(fade, 0, blend({ ...DRIVE, yaw: 0 }, { ...DRIVE, yaw: 52, turn: 12 }, ride ? 0 : Math.max(ask, two, ease((t - 20.9) / 0.4))), { smile: 0.75 + 0.2 * ride, lid: 0.32, browUp: 0.25 + 0.3 * two, lookX: ride ? (win(t, 26.3, 27.0) * -14) : 10 });
    go(curly, 1, blend(SIT, { ...SIT, yaw: 48, turn: 22, lean: 12, armR: [60, 30, 0], foreR: [86, -6, 0] }, ride ? 0 : Math.max(ask, 0.75 * two)), { smile: ride ? 1 : 0.9, lid: 0.25, browUp: 0.5, open: ride ? 0.2 : 0, lookX: ride ? 0 : 10, lookY: 2 });
    if (ride) curly.pose({ ...SIT, nod: 5 * Math.sin(t * 8.4), yaw: 14, roll: 4 * Math.sin(t * 4.2) });
  } else {
    const look = ease((t - 1.0) / 0.6), calm = is(6) ? 1 : 0;
    go(fade, 0, { ...blend(is(0) ? CARRY : STAND, CROSS, calm ? ease((t - 13.3) / 0.7) : 0), yaw: is(0) ? mix(-14, 22, look) : calm ? 12 : 26 - 8 * sad, nod: 5 * sad * (1 - calm) + (is(6) ? -2 : 0) }, { smile: calm ? 0.35 + 0.35 * ease((t - 15.3) / 0.5) : is(4) ? -0.25 : is(0) ? 0.5 - 0.5 * look : 0.05, browIn: calm ? -0.15 : 0.25, browUp: calm ? 0.15 : -0.1, lid: calm ? 0.36 : 0.34, lookX: is(0) ? 0 : 9, lookY: 0 });
    const ex = win(t, 9.0, 11.1, 0.3, 0.3); go(curly, 1, { ...blend(is(0) ? CARRY : STAND, { ...STAND, armR: [26, 8, 0], foreR: [74, 22 - 14 * Math.sin(t * 5), 0], handR: [-20, 0, 0], armL: [20, 2, 0], foreL: [66, 14 + 12 * Math.sin(t * 5 + 1), 0], handL: [-20, 0, 0], lean: 3 }, ex), yaw: is(0) ? mix(16, 26, look) : 24, nod: is(6) ? 3 - 5 * ease((t - 14.6) / 0.5) : 2 }, { smile: is(6) ? 0.1 + 0.6 * ease((t - 15.2) / 0.5) : is(4) ? 0.1 : is(0) ? 0.6 - 0.6 * look : 0, browIn: -0.5 * (is(4) ? 1 : 0.3), browUp: 0.5, lid: 0.2, lookX: is(6) ? mix(8, -16, win(t, 14.4, 15.6)) : 9 });
  }
  // the couple
  if (guests) {
    go(rich, 2, { ...SIT, lean: 2, nod: 6, yaw: -6, armL: [20, -24, 0], armR: [20, -24, 0], foreL: [50, -40, 0], foreR: [50, -40, 0] }, { smile: -0.75, browIn: 0.55, browUp: -0.3, lid: 0.42, lookX: -12 + 22 * win(t, 26.2, 27.2), lookY: 2 });
    go(lady, 3, { ...SIT, lean: 2, yaw: 10, roll: -5, nod: 3, armL: [20, -24, 0], armR: [20, -24, 0], foreL: [50, -40, 0], foreR: [50, -40, 0] }, { smile: -0.7, browIn: 0.5, browUp: 0.3 });
  } else if (walkout) {
    const no = win(t, 11.35, 13.4, 0.25, 0.3), b = is(3) ? laugh : 0;
    go(rich, 2, { ...blend(HIP, POINT, is(3) ? ease((t - 7.2) / 0.35) : no), yaw: -16, lean: 6 * no - 11 * b + 2.5 * b * ha, nod: -8 * b + 2.5 * b * ha, y: -0.008 * b * ha }, { smile: 1, open: 0.55 * b * (0.7 + 0.3 * ha), browUp: 0.5 * no, browIn: is(5) ? 0.35 : -0.2, lid: is(3) ? 0.5 : 0.36, lowLid: is(3) ? 0.5 : 0.3, lookX: -10, lookY: -2 });
    go(lady, 3, { ...STAND, armR: [24 + 20 * b, 4 - 20 * b, 0], foreR: [96 + 24 * b, -34 - 10 * b, 0], handR: [20, 0, 0], tilt: 3, yaw: is(3) ? -12 : 14, lean: 7 * b + 2.5 * b * ha, nod: 4 * b + 2.5 * b * ha, roll: 5, y: -0.006 * b * ha }, { smile: 0.95, open: 0.5 * b * (0.7 + 0.3 * ha), browUp: 0.5 });
  } else {
    const hi = win(t, 2.7, 4.3), bin = win(t, 4.4, 7.0), shock = after ? Math.exp(-(t - T.bang) * 1.1) : 0, rv = win(t, 15.9, T.bang, 0.2, 0.05), cry = win(t, 17.95, 18.95, 0.12, 0.3), ashamed = after ? ease((t - 18.9) / 0.5) : 0, call = is(9, 10, 11) ? 1 : 0, glance = win(t, 24.15, 25.0, 0.3, 0.25);
    go(rich, 2, { ...blend(DRIVE, { ...DRIVE, armR: [18, 30, 0], foreR: [92, -18, 0], handR: [-10, 0, 0] }, Math.max(hi, rv * 0)), lean: -8 - 9 * shock + 2 * rv, yaw: after ? (call ? mix(-38, -44, glance) : -26 * win(t, 19.1, 20.4) + 6 * cry) : is(7) ? -8 : -34, nod: -9 * shock + 7 * ashamed, roll: 4 * hi, y: 0.02 * shock }, { smile: after ? mix(-0.25, call ? -0.5 : 0.45, win(t, 19.2, 20.4)) - 0.2 * ashamed : 0.95, browUp: shock * 1.5 + 0.4 * hi + 0.5 * ashamed, browIn: after ? -0.7 * ashamed : 0.25, lid: after ? 0.28 - 0.28 * shock + 0.1 * ashamed : 0.4, open: 0.75 * shock * (t < 17.7 ? 1 : 0), lookX: after ? -14 * win(t, 19, 20.4) - 8 * call : -12, lookY: call ? -4 * (1 - glance) : 0 });
    go(lady, 3, { ...blend(SIT, { ...SIT, armR: [38, 12, 0], foreR: [104, -30, 0], handR: [30, 0, 0] }, Math.max(bin, 0.0)), yaw: after ? 40 * Math.max(cry, win(t, 18.9, 20.4)) - 26 * call * (1 - glance) + 34 * glance : is(7) ? 0 : -26, nod: -6 * shock + 3 * bin, roll: -7 * bin + 4 * call, lean: -8 - 8 * shock + 5 * cry, armL: cry > 0.01 ? mixV(SIT.armL!, [44, 6, 0], cry) : SIT.armL, foreL: cry > 0.01 ? mixV(SIT.foreL!, [84 + 10 * Math.sin(t * 16), 0, 0], cry) : SIT.foreL }, { smile: after ? -0.55 : 0.8, browUp: shock * 1.6 + 0.7 * bin + 0.5 * cry, browIn: 0.6 * cry, open: 0.7 * shock * (t < 17.7 ? 1 : 0) });
  }

  // ---- parcels: two carried, a stack on the pavement, later on the couple's laps
  const inCar = (b: THREE.Object3D, x: number, y: number, z: number, s = 1) => { if (b.parent !== hatch.body) hatch.body.add(b); b.position.set(x, y, z); b.scale.setScalar(s / 1.12); b.rotation.set(0, 0, 0); }, out = (b: THREE.Object3D, p: P3, ry = 0) => { if (b.parent !== w.group) w.group.add(b); b.position.set(...p); b.scale.setScalar(1); b.rotation.set(0, ry, 0); };
  const carry = is(0); [fade, curly].forEach((a, i) => { const b = boxes[i]; b.visible = true; if (carry) { const r = a.root.rotation.y; out(b, [a.root.position.x + Math.sin(r) * 0.4, 1.19, a.root.position.z + Math.cos(r) * 0.4], r); } else if (guests) inCar(b, i ? -0.5 : 0.5, 0.98, -0.95, 0.72); else if (!inHatch) out(b, i ? [-3.3, 0.17 + 0.62, 2.5] : [-4.15, 0.34, 2.4], i * 0.3); else b.visible = false; });
  ([[-3.35, 0.39, 2.5, 0.1], [-4.1, 0.35, 1.7, -0.2], [-3.4, 0.32, 1.6, 0.4], [-4.5, 0.38, 2.9, 0.2], [-3.35, 0.77, 2.5, 0.35]] as const).forEach(([x, y, z, r], i) => { const b = boxes[2 + i]; b.visible = !inHatch; out(b, [x, y, z], r); }); if (guests) { boxes[6].visible = true; inCar(boxes[6], 0, 0.78, -0.36, 0.8); }

  // ---- camera: [from, to] position and look, fov, focus distance point, blur
  type K = { p: [P3, P3]; l: [P3, P3]; fov: number; dof: number; at?: P3; e?: boolean }; const H = new THREE.Vector3(hx, 0, hz), rel = (v: P3): P3 => [v[0] + H.x, v[1], v[2] + H.z];
  const C: K[] = [
    { p: [[-0.35, 1.3, 14.6], [-0.4, 1.5, 13.0]], l: [[-0.45, 1.75, 0], [-0.5, 1.5, 0]], fov: 46, dof: 3, at: [-2, 1.4, 3.7] },
    { p: [[1.05, 1.95, 3.75], [1.15, 1.9, 3.45]], l: [[1.25, 1.3, 0.3], [1.3, 1.34, 0.3]], fov: 36, dof: 11 },
    t < 5.75 ? { p: [[0.05, 1.72, 2.35], [0.2, 1.68, 2.1]], l: [[0.86, 1.36, 0.35], [0.86, 1.38, 0.35]], fov: 30, dof: 13 } : { p: [[-1.2, 1.0, 7.0], [-1.45, 0.95, 6.2]], l: [[-2.25, 0.95, 1.5], [-2.25, 0.9, 1.5]], fov: 33, dof: 9, at: [-2.1, 0.7, 2.2] },
    { p: [[0.5, 1.05, 8.0], [0.72, 1.15, 7.5]], l: [[1.12, 1.02, 4], [1.15, 1.08, 4]], fov: 37, dof: 8 },
    { p: [[-1.3, 1.62, 7.45], [-1.4, 1.6, 7.0]], l: [[-2.03, 1.45, 3.7], [-2.03, 1.47, 3.7]], fov: 34, dof: 11 },
    { p: [[0.55, 1.45, 6.35], [0.75, 1.5, 5.85]], l: [[1.38, 1.4, 4], [1.42, 1.48, 4]], fov: 34, dof: 11, at: [1.55, 1.6, 4.05] },
    { p: [[-1.5, 1.62, 6.3], [-1.85, 1.6, 5.5]], l: [[-2.25, 1.47, 3.7], [-2.36, 1.53, 3.75]], fov: 31, dof: 13, at: [-2.45, 1.6, 3.8] },
    { p: [[0.1, 1.15, 7.2], [0.25, 1.2, 6.7]], l: [[1.15, 1.02, 1], [1.15, 1.2, 1]], fov: 38, dof: 6, at: [1.2, 1.3, 0.8] },
    { p: [[-0.5, 1.85, 3.3], [-0.36, 1.8, 3.0]], l: [[1.2, 1.36, 0.3], [1.22, 1.4, 0.3]], fov: 37, dof: 9 },
    { p: [[1.0, 1.85, 2.35], [0.8, 1.75, 2.0]], l: [[-1.95, 1.3, 0.8], [-1.95, 1.38, 0.82]], fov: 39, dof: 8, at: [-1.9, 1.4, 0.8] },
    { p: [[0.5, 1.66, 1.72], [0.32, 1.62, 1.6]], l: [[-1.85, 1.4, 0.86], [-1.84, 1.42, 0.86]], fov: 35, dof: 10, at: [-1.75, 1.45, 0.85] },
    { p: [[-0.42, 1.8, 3.1], [-0.3, 1.75, 2.8]], l: [[1.2, 1.38, 0.3], [1.22, 1.42, 0.3]], fov: 36, dof: 10 },
    { p: [rel([0.15, 1.82, 4.0]), rel([-0.08, 1.76, 3.5])], l: [rel([0, 1.36, 0]), rel([0, 1.42, 0])], fov: 33, dof: 5, at: rel([0, 1.3, -0.1]) },
    { p: [[0.5, 1.75, -4.6], [0.35, 3.0, -5.4]], l: [[-0.35, 1.25, 4], [-0.3, 1.9, 9]], fov: 42, dof: 0 },
  ];
  const c = C[shot], sub = is(2) ? (t < 5.75 ? cl((t - s0) / (5.75 - s0)) : cl((t - 5.75) / (7.02 - 5.75))) : u, q = is(13) ? ease(sub) : sub, v3 = (a: [P3, P3]) => new THREE.Vector3(...a[0]).lerp(new THREE.Vector3(...a[1]), q), pos = v3(c.p), look = v3(c.l);
  const kick = sh * 0.05 * (f % 2 ? 1 : -1) + (shot === 0 && t > T.stop ? 0.02 * Math.exp(-(t - T.stop) * 8) * (f % 2 ? 1 : -1) : 0); pos.y += kick; cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(look); cam.fov = c.fov; cam.near = 0.1; cam.far = 600; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  smoke.root.position.set(SPORT[0] + 0.15, 0.95, SPORT[2] + 1.5); smoke.root.visible = after; smoke.update(t - T.bang, is(8, 11) ? 0.7 : 1, cam.position);
  w.fill.intensity = is(9, 10) ? 5 : is(12) ? 9 : 0; w.fill.position.copy(pos).add(new THREE.Vector3(0, 0.3, 0.2));
  const dir = cam.getWorldDirection(new THREE.Vector3()); fx.lens.focus = Math.max(0.3, (c.at ? new THREE.Vector3(...c.at) : look.clone()).sub(pos).dot(dir)); fx.lens.cInf = c.dof;
  const mid = is(0) ? new THREE.Vector3(-0.5, 1, 0) : is(13) ? new THREE.Vector3(-0.3, 1, 5) : new THREE.Vector3(look.x, 1, look.z); street.update(mid, is(0, 13) ? 11 : 4.6, cam);
  const post = useMemo(() => <EffectComposer multisampling={4}>{[fx.lens.pre, fx.lens.main, fx.bloom, fx.tone, fx.vig].map((o, k) => <primitive key={k} object={o} dispose={null} />)}</EffectComposer>, [fx]);
  return <><primitive object={w.group} dispose={null} />{post}</>;
};
export const Brothers: React.FC = () => {
  const [raws, set] = useState<Raw[][]>(), [h] = useState(() => delayRender("models", { timeoutInMilliseconds: 120000 }));
  useEffect(() => { Promise.all([Promise.all(CAST.map(loadRaw)), Promise.all([loadCar("sport"), loadCar("hatch")])]).then((r) => { set(r); continueRender(h); }); }, [h]);
  const dpr = (getInputProps() as { post?: { dpr?: number } }).post?.dpr;
  return <AbsoluteFill style={{ background: "#000" }}>{raws && <ThreeCanvas width={1080} height={1920} {...(dpr ? { dpr } : {})} shadows="soft" gl={{ antialias: false, stencil: false, toneMappingExposure: 0.9 }}><Inner raws={raws[0]} cars={raws[1]} /></ThreeCanvas>}</AbsoluteFill>;
};
