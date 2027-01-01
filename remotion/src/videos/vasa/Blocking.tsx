// Rough blocking animatic: plain boxes and pegs, only to judge cameras, timing and staging. Not the final
// look; crossfades, lens blur, flying hats and water jets are not drawn here.
import React from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { FPS, FLASH_AT, SHOTS, T, V3, camAt, canoeAt, clamp01, runnersX, shipAt, shotIndexAt, CANOE, ROOM, HALL } from "./story";

const Box: React.FC<{ p: V3; s: V3; c: string; r?: V3 }> = ({ p, s, c, r }) => <mesh position={p} rotation={r}><boxGeometry args={s} /><meshLambertMaterial color={c} /></mesh>;
/** 1.8 m peg figure, soles at p */
const Man: React.FC<{ p: V3; c: string; up?: number; crown?: boolean }> = ({ p, c, up = 0, crown }) => (
  <group position={p}>
    <Box p={[0, 0.75, 0]} s={[0.45, 1.1, 0.3]} c={c} />
    <mesh position={[0, 1.6, 0]}><sphereGeometry args={[0.33, 14, 10]} /><meshLambertMaterial color="#f0cfae" /></mesh>
    {[-1, 1].map((k) => <Box key={k} p={[k * 0.38, 1.1 + 0.45 * up, 0]} s={[0.12, 0.8, 0.12]} c={c} r={[0, 0, k * (0.5 - 0.9 * up)]} />)}
    <Box p={[0, 1.97, 0]} s={crown ? [0.5, 0.25, 0.5] : [0.6, 0.12, 0.6]} c={crown ? "#f4c430" : "#3b2a33"} />
  </group>
);
const hull = (() => {
  const s = new THREE.Shape();
  s.moveTo(-5.5, 22); s.lineTo(-5.8, -12); s.quadraticCurveTo(-4.5, -22, 0, -26); s.quadraticCurveTo(4.5, -22, 5.8, -12); s.lineTo(5.5, 22);
  const g = new THREE.ExtrudeGeometry(s, { depth: 12, bevelEnabled: false });
  g.rotateX(Math.PI / 2); g.translate(0, 8, 0); // sides only (the caps do not triangulate): rail at y = 8, keel at -4, bow at -z; the deck is two boxes
  return g;
})();
const Ship: React.FC<ReturnType<typeof shipAt> & { runners?: number }> = ({ pos, heel, sink, sails, guns, sculpt, runners }) => (
  <group position={[pos[0], pos[1] - sink, pos[2]]} rotation={[0, 0, THREE.MathUtils.degToRad(heel)]}>
    <mesh geometry={hull}><meshLambertMaterial color="#8a5630" side={THREE.DoubleSide} /></mesh>
    <Box p={[0, 7.8, 5]} s={[11, 0.3, 34]} c="#c49a5e" /><Box p={[0, 7.8, -16]} s={[8.5, 0.3, 8]} c="#c49a5e" />
    <Box p={[0, 12, 18]} s={[10.5, 8, 9]} c="#a5402f" />
    {sculpt > 0 && Array.from({ length: 24 }, (_, i) => <Box key={i} p={[i % 2 ? 5.4 : -5.4, 9.5 + (i % 3) * 2.4, 14.5 + (i >> 2) * 1.3]} s={[0.7 * sculpt, 1.5 * sculpt, 0.7 * sculpt]} c="#f0b93a" />)}
    {[2, 5].flatMap((y) => Array.from({ length: 10 }, (_, i) => [-1, 1].map((k) => (
      <group key={`${y}${i}${k}`} position={[k * 5.75, y, -11 + i * 3]}>
        <Box p={[0, 0, 0]} s={[0.3, 1.2, 1.2]} c="#1d1418" />
        {guns > 0 && <Box p={[k * 0.8 * guns, 0, 0]} s={[1.8 * guns, 0.5, 0.5]} c="#c98d3c" />}
        {guns > 0 && <Box p={[k * 0.5, 0.9, 0]} s={[0.9 * guns, 0.15, 1.2]} c="#c23b2e" />}
      </group>))))}
    {([[-15, 34], [0, 42], [14, 28]] as const).map(([z, h], i) => (
      <group key={z} position={[0, 8, z]}>
        <Box p={[0, h / 2, 0]} s={[0.8, h, 0.8]} c="#6b4526" />
        {(i < 2 ? [0.32, 0.7] : [0.5]).map((q) => <Box key={q} p={[0, h * q + 3, 0]} s={[19 - q * 8, 0.5, 0.5]} c="#6b4526" />)}
        {sails > 0 && (i < 2 ? [0.32, 0.7] : [0.5]).map((q) => <Box key={q} p={[0, h * q + 3 - 4.5 * sails, -0.9]} s={[18 - q * 8, 9 * sails, 0.4]} c="#f3ead2" />)}
      </group>))}
    {runners !== undefined && Array.from({ length: 30 }, (_, i) => <Man key={i} p={[runners + ((i % 3) - 1) * 0.9, 8, -12 + Math.floor(i / 3) * 1.25]} c={i % 2 ? "#3f6fb0" : "#b04a3f"} />)}
  </group>
);
const Harbour: React.FC<{ id: number; t: number }> = ({ id, t }) => {
  const cheer = id === 6 ? 0.6 + 0.4 * Math.sin(t * 14) : id === 8 ? 1 : 0;
  return <>
    <Box p={[-95, -3, 0]} s={[90, 10, 400]} c="#b8ab98" />
    {Array.from({ length: 26 }, (_, i) => <group key={i} position={[-78 - (i % 2) * 14, 2, -150 + i * 11.5]}>
      <Box p={[0, 5, 0]} s={[10, 10 + (i % 3) * 2, 10]} c={["#c9785a", "#e0c08a", "#d9d0bd"][i % 3]} /><Box p={[0, 12 + (i % 3), 0]} s={[7, 4, 10]} c="#8b3f33" /></group>)}
    {Array.from({ length: 90 }, (_, i) => { const z = -34 + Math.floor(i / 3) * 2.2; return (z < -8 && z > -46) ? null :
      <Man key={i} p={[-52 - (i % 3) * 1.6, 2, z + (i % 3) * 0.6]} c={["#3f6fb0", "#b04a3f", "#4b8a57", "#8a5aa0"][(i * 7) % 4]} up={cheer} />; })}
    <Man p={[-60, 2, -16]} c="#6a2c8c" crown up={0.3 + 0.7 * clamp01((t - 9) % 1)} />
    {id === 3 && <Box p={[-59.3, 2.75, -15.4]} s={[0.7, 0.5, 0.05]} c="#f7f0dc" r={[0, 0.8, 0]} />}
    {(id === 12 || id === 13) && <><Man p={[-60, 2, -40]} c="#33475b" /><Box p={[-59.5, 2.8, -39.5]} s={[0.5, 0.6, 0.06]} c={id === 12 ? "#f7f0dc" : "#d1322b"} r={[0, 0.85, 0]} /></>}
    {(id === 14 || id === 15) && <Man p={[-47, 2, -30]} c="#1f2c4d" up={t > T.stop ? 1 : 0} />}
    {id === 5 && t > T.salute && Array.from({ length: 6 }, (_, i) => <mesh key={i} position={[-9 - 5 * (t - T.salute), 4 + i % 2, shipAt(5, t).pos[2] - 9 + i * 5]}><sphereGeometry args={[1 + 2.2 * clamp01(t - T.salute), 12, 8]} /><meshLambertMaterial color="#f2f2f2" /></mesh>)}
  </>;
};
const Canoe: React.FC<{ id: number; t: number }> = ({ id, t }) => {
  const a = id === 18 ? { stand: 1, roll: 7 * Math.sin(t * 5) } : canoeAt(t);
  return <group position={CANOE} rotation={[0, 0, THREE.MathUtils.degToRad(a.roll)]}>
    <Box p={[0, 0.25, 0]} s={[1, 0.5, 4.5]} c="#b5542f" />
    <Man p={[0, -0.25 + 0.75 * a.stand, 0]} c="#3f6fb0" />
    {id === 18 && [0, 1, 2, 3].map((k) => <Box key={k} p={[(k % 2) * 0.1, 1.15 + k * 0.26, -0.5]} s={[1.9, 0.24, 0.24]} c="#c98d3c" />)}
  </group>;
};
const Room: React.FC<{ t: number }> = ({ t }) => <group position={ROOM}>
  <Box p={[0, 3, 3]} s={[16, 9, 0.3]} c="#7c5a48" /><Box p={[0, -0.1, 0]} s={[16, 0.2, 14]} c="#5d4436" /><Box p={[0, 0.9, -1]} s={[4, 0.15, 1.3]} c="#9a6a3c" />
  {[-1.1, 0, 1.1].map((x, i) => <React.Fragment key={x}><Man p={[x, 0.15, 0.2]} c={["#33475b", "#6b3a3a", "#47603f"][i]} up={t < T.kingDoc ? 0.6 : 0} />
    {t > T.medal && <Box p={[x, 1.15, -0.05]} s={[0.24, 0.24, 0.1]} c="#f4c430" />}</React.Fragment>)}
  {t > T.kingDoc && <Box p={[0, 1.0, -1.1]} s={[1.3, 0.04, 0.9]} c="#f7f0dc" />}
</group>;
const Hall: React.FC<{ t: number }> = ({ t }) => <group position={HALL}>
  <Box p={[0, -0.2, 0]} s={[140, 0.4, 160]} c="#6c6f78" /><Box p={[0, 30, 60]} s={[140, 60, 1]} c="#3e4250" /><Box p={[45, 30, 0]} s={[1, 60, 160]} c="#4a4e5e" />
  {[-20, -18.9, -17.8, -16.7, -15.6].map((x, i) => <group key={x} position={[x, 0, -30 + (i % 2)]} rotation={[i === 1 && t > T.sneeze ? 0.5 : 0, i !== 1 && t > T.sneeze + 0.2 ? 2.4 : 0, 0]}><Man p={[0, 0, 0]} c={["#3f6fb0", "#e08a2e", "#4b8a57", "#b04a3f", "#8a5aa0"][i]} /></group>)}
</group>;

const Scene: React.FC = () => {
  const fr = useCurrentFrame(), { camera, scene } = useThree(), t = fr / FPS, i = shotIndexAt(fr), s = SHOTS[i], c = camAt(i, fr);
  const cam = camera as THREE.PerspectiveCamera;
  cam.position.set(...c.pos); cam.fov = c.fov; cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(THREE.MathUtils.degToRad(c.roll)); cam.updateProjectionMatrix();
  scene.background = new THREE.Color({ day: "#8fbdf0", golden: "#f2b27c", inside: "#2b2d38" }[s.light]);
  const ship = s.id === 19 ? { ...shipAt(11, T.down + 3), pos: [-8, 0, -25] as V3, heel: 12, sink: 38 } : shipAt(s.id, t);
  return <>
    <hemisphereLight args={["#ffffff", "#8a7f90", 1.6]} /><directionalLight position={s.light === "golden" ? [-20, 15, -60] : [-60, 70, -50]} intensity={2} color={s.light === "golden" ? "#ffb060" : "#fff3e0"} />
    {s.id < 20 && <mesh rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[2000, 2000]} /><meshLambertMaterial color={s.light === "golden" ? "#5b6f9a" : "#2f9fc0"} /></mesh>}
    {(s.id < 16 || s.id === 19 || s.id > 21) && <Ship {...ship} runners={s.id === 14 || s.id === 15 ? runnersX(t) : undefined} />}
    {(s.id < 16 || s.id === 19) && <Harbour id={s.id} t={t} />}
    {s.id > 15 && s.id < 19 && <Canoe id={s.id} t={t} />}
    {(s.id === 20 || s.id === 21) && <Room t={t} />}
    {s.id > 21 && <Hall t={t} />}
  </>;
};
export const VasaBlocking: React.FC = () => {
  const k = useCurrentFrame() - FLASH_AT;
  return <AbsoluteFill><ThreeCanvas width={540} height={960} camera={{ near: 0.2, far: 1500 }}><Scene /></ThreeCanvas>
    {k >= 0 && k < 4 && <AbsoluteFill style={{ background: "#fff", opacity: [1, 0.75, 0.45, 0.2][k] }} />}</AbsoluteFill>;
};
