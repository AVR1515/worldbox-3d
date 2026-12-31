import * as THREE from 'three';
import { mergeGeometries } from '../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';

// Shared, vertex-coloured botanical silhouettes, with genuinely cheaper distant levels.
// ---------------------------------------------------------------------------------------------
// Árboles procedurales: baratos (≈650 / 110 / 50 triángulos por nivel en frondosas y ≈200 / 70 / 30
// en coníferas) pero con silueta irregular, copas formadas por masas de hojas, troncos cónicos y
// sombreado de color por vértice (más oscuro hacia dentro/abajo, más claro hacia arriba y fuera).
// ---------------------------------------------------------------------------------------------
const _hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const _hashV = (x, y, z, seed) => _hash(x * 12.9898 + y * 78.233 + z * 37.719 + seed);
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
const _mix = (a, b, t) => _c1.set(a).lerp(_c2.set(b), Math.min(1, Math.max(0, t)));

// ---------------------------------------------------------------------------------------------
// Atlas de follaje: cuadrante inferior izquierdo = blanco opaco (tronco y masas de hojas, que sacan su
// color del vértice); cuadrante superior derecho = racimo de hojas con alfa. Las «tarjetas» de hojas
// que rodean cada copa usan ese racimo para romper la silueta de bloques y dar aspecto de follaje real.
// ---------------------------------------------------------------------------------------------
let _atlas = null;
export function getFoliageAtlas() {
  if (_atlas || typeof document === 'undefined') return _atlas;
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d'); if (!ctx) return null;
  ctx.clearRect?.(0, 0, 256, 256);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 128, 128, 128); // cuadrante inferior izquierdo (canvas y abajo)
  // Racimo de hojas en el cuadrante superior derecho (x 128-256, y 0-128).
  const cx = 192, cy = 64;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 64; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 50;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * .92, rot = a + (rnd() - .5) * 1.6, len = 13 + rnd() * 10, wid = 4.5 + rnd() * 3;
    const g = Math.floor(165 + rnd() * 90);
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.beginPath(); ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -wid, len, 0); ctx.quadraticCurveTo(0, wid, -len, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(70,70,70,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-len * .8, 0); ctx.lineTo(len * .9, 0); ctx.stroke();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 4; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true; _atlas = tex; return tex;
}

const _UV_SOLID = [.25, .25];
function setSolidUV(g) {
  const n = g.attributes.position.count, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { uv[i * 2] = _UV_SOLID[0]; uv[i * 2 + 1] = _UV_SOLID[1]; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// Tarjetas de hojas sobre la superficie de una masa: cada una mira hacia fuera, con normales esféricas
// (iluminación suave y redonda) y color claro arriba/oscuro abajo como la propia masa.
function leafCards(cx, cy, cz, rx, ry, rz, count, seed, dark, light, size) {
  const pos = [], nor = [], col = [], uv = [], idx = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let k = 0; k < count; k++) {
    const uy = 1 - (k + .5) / count * 1.7;            // sesgo hacia arriba (hay poca copa por debajo)
    const rr = Math.sqrt(Math.max(0, 1 - uy * uy)), th = k * golden + _hash(seed + k) * 1.2;
    const ux = Math.cos(th) * rr, uz = Math.sin(th) * rr;
    const jitter = .94 + _hash(seed * 3 + k * 1.7) * .16;
    const px = cx + ux * rx * jitter, py = cy + uy * ry * jitter * (uy < 0 ? .72 : 1), pz = cz + uz * rz * jitter;
    const n = new THREE.Vector3(ux / rx, uy / ry, uz / rz).normalize();
    const t1 = new THREE.Vector3().crossVectors(Math.abs(n.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), n).normalize();
    const t2 = new THREE.Vector3().crossVectors(n, t1);
    const roll = _hash(seed * 7 + k * 2.3) * Math.PI * 2, cr = Math.cos(roll), sr = Math.sin(roll);
    const a = t1.clone().multiplyScalar(cr).addScaledVector(t2, sr), b = t2.clone().multiplyScalar(cr).addScaledVector(t1, -sr);
    const sz = size * (.8 + _hash(seed * 11 + k) * .55);
    const lit = .5 + uy * .45 + (_hash(seed * 5 + k * 4.1) - .5) * .35;
    const c = _mix(dark, light, lit);
    const base = pos.length / 3;
    const droop = new THREE.Vector3(0, -.18 * sz, 0);
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const v = new THREE.Vector3(px, py, pz).addScaledVector(a, sx * sz).addScaledVector(b, sy * sz).addScaledVector(n, (sy > 0 ? .06 : -.02) * sz).add(sy < 0 ? droop : new THREE.Vector3());
      pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b);
      uv.push(.5 + (sx + 1) * .25 * .98 + .005, .5 + (sy + 1) * .25 * .98 + .005);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const flat = g.toNonIndexed(); g.dispose();
  return flat;
}

function finishPart(g, colorFn) {
  if (g.index) { const n = g.toNonIndexed(); g.dispose(); g = n; }
  g.deleteAttribute('uv');
  const pos = g.attributes.position, colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = colorFn(pos.getX(i), pos.getY(i), pos.getZ(i), i);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

// Masa de hojas: icosaedro deformado con ruido (silueta orgánica), base algo aplastada.
function leafBlob(cx, cy, cz, rx, ry, rz, detail, seed, dark, light, bias = 0) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.attributes.position, nrm = g.attributes.normal, colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i), uy = pos.getY(i), uz = pos.getZ(i);
    const n = 1 + (_hashV(Math.round(ux * 5), Math.round(uy * 5), Math.round(uz * 5), seed) - .5) * .46;
    const sy = uy < 0 ? .72 : 1;
    pos.setXYZ(i, cx + ux * n * rx, cy + uy * n * ry * sy, cz + uz * n * rz);
    // Luz arriba/afuera, sombra abajo/dentro; pequeña variación por vértice para romper la uniformidad.
    const lit = .46 + uy * .5 + (ux * .14 + uz * .1) + (_hashV(ux * 3, uy * 3, uz * 3, seed + 9) - .5) * .34 + bias;
    const c = _mix(dark, light, lit);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals(); // geometría sin índice → normales planas: facetas que dan textura de follaje
  return g;
}

// Tronco/rama cónica entre dos puntos (sin tapas: la base queda en el suelo y la copa tapa la punta).
function limb(a, b, r0, r1, radial, colorFn) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), delta = end.clone().sub(start);
  const g = new THREE.CylinderGeometry(r1, r0, delta.length(), radial, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.clone().normalize()));
  const mid = start.add(end).multiplyScalar(.5); g.translate(mid.x, mid.y, mid.z);
  return finishPart(g, colorFn);
}

// Capa de conífera: cono caído con borde irregular y 2 filas (cuerpo + falda).
function coniferTier(baseY, height, R, sides, rows, seed, tip, base, twist) {
  const positions = [], colors = [], indices = [];
  const push = (x, y, z, t, lit) => {
    positions.push(x, y, z);
    const c = _mix(base, tip, lit).clone(); const k = .86 + _hash(seed + positions.length) * .28; c.multiplyScalar(k);
    colors.push(c.r, c.g, c.b);
  };
  push(0, baseY + height, 0, 0, 1);
  for (let r = 1; r <= rows; r++) {
    const t = r / rows;
    for (let i = 0; i < sides; i++) {
      const a = twist + (i + (r % 2) * .5) * Math.PI * 2 / sides;
      const jitter = 1 + (_hash(seed * 13 + r * 7 + i * 3.1) - .5) * .34;
      const rad = R * Math.pow(t, .85) * jitter;
      const droop = (r === rows ? .16 : .05) * R * (_hash(seed + i * 5.7 + r) - .2);
      push(Math.cos(a) * rad, baseY + height * (1 - t) - droop, Math.sin(a) * rad, t, .95 - t * .55 + (_hash(seed + i * 2.3) - .5) * .25);
    }
  }
  const ring = r => 1 + (r - 1) * sides;
  for (let i = 0; i < sides; i++) indices.push(0, ring(1) + i, ring(1) + (i + 1) % sides);
  for (let r = 1; r < rows; r++) {
    for (let i = 0; i < sides; i++) {
      const a = ring(r) + i, b = ring(r) + (i + 1) % sides, c = ring(r + 1) + i, d = ring(r + 1) + (i + 1) % sides;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Orientación hacia fuera: invierte los triángulos cuya normal apunta hacia el eje.
  for (let k = 0; k < indices.length; k += 3) {
    const [i0, i1, i2] = [indices[k], indices[k + 1], indices[k + 2]].map(i => new THREE.Vector3(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]));
    const n = new THREE.Vector3().subVectors(i1, i0).cross(new THREE.Vector3().subVectors(i2, i0));
    const centroid = new THREE.Vector3().add(i0).add(i1).add(i2).divideScalar(3);
    if (n.x * centroid.x + n.z * centroid.z < 0) { const t = indices[k + 1]; indices[k + 1] = indices[k + 2]; indices[k + 2] = t; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices); g.computeVertexNormals();
  const flat = g.toNonIndexed(); g.dispose();
  return flat;
}

export function createTreeGeometry(kind, level = 0) {
  const parts = [], cards = [];
  const pine = kind === 'pine', dry = kind === 'dry', birch = kind === 'birch', autumn = kind === 'autumn';
  const palm = kind === 'palm', cypress = kind === 'cypress', oak = kind === 'oak';
  const radial = level === 0 ? 6 : level === 1 ? 5 : 4;
  const barkColor = (x, y, z) => {
    if (birch) { // corteza clara con marcas oscuras horizontales
      const band = _hash(Math.floor(y * 7) + 3) > .62 ? .45 : 1;
      return _mix(0x3d3a33, 0xe4dfcf, band * (.8 + y * .06));
    }
    if (palm) return _mix(0x7a6850, 0xa8957a, (Math.sin(y * 9) * .5 + .5) * .5 + y * .1); // anillos de la corteza
    const c = _mix(pine ? 0x4a3828 : dry ? 0x6d5a48 : 0x4f3a2b, pine ? 0x6b5038 : 0x7d6246, y / 3.2);
    // Surcos verticales de corteza: franjas oscuras/claras alrededor del tronco.
    return c.multiplyScalar(.82 + .22 * Math.abs(Math.sin(Math.atan2(z, x - .06 * y / 3) * 4.5 + y * .9)));
  };

  if (pine) {
    limbPine(parts, level, barkColor);
    const T = level === 0 ? 9 : level === 1 ? 6 : 4;
    const sides = level === 0 ? 10 : level === 1 ? 7 : 5;
    const rows = level === 0 ? 2 : 1;
    for (let i = 0; i < T; i++) {
      const t = i / T;
      const baseY = .85 + t * 2.45, h = 1.05 - t * .38, R = 1.12 * (1 - t * .8);
      const tipCol = i % 2 ? 0x5f8a58 : 0x4f7d4d, baseCol = i % 2 ? 0x1f4a33 : 0x2a5a3a;
      parts.push(coniferTier(baseY, h, R, sides, rows, 17 + i * 5, tipCol, baseCol, i * 1.1));
      // Ramilletes de agujas sobre el borde de cada piso: rompen el contorno liso del cono.
      if (level < 2) cards.push(leafCards(0, baseY + h * .22, 0, R * .98, h * .42, R * .98, level === 0 ? 11 : 5, 211 + i * 9, baseCol, tipCol, Math.max(.22, R * .34)));
    }
  } else if (palm) {
    // Palmera: tronco esbelto y curvado y una corona de frondas colgantes (playas y trópicos).
    const bend = x => x * x * .035;
    let prev = [0, 0, 0];
    const segs = level === 0 ? 5 : 3;
    for (let k = 1; k <= segs; k++) {
      const y = 3.6 * k / segs, cur = [bend(y), y, bend(y) * .3];
      parts.push(limb(prev, cur, .17 - k * .018, .15 - k * .018, level === 0 ? 6 : 4, barkColor));
      prev = cur;
    }
    const top = prev, fronds = level === 0 ? 11 : level === 1 ? 8 : 5;
    for (let f = 0; f < fronds; f++) parts.push(palmFrond(top, f / fronds * Math.PI * 2 + (f % 2) * .2, 1.7 + _hash(f * 3.7) * .5, f, level, f % 3 === 0 ? 1.1 : 0));
    if (level < 2) for (let k = 0; k < 3; k++) parts.push(leafBlob(top[0] + Math.cos(k * 2.1) * .13, top[1] - .1, top[2] + Math.sin(k * 2.1) * .13, .1, .1, .1, 0, 90 + k, 0x4a3b22, 0x7d5d36));
    parts.push(leafBlob(top[0], top[1] + .08, top[2], .26, .22, .26, 0, 77, 0x4a3b22, 0x7d5d36));
  } else {
    const palette = autumn ? [0x8b3417, 0xe2993a] : cypress ? [0x14391f, 0x5f8a45] : oak ? [0x25521f, 0xa0c25a] : birch ? [0x3f6c2e, 0xb9d06a] : dry ? [0x5f7034, 0xb4b266] : [0x1c4524, 0x8cb356];
    const trunkTop = dry ? 2.7 : cypress ? 2.2 : 2.9;
    const rBase = birch ? .1 : cypress ? .12 : oak ? .3 : .21, rTop = birch ? .05 : cypress ? .06 : oak ? .13 : .09;
    // Tronco en segmentos con ligera curva y afinado (no un cilindro recto), más raíces abiertas en la base.
    const segs = level === 0 ? 4 : level === 1 ? 2 : 1;
    let prevT = [0, 0, 0];
    for (let k = 1; k <= segs; k++) {
      const t = k / segs, sway = Math.sin(t * 2.6 + 1.1) * .07 * (birch ? 1.6 : 1);
      const cur = [.06 * t + sway, trunkTop * t, Math.cos(t * 2.1) * .05];
      parts.push(limb(prevT, cur, rBase + (rTop - rBase) * ((k - 1) / segs), rBase + (rTop - rBase) * t, radial, barkColor));
      prevT = cur;
    }
    if (level === 0) {
      parts.push(limb([0, -.05, 0], [0, .3, 0], birch ? .15 : cypress ? .17 : .34, birch ? .1 : cypress ? .12 : .21, 7, (x, y) => _mix(0x3d2c20, 0x4f3a2b, y + .1)));
      if (!birch && !cypress) for (let r = 0; r < 4; r++) {
        const a = r * 1.7 + .4, len = oak ? .55 : .42;
        parts.push(limb([Math.cos(a) * .1, .32, Math.sin(a) * .1], [Math.cos(a) * len, -.03, Math.sin(a) * len], oak ? .12 : .09, .03, 4, (x, y) => _mix(0x33261b, 0x4a3828, y + .3)));
      }
    }
    let blobs;
    if (dry) {
      blobs = [[0, 3.05, 0, 1.45, .34, 1.4], [.7, 2.8, .3, 1.0, .28, .95], [-.7, 2.85, -.25, 1.0, .28, 1.0], [.1, 2.7, -.8, .9, .26, .85]];
    } else if (cypress) {
      blobs = [[0, 3.1, 0, .46, 1.35, .46], [.1, 2.0, .05, .52, .95, .5], [-.08, 4.3, 0, .3, .8, .3], [0, 1.3, .1, .5, .6, .5]];
    } else if (oak) {
      blobs = [[0, 3.15, 0, 1.45, .95, 1.4], [1.05, 2.7, .25, .95, .7, .9], [-1.0, 2.75, -.3, .98, .72, .95], [.3, 2.65, -1.05, .9, .68, .85], [-.35, 2.7, 1.0, .9, .68, .85], [.7, 3.65, .7, .7, .55, .7], [-.7, 3.7, -.5, .72, .55, .7]];
    } else if (birch) {
      blobs = [[0, 3.3, 0, .62, .95, .62], [.42, 2.7, .12, .5, .75, .5], [-.4, 2.9, -.14, .5, .78, .5], [.05, 2.45, .42, .46, .62, .46], [-.1, 3.8, -.05, .4, .55, .4]];
    } else {
      blobs = [[0, 3.05, 0, .98, .8, .98], [.78, 2.55, .15, .72, .6, .7], [-.72, 2.65, -.2, .74, .6, .72], [.2, 2.5, -.78, .7, .58, .68], [-.25, 2.55, .75, .7, .58, .68], [.5, 3.4, .5, .55, .48, .55], [-.45, 3.45, -.35, .55, .5, .55]];
    }
    const count = level === 0 ? blobs.length : level === 1 ? Math.min(4, blobs.length) : Math.min(2, blobs.length);
    const order = level === 0 ? blobs : [blobs[0], ...blobs.slice(1)]; // el primero siempre es la masa principal
    for (let i = 0; i < count; i++) {
      const [x, y, z, rx, ry, rz] = order[i];
      if (level === 0 && i > 0 && i < 4 && !dry) {
        const from = [0, 1.75 + i * .18, 0], to = [x * .62, y - ry * .55, z * .62], mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + .12, (from[2] + to[2]) / 2];
        parts.push(limb(from, mid, oak ? .09 : .065, .045, 4, barkColor), limb(mid, to, .045, .022, 4, barkColor));
        parts.push(limb(mid, [mid[0] + z * .28, mid[1] + .5, mid[2] - x * .28], .028, .014, 3, barkColor));
      }
      if (dry && level < 2) {
        // Acacia: ramas curvas desde lo alto del tronco hasta racimos planos de hojas (sin disco macizo).
        const from = [.06, trunkTop * .82, 0], to = [x * .72, y - .18, z * .72], mid = [(from[0] + to[0]) / 2 + z * .12, (from[1] + to[1]) / 2 + .22, (from[2] + to[2]) / 2 - x * .12];
        parts.push(limb(from, mid, .1, .06, 5, barkColor), limb(mid, to, .06, .03, 4, barkColor));
        cards.push(leafCards(x, y, z, rx, Math.max(.16, ry * .55), rz, level === 0 ? (i === 0 ? 34 : 22) : (i === 0 ? 14 : 8), 400 + i * 17, 0x5e7230, 0xc4bf6c, Math.max(rx, rz) * .42));
        continue;
      }
      parts.push(leafBlob(x, y, z, rx * (level < 2 && !dry && !cypress ? .94 : 1), ry * (level < 2 && !dry && !cypress ? .94 : 1), rz * (level < 2 && !dry && !cypress ? .94 : 1), level === 0 ? (cypress ? 2 : 1) : 0, 31 + i * 17, palette[0], level < 2 && !dry && !cypress ? _mix(palette[0], palette[1], .42).getHex() : palette[1], i === 0 ? .06 : (i % 3) * .03));
      // Hojas en tarjetas alrededor de la copa (no en secas ni cipreses): solo en los niveles cercanos.
      if (!dry && level < 2) cards.push(leafCards(x, y, z, rx * .98, ry * .98, rz * .98, level === 0 ? (i === 0 ? 38 : 24) : (i === 0 ? 14 : 7), 91 + i * 13, palette[0], palette[1], Math.max(rx, rz) * (level === 0 ? .62 : .8)));
    }
  }
  parts.forEach(setSolidUV);
  const all = [...parts, ...cards];
  const result = mergeGeometries(all); all.forEach(g => g.dispose());
  result.computeBoundingBox(); result.computeBoundingSphere(); return result;
}

// Fronda de palmera: cinta arqueada con borde en V (raquis + dos hojuelas) que cae hacia fuera.
function palmFrond(top, ang, len, seed, level, lift) {
  const steps = level === 0 ? 6 : level === 1 ? 4 : 3, dx = Math.cos(ang), dz = Math.sin(ang), px = -dz, pz = dx;
  const pos = [], col = [], idx = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, r = t * len;
    const y = top[1] + Math.sin(t * Math.PI * .85) * (.55 + lift * .3) - t * t * .75, cx = top[0] + dx * r, cz = top[2] + dz * r;
    const w = (.05 + .3 * Math.pow(Math.sin(Math.min(1, t * 1.05) * Math.PI), .7)) * (1 - t * .25);
    const c = _mix(0x2c5a28, 0xa4c85a, .2 + t * .6 + _hash(seed * 7 + i) * .16);
    pos.push(cx, y + .02, cz, cx + px * w, y - w * .55, cz + pz * w, cx - px * w, y - w * .55, cz - pz * w);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
    if (i) { const a = (i - 1) * 3, b = i * 3; idx.push(a, a + 1, b, b, a + 1, b + 1, a, b, a + 2, b, b + 2, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const flat = g.toNonIndexed(); g.dispose(); return flat;
}

function limbPine(parts, level, barkColor) {
  parts.push(limb([0, 0, 0], [.04, 3.9, 0], .17, .03, level === 0 ? 6 : level === 1 ? 5 : 4, barkColor));
  if (level === 0) parts.push(limb([0, -.05, 0], [0, .3, 0], .3, .18, 7, (x, y) => _mix(0x3a2b20, 0x4a3828, y + .1)));
}

export function createGrassGeometry(far = false) {
  // Mata de briznas finas, curvadas y con degradado raíz oscura → punta clara (sombreado de oclusión falso).
  const p = [], colors = [];
  const root = new THREE.Color(0x3b5c27), tip = new THREE.Color(0x7ea64b), mid = new THREE.Color(), c = new THREE.Color();
  const BLADES = far ? 13 : 46;
  for (let i = 0; i < BLADES; i++) {
    const a = i * 2.39996, r = .03 + Math.sqrt((i + .5) / BLADES) * .5;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = .12 + ((i * 7) % 6) * .04 + (r < .25 ? .06 : 0), w = (.017 + (i % 3) * .005) * (far ? 2.6 : 1);
    const lean = .05 + ((i * 13) % 4) * .03, la = a + (((i * 5) % 7) - 3) * .35;
    // Triángulo base-izq, base-der, punta doblada hacia fuera.
    const px = -Math.sin(la) * w, pz = Math.cos(la) * w;
    const tx = x + Math.cos(la) * lean, tz = z + Math.sin(la) * lean;
    p.push(x - px, 0, z - pz, x + px, 0, z + pz, tx, h, tz);
    const hue = ((i * 29) % 10) / 10;
    mid.copy(tip).lerp(c.set(0x9bb04c), hue * .3).multiplyScalar(.92 + ((i * 11) % 6) * .024);
    colors.push(root.r, root.g, root.b, root.r, root.g, root.b, mid.r, mid.g, mid.b);
  }
  if (!far) {
  // Fine stem connects the flower head to the ground.
  p.push(.175, 0, .1, .185, 0, .1, .18, .095, .1);
  { const stem = new THREE.Color(0x5c8a3a); for (let i = 0; i < 3; i++) colors.push(stem.r, stem.g, stem.b); }
  // A few small wildflowers amongst the blades; no textures or extra draw calls.
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5, b = a + .8;
    p.push(.18, .09, .1, .18 + Math.cos(a) * .035, .10, .1 + Math.sin(a) * .035, .18 + Math.cos(b) * .035, .10, .1 + Math.sin(b) * .035);
    const c = new THREE.Color(0xeee1ac); for (let j = 0; j < 3; j++) colors.push(c.r, c.g, c.b);
  }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // Normales hacia arriba: la mata se ilumina como el suelo (sin parpadeos de luz por cada brizna).
  const up = new Float32Array(p.length); for (let i = 1; i < up.length; i += 3) up[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(up, 3)); return g;
}
