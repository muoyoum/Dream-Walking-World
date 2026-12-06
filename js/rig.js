// 灯光、雾、相机与渲染器：暖色侧主光 + 世界色阴影 + 长焦微距感
import * as THREE from '../vendor/three.module.js';
import { REGION_DEFS } from './ground.js';
import { heightAt } from './terrain.js';
import { lerp } from './rng.js';

const FOG_BY_REGION = {
  sea: 0xbfd2d4,
  isle: 0xcfe0d2,
};
for (const d of REGION_DEFS) FOG_BY_REGION[d.id] = d.fog;

export function buildRig(app) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  app.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const baseFog = FOG_BY_REGION.human;
  scene.fog = new THREE.Fog(baseFog, 85, 430);
  scene.background = new THREE.Color(baseFog);

  // 长焦：垂直 FOV 30，相机俯角在 main 的跟随逻辑中保持 ~45°
  const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 1, 2400);
  camera.position.set(0, 40, 60);

  // 半球环境光：暖天 / 地色反弹
  const hemi = new THREE.HemisphereLight(0xffefd6, 0x8a7358, 1.5);
  scene.add(hemi);

  // 主光：侧前方 45-55°，暖调，投影跟随飞机
  const key = new THREE.DirectionalLight(0xffd9a8, 2.6);
  key.position.set(-60, 90, 45);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 10;
  key.shadow.camera.far = 320;
  const ext = 150;
  Object.assign(key.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  scene.add(key, key.target);

  // 正面补光，防止朝相机卡片发灰
  const fill = new THREE.DirectionalLight(0xf2dcc2, 0.7);
  fill.position.set(40, 35, 80);
  scene.add(fill);

  const fogColor = new THREE.Color(baseFog);
  let targetFog = baseFog;

  return {
    renderer, scene, camera, key,
    setRegionFog(id) { targetFog = FOG_BY_REGION[id] ?? baseFog; },
    follow(px, pz, dt) {
      // 主光与阴影盒跟随飞机（世界包裹），灯位/target 的 y 贴合地形高度
      const gy = heightAt(px, pz);
      key.target.position.set(px, gy, pz);
      key.position.set(px - 60, gy + 90, pz + 45);
      const c = new THREE.Color(targetFog);
      fogColor.lerp(c, Math.min(1, dt * 1.6));
      scene.fog.color.copy(fogColor);
      scene.background.copy(fogColor);
    },
    resize() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    },
  };
}
