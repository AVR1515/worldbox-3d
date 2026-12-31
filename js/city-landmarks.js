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
  human: { wall: 0xe3dcc8, trim: 0x514333, roof: 0xa85335, stone: 0x9a968d, accent: 0xb3402f, door: 0x5a4330, glass: 0x405c65 },
  elf: { wall: 0xefe9d2, trim: 0x8a7752, roof: 0x5f9a4a, stone: 0xb5aa90, accent: 0xe6d96a, door: 0x6e5a3a, glass: 0x6a9a92, leaf: [0x4f8a4a, 0x5f9a4a, 0x76ad55] },
  dwarf: { wall: 0x8c8982, trim: 0x2f2a25, roof: 0x4a4f57, stone: 0x6f6c66, accent: 0xe08a2c, door: 0x3b2f26, glass: 0xe08a2c },
  orc: { wall: 0x6a4e34, trim: 0x2f2217, roof: 0x7a3f2c, stone: 0x4d4034, accent: 0xb3302a, door: 0x2f2217, glass: 0x2a1c12, bone: 0xd8cdb2 },
};

const hash = (a, b, c) => { const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return n - Math.floor(n); };

function builder() {
  const parts = [];
  const tint = (g, color, amp = 0, cell = .2) => {
    g.deleteAttribute('uv');
    if (g.index) g = g.toNonIndexed();
    const c = new THREE.Color(color), data = [], P = g.attributes.position;
    // un tono por triángulo (sillares / tablones / manchas), con una ligera oscuridad hacia el suelo
    for (let i = 0; i < P.count; i += 3) {
      const cx = (P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, cy = (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, cz = (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3;
      const k = 1 + (hash(Math.floor(cx / cell), Math.floor(cy / cell), Math.floor(cz / cell)) - .5) * amp * 2;
      for (let j = 0; j < 3; j++) data.push(c.r * k, c.g * k, c.b * k);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(data, 3));
    g.computeVertexNormals();
    parts.push(g);
  };
  const seg = (len, cell) => Math.max(1, Math.round(len / cell));
  const api = {
    parts,
    // caja; amp > 0 la subdivide y la mota (piedra/revoco)
    box(x, y, z, w, h, d, color, ry = 0, amp = 0) {
      const cell = .22;
      const g = amp ? new THREE.BoxGeometry(w, h, d, seg(w, cell), seg(h, cell), seg(d, cell)) : new THREE.BoxGeometry(w, h, d);
      if (ry) g.rotateY(ry); g.translate(x, y, z); tint(g, color, amp);
    },
    stone(x, y, z, w, h, d, color) { api.box(x, y, z, w, h, d, color, 0, .16); },
    wall(x, y, z, w, h, d, color) { api.box(x, y, z, w, h, d, color, 0, .05); },
    cyl(x, y, z, rt, rb, h, sg, color, rx = 0, rz = 0, amp = 0) {
      const g = new THREE.CylinderGeometry(rt, rb, h, sg, amp ? seg(h, .22) : 1);
      if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); g.translate(x, y, z); tint(g, color, amp);
    },
    ico(x, y, z, r, color, sy = 1, detail = 0) { const g = new THREE.IcosahedronGeometry(r, detail); g.scale(1, sy, 1); g.translate(x, y, z); tint(g, color, .06, .3); },
    // tejado a dos aguas con bandas de tejas, cumbrera, aleros y frontones
    gable(x, y, z, w, d, rise, color, over = .14, strips = 6) {
      const hw = w / 2 + over, hd = d / 2 + over, pos = [], col = [], tmp = new THREE.Color();
      const tri = (a, b, c, k) => { tmp.set(color).multiplyScalar(k); for (const v of [a, b, c]) { pos.push(...v); col.push(tmp.r, tmp.g, tmp.b); } };
      for (const sg of [-1, 1]) for (let j = 0; j < strips; j++) {
        const t0 = j / strips, t1 = (j + 1) / strips, k = (j % 2 ? .88 : 1.06) * (.95 + hash(j, sg, x + z) * .1);
        const x0 = x + sg * hw * (1 - t0), y0 = y + rise * t0, x1 = x + sg * hw * (1 - t1), y1 = y + rise * t1;
        const A = [x0, y0, z - hd], B = [x0, y0, z + hd], C = [x1, y1, z + hd], D = [x1, y1, z - hd];
        if (sg > 0) { tri(A, C, B, k); tri(A, D, C, k); } else { tri(A, B, C, k); tri(A, C, D, k); }
      }
      tri([x - hw, y, z - hd], [x, y + rise, z - hd], [x + hw, y, z - hd], .72); tri([x - hw, y, z + hd], [x + hw, y, z + hd], [x, y + rise, z + hd], .72);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.computeVertexNormals(); parts.push(g);
      api.box(x, y + rise + .03, z, .12, .08, d + over * 2 + .06, 0x40342a);
    },
    // cono/cúpula de tejas por pisos superpuestos
    spire(x, y, z, r, h, sg, color, tiers = 4) {
      for (let i = 0; i < tiers; i++) {
        const t0 = i / tiers, t1 = (i + 1) / tiers;
        api.cyl(x, y + h * (t0 + t1) / 2, z, r * (1 - t1) * .98 + .01, r * (1 - t0) * (i ? 1.04 : 1.0) + .02, h / tiers, sg, i % 2 ? color : new THREE.Color(color).multiplyScalar(1.12).getHex());
      }
    },
    window(x, y, z, w, h, glass, trim, face = 'z', dir = 1) {
      const ry = face === 'x' ? Math.PI / 2 : 0, L = (lx, ly, lz, bw, bh, bd, c) => {
        const gx = x + (face === 'x' ? lz * dir : lx), gz = z + (face === 'x' ? lx : lz * dir);
        api.box(gx, ly + y, gz, bw, bh, bd, c, ry);
      };
      L(0, 0, 0, w, h, .06, glass); L(0, 0, .02 * 1, .035, h, .05, trim); L(0, 0, .02, w, .035, .05, trim);
      L(0, h / 2 + .03, .02, w + .12, .05, .06, trim); L(0, -h / 2 - .03, .04, w + .14, .05, .1, 0xb9ad94);
      for (const sx of [-1, 1]) L(sx * (w / 2 + .03), 0, .02, .05, h + .06, .06, trim);
    },
    // puerta con arco de medio punto, marco y tablones
    door(x, y, z, w, h, color, trim, face = 'z', dir = 1) {
      const ry = face === 'x' ? Math.PI / 2 : 0, P = (lx, ly, lz) => [x + (face === 'x' ? lz * dir : lx), y + ly, z + (face === 'x' ? lx : lz * dir)];
      let p = P(0, 0, 0); api.box(p[0], p[1], p[2], w, h - w / 2, .08, color, ry);
      const arc = new THREE.CylinderGeometry(w / 2, w / 2, .08, 9, 1, false, 0, Math.PI); arc.rotateX(Math.PI / 2); arc.rotateZ(Math.PI / 2); arc.rotateY(ry);
      p = P(0, h / 2 - w / 2, 0); arc.translate(p[0], p[1], p[2]); tint(arc, color, .04);
      for (const sx of [-1, 1]) { p = P(sx * (w / 2 + .04), -w / 4, .03); api.box(p[0], p[1], p[2], .07, h - w / 2 + w / 2, .09, trim, ry); }
      p = P(0, h / 2 + .06, .03); api.box(p[0], p[1], p[2], w + .2, .08, .1, trim, ry);
      p = P(w * .28, -.02, .06); api.box(p[0], p[1], p[2], .05, .05, .04, 0xc9a24a, ry);
    },
    barrel(x, y, z, s = 1) { api.cyl(x, y + .11 * s, z, .1 * s, .09 * s, .22 * s, 8, 0x7a5636); api.cyl(x, y + .11 * s, z, .102 * s, .102 * s, .02 * s, 8, 0x3a3a3a); },
    crate(x, y, z, s = 1, ry = 0) { api.box(x, y + .09 * s, z, .18 * s, .18 * s, .18 * s, 0x8a6a45, ry); },
    sack(x, y, z) { api.ico(x, y + .1, z, .11, 0xcdbf98, .9, 1); },
    lantern(x, y, z) { api.box(x, y, z, .07, .1, .07, 0x3a3a3a); api.box(x, y, z, .05, .07, .05, 0xffd27a); },
    flame(x, y, z, s = 1) { api.cyl(x, y + .14 * s, z, 0, .1 * s, .3 * s, 5, 0xf09a2c); api.cyl(x, y + .1 * s, z, 0, .06 * s, .18 * s, 5, 0xffd75a); },
    steps(x, y, z, w, n, face = 1) { for (let i = 0; i < n; i++) api.stone(x, y + .05 + i * .1, z + face * (n - i) * .13, w, .1, .15, 0xaaa394); },
  };
  return api;
}

const BUILDERS = {
  temple: {
    human(b, p) { // capilla con campanario, contrafuertes y rosetón
      b.stone(0, -.45, 0, 2.2, 1.1, 3.0, p.stone);
      b.stone(0, .8, .3, 1.7, 1.6, 2.1, p.wall); b.gable(0, 1.6, .3, 1.7, 2.1, .95, p.roof, .16, 7);
      for (const sx of [-1, 1]) for (const z of [-.4, .4, 1.1]) b.stone(sx * .93, .55, z, .2, 1.2, .24, p.stone);   // contrafuertes
      for (const sx of [-1, 1]) for (const z of [-.05, .75]) b.window(sx * .86, 1.0, z, .26, .62, p.glass, p.trim, 'x', sx);
      // campanario
      b.stone(0, 1.2, -1.05, .95, 2.4, .95, p.stone);
      b.box(0, 2.0, -1.05, 1.02, .07, 1.02, p.trim);
      for (const sx of [-1, 1]) { b.box(sx * .49, 2.5, -1.05, .05, .6, .5, 0x2a2a2a); b.box(0, 2.5, -1.05 + sx * .49, .5, .6, .05, 0x2a2a2a); }
      b.cyl(0, 2.52, -1.05, .1, .13, .24, 8, 0xc9a24a);                                                             // campana
      b.spire(0, 2.85, -1.05, .72, 1.05, 4, p.roof, 4);
      b.box(0, 3.95, -1.05, .07, .5, .07, p.trim); b.box(0, 4.0, -1.05, .3, .07, .07, p.trim);
      // fachada
      b.door(0, .55, 1.37, .52, 1.0, p.door, p.trim);
      b.cyl(0, 1.32, 1.37, .2, .2, .06, 10, 0x3f6a7a, Math.PI / 2); b.cyl(0, 1.32, 1.4, .24, .24, .04, 10, p.trim, Math.PI / 2);   // rosetón
      for (const sx of [-1, 1]) b.window(sx * .6, .95, 1.37, .2, .46, p.glass, p.trim);
      b.steps(0, -.1, 1.37, .9, 3, 1); b.lantern(.42, .95, 1.42); b.lantern(-.42, .95, 1.42);
    },
    elf(b, p) { // santuario-árbol con raíces, faroles y cristales
      b.stone(0, -.2, 0, 1.5, .5, 1.5, p.stone); b.cyl(0, -.2, 0, 1.5, 1.7, .5, 10, p.stone, 0, 0, .12);
      b.cyl(0, .2, 0, 1.15, 1.3, .2, 10, 0xc7bc9f, 0, 0, .08);
      b.cyl(0, 1.2, 0, .3, .5, 2.4, 8, p.trim, 0, 0, .14);
      for (let i = 0; i < 5; i++) { const a = i * 1.257 + .3; b.cyl(Math.cos(a) * .55, .25, Math.sin(a) * .55, .08, .2, .6, 5, p.trim, Math.sin(a) * .8, -Math.cos(a) * .8); }
      [[0, 3.0, 0, 1.2], [.7, 2.7, .3, .9], [-.7, 2.8, -.2, .95], [.1, 2.65, -.75, .85], [-.25, 2.6, .75, .85], [.2, 3.6, .1, .75]].forEach(([x, y, z, r], i) => b.ico(x, y, z, r, p.leaf[i % 3], .85, 1));
      for (let i = 0; i < 6; i++) { const a = i * 1.047; b.cyl(Math.cos(a) * .7, 2.1, Math.sin(a) * .7, .006, .006, .5, 4, 0xd8d2b4); b.lantern(Math.cos(a) * .7, 1.8, Math.sin(a) * .7); }
      for (let i = 0; i < 8; i++) { const a = i * .785; b.cyl(Math.cos(a) * 1.3, .38, Math.sin(a) * 1.3, 0, .1, .4, 5, p.accent); b.box(Math.cos(a) * 1.3, .1, Math.sin(a) * 1.3, .2, .14, .2, p.stone); }
    },
    dwarf(b, p) { // santuario-forja con horno, yunque y chimenea
      b.stone(0, -.4, 0, 2.6, 1.0, 2.7, p.stone);
      b.stone(0, .8, 0, 2.2, 1.6, 2.2, p.wall); b.box(0, 1.68, 0, 2.5, .14, 2.5, p.trim); b.stone(0, 1.82, 0, 2.3, .16, 2.3, p.stone);
      b.cyl(.6, 2.5, -.5, .34, .46, 1.9, 8, p.stone, 0, 0, .16); b.box(.6, 3.5, -.5, .72, .08, .72, p.trim); b.cyl(.6, 3.58, -.5, .2, .26, .1, 8, 0x2b2b2e);
      b.door(0, .62, 1.12, .8, 1.2, p.door, p.trim); b.box(0, 1.28, 1.16, .5, .26, .04, p.accent);
      for (const sx of [-.85, .85]) { b.window(sx, 1.0, 1.12, .3, .42, p.accent, p.trim); b.stone(sx, .3, 1.28, .3, .6, .3, p.stone); b.cyl(sx, .66, 1.28, .2, .12, .12, 8, 0x2b2b2e); b.flame(sx, .7, 1.28, .7); }
      for (let i = -4; i <= 4; i++) b.stone(i * .26, 2.05, 1.14, .16, .2, .16, p.stone);
      b.box(0, .25, 1.75, .55, .3, .8, 0x2b2b2e); b.box(0, .5, 1.75, .8, .15, .3, 0x3a3a3f); b.cyl(0, .5, 2.15, 0, .1, .22, 6, 0x3a3a3f, Math.PI / 2);   // yunque
      b.crate(-.95, -.1, 1.7, 1.3); b.barrel(1.0, -.1, 1.75, 1.2);
    },
    orc(b, p) { // tótems con caras, fogata y cráneos
      for (const [x, z, h] of [[0, 0, 3.0], [-1, .7, 2.3], [1, .6, 2.5]]) {
        b.cyl(x, h / 2 - .2, z, .16, .21, h, 7, p.trim, 0, 0, .12);
        b.ico(x, h - .05, z, .27, p.bone, 1, 1);
        for (const sx of [-1, 1]) { b.box(x + sx * .09, h - .02, z + .22, .07, .07, .03, 0x14100c); }
        b.box(x, h * .6, z + .18, .5, .6, .05, p.accent); b.box(x, h * .6 + .1, z + .21, .3, .1, .03, 0x14100c); b.box(x, h * .6 - .12, z + .21, .3, .08, .03, 0x14100c);
        b.box(x - .24, h + .18, z, .12, .3, .12, p.bone, .4); b.box(x + .24, h + .18, z, .12, .3, .12, p.bone, -.4);
        for (let i = 0; i < 3; i++) b.box(x, h * .3 + i * .22, z + .17, .36 - i * .06, .05, .05, p.bone);
      }
      b.cyl(0, .08, 1.3, .6, .7, .16, 9, p.stone, 0, 0, .14);
      for (let i = 0; i < 5; i++) { const a = i * 1.257; b.box(Math.cos(a) * .22, .3, 1.3 + Math.sin(a) * .22, .5, .08, .08, 0x5a4330, a); }
      b.flame(0, .3, 1.3, 1.5); b.ico(0, .3, 1.3, .2, 0xe08a2c, .6);
      for (const [x, z] of [[-1.4, 1.2], [1.4, 1.0]]) { b.cyl(x, .5, z, .035, .035, 1.0, 5, p.trim); b.flame(x, 1.0, z, .7); }
    },
  },
  mill: {
    human(b, p) { // molino de viento con aspas de celosía, balcón y sacos
      b.cyl(0, .12, 0, .95, 1.05, .25, 9, p.stone, 0, 0, .16);
      b.cyl(0, 1.0, 0, .55, .85, 1.8, 9, p.wall, 0, 0, .06);
      b.cyl(0, .45, 0, .66, .87, .1, 9, p.trim);
      b.cyl(0, 1.95, 0, .58, .6, .1, 9, p.trim);
      b.spire(0, 2.0, 0, .78, .95, 9, p.roof, 4);
      b.door(0, .38, .8, .38, .72, p.door, p.trim);
      b.window(0, 1.3, .62, .2, .32, p.glass, p.trim); b.window(0, 1.75, .56, .16, .26, p.glass, p.trim);
      b.cyl(0, 1.85, .95, .1, .1, .5, 6, p.trim, Math.PI / 2);                                  // eje
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + .4, ca = Math.cos(a), sa = Math.sin(a);
        // larguero
        const arm = new THREE.BoxGeometry(.07, 1.75, .06); arm.translate(0, .98, 0); arm.rotateZ(-a); arm.translate(0, 1.85, 1.05); b.parts.push(paintGeo(arm, p.trim));
        for (let k = 0; k < 5; k++) { const rib = new THREE.BoxGeometry(.5, .03, .05); rib.translate(.0, .3 + k * .3, 0); rib.rotateZ(-a); rib.translate(0, 1.85, 1.07); b.parts.push(paintGeo(rib, p.trim)); }
        const cloth = new THREE.BoxGeometry(.4, 1.3, .025); cloth.translate(.22, .95, 0); cloth.rotateZ(-a); cloth.translate(0, 1.85, 1.1); b.parts.push(paintGeo(cloth, i % 2 ? 0xe9e0c8 : 0xd9ceb0));
      }
      b.sack(-.55, -.02, .95); b.sack(-.7, -.02, .78); b.sack(-.45, .15, .88); b.barrel(.65, -.02, .85); b.steps(0, -.05, .85, .5, 2, 1);
    },
    elf(b, p) { // pabellón de hierbas con parterres y manojos colgantes
      b.stone(0, .05, 0, 1.5, .3, 1.5, p.stone); b.cyl(0, .05, 0, 1.45, 1.55, .3, 6, p.stone, 0, 0, .12);
      for (let i = 0; i < 6; i++) { const a = i * 1.047; b.cyl(Math.cos(a) * 1.1, 1.0, Math.sin(a) * 1.1, .07, .1, 1.7, 7, p.trim, 0, 0, .1); b.cyl(Math.cos(a) * 1.1, .26, Math.sin(a) * 1.1, .13, .13, .1, 7, p.stone); }
      b.spire(0, 1.8, 0, 1.75, .95, 6, p.roof, 4); b.cyl(0, 2.85, 0, 0, .1, .35, 5, p.accent);
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + .52; b.box(Math.cos(a) * 1.1, 1.55, Math.sin(a) * 1.1, .02, .28, .02, 0x6a8a3a); b.ico(Math.cos(a) * 1.1, 1.38, Math.sin(a) * 1.1, .1, [0xb07ad8, 0xe86a6a, 0xf0d060][i % 3], 1.2, 0); }
      for (let i = 0; i < 6; i++) { const a = i * 1.047 + .52, x = Math.cos(a) * .6, z = Math.sin(a) * .6; b.box(x, .3, z, .34, .2, .26, 0x6a4a2c, -a); b.ico(x, .45, z, .16, p.leaf[i % 3], .8, 1); b.ico(x + .05, .52, z, .07, [0xf0d060, 0xe86a6a, 0xf2f0e6][i % 3], 1); }
      b.cyl(0, .55, 0, .35, .45, .5, 8, p.trim, 0, 0, .1); b.ico(0, .9, 0, .3, p.leaf[2], .9, 1);
    },
    dwarf(b, p) { // castillete de mina con polea y vagoneta
      b.stone(0, -.3, 0, 2.3, .8, 2.1, p.stone);
      for (const sx of [-.8, .8]) { b.box(sx, 1.2, 0, .14, 2.4, .14, p.trim); b.box(sx * .9, 1.2, .35, .1, 2.3, .1, p.trim, 0); b.box(sx * .9, 1.2, -.35, .1, 2.3, .1, p.trim, 0); }
      b.box(0, 2.35, 0, 1.9, .16, .16, p.trim); b.box(0, 1.5, 0, 1.6, .1, .1, p.trim); b.box(0, .8, 0, 1.6, .1, .1, p.trim);
      b.cyl(0, 2.0, .12, .55, .55, .12, 12, p.trim, Math.PI / 2); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; b.box(0, 2.0, .12, 1.0, .06, .08, 0x1a1a1a, 0); const g = new THREE.BoxGeometry(1.0, .06, .06); g.rotateZ(a); g.translate(0, 2.0, .2); b.parts.push(paintGeo(g, 0x1a1a1a)); }
      b.cyl(0, 1.2, .2, .008, .008, 1.7, 4, 0x2a2a2a);
      b.stone(0, .1, 1.1, .8, .4, .6, 0x4a4f57); b.box(0, .38, 1.1, .62, .22, .46, 0x2b2b2e); b.ico(0, .52, 1.1, .3, p.accent, .6, 1);
      for (const sx of [-.3, .3]) b.box(sx, .0, 1.55, .06, .06, 1.1, 0x5a4330);
      for (let i = 0; i < 6; i++) b.box(0, .0, 1.1 + i * .18, .9, .05, .07, 0x5a4330);
      b.wall(0, .8, -.9, 1.4, 1.2, .7, p.wall); b.gable(0, 1.4, -.9, 1.4, .7, .45, p.roof, .12, 4);
      b.ico(.9, .12, -1.3, .28, p.stone, .8, 1); b.ico(1.1, .08, -1.1, .2, 0x4a4f57, .8, 1);
    },
    orc(b, p) { // tambor de guerra con cuerdas, antorchas y cráneos
      b.box(0, .15, 0, 2.3, .3, 2.3, p.trim, 0, .12);
      for (const [x, z] of [[-.95, -.95], [.95, -.95], [-.95, .95], [.95, .95]]) { b.cyl(x, .6, z, .08, .1, .7, 6, p.trim); b.flame(x, 1.0, z, .55); }
      b.cyl(0, 1.05, 0, .86, .86, .95, 12, p.wall, 0, 0, .1); b.cyl(0, 1.55, 0, .9, .9, .06, 12, 0xc9b58a); b.cyl(0, .6, 0, .9, .9, .05, 12, p.trim);
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; b.box(Math.cos(a) * .9, 1.05, Math.sin(a) * .9, .06, .95, .06, 0x3a2a1a, -a); }
      for (const a of [.6, 2.2, 3.8, 5.4]) b.box(Math.cos(a) * .9, 1.0, Math.sin(a) * .9, .1, .9, .1, p.accent, -a);
      for (const x of [-.35, .35]) b.box(x, 1.78, .2, .09, .5, .09, p.bone, x * 1.4);
      for (let i = 0; i < 3; i++) b.ico(Math.cos(i * 2.1) * 1.1, .42, Math.sin(i * 2.1) * 1.1 + 0, .1, p.bone, 1, 1);
    },
  },
  hall: {
    human(b, p) { // salón mayor entramado, con chimenea, postigos y estandartes
      b.stone(0, -.4, 0, 3.1, 1.0, 2.4, p.stone);
      b.wall(0, .95, 0, 2.7, 1.9, 2.0, p.wall);
      for (const y of [.12, 1.9]) b.box(0, y, 0, 2.78, .08, 2.08, p.trim);
      for (const x of [-1.35, -.45, .45, 1.35]) { b.box(x, .95, 1.02, .08, 1.9, .06, p.trim); b.box(x, .95, -1.02, .08, 1.9, .06, p.trim); }
      for (const x of [-.9, .9]) { const g = new THREE.BoxGeometry(.05, 1.0, .05); g.rotateZ(.7); g.translate(x, 1.4, 1.04); b.parts.push(paintGeo(g, p.trim)); }
      b.gable(0, 1.9, 0, 2.7, 2.0, 1.1, p.roof, .22, 8);
      b.door(0, .62, 1.04, .62, 1.14, p.door, p.trim);
      for (const x of [-.95, .95]) { b.window(x, 1.25, 1.04, .34, .46, p.glass, p.trim); for (const sx of [-1, 1]) b.box(x + sx * .27, 1.25, 1.07, .08, .44, .03, 0x6a4a3a); }
      for (const sx of [-1, 1]) for (const z of [-.55, .55]) b.window(sx * 1.35, 1.2, z, .3, .42, p.glass, p.trim, 'x', sx);
      for (const x of [-1.3, 1.3]) { b.box(x, 1.2, 1.5, .07, 2.4, .07, p.trim); b.box(x, 1.95, 1.55, .38, .55, .03, p.accent); b.box(x, 1.65, 1.56, .38, .06, .03, 0xc9a24a); }
      b.stone(1.0, 2.3, -.5, .3, 1.0, .34, p.stone); b.box(1.0, 2.84, -.5, .38, .06, .4, p.stone);
      b.steps(0, -.1, 1.05, 1.1, 3, 1); b.lantern(.5, 1.0, 1.1); b.lantern(-.5, 1.0, 1.1); b.barrel(-1.6, -.05, 1.0, 1.3); b.crate(-1.62, .0, 1.3, 1.1, .3);
    },
    elf(b, p) { // pabellón del concejo con columnas talladas y linternas
      b.stone(0, .05, 0, 2.0, .3, 2.0, p.stone); b.cyl(0, .05, 0, 2.0, 2.15, .3, 8, p.stone, 0, 0, .12); b.cyl(0, .26, 0, 1.8, 1.95, .12, 8, 0xc7bc9f);
      for (let i = 0; i < 8; i++) { const a = i * .785, x = Math.cos(a) * 1.55, z = Math.sin(a) * 1.55; b.cyl(x, 1.15, z, .09, .12, 1.9, 7, p.wall, 0, 0, .06); b.cyl(x, .35, z, .15, .15, .12, 7, p.stone); b.cyl(x, 2.1, z, .14, .1, .1, 7, p.trim); b.box(x, 1.7, z, .02, .02, .02, p.trim); b.lantern(Math.cos(a + .39) * 1.55, 1.75, Math.sin(a + .39) * 1.55); }
      b.spire(0, 2.15, 0, 2.35, 1.2, 8, p.roof, 5); b.cyl(0, 3.4, 0, 0, .35, .6, 6, p.accent);
      b.cyl(0, .5, 0, .5, .6, .5, 8, p.trim, 0, 0, .1); b.ico(0, .95, 0, .35, p.leaf[2], .9, 1);
      for (let i = 0; i < 4; i++) { const a = i * 1.571 + .785; b.stone(Math.cos(a) * .95, .5, Math.sin(a) * .95, .36, .26, .36, p.stone); b.ico(Math.cos(a) * .95, .7, Math.sin(a) * .95, .14, p.accent, .8, 1); }
    },
    dwarf(b, p) { // gran salón de piedra con almenas, portón y brasas
      b.stone(0, -.4, 0, 3.3, 1.0, 2.7, p.stone);
      b.stone(0, 1.0, 0, 2.9, 2.0, 2.3, p.wall);
      for (let i = -5; i <= 5; i++) { b.stone(i * .27, 2.28, 1.12, .17, .3, .17, p.stone); b.stone(i * .27, 2.28, -1.12, .17, .3, .17, p.stone); }
      for (let i = -4; i <= 4; i++) { b.stone(-1.42, 2.28, i * .24, .17, .3, .17, p.stone); b.stone(1.42, 2.28, i * .24, .17, .3, .17, p.stone); }
      b.stone(0, 2.1, 0, 3.0, .14, 2.4, p.stone);
      b.box(0, .72, 1.17, 1.1, 1.44, .08, p.door); for (let i = -2; i <= 2; i++) b.box(i * .2, .72, 1.22, .05, 1.4, .04, 0x1a1a1a); b.box(0, 1.1, 1.22, 1.1, .05, .04, 0x1a1a1a);
      b.box(0, 1.5, 1.2, 1.3, .22, .12, p.trim); b.box(0, 1.5, 1.27, .7, .12, .04, p.accent);
      for (const x of [-1.2, 1.2]) { b.window(x, 1.4, 1.17, .22, .5, p.accent, p.trim); b.cyl(x, .5, 1.5, .16, .22, .5, 7, p.stone, 0, 0, .1); b.cyl(x, .8, 1.5, .24, .14, .14, 8, 0x2b2b2e); b.flame(x, .84, 1.5, .8); }
      for (const x of [-.55, .55]) { b.box(x, 1.95, 1.3, .06, .9, .06, p.trim); b.box(x, 1.6, 1.34, .3, .5, .03, p.accent); }
      b.steps(0, -.1, 1.2, 1.3, 3, 1);
    },
    orc(b, p) { // casa larga de troncos, techo de pieles, astas y cráneos
      b.stone(0, -.3, 0, 3.5, .7, 1.9, p.stone);
      for (let i = 0; i < 8; i++) b.cyl(0, .12 + i * .19, .83, .1, .1, 3.2, 7, i % 2 ? p.wall : 0x5a4028, 0, Math.PI / 2, .1);
      b.box(0, .85, 0, 3.2, 1.6, 1.6, p.wall, 0, .06);
      for (const sz of [-1, 1]) for (let i = 0; i < 8; i++) b.cyl(0, .12 + i * .19, sz * .83, .1, .1, 3.2, 7, i % 2 ? p.wall : 0x5a4028, 0, Math.PI / 2, .1);
      b.gable(0, 1.55, 0, 3.2, 1.6, 1.3, p.roof, .28, 9);
      b.box(0, 2.9, 0, .5, .1, .5, 0x2a1a10); b.cyl(0, 3.0, 0, 0, .3, .3, 6, 0x6a6a6a);
      for (const x of [-1.7, 1.7]) { b.box(x, 2.3, 0, .1, .8, .1, p.bone, 0); b.box(x, 2.65, .16, .12, .3, .12, p.bone, .5); b.box(x, 2.65, -.16, .12, .3, .12, p.bone, -.5); }
      b.box(0, .55, .87, .76, 1.1, .08, p.door); b.box(0, 1.2, .88, 1.0, .5, .04, p.accent);
      for (const x of [-.3, 0, .3]) b.ico(x, 1.35, .95, .09, p.bone, 1, 1);
      for (const x of [-1.2, 1.2]) { b.cyl(x, .6, 1.2, .04, .04, 1.2, 5, p.trim); b.flame(x, 1.2, 1.2, .7); }
      b.barrel(1.4, -.05, 1.1, 1.3); b.crate(-1.4, -.05, 1.1, 1.3, .3);
    },
  },
};

// Aplica un color uniforme a una geometría suelta (aspas, travesaños inclinados).
function paintGeo(g, color) {
  g.deleteAttribute('uv'); if (g.index) g = g.toNonIndexed();
  const c = new THREE.Color(color), data = [];
  for (let i = 0; i < g.attributes.position.count; i++) data.push(c.r, c.g, c.b);
  g.setAttribute('color', new THREE.Float32BufferAttribute(data, 3)); g.computeVertexNormals(); return g;
}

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
