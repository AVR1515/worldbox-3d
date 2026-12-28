import { describe, it, expect } from 'vitest';
import { recommendSettings } from '../../js/device-profile.js';

describe('recommendSettings', () => {
  it('uses low quality on a modest phone', () => {
    expect(recommendSettings({ coarse: true, minScreen: 390, cores: 6, memory: 3 }).quality).toBe('low');
  });
  it('uses medium on a strong phone and on a tablet', () => {
    expect(recommendSettings({ coarse: true, minScreen: 430, cores: 8, memory: 6 }).quality).toBe('medium');
    expect(recommendSettings({ coarse: true, minScreen: 820, cores: 6 }).quality).toBe('medium');
  });
  it('uses high on a capable desktop and lower on a weak one', () => {
    expect(recommendSettings({ coarse: false, cores: 12, memory: 8 }).quality).toBe('high');
    expect(recommendSettings({ coarse: false, cores: 4 }).quality).toBe('medium');
    expect(recommendSettings({ coarse: false, cores: 2 }).quality).toBe('low');
  });
});
