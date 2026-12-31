import {it,expect} from 'vitest';
import * as THREE from 'three';
import {buildCreatureModel,attachWeapon,detachWeapon,creatureAssetReady} from '../../js/models.js';

it('keeps every creature procedural, bounded in triangles and independent of imported assets',()=>{
  for(const type of ['human','orc','elf','dwarf','mage','fairy','zombie','skeleton','demon','ghost','alien','dragon','herbivore','carnivore','boar','bear','fish']){
    const model=buildCreatureModel(type);let triangles=0;
    model.root.traverse(o=>{if(o.isMesh){triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;expect(o.material.map).toBeNull();}});
    expect(triangles).toBeLessThan(type==='dragon'||['herbivore','carnivore','boar','bear','fish'].includes(type)?2000:7000);
    expect(new THREE.Box3().setFromObject(model.root).isEmpty()).toBe(false);
    expect(creatureAssetReady(type)).toBe(false);
    const other=buildCreatureModel(type);
    expect(other.tintTargets[0].material).not.toBe(model.tintTargets[0].material);
  }
});

it('retains racial features and unscaled weapon pivots through walking poses',()=>{
  for(const [type,feature] of [['orc','tusk'],['elf','pointed-ear'],['dwarf','beard'],['mage','wizard-hat'],['fairy','wing'],['demon','horn'],['dragon','wing']]){const m=buildCreatureModel(type);let has=!!m.root.getObjectByName(feature);m.root.traverse(o=>{if(o.userData.features?.includes(feature))has=true;});expect(has).toBe(true);}
  const human=buildCreatureModel('human');const weapon=attachWeapon(human,'sword');
  expect(weapon.parent).toBe(human.armR);expect(human.armR.scale.toArray()).toEqual([1,1,1]);
  human.legL.rotation.x=.5;human.armR.rotation.x=-.3;human.root.updateMatrixWorld(true);
  expect(human.root.userData.features).toContain('boot');expect(human.legL.userData.knee).toBeTruthy();expect(human.armR.userData.elbow).toBeTruthy();
  detachWeapon(human);expect(human.weapon).toBeNull();
});
