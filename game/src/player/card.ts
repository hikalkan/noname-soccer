import * as THREE from 'three';

/** The card of the referee, m: in his pocket until his hand comes out of it, and gone again when it is back there. FROM and TO = seconds of the clip 'ref_card', in clips.ts */
export const CARD = { WIDE: 0.074, HIGH: 0.104, THICK: 0.0012, FROM: 0.4, TO: 2.72 };
/**
 * Where it is in the right hand as art/body.py has sculpted it, m from the wrist: along the hand, out of its palm, towards its thumb. The end of the thumb lies on its lower corner, the first two fingers lie behind it, and it stands on
 * the edge of the palm. So it is SLOPE degrees out of the plane of the palm, like the curled fingers, and turned by TILT to reach under the thumb. tools/raisedarm.ts measures on the skin that all three touch it and none goes through it
 */
const AT = [0.138, 0.0305, 0.04] as const, SLOPE = 22.5, TILT = 12;
const H = Math.SQRT1_2, rest = (a: number, o: number, t: number) => new THREE.Vector3(-H * (a - o), -H * (a + o), t);

/** puts it between the fingers of that hand */
export function hold(card: THREE.Object3D, handR: THREE.Object3D) {
  const s = THREE.MathUtils.degToRad(SLOPE), up = rest(Math.cos(s), Math.sin(s), 0), face = rest(-Math.sin(s), Math.cos(s), 0);
  handR.add(card); card.position.copy(rest(...AT)); card.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(rest(0, 0, 1), up, face)); card.rotateZ(-THREE.MathUtils.degToRad(TILT));
}
/** is it out of his pocket, `t` seconds into what he does? */
export const drawn = (o: { clip: string; t: number }) => o.clip === 'ref_card' && o.t > CARD.FROM && o.t < CARD.TO;
