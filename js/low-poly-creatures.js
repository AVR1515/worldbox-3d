import * as THREE from 'three';
import { buildHumanoidModel } from './humanoid-builder.js';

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

  return buildHumanoidModel(type, p, sex, { root, tintTargets });
}
