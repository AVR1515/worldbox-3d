import * as THREE from 'three';
import { mergeGeometries } from '../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';

// Piezas procedurales de muralla (tramo, puerta, torre) con color por vértice: hiladas de sillares, plinto, merlones,
// troneras, arco de dovelas y matacán. Se piensan para InstancedMesh: el tramo/puerta ocupan exactamente su ancho en X
// (settlements.js los escala a la longitud real) y se apoyan en y=0. El tinte de raza multiplica el color de instancia.
const STONE = 0x8f887a;
const hash = (a, b, c) => { const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return n - Math.floor(n); };

function kit() {
  const parts = [];
  const push = (g, color, amp = .07, shade = 1) => {
    g.deleteAttribute('uv'); if (g.index) g = g.toNonIndexed();
    const c = new THREE.Color(color), P = g.attributes.position, data = [];
    for (let i = 0; i < P.count; i += 3) {
      const cx = (P.getX(i) + P.getX(i + 1) + P.getX(i + 2)) / 3, cy = (P.getY(i) + P.getY(i + 1) + P.getY(i + 2)) / 3, cz = (P.getZ(i) + P.getZ(i + 1) + P.getZ(i + 2)) / 3;
      const k = shade * (1 + (hash(Math.round(cx * 9), Math.round(cy * 9), Math.round(cz * 9)) - .5) * amp * 2);
      for (let j = 0; j < 3; j++) data.push(c.r * k, c.g * k, c.b * k);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(data, 3)); g.computeVertexNormals(); parts.push(g);
  };
  const k = {
    parts,
    box(x, y, z, w, h, d, color = STONE, amp = .07, shade = 1, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z); push(g, color, amp, shade); },
    cyl(x, y, z, rt, rb, h, seg, color = STONE, amp = .07, shade = 1) { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y, z); push(g, color, amp, shade); },
    done() { const g = mergeGeometries(parts); for (const p of parts) p.dispose(); return g; },
  };
  return k;
}

// Tramo recto: 1.2 de ancho x 1.5 de alto x 0.32 de grosor, con camino de ronda y merlones por ambos lados.
export function wallSegmentGeometry() {
  const k = kit(), W = 1.2, T = .32;
  k.box(0, .12, 0, W, .24, T + .1, STONE, .06, .78);                                   // plinto
  k.box(0, .5, 0, W, .5, T + .02, STONE, .08, .96); k.box(0, .96, 0, W, .46, T, STONE, .08, 1.02);   // hiladas
  k.box(0, 1.22, 0, W, .08, T + .08, STONE, .05, .86);                                  // moldura del camino de ronda
  k.box(0, 1.28, 0, W, .04, T - .02, STONE, .05, 1.08);                                 // suelo del adarve
  for (const sz of [-1, 1]) for (let i = 0; i < 4; i++) {                                // merlones a ambos lados
    k.box(-W / 2 + (i + .5) * (W / 4), 1.42, sz * (T / 2 - .04), W / 4 * .56, .24, .08, STONE, .08, 1.05 + (i % 2) * .04);
  }
  k.box(0, .62, T / 2 + .002, .05, .2, .01, 0x3b3631, 0, 1);                             // tronera
  return k.done();
}

// Puerta: 1.7 de ancho, vano de arco de medio punto, dovelas, torrecillas laterales y rastrillo.
export function wallGateGeometry() {
  const k = kit(), W = 1.7, T = .4, O = .46;  // O = semiancho del vano
  k.box(0, .12, 0, W, .24, T + .1, STONE, .06, .78);
  const side = (W / 2 - O);
  for (const sx of [-1, 1]) {
    const cx = sx * (O + side / 2);
    k.box(cx, .8, 0, side, 1.2, T + .04, STONE, .08, .98);
    k.box(cx, 1.46, 0, side + .04, .1, T + .1, STONE, .05, .86);
    for (let i = 0; i < 2; i++) for (const sz of [-1, 1]) k.box(cx + (i - .5) * side * .5, 1.62, sz * (T / 2 - .02), side * .34, .24, .08, STONE, .08, 1.05);
    k.box(cx, 1.55, 0, .02, .02, .02);
  }
  // arco escalonado: tres hiladas que cierran las esquinas superiores del vano
  for (const sx of [-1, 1]) [[.06, 1.0, .22], [.17, 1.1, .12], [.28, 1.16, .06]].forEach(([e, y0, h], i) => k.box(sx * (O - e + .06), y0 + h / 2 + .0, 0, .14, h, T + .02, STONE, .1, .9 + i * .06));
  k.box(0, 1.34, 0, 2 * (O + .22), .24, T, STONE, .08, 1.0);                          // muro sobre el arco
  k.box(0, 1.5, 0, W, .1, T + .1, STONE, .05, .86);
  for (let i = 0; i < 3; i++) for (const sz of [-1, 1]) k.box((i - 1) * .3, 1.66, sz * (T / 2 - .02), .17, .24, .08, STONE, .08, 1.05);
  for (const x of [-.3, 0, .3]) k.box(x, .98, 0, .03, 1.0, .03, 0x2a2724, 0, 1);       // rastrillo
  k.box(0, 1.14, 0, .9, .03, .03, 0x2a2724, 0, 1);
  return k.done();
}

// Torre: fuste cónico con zócalo, hiladas, troneras, ménsulas, parapeto con merlones y tejadillo cónico con asta.
export function wallTowerGeometry() {
  const k = kit(), H = 2.6;
  k.cyl(0, .2, 0, .66, .74, .4, 12, STONE, .06, .76);                                 // zócalo
  k.cyl(0, .95, 0, .56, .64, 1.1, 12, STONE, .09, .98); k.cyl(0, 1.7, 0, .52, .56, .5, 12, STONE, .09, 1.02);
  for (let i = 0; i < 5; i++) { const a = i * 1.2566 + .3; k.box(Math.cos(a) * .56, 1.15, Math.sin(a) * .56, .05, .26, .05, 0x3b3631, 0, 1, -a + Math.PI / 2); }  // troneras
  k.cyl(0, 2.0, 0, .62, .54, .14, 12, STONE, .06, .86);                                 // ménsula / voladizo
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; k.box(Math.cos(a) * .58, 2.0 - .1, Math.sin(a) * .58, .08, .12, .08, STONE, .05, .8, -a); }
  k.cyl(0, 2.2, 0, .62, .62, .28, 12, STONE, .08, 1.0);                                 // parapeto
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + .2; k.box(Math.cos(a) * .6, 2.46, Math.sin(a) * .6, .22, .22, .14, STONE, .08, 1.06, -a + Math.PI / 2); }
  k.cyl(0, 2.1, 0, .5, .5, .06, 12, 0x5a4a38, .05, 1);                                  // suelo de madera
  for (const a of [0, 1.57, 3.14, 4.71]) k.box(Math.cos(a) * .36, 2.38, Math.sin(a) * .36, .05, .5, .05, 0x5a4330, .05, 1);
  k.cyl(0, 2.78, 0, 0, .46, .36, 12, 0x8a4a34, .06, 1);                                 // tejadillo
  k.cyl(0, 3.08, 0, .012, .012, .45, 4, 0x3a2c1e, 0, 1);
  k.box(.12, 3.2, 0, .24, .12, .02, 0xb3402f, 0, 1);
  return k.done();
}
