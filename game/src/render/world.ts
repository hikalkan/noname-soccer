import * as THREE from 'three';
import { Pitch } from './pitch.ts';
import { Stadium } from './stadium.ts';
import { Crowd } from './crowd.ts';
import { Bench } from './bench.ts';
import { Goal } from './goal.ts';
import { buildBall } from './ball.ts';
import { Post, type Quality } from './post.ts';
import { Fx } from './fx.ts';
import { askedTime, Daylight, skyU, TIMES, type TimeOfDay, type Weather } from './daylight.ts';
import { groundOf, type Ground } from './grounds.ts';
import { F } from '../game/field.ts';
import { playerUniforms } from '../player/view.ts';
import type { Team } from '../player/kit.ts';
import { colours } from '../player/wardrobe.ts';
import type { Loading } from '../ui/words.ts';

/** lets the browser paint and answer before the work goes on */
export const breath = (ms = 0) => new Promise<void>((ok) => { setTimeout(ok, ms); });
/** ms: a driver that never says its programs are there is not waited for any longer. The first picture waits for them then */
const PATIENCE = 60000;

export class World {
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(30, 1, 0.12, 900);
  pitch = new Pitch(); stadium = new Stadium(); crowd = new Crowd(); bench = new Bench(); goals = [new Goal(-1), new Goal(1)]; ball = buildBall(); /** the one that has gone out, for the moment another one is thrown in before it has left the picture: same geometry, same material, nothing to build or to compile */ stray = this.ball.clone(); fx!: Fx;
  daylight!: Daylight; lights: THREE.DirectionalLight[] = [];
  post!: Post;
  time = 0;
  private hour: TimeOfDay = askedTime(globalThis.location?.search ?? ''); private pmrem!: THREE.PMREMGenerator; private env: THREE.WebGLRenderTarget | null = null; /** what the ground reflects: pitch, stands, sky and lights */ private shell = new Set<THREE.Object3D>();
  private cornerFlags!: THREE.InstancedMesh;
  private flagU = { uTime: { value: 0 } };
  private feedRT = new THREE.WebGLRenderTarget(768, 372, { samples: 2, type: THREE.HalfFloatType });
  private feedCam = new THREE.PerspectiveCamera(16, 768 / 372, 0.5, 400);
  private overCv = document.createElement('canvas'); private overTex!: THREE.CanvasTexture;
  private frame = 0;
  constructor(public r: THREE.WebGLRenderer, public quality: Quality) {}

  async init(home: Team, away: Team, progress: (p: number, s: Loading) => void) {
    const { scene, r } = this;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping;
    this.daylight = new Daylight(scene, this.quality); this.lights = this.daylight.lights; this.pmrem = new THREE.PMREMGenerator(r);
    progress(0.3, 'Çim biçiliyor'); await this.pitch.init(scene, this.quality);
    progress(0.45, 'Tribünler kuruluyor'); await this.stadium.init(scene);
    progress(0.6, 'Taraftarlar geliyor');
    this.crowd.bakeAtlas(r);
    this.crowd.build(scene, colours(home), colours(away), this.quality === 'low' ? 0.6 : 1, home.cheer); this.bench.build(scene, this.stadium.u.uPow); this.clubs(home, away);
    for (const o of scene.children) if (o !== this.pitch.blades) this.shell.add(o);
    this.stray.visible = false; scene.add(this.goals[0].group, this.goals[1].group, this.ball, this.stray);
    this.buildCornerFlags();
    this.fx = new Fx(scene, this.quality); this.fx.tear = (x, z, vx, vz, n) => this.pitch.marks.tear(x, z, vx, vz, Math.min(1, n / 18)); this.fx.mark = (x0, z0, x1, z1, w, tear, press) => this.pitch.marks.stamp(x0, z0, x1, z1, w, tear, press);
    progress(0.75, 'Projektörler yanıyor');
    this.overCv.width = 1024; this.overCv.height = 496; this.overTex = new THREE.CanvasTexture(this.overCv); this.overTex.colorSpace = THREE.SRGBColorSpace;
    this.stadium.screenMat.uniforms.tFeed.value = this.feedRT.texture; this.stadium.screenMat.uniforms.tOver.value = this.overTex;
    this.post = new Post(r, scene, this.cam, this.quality);
  }

  /** Behind the loading screen, once everything is in the scene and before the first update(): all programs it is drawn with, built side by side by the driver while the page stays alive. `step` hears which share of them is there.
   *  What it is drawn into belongs to a program: composer, big screens and reflections take linear colours, the page does not, and one for the wrong target is built again at the first picture. So do reflections: with them for the picture, without them for whatever is reflected. Of those only the size counts, an empty stadium stands in for them.
   *  three.js reads the log of every program at its first use as always, only nobody has to wait for it any more. Its compileAsync() would ask for the last program of each material alone. Without KHR_parallel_shader_compile all of them count as ready, and the first picture waits for them */
  async compile(step: (share: number) => void) {
    const { r, scene, cam } = this, was = r.getRenderTarget(), empty = this.pmrem.fromScene(new THREE.Scene(), 0.01), all = scene.children.filter((o) => !('isLight' in o)).reverse();      // the men came in last and take the longest: they begin
    r.setRenderTarget(this.feedRT); scene.environment = empty.texture; for (const o of all) r.compile(o, cam, scene);
    scene.environment = null; for (const o of all) if (this.shell.has(o)) r.compile(o, cam, scene); r.setRenderTarget(was); empty.dispose();
    const left = () => ((r.info.programs ?? []) as unknown as { isReady(): boolean }[]).filter((p) => !p.isReady()).length, n = left(), until = performance.now() + PATIENCE;
    let k = n; do { step(n ? 1 - k / n : 1); await breath(20); k = left(); } while (k && performance.now() < until && !r.getContext().isContextLost());
  }

  /** the ground of the home side, there from the next update() on */ venue: Ground = 0;
  /** Two other clubs walk out: into the ground of the home side, seats, stands, scarves, flags and banners in their colours, also when they play in another kit today, and the lawn mown the way the home side always has it. Only their benches wear what the players wear. Nothing is built or loaded for it */
  clubs(home: Team, away: Team) { this.venue = groundOf(home.name); const h = colours(home), a = colours(away); this.pitch.host(home.name); this.stadium.u.uTeam.value.set(h.shirt); this.stadium.u.uTeam2.value.set(a.shirt); this.crowd.host(h, home.cheer); this.crowd.recolor(a); this.bench.dress(home, away); }

  private buildCornerFlags() {
    const pole = new THREE.CylinderGeometry(0.018, 0.018, 1.55, 8); pole.translate(0, 0.775, 0);
    const pm = new THREE.MeshStandardMaterial({ color: '#f5f6f8', roughness: 0.4 });
    const g = new THREE.PlaneGeometry(0.46, 0.34, 10, 4); g.translate(0.23, 1.36, 0);
    const m = new THREE.MeshStandardMaterial({ color: '#ff3b1f', side: THREE.DoubleSide, roughness: 0.7 });
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, this.flagU); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.z += sin(position.x * 13. - uTime * 9.) * .07 * position.x * 2.2; transformed.y -= position.x * .10;'); };
    this.cornerFlags = new THREE.InstancedMesh(g, m, 4); const poles = new THREE.InstancedMesh(pole, pm, 4), M = new THREE.Matrix4();
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b], i) => { M.makeRotationY(-0.6 + i * 0.1); M.setPosition(a * F.HX, 0, b * F.HZ); this.cornerFlags.setMatrixAt(i, M); poles.setMatrixAt(i, M); });
    this.cornerFlags.castShadow = poles.castShadow = true; this.cornerFlags.frustumCulled = poles.frustumCulled = false;
    this.scene.add(this.cornerFlags, poles);
  }

  overlay(draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) { const g = this.overCv.getContext('2d')!; g.clearRect(0, 0, 1024, 496); draw(g, 1024, 496); this.overTex.needsUpdate = true; }

  resize(w: number, h: number, pr: number) {
    this.r.setPixelRatio(pr); this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.post.setSize(w, h);
    (this.stadium.glare.material as THREE.ShaderMaterial).uniforms.uH.value = h * pr;
  }

  /** true for a lens behind the boards of the near side: they are gone, and of the stand it is in what it has in front of it, IN_WAY in stadium.ts */
  set nearCut(v: boolean) { this.stadium.u.uNearCut.value = v ? 1 : 0; this.crowd.u.uNearCut.value = v ? 1 : 0; for (const n of this.stadium.near) n.visible = !v; }

  /** The picture goes to another moment or another angle of it: neither the wake of the ball nor the swing of a net goes along, however near to its old place the ball may be */
  jump() { this.fx.resetTrail(); for (const g of this.goals) g.reset(); }

  focusShadows(c: THREE.Vector3, halfW: number, halfH: number) { this.daylight.focus(c, halfW, halfH); }

  /** 'day', 'evening' or 'night' */
  get timeOfDay(): TimeOfDay { return this.hour; }
  /** whenever you like, nothing is loaded for it: the next update() moves the sun and relights pitch, stands, sky and reflections. Rain and snow need no call, they are read from the pitch */
  setTimeOfDay(t: TimeOfDay) { if (TIMES.includes(t)) this.hour = t; }
  /** The light follows the clock, the weather on the pitch and the ground it is in. All of a ground changes here at once, between two pictures and before its reflections are baked: whoever calls clubs() twice in a row only ever sees the last one */
  private relight() {
    const u = this.pitch.u, weather: Weather = u.uSnow.value > 0.5 ? 2 : u.uWet.value > 0.7 ? 1 : 0, moved = this.stadium.show(this.venue); if (moved) { this.crowd.show(this.stadium.ground); this.pitch.show(this.stadium.ground); } if (!this.daylight.set(this.hour, weather) && !moved && this.env) return;
    const L = this.daylight.look; u.uDay.value = L.bands; u.uDim.value = 1 - L.lamp; u.uBack.value = L.back; this.post.setBloom(...L.bloom); this.reflect(L.env);
  }
  /** reflections come from the stadium itself: without the people on the pitch, without shafts of light, and without the disc of the sun, which is a light of its own */
  private reflect(much: number) {
    const { scene, stadium: s } = this, away = scene.children.filter((o) => o.visible && !this.shell.has(o)), cut = s.u.uNearCut.value > 0.5, disc = skyU.uDisc.value, old = this.env;
    for (const o of away) o.visible = false; this.nearCut = false; s.beams.visible = s.glare.visible = false; skyU.uDisc.value = 0; scene.environment = null;
    this.env = this.pmrem.fromScene(scene, 0.01, 0.5, 600, { position: new THREE.Vector3(0, 3, 0) } as any); scene.environment = this.env.texture; scene.environmentIntensity = much; old?.dispose();
    for (const o of away) o.visible = true; this.nearCut = cut; s.beams.visible = this.daylight.look.beam > 0; s.glare.visible = true; skyU.uDisc.value = disc;
  }

  update(dt: number) {
    this.time += dt; const t = this.time;
    this.stadium.u.uTime.value = this.crowd.u.uTime.value = this.pitch.u.uTime.value = this.flagU.uTime.value = playerUniforms.uTime.value = t;
    this.pitch.u.uBall.value.copy(this.ball.position); this.pitch.update(this.r, dt, this.boots(), this.ball); this.relight();
    // real blades only when the lens is close to the ground, thickest where it is focused
    const c = this.cam.position, dir = this.cam.getWorldDirection(new THREE.Vector3()), low = this.quality !== 'low' && c.y < 4.4, sharp = this.post.dofPass.enabled ? Math.min(12, (this.post.dof.cocMaterial as any).focusDistance) : 8.5;
    this.pitch.blades.visible = low; this.pitch.u.uBladeAmt.value = low ? THREE.MathUtils.smoothstep(4.4 - c.y, 0, 1.6) : 0;
    if (low) { const reach = Math.min(sharp, dir.y < -0.05 ? c.y / -dir.y : sharp); this.pitch.u.uFocus.value.set(c.x + dir.x * reach, 0, c.z + dir.z * reach); }
    this.fx.update(dt, t, this.cam); this.bench.update(dt, t, this.crowd.mood, this.ball.position);
  }
  /** the contact shadows of the actors know where every boot is and whether it stands: that is all the turf needs */
  private boots() { for (const g of this.scene.children) { const m = g.children[0] as THREE.InstancedMesh | undefined; if (m?.isInstancedMesh && m.geometry.attributes.k) return m; } return null; }

  render(dt: number) {
    this.post.g('uTimeG').value = this.time % 100;
    // the big screens show a live close-up; refreshed at a third of the frame rate and only while visible
    if (++this.frame % 3 === 0 && this.quality !== 'low') {
      const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse));
      if (this.stadium.screens.some((s) => fr.intersectsObject(s))) {
        const b = this.ball.position; this.feedCam.position.set(b.x * 0.75, 7, b.z + 25); this.feedCam.lookAt(b.x, 1.1, b.z);
        const nc = this.stadium.u.uNearCut.value, bl = this.pitch.blades.visible; this.nearCut = true; this.pitch.blades.visible = false; this.stadium.screens.forEach((s) => (s.visible = false));
        const au = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false;
        this.r.setRenderTarget(this.feedRT); this.r.clear(); this.r.render(this.scene, this.feedCam); this.r.setRenderTarget(null);
        this.r.shadowMap.autoUpdate = au; this.stadium.screens.forEach((s) => (s.visible = true)); this.nearCut = nc > 0.5; this.pitch.blades.visible = bl;
      }
    }
    this.post.render(dt);
  }
}
