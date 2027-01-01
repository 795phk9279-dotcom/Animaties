// Turntable / line-up of the sculpted cast, for checking the models.
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, getInputProps, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { Actor, Raw, Who, loadRaw } from "./actor";
import { Car, loadCar } from "./car";
const CAST: Who[] = ["fade", "curly", "rich", "lady"];
const Inner: React.FC<{ raws: Raw[]; cars: Raw[] }> = ({ raws, cars }) => {
  const f = useCurrentFrame(), { camera, scene, gl } = useThree(), cam = camera as THREE.PerspectiveCamera;
  const actors = useMemo(() => raws.map((r, i) => new Actor(r, CAST[i])), [raws]);
  const autos = useMemo(() => [new Car(cars[0], "sport"), new Car(cars[1], "hatch")], [cars]);
  useMemo(() => { const p = new THREE.PMREMGenerator(gl); scene.environment = p.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55; scene.background = new THREE.Color(0xd9b994); gl.toneMapping = THREE.NeutralToneMapping; gl.toneMappingExposure = 0.8; }, [gl, scene]);
  // frame: 0 = all; 10..13 = face of one; 20..23 = three-quarter face; 30..33 = body; 40..43 talking
  const k = Math.floor(f / 10), i = f % 10;
  actors.forEach((a, j) => { a.root.visible = k === 0 || j === i; a.root.position.x = k === 0 ? (j - 1.5) * 0.72 : 0; a.root.rotation.y = k === 2 ? 0.75 : k === 5 ? 1.57 : 0; a.pose({ armL: [0, -22, 0], armR: [0, -22, 0], foreL: [18, -8, 0], foreR: [18, -8, 0] }); a.face(k === 4 ? { open: 0.8, smile: 0.7, browUp: 0.5 } : {}); });
  const face = k === 1 || k === 2 || k >= 4; cam.position.set(0, face ? 1.66 : 1, face ? 1.5 : k ? 5.2 : 9); cam.fov = face ? 24 : k ? 24 : 33; cam.lookAt(0, face ? 1.6 : 0.95, 0); cam.updateProjectionMatrix();
  if (k === 5) { actors.forEach((a) => (a.root.visible = false)); cam.position.set(i % 2 ? 4.2 : 3.6, 1.9, i % 2 ? -7 : 7); cam.fov = 28; cam.lookAt(0, 0.6, 0); cam.updateProjectionMatrix(); }
  autos.forEach((a, j) => { a.root.visible = k === 5 && (i >> 1) === j; a.update(0, 20); });
  return <>{autos.map((a, j) => <primitive key={"c" + j} object={a.root} />)}{actors.map((a, j) => <primitive key={j} object={a.root} />)}<directionalLight position={[2.5, 4, 4]} intensity={2.6} color="#ffe6c4" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.01} shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={2.5} shadow-camera-bottom={-2} /><directionalLight position={[-3, 3, -3]} intensity={2.5} color="#ffb070" /><mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[20, 20]} /><meshStandardMaterial color="#c9a47c" roughness={0.6} /></mesh></>;
};
export const Lineup: React.FC = () => {
  const [raws, set] = useState<Raw[][]>(), [h] = useState(() => delayRender("models"));
  useEffect(() => { Promise.all([Promise.all(CAST.map(loadRaw)), Promise.all([loadCar("sport"), loadCar("hatch")])]).then((r) => { set(r); continueRender(h); }); }, [h]);
  const dpr = (getInputProps() as { post?: { dpr?: number } }).post?.dpr;
  return <AbsoluteFill>{raws && <ThreeCanvas width={1080} height={1920} {...(dpr ? { dpr } : {})} shadows><Inner raws={raws[0]} cars={raws[1]} /></ThreeCanvas>}</AbsoluteFill>;
};
