import * as THREE from 'three';
import { BlendFunction, BloomEffect, DepthOfFieldEffect, Effect, EffectComposer, EffectPass, RenderPass } from 'postprocessing';
// @ts-expect-error no types shipped
import { N8AOPostPass } from 'n8ao';

const GRADE = /* glsl */ `
uniform float uExpo, uSat, uCon, uRadial, uLines, uFlash, uGlow, uVig, uTimeG, uDesat, uFade, uCA; uniform vec3 uFlashC, uGlowC; uniform vec2 uCen;
float gh(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 neutral(vec3 c){ const float s = .76, d = .15; float x = min(c.r, min(c.g, c.b)); float o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < s) return c;
  float k = 1. - s; float np = 1. - k * k / (p + k - s); c *= np / p; float g = 1. - 1. / (d * (p - np) + 1.); return mix(c, vec3(np), g); }
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor){
  vec3 c = inputColor.rgb; vec2 d = uv - uCen; float ds = length(d * vec2(aspect, 1.));
  float amt = uRadial * smoothstep(.24, .95, ds);       // the ball and what is around it stay sharp
  if (amt > .001) { vec3 s = vec3(0.); float j = gh(gl_FragCoord.xy + fract(uTimeG) * 311.); for (int i = 0; i < 10; i++) s += textureLod(inputBuffer, uv - d * amt * .16 * (float(i) + j) / 10., 0.).rgb; c = s / 10.; }
  vec2 e = uv - .5; float ca = uCA * dot(e, e) * step(amt, .001);
  if (ca > .0001) { c.r = mix(c.r, texture2D(inputBuffer, uv - e * ca).r, .9); c.b = mix(c.b, texture2D(inputBuffer, uv + e * ca).b, .9); }
  c *= uExpo; c = neutral(max(c, 0.));
  float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, uSat * (1. - uDesat));
  c = mix(c, c * c * (3. - 2. * c), uCon);
  c = mix(c * vec3(.965, .995, 1.05), c * vec3(1.03, 1.0, .965), smoothstep(.12, .72, l));       // cool shadows, warm lights
  c *= 1. - uVig * smoothstep(.35, 1.05, length(e * vec2(1.25, 1.35)));
  if (uLines > .001) { float a = atan(d.y, d.x * aspect); float k = gh(vec2(floor(a * 62.), floor(uTimeG * 24.))); float w = smoothstep(.52 + .35 * k, 1.05, ds * 1.25) * step(.62, k); c = mix(c, vec3(1.), w * uLines * .55); }
  c += (gh(gl_FragCoord.xy + fract(uTimeG) * 713.) - .5) * .014;
  c = mix(c, uGlowC, uGlow * smoothstep(.30, 1.05, ds));       // a hit colours the rim of the picture, never the ball
  c = mix(c, uFlashC, uFlash); c *= 1. - uFade;
  outputColor = vec4(clamp(c, 0., 1.), 1.);
}`;
class GradeEffect extends Effect {
  constructor() {
    super('Grade', GRADE, {
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, THREE.Uniform>([
        ['uExpo', new THREE.Uniform(1)], ['uSat', new THREE.Uniform(1.12)], ['uCon', new THREE.Uniform(0.34)], ['uRadial', new THREE.Uniform(0)], ['uLines', new THREE.Uniform(0)], ['uFlash', new THREE.Uniform(0)],
        ['uFlashC', new THREE.Uniform(new THREE.Color(1, 1, 1))], ['uGlow', new THREE.Uniform(0)], ['uGlowC', new THREE.Uniform(new THREE.Color(1, 1, 1))], ['uVig', new THREE.Uniform(0.42)], ['uTimeG', new THREE.Uniform(0)], ['uDesat', new THREE.Uniform(0)], ['uFade', new THREE.Uniform(0)], ['uCA', new THREE.Uniform(0.004)], ['uCen', new THREE.Uniform(new THREE.Vector2(0.5, 0.5))],
      ]),
    });
  }
}

/** one bad pixel would be smeared over the whole frame by the bloom chain, so scrub the HDR buffer first */
class ScrubEffect extends Effect {
  constructor() { super('Scrub', 'void mainImage(const in vec4 i, const in vec2 uv, out vec4 o){ vec3 c = i.rgb; o = vec4((c.r >= 0. && c.r < 1e4) ? min(c.r, 40.) : 0., (c.g >= 0. && c.g < 1e4) ? min(c.g, 40.) : 0., (c.b >= 0. && c.b < 1e4) ? min(c.b, 40.) : 0., 1.); }', { blendFunction: BlendFunction.SRC }); }
}

export type Quality = 'low' | 'medium' | 'high';

export class Post {
  composer: EffectComposer; bloom: BloomEffect; grade = new GradeEffect(); dof: DepthOfFieldEffect; dofPass: EffectPass; ao: any;
  private renderPass: RenderPass;
  constructor(public r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, public quality: Quality) {
    this.composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: quality === 'low' ? 0 : 4 });
    this.renderPass = new RenderPass(scene, cam);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(new EffectPass(cam, new ScrubEffect()));
    if (quality === 'high') {
      const s = r.getDrawingBufferSize(new THREE.Vector2());
      this.ao = new N8AOPostPass(scene, cam, s.x, s.y);
      Object.assign(this.ao.configuration, { aoRadius: 0.55, distanceFalloff: 0.6, intensity: 2.2, halfRes: true, depthAwareUpsampling: true, gammaCorrection: false, transparencyAware: false });
      this.ao.setQualityMode('Medium');
      this.composer.addPass(this.ao);
    }
    this.dof = new DepthOfFieldEffect(cam, { focusDistance: 8, focusRange: 5, bokehScale: 3.4, resolutionScale: 0.5 } as any);
    this.dofPass = new EffectPass(cam, this.dof);
    this.dofPass.enabled = false;
    this.composer.addPass(this.dofPass);
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.0, luminanceSmoothing: 0.35, intensity: 0.85, radius: 0.72, levels: 7 });
    this.composer.addPass(new EffectPass(cam, this.bloom));
    this.composer.addPass(new EffectPass(cam, this.grade));
  }
  g(name: string) { return this.grade.uniforms.get(name)!; }
  setSize(w: number, h: number) { this.composer.setSize(w, h); }
  setDof(on: boolean, dist = 8, range = 5, scale = 3.4) {
    this.dofPass.enabled = on && this.quality !== 'low';
    const c = this.dof.cocMaterial as any; if (c) { c.focusDistance = dist; c.focusRange = range; }
    this.dof.bokehScale = scale;
  }
  /** how bright something has to be before it blooms: a white shirt in the sun is no lamp */
  setBloom(from: number, much: number) { this.bloom.luminanceMaterial.threshold = from; this.bloom.intensity = much; }
  render(dt: number) { this.composer.render(dt); }
}
