import * as THREE from 'three';
import { LANDMARKS, landmarkGeometry } from './city-landmarks.js';
import { mergeGeometries } from '../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';

export const CITY_BLOCK = 3.6;
const _jh = (a, b, k) => { const v = Math.sin(a * 127.1 + b * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
// Ruido de valor suave (retícula entera + interpolación): deformación de baja frecuencia del plano de la ciudad.
function _vnoise(x, z, k) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = _jh(ix, iz, k), b = _jh(ix + 1, iz, k), c = _jh(ix, iz + 1, k), d = _jh(ix + 1, iz + 1, k);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// Deformación orgánica del plano: las manzanas se curvan suavemente (calles y casas usan la MISMA, así siguen alineadas).
export function organicWarp(x, z) {
  return [(_vnoise(x * .105, z * .105, 21) - .5) * 1.7, (_vnoise(x * .105 + 7.3, z * .105 - 3.1, 22) - .5) * 1.7];
}

// Estilos por raza: proporciones, paleta y tejado propios. «human» es el original (no cambiar: las partidas guardadas lo usan).
export const HOUSE_STYLES = {
  human: { w: [1.4, 1.25], d: 1.15, tall: 1.38, low: .95, pitch: .58, base: 0x898579, plaster: [0xe6dab8, 0xd8c5a2, 0xe1d9c9], timber: 0x514333,
    roof: [0xa85335, 0x597689, 0x8d6245, 0xb88543, 0x6a737d, 0x985747], chim: 1, window: 0x344e53 },
  elf: { w: [1.1, 1.0], d: 1.0, tall: 1.62, low: 1.15, pitch: .95, base: 0x8a7a58, plaster: [0xefe9d2, 0xe4dcbc, 0xdfe6c9], timber: 0x8a7752,
    roof: [0x5f9a4a, 0x4f8a5c, 0x7aa84c, 0x3f7f6a, 0x6aa07a, 0x8fb05a], chim: .7, window: 0x7fa88a },
  dwarf: { w: [1.55, 1.4], d: 1.3, tall: 1.0, low: .78, pitch: .36, base: 0x6f6c66, plaster: [0x9a968d, 0x86837b, 0xa5a198], timber: 0x2f2a25,
    roof: [0x4a4f57, 0x5a4a44, 0x3f4650, 0x594f4a, 0x4b5359, 0x6a5a52], chim: 1.5, window: 0xd9a441 },
  orc: { w: [1.35, 1.2], d: 1.2, tall: 1.2, low: .9, pitch: 1.05, base: 0x4d4034, plaster: [0x7a5a3c, 0x6a4e34, 0x85633f], timber: 0x2f2217,
    roof: [0x7a3f2c, 0x5b4a3a, 0x8a4a2a, 0x6a3a30, 0x4f4234, 0x7d5336], chim: .8, window: 0xc4562a, spikes: true },
};

export function createTownhouse(variant, style = 'human') {
  const st = HOUSE_STYLES[style] || HOUSE_STYLES.human;
  const pieces = [];
  const colorize = (g, color) => {
    g.deleteAttribute('uv');
    const c = new THREE.Color(color), data = [];
    for (let i = 0; i < g.attributes.position.count; i++) data.push(c.r, c.g, c.b);
    g.setAttribute('color', new THREE.Float32BufferAttribute(data, 3));
    pieces.push(g);
  };
  const box = (x, y, z, w, h, d, color) => colorize(new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z), color);
  const hash = (a, b, c) => { const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return n - Math.floor(n); };
  // Caja subdividida con color moteado por posición (revoco desigual, sillares): rompe las caras lisas.
  const noisyBox = (x, y, z, w, h, d, color, amp, cell = .16) => {
    const g = new THREE.BoxGeometry(w, h, d, Math.max(1, Math.round(w / cell)), Math.max(1, Math.round(h / cell)), Math.max(1, Math.round(d / cell))).toNonIndexed().translate(x, y, z);
    g.deleteAttribute('uv');
    const c = new THREE.Color(color), data = [], P = g.attributes.position;
    for (let i = 0; i < P.count; i += 3) {
      // un mismo tono por triángulo: sillares/manchas de revoco con aspecto de cantería
      const cx = (P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, cy = (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, cz = (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3;
      const k = 1 + (hash(Math.floor(cx / cell), Math.floor(cy / cell), Math.floor(cz / cell)) - .5) * amp * 2;
      for (let j = 0; j < 3; j++) data.push(c.r * k, c.g * k, c.b * k);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(data, 3));
    pieces.push(g);
  };
  const cyl = (x, y, z, r0, r1, h, color, seg = 8) => colorize(new THREE.CylinderGeometry(r1, r0, h, seg).toNonIndexed().translate(x, y, z), color);
  const tall = variant % 3 !== 0, height = tall ? st.tall : st.low;
  const width = variant % 2 ? st.w[1] : st.w[0], depth = st.d;
  const timber = st.timber, plaster = st.plaster[variant % 3];
  const roof = st.roof[variant];
  // Cimiento de piedra que baja bajo el suelo: en una ladera rellena el hueco y la casa nunca queda en el aire.
  noisyBox(0, -.36, 0, width + .1, 1.08, depth + .1, st.base, .2, .2);
  noisyBox(0, height / 2 + .12, 0, width, height, depth, plaster, .045, .2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(sx * (width / 2 + .02), .22, sz * (depth / 2 + .02), .1, .4, .1, st.base); // sillares de esquina
  for (const x of [-width / 2, 0, width / 2]) {
    for (const z of [-depth / 2 - .015, depth / 2 + .015]) box(x, height / 2 + .12, z, .065, height, .055, timber);
  }
  for (const y of [.22, height + .1, ...(tall ? [.83] : [])]) {
    box(0, y, 0, width + .06, .07, depth + .06, timber);
  }
  for (const z of [-depth / 2 - .04, depth / 2 + .04]) {
    for (const x of [-width * .29, width * .29]) {
      box(x, .57, z, .25, .3, .035, st.window);
      box(x, .57, z + Math.sign(z) * .02, .025, .3, .02, 0xc8b687);
      box(x, .57, z + Math.sign(z) * .02, .25, .022, .02, 0xc8b687); // travesaño
      const fz = z + Math.sign(z) * .018;
      box(x, .735, fz, .29, .03, .03, timber); box(x, .4, fz + Math.sign(z) * .02, .3, .035, .07, 0xb9ad94); // dintel y alféizar
      for (const fx of [-.135, .135]) box(x + fx, .57, fz, .03, .33, .03, timber);
      if (tall) {
        box(x, 1.12, z, .24, .25, .035, st.window);
        box(x, 1.12, z + Math.sign(z) * .02, .024, .25, .02, 0xc8b687);
        box(x, 1.26, fz, .28, .03, .03, timber); box(x, .99, fz + Math.sign(z) * .02, .29, .03, .06, 0xb9ad94);
      }
      if (z > 0 && variant % 2 === 0) { // jardinera con flores bajo la ventana
        box(x, .35, z + .07, .27, .06, .075, 0x6a4a2c);
        for (let q = -1; q <= 1; q++) box(x + q * .085, .4, z + .07, .055, .05, .055, [0xd85a6a, 0xf0d060, 0xf2f0e6][(q + 1 + variant) % 3]);
      }
    }
  }
  box(0, .38, depth / 2 + .055, .26, .52, .06, 0x745235);
  for (const px of [-.065, 0, .065]) box(px, .38, depth / 2 + .088, .012, .5, .012, 0x4f3623); // tablones
  for (const px of [-.15, .15]) box(px, .39, depth / 2 + .07, .04, .56, .05, timber);          // jambas
  box(0, .67, depth / 2 + .07, .34, .05, .05, timber);                                          // dintel
  box(.08, .36, depth / 2 + .095, .03, .03, .02, 0xc9a24a);                                      // aldaba
  box(.2, .6, depth / 2 + .09, .07, .1, .07, 0x3a3a3a); box(.2, .6, depth / 2 + .09, .045, .075, .075, 0xffd27a); // farol
  box(0, .07, depth / 2 + .17, .5, .12, .28, 0xaaa394);
  const w = width / 2 + .13, d = depth / 2 + .14, y = height + .12, top = y + st.pitch;
  // Tejado a dos aguas con tejas en bandas (dos tonos alternos), aleros y cumbrera, en lugar de un prisma liso.
  {
    const pos = [], col = [];
    const roofC = new THREE.Color(roof), tmp = new THREE.Color();
    const tri = (a, b, c, color) => { for (const v of [a, b, c]) { pos.push(...v); col.push(color.r, color.g, color.b); } };
    const STRIPS = 9;
    for (const sign of [-1, 1]) {
      for (let j = 0; j < STRIPS; j++) {
        const t0 = j / STRIPS, t1 = (j + 1) / STRIPS;
        const x0 = sign * w * (1 - t0), y0 = y + (top - y) * t0, x1 = sign * w * (1 - t1), y1 = y + (top - y) * t1;
        tmp.copy(roofC).multiplyScalar((j % 2 ? .88 : 1.06) * (.96 + hash(j, sign, variant) * .1));
        const A = [x0, y0, -d], B = [x0, y0, d], C = [x1, y1, d], D = [x1, y1, -d];
        if (sign > 0) { tri(A, C, B, tmp); tri(A, D, C, tmp); } else { tri(A, B, C, tmp); tri(A, C, D, tmp); }
      }
    }
    tmp.copy(roofC).multiplyScalar(.78);
    tri([-w, y, -d], [0, top, -d], [w, y, -d], tmp); tri([-w, y, d], [w, y, d], [0, top, d], tmp);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    pieces.push(g);
    box(0, top + .03, 0, .11, .07, d * 2 + .06, timber); // cumbrera
    for (const sign of [-1, 1]) box(sign * w, y - .02, 0, .05, .08, d * 2 + .02, timber); // fascia del alero
  }
  // Porche sobre la puerta
  box(0, .78, depth / 2 + .2, .66, .05, .38, roof);
  for (const x of [-.27, .27]) box(x, .39, depth / 2 + .34, .05, .78, .05, timber);
  // Postigos junto a cada ventana
  const shutter = new THREE.Color(st.plaster[0]).multiplyScalar(.55).getHex();
  for (const z of [-depth / 2 - .06, depth / 2 + .06]) for (const x of [-width * .29, width * .29]) for (const dx of [-.17, .17]) {
    box(x + dx, .57, z, .06, .28, .03, shutter);
    if (tall) box(x + dx, 1.12, z, .06, .24, .03, shutter);
  }
  // Ala lateral más baja (variantes 2 y 5): la casa deja de ser una caja y gana silueta en L
  if (variant % 3 === 2) {
    const wh = height * .62, ww = .8, wd = depth * .78, wx = width / 2 + ww / 2 - .06;
    box(wx, -.2, .1, ww + .06, .9, wd + .06, st.base);
    box(wx, wh / 2 + .12, .1, ww, wh, wd, plaster);
    box(wx, wh + .15, .1, ww + .2, .07, wd + .2, timber);
    box(wx, wh + .27, .1, ww + .1, .17, wd + .1, roof);
    box(wx, wh + .4, .1, ww - .25, .1, wd - .1, roof);
    box(wx + .01, .5, .1 + wd / 2 + .02, .2, .26, .03, st.window);
  }
  if (tall && st.pitch > .45) { // buhardilla en la vertiente derecha (mira hacia +x)
    const dx0 = width * .22, dz0 = depth * .24, ry = y + (top - y) * (1 - dx0 / w) + .02;
    box(dx0, ry + .12, dz0, .22, .26, .3, plaster);
    box(dx0 + .113, ry + .12, dz0, .02, .15, .17, st.window); box(dx0 + .118, ry + .12, dz0, .015, .15, .02, 0xc8b687);
    box(dx0 + .02, ry + .27, dz0, .3, .05, .4, roof); box(dx0 + .02, ry + .31, dz0, .17, .05, .34, roof); box(dx0 + .02, ry + .345, dz0, .03, .03, .36, timber);
  }
  if (variant % 3 !== 1) { // barril y pila de leña junto a la fachada
    cyl(width / 2 - .08, .1, depth / 2 + .26, .09, .08, .22, 0x7a5636, 9);
    box(width / 2 - .08, .21, depth / 2 + .26, .2, .02, .02, 0x3a3a3a); box(width / 2 - .08, .07, depth / 2 + .26, .2, .02, .02, 0x3a3a3a);
  } else {
    const log = (lx, ly, color) => colorize(new THREE.CylinderGeometry(.045, .045, .3, 6).rotateZ(Math.PI / 2).toNonIndexed().translate(lx, ly, depth / 2 + .26), color);
    for (let q = 0; q < 3; q++) log(-width / 2 + .2 + q * .09, .045, q % 2 ? 0x8a6a45 : 0x7a5a38);
    for (let q = 0; q < 2; q++) log(-width / 2 + .245 + q * .09, .13, 0x84623f);
  }
  const cw = .16 * st.chim, ch = st.pitch - .02;
  box(width * .27, top - .04 - (.58 - st.pitch) * .3, -.23, cw, ch, .19 * st.chim, 0x908b7d);
  box(width * .27, top - .04 - (.58 - st.pitch) * .3 + ch / 2 + .03, -.23, cw + .05, .065, .24 * st.chim, 0xb0a694);
  if (st.spikes) { // colmillos/cuernos en los extremos de la cumbrera
    for (const z of [-d + .05, d - .05]) box(0, top + .12, z, .07, .3, .07, 0xd8cdb2);
  }
  const geometry = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  return geometry;
}

// Posición (con la deformación orgánica) de una parcela concreta de la retícula.
export function plotAt(s, col, row) {
  const dx = (col + .5) * CITY_BLOCK, dz = (row + .5) * CITY_BLOCK;
  const [wx, wz] = organicWarp(s.x + dx, s.z + dz), inner = Math.max(0, Math.min(1, Math.hypot(dx, dz) / 6));
  return { x: s.x + dx + wx * inner, z: s.z + dz + wz * inner };
}

// Stable plots: growth fills the centre first without moving existing residents.
export function cityPlots(s, radius) {
  const plots = [];
  const n = Math.ceil(radius / CITY_BLOCK);
  for (let row = -n; row < n; row++) for (let col = -n; col < n; col++) {
    const dx = (col + 0.5) * CITY_BLOCK, dz = (row + 0.5) * CITY_BLOCK;
    const boundary = radius + (radius < 9 ? 2.2 : 1.2);
    if (Math.hypot(Math.abs(dx) + CITY_BLOCK / 2, Math.abs(dz) + CITY_BLOCK / 2) > boundary) continue;
    // La puerta mira a la avenida central más cercana: en los flancos este/oeste, hacia el eje N-S; en el resto, hacia el E-O.
    const rotationY = Math.abs(dx) > Math.abs(dz) * 1.6 ? (dx > 0 ? -Math.PI / 2 : Math.PI / 2) : (dz > 0 ? Math.PI : 0);
    const [wx, wz] = organicWarp(s.x + dx, s.z + dz), inner = Math.max(0, Math.min(1, Math.hypot(dx, dz) / 6));
    plots.push({ x: s.x + dx + wx * inner, z: s.z + dz + wz * inner, col, row, rotationY });
  }
  return plots.sort((a, b) => Math.hypot(a.col + .5, a.row + .5) - Math.hypot(b.col + .5, b.row + .5) || a.row - b.row || a.col - b.col);
}

// Fill the blocks between each occupied plot and the civic centre. This produces one
// connected, hole-free footprint, including older saves whose houses weren't on a grid.
export function cityBoundary(s) {
  const cells = new Set();
  const occupy = (col, row) => cells.add(`${col},${row}`);
  for (const h of [...s.houses, ...(s.farms || [])]) {
    const col = Math.floor((h.x - s.x) / CITY_BLOCK), row = Math.floor((h.z - s.z) / CITY_BLOCK);
    for (let z = Math.min(-1, row); z <= Math.max(0, row); z++) {
      for (let x = Math.min(-1, col); x <= Math.max(0, col); x++) occupy(x, z);
    }
  }
  if (!cells.size) for (const x of [-1, 0]) for (const z of [-1, 0]) occupy(x, z);
  const edges = new Map();
  for (const cell of cells) {
    const [x, z] = cell.split(',').map(Number);
    for (const [a, b, neighbor] of [
      [[x,z], [x+1,z], [x,z-1]], [[x+1,z], [x+1,z+1], [x+1,z]],
      [[x+1,z+1], [x,z+1], [x,z+1]], [[x,z+1], [x,z], [x-1,z]],
    ]) if (!cells.has(neighbor.join(','))) edges.set(a.join(','), b);
  }
  const start = edges.keys().next().value, points = [];
  let cursor = start;
  do {
    points.push(cursor.split(',').map(Number));
    cursor = edges.get(cursor).join(',');
  } while (cursor !== start);
  // Drop collinear vertices, then offset beyond the outer street edge.
  const corners = points.filter((p, i) => {
    const a = points[(i + points.length - 1) % points.length], b = points[(i + 1) % points.length];
    return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]);
  });
  const normal = (a, b) => { const length = Math.hypot(b[0]-a[0], b[1]-a[1]); return [(b[1]-a[1])/length, -(b[0]-a[0])/length]; };
  const polygon = corners.map((p, i) => {
    const n1 = normal(corners[(i + corners.length - 1) % corners.length], p), n2 = normal(p, corners[(i + 1) % corners.length]);
    return [s.x + p[0] * CITY_BLOCK + (n1[0] + n2[0]) * .7, s.z + p[1] * CITY_BLOCK + (n1[1] + n2[1]) * .7];
  });
  // Muralla orgánica: cada esquina se desplaza hacia fuera (nunca hacia las casas) y un poco a lo largo del muro.
  // Las esquinas de los tramos con puerta no se mueven, así las entradas siguen alineadas con las avenidas.
  const rawSegments = polygon.map((a, i) => ({ a, b: polygon[(i + 1) % polygon.length] }));
  const gateEdges = new Set();
  const draftGates = [[0,-1],[0,1],[1,-1],[1,1]].map(([axis, side]) => {
    const edge = rawSegments.map((e, index) => ({ ...e, index })).filter(e => e.a[axis] === e.b[axis] && (e.a[axis] - [s.x, s.z][axis]) * side > 0 && Math.min(e.a[1-axis], e.b[1-axis]) <= [s.x, s.z][1-axis] && Math.max(e.a[1-axis], e.b[1-axis]) >= [s.x, s.z][1-axis]).sort((a, b) => (b.a[axis] - a.a[axis]) * side)[0];
    return edge?.index;
  });
  for (const i of draftGates) if (i != null) { gateEdges.add(i); gateEdges.add((i + 1) % polygon.length); }
  const wobbled = polygon.map((p, i) => {
    if (gateEdges.has(i)) return p;
    const n1 = normal(corners[(i + corners.length - 1) % corners.length], corners[i]), n2 = normal(corners[i], corners[(i + 1) % corners.length]);
    const out = (_jh(Math.round(p[0] * 10), Math.round(p[1] * 10), 7)) * 1.1, along = (_jh(Math.round(p[0] * 10), Math.round(p[1] * 10), 8) - .5) * .8;
    return [p[0] + (n1[0] + n2[0]) * .5 * out - (n1[1] + n2[1]) * .5 * along, p[1] + (n1[1] + n2[1]) * .5 * out + (n1[0] + n2[0]) * .5 * along];
  });
  const segments = wobbled.map((a, i) => ({ a, b: wobbled[(i + 1) % wobbled.length] }));
  // Four entrances at the ends of the central avenues, following the stepped boundary.
  const centre = [s.x, s.z];
  const gates = [[0,-1,'west'],[0,1,'east'],[1,-1,'north'],[1,1,'south']].map(([axis,side,direction]) => {
    const cross = 1-axis;
    const candidates = segments.map((edge, index) => ({ ...edge, index })).filter(e => e.a[axis] === e.b[axis] && (e.a[axis] - centre[axis]) * side > 0 && Math.min(e.a[cross], e.b[cross]) <= centre[cross] && Math.max(e.a[cross], e.b[cross]) >= centre[cross]);
    const edge = candidates.sort((a, b) => (b.a[axis] - a.a[axis]) * side)[0];
    const position = [...centre];
    position[axis] = edge.a[axis];
    position[cross] = Math.max(Math.min(edge.a[cross], edge.b[cross]) + 1, Math.min(Math.max(edge.a[cross], edge.b[cross]) - 1, centre[cross]));
    return { x: position[0], z: position[1], edge: edge.index, side, axis, direction };
  });
  return { polygon: wobbled, segments, gates };
}

// Alturas del terreno bajo una pieza de muralla (a lo largo de su longitud): la pieza se apoya en la más alta y un cimiento
// de piedra rellena hasta la más baja, así la muralla nunca queda en el aire sobre un risco.
export function wallSpanHeights(world, piece) {
  const dx = -Math.cos(piece.rotationY), dz = Math.sin(piece.rotationY), half = piece.width / 2;
  let top = -Infinity, bottom = Infinity;
  for (const t of [-half, -half / 2, 0, half / 2, half]) {
    for (const side of [-.2, .2]) {
      const h = world.heightAtWorld(piece.x + dx * t - dz * side, piece.z + dz * t + dx * side);
      if (h > top) top = h; if (h < bottom) bottom = h;
    }
  }
  return { top, bottom };
}
export const WALL_FOOT_COLOR = { human: 0x6e695f, elf: 0xb5aa90, dwarf: 0x4d5056, orc: 0x6b4a32 };

export function cityWallPieces(s) {
  const { segments, gates } = cityBoundary(s), pieces = [];
  segments.forEach(({ a, b }, edge) => {
    const length = Math.hypot(b[0]-a[0], b[1]-a[1]);
    const dx = (b[0]-a[0])/length, dz = (b[1]-a[1])/length;
    const gate = gates.find(g => g.edge === edge);
    const gateAt = gate ? Math.hypot(gate.x-a[0], gate.z-a[1]) : null;
    const spans = gate ? [[0, gateAt-.85, false], [gateAt-.85, gateAt+.85, true], [gateAt+.85, length, false]] : [[0, length, false]];
    for (const [from, to, isGate] of spans) {
      const count = isGate ? 1 : Math.ceil((to-from)/1.2);
      for (let i = 0; i < count; i++) {
        const width = (to-from)/count, t = from + (i+.5)*width;
        pieces.push({ x: a[0]+dx*t, z: a[1]+dz*t, rotationY: Math.atan2(dz, -dx), width: width + .04, isGate });
      }
    }
  });
  return pieces;
}

// Ruido determinista por esquina de manzana: las calles no caen en una cuadrícula perfecta. El mismo
// nodo da el mismo desplazamiento en todas las calles que lo comparten, así los cruces siguen unidos.
export function streetNode(s, col, row) {
  if (!col && !row) return [s.x, s.z]; // el centro cívico no se mueve
  const bx = s.x + col * CITY_BLOCK, bz = s.z + row * CITY_BLOCK;
  const [wx, wz] = organicWarp(bx, bz), inner = Math.max(0, Math.min(1, Math.hypot(col, row) * CITY_BLOCK / 6));
  return [bx + wx * inner + (_jh(col, row, 1) - .5) * .9, bz + wz * inner + (_jh(col, row, 2) - .5) * .9];
}
// Tramo curvo entre dos nodos: un punto intermedio desplazado de lado y otro más suave, para que no sea una recta.
function streetPath(a, b, ka, kb) {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1, nx = -dz / len, nz = dx / len;
  const lo = ka < kb ? ka : kb, hi = ka < kb ? kb : ka;
  const w = (_jh(lo, hi, 3) - .5) * .8;
  return [a, [a[0] + dx * .5 + nx * w, a[1] + dz * .5 + nz * w], b];
}
export function cityStreets(s) {
  const edges = new Map();
  const add = (x, z, xx, zz) => {
    const a = [x, z], b = [xx, zz];
    const key = [a.join(','), b.join(',')].sort().join('|');
    // Los tramos principales sobre el eje (calles centrales) se mantienen rectos y anchos; el resto serpentea.
    const mainAxis = (z === 0 && zz === 0) || (x === 0 && xx === 0);
    const pa = streetNode(s, x, z), pb = streetNode(s, xx, zz);
    edges.set(key, mainAxis ? [pa, pb] : streetPath(pa, pb, x * 31 + z * 17, xx * 31 + zz * 17));
  };
  for (const h of [...s.houses, ...(s.farms || [])]) {
    if (!h.gridPlot) continue;
    const col = Math.round((h.x - s.x) / CITY_BLOCK - .5);
    const row = Math.round((h.z - s.z) / CITY_BLOCK - .5);
    // Solo la calle de la fachada (la que mira al eje central); el resto de la manzana no se asfalta.
    if (row >= 0) add(col, row, col + 1, row); else add(col, row + 1, col + 1, row + 1);
    // Spine connections remain connected even when terrain rejects an intervening plot.
    for (let x = Math.min(0, col); x < Math.max(0, col); x++) add(x, 0, x + 1, 0);
    for (let z = Math.min(0, row); z < Math.max(0, row); z++) add(col, z, col, z + 1);
  }
  if (s.houses.some(h => h.gridPlot)) {
    for (const gate of cityBoundary(s).gates) {
      const blocks = Math.round((Math.abs(gate.axis === 0 ? gate.x-s.x : gate.z-s.z)-.7)/CITY_BLOCK);
      for (let i = 0; i < blocks; i++) {
        if (gate.axis === 0) add(gate.side*i, 0, gate.side*(i+1), 0);
        else add(0, gate.side*i, 0, gate.side*(i+1));
      }
      const end = streetNode(s, gate.axis === 0 ? gate.side * blocks : 0, gate.axis === 0 ? 0 : gate.side * blocks), bend = [s.x, s.z];
      bend[gate.axis] = gate.axis === 0 ? gate.x : gate.z;
      edges.set(`gate-${gate.direction}`, [end, bend, [gate.x,gate.z]]);
    }
  }
  return [...edges.values()];
}

// One shared draw call for gardens, fences, market stalls and the village well.
export function cityDetails(world, settlements) {
  const parts = [];
  let curSettlement = null, curOwner = null;
  // Un detalle (puesto, huerto, seto…) no se coloca sobre agua, un puente, ni dentro de otra casa.
  const blockedSpot = (x, z, w, d) => {
    if (world.riverSurfaceAtWorld?.(x, z) != null || world.bridgeHeightAtWorld?.(x, z) != null) return true;
    if (world.worldToGrid && world.isWater) { const [gx, gz] = world.worldToGrid(x, z); if (world.inBounds?.(gx, gz) && world.isWater(gx, gz)) return true; }
    if (curSettlement) for (const o of [...curSettlement.houses, ...(curSettlement.farms || [])]) {
      if (o === curOwner) continue;
      if (Math.abs(o.x - x) < .62 + w / 2 && Math.abs(o.z - z) < .52 + d / 2) return true;
    }
    return false;
  };
  const box = (x, z, w, h, d, color, lift = 0) => {
    if (blockedSpot(x, z, w, d)) return;
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(x, world.heightAtWorld(x, z) + h / 2 + lift, z);
    const c = new THREE.Color(color), colors = [];
    for (let i = 0; i < g.attributes.position.count; i++) colors.push(c.r, c.g, c.b);
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    parts.push(g);
  };
  for (const s of settlements) {
    const homes = s.houses.filter(h => h.gridPlot);
    if (!homes.length) continue;
    curSettlement = s; curOwner = null;
    box(s.x, s.z, 1.5, .09, 1.5, 0xb9afa0);
    box(s.x, s.z, .65, .38, .65, 0x929282, .09);
    box(s.x, s.z, .43, .025, .43, 0x51949b, .47);
    for (let i = 0; i < homes.length; i++) {
      const h = homes[i], side = h.z > s.z ? 1 : -1;
      curOwner = h;
      // A planted rear yard, with low hedges that leave the street frontage open.
      box(h.x, h.z + side * 1.03, 2.15, .04, .64, i % 2 ? 0x71834c : 0x85965a, .025);
      box(h.x, h.z + side * 1.4, 2.45, .24, .12, 0x4e663c);
      if (i % 4 === 0) {
        // Produce stall: timber counter, four posts, alternating canvas panels.
        const x = h.x + 1.08, z = h.z;
        box(x, z, .55, .4, .8, 0x88623e);
        for (const dx of [-.25, .25]) for (const dz of [-.36, .36]) box(x + dx, z + dz, .045, .95, .045, 0x5f4931);
        for (let k = 0; k < 4; k++) box(x, z - .3 + k * .2, .72, .075, .2, k % 2 ? 0xeee0b6 : [0xae563e, 0x5f8593, 0xbd913e][i % 3], .95);
      } else if (i % 4 === 1) {
        box(h.x + 1.08, h.z, .55, .65, .75, 0x9c805c);
        box(h.x + 1.08, h.z, .68, .12, .88, 0x665d51, .65);
      } else {
        for (let k = 0; k < 3; k++) box(h.x - .7 + k * .65, h.z + side * 1.03, .3, .17, .3, i % 2 ? 0xc59b4c : 0x557940, .06);
      }
    }
  }
  curSettlement = null; curOwner = null;
  // Cimientos de muralla: bloque de piedra bajo cada pieza, de la altura más baja del tramo hasta su base.
  if (world.isWater) for (const s of settlements) {
    if (s.level < 3 || !s.houses.some(h => h.gridPlot)) continue;
    const color = WALL_FOOT_COLOR[s.race] ?? WALL_FOOT_COLOR.human;
    for (const piece of cityWallPieces(s)) {
      const [gx, gz] = world.worldToGrid(piece.x, piece.z);
      if (!world.inBounds(gx, gz) || world.isWater(gx, gz)) continue;
      const { top, bottom } = wallSpanHeights(world, piece);
      const base = top - .05, depth = base - bottom + .45;
      const g = new THREE.BoxGeometry(piece.width + .02, depth, .62).toNonIndexed();
      g.rotateY(piece.rotationY);
      g.translate(piece.x, base - depth / 2 + .02, piece.z);
      const c = new THREE.Color(color), colors = [];
      for (let i = 0; i < g.attributes.position.count; i++) colors.push(c.r, c.g, c.b);
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      parts.push(g);
    }
  }
  // Edificios singulares (capilla/santuario, molino, salón) en parcelas reservadas junto a la plaza.
  if (world.isWater) for (const s of settlements) {
    if (!s.houses.some(h => h.gridPlot)) continue;
    for (const spec of LANDMARKS) {
      if (s.level < spec.minLevel) continue;
      const { x, z } = plotAt(s, spec.col, spec.row);
      if ([...s.houses, ...(s.farms || [])].some(h => Math.hypot(h.x - x, h.z - z) < 2.3)) continue;
      const [gx, gz] = world.worldToGrid(x, z);
      if (!world.inBounds(gx, gz) || world.isWater(gx, gz)) continue;
      const geo = landmarkGeometry(spec.kind, s.race).clone();
      const k = spec.kind === 'hall' ? .66 : .76;
      geo.scale(k, k, k);
      geo.rotateY(Math.atan2(s.x - x, s.z - z));
      let y = -Infinity; for (const [dx, dz] of [[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) y = Math.max(y, world.heightAtWorld(x + dx, z + dz));
      geo.translate(x, y, z);
      parts.push(geo);
    }
  }
  // Cabañas sueltas en las afueras (solo visual, determinista, sin ocupar parcelas ni guardarse): pequeñas casas con
  // pajar y un trozo de huerto alrededor de cada aldea, para que el asentamiento no acabe en un borde recto.
  if (world.worldToGrid && world.isWater) for (const s of settlements) {
    const homes = s.houses.filter(h => h.gridPlot);
    if (homes.length < 3) continue;
    const style = HOUSE_STYLES[s.race] || HOUSE_STYLES.human;
    const reach = Math.max(...homes.map(h => Math.hypot(h.x - s.x, h.z - s.z))) + CITY_BLOCK;
    const count = Math.min(9, Math.floor(homes.length / 2));
    for (let k = 0; k < count; k++) {
      const key = Math.round(s.x * 7 + s.z * 13);
      // Hasta 6 intentos por cabaña (otro ángulo/distancia) hasta dar con un sitio llano, seco y sin árbol.
      let x = 0, z = 0, ok = false;
      for (let t = 0; t < 6 && !ok; t++) {
        const ang = k * 2.399 + _jh(key, k * 7 + t, 11) * (.9 + t * .5), dist = reach + 2.5 + _jh(key, k * 7 + t, 12) * (5 + t);
        x = s.x + Math.cos(ang) * dist; z = s.z + Math.sin(ang) * dist;
        const [gx, gz] = world.worldToGrid(x, z);
        ok = world.inBounds(gx, gz) && !world.isWater(gx, gz) && !world.hasTree?.(gx, gz) && world.isFlatEnough(gx, gz, 1.0)
          && !settlements.some(o => o !== s && Math.hypot(o.x - x, o.z - z) < 14);
      }
      if (!ok) continue;
      const rot = _jh(key, k, 13) * Math.PI * 2, cr = Math.cos(rot), sr = Math.sin(rot);
      const local = (lx, lz, w, h, d, color, lift = 0) => {
        const wx = x + lx * cr + lz * sr, wz = z - lx * sr + lz * cr;
        const g = new THREE.BoxGeometry(w * 1.2, h * 1.2, d * 1.2).toNonIndexed();
        g.rotateY(rot);
        g.translate(wx, world.heightAtWorld(wx, wz) + h / 2 + lift, wz);
        const c = new THREE.Color(color), colors = [];
        for (let i = 0; i < g.attributes.position.count; i++) colors.push(c.r, c.g, c.b);
        g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        parts.push(g);
      };
      const wall = style.plaster[k % 3], roofC = style.roof[(k * 5 + 1) % style.roof.length];
      local(0, 0, .95, .62, .78, wall); local(0, 0, 1.02, .07, .84, style.timber, .0);
      // tejado a dos aguas con tres escalones (barato y sin geometría especial)
      local(0, 0, 1.12, .12, .96, roofC, .62); local(0, 0, .86, .12, .7, roofC, .72); local(0, 0, .5, .12, .5, roofC, .82);
      local(0, .42, .22, .4, .05, 0x5a4330);
      // pajar y huerto
      const hay = new THREE.CylinderGeometry(.3, .36, .55, 8).toNonIndexed();
      const hx = x + Math.cos(rot + 1.2) * 1.5, hz = z + Math.sin(rot + 1.2) * 1.5;
      hay.translate(hx, world.heightAtWorld(hx, hz) + .27, hz);
      const hc = new THREE.Color(0xc9a95a), hcol = [];
      for (let i = 0; i < hay.attributes.position.count; i++) hcol.push(hc.r, hc.g, hc.b);
      hay.setAttribute('color', new THREE.Float32BufferAttribute(hcol, 3)); parts.push(hay);
      local(-.2, -1.6, 1.7, .03, 1.1, k % 2 ? 0x6f8c45 : 0x8a6b3a, .02);
    }
  }
  for (const part of parts) part.deleteAttribute('uv'); // los edificios singulares no llevan UV: todas las piezas deben compartir atributos
  const result = parts.length ? mergeGeometries(parts) : new THREE.BufferGeometry();
  for (const part of parts) part.dispose();
  return result;
}
