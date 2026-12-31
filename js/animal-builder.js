import * as THREE from 'three';
import { mergeGeometries } from '../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';
import { loft } from './humanoid-builder.js';

// Cuadrúpedos y peces modelados con secciones elípticas suavizadas (misma técnica que los humanoides):
// cuerpo con costillar/cintura/grupa, cuello, cabeza con hocico, orejas, patas con corvejón y pezuña,
// cola y rasgos por especie. Color por vértice, sombreado suave, contracolor ventral.

const _c = new THREE.Color();
const shade = (hex, k) => { _c.set(hex).multiplyScalar(k); return _c.getHex(); };
const mix = (a, b, t) => { _c.set(a).lerp(new THREE.Color(b), t); return _c.getHex(); };
const gauss = (v, mu, s) => Math.exp(-(((v - mu) / s) ** 2));

// anillo a lo largo de z: t = avance, rx = semiancho, ry = semialto, cy = desplazamiento vertical
const R = (t, rx, ry, cy, c, k) => ({ y: t, rx, rz: ry, cz: -cy, c, k });
// tubo a lo largo de z (hacia delante), listo para rotar/mover
const spine = (rings, seg = 10, capA = true, capB = true, sub = 2) => loft(rings, seg, capA, capB, sub).rotateX(Math.PI / 2);
const at = (g, x, y, z) => g.translate(x, y, z);
const ball = (rx, ry, rz, color, seg = 8, rings = 6) => {
  const g = new THREE.SphereGeometry(1, seg, rings); g.deleteAttribute('uv'); g.scale(rx, ry, rz);
  const n = g.attributes.position.count, a = new Float32Array(n * 3); _c.set(color);
  for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
};
// cono curvo (cuernos, colmillos, orejas): a lo largo de +y, luego se orienta con rot
const horn = (len, r, color, bend = 0, seg = 6, steps = 5) => {
  const rings = [];
  for (let i = 0; i <= steps; i++) { const t = i / steps; rings.push({ y: t * len, rx: r * (1 - t) + .003, rz: r * (1 - t) + .003, cx: bend * t * t, c: color }); }
  return loft(rings, seg, true, true, 1);
};
const rot = (g, x = 0, y = 0, z = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z)));

function countershade(g, midY, span, light, dark) {
  const P = g.attributes.position, C = g.attributes.color;
  for (let i = 0; i < P.count; i++) {
    const t = Math.max(-1, Math.min(1, (P.getY(i) - midY) / span));
    const k = t < 0 ? 1 + light * -t : 1 - dark * t;
    C.setXYZ(i, Math.min(1, C.getX(i) * k), Math.min(1, C.getY(i) * k), Math.min(1, C.getZ(i) * k));
  }
}

const CFG = {
  herbivore: { L: .46, RY: .19, RX: .15, H: .52, t: .045, neckLen: .36, tilt: .95, neckR: .085, headL: .27, headR: .075, pitch: .5, belly: .35, dark: .12 },
  carnivore: { L: .44, RY: .17, RX: .13, H: .4, t: .048, neckLen: .24, tilt: .55, neckR: .095, headL: .25, headR: .085, pitch: .12, belly: .3, dark: .2 },
  boar: { L: .4, RY: .23, RX: .21, H: .28, t: .06, neckLen: .16, tilt: .2, neckR: .15, headL: .3, headR: .125, pitch: .15, belly: .25, dark: .22 },
  bear: { L: .44, RY: .3, RX: .27, H: .37, t: .095, neckLen: .18, tilt: .35, neckR: .19, headL: .26, headR: .15, pitch: .22, belly: .15, dark: .18 },
  dragon: { L: .62, RY: .25, RX: .2, H: .4, t: .07, neckLen: .5, tilt: .75, neckR: .13, headL: .34, headR: .1, pitch: .45, belly: .45, dark: .12 },
};

const CACHE = new Map();

export function buildQuadruped(type, p, root, tintTargets) {
  const c = CFG[type] || CFG.herbivore;
  const dragon = type === 'dragon', bear = type === 'bear', deer = type === 'herbivore', boar = type === 'boar', wolf = type === 'carnivore';
  const key = type + [p.body, p.head, p.legs, p.ear].join('|');
  let g = CACHE.get(key);
  if (!g) {
    g = {};
    const cy0 = c.H + c.RY * .6, B = [];
    const bc = p.body, hc = p.head, lc = p.legs, ec = p.ear;
    // --- cuerpo ---
    const rings = [];
    const prof = [[-1, .15, .2], [-.82, .78, .74], [-.55, 1, 1], [-.2, .88, .9], [.1, .9, .93], [.45, 1, 1.05], [.78, .82, .85], [1, .4, .48]];
    for (const [u, w, h] of prof) {
      const hump = bear ? .09 * gauss(u, .4, .3) : 0;
      rings.push(R(u * c.L * 1.05, c.RX * w * (dragon && u > .6 ? .8 : 1), c.RY * h, cy0 + hump + (u < -.8 ? -.02 : 0), shade(bc, 1 + (u > .4 ? .05 : 0))));
    }
    B.push(spine(rings, 12, true, true, 2));
    // --- cuello ---
    const shY = cy0 + c.RY * .45, shZ = c.L * .62;
    const neckC = wolf || bear || boar ? hc : bc;
    const neck = spine([R(-.05, c.neckR * 1.25, c.neckR * 1.3, 0, neckC), R(c.neckLen * .5, c.neckR * 1.0, c.neckR * 1.05, 0, neckC), R(c.neckLen, c.neckR * .78, c.neckR * .82, 0, shade(hc, 1))], 10, false, false, 2);
    neck.rotateX(-c.tilt); neck.translate(0, shY - c.RY * .1, shZ);
    B.push(neck);
    const ex = 0, ey = shY - c.RY * .1 + c.neckLen * Math.sin(c.tilt), ez = shZ + c.neckLen * Math.cos(c.tilt);
    // --- cabeza (marco local: z hacia delante) ---
    const hl = c.headL, hr = c.headR;
    const sn = boar ? .55 : bear ? .48 : wolf ? .4 : dragon ? .42 : .34;
    const head = spine([
      R(-hr * .8, hr * .75, hr * .85, 0, hc), R(0, hr * 1.02, hr * 1.05, 0, hc),
      R(hl * .3, hr * .98, hr, -hr * .05, hc), R(hl * .6, hr * sn * 1.35, hr * sn * 1.4, -hr * .22, hc),
      R(hl * .88, hr * sn * 1.1, hr * sn * 1.05, -hr * .3, shade(hc, deer ? 1.05 : 1)), R(hl, hr * sn * .9, hr * sn * .85, -hr * .3, shade(hc, .75)),
    ], 10, true, true, 2);
    rot(head, c.pitch, 0, 0);
    const nose = ball(hr * sn * .95, hr * sn * .75, hr * sn * .7, 0x1e1a18, 8, 6);
    nose.translate(0, -hr * .3, hl * 1.0); rot(nose, c.pitch);
    const eyes = [];
    for (const sd of [-1, 1]) {
      const e = ball(hr * .2, hr * .22, hr * .16, 0x14110f, 6, 5); e.translate(sd * hr * .78, hr * .32, hl * .12); rot(e, c.pitch); eyes.push(e);
      const sh = ball(hr * .06, hr * .07, hr * .05, 0xffffff, 4, 3); sh.translate(sd * hr * .8, hr * .4, hl * .16); rot(sh, c.pitch); eyes.push(sh);
    }
    const hp = [head, nose, ...eyes];
    // orejas
    for (const sd of [-1, 1]) {
      let ear;
      if (bear) { ear = ball(hr * .38, hr * .38, hr * .16, ec, 7, 5); ear.translate(sd * hr * .7, hr * .85, -hr * .1); }
      else if (deer) { ear = horn(hr * 1.7, hr * .42, ec, 0, 6, 4); ear = rot(ear, 0, 0, 0); ear.scale(1, 1, .35); rot(ear, 0, 0, -sd * 1.1); ear.translate(sd * hr * .72, hr * .72, -hr * .1); }
      else { ear = horn(hr * (wolf ? 1.2 : boar ? .85 : .8), hr * (wolf ? .45 : .4), ec, 0, 5, 3); ear.scale(1, 1, .4); rot(ear, -.1, 0, -sd * (wolf ? .35 : .6)); ear.translate(sd * hr * .62, hr * .86, -hr * .05); }
      rot(ear, c.pitch); hp.push(ear);
    }
    if (deer) for (const sd of [-1, 1]) {
      const ac = 0xa88b60, beam = [];
      for (let i = 0; i <= 6; i++) { const t = i / 6; beam.push({ y: t * .36, rx: .016 * (1 - t * .6), rz: .016 * (1 - t * .6), cx: sd * t * t * .1, cz: -t * t * .06, c: ac }); }
      const a = loft(beam, 6, true, true, 1); a.translate(sd * hr * .4, hr * .95, -hr * .3);
      const t1 = rot(horn(.16, .011, ac, sd * .03, 5, 3), 0, 0, -sd * .8); t1.translate(sd * (hr * .4 + .03), hr * .95 + .12, -hr * .3 - .02);
      const t2 = rot(horn(.14, .01, ac, 0, 5, 3), .5, 0, -sd * .55); t2.translate(sd * (hr * .4 + .07), hr * .95 + .24, -hr * .3 - .035);
      rot(a, c.pitch); rot(t1, c.pitch); rot(t2, c.pitch); hp.push(a, t1, t2);
    }
    if (boar) for (const sd of [-1, 1]) { const tk = rot(horn(.15, .02, 0xeee2be, sd * .02, 5, 4), -.4, 0, -sd * .2); tk.translate(sd * hr * .5, -hr * .3, hl * .78); rot(tk, c.pitch); hp.push(tk); }
    if (dragon) {
      for (const sd of [-1, 1]) { const hn = rot(horn(.3, .028, 0x2a1c18, sd * .06, 6, 6), -.9, 0, -sd * .35); hn.translate(sd * hr * .5, hr * .6, -hr * .1); rot(hn, c.pitch); hp.push(hn); }
      for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) { const tooth = rot(horn(.035, .01, 0xf3ecd8, 0, 4, 2), Math.PI, 0, 0); tooth.translate(sd * hr * .3, -hr * .3, hl * (.35 + i * .13)); rot(tooth, c.pitch); hp.push(tooth); }
    }
    for (const h of hp) h.translate(ex, ey, ez);
    B.push(...hp);
    // --- cola ---
    const tailRings = [];
    const tl = dragon ? .85 : wolf ? .42 : deer ? .12 : boar ? .14 : .06;
    const tr = dragon ? .08 : wolf ? .05 : deer ? .035 : boar ? .02 : .05;
    const steps = dragon ? 7 : 4;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, w = tr * (dragon ? (1 - t * .92) + .01 : wolf ? 1.15 - t * .35 + .8 * gauss(t, .65, .3) : 1 - t * .5);
      tailRings.push(R(-c.L * 1.0 - t * tl, w, w, cy0 + c.RY * .3 - (dragon ? t * t * .08 : wolf ? t * .2 : -t * .06), deer ? (t > .3 ? 0xf3efe6 : bc) : bc));
    }
    B.push(spine(tailRings, 8, true, true, 1));
    // --- rasgos por especie ---
    if (wolf) B.push(at(ball(c.RX * 1.15, c.RY * .95, .17, shade(hc, 1.05), 10, 7), 0, cy0 + c.RY * .35, c.L * .62));
    if (boar) for (let i = 0; i < 7; i++) { const b = rot(horn(.09, .018, 0x2a1c14, 0, 4, 2), -.35, 0, 0); b.translate(0, cy0 + c.RY * 1.02 + .0, -c.L * .7 + i * c.L * .22); B.push(b); }
    if (dragon) {
      for (let i = 0; i < 9; i++) { const t = i / 8, s = horn(.13 * (1 - t * .6) + .04, .026 * (1 - t * .5), ec, 0, 4, 2); s.translate(0, cy0 + c.RY * (.95 - Math.abs(t - .3) * .1) + (t > .6 ? 0 : .12 * (neckBoost(t))) , -c.L * 1.0 + t * c.L * 2.0); B.push(s); }
      for (let i = 0; i < 6; i++) { const t = i / 5, s = rot(horn(.1 * (1 - t * .7) + .02, .02 * (1 - t * .6), ec, 0, 4, 2), -.1, 0, 0); s.translate(0, cy0 + c.RY * .2 - t * .06 + .0, -c.L * 1.1 - t * tl * .85); B.push(s); }
    }
    g.body = mergeGeometries(B); B.forEach(x => x.dispose());
    countershade(g.body, cy0, c.RY, c.belly, c.dark);
    // --- patas ---
    const mkLeg = (front) => {
      const H = c.H, t = c.t * (front ? 1 : 1.08), pc = bear ? mix(bc, lc, .3) : mix(bc, lc, .15);
      const mid = mix(bc, lc, .55);
      const hoofC = deer || boar || dragon ? 0x2a2420 : lc;
      const paw = bear || wolf || dragon;
      const hind = front ? 0 : 1;
      const rs = [
        { y: .1, rx: t * 1.5, rz: t * 1.7, c: bc }, { y: 0, rx: t * 1.4, rz: t * 1.6, c: pc },
        { y: -H * .3, rx: t * (hind ? 1.0 : 1.05), rz: t * (hind ? 1.15 : 1.1), cz: hind ? -t * .7 : 0, c: mid },
        { y: -H * .6, rx: t * .7, rz: t * .78, cz: hind ? -t * .3 : 0, c: lc },
        { y: -H * .9, rx: t * .75 * (paw ? 1.3 : 1), rz: t * .8 * (paw ? 1.3 : 1), cz: hind ? t * .15 : 0, c: lc },
        { y: -H * .965, rx: t * .85 * (paw ? 1.5 : 1), rz: t * (paw ? 1.9 : 1.05), cz: t * (paw ? .5 : .25), c: hoofC },
        { y: -H, rx: t * .8 * (paw ? 1.5 : 1), rz: t * (paw ? 1.9 : 1.05), cz: t * (paw ? .5 : .25), c: hoofC },
      ];
      return loft(rs, 8, false, true, 2);
    };
    g.legF = mkLeg(true); g.legB = mkLeg(false);
    g.cy0 = cy0;
    CACHE.set(key, g);
  }
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .93 });
  mat.userData.base = mat.color.clone(); tintTargets.push({ material: mat });
  const mk = (name, geo, parent) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = true; parent.add(m); return m; };
  const body = mk('body', g.body, root);
  const legs = [];
  for (const [x, z, front] of [[-1, 1, true], [1, 1, true], [-1, -1, false], [1, -1, false]]) {
    const piv = new THREE.Group(); piv.name = 'leg';
    piv.position.set(x * c.RX * (front ? .64 : .62), c.H, z * c.L * (front ? .58 : .6)); root.add(piv);
    mk('leg-mesh', front ? g.legF : g.legB, piv); legs.push(piv);
  }
  if (dragon) {
    for (const side of [-1, 1]) {
      const wg = new THREE.BufferGeometry();
      // ala de murciélago: brazo, dedos y membrana triangulada
      const pts = [[0, 0, .05], [side * .3, .22, 0], [side * .62, .36, -.12], [side * .6, .1, -.4], [side * .46, 0, -.55], [side * .3, .02, -.46], [side * .1, 0, -.3]];
      const pos = pts.flat(), col = [], idx = [];
      pts.forEach((_, i) => { _c.set(i < 3 ? shade(p.body, .8) : mix(p.body, p.ear, .45)); col.push(_c.r, _c.g, _c.b); });
      for (let i = 1; i < pts.length - 1; i++) idx.push(0, i, i + 1);
      wg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); wg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); wg.setIndex(idx); wg.computeVertexNormals();
      const wm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: THREE.DoubleSide });
      wm.userData.base = wm.color.clone(); tintTargets.push({ material: wm });
      const m = new THREE.Mesh(wg, wm); m.name = 'wing'; m.castShadow = true; m.position.set(side * c.RX * .6, g.cy0 + c.RY * .75, c.L * .3); m.rotation.z = side * .25;
      root.add(m);
    }
  }
  return { root, body, head: body, tail: body, legFL: legs[0], legFR: legs[1], legBL: legs[2], legBR: legs[3], tintTargets, kind: p.kind };
}
const neckBoost = t => Math.max(0, 1 - Math.abs(t - .15) * 5);

export function buildFish(p, root, tintTargets) {
  const key = 'fish' + p.body + p.fin;
  let g = CACHE.get(key);
  if (!g) {
    g = {};
    const bc = p.body, fc = p.fin, B = [];
    B.push(spine([R(-.3, .015, .03, 0, bc), R(-.22, .05, .09, 0, bc), R(-.02, .085, .15, .01, bc), R(.14, .075, .13, 0, shade(bc, 1.05)), R(.26, .04, .07, -.01, shade(bc, .9)), R(.34, .012, .02, -.01, shade(bc, .8))], 10, true, true, 2));
    for (const sd of [-1, 1]) {
      const eye = ball(.02, .022, .02, 0xf2f2ea, 6, 5); eye.translate(sd * .068, .04, .2); B.push(eye);
      const pu = ball(.012, .014, .014, 0x12161a, 5, 4); pu.translate(sd * .082, .04, .205); B.push(pu);
      const fin = ball(.01, .05, .07, fc, 6, 4); rot(fin, 0, 0, 0); fin.translate(sd * .08, -.05, .06); rot(fin, 0, sd * .4, sd * .5); B.push(fin);
    }
    const dorsal = ball(.008, .1, .14, fc, 6, 5); dorsal.translate(0, .17, -.03); rot(dorsal, -.3); B.push(dorsal);
    g.body = mergeGeometries(B); B.forEach(x => x.dispose());
    countershade(g.body, 0, .15, .45, .18);
    g.tail = mergeGeometries([ball(.01, .13, .13, fc, 8, 6).translate(0, 0, -.12), ball(.008, .06, .07, fc, 6, 4).translate(0, .02, -.04)]);
    CACHE.set(key, g);
  }
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .6 });
  mat.userData.base = mat.color.clone(); tintTargets.push({ material: mat });
  const body = new THREE.Mesh(g.body, mat); body.name = 'body'; body.position.set(0, 0, 0); root.add(body);
  const tail = new THREE.Group(); tail.name = 'tail'; tail.position.set(0, 0, -.3); root.add(tail);
  const tm = new THREE.Mesh(g.tail, mat); tm.name = 'tail-fin'; tm.position.z = 0; tail.add(tm);
  return { root, body, tail, tintTargets, kind: p.kind };
}
