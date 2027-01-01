// node --experimental-transform-types tools/neutral.ts - a face nobody has given an expression yet, as in ?dev=model, is at rest: all sixteen numbers are 0 and the eyes look straight ahead.
// THREE.Vector4() begins with w = 1, and the fourth numbers are the upper lip, the lower lip, the gaze upwards and the cheeks
import * as THREE from 'three';
import { shape } from '../src/player/face.ts';
import { EYES, persona, type Traits } from '../src/player/visage.ts';
import { compile } from './glsl.ts';

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); };
const NAMES = ['uMouth', 'uBrows', 'uLids', 'uMood'], TRAITS: Traits[] = [{ skin: 1, beard: 0, num: 9 }, { skin: 4, beard: 0.9, num: 1, hair: 'afro', face: [0.4, -0.8, 0.1, 0.9] }, { skin: 0, beard: 0.2, num: 10, hair: 'long', face: [-0.6, 0.3, 0.7, -0.2] }];

console.log('\nİFADESİZ YÜZ');
const men = TRAITS.map((t) => persona(t)), faces = men.map((m) => NAMES.map((n) => m[n].value as THREE.Vector4)), rest = shape({});
check('ifade verilmeden on altı sayının hepsi sıfırdır', faces.every((f) => f.flatMap((v) => v.toArray()).every((x, i) => x === 0 && x === rest[i])), faces[0].map((v, i) => `${NAMES[i]} ${v.toArray().join(' ')}`).join(', '));
check('kimse yüzünü bir başkasıyla paylaşmaz', new Set(faces.flat()).size === men.length * NAMES.length);

// the very shader that turns the eyeballs
const eye = compile(`${EYES.VERT}\nvoid main() { gl_Position = vec4(look(vec3(0., 0., 1.), 1.), 1.); }`, {}, 'vertex'), up = (lids: number[], mood: number[]) => { eye.set('uLids', lids); eye.set('uMood', mood); eye.run(); const [x, y, z] = eye.get('gl_Position') as number[]; return [Math.atan2(x, z), Math.atan2(y, z)].map((a) => (a * 180) / Math.PI); };
const own = faces.map((f) => up(f[2].toArray(), f[3].toArray())), old = up([0, 0, 0, 1], [0, 0, 0, 1]); check('gözler dümdüz bakar', own.flat().every((a) => Math.abs(a) < 1e-6), own.map((a) => a.map((x) => x.toFixed(1)).join('/') + '°').join(', ')); check('eski başlangıç burada yakalanır', old[1] > 40, `gözler ${old[1].toFixed(0)}° yukarıda`);
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); if (bad) process.exitCode = 1;
