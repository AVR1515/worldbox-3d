import * as THREE from 'three';
import { mergeGeometries } from '../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';

// Edificios singulares de cada raza. Se reservan tres parcelas fijas junto a la plaza (col,row de cityPlots); como son
// puramente deterministas no añaden campos al guardado: una partida antigua que ya tenga casas en esas parcelas
// simplemente no dibuja el edificio.
export const LANDMARKS = [
  { kind: 'temple', col: 1, row: 0, minLevel: 1 },
  { kind: 'mill', col: -2, row: 0, minLevel: 2 },
  { kind: 'hall', col: 1, row: -2, minLevel: 3 },
];
export const isLandmarkPlot = (col, row) => LANDMARKS.some(l => l.col === col && l.row === row);

const PALETTE = {
  human: { wall: 0xe3dcc8, trim: 0x514333, roof: 0xa85335, stone: 0x9a968d, accent: 0xb3402f, door: 0x5a4330 },
  elf: { wall: 0xefe9d2, trim: 0x8a7752, roof: 0x5f9a4a, stone: 0xb5aa90, accent: 0xe6d96a, door: 0x6e5a3a, leaf: [0x4f8a4a, 0x5f9a4a, 0x76ad55] },
  dwarf: { wall: 0x8c8982, trim: 0x2f2a25, roof: 0x4a4f57, stone: 0x6f6c66, accent: 0xe08a2c, door: 0x3b2f26 },
  orc: { wall: 0x6a4e34, trim: 0x2f2217, roof: 0x7a3f2c, stone: 0x4d4034, accent: 0xb3302a, door: 0x2f2217, bone: 0xd8cdb2 },
};

function builder() {
  const parts = [];
  const add = (g, color) => {
    g.deleteAttribute('uv');
    if (g.index) g = g.toNonIndexed();
    const c = new THREE.Color(color), data = [];
    for (let i = 0; i < g.attributes.position.count; i++) data.push(c.r, c.g, c.b);
    g.setAttribute('color', new THREE.Float32BufferAttribute(data, 3));
    g.computeVertexNormals();
    parts.push(g);
  };
  return {
    parts,
    box: (x, y, z, w, h, d, color, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); add(g, color); },
    cyl: (x, y, z, rt, rb, h, seg, color, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z); add(g, color); },
    ico: (x, y, z, r, color, sy = 1) => { const g = new THREE.IcosahedronGeometry(r, 0); g.scale(1, sy, 1); g.translate(x, y, z); add(g, color); },
    gable: (x, y, z, w, d, rise, color, over = .14) => {
      const hw = w / 2 + over, hd = d / 2 + over, pos = [];
      const V = (a, b, c) => pos.push(...a, ...b, ...c);
      const L0 = [x - hw, y, z - hd], L1 = [x - hw, y, z + hd], R0 = [x + hw, y, z - hd], R1 = [x + hw, y, z + hd], T0 = [x, y + rise, z - hd], T1 = [x, y + rise, z + hd];
      V(L0, L1, T0); V(L1, T1, T0); V(R0, T0, R1); V(R1, T0, T1); V(L0, T0, R0); V(L1, R1, T1);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); add(g, color);
    },
  };
}

const BUILDERS = {
  temple: {
    human(b, p) { // capilla con campanario
      b.box(0, -.45, 0, 2.1, 1.1, 2.9, p.stone);
      b.box(0, .8, .3, 1.7, 1.6, 2.1, p.wall); b.gable(0, 1.6, .3, 1.7, 2.1, .95, p.roof);
      b.box(0, 1.2, -1.05, .9, 2.4, .9, p.stone); b.cyl(0, 2.85, -1.05, 0, .72, 1.0, 4, p.roof, 0, 0);
      b.box(0, 3.45, -1.05, .07, .5, .07, p.trim); b.box(0, 3.5, -1.05, .3, .07, .07, p.trim);
      b.box(0, .5, 1.37, .5, .9, .06, p.door); b.box(0, 1.05, 1.37, .28, .3, .05, p.accent);
      for (const x of [-.55, .55]) b.box(x, .95, 1.37, .2, .42, .05, 0x405c65);
    },
    elf(b, p) { // santuario-árbol
      b.cyl(0, -.2, 0, 1.5, 1.7, .5, 8, p.stone);
      b.cyl(0, 1.0, 0, .32, .5, 2.4, 7, p.trim);
      p.leaf.forEach((c, i) => b.ico(Math.cos(i * 2.1) * .55, 2.6 + i * .25, Math.sin(i * 2.1) * .55, 1.15 - i * .1, c, .85));
      for (let i = 0; i < 8; i++) b.box(Math.cos(i * .785) * 1.25, .12, Math.sin(i * .785) * 1.25, .22, .24, .22, p.accent);
    },
    dwarf(b, p) { // santuario-forja
      b.box(0, -.4, 0, 2.5, 1.0, 2.6, p.stone);
      b.box(0, .8, 0, 2.2, 1.6, 2.2, p.wall); b.box(0, 1.65, 0, 2.4, .12, 2.4, p.trim);
      b.cyl(.55, 2.4, -.4, .36, .46, 1.6, 8, p.stone); b.box(.55, 3.25, -.4, .9, .1, .9, p.trim);
      b.box(0, .6, 1.12, .8, 1.1, .06, p.door); b.box(0, .9, 1.16, .5, .35, .04, p.accent);
      for (const x of [-.8, .8]) b.box(x, 1.0, 1.12, .32, .4, .05, p.accent);
      b.box(0, .25, 1.7, .55, .3, .8, 0x2b2b2e); b.box(0, .5, 1.7, .8, .15, .3, 0x3a3a3f);
    },
    orc(b, p) { // tótems
      for (const [x, z, h] of [[0, 0, 3.0], [-1, .7, 2.3], [1, .6, 2.5]]) {
        b.cyl(x, h / 2 - .2, z, .16, .2, h, 6, p.trim);
        b.ico(x, h - .05, z, .26, p.bone); b.box(x, h * .6, z + .2, .5, .6, .05, p.accent);
        b.box(x - .24, h + .18, z, .12, .3, .12, p.bone, .4); b.box(x + .24, h + .18, z, .12, .3, .12, p.bone, -.4);
      }
      b.cyl(0, .08, 1.3, .55, .65, .16, 8, p.stone); b.ico(0, .32, 1.3, .3, 0xe08a2c, .8);
    },
  },
  mill: {
    human(b, p) { // molino de viento
      b.cyl(0, .8, 0, .55, .85, 1.8, 8, p.wall); b.cyl(0, 2.15, 0, 0, .75, 1.0, 8, p.roof);
      b.box(0, .4, .75, .4, .7, .06, p.door);
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .35; b.box(Math.sin(a) * .85, 1.85 + Math.cos(a) * .85, .95, .16, 1.7, .05, p.trim, 0); }
      b.box(0, 1.85, .95, 1.7, .16, .05, p.trim); b.cyl(0, 1.85, .88, .12, .12, .2, 6, p.trim, Math.PI / 2);
    },
    elf(b, p) { // pabellón de hierbas
      b.cyl(0, .05, 0, 1.45, 1.55, .3, 6, p.stone);
      for (let i = 0; i < 6; i++) b.cyl(Math.cos(i * 1.047) * 1.1, 1.0, Math.sin(i * 1.047) * 1.1, .08, .08, 1.7, 6, p.trim);
      b.cyl(0, 2.2, 0, 0, 1.7, .9, 6, p.roof);
      for (let i = 0; i < 5; i++) b.box(Math.cos(i * 1.26) * .5, .26, Math.sin(i * 1.26) * .5, .3, .3, .3, p.leaf[i % 3]);
    },
    dwarf(b, p) { // castillete de mina
      b.box(0, -.3, 0, 2.2, .8, 2.0, p.stone);
      for (const x of [-.8, .8]) b.box(x, 1.2, 0, .14, 2.4, .14, p.trim, 0);
      b.box(0, 2.35, 0, 1.8, .14, .14, p.trim); b.cyl(0, 2.0, .1, .55, .55, .12, 10, p.trim, Math.PI / 2);
      b.box(0, .12, 1.1, .8, .4, .6, 0x4a4f57); b.box(0, .4, 1.1, .6, .2, .45, 0x2b2b2e); b.ico(0, .5, 1.1, .3, p.accent, .6);
      b.box(0, .8, -.9, 1.4, 1.2, .7, p.wall); b.gable(0, 1.4, -.9, 1.4, .7, .45, p.roof);
    },
    orc(b, p) { // tambor de guerra
      b.box(0, .15, 0, 2.2, .3, 2.2, p.trim);
      for (const [x, z] of [[-.95, -.95], [.95, -.95], [-.95, .95], [.95, .95]]) b.box(x, .6, z, .14, .6, .14, p.trim);
      b.cyl(0, 1.05, 0, .85, .85, .95, 10, p.wall); b.cyl(0, 1.55, 0, .88, .88, .06, 10, 0xc9b58a);
      for (const a of [.6, 2.2, 3.8, 5.4]) b.box(Math.cos(a) * .9, 1.0, Math.sin(a) * .9, .1, .9, .1, p.accent, -a);
      for (const x of [-.35, .35]) b.box(x, 1.75, .2, .09, .5, .09, p.bone, x * 1.4);
    },
  },
  hall: {
    human(b, p) { // salón mayor
      b.box(0, -.4, 0, 3.0, 1.0, 2.3, p.stone);
      b.box(0, .95, 0, 2.7, 1.9, 2.0, p.wall);
      for (const y of [.15, 1.9]) b.box(0, y, 0, 2.76, .08, 2.06, p.trim);
      for (const x of [-1.35, -.45, .45, 1.35]) b.box(x, .95, 1.02, .08, 1.9, .06, p.trim);
      b.gable(0, 1.9, 0, 2.7, 2.0, 1.1, p.roof, .2);
      b.box(0, .6, 1.03, .6, 1.1, .06, p.door);
      for (const x of [-.9, .9]) { b.box(x, 1.2, 1.04, .34, .45, .05, 0x405c65); }
      for (const x of [-1.3, 1.3]) { b.box(x, 1.2, 1.5, .07, 2.4, .07, p.trim); b.box(x, 1.95, 1.55, .38, .55, .03, p.accent); }
      b.box(0, .06, 1.55, 1.1, .12, .5, p.stone);
    },
    elf(b, p) { // pabellón del concejo
      b.cyl(0, .05, 0, 2.0, 2.15, .3, 8, p.stone);
      for (let i = 0; i < 8; i++) b.cyl(Math.cos(i * .785) * 1.55, 1.15, Math.sin(i * .785) * 1.55, .1, .12, 1.9, 6, p.wall);
      b.cyl(0, 2.45, 0, .0, 2.3, 1.2, 8, p.roof); b.cyl(0, 3.2, 0, 0, .35, .5, 6, p.accent);
      b.cyl(0, .5, 0, .5, .6, .5, 8, p.trim); b.ico(0, .95, 0, .35, p.leaf[2], .9);
    },
    dwarf(b, p) { // gran salón de piedra
      b.box(0, -.4, 0, 3.2, 1.0, 2.6, p.stone);
      b.box(0, 1.0, 0, 2.9, 2.0, 2.3, p.wall);
      for (let i = -5; i <= 5; i++) b.box(i * .27, 2.2, 1.12, .17, .3, .17, p.trim);
      for (let i = -5; i <= 5; i++) b.box(i * .27, 2.2, -1.12, .17, .3, .17, p.trim);
      b.box(0, 2.05, 0, 3.0, .12, 2.4, p.stone); b.box(0, .7, 1.17, 1.0, 1.4, .07, p.door);
      b.box(0, 1.0, 1.2, .7, .15, .05, p.accent);
      for (const x of [-1.2, 1.2]) { b.cyl(x, .5, 1.5, .16, .22, .5, 6, p.stone); b.ico(x, .88, 1.5, .2, p.accent, .8); }
    },
    orc(b, p) { // casa larga
      b.box(0, -.3, 0, 3.4, .7, 1.8, p.stone);
      b.box(0, .8, 0, 3.2, 1.5, 1.6, p.wall);
      for (let i = -6; i <= 6; i++) b.box(i * .25, .8, .83, .1, 1.5, .05, p.trim);
      b.gable(0, 1.55, 0, 3.2, 1.6, 1.3, p.roof, .25);
      for (const x of [-1.7, 1.7]) { b.box(x, 2.3, 0, .1, .8, .1, p.bone, 0); b.box(x, 2.65, .16, .12, .3, .12, p.bone, .5); b.box(x, 2.65, -.16, .12, .3, .12, p.bone, -.5); }
      b.box(0, .55, .84, .7, 1.0, .06, p.door); b.box(0, 1.2, .86, .9, .5, .03, p.accent);
    },
  },
};

const _cache = new Map();
export function landmarkGeometry(kind, race) {
  const style = PALETTE[race] ? race : 'human';
  const key = `${kind}:${style}`;
  if (_cache.has(key)) return _cache.get(key);
  const b = builder();
  BUILDERS[kind][style](b, PALETTE[style]);
  const geometry = mergeGeometries(b.parts);
  for (const part of b.parts) part.dispose();
  _cache.set(key, geometry);
  return geometry;
}
