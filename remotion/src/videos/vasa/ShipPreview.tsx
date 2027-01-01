// The finished ship at sea in the final look (ink, lens, bloom, grade). "turn": an 8 s showcase orbit.
// "story": the ship shots of story.ts with their real cameras, without quay and cast.
import React, { useEffect, useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, getInputProps, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { InkPass, noInkFallback } from "../bridge/ink";
import { LensBlur } from "../bridge/lensblur";
import { GRADES, GRADE_STRENGTH, GradeEffect, gradeFor } from "../bridge/grade";
import { Ship } from "./ship";
import { Stage } from "./stage";
import { Cam, FPS, SHOTS, T, V3, ShipState, camAt, clamp01, endOf, glide, shipAt, shotIndexAt, STARTS } from "./story";

export const TURN_FRAMES = 240;
/** day sun for ship shots: behind the lens, a little right, so the port side and the sails are lit (the town preset is 75) */
export const SHIP_SUN_AZ = 158;
const turnCam = (f: number): Cam => {
  const u = f / (TURN_FRAMES - 1), a = THREE.MathUtils.degToRad(-148 + 205 * glide(u) + 12 * u), d = 88 + 50 * Math.abs(Math.sin(a));
  return { pos: [Math.sin(a) * d, 9 + 7 * u, Math.cos(a) * d], look: [0, 18, -7], fov: 46, roll: 0 };
};
const turnShip = (f: number): ShipState => ({ pos: [0, 0, 0], heel: 3 + 1.5 * Math.sin(f / 24), sink: 0, sails: glide((f - 20) / 45), guns: glide((f - 85) / 14), sculpt: glide((f - 110) / 24) });

const Inner: React.FC<{ mode: "turn" | "story" }> = ({ mode }) => {
  const f = useCurrentFrame(), { camera, scene } = useThree(), cam = camera as THREE.PerspectiveCamera, t = f / FPS;
  const ship = useMemo(() => new Ship(), []), stage = useMemo(() => new Stage(), []);
  const fx = useMemo(() => {
    const bloom = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
    const mip = bloom.mipmapBlurPass, set = mip.setSize.bind(mip); mip.setSize = (w: number, h: number) => set(Math.round((1920 * w) / Math.max(h, 1)), 1920);
    return { ink: new InkPass(scene, cam), lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }), bloom, tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day) };
  }, [cam, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);

  const i = shotIndexAt(f), shot = SHOTS[i], c = mode === "turn" ? turnCam(f) : camAt(i, f), state = mode === "turn" ? turnShip(f) : shipAt(shot.id, t);
  cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(THREE.MathUtils.degToRad(c.roll ?? 0));
  cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const light = mode === "story" && shot.light === "golden" ? "golden" : "day", look = new THREE.Vector3(...c.look);
  // sun direction frozen per shot: taken from the camera in the middle of the shot
  const mid = mode === "turn" ? c : camAt(i, (STARTS[i] + endOf(i)) >> 1), d = [mid.look[0] - mid.pos[0], mid.look[2] - mid.pos[2]];
  const wind = mode === "turn" ? 0.55 : shot.id === 1 ? 0.4 + 0.6 * clamp01((t - T.gust0) / 0.4) : shot.id === 7 || shot.id === 9 ? 0.9 : 0.55;
  ship.update(state, t, wind);
  stage.update(cam, scene, light, new THREE.Vector3(...(state.pos as V3)).setY(14), 52, d[0], d[1], t, light === "day" ? SHIP_SUN_AZ : undefined);
  noInkFallback(ship.root);
  cam.getWorldDirection(look); fx.lens.focus = Math.max(0.3, new THREE.Vector3(...c.look).sub(cam.position).dot(look)); fx.lens.cInf = mode === "turn" ? 0 : shot.dof;
  gradeFor(fx.grade, light);
  const post = useMemo(() => <EffectComposer multisampling={4}>{[fx.ink, fx.lens.pre, fx.lens.main, fx.bloom, fx.tone, fx.grade].map((o, k) => <primitive key={k} object={o} dispose={null} />)}</EffectComposer>, [fx]);
  return <><primitive object={stage.root} dispose={null} /><primitive object={ship.root} dispose={null} />{post}</>;
};
export const ShipPreview: React.FC<{ mode: "turn" | "story" }> = ({ mode }) => {
  const dpr = (getInputProps() as { post?: { dpr?: number } }).post?.dpr;
  return <AbsoluteFill><ThreeCanvas width={1080} height={1920} {...(dpr ? { dpr } : {})} shadows gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1 }} camera={{ fov: 40, near: 0.2, far: 1500 }}><Inner mode={mode} /></ThreeCanvas></AbsoluteFill>;
};
