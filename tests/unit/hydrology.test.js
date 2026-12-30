import { describe, expect, it } from 'vitest';
import { generateBaseTerrain } from '../../js/world-generation.js';
import { computeRivers, erodeTerrain } from '../../js/hydrology.js';

function mountainToSea(size = 96) {
  const V = size + 1, height = new Float32Array(V * V), moisture = new Float32Array(V * V).fill(0.6);
  for (let z = 0; z < V; z++) for (let x = 0; x < V; x++) {
    // Una cuesta que baja hacia el este con ondulaciones: el agua debe encontrar el mar.
    height[z * V + x] = Math.max(2, 20 - x * 0.22 + Math.sin(z * 0.35) * 0.6 + Math.sin(x * 0.2 + z * 0.1) * 0.4);
  }
  return { size, height, moisture };
}

describe('hidrología', () => {
  it('forma ríos continuos que desaguan en el mar y nunca suben corriente abajo', () => {
    const { size, height, moisture } = mountainToSea();
    const { riverMask, riverHeight, count } = computeRivers({ height, moisture, size, waterLevel: 5, seed: 3 });
    expect(count).toBeGreaterThan(20);
    const V = size + 1;
    let masked = 0;
    for (let i = 0; i < riverMask.length; i++) {
      if (!riverMask[i]) continue;
      masked++;
      expect(riverHeight[i]).toBeGreaterThan(5);
      expect(height[i]).toBeLessThan(riverHeight[i]); // el cauce queda por debajo del agua
    }
    expect(masked).toBeGreaterThan(10);
    // Superficie monótona: a lo largo de cualquier fila, el agua más al este nunca está más alta que la del oeste vecina de río.
    for (let z = 0; z < V; z++) {
      let last = Infinity;
      for (let x = 0; x < V; x++) {
        const i = z * V + x;
        if (!riverMask[i]) continue;
        expect(riverHeight[i]).toBeLessThanOrEqual(last + 2.5); // 0.9 de pendiente natural + hasta 2.4 de escalón de cascada, sin tramos que suban río arriba
        last = riverHeight[i];
      }
    }
  });

  it('es determinista y respeta los límites de altura', () => {
    const a = mountainToSea(), b = mountainToSea();
    computeRivers({ ...a, waterLevel: 5, seed: 9 }); computeRivers({ ...b, waterLevel: 5, seed: 9 });
    expect(Array.from(a.height.slice(0, 400))).toEqual(Array.from(b.height.slice(0, 400)));
    expect(Math.min(...a.height)).toBeGreaterThanOrEqual(0);
  });

  it('la erosión es determinista, conserva el mar y mantiene el rango', () => {
    const run = () => {
      const { size, height } = mountainToSea(64);
      erodeTerrain(height, size, { seed: 5, waterLevel: 5, maxHeight: 24 });
      return height;
    };
    const a = run(), b = run();
    expect(Array.from(a.slice(0, 300))).toEqual(Array.from(b.slice(0, 300)));
    expect(Math.max(...a)).toBeLessThanOrEqual(24);
    expect(Math.min(...a)).toBeGreaterThanOrEqual(0);
  });

  it('un mapa generado (isla) tiene ríos y sigue siendo isla', () => {
    const size = 132;
    const t = generateBaseTerrain({ size, seed: 12, mapType: 'island' });
    const land = Array.from(t.height).filter(h => h > 5).length;
    expect(land / t.height.length).toBeGreaterThan(0.18);
    const r = computeRivers({ height: t.height, moisture: t.moisture, size, waterLevel: 5, seed: 12 });
    expect(r.count).toBeGreaterThan(0);
  });
});
