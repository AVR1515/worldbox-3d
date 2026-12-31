import * as THREE from 'three';
import { mergeGeometries } from '../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';

// Shared, texture-free geometry; each creature owns its materials for status tinting.
const shapes = {
  gem: new THREE.IcosahedronGeometry(1, 0),
  head: new THREE.IcosahedronGeometry(1, 1),
  cone: new THREE.ConeGeometry(1, 1, 6),
  barrel: new THREE.CylinderGeometry(.8, 1, 1, 6),
  limb: new THREE.CylinderGeometry(.8, 1, 1, 6).translate(0, -.5, 0),
  box: new THREE.BoxGeometry(1, 1, 1),
};

// Variedad de pelaje y aspecto: cada individuo elige su variante (solo cosmético, no usa el RNG de la simulación).
const pick = list => list[Math.floor(Math.random() * list.length)];
function variantPalette(type, palette) {
  const coat = (body, ear = body, legs = palette.legs) => ({ ...palette, body, head: body, ear, legs });
  switch (type) {
    case 'herbivore': { const b = pick([palette.body, 0xc7a27a, 0x8b6b4b, 0xd9d3c6, 0x5d4a3a]); return b === palette.body ? palette : coat(b, 0xcbb98f); }
    case 'carnivore': return coat(pick([palette.body, 0x8a8a88, 0x2f2a28, 0xb09a7c, 0xd8d6d0]), 0x4d3f39, 0x2a2220);
    case 'boar': return coat(pick([palette.body, 0x5a3a28, 0x8a6446, 0x3f3029]), palette.ear);
    case 'bear': return coat(pick([palette.body, 0x2b221c, 0x8a6a4a, 0x6b5848, 0xd7cfc2]), palette.ear);
    case 'human': return { ...palette, skin: pick([0xe0ab7c, 0xf0c8a0, 0xc58c5f, 0x9a6a45, 0x70472c]), hair: pick([0x4a3524, 0x2a1d14, 0xc9a050, 0xa5532a, 0xb9b4a8]), tunic: pick([palette.tunic, 0x3d6fa8, 0x4f8a5a, 0xb8923a, 0x8a3a3a, 0x6b7a8f]) };
    case 'orc': return { ...palette, skin: pick([palette.skin, 0x6a8a52, 0x4d6a3c, 0x7a7a58]), tunic: pick([palette.tunic, 0x5a3a2a, 0x3a3a44]) };
    case 'dwarf': return { ...palette, beard: pick([palette.beard, 0x8a4a22, 0x2a2220, 0xd8b060, 0xe6e2d8]), tunic: pick([palette.tunic, 0x4a6a8a, 0x7a3a2a, 0x5a7a3a]) };
    case 'elf': return { ...palette, hair: pick([palette.hair, 0xe6e2d0, 0x9a7a4a, 0x3a3a52, 0xc9a050]), tunic: pick([palette.tunic, 0x3a7a8a, 0x6a8a3a, 0x8a6a3a]) };
    default: return palette;
  }
}

export function buildLowPolyCreature(type, basePalette, sex) {
  const palette = variantPalette(type, basePalette);
  const root = new THREE.Group(), tintTargets = [], materials = new Map();
  root.userData.style = 'low-poly';
  root.userData.species = type;
  const part = (name, shape, color, position, scale, parent = root) => {
    if (!materials.has(color)) {
      const material = new THREE.MeshStandardMaterial({color, roughness: .95, flatShading: true});
      material.userData.base = material.color.clone();
      materials.set(color, material);
      tintTargets.push({material});
    }
    const m = new THREE.Mesh(shapes[shape], materials.get(color));
    m.name = name; m.position.set(...position); m.scale.set(...scale);
    m.castShadow = true; parent.add(m); return m;
  };
  const eye = (x,y,z,size=.027,parent=root) => part('eye','gem',0x20282b,[x,y,z],[size,size*1.15,size*.55],parent);
  const wing = (side,y,z,color,parent=root) => {
    const m=part('wing','gem',color,[side*.48,y,z],[.48,.12,.32],parent);
    m.rotation.z=side*.35;return m;
  };
  const p=palette;
  if(p.kind==='fish') {
    const body=part('body','gem',p.body,[0,0,.02],[.13,.18,.32]);
    const tail=part('tail','gem',p.fin,[0,0,-.32],[.035,.19,.14]);
    part('dorsal-fin','gem',p.fin,[0,.19,0],[.025,.14,.14]);
    eye(-.115,.05,.18,.018);eye(.115,.05,.18,.018);
    return {root,body,tail,tintTargets,kind:p.kind};
  }
  if(p.kind==='quad') {
    const dragon=type==='dragon',bear=type==='bear',deer=type==='herbivore',boar=type==='boar';
    const body=part('body','head',p.body,[0,.53,0],[bear?.43:.32,bear?.4:.28,dragon?.65:.52]);
    const head=part('head','head',p.head,[0,.73,.52],[bear?.28:.22,.23,.28]);
    part('muzzle','barrel',p.head,[0,.65,.75],[.14,.16,.15]).rotation.x=Math.PI/2;
    const legs=[];
    for(const [x,z] of [[-.22,.3],[.22,.3],[-.22,-.3],[.22,-.3]]){
      const leg=part('leg','limb',p.legs,[x,.45,z],[bear?.1:.065,.42,.07]);
      legs.push(leg);
      part('hoof','gem',p.legs,[0,-.92,.2],[1.1,.12,1.4],leg);
    }
    for(const side of [-1,1]){
      part('ear',bear?'gem':'cone',p.ear,[side*.17,.95,.5],[.065,.16,.08]);
      eye(side*.16,.78,.725);
      if(deer) {
        const antler=part('antler','barrel',0xa88b60,[side*.16,1.17,.45],[.025,.42,.025]);antler.rotation.z=-side*.35;
        part('antler-tip','cone',0xa88b60,[side*.3,1.29,.45],[.025,.2,.025]).rotation.z=-side*.8;
      }
      if(boar)part('tusk','cone',0xeee2be,[side*.13,.66,.84],[.035,.19,.035]);
      if(dragon)wing(side,.83,-.15,0xc57b42);
    }
    if(type==='carnivore')part('neck-ruff','gem',0x534d49,[0,.68,.33],[.29,.31,.25]);
    const tail=part('tail','cone',p.body,[0,.57,-.62],[.07,dragon?.72:.3,.07]);tail.rotation.x=-Math.PI/2;
    if(dragon)for(let i=0;i<4;i++)part('spine','cone',p.ear,[0,.84,-.45+i*.22],[.07,.2,.07]);
    return {root,body,head,tail,legFL:legs[0],legFR:legs[1],legBL:legs[2],legBR:legs[3],tintTargets,kind:p.kind};
  }

  return buildHumanoid(type, p, sex, root, tintTargets, materials, part, wing);
}

// ---------- Humanoides: piezas fusionadas por segmento (cuerpo + 4 extremidades) con color por vértice ----------
const flat = g => { const n = g.index ? g.toNonIndexed() : g.clone(); n.deleteAttribute('uv'); return n; };
const SH = { gem: flat(shapes.gem), head: flat(shapes.head), cone: flat(shapes.cone), barrel: flat(shapes.barrel), limb: flat(shapes.limb), box: flat(shapes.box) };
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const humanoidCache = new Map();

class Baker {
  constructor() { this.list = []; this.names = new Set(); }
  add(shape, color, pos, scale, rot = null, feature = null) {
    const g = SH[shape].clone();
    _q.setFromEuler(rot ? _e.set(rot[0], rot[1], rot[2]) : _e.set(0, 0, 0));
    _m4.compose(_v.set(pos[0], pos[1], pos[2]), _q, _s.set(scale[0], scale[1], scale[2]));
    g.applyMatrix4(_m4);
    _c.set(color);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.list.push(g);
    if (feature) this.names.add(feature);
    return this;
  }
  build() {
    const geo = this.list.length === 1 ? this.list[0] : mergeGeometries(this.list);
    if (this.list.length > 1) this.list.forEach(g => g.dispose());
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    return { geo, features: [...this.names] };
  }
}

const shade = (hex, k) => { _c.set(hex).multiplyScalar(k); return _c.getHex(); };

function buildHumanoid(type, p, sex, root, tintTargets, materials, part, wing) {
  const dwarf = type === 'dwarf', orc = type === 'orc', elf = type === 'elf', skeleton = type === 'skeleton', ghost = type === 'ghost', human = type === 'human';
  const width = orc ? 1.22 : dwarf ? 1.13 : elf ? .86 : 1;
  const hip = dwarf ? .39 : .49, shoulder = hip + .43, headY = shoulder + .24;
  const female = sex === 'f';
  const hairStyle = human || elf || type === 'mage' ? pick(female ? ['long', 'bun', 'long', 'short'] : ['short', 'spiky', 'short', 'fringe']) : 'short';
  const cloak = human && Math.random() < .35, satchel = human && Math.random() < .55;
  const key = [type, female ? 'f' : 'm', p.skin, p.hair, p.tunic, p.beard, p.legs, hairStyle, cloak, satchel].join('|');
  let cached = humanoidCache.get(key);
  if (!cached) {
    const tunic = skeleton ? p.skin : p.tunic, tunicDark = shade(tunic, .72), tunicLight = shade(tunic, 1.25);
    const skin = p.skin, skinDark = shade(skin, .82), legColor = skeleton ? p.skin : p.legs, hair = p.hair, leather = 0x594635;
    // --- cuerpo ---
    const B = new Baker();
    B.add('barrel', tunic, [0, hip + .22, 0], [skeleton ? .05 : .27 * width, .44, skeleton ? .09 : .18]);
    if (!skeleton) {
      B.add('barrel', tunicDark, [0, hip + .02, 0], [.3 * width, .14, .205]);              // faldón
      B.add('barrel', leather, [0, hip + .06, 0], [.275 * width, .055, .185]);              // cinturón
      B.add('box', 0xbca16a, [0, hip + .06, .185], [.07, .06, .025]);                       // hebilla
      B.add('box', tunicDark, [0, hip + .27, .178 * width * .9], [.03, .32, .02]);          // botonadura
      B.add('barrel', tunicLight, [0, shoulder - .015, 0], [.17 * width, .05, .125]);       // cuello de la túnica
      for (const sd of [-1, 1]) B.add('gem', tunic, [sd * .27 * width, shoulder - .03, 0], [.085, .065, .095]); // hombreras
    } else for (let i = 0; i < 3; i++) B.add('barrel', p.skin, [0, hip + .16 + i * .09, .035], [.18 - i * .018, .038, .095]);
    B.add('barrel', skin, [0, shoulder + .035, 0], [.07, .1, .07]);                       // cuello
    B.add('head', skin, [0, headY, 0], [type === 'alien' ? .245 : .205, .23, .195]);
    B.add('gem', skin, [0, headY - .035, .193], [.036, .045, .055]);                       // nariz
    for (const sd of [-1, 1]) {
      const ew = type === 'alien' ? .054 : skeleton ? .045 : .034;
      B.add('gem', skeleton ? 0x15181a : 0xf4f1ea, [sd * .075, headY + .025, .176], [ew, ew * 1.05, .02]);   // blanco del ojo
      if (!skeleton) B.add('gem', 0x1d2326, [sd * .075, headY + .022, .19], [ew * .55, ew * .62, .012]);    // pupila
      if (!skeleton && !ghost) {
        B.add('box', hair || skinDark, [sd * .075, headY + .075, .183], [.055, .013, .012], [0, 0, -sd * .12]); // cejas
        B.add('gem', skinDark, [sd * .205, headY - .005, 0], [.032, .05, .03]);                              // orejas
      }
    }
    if (!skeleton) B.add('box', 0x7a4a3c, [0, headY - .085, .186], [.045, .009, .01]);   // boca
    if (hair) {
      B.add('head', hair, [0, headY + .125, -.025], [.214, .145, .198]);
      if (hairStyle === 'fringe' || hairStyle === 'short') B.add('gem', hair, [0, headY + .1, .13], [.18, .05, .09]);
      if (hairStyle === 'spiky') for (let i = -1; i <= 1; i++) B.add('cone', hair, [i * .08, headY + .27, -.01], [.045, .14, .045], [0, 0, -i * .3]);
      if (hairStyle === 'bun') B.add('gem', hair, [0, headY + .22, -.085], [.075, .075, .075]);
      if (elf || female || hairStyle === 'long') B.add('gem', hair, [0, headY - .055, -.145], [.19, .24, .085]);
      for (const sd of [-1, 1]) B.add('gem', hair, [sd * .195, headY - .02, .02], [.035, .095, .06]); // patillas
    }
    if (p.ears === 'pointed') for (const sd of [-1, 1]) B.add('cone', skin, [sd * .235, headY + .02, 0], [.055, .21, .06], [0, 0, -sd * 1.1], 'pointed-ear');
    if (p.tusks) for (const sd of [-1, 1]) B.add('cone', 0xf0e7ce, [sd * .085, headY - .09, .18], [.03, .115, .03], null, 'tusk');
    if (p.beard) {
      B.add('gem', p.beard, [0, headY - .16, .14], [.18, .23, .12], null, 'beard');
      for (const sd of [-1, 1]) {
        B.add('gem', p.beard, [sd * .055, headY - .095, .2], [.075, .035, .045]);          // bigote
        B.add('cone', p.beard, [sd * .07, headY - .32, .15], [.04, .17, .04], [Math.PI, 0, 0]); // trenzas
        B.add('gem', 0xc9a24a, [sd * .07, headY - .4, .15], [.03, .03, .03]);
      }
    }
    if (p.helmet) {
      B.add('head', p.helmet, [0, headY + .15, -.025], [.23, .16, .21]);
      B.add('barrel', shade(p.helmet, 1.2), [0, headY + .09, 0], [.235, .028, .225]);
      B.add('box', shade(p.helmet, .85), [0, headY + .03, .2], [.03, .1, .02]);
      for (const sd of [-1, 1]) B.add('gem', 0xc9a24a, [sd * .15, headY + .17, .1], [.025, .025, .025]);
    }
    if (orc) {
      for (const sd of [-1, 1]) {
        B.add('gem', 0x776d5b, [sd * .34, shoulder, 0], [.14, .11, .19]);
        B.add('cone', 0xcfc7b0, [sd * .37, shoulder + .09, 0], [.035, .12, .035], [0, 0, -sd * .4]);
      }
      B.add('box', shade(p.skin, .8), [0, headY + .07, .17], [.17, .03, .05]);              // arco superciliar
      B.add('box', 0x5b4632, [0, hip - .02, .185], [.2, .22, .03]);                          // taparrabos
      for (let i = 0; i < 7; i++) { const a = -Math.PI * .55 + i * Math.PI * 1.1 / 6; B.add('gem', 0xe8e0c8, [Math.sin(a) * .13, shoulder + .02, Math.cos(a) * .1 + .06], [.022, .035, .022]); } // collar de huesos
    }
    if (elf) {
      B.add('barrel', 0xd8c06a, [0, headY + .1, 0], [.212, .014, .2]);
      B.add('gem', 0x4fd0a0, [0, headY + .105, .195], [.03, .035, .015]);
      B.add('barrel', 0x6b4a2c, [.1, shoulder - .08, -.2], [.055, .3, .055], [0, 0, .25]);     // carcaj
      for (let i = 0; i < 3; i++) B.add('cone', 0xe8e2c8, [.16 + i * .012, shoulder + .1, -.2 + i * .018], [.014, .07, .014], [0, 0, .25]);
      for (const sd of [-1, 1]) B.add('cone', 0x7cc56a, [sd * .31 * width, shoulder + .04, 0], [.05, .13, .03], [0, 0, -sd * .9]); // hoja
    }
    if (dwarf) {
      B.add('box', 0x6a6a72, [-.14, shoulder - .12, -.2], [.028, .55, .028], [0, 0, .35]);   // piqueta
      B.add('box', 0x9aa0a8, [-.27, shoulder + .13, -.2], [.2, .04, .035], [0, 0, .35]);
      B.add('box', 0xc9a24a, [0, hip + .06, .19], [.1, .07, .02]);
    }
    if (human) {
      if (cloak) B.add('cone', shade(tunic, .6) === tunic ? 0x7a3a3a : [0x7a3a3a, 0x3a5a7a, 0x4a6a3a, 0x5a4a6a][Math.floor(Math.random() * 4)], [0, hip + .27, -.15], [.27, .55, .06], [Math.PI, 0, 0]);
      if (satchel) {
        B.add('box', 0x7a5a3a, [-.2 * width, hip + .02, .02], [.1, .13, .15]);
        B.add('box', 0x5a432b, [0, shoulder - .2, .01], [.045, .72, .2], [0, 0, -.5]);
      }
    }
    if (type === 'mage') B.add('barrel', 0xd8c06a, [0, hip + .06, 0], [.28, .045, .19]);
    if (type === 'demon') for (const sd of [-1, 1]) B.add('cone', 0xc6ad86, [sd * .14, headY + .28, -.025], [.055, .27, .06], [0, 0, -sd * .3], 'horn');
    if (ghost) B.add('cone', p.tunic, [0, .4, 0], [.34, .85, .26]);
    const body = B.build();
    // --- piernas y brazos ---
    const L = new Baker();
    L.add('limb', legColor, [0, 0, 0], [skeleton ? .045 : .075, hip - .055, .08]);
    if (!skeleton) {
      L.add('barrel', 0x403c35, [0, -hip + .13, 0], [.088, .15, .098], null, 'boot');
      L.add('gem', 0x34302a, [0, -hip + .06, .04], [.09, .06, .12]);
      L.add('barrel', shade(legColor, 1.35), [0, -hip + .215, 0], [.09, .028, .1]);
    }
    const A = new Baker();
    A.add('limb', skin, [0, 0, 0], [skeleton ? .038 : .065, .39, .07]);
    if (!skeleton) {
      A.add('barrel', tunic, [0, -.09, 0], [.08, .2, .085]);
      A.add('barrel', tunicLight, [0, -.2, 0], [.076, .03, .082]);
      A.add('gem', skin, [0, -.4, .005], [.055, .06, .055]);
    }
    cached = { body, leg: L.build(), arm: A.build() };
    humanoidCache.set(key, cached);
  }
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .95, flatShading: true });
  mat.userData.base = mat.color.clone();
  if (ghost) { mat.transparent = true; mat.opacity = .68; mat.depthWrite = false; }
  tintTargets.push({ material: mat });
  const mk = (name, c, position, parent) => {
    const m = new THREE.Mesh(c.geo, mat); m.name = name; m.castShadow = true; m.userData.features = c.features;
    if (position) m.position.set(...position);
    parent.add(m); return m;
  };
  const pivot = (name, c, position) => { const g = new THREE.Group(); g.name = name; g.position.set(...position); root.add(g); mk(name + '-mesh', c, null, g); return g; };
  const bodyMesh = mk('body', cached.body, null, root);
  root.userData.features = [...cached.body.features, ...cached.leg.features];
  const legL = pivot('left-leg', cached.leg, [-.12 * width, hip, 0]), legR = pivot('right-leg', cached.leg, [.12 * width, hip, 0]);
  const armL = pivot('left-arm', cached.arm, [-.29 * width, shoulder, 0]), armR = pivot('right-arm', cached.arm, [.29 * width, shoulder, 0]);
  if (type === 'mage') {
    part('hat-brim', 'barrel', p.tunic, [0, headY + .22, 0], [.29, .045, .27]);
    part('wizard-hat', 'cone', p.tunic, [0, headY + .42, 0], [.21, .42, .21]);
  }
  if (type === 'fairy') for (const side of [-1, 1]) { const w = wing(side, shoulder, -.16, 0xbce8df); w.scale.y = .25; w.rotation.z = side * .6; }
  void materials;
  return { root, legL, legR, armL, armR, torso: bodyMesh, head: bodyMesh, tintTargets, kind: p.kind };
}
