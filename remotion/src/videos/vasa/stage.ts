// Open-water stage for the Vasa short: sky, clouds, sea, fog and the camera-relative sun. Uses the look values of the
// bridge short (lights.ts, shade.ts, water shader) without its bridge and town.
import * as THREE from "three";
import { LIGHTS, LOOK } from "../bridge/lights";
import { CHAR, LFB, TONE, untone } from "../bridge/shade";
import { cloudHD, waterFar, waterNear } from "../bridge/paint";
import { WATER_COL, WATER_DECL } from "../bridge/world";
import { NOINK } from "../bridge/ink";

export class Stage {
  root = new THREE.Group();
  private hemi = new THREE.HemisphereLight(); private sun = new THREE.DirectionalLight();
  private sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>; private fog = new THREE.Fog("#ffffff", 25, 420);
  private clouds: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  private maps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
  private W: Record<string, THREE.IUniform>;

  constructor() {
    const R = this.root, col = () => ({ value: new THREE.Color() });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), new THREE.ShaderMaterial({
      uniforms: { c0: col(), c1: col(), c2: col(), c3: col(), c4: col(), e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0)); vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el)); c = mix(c, c3, smoothstep(e.y, e.z, el)); c = mix(c, c4, smoothstep(e.z, e.w, el)); gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false }));
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    R.add(this.sky, this.hemi, this.sun, this.sun.target);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60, w = 130 + (i % 4) * 30;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.maps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1); m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }
    const near = waterNear(), far = waterFar();
    for (const t of [near, far]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.needsUpdate = true; }
    this.W = { wNearC: col(), wMidC: col(), wFarC: col(), wCrest: col(), wTrough: col(), wGlint: col(), wShade: { value: new THREE.Vector3() }, wNearTex: { value: near }, wFarTex: { value: far }, wTime: { value: 0 } };
    const wm = new THREE.MeshLambertMaterial();
    wm.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.W);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;").replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", WATER_DECL).replace("#include <map_fragment>", WATER_COL).replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.directDiffuse = diffuseColor.rgb * mix(wShade, vec3(1.0), sunVis);\n  reflectedLight.indirectDiffuse = vec3(0.0);");
    };
    wm.customProgramCacheKey = () => "vasaSea1";
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), wm); sea.receiveShadow = true; R.add(sea);
  }

  /** light, sky and sea for a posed camera; fx, fz = the shot's (frozen) horizontal view direction, focus = its subject */
  update(cam: THREE.PerspectiveCamera, scene: THREE.Scene, light: "day" | "golden", focus: THREE.Vector3, radius: number, fx: number, fz: number, t: number, sunAz?: number) {
    const L = LIGHTS[light], K = LOOK[light], rad = THREE.MathUtils.degToRad, az = rad(sunAz ?? L.az), el = rad(L.el), n = Math.hypot(fx, fz) || 1;
    const dir = new THREE.Vector3(((fx * Math.cos(az) - fz * Math.sin(az)) / n) * Math.cos(el), Math.sin(el), ((fz * Math.cos(az) + fx * Math.sin(az)) / n) * Math.cos(el));
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI; this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    this.sun.position.copy(focus).addScaledVector(dir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -radius; sc.right = sc.top = radius; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (radius / 12);
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift); TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...K.bounce); TONE.uSat.value = K.sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad; CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const u = this.sky.material.uniforms, e = K.sky.e.map(rad);
    K.sky.c.forEach((h, i) => untone(h, u["c" + i].value)); u.e.value.set(e[1], e[2], e[3], e[4]); this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear + 50; this.fog.far = L.fogFar + 180; // ship shots stand 60-110 m back: the town haze would wash her out
    scene.fog = this.fog; scene.background = null;
    this.clouds.forEach((m, i) => { m.lookAt(cam.position.x, m.position.y, cam.position.z); m.material.map = this.maps[light][i % 4]; });
    const c = K.water, W = this.W;
    untone(c.near, W.wNearC.value); untone(c.mid, W.wMidC.value); untone(c.far, W.wFarC.value); untone(c.crest, W.wCrest.value); untone(c.trough, W.wTrough.value); untone(c.glint, W.wGlint.value);
    W.wShade.value.set(...c.shade); W.wTime.value = t;
  }
}
