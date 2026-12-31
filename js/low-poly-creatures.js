import * as THREE from 'three';
import { buildHumanoidModel } from './humanoid-builder.js';
import { buildQuadruped, buildFish } from './animal-builder.js';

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
  if(p.kind==='fish') return buildFish(p, root, tintTargets);
  if(p.kind==='quad') return buildQuadruped(type, p, root, tintTargets);

  return buildHumanoidModel(type, p, sex, { root, tintTargets });
}
