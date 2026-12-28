import { describe, expect, it, vi } from 'vitest';
import { RuntimeDiagnostics } from '../../js/diagnostics.js';

describe('RuntimeDiagnostics', () => {
  it('conserva cuadros largos y calcula percentiles sobre una ventana acotada', () => {
    const diagnostics = new RuntimeDiagnostics({ maxFrameSamples: 100 });
    diagnostics.sampleFrame(9);
    for (let i = 1; i <= 100; i++) diagnostics.sampleFrame(i / 50);
    expect(diagnostics.snapshot()).toMatchObject({ samples: 100, medianFrameMs: 1000, p95FrameMs: 1900, p99FrameMs: 1980, maxFrameMs: 2000 });
  });
  it('calcula FPS y conserva las métricas más recientes', () => {
    const diagnostics = new RuntimeDiagnostics({ maxFrameSamples: 3 });
    diagnostics.sampleFrame(1 / 60, { entities: 12, creatures: 9 }, {
      render: { calls: 7, triangles: 450 },
      memory: { geometries: 4, textures: 2 },
    });
    diagnostics.sampleFrame(1 / 60, { entities: 14, creatures: 10 }, {
      render: { calls: 8, triangles: 500 },
      memory: { geometries: 5, textures: 3 },
    });

    const result = diagnostics.snapshot();
    expect(result.fps).toBeCloseTo(60, 4);
    expect(result.frameMs).toBeCloseTo(1000 / 60, 4);
    expect(result.counts).toMatchObject({ entities: 14, creatures: 10 });
    expect(result.render).toEqual({ calls: 8, triangles: 500, geometries: 5, textures: 3 });
  });

  it('limita el historial de errores y escucha fallos globales', () => {
    const listeners = new Map();
    const target = {
      addEventListener: vi.fn((name, handler) => listeners.set(name, handler)),
      removeEventListener: vi.fn((name) => listeners.delete(name)),
    };
    const diagnostics = new RuntimeDiagnostics({ maxErrors: 2, now: () => 100 });
    const onError = vi.fn();
    const cleanup = diagnostics.installGlobalHandlers(target, onError);

    listeners.get('error')({ message: 'uno' });
    listeners.get('unhandledrejection')({ reason: new Error('dos') });
    listeners.get('error')({ message: 'tres' });

    expect(diagnostics.snapshot().errors.map(error => error.message)).toEqual(['dos', 'tres']);
    expect(onError).toHaveBeenCalledTimes(3);
    cleanup();
    expect(target.removeEventListener).toHaveBeenCalledTimes(2);
  });
});

describe('registro de errores ampliado', () => {
  it('agrupa repeticiones consecutivas con un contador', async () => {
    const { RuntimeDiagnostics } = await import('../../js/diagnostics.js');
    const d = new RuntimeDiagnostics();
    d.recordError('boom', 'x'); d.recordError('boom', 'x'); d.recordError('otro', 'x');
    const errors = d.snapshot().errors;
    expect(errors.map(e => [e.message, e.count])).toEqual([['boom', 2], ['otro', 1]]);
  });

  it('captura console.error y console.warn y los restaura', async () => {
    const { RuntimeDiagnostics } = await import('../../js/diagnostics.js');
    const d = new RuntimeDiagnostics();
    const calls = [];
    const fake = { error: (...a) => calls.push(['error', ...a]), warn: (...a) => calls.push(['warn', ...a]) };
    const original = fake.error;
    const restore = d.installConsoleCapture(fake, null);
    fake.error('fallo', { a: 1 }); fake.warn('aviso');
    expect(d.snapshot().errors.map(e => e.source)).toEqual(['console.error', 'console.warn']);
    expect(calls.length).toBe(2);
    restore();
    expect(fake.error).toBe(original);
  });

  it('genera un informe con versión y errores', async () => {
    const { RuntimeDiagnostics } = await import('../../js/diagnostics.js');
    const d = new RuntimeDiagnostics({ version: '9.9.9' });
    d.recordError(new Error('kaput'), 'test');
    const report = d.buildReport({ userAgent: 'UA', quality: 'medium' });
    expect(report).toContain('Your World v9.9.9');
    expect(report).toContain('test: kaput');
    d.clearErrors();
    expect(d.snapshot().errors).toEqual([]);
  });
});
