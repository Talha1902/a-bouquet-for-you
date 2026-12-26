import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const {sin, cos, PI, abs, min, max, pow, sqrt} = Math, TAU = PI * 2;
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const ease = v => (v = clamp(v), v * v * (3 - 2 * v));
const pop = v => (v = clamp(v), 1 + 2.2 * pow(v - 1, 3) + 1.2 * pow(v - 1, 2));
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const V = (x, y, z) => new THREE.Vector3(x, y, z), C = h => new THREE.Color(h);
const $ = id => document.getElementById(id), body = document.body.classList;

/* ---------- geometry kit: every shape below is a sheet bent by a formula ---------- */
class Sheet {
  constructor() { this.p = []; this.q = []; this.c = []; this.uv = []; this.i = []; }
  // open(u,v) and shut(u,v) return points; the flower morphs between them. u: -1..1, v: 0..1
  add(nu, nv, open, shut, tint) {
    const base = this.p.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu * 2 - 1, v = j / nv, a = open(u, v), b = shut ? shut(u, v) : a, c = tint(u, v);
      this.p.push(...a); this.q.push(...b); this.c.push(c.r, c.g, c.b); this.uv.push((u + 1) / 2, v);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + nu + 1;
      this.i.push(a, b, a + 1, b, b + 1, a + 1);
    }
    return this;
  }
  // a round stalk along a path
  tube(path, radius, colour, n = 10, sides = 6) {
    const c = C(colour), at = t => path(t);
    return this.add(sides, n, (u, v) => {
      const p = at(v), t = at(min(1, v + .01)).clone().sub(at(max(0, v - .01))).normalize();
      const s = V(0, 0, 1).cross(t).normalize(), k = t.clone().cross(s), a = u * PI, r = radius * (1 - .3 * v);
      return p.addScaledVector(s, cos(a) * r).addScaledVector(k, sin(a) * r).toArray();
    }, null, () => c);
  }
  ball(at, rx, ry, colour, dir) {
    const c = C(colour), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), (dir || V(0, 1, 0)).clone().normalize());
    return this.add(8, 6, (u, v) => V(rx * sin(v * PI) * cos(u * PI), -ry * cos(v * PI), rx * sin(v * PI) * sin(u * PI)).applyQuaternion(q).add(at).toArray(), null, () => c);
  }
  build(morph) {
    const g = new THREE.BufferGeometry(), f = a => new THREE.Float32BufferAttribute(a, 3);
    g.setAttribute('position', f(this.p)); g.setAttribute('color', f(this.c));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.i); g.computeVertexNormals();
    if (morph) {
      const h = new THREE.BufferGeometry(); h.setAttribute('position', f(this.q)); h.setIndex(this.i); h.computeVertexNormals();
      g.morphAttributes.position = [h.attributes.position]; g.morphAttributes.normal = [h.attributes.normal];
    }
    return g;
  }
}
// walk along a curve whose angle from vertical is angle(v): gives [radius, height]
function walk(len, angle, v) {
  let r = 0, h = 0; const n = 14;
  for (let i = 0; i < n; i++) { const a = angle((i + .5) / n * v); r += sin(a) * len * v / n; h += cos(a) * len * v / n; }
  return [r, h];
}

/* ---------- rose ---------- */
function roseGeometry(hex) {
  const s = new Sheet(), n = 30, base = C(hex), hsl = {}; base.getHSL(hsl);
  const dark = C(0).setHSL(hsl.h, min(1, hsl.s * 1.15), hsl.l * .6), light = C(0).setHSL(hsl.h, hsl.s * .95, min(.88, hsl.l * 1.08));
  for (let k = 0; k < n; k++) {
    const f = k / (n - 1), a0 = k * 2.39996, wide = lerp(1.5, .74, f), len = lerp(.30, .47, sqrt(f));
    const shape = o => (u, v) => {
      const lean = o ? lerp(.03, 1.18, pow(f, 1.15)) : lerp(.02, .2, f), roll = o ? 1.15 * f : .15 * f;
      const vv = v * (1 - .16 * pow(abs(u), 3)) * (1 + .025 * cos(u * PI) * f);
      let [r, h] = walk(len, x => lean * (.35 + .65 * x) + roll * pow(clamp((x - .6) / .4), 2), vv);
      r += .008 + .08 * f + .018 * u * u * v; h += lerp(.13, 0, f) + .012 * sin(u * 5 + k * 1.7) * v * f;
      const a = a0 + u * wide * sin(min(1, v * 1.05 + .3) * PI / 2);
      return [r * cos(a), h, r * sin(a)];
    };
    s.add(10, 8, shape(1), shape(0), (u, v) => dark.clone().lerp(light, clamp(.1 + .95 * pow(v, 1.25))));
  }
  return s.build(true);
}

/* ---------- lily ---------- */
function lilyTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#ffe9ee'; g.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y++) {
    const v = 1 - y / 512, w = 100 * pow(sin(PI * clamp(v * .93 + .05)), .55), l = g.createLinearGradient(128 - w, 0, 128 + w, 0);
    l.addColorStop(0, 'rgba(240,40,120,0)'); l.addColorStop(.34, 'rgba(236,28,112,.93)'); l.addColorStop(.5, 'rgba(205,8,88,1)');
    l.addColorStop(.66, 'rgba(236,28,112,.93)'); l.addColorStop(1, 'rgba(240,40,120,0)'); g.fillStyle = l; g.fillRect(0, y, 256, 1);
  }
  const b = g.createLinearGradient(0, 512, 0, 400); b.addColorStop(0, '#c9dc8c'); b.addColorStop(1, 'rgba(201,220,140,0)'); g.fillStyle = b; g.fillRect(0, 380, 256, 132);
  g.fillStyle = 'rgba(110,0,48,.8)';
  for (let i = 0; i < 70; i++) { const v = .14 + .46 * rnd(), x = 128 + (rnd() - .5) * 150 * sin(v * PI); g.beginPath(); g.ellipse(x, 512 * (1 - v), 2.6 + rnd() * 2, 4 + rnd() * 3, 0, 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(255,190,215,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 480); g.lineTo(128, 40); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function lilyPetals() {
  const s = new Sheet(), white = C(0xffffff);
  for (let k = 0; k < 6; k++) {
    const a0 = k * TAU / 6, W = k % 2 ? .21 : .165, L = k % 2 ? .66 : .69;
    const shape = o => (u, v) => {
      const [r, h] = walk(L, x => o ? .28 + 1.35 * ease(x * 1.5) + .75 * pow(x, 3) : .16 - .2 * x, v);
      const w = W * 1.75 * pow(v + .012, .5) * pow(max(0, 1.0001 - v), .62) * (o ? 1 : .75);
      const lift = u * u * w * (o ? .42 : .9) + (o ? .02 * sin(v * 24 + k * 2) * pow(abs(u), 3) : 0), R = r + .025 - (o ? lift * .35 : lift);
      return [R * cos(a0) - sin(a0) * u * w, h + (k % 2 ? 0 : -.012) + (o ? lift : 0), R * sin(a0) + cos(a0) * u * w];
    };
    s.add(10, 22, shape(1), shape(0), () => white);
  }
  return s.build(true);
}
function lilyHeart() {
  const s = new Sheet();
  for (let k = 0; k < 6; k++) {
    const a = k * TAU / 6 + .5, path = t => V(cos(a) * (.02 + .2 * t * t), .06 + .4 * t, sin(a) * (.02 + .2 * t * t)), tip = path(1);
    s.tube(path, .011, 0xb8d66a, 8, 5).ball(tip, .022, .06, 0xb04a12, V(-sin(a), .25, cos(a)));
  }
  const mid = t => V(.03 * t * t, .06 + .5 * t, 0);
  return s.tube(mid, .014, 0xa9cf6b, 8, 5).ball(mid(1), .03, .024, 0xd85a90).build();
}

/* ---------- greenery ---------- */
function leaf(s, at, dir, len, wide, bend, dark, light) {
  dir = dir.clone().normalize(); const side = dir.clone().cross(V(0, 1, .35)).normalize(), up = side.clone().cross(dir), a = C(dark), b = C(light);
  return s.add(4, 10, (u, v) => {
    const w = wide * 1.7 * pow(v + .01, .6) * pow(1.0001 - v, .7);
    return at.clone().addScaledVector(dir, v * len).addScaledVector(side, u * w).addScaledVector(up, abs(u) * w * .4 - bend * v * v * len).toArray();
  }, null, (u, v) => a.clone().lerp(b, .25 + .55 * abs(u) + .2 * v));
}
function eucalyptus(len, lean) {
  const s = new Sheet(), path = t => V(lean * t * t * len, t * len, .05 * sin(t * 4));
  s.tube(path, .011, 0x7d8f62, 12, 5);
  for (let i = 0; i < 9; i++) {
    const t = .3 + i * .078, p = path(t), a = i * 2.4, r = lerp(.105, .05, i / 8);
    for (const m of [0, PI]) {
      const d = V(cos(a + m), .35, sin(a + m)).normalize(), side = d.clone().cross(V(0, 1, 0)).normalize(), c = C(i % 3 ? 0x5f8f62 : 0x7ba878), e = C(0x2f5c3f);
      s.add(8, 4, (u, v) => p.clone().addScaledVector(d, r * 1.1 + cos(u * PI) * r * v).addScaledVector(side, sin(u * PI) * r * v).add(V(0, .2 * r * v * v, 0)).toArray(), null, (u, v) => e.clone().lerp(c, .4 + .6 * v));
    }
  }
  return s.build();
}
function berries(len, lean) {
  const s = new Sheet(), path = t => V(lean * t * t * len, t * len, 0);
  s.tube(path, .008, 0x8a6a4c, 10, 4);
  for (let i = 0; i < 22; i++) { const t = .42 + i * .0265, a = i * 2.4; s.ball(path(t).add(V(cos(a) * .035, 0, sin(a) * .035)), .024, .026, i % 3 ? 0xe58a86 : 0xf4b9a4); }
  return s.build();
}

/* ---------- paper and ribbon ---------- */
const NECK = -1.32, tri = x => 2 * abs(2 * (x - Math.floor(x + .5))) - 1;
function paper(inner) {
  const s = new Sheet(), a = C(inner ? 0xc9705c : 0xc79a60), b = C(inner ? 0xf0a78f : 0xf8dcae), turn = inner ? .35 : 0;
  const shape = o => (u, v0) => {
    const v = v0 * 1.3 - .3, g = u * PI, front = cos(g - PI / 2), n = inner ? 13 : 15, pleat = .75 * sin(g * n + turn * 9) + .35 * sin(g * 7 + 1 + turn);
    if (v < 0) { const k = -v / .3, r = .15 + .36 * pow(k, 1.1) * (o ? 1 : .4) + .05 * k * pleat; return [r * cos(g) * (inner ? .94 : 1), NECK - k * .46 + .05 * pow(k, 5) * tri(g / TAU * 30), r * sin(g) * (inner ? .94 : 1)]; }
    const flare = o ? .15 + 1.0 * pow(v, .92) : .15 + .16 * v;
    const r = flare * (inner ? .95 : 1) + (.018 + .058 * v) * pleat * (o ? 1 : .5);
    const h = 1.98 + (inner ? .10 : 0) - .36 * front + .10 * sin(g * 3 + turn * 9);
    return [r * cos(g), NECK + v * h + pow(v, 8) * .055 * tri(g / TAU * n * 2 + .25), r * sin(g)];
  };
  return s.add(240, 40, shape(1), shape(0), (u, v) => a.clone().lerp(b, clamp(.12 + .75 * pow(abs(v - .23) * 1.3, .55) + .22 * sin(u * PI * (inner ? 13 : 15) + turn * 9)))).build(true);
}
function ribbon() {
  const s = new Sheet(), dark = C(0x7d0c3a), light = C(0xd8246c);
  s.add(48, 4, (u, v) => { const a = u * PI, r = .205 + .012 * sin(v * PI); return [r * cos(a), NECK - .085 + .17 * v, r * sin(a)]; }, null, (u, v) => dark.clone().lerp(light, .4 + .5 * sin(v * PI)));
  for (const m of [-1, 1]) {
    s.add(6, 34, (u, v) => {                                   // loop
      const o = sin(v * PI), w = .05 + .155 * pow(o, .8);
      return [m * .66 * pow(o, .85) * (1 - .07 * u * u), NECK + .02 + .16 * o + u * w - .05 * sin(v * TAU) * u, .27 + .13 * cos(v * PI) * (.4 + o) + .03 * u * u];
    }, null, (u, v) => dark.clone().lerp(light, .25 + .75 * pow(sin(clamp(v * 1.6) * PI), 2) * (1 - .3 * u * u)));
    s.add(6, 26, (u, v) => {                                   // tail
      const w = .045 + .075 * v, cut = pow(v, 14) * .09 * (1 - abs(u) * 2);
      return [m * (.03 + .3 * v + .05 * sin(v * 6)) + u * w, NECK - .02 - .86 * v + cut, .29 + .34 * ease(v * 1.7) + .05 * sin(v * 7 + m) + .03 * u * m];
    }, null, (u, v) => dark.clone().lerp(light, .45 + .5 * sin(v * 7 + m + .6)));
  }
  return s.ball(V(0, NECK + .01, .29), .085, .1, 0xc01c5e).build();
}

/* ---------- butterfly ---------- */
function wingTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 640; const g = c.getContext('2d');
  const top = new Path2D('M6 330C40 210 170 60 330 24C420 6 494 26 500 84C504 150 452 250 380 306C300 366 120 372 6 344Z');
  const low = new Path2D('M8 338C120 356 270 352 344 392C408 430 398 510 338 548C312 564 300 590 292 628C270 622 262 586 242 566C160 556 50 450 8 338Z');
  for (const [path, x, y, r] of [[low, 30, 345, 400], [top, 20, 335, 560]]) {
    g.save(); g.clip(path); const l = g.createRadialGradient(x, y, 10, x, y, r);
    l.addColorStop(0, '#ff9a1f'); l.addColorStop(.3, '#ffc22e'); l.addColorStop(.66, '#ffe36a'); l.addColorStop(.8, '#d98a12'); l.addColorStop(1, '#3a1603');
    g.fillStyle = l; g.fillRect(0, 0, 512, 640);
    g.strokeStyle = 'rgba(70,26,2,.85)'; g.lineWidth = 5;
    for (let i = 0; i < 8; i++) { const a = path === top ? -1.32 + i * .2 : .04 + i * .17; g.beginPath(); g.moveTo(x - 20, y); g.quadraticCurveTo(x + cos(a) * r * .5, y + sin(a) * r * .5 - 14, x + cos(a) * r * 1.1, y + sin(a) * r * 1.1); g.stroke(); }
    g.strokeStyle = '#2a0f02'; g.lineWidth = 44; g.stroke(path); g.restore();
  }
  g.fillStyle = '#fff4cf';
  for (let i = 0; i < 9; i++) { const t = i / 8; g.beginPath(); g.arc(lerp(350, 420, sin(t * PI)) + 62 * sin(t * PI), lerp(40, 262, t), 7.5, 0, TAU); g.fill(); }
  for (let i = 0; i < 6; i++) { const t = i / 5; g.beginPath(); g.arc(lerp(368, 262, t) + 14 * sin(t * PI), lerp(434, 552, t), 7, 0, TAU); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), l = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  l.addColorStop(0, 'rgba(255,255,255,1)'); l.addColorStop(.25, 'rgba(255,255,255,.42)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/* ---------- scene ---------- */
const renderer = new THREE.WebGLRenderer({canvas: $('c'), antialias: true, alpha: true});
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, .1, 60);
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .3;
const key = new THREE.DirectionalLight(0xffd9a8, 2.15); key.position.set(-2.6, 4.6, 4.4); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, {left: -2, right: 2, top: 2.4, bottom: -2.4, near: 1, far: 12}); key.shadow.bias = -.0012; key.shadow.normalBias = .02; key.shadow.radius = 4;
const rim = new THREE.DirectionalLight(0xff7fa8, 1.6); rim.position.set(3.5, 1.5, -3);
const spark = new THREE.PointLight(0xffb640, 0, 3.4, 1.6);
scene.add(key, rim, spark);

const bouquet = new THREE.Group(); scene.add(bouquet);
const matte = (o = {}) => new THREE.MeshStandardMaterial({vertexColors: true, side: THREE.DoubleSide, roughness: .68, ...o});
const items = [];
function put(geometry, material, at, dir, size, start, time, parent = bouquet) {
  const m = new THREE.Mesh(geometry, material); m.castShadow = m.receiveShadow = true;
  m.position.copy(at); if (dir) m.quaternion.setFromUnitVectors(V(0, 1, 0), dir.clone().normalize());
  parent.add(m); const it = {m, size, start, time, morph: !!geometry.morphAttributes.position}; items.push(it); return it;
}

const T_WRAP = .5, T_GREEN = 2.3, T_ROSE = 2.9, T_LILY = 5.4, T_TIE = 8.7, T_LAND = 10.2, T_DONE = 11.6;
for (const inner of [true, false]) {
  const it = put(paper(inner), matte({roughness: .86}), V(0, 0, 0), null, 1, T_WRAP + (inner ? .15 : 0), 1.7); it.paper = true;
}

// soft green heart of the bouquet, so no gaps show
{
  const s = new Sheet();
  s.ball(V(0, .28, 0), .82, .5, 0x1c3824);
  for (let i = 0; i < 64; i++) { const a = i * 2.39996, e = .15 + 1.25 * sqrt(i / 64), d = V(sin(e) * cos(a), cos(e), sin(e) * sin(a)); leaf(s, V(0, .28, 0).add(d.clone().multiply(V(.72, .42, .72))), d.clone().add(V(0, .3, 0)), .46, .1, .25, 0x1f4a2a, 0x4f8b4c); }
  put(s.build(), matte(), V(0, 0, 0), null, 1, T_GREEN, 1.1);
}
const outward = p => p.clone().sub(V(0, -.75, 0)).normalize();
[[-.62, .5, -.1, 1.02, -.28], [.62, .55, -.1, 1.0, .28], [-.3, .75, -.35, 1.02, -.1], [.3, .75, -.35, 1.0, .12], [-.85, .3, .15, .88, -.35], [.86, .3, .1, .88, .35], [0, .6, -.7, 1.05, .1], [-.55, .4, -.7, .95, -.2], [.55, .4, -.7, .95, .2]]
  .forEach(([x, y, z, l, b], i) => put(eucalyptus(l, b), matte({roughness: .78}), V(x * .8, y - .2, z * .8), outward(V(x, y + .3, z)), 1, T_GREEN + .2 + i * .13, 1.2));
[[-.42, .7, -.15], [.12, .85, -.3], [.62, .62, -.1], [-.8, .45, -.2], [.3, .6, -.75]]
  .forEach(([x, y, z], i) => put(berries(.98, x * .2), matte({roughness: .45}), V(x * .8, y - .15, z), outward(V(x, y + .5, z)), 1, T_GREEN + .5 + i * .15, 1));

const roseMat = matte({roughness: .56}), roseGeo = {};
const rose = (hex) => roseGeo[hex] ??= roseGeometry(hex);
const PINK = 0xd81e5e, CREAM = 0xefbf82, CORAL = 0xee6a3a, WINE = 0x9c1236;
const toCam = (p, k) => outward(p).lerp(V(0, .12, 1), k);
[[-.36, .30, .84, PINK, 1.04], [.37, .32, .84, CREAM, 1.04], [-.42, .86, .5, CREAM, .95], [.42, .86, .5, CORAL, .95], [-.9, .52, .28, CORAL, .92], [.92, .54, .26, WINE, .92],
 [0, .98, -.1, PINK, .9], [-.6, .7, -.55, WINE, 1], [.6, .7, -.55, CREAM, 1], [0, .5, -.95, PINK, 1.05]]
  .forEach(([x, y, z, c, s], i) => put(rose(c), roseMat, V(x, y - .16, z), toCam(V(x, y, z), z > 0 ? .42 : 0), s, T_ROSE + i * .27, 1.5));

const petals = lilyPetals(), heart = lilyHeart();
const lilyMat = new THREE.MeshStandardMaterial({map: lilyTexture(), side: THREE.DoubleSide, roughness: .5, emissive: 0xff2f7c, emissiveIntensity: .07});
const heartMat = matte({roughness: .6}), greenLeaf = new Sheet(); leaf(greenLeaf, V(.05, -.02, 0), V(1, .25, 0), .62, .12, .25, 0x235a2b, 0x62a34e); leaf(greenLeaf, V(-.03, -.02, .04), V(-.7, .2, .75), .54, .11, .25, 0x235a2b, 0x62a34e);
const leafGeo = greenLeaf.build(), lilies = [];
[[0, .66, 1.02, .94], [-.76, .94, .56, .86], [.78, .96, .54, .86], [0, 1.3, .32, .88], [-.98, .3, .62, .76], [.98, .32, .62, .76], [-.35, 1.05, -.6, .85], [.75, .5, -.8, .85], [-.8, .4, -.75, .85]]
  .forEach(([x, y, z, s], i) => {
    const g = new THREE.Group(), p = V(x, y - .1, z), d = toCam(V(x, y, z), z > 0 ? .5 : 0).normalize(), t = T_LILY + i * .32;
    g.position.copy(p); g.quaternion.setFromUnitVectors(V(0, 1, 0), d); g.rotateY(i * 1.3 + .4); bouquet.add(g); lilies.push(g);
    put(petals, lilyMat, V(0, 0, 0), null, s, t, 1.5, g); put(heart, heartMat, V(0, 0, 0), null, s, t + .5, 1, g); put(leafGeo, heartMat, V(0, 0, 0), null, s, t - .2, 1, g);
  });
const satin = new THREE.MeshPhysicalMaterial({vertexColors: true, side: THREE.DoubleSide, roughness: .34, sheen: 1, sheenColor: 0xff7fae, sheenRoughness: .4});
const bow = put(ribbon(), satin, V(0, 0, 0), null, 1, T_TIE, 1.3); bow.bow = true;

/* butterfly */
const fly = new THREE.Group(), wings = []; scene.add(fly);
{
  const wm = new THREE.MeshBasicMaterial({map: wingTexture(), side: THREE.DoubleSide, transparent: true, alphaTest: .35, toneMapped: false});
  for (const m of [1, -1]) { const h = new THREE.Group(), g = new THREE.PlaneGeometry(.8, 1); g.translate(.4, -.02, 0); if (m < 0) g.scale(-1, 1, 1); h.add(new THREE.Mesh(g, wm)); fly.add(h); wings.push(h); }
  const s = new Sheet().ball(V(0, 0, 0), .032, .2, 0x3a1a06).ball(V(0, .2, 0), .036, .042, 0x4a2208);
  for (const m of [-1, 1]) s.tube(t => V(m * .15 * t, .22 + .2 * t - .04 * t * t, .03 * t), .006, 0x5a2c0a, 6, 4).ball(V(m * .15, .38, .03), .012, .014, 0xffc65a);
  fly.add(new THREE.Mesh(s.build(), matte({emissive: 0x3a1a00})));
}
const glowMap = glowTexture(), halo = new THREE.Sprite(new THREE.SpriteMaterial({map: glowMap, color: 0xffa52e, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .5})); halo.scale.setScalar(2.1); halo.position.z = -.06; fly.add(halo);

/* points of light: trail, fireflies, soft bokeh */
function points(n) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('size', new THREE.BufferAttribute(new Float32Array(n), 1));
  const m = new THREE.ShaderMaterial({uniforms: {map: {value: glowMap}, px: {value: 1}}, transparent: true, premultipliedAlpha: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float size; attribute vec3 color; varying vec3 c; uniform float px; void main(){ c=color; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=size*px/-p.z; }',
    fragmentShader: 'uniform sampler2D map; varying vec3 c; void main(){ gl_FragColor=vec4(c*texture2D(map,gl_PointCoord).a,0.); }'});
  const o = new THREE.Points(g, m); o.frustumCulled = false; scene.add(o); return o;
}
const trail = points(420), dust = Array.from({length: 420}, () => ({life: 0, p: V(0, 0, 0), v: V(0, 0, 0), s: 0})); let next = 0, owed = 0;
const air = points(90), motes = Array.from({length: 90}, (_, i) => ({x: (rnd() - .5) * 7, y: (rnd() - .5) * 7, z: i < 22 ? -3 - rnd() * 3 : -2.5 + rnd() * 4.5, r: rnd(), big: i < 22}));

/* ---------- where the butterfly is at time T ---------- */
const rest = V(0, 0, 0);
function flight(T, clock) {
  const hover = V(.12 * sin(clock * 1.1), .1 + .1 * sin(clock * 1.7), 1.2);
  if (T < 0) return hover;
  const a = PI / 2 - T * 1.75, k = clamp(T / 11), y = T < 2.2 ? lerp(-1.0, .9, ease(T / 2.2)) : T < T_TIE ? .75 + .55 * sin(T * 1.15) : lerp(.9, -1.1, ease((T - T_TIE) / .7));
  const orbit = V(1.36 * cos(a), y + .12 * sin(T * 5), 1.62 * sin(a));
  lilies[2].updateWorldMatrix(true, false); rest.set(.05, .52, .06).applyMatrix4(lilies[2].matrixWorld);
  return hover.lerp(orbit, ease(T / 1.1)).lerp(rest, ease((T - T_LAND) / 1.5));
}

/* ---------- run ---------- */
let T = -1, clock = 0, last = 0, started = false, yaw = 0, spin = 0, grab = null; const was = V(0, .1, 1.2), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
function size() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(min(2, devicePixelRatio || 1)); renderer.setSize(w, h, false); camera.aspect = w / h;
  const half = Math.tan(14 * PI / 180), d = max(2.5 / half, 1.78 / (half * camera.aspect));      // whole bouquet always fits
  camera.position.set(0, .35, d + .6); camera.lookAt(0, -.36, 0); camera.updateProjectionMatrix();
  const px = h * renderer.getPixelRatio() / (2 * half); trail.material.uniforms.px.value = air.material.uniforms.px.value = px;
}
addEventListener('resize', size); size();

function frame(now) {
  const dt = min(.05, (now - last) / 1000); last = now; clock += dt; if (started) T += dt;
  if (grab === null) { yaw += spin; spin *= .94; }
  bouquet.rotation.y = yaw + .16 * sin(clock * .5); bouquet.rotation.z = .012 * sin(clock * .8);
  for (const it of items) {
    const k = (T - it.start) / it.time; it.m.visible = k > 0; if (k <= 0) continue;
    if (it.morph) it.m.morphTargetInfluences[0] = 1 - ease(k * 1.05 - .05);
    if (it.paper) { const y = max(.001, ease(k * 1.6)); it.m.scale.set(1, y, 1); it.m.position.y = (NECK - .46) * (1 - y); }
    else if (it.bow) { const s = max(.001, pop(k)); it.m.scale.setScalar(s); it.m.position.set(0, NECK * (1 - s), .0); }
    else it.m.scale.setScalar(max(.001, it.size * pop(k * 1.3)));
  }
  const p = flight(T, clock), v = p.clone().sub(was).divideScalar(dt || .016); was.copy(p);
  const landed = ease((T - T_LAND - 1) / .8), flap = lerp(.55 + .75 * sin(clock * 19), .62 + .42 * sin(clock * 1.8), landed);
  fly.position.copy(p); fly.scale.setScalar(lerp(lerp(.98, .62, ease(T / 1.4)), .56, landed));
  fly.rotation.set(lerp(-.25, -.5, landed), clamp(v.x * .12, -.5, .5) * (1 - landed), lerp(clamp(-v.x * .22, -.8, .8), -.45, landed));
  wings[0].rotation.y = -flap; wings[1].rotation.y = flap; spark.position.copy(p).add(V(0, 0, .25)); spark.intensity = lerp(1.7, .35, landed);

  owed += dt * (T < 0 ? 26 : lerp(120, 9, landed));
  while (owed > 1) { owed--; const d = dust[next++ % dust.length]; d.life = 1; d.s = .5 + Math.random(); d.p.copy(p).add(V((Math.random() - .5) * .35, (Math.random() - .5) * .35, (Math.random() - .5) * .2)); d.v.set((Math.random() - .5) * .25, -.12 - Math.random() * .25, (Math.random() - .5) * .25); }
  write(trail, dust, (d, i, set) => { d.life = max(0, d.life - dt * .55 / d.s); d.p.addScaledVector(d.v, dt); const l = d.life * (.6 + .4 * sin(clock * 12 + i)); set(d.p.x, d.p.y, d.p.z, l, l * .66, l * .22, .034 * d.s * (.4 + d.life)); });
  write(air, motes, (m, i, set) => { const l = m.big ? .035 + .03 * sin(clock * .4 + i) : .35 + .35 * sin(clock * (.7 + m.r) + i); set(m.x + .2 * sin(clock * .2 + i), (m.y + 3.5 + clock * (.03 + .05 * m.r)) % 7 - 3.5, m.z, l, l * (m.big ? .5 : .72), l * (m.big ? .34 : .4), m.big ? .5 + .6 * m.r : .035 + .03 * m.r); });
  body.toggle('lit', T > 1); body.toggle('done', T > T_DONE);
  renderer.render(scene, camera); requestAnimationFrame(frame);
}
function write(o, list, fn) {
  const {position: p, color: c, size: s} = o.geometry.attributes;
  list.forEach((d, i) => fn(d, i, (x, y, z, r, g, b, w) => { p.setXYZ(i, x, y, z); c.setXYZ(i, r, g, b); s.setX(i, w); }));
  p.needsUpdate = c.needsUpdate = s.needsUpdate = true;
}
$('open').onclick = () => { started = true; T = still ? T_DONE + 1 : 0; $('open').hidden = true; };
$('again').onclick = () => { T = 0; yaw = spin = 0; };
const cv = $('c');
cv.onpointerdown = e => { grab = e.clientX; cv.setPointerCapture(e.pointerId); };
cv.onpointermove = e => { if (grab !== null) { spin = (e.clientX - grab) * .007; yaw += spin; grab = e.clientX; } };
cv.onpointerup = cv.onpointercancel = () => grab = null;
renderer.compile(scene, camera);
requestAnimationFrame(t => { last = t; frame(t); });
