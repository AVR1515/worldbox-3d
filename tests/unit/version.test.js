import { describe, it, expect } from 'vitest';
import { compareVersions, checkForUpdate, APP_VERSION } from '../../js/version.js';

describe('versiones', () => {
  it('compara semver', () => {
    expect(compareVersions('1.0.0', '0.9.9')).toBe(1);
    expect(compareVersions('v1.2.0', '1.10.0')).toBe(-1);
    expect(compareVersions('1.0.0', 'v1.0.0')).toBe(0);
  });
  it('detecta una versión más nueva', async () => {
    const r = await checkForUpdate(async () => ({ ok: true, json: async () => ({ version: '99.0.0', build: 'x' }) }));
    expect(r.available).toBe(true);
    expect(r.latest.version).toBe('99.0.0');
  });
  it('sin red no rompe', async () => {
    const r = await checkForUpdate(async () => { throw new Error('offline'); });
    expect(r).toEqual({ ok: false, available: false });
    expect(APP_VERSION).toBeTruthy();
  });
});
