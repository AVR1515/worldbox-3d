import { afterEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { CameraRig } from '../../js/camera.js';

afterEach(() => vi.unstubAllGlobals());

function makeRig() {
  vi.stubGlobal('window', { addEventListener() {} });
  const camera = new THREE.PerspectiveCamera(48, 1.5, 0.1, 1400);
  const rig = new CameraRig(camera, { addEventListener() {}, clientHeight: 800 }, new THREE.Vector3(0, 0, 0));
  return { camera, rig };
}

it('snaps on a zero-length update and glides (never overshoots) afterwards', () => {
  const { camera, rig } = makeRig();
  rig.distance = 60; rig.update(0);
  expect(camera.position.length()).toBeGreaterThan(55);
  rig.distance = 20;
  rig.update(1 / 60);
  const d1 = camera.position.length();
  expect(d1).toBeLessThan(60); expect(d1).toBeGreaterThan(20);
  for (let i = 0; i < 120; i++) rig.update(1 / 60);
  expect(camera.position.length()).toBeGreaterThan(19.5);
  expect(camera.position.length()).toBeLessThan(20.5);
});

it('multiplicative zoom respects the distance limits', () => {
  const { rig } = makeRig();
  rig.distance = 50;
  rig._zoomAt(0.01, 0, 0); expect(rig.distance).toBe(rig.minDist);
  rig._zoomAt(1000, 0, 0); expect(rig.distance).toBe(rig.maxDist);
});

it('grab-panning moves the target proportionally to distance', () => {
  const { rig } = makeRig();
  rig.update(0);
  rig.distance = 40; rig.update(0);
  const a = rig.target.clone(); rig._panPixels(100, 0);
  const near = rig.target.distanceTo(a);
  rig.target.copy(a); rig.distance = 120; rig.update(0);
  rig._panPixels(100, 0);
  expect(rig.target.distanceTo(a)).toBeGreaterThan(near * 2.5);
});

it('keeps the pivot on the ground and ignores keyboard movement when locked', () => {
  const { rig } = makeRig();
  rig.update(0, 100, () => 7);
  for (let i = 0; i < 90; i++) rig.update(1 / 60, 100, () => 7);
  expect(rig.target.y).toBeGreaterThan(6.9);
  rig.panDisabled = true; rig.keys.KeyW = true;
  const z = rig.target.z; rig.update(0.5, 100, () => 7);
  expect(rig.target.z).toBe(z);
});
