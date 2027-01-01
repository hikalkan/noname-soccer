import * as THREE from 'three';

/** the Noname Soccer cup: a lathe-turned bowl with two handles and a lightning bolt, 0.62 m tall */
export function buildTrophy(): THREE.Group {
  const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: '#ffbf45', metalness: 1, roughness: 0.17, envMapIntensity: 2.6, emissive: '#5a3000', emissiveIntensity: 0.35 }), dark = new THREE.MeshStandardMaterial({ color: '#14100c', metalness: 0.2, roughness: 0.35 });
  const P = [[0, 0.075], [0.05, 0.075], [0.052, 0.09], [0.03, 0.105], [0.018, 0.13], [0.016, 0.175], [0.032, 0.19], [0.018, 0.205], [0.03, 0.225], [0.075, 0.26], [0.115, 0.32], [0.135, 0.40], [0.14, 0.48], [0.152, 0.50], [0.152, 0.51], [0.136, 0.51], [0.126, 0.48], [0.118, 0.40], [0.095, 0.33], [0, 0.29]];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(P.map(([x, y]) => new THREE.Vector2(x, y)), 48), gold), base = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.092, 0.075, 8), dark), band = new THREE.Mesh(new THREE.CylinderGeometry(0.0865, 0.0885, 0.02, 8), gold); base.position.y = 0.0375; band.position.y = 0.034;
  g.add(cup, base, band);
  for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([[0.128, 0.47], [0.185, 0.50], [0.218, 0.45], [0.198, 0.37], [0.145, 0.32], [0.085, 0.275]].map(([x, y]) => new THREE.Vector3(x * s, y, 0))); g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 40, 0.0105, 10), gold)); }
  const b = new THREE.Shape(); [[0.02, 0.07], [-0.032, -0.008], [-0.004, -0.008], [-0.02, -0.07], [0.034, 0.012], [0.006, 0.012]].forEach(([x, y], i) => (i ? b.lineTo(x, y) : b.moveTo(x, y)));
  for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(b, { depth: 0.012, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }), new THREE.MeshStandardMaterial({ color: '#e0101f', metalness: 0.5, roughness: 0.25, emissive: '#7a0008' })); m.position.set(0, 0.41, s * 0.128); if (s < 0) m.rotation.y = Math.PI; g.add(m); }
  g.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; }); g.scale.setScalar(1.15); return g;
}
