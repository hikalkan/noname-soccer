// visual test bench: ?dev=anim&clip=shoot | ?dev=model
import * as THREE from 'three';
import { loadPlayers, PlayerView, playerUniforms, HAIRS } from './player/view.ts';
import { CLIPS, locomotion, sampleClip } from './player/clips.ts';
import { TEAMS } from './player/kit.ts';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const q = new URLSearchParams(location.search), mode = q.get('dev')!;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.debug.onShaderError = (gl, prog, vs, fs) => { const src = gl.getShaderSource(fs)!; console.error('VS', gl.getShaderInfoLog(vs), 'FS', gl.getShaderInfoLog(fs), 'LINK', gl.getProgramInfoLog(prog), src.length, gl.isContextLost(), (src.match(/#define (?:USE|NUM)[^\n]*/g) ?? []).join(',').slice(0, 400)); };
r.setSize(innerWidth, innerHeight); r.shadowMap.enabled = true; r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.3;
document.body.appendChild(r.domElement);
const sc = new THREE.Scene(); sc.background = new THREE.Color('#5d6b78');
sc.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.45;
const sun = new THREE.DirectionalLight('#fff4e6', 3.2); sun.position.set(4, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 6, bottom: -6 }); sun.shadow.normalBias = 0.01; sc.add(sun);
const rim = new THREE.DirectionalLight('#9fc4ff', 2.2); rim.position.set(-6, 5, -7); sc.add(rim);
const fl = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: '#3f6b2a', roughness: 1 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; sc.add(fl);
const cam = new THREE.PerspectiveCamera(24, innerWidth / innerHeight, 0.05, 200);
await document.fonts.load("50px 'Anton'"); await loadPlayers();
const mk = (i: number, keeper = false, team = 0) => new PlayerView(keeper ? TEAMS[team].gk : TEAMS[team].kit, { skin: TEAMS[team].skin[i % 11], hair: HAIRS[i % 8], hairColor: ['#15100c', '#2a1a10', '#4a2c16', '#100d0b', '#b98b4a'][i % 5], beard: [0.2, 0.9, 0.5, 0, 0.8][i % 5], fade: 0.9, boots: TEAMS[team].boots[i % 7], height: 1, bulk: 1, num: i + 2, name: TEAMS[team].players[i % 11], keeper });
if (mode === 'anim') {
  const n = +(q.get('n') ?? 8), name = q.get('clip')!, side = q.get('side') === '1', gk = q.has('gk');
  const v = +(q.get('v') ?? 8);
  for (let i = 0; i < n; i++) {
    const p = mk(0, gk);
    const f = i / (n - (name === 'run' || name === 'shuffle' ? 0 : 1));
    if (name === 'run') locomotion(p.pose, f, v, 0, { carry: +(q.get('carry') ?? 0), guard: +(q.get('guard') ?? 0), keeper: gk });
    else if (name === 'shuffle') locomotion(p.pose, f, v, 0, { guard: 1, side: 1, keeper: gk });
    else { const c = CLIPS[name], t0 = +(q.get('t0') ?? 0), t1 = +(q.get('t1') ?? c.dur); sampleClip(c, t0 + (t1 - t0) * f, p.pose); }
    p.rig.apply(p.pose);
    const sp = +(q.get('sp') ?? 1.35);
    p.root.position.x = (i - (n - 1) / 2) * sp; p.root.rotation.y = side ? Math.PI / 2 * 0.86 : +(q.get('rot') ?? 0.35);
    sc.add(p.root);
  }
  cam.fov = 20; cam.position.set(0, 1.5, 22); cam.lookAt(0, 1.0, 0);
  if (q.has('z')) { cam.fov = +q.get('z')!; }
} else {
  const n = 8;
  for (let i = 0; i < n; i++) {
    const p = mk(i, i === 7, i < 2 ? 0 : i === 7 ? 0 : i - 2 < 5 ? i - 2 : 0); locomotion(p.pose, 0, 0, i); p.rig.apply(p.pose);
    p.root.position.x = (i - (n - 1) / 2) * 0.95; p.root.rotation.y = q.has('back') ? Math.PI : 0.25; sc.add(p.root);
  }
  if (q.has('face')) { const k = +q.get('face')!; const x = (k - 3.5) * 0.95; cam.fov = 18; cam.position.set(x + 0.35, 1.72, 1.9); cam.lookAt(x, 1.66, 0); }
  else { cam.fov = 21; cam.position.set(0, 1.3, 11.5); cam.lookAt(0, 0.95, 0); }
}
cam.updateProjectionMatrix();
playerUniforms.uTime.value = 1;
r.render(sc, cam);
(window as any).__ready = true;
if (mode === 'body') { // the real body with all its ground rules: ?dev=body&clip=fall,fallback&n=12&v=6&vz=.. one row per clip, one figure per moment
  (window as any).__ready = false; for (const o of [...sc.children]) if (o !== sun && o !== rim && o !== fl) sc.remove(o);
  const { Body, newCue } = await import('./player/body.ts'), L = q.get('clip')!.split(','), n = +(q.get('n') ?? 12), yaw = +(q.get('yaw') ?? 1.35), sp = +(q.get('sp') ?? 1.5), W = innerWidth, H = Math.floor(innerHeight / L.length); r.setScissorTest(true);
  const g = new THREE.GridHelper(60, 120, '#5c8a40', '#4a7834'); g.position.y = 0.002; sc.add(g);
  L.forEach((spec, row) => {
    const [name, v0 = q.get('v') ?? '6', dir = '0'] = spec.split('@'), c = CLIPS[name], a0 = +dir * Math.PI / 180, fig: THREE.Object3D[] = [], T0 = +(q.get('t0') ?? 0), T1 = +(q.get('t1') ?? c.dur + 0.1); if (!c) throw new Error('no clip ' + name);
    for (let i = 0; i < n; i++) {
      const p = mk(0, q.has('gk') || name.startsWith('gk')), b = new Body(p), C = newCue(); let v = +v0; const end = T0 + (T1 - T0) * i / (n - 1), dt = 1 / 60; C.look.set(0, 0.2, 8); b.ph = 0.1;
      for (let t = -0.5; t <= end + 1e-6; t += dt) { if (t >= 0) { C.clip = name; C.t = t; v = Math.max(0, v - (t < 0.3 ? 3 : 10) * dt); if (t > c.dur) C.clip = ''; } C.vx = Math.sin(a0) * v; C.vz = Math.cos(a0) * v; C.x += C.vx * dt; C.z += C.vz * dt; C.wish = v > 1 ? 1 : 0; b.update(dt, C, t); }
      p.root.position.set((i - (n - 1) / 2) * sp, 0, 0); p.root.rotation.y = yaw; sc.add(p.root); fig.push(p.root);
    }
    cam.aspect = W / H; cam.fov = 14; const D = (n * sp * 0.5) / Math.tan(cam.fov * Math.PI / 360) / cam.aspect; cam.position.set(0, +(q.get('h') ?? 2.2) + 0.6, D); cam.lookAt(0, +(q.get('y') ?? 0.75), 0); cam.updateProjectionMatrix(); sun.shadow.camera.left = -n * sp * 0.6; sun.shadow.camera.right = n * sp * 0.6; sun.shadow.camera.updateProjectionMatrix();
    r.setViewport(0, innerHeight - (row + 1) * H, W, H); r.setScissor(0, innerHeight - (row + 1) * H, W, H); r.render(sc, cam); for (const f of fig) sc.remove(f);
  });
  (window as any).__ready = true;
}
if (mode === 'world') {
  (window as any).__ready = false;
  const { World } = await import('./render/world.ts');
  document.body.removeChild(r.domElement); r.dispose();
  const R = new THREE.WebGLRenderer({ powerPreference: 'high-performance', preserveDrawingBuffer: true }); document.body.appendChild(R.domElement);
  const w = new World(R, (q.get('q') as any) ?? 'high'); await w.init(TEAMS[0], TEAMS[+(q.get('t') ?? 1)], () => {});
  for (let i = 0; i < 22; i++) { const p = mk(i % 11, i % 11 === 0, i < 11 ? 0 : +(q.get('t') ?? 1)); const a = i * 2.4; locomotion(p.pose, i * 0.13, i % 11 ? 7 : 0, i); p.rig.apply(p.pose); p.root.position.set(i % 11 === 0 ? (i ? 48 : -48) : Math.cos(a) * (3 + i * 1.1) + (+(q.get('px') ?? 0)), 0, Math.sin(a) * (2 + i * 0.5)); p.root.rotation.y = a * 1.7; w.scene.add(p.root); }
  w.ball.position.set(+(q.get('px') ?? 0), 0.125, 0);
  w.resize(innerWidth, innerHeight, 1);
  const V: Record<string, number[]> = { game: [0, 15, 33, 0, 0.6, 0, 28], wide: [0, 34, 62, 0, 4, -10, 48], low: [-7, 1.2, 9, 3, 2.2, -8, 46], corner: [-46, 5, 28, 10, 8, -20, 60], goal: [38, 2.2, 8, 50, 1.6, -1, 40], top: [0, 60, 40, 0, 0, 0, 50], close: [2.2, 1.0, 3.6, 0, 0.8, 0, 35], crowd: [0, 5, -20, 0, 7, -50, 30], end: [-30, 8, 10, 60, 14, 0, 55] };
  const v = V[q.get('cam') ?? 'game'], px = +(q.get('px') ?? 0);
  w.cam.position.set(v[0] + px, v[1], v[2]); w.cam.lookAt(v[3] + px, v[4], v[5]); w.cam.fov = v[6]; w.cam.updateProjectionMatrix(); w.cam.updateMatrixWorld();
  w.nearCut = ['game', 'wide'].includes(q.get('cam') ?? 'game'); w.focusShadows(new THREE.Vector3(px, 0, 0), 26, 20);
  if (q.has('ex')) w.crowd.u.uHome.value = +q.get('ex')!;
  if (q.has('rain')) { w.fx.setRain(1); w.pitch.u.uWet.value = 1; }
  for (let i = 0; i < 6; i++) { w.update(0.4); w.render(0.4); }
  const gl = R.getContext(), px1 = new Uint8Array(4), t0 = performance.now(); const N = 40;
  for (let i = 0; i < N; i++) { w.update(1 / 60); w.render(1 / 60); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1);
  (window as any).__ms = ((performance.now() - t0) / N).toFixed(2) + ' ms/frame, calls ' + R.info.render.calls + ' tris ' + R.info.render.triangles;
  (window as any).__ready = true;
}
