import * as THREE from 'three';
import { smooth } from '../core/math.ts';
import { F } from '../game/field.ts';

/** How much bigger than life the ball is drawn once it has become small; px = diameter it would have on the screen. The loss is only cushioned: it stays above 10 px and still shrinks with the distance, from about 16 px up it is itself. The match never hears of it */
export const grow = (px: number) => Math.min(2.1, (1 + (10 / px) ** 4) ** 0.25);
/** 0 = every panel can be told apart, 1 = so small that the dark ones would only turn it grey */
export const faint = (px: number) => smooth(15, 8, px);
/** What is left of the grown ball in this picture: a tenth less in the live wide view (zoom 2), all of it from everywhere else. live = the match camera, no replay */
export const trim = (live: boolean, zoom: number) => (live && zoom === 2 ? 0.9 : 1);
/** puts the drawn ball where the real one is, dressed for its size on the screen; a larger or a trimmed one still stands on the grass. Returns its radius */
export function showBall(m: THREE.Mesh, at: THREE.Vector3, px: number, part = 1) { const r = F.BALL * grow(px) * part; m.scale.setScalar(r); m.position.set(at.x, at.y + r - F.BALL, at.z); (m.userData.faint as THREE.IUniform<number>).value = faint(px) * 0.75; return r; }

/** match ball: real 32 panel geometry with inflated panels, own lightning graphic painted per vertex */
export function buildBall(): THREE.Mesh {
  const base = new THREE.IcosahedronGeometry(1, 42);
  const p = base.attributes.position as THREE.BufferAttribute;
  const f = (1 + Math.sqrt(5)) / 2;
  const ico: THREE.Vector3[] = [];
  for (const a of [-1, 1]) for (const b of [-f, f]) ico.push(new THREE.Vector3(0, a, b).normalize(), new THREE.Vector3(a, b, 0).normalize(), new THREE.Vector3(b, 0, a).normalize());
  const hex: THREE.Vector3[] = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++)
    if (ico[i].dot(ico[j]) > 0.4 && ico[j].dot(ico[k]) > 0.4 && ico[i].dot(ico[k]) > 0.4) hex.push(ico[i].clone().add(ico[j]).add(ico[k]).normalize());
  const cen = [...ico, ...hex], off = [...ico.map(() => 0.9393), ...hex.map(() => 0.9149)];  // plane distances of a truncated icosahedron
  const col = new Float32Array(p.count * 3), v = new THREE.Vector3(), c = new THREE.Color();
  const white = new THREE.Color('#f7f8fa'), ink = new THREE.Color('#0c1230'), hot = new THREE.Color('#ff3b1f'), gold = new THREE.Color('#ffc21a');
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    // panel = plane with the largest reach
    let b1 = -1, b2 = -1, id = 0;
    for (let k = 0; k < 32; k++) { const d = v.dot(cen[k]) / off[k]; if (d > b1) { b2 = b1; b1 = d; id = k; } else if (d > b2) b2 = d; }
    const seam = Math.min(1, (b1 - b2) / 0.034), s = seam * seam * (3 - 2 * seam);
    const r = 0.978 + 0.022 * Math.pow(s, 0.6);
    p.setXYZ(i, v.x * r, v.y * r, v.z * r);
    const cc = cen[id], up = Math.abs(cc.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const tx = new THREE.Vector3().crossVectors(up, cc).normalize(), ty = new THREE.Vector3().crossVectors(cc, tx);
    const a = Math.atan2(v.dot(ty), v.dot(tx)), rr = Math.acos(Math.min(1, v.dot(cc)));
    if (id < 12) c.copy(rr < 0.12 ? gold : ink);
    else { const sw = Math.sin(a * 3 + rr * 9); c.copy(white); if (rr > 0.2 && rr < 0.31 && sw > 0.25) c.copy(id % 2 ? hot : ink); }
    c.multiplyScalar(0.35 + 0.65 * s);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  base.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // weld normals so panels shade smoothly
  const n = base.attributes.normal as THREE.BufferAttribute, map = new Map<string, THREE.Vector3>(), key = (i: number) => `${Math.round(p.getX(i) * 4000)},${Math.round(p.getY(i) * 4000)},${Math.round(p.getZ(i) * 4000)}`;
  base.computeVertexNormals();
  const nn = base.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const k = key(i); const q = map.get(k) ?? new THREE.Vector3(); q.add(v.fromBufferAttribute(nn, i)); map.set(k, q); }
  for (let i = 0; i < p.count; i++) { const q = map.get(key(i))!; v.copy(q).normalize(); nn.setXYZ(i, v.x, v.y, v.z); }
  void n;
  const m = new THREE.Mesh(base, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25 })), uFaint = (m.userData.faint = { value: 0 });
  m.material.onBeforeCompile = (s) => { s.uniforms.uFaint = uFaint; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uFaint;').replace('#include <color_fragment>', 'diffuseColor.rgb *= mix(vColor.rgb, vec3(.92), uFaint);'); };      // far away the panels melt into the colour of the ball: brighter and calm instead of flickering
  m.scale.setScalar(F.BALL);
  m.castShadow = true;
  return m;
}
