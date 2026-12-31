import { it, expect } from 'vitest';
import * as THREE from 'three';
import { World } from '../../js/world.js';

it('árboles, arbustos y rocas grandes bloquean; el pasto y los huecos no', () => {
  const world = new World(new THREE.Scene(), { size: 16 });
  const [tx, tz] = world.gridToWorld(8, 8);
  world.treeState[world.idx(8, 8)] = 2;
  expect(world.blocksMovement(tx, tz, .22)).toBe(true);
  expect(world.blocksMovement(tx + .4, tz, .22)).toBe(true);   // junto al tronco
  expect(world.blocksMovement(tx + 1.2, tz, .22)).toBe(false); // ya fuera
  world._propColliders = new Map([[world.idx(4, 4), [{ x: -4, z: -4, r: .4 }]]]);
  expect(world.blocksMovement(-4.3, -4, .22)).toBe(true);
  expect(world.blocksMovement(-3, -4, .22)).toBe(false);
  world.dispose();
});
