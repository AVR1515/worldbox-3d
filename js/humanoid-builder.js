import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from '../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';

// Humanoides modelados con geometría orgánica (sin texturas): secciones elípticas "loftadas" para torso,
// piernas y brazos con anatomía y articulaciones (cadera, rodilla, hombro, codo), cabeza esculpida con
// rasgos pintados por vértice, manos con dedos, botas, ropa por capas y peinados. Todo con color por vértice.

const _c = new THREE.Color();
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const gauss = (v, mu, s) => Math.exp(-(((v - mu) / s) ** 2));
const shade = (hex, k) => { _c.set(hex).multiplyScalar(k); return _c.getHex(); };
const mixHex = (a, b, t) => { _c.set(a).lerp(new THREE.Color(b), t); return _c.getHex(); };
const pick = list => list[Math.floor(Math.random() * list.length)];

function paint(geo, color) {
  const n = geo.attributes.position.count, arr = new Float32Array(n * 3);
  _c.set(color);
  for (let i = 0; i < n; i++) { arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// Tubo por secciones elípticas (de abajo arriba). ring: { y, rx, rz, cx, cz, c, k } (k>2 = sección más cuadrada).
// Interpola las secciones con una spline Catmull-Rom (suaviza rodillas, hombros, cintura); los saltos de color
// (dos secciones casi a la misma altura) se respetan como cortes duros.
function smoothRings(rings, sub = 2) {
  if (sub < 2 || rings.length < 3) return rings;
  const out = [], keys = ['y', 'rx', 'rz', 'cx', 'cz'];
  const val = (r, k) => r[k] ?? 0;
  const hard = (a, b) => Math.abs(a.y - b.y) < .006;
  const cr = (p0, p1, p2, p3, t) => .5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i], b = rings[i + 1];
    out.push(a);
    if (hard(a, b)) continue;
    const p0 = rings[Math.max(0, i - 1)], p3 = rings[Math.min(rings.length - 1, i + 2)];
    const q0 = hard(p0, a) ? a : p0, q3 = hard(b, p3) ? b : p3;
    for (let s = 1; s < sub; s++) {
      const t = s / sub, r = { c: undefined, k: a.k };
      for (const k of keys) r[k] = cr(val(q0, k), val(a, k), val(b, k), val(q3, k), t);
      r.rx = Math.max(.0015, r.rx); r.rz = Math.max(.0015, r.rz);
      _c.set(a.c ?? 0xffffff).lerp(new THREE.Color(b.c ?? 0xffffff), t); r.c = _c.getHex();
      out.push(r);
    }
  }
  out.push(rings[rings.length - 1]);
  return out;
}

export function loft(ringsIn, seg = 10, capBottom = true, capTop = true, sub = 2) {
  const rings = smoothRings(ringsIn, sub);
  const pos = [], col = [], idx = [];
  for (const r of rings) {
    _c.set(r.c ?? 0xffffff);
    const k = r.k ?? 2;
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
      const e = 2 / k;
      pos.push((r.cx ?? 0) + r.rx * Math.sign(cs) * Math.abs(cs) ** e, r.y, (r.cz ?? 0) + r.rz * Math.sign(sn) * Math.abs(sn) ** e);
      col.push(_c.r, _c.g, _c.b);
    }
  }
  const n = rings.length;
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * seg + j, b = i * seg + (j + 1) % seg, c = (i + 1) * seg + j, d = (i + 1) * seg + (j + 1) % seg;
    idx.push(a, c, b, b, c, d);
  }
  const cap = (ring, base, up) => {
    const ci = pos.length / 3;
    _c.set(ring.c ?? 0xffffff);
    pos.push(ring.cx ?? 0, ring.y, ring.cz ?? 0); col.push(_c.r, _c.g, _c.b);
    for (let j = 0; j < seg; j++) {
      const a = base + j, b = base + (j + 1) % seg;
      if (up) idx.push(ci, b, a); else idx.push(ci, a, b);
    }
  };
  if (capBottom) cap(rings[0], 0, false);
  if (capTop) cap(rings[n - 1], (n - 1) * seg, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Elipsoide suave (para ojos, nudillos, moños, bultos de ropa…).
function ball(rx, ry, rz, color, seg = 7, rings = 5) {
  const g = new THREE.SphereGeometry(1, seg, rings); g.deleteAttribute('uv');
  g.scale(rx, ry, rz); return paint(g, color);
}

const at = (g, x, y, z, rot = null) => {
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])));
  g.translate(x, y, z); return g;
};

function weld(g) {
  g.deleteAttribute('uv');
  const w = mergeVertices(g); w.computeVertexNormals(); return w;
}

// ---------- Proporciones por raza ----------
function dimsFor(type, female) {
  const d = { h: 1, w: 1, head: 1, jaw: 1, arm: 1, torso: 1, lean: 0, hs: 1 };
  switch (type) {
    case 'elf': Object.assign(d, { h: 1.06, w: .84, head: .97, arm: 1.02 }); break;
    case 'dwarf': Object.assign(d, { h: .76, w: 1.22, head: 1.12, arm: .9, torso: 1.05 }); break;
    case 'orc': Object.assign(d, { h: 1.1, w: 1.32, head: .92, jaw: 1.35, arm: 1.12, lean: .1 }); break;
    case 'zombie': Object.assign(d, { w: .98, lean: .1 }); break;
    case 'skeleton': Object.assign(d, { w: .6 }); break;
    case 'demon': Object.assign(d, { h: 1.08, w: 1.08, jaw: 1.1 }); break;
    case 'fairy': Object.assign(d, { h: .7, w: .62, head: 1.14 }); break;
    case 'alien': Object.assign(d, { h: .95, w: .72, head: 1.38 }); break;
    case 'mage': Object.assign(d, { w: .94 }); break;
    case 'ghost': Object.assign(d, { w: .9 }); break;
    default: if (female) Object.assign(d, { w: .9, h: .97 });
  }
  const h = d.h;
  d.ankle = .07; d.knee = .3 * h; d.hip = .56 * h; d.waist = .69 * h; d.chest = .85 * h; d.shoulder = .99 * h * (d.torso > 1 ? .97 : 1);
  d.neck = 1.02 * h; d.headR = .124 * d.head; d.headY = d.neck + .035 + d.headR * 1.05;
  return d;
}

// ---------- Cabeza ----------
function headGeometry(d, skin, hair, o) {
  const g0 = new THREE.SphereGeometry(1, 18, 13); g0.deleteAttribute('uv');
  const g = mergeVertices(g0);
  const P = g.attributes.position, n = P.count, col = new Float32Array(n * 3);
  const RX = d.headR * .93, RY = d.headR * 1.12, RZ = d.headR * 1.02;
  const lip = new THREE.Color(mixHex(skin, 0xa44a4a, .55)), brow = new THREE.Color(hair ?? shade(skin, .6)), sk = new THREE.Color(skin);
  const blush = new THREE.Color(mixHex(skin, 0xd0706a, .35)), shadowC = new THREE.Color(shade(skin, .78)), tmp = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const front = z > 0 ? 1 : 0, ax = Math.abs(x);
    let X = x * RX, Y = y * RY, Z = z * RZ;
    const t = clamp((-y - .1) / .9, 0, 1);              // mandíbula: se estrecha hacia la barbilla
    X *= 1 - .27 * t * (o.narrowJaw ?? 1) + (o.jaw - 1) * .18 * t;
    if (y < -.6) Y = (-.6 + (y + .6) * .75) * RY;
    Z *= 1 - .08 * t;
    if (y < -.5 && front) Z += RZ * .07 * (o.jaw - .6) * clamp((-y - .5) / .5, 0, 1);   // barbilla
    Z += front * RZ * .08 * gauss(y, .2, .11) * (1 - ax) * (o.brow ?? 1);               // arcos superciliares
    Z += front * RZ * .22 * gauss(ax, 0, .12) * gauss(y, -.14, .18) * (o.nose ?? 1);     // nariz
    Z += front * RZ * .06 * gauss(ax, 0, .1) * gauss(y, -.26, .07) * (o.nose ?? 1);     // punta de la nariz
    Z -= front * RZ * .05 * gauss(ax, .4, .13) * gauss(y, .02, .12);                    // cuencas de los ojos
    X += Math.sign(x) * RX * .04 * gauss(y, -.12, .22) * front;                         // pómulos
    Z -= front * RZ * .025 * gauss(y, -.5, .05) * gauss(ax, 0, .3);                    // surco de la boca
    Z += front * RZ * .035 * gauss(y, -.44, .06) * gauss(ax, 0, .22);                   // labios
    P.setXYZ(i, X, Y, Z);
    tmp.copy(sk);
    if (front) {
      tmp.lerp(blush, .55 * gauss(ax, .5, .2) * gauss(y, -.22, .22));
      tmp.lerp(shadowC, .5 * gauss(ax, .4, .17) * gauss(y, .1, .09));                 // sombra bajo la ceja
      tmp.lerp(lip, .85 * gauss(y, -.46, .05) * gauss(ax, 0, .27));
      if (hair) tmp.lerp(brow, .85 * gauss(y, .17, .055) * gauss(ax, .37, .22));      // cejas
    }
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return { geo: g, RX, RY, RZ };
}

// z de la superficie de la cara en (ux, uy) unitarios, con los mismos relieves que headGeometry.
function faceZ(h, ux, uy, o) {
  const ax = Math.abs(ux), uz = Math.sqrt(Math.max(0, 1 - ux * ux - uy * uy)), t = clamp((-uy - .1) / .9, 0, 1);
  let Z = uz * h.RZ * (1 - .08 * t);
  Z += h.RZ * .08 * gauss(uy, .2, .11) * (1 - ax) * (o.brow ?? 1);
  Z -= h.RZ * .05 * gauss(ax, .4, .13) * gauss(uy, .02, .12);
  return Z;
}

// ---------- Peinados ----------
function hairGeometry(style, d, h, color, female) {
  const parts = [];
  const R = d.headR;
  const cap = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, 2.05); cap.deleteAttribute('uv');
  const cp = cap.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i);
    const strand = Math.sin(x * 19 + z * 13) * .008 + Math.sin(y * 23 + x * 9) * .006;
    let k = 1.07 + strand;
    // la línea del pelo sube por delante (frente despejada) y baja por detrás/nuca
    let Y = y * h.RY * k, Z = z * h.RZ * k * 1.02, X = x * h.RX * k * 1.03;
    if (z > 0 && y < .5) Y += (.5 - y) * h.RY * clamp(z * 1.7, 0, 1);
    if (z < 0 && y < .15) Y -= h.RY * .1 * clamp(-z, 0, 1);
    cp.setXYZ(i, X, Y, Z);
  }
  const hc = weld(cap);
  paint(hc, color);
  // variación de mechones: oscurece/aclara por vértice
  const cc = hc.attributes.color, hp = hc.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const v = .88 + .22 * (.5 + .5 * Math.sin(hp.getX(i) * 40 + hp.getZ(i) * 31));
    cc.setXYZ(i, cc.getX(i) * v, cc.getY(i) * v, cc.getZ(i) * v);
  }
  parts.push(hc);
  const dark = shade(color, .8);
  if (style === 'fringe' || style === 'short') parts.push(at(ball(R * .7, R * .16, R * .3, color, 12, 7), 0, h.RY * .66, R * .78));
  if (style === 'spiky') for (let i = -2; i <= 2; i++) parts.push(at(paint(loft([{ y: 0, rx: R * .17, rz: R * .17, c: color }, { y: R * .55, rx: R * .09, rz: R * .09, c: color }, { y: R * .8, rx: .002, rz: .002, c: color }], 7), color), i * R * .36, h.RY * .88 - Math.abs(i) * R * .09, R * .05, [0, 0, -i * .22]));
  if (style === 'bun') parts.push(at(ball(R * .38, R * .38, R * .36, dark, 12, 8), 0, h.RY * .95, -R * .62));
  if (style === 'long' || female) {
    const hang = loft([
      { y: R * .55, rx: R * 1.0, rz: R * .28, cz: -R * .72, c: color },
      { y: -R * .8, rx: R * 1.05, rz: R * .34, cz: -R * .95, c: color },
      { y: -R * 2.1, rx: R * .95, rz: R * .36, cz: -R * 1.05, c: dark },
      { y: -R * 2.9, rx: R * .55, rz: R * .22, cz: -R * 1.0, c: dark },
      { y: -R * 3.1, rx: R * .12, rz: R * .1, cz: -R * .98, c: dark },
    ], 12, false, true);
    parts.push(hang);
  }
  for (const sd of [-1, 1]) parts.push(at(paint(ball(R * .16, R * .42, R * .26, color, 8, 6), color), sd * h.RX * 1.0, -R * .1, R * .1));
  const g = mergeGeometries(parts); parts.forEach(p => p.dispose());
  return g;
}

// ---------- Mano ----------
function handGeometry(skin, s = 1, glove = null) {
  const c = glove ?? skin, parts = [];
  parts.push(loft([
    { y: 0, rx: .028 * s, rz: .022 * s, c }, { y: -.025 * s, rx: .04 * s, rz: .02 * s, c },
    { y: -.06 * s, rx: .044 * s, rz: .0185 * s, c }, { y: -.1 * s, rx: .04 * s, rz: .0165 * s, c },
    { y: -.125 * s, rx: .033 * s, rz: .0135 * s, c }, { y: -.142 * s, rx: .02 * s, rz: .009 * s, c }, { y: -.15 * s, rx: .008 * s, rz: .005 * s, c },
  ], 6, true, true, 1));
  const th = loft([{ y: 0, rx: .015 * s, rz: .015 * s, c }, { y: -.03 * s, rx: .013 * s, rz: .013 * s, c }, { y: -.05 * s, rx: .009 * s, rz: .009 * s, c }, { y: -.058 * s, rx: .004, rz: .004, c }], 5, true, true, 1);
  parts.push(at(th, .036 * s, -.028 * s, .012 * s, [0, 0, .5]));
  const g = mergeGeometries(parts); parts.forEach(p => p.dispose());
  return g;
}

// ---------- Cuerpo completo ----------
export function buildHumanoidModel(type, p, sex, helpers) {
  const { root, tintTargets } = helpers;
  const female = sex === 'f';
  const d = dimsFor(type, female);
  const skeleton = type === 'skeleton', ghost = type === 'ghost', mage = type === 'mage', elf = type === 'elf', dwarf = type === 'dwarf', orc = type === 'orc';
  const demon = type === 'demon', fairy = type === 'fairy', alien = type === 'alien', zombie = type === 'zombie', human = type === 'human';
  const skin = p.skin, tunic = skeleton ? p.skin : p.tunic, legC = skeleton ? p.skin : p.legs;
  const hairHex = p.hair, W = d.w;
  const hairStyle = (human || elf || mage || fairy) ? pick(female ? ['long', 'bun', 'long', 'short'] : ['short', 'spiky', 'short', 'fringe']) : 'short';
  const cloak = human && Math.random() < .35, satchel = human && Math.random() < .55;
  const iris = pick(elf ? [0x3fae7a, 0x6a8cd8, 0xa67ad8] : orc ? [0xe0b030, 0xc84a2a] : dwarf ? [0x6a4a2a, 0x4a6a8a] : [0x5a3a22, 0x3a6aa0, 0x4a8a4a, 0x7a5a2a]);
  const tunicDark = shade(tunic, .72), tunicLight = shade(tunic, 1.22), leather = 0x5a4430, skinDark = shade(skin, .8);
  const key = [type, female, skin, hairHex, tunic, p.beard, legC, hairStyle, cloak, satchel, iris].join('|');
  let cached = CACHE.get(key);
  if (!cached) {
    cached = {};
    const B = [];                    // piezas del cuerpo fijo
    const hipRX = .158 * W * (female ? 1.08 : 1) * (d.torso > 1 ? 1.04 : 1), shRX = .205 * W * (female ? .9 : 1);
    const chestRZ = .104 * (orc ? 1.15 : 1), robe = mage || ghost;
    const lean = d.lean, cz = y => lean * Math.max(0, y - d.hip) * .55;   // torso inclinado (orcos, zombis)
    // --- torso con ropa por capas ---
    const hemY = robe ? .1 : d.hip - .13 * d.h, tbase = skeleton ? skin : tunic;
    const rings = [];
    if (skeleton) {
      rings.push({ y: d.hip - .02, rx: .1, rz: .07, c: skin }, { y: d.waist, rx: .045, rz: .04, c: skin }, { y: d.chest, rx: .06, rz: .05, c: skin }, { y: d.shoulder - .02, rx: .05, rz: .04, c: skin }, { y: d.neck, rx: .028, rz: .028, c: skin });
    } else if (ghost) {
      rings.push({ y: .02, rx: .26, rz: .2, c: shade(tunic, .85) }, { y: .18, rx: .21, rz: .17, c: tunic }, { y: d.hip, rx: .17, rz: .12, c: tunic }, { y: d.waist, rx: .13, rz: .1, c: tunic }, { y: d.chest, rx: .16, rz: chestRZ, c: tunic }, { y: d.shoulder - .04, rx: shRX * .95, rz: .085, c: tunic }, { y: d.neck - .01, rx: .06, rz: .055, c: tunicLight });
    } else {
      const hem = robe ? [{ y: .05, rx: .27, rz: .2, c: shade(tunic, .8) }, { y: .22, rx: .22, rz: .17, c: tunicDark }, { y: d.hip - .1, rx: .18, rz: .13, c: tunic }] : [{ y: hemY, rx: hipRX * 1.06, rz: .122, c: tunicDark }, { y: hemY + .001, rx: hipRX * 1.04, rz: .12, c: tunic }, { y: d.hip + .01, rx: hipRX * .99, rz: .112, c: tunic }];
      rings.push(...hem);
      rings.push({ y: d.waist - .1, rx: hipRX * .87, rz: .102, c: tunic });
      rings.push({ y: d.waist - .06, rx: hipRX * .86, rz: .1, c: leather, k: 2.2 }, { y: d.waist - .005, rx: hipRX * .87, rz: .1, c: leather, k: 2.2 }, { y: d.waist, rx: hipRX * .84, rz: .097, c: tunic });
      rings.push({ y: d.waist + .07, rx: hipRX * .8 * (female ? .86 : 1), rz: .093, c: tunic });
      rings.push({ y: d.chest - .03, rx: .165 * W * (female ? .94 : 1), rz: chestRZ, cz: .008, c: tunic });
      rings.push({ y: d.chest + .05, rx: .176 * W * (female ? .9 : 1), rz: chestRZ * .98, cz: .01, c: tunic });
      rings.push({ y: d.shoulder - .05, rx: shRX, rz: .092, c: tunic });
      rings.push({ y: d.shoulder - .012, rx: shRX * .6, rz: .075, c: tunicLight });
      rings.push({ y: d.neck - .005, rx: .058 * W, rz: .056, c: tunicLight });
    }
    for (const r of rings) { r.cz = (r.cz || 0) + cz(r.y); }
    rings.push({ y: d.neck + .008, rx: .043 * W, rz: .045, cz: cz(d.neck), c: skin });
    rings.push({ y: d.neck + .055, rx: .04 * W, rz: .043, cz: cz(d.neck) + .004, c: skin });
    B.push(loft(rings, 12, true, true, 2));
    if (!skeleton && !ghost) {
      B.push(at(loft([{ y: -.022, rx: .034, rz: .012, c: 0xc2a45c, k: 6 }, { y: .022, rx: .034, rz: .012, c: 0xc2a45c, k: 6 }], 4), 0, d.waist - .032, hipRX * .86 * 0 + .1 + cz(d.waist)));   // hebilla
      B.push(at(ball(.095 * W, .085, .06, shade(tunic, .6), 10, 7), -hipRX * .94, d.waist - .1, .01));
    }
    if (skeleton) {
      for (let i = 0; i < 6; i++) { const y = d.chest + .05 - i * .045, s = .13 - i * .008; B.push(loft([{ y: y - .008, rx: s, rz: s * .66, c: skin }, { y: y + .008, rx: s, rz: s * .66, c: skin }], 12, false, false)); }
      B.push(at(ball(.12, .05, .08, skin, 10, 6), 0, d.hip - .02, 0));
    }
    // --- cabeza ---
    const ho = { jaw: d.jaw, brow: orc ? 1.5 : 1, nose: orc ? 1.3 : elf ? .85 : alien ? .2 : 1, narrowJaw: elf ? 1.25 : 1 };
    const head = headGeometry(d, skeleton ? shade(skin, 1.05) : skin, hairHex, ho);
    const hy = d.headY, zc = cz(d.neck);
    B.push(at(head.geo, 0, hy, zc + .005));
    const eyeR = (alien ? .042 : fairy ? .024 : .02) * d.head * (zombie ? .9 : 1);
    for (const sd of [-1, 1]) {
      const ex = sd * head.RX * .4, ey = head.RY * .04, ez = faceZ(head, sd * .4, .04, ho) - eyeR * .3;
      if (skeleton) { B.push(at(ball(eyeR * 1.4, eyeR * 1.6, eyeR * 1.2, 0x14171a, 8, 6), ex, hy + ey, zc + .005 + ez)); continue; }
      if (alien) { B.push(at(ball(eyeR * 1.1, eyeR * 1.5, eyeR * .6, 0x0a0d12, 8, 6), ex, hy + ey, zc + .005 + ez, [0, 0, sd * .35])); continue; }
      B.push(at(ball(eyeR, eyeR * .92, eyeR * .8, zombie ? 0xcfd4b4 : 0xf6f3ec, 9, 7), ex, hy + ey, zc + .005 + ez));
      B.push(at(ball(eyeR * .62, eyeR * .62, eyeR * .3, demon ? 0xf0c020 : iris, 8, 6), ex, hy + ey, zc + .005 + ez + eyeR * .62));
      B.push(at(ball(eyeR * .34, eyeR * .34, eyeR * .2, 0x0c0f12, 6, 4), ex, hy + ey, zc + .005 + ez + eyeR * .8));
    }
    if (!skeleton && !alien) for (const sd of [-1, 1]) {
      if (elf || fairy) {
        const ear = loft([{ y: 0, rx: .012, rz: .02, c: skin }, { y: .05, rx: .01, rz: .026, c: skin }, { y: .11, rx: .006, rz: .012, c: skin }, { y: .15, rx: .002, rz: .003, c: skin }], 6);
        B.push(at(ear, sd * (head.RX * .98), hy + head.RY * .02, zc, [0, 0, -sd * 1.15]));
      } else B.push(at(ball(.013, .036, .024, skinDark, 7, 6), sd * head.RX * .99, hy - head.RY * .02, zc - .006));
    }
    if (alien) B.push(at(ball(.006, .004, .004, 0x222222, 5, 4), -.008, hy - head.RY * .22, zc + head.RZ * .98), at(ball(.006, .004, .004, 0x222222, 5, 4), .008, hy - head.RY * .22, zc + head.RZ * .98));
    // --- pelo, barba y atributos por raza ---
    const hc = skeleton ? null : (hairHex ?? null);
    if (hc != null && !alien) {
      const hg = hairGeometry(hairStyle, d, head, hc, female || elf);
      B.push(at(hg, 0, hy, zc + .005));
    }
    if (p.tusks) for (const sd of [-1, 1]) B.push(at(loft([{ y: 0, rx: .012, rz: .012, c: 0xf0e7ce }, { y: .03, rx: .009, rz: .009, c: 0xf0e7ce }, { y: .062, rx: .002, rz: .002, c: 0xf0e7ce }], 6), sd * .042, hy - head.RY * .52, zc + head.RZ * .76, [-.25, 0, sd * -.18]));
    if (p.beard) {
      const bc = p.beard;
      B.push(loft([
        { y: hy - head.RY * .35, rx: head.RX * .86, rz: head.RZ * .55, cz: zc + head.RZ * .62, c: bc },
        { y: hy - head.RY * 1.05, rx: head.RX * .95, rz: head.RZ * .6, cz: zc + head.RZ * .72, c: bc },
        { y: hy - head.RY * 1.9, rx: head.RX * .6, rz: head.RZ * .42, cz: zc + head.RZ * .6, c: shade(bc, .9) },
        { y: hy - head.RY * 2.35, rx: .02, rz: .02, cz: zc + head.RZ * .55, c: shade(bc, .85) },
      ], 12, false, true));
      for (const sd of [-1, 1]) {
        B.push(at(ball(head.RX * .38, head.RY * .1, head.RZ * .3, bc, 8, 6), sd * head.RX * .32, hy - head.RY * .38, zc + head.RZ * .93));
        B.push(at(loft([{ y: 0, rx: .014, rz: .014, c: bc }, { y: -.09, rx: .013, rz: .013, c: bc }, { y: -.1, rx: .016, rz: .016, c: 0xc9a24a }, { y: -.112, rx: .006, rz: .006, c: 0xc9a24a }], 6, true, true), sd * head.RX * .34, hy - head.RY * 1.95, zc + head.RZ * .8));
      }
    }
    if (p.helmet) {
      const hm = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, 1.75); hm.deleteAttribute('uv');
      hm.scale(head.RX * 1.1, head.RY * 1.12, head.RZ * 1.1);
      B.push(at(weld(paint(hm, p.helmet)), 0, hy + head.RY * .04, zc + .005));
      B.push(at(loft([{ y: -.012, rx: head.RX * 1.13, rz: head.RZ * 1.13, c: shade(p.helmet, 1.3) }, { y: .012, rx: head.RX * 1.13, rz: head.RZ * 1.13, c: shade(p.helmet, 1.3) }], 18, false, false), 0, hy + head.RY * .3, zc + .005));
      B.push(at(loft([{ y: 0, rx: .012, rz: .008, c: p.helmet }, { y: -.07, rx: .011, rz: .006, c: p.helmet }], 6), 0, hy + head.RY * .3, zc + head.RZ * 1.12));
      for (const sd of [-1, 1]) B.push(at(loft([{ y: 0, rx: .02, rz: .02, c: 0xe8e0c8 }, { y: .08, rx: .012, rz: .012, c: 0xe8e0c8 }, { y: .15, rx: .003, rz: .003, c: 0xe8e0c8 }], 7), sd * head.RX * .98, hy + head.RY * .5, zc, [0, 0, -sd * .55]));
    }
    if (orc) for (const sd of [-1, 1]) {
      B.push(at(ball(.11, .075, .115, 0x6b6150, 10, 7), sd * (shRX + .02), d.shoulder - .005, cz(d.shoulder)));
      B.push(at(loft([{ y: 0, rx: .028, rz: .028, c: 0xd4ccb4 }, { y: .08, rx: .016, rz: .016, c: 0xd4ccb4 }, { y: .14, rx: .003, rz: .003, c: 0xd4ccb4 }], 6), sd * (shRX + .035), d.shoulder + .05, cz(d.shoulder), [0, 0, -sd * .5]));
    }
    if (orc) { B.push(at(loft([{ y: 0, rx: .105, rz: .02, c: 0x5b4632, k: 3 }, { y: -.12, rx: .1, rz: .02, c: 0x6b5238, k: 3 }, { y: -.22, rx: .085, rz: .018, c: 0x5b4632, k: 3 }], 8), 0, d.waist - .02, .105 + cz(d.waist))); }
    if (orc) for (let i = 0; i < 9; i++) { const a = -Math.PI * .6 + i * Math.PI * 1.2 / 8; B.push(at(ball(.015, .022, .014, 0xe8e0c8, 6, 5), Math.sin(a) * .105 * W, d.shoulder - .06 + Math.abs(a) * .02, Math.cos(a) * .07 + .045 + cz(d.shoulder))); }
    if (elf) {
      B.push(at(loft([{ y: -.012, rx: head.RX * 1.06, rz: head.RZ * 1.06, c: 0xd8c06a }, { y: .012, rx: head.RX * 1.06, rz: head.RZ * 1.06, c: 0xd8c06a }], 16, false, false), 0, hy + head.RY * .52, zc + .005));
      B.push(at(ball(.016, .02, .01, 0x4fd0a0, 6, 5), 0, hy + head.RY * .53, zc + head.RZ * 1.04));
      B.push(at(loft([{ y: -.2, rx: .036, rz: .036, c: 0x5a3e22 }, { y: .22, rx: .05, rz: .05, c: 0x6b4a2c }, { y: .235, rx: .045, rz: .045, c: 0x2a1c10 }], 8), .09, d.shoulder - .11, -.17 + cz(d.shoulder), [0, 0, .28]));
      for (let i = 0; i < 3; i++) B.push(at(loft([{ y: 0, rx: .004, rz: .004, c: 0xd8d2b4 }, { y: .1, rx: .004, rz: .004, c: 0xd8d2b4 }, { y: .14, rx: .016, rz: .002, c: 0xf2f2e8 }], 5), .12 + i * .018, d.shoulder + .06, -.17 + i * .012 + cz(d.shoulder), [0, 0, .28]));
    }
    if (dwarf) {
      B.push(at(loft([{ y: -.28, rx: .015, rz: .015, c: 0x6a4a2c }, { y: .3, rx: .018, rz: .018, c: 0x6a4a2c }], 6), -.12, d.shoulder - .1, -.17, [0, 0, .32]));
      B.push(at(loft([{ y: -.1, rx: .022, rz: .02, c: 0x9aa0a8, k: 3 }, { y: .12, rx: .028, rz: .02, c: 0xb4bac2, k: 3 }, { y: .14, rx: .004, rz: .003, c: 0xd0d4da }], 6), -.215, d.shoulder + .1, -.17, [0, 0, 1.2]));
      B.push(at(loft([{ y: -.02, rx: .04, rz: .012, c: 0xc9a24a, k: 4 }, { y: .02, rx: .04, rz: .012, c: 0xc9a24a, k: 4 }], 4), 0, d.waist - .03, .108));
    }
    if (human && cloak) B.push(loft([
      { y: d.shoulder - .01, rx: shRX * .8, rz: .018, cz: -.105, c: shade(0x7a3a3a, 1) },
      { y: d.chest - .1, rx: shRX * .9, rz: .026, cz: -.125, c: 0x6a3232 },
      { y: d.hip - .1, rx: shRX * 1.15, rz: .03, cz: -.16, c: 0x6a3232 },
      { y: d.knee, rx: shRX * 1.25, rz: .03, cz: -.18, c: 0x562828 },
    ], 12, false, false));
    if (human && satchel) {
      B.push(at(loft([{ y: -.05, rx: .05, rz: .03, c: 0x7a5a3a, k: 3 }, { y: .05, rx: .055, rz: .035, c: 0x86643f, k: 3 }], 8), -hipRX * 1.02, d.waist - .13, .03));
      B.push(at(loft([{ y: -.4, rx: .012, rz: .052, c: 0x5a432b, k: 4 }, { y: .4, rx: .012, rz: .052, c: 0x5a432b, k: 4 }], 4, false, false), .0, d.chest - .09, .0, [0, 0, -.52]));
    }
    if (mage) {
      B.push(at(loft([{ y: 0, rx: .25, rz: .24, c: shade(tunic, .8) }, { y: .018, rx: .25, rz: .24, c: shade(tunic, .8) }, { y: .03, rx: .12, rz: .12, c: tunic }], 20, false, true), 0, hy + head.RY * .72, zc));
      const hat = [];
      for (let i = 0; i <= 8; i++) { const t = i / 8; hat.push({ y: t * .4, rx: (.115 * (1 - t) + .004) * 1, rz: (.115 * (1 - t) + .004) * 1, cx: t * t * -.06, cz: -t * t * .1, c: i === 0 ? 0xd8c06a : tunic }); }
      B.push(at(loft(hat, 12, false, true), 0, hy + head.RY * .72, zc));
      B.push(at(loft([{ y: -.008, rx: .118, rz: .118, c: 0xd8c06a }, { y: .01, rx: .118, rz: .118, c: 0xd8c06a }], 16, false, false), 0, hy + head.RY * .76, zc));
    }
    if (demon) for (const sd of [-1, 1]) {
      const horn = []; for (let i = 0; i <= 6; i++) { const t = i / 6; horn.push({ y: t * .22, rx: .026 * (1 - t) + .003, rz: .026 * (1 - t) + .003, cx: sd * t * t * .05, cz: -t * .06, c: 0x2a1c18 }); }
      B.push(at(loft(horn, 8, true, true), sd * head.RX * .58, hy + head.RY * .62, zc - .02, [0, 0, -sd * .3]));
    }
    cached.body = mergeGeometries(B); B.forEach(g => g.dispose());
    cached.body.computeBoundingSphere();

    // --- piernas (cadera → rodilla) y pantorrillas con bota ---
    const thighLen = d.hip - d.knee, shinLen = d.knee - .02;
    const tr = (female ? 1.05 : 1) * W * (d.torso > 1 ? 1.1 : 1);
    const thigh = [
      { y: .03, rx: .076 * tr, rz: .08, c: legC },
      { y: -.04, rx: .078 * tr, rz: .082, c: legC },
      { y: -thighLen * .5, rx: .066 * tr, rz: .07, c: legC },
      { y: -thighLen * .92, rx: .05 * tr, rz: .052, c: legC },
      { y: -thighLen - .005, rx: .047 * tr, rz: .048, c: legC },
    ];
    const shin = [
      { y: .0, rx: .047 * tr, rz: .048, c: legC },
      { y: -shinLen * .22, rx: .052 * tr, rz: .056, cz: -.006, c: legC },       // gemelo
      { y: -shinLen * .56, rx: .04 * tr, rz: .042, c: legC },
    ];
    let leg, shinG;
    if (skeleton) {
      leg = loft([{ y: .02, rx: .026, rz: .026, c: skin }, { y: -thighLen, rx: .022, rz: .022, c: skin }], 7);
      shinG = [loft([{ y: 0, rx: .02, rz: .02, c: skin }, { y: -shinLen + .05, rx: .018, rz: .018, c: skin }], 7)];
      shinG.push(at(ball(.05, .025, .09, skin, 8, 6), 0, -shinLen + .03, .04));
    } else if (ghost) {
      leg = at(ball(.001, .001, .001, tunic, 3, 3), 0, 0, 0); shinG = [at(ball(.001, .001, .001, tunic, 3, 3), 0, 0, 0)];
    } else {
      leg = loft(thigh, 8, true, true);
      const bootTop = -shinLen * .58, sc = shade(0x403c35, 1), cuff = shade(0x4a4439, 1.15);
      const lower = loft([
        ...shin,
        { y: bootTop, rx: .056 * tr, rz: .058, c: legC }, { y: bootTop - .001, rx: .06 * tr, rz: .062, c: cuff },
        { y: bootTop - .028, rx: .058 * tr, rz: .06, c: cuff }, { y: bootTop - .03, rx: .05 * tr, rz: .052, c: sc },
        { y: -shinLen + .06, rx: .042 * tr, rz: .046, c: sc }, { y: -shinLen + .02, rx: .046 * tr, rz: .054, c: sc },
        { y: -shinLen, rx: .044 * tr, rz: .052, c: 0x2e2a25 },
      ], 8, false, true);
      const foot = loft([{ y: -.06, rx: .044 * tr, rz: .03, c: sc }, { y: .02, rx: .047 * tr, rz: .036, c: sc }, { y: .1, rx: .047 * tr, rz: .031, c: sc }, { y: .15, rx: .036 * tr, rz: .02, c: sc }, { y: .17, rx: .014, rz: .008, c: sc }], 8, true, true, 1);
      at(foot, 0, -shinLen + .028, .0, [Math.PI / 2 * .98, 0, 0]);
      foot.translate(0, 0, .0);
      shinG = [lower, foot];
    }
    cached.leg = leg; cached.shin = mergeGeometries(shinG.map(g => (g.index ? g : g))); shinG.forEach(g => g.dispose());

    // --- brazos: hombro → codo, antebrazo → mano ---
    const upLen = .27 * d.h * d.arm, foreLen = .25 * d.h * d.arm, ar = (orc ? 1.35 : dwarf ? 1.2 : 1) * W * (d.torso > 1 ? 1 : 1);
    const slv = skeleton ? skin : tunic, cuffC = skeleton ? skin : tunicLight;
    let up, fore;
    if (skeleton) {
      up = mergeGeometries([loft([{ y: .02, rx: .02, rz: .02, c: skin }, { y: -upLen, rx: .017, rz: .017, c: skin }], 6), at(ball(.026, .026, .026, skin, 7, 5), 0, .0, 0)]);
      fore = mergeGeometries([loft([{ y: 0, rx: .016, rz: .016, c: skin }, { y: -foreLen, rx: .014, rz: .014, c: skin }], 6), at(handGeometry(skin, .9), 0, -foreLen, 0)]);
    } else {
      up = loft([
        { y: .075, rx: .012 * ar, rz: .014 * ar, c: slv }, { y: .06, rx: .036 * ar, rz: .04 * ar, c: slv }, { y: .02, rx: .058 * ar, rz: .06 * ar, c: slv },      // deltoides
        { y: -upLen * .35, rx: .054 * ar, rz: .056 * ar, c: slv }, { y: -upLen * .8, rx: .042 * ar, rz: .044 * ar, c: slv },
        { y: -upLen - .005, rx: .039 * ar, rz: .04 * ar, c: slv },
      ], 8);
      const sleeveEnd = -foreLen * (robe || mage ? .62 : .36);
      fore = mergeGeometries([loft([
        { y: .0, rx: .039 * ar, rz: .04 * ar, c: slv }, { y: -foreLen * .12, rx: .043 * ar, rz: .045 * ar, c: slv },
        { y: sleeveEnd, rx: .04 * ar * (robe || mage ? 1.5 : 1.05), rz: .042 * ar, c: slv }, { y: sleeveEnd - .001, rx: .042 * ar * (robe || mage ? 1.5 : 1.08), rz: .044 * ar, c: cuffC },
        { y: sleeveEnd - .022, rx: .041 * ar * (robe || mage ? 1.5 : 1.06), rz: .043 * ar, c: cuffC }, { y: sleeveEnd - .024, rx: .03 * ar, rz: .028 * ar, c: skin },
        { y: -foreLen, rx: .026 * ar, rz: .026 * ar, c: skin },
      ], 8, false, true), at(handGeometry(skin, ar > 1.1 ? 1.2 : 1), 0, -foreLen, 0)]);
    }
    cached.up = up; cached.fore = fore; cached.dims = { thighLen, shinLen, upLen, foreLen };
    CACHE.set(key, cached);
  }
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .88, metalness: 0 });
  mat.userData.base = mat.color.clone();
  if (ghost) { mat.transparent = true; mat.opacity = .68; mat.depthWrite = false; }
  tintTargets.push({ material: mat });
  const mk = (name, geo, parent, pos = null) => {
    const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = true;
    if (pos) m.position.set(...pos); parent.add(m); return m;
  };
  const dm = cached.dims, hipX = (.092 + (female ? .01 : 0)) * W, shX = (.205 * W * (female ? .9 : 1)) + .018;
  const body = mk('body', cached.body, root);
  const mkLeg = (side) => {
    const hip = new THREE.Group(); hip.name = side < 0 ? 'left-leg' : 'right-leg'; hip.position.set(side * hipX, d.hip, 0); root.add(hip);
    mk(hip.name + '-mesh', cached.leg, hip);
    const knee = new THREE.Group(); knee.name = hip.name + '-knee'; knee.position.set(0, -dm.thighLen, 0); hip.add(knee);
    mk(hip.name + '-shin', cached.shin, knee);
    hip.userData.knee = knee; return hip;
  };
  const mkArm = (side) => {
    const lc = d.lean * (d.shoulder - d.hip) * .55;
    const sh = new THREE.Group(); sh.name = side < 0 ? 'left-arm' : 'right-arm'; sh.position.set(side * shX, d.shoulder - .035, lc); root.add(sh);
    mk(sh.name + '-mesh', cached.up, sh);
    const el = new THREE.Group(); el.name = sh.name + '-elbow'; el.position.set(0, -dm.upLen, 0); sh.add(el);
    mk(sh.name + '-fore', cached.fore, el);
    sh.userData.elbow = el; return sh;
  };
  const legL = mkLeg(-1), legR = mkLeg(1), armL = mkArm(-1), armR = mkArm(1);
  if (ghost) { legL.visible = legR.visible = false; }
  if (fairy) {
    for (const side of [-1, 1]) {
      const wing = loft([{ y: 0, rx: .012, rz: .004, c: 0xd9f7f0 }, { y: .12, rx: .07, rz: .004, c: 0xbce8df }, { y: .26, rx: .09, rz: .003, c: 0xcdf2ea }, { y: .4, rx: .04, rz: .002, c: 0xd9f7f0 }, { y: .44, rx: .004, rz: .001, c: 0xffffff }], 8);
      const m = new THREE.Mesh(wing, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: .75, roughness: .4, side: THREE.DoubleSide, depthWrite: false }));
      m.userData.base = null; m.name = 'wing'; m.position.set(side * .03, d.shoulder - .06, -.08); m.rotation.set(-.2, 0, side * 1.05); root.add(m);
      tintTargets.push({ material: m.material });
      m.material.userData.base = m.material.color.clone();
    }
  }
  const features = { orc: ['tusk'], elf: ['pointed-ear'], dwarf: ['beard'], mage: ['wizard-hat'], demon: ['horn'], fairy: ['wing', 'pointed-ear'] }[type] || [];
  root.userData.features = [...features, 'boot'];
  return { root, legL, legR, armL, armR, torso: body, head: body, tintTargets, kind: p.kind, handY: -(dm.upLen + dm.foreLen + .02) };
}

const CACHE = new Map();
