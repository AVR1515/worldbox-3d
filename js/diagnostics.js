const DEFAULT_COUNTS = Object.freeze({
  entities: 0,
  creatures: 0,
  settlements: 0,
  ships: 0,
  trees: 0,
  visibleCreatures: 0,
  culledCreatures: 0,
  detailedCreatures: 0,
  instancedCreatures: 0,
  simulationSteps: 0,
  droppedSimulationMs: 0,
});

function messageFromError(error) {
  if (error instanceof Error) return error.message || error.name;
  if (typeof error === 'string') return error;
  try { return JSON.stringify(error); } catch { return String(error); }
}

export class RuntimeDiagnostics {
  constructor({ version = 'dev', maxFrameSamples = 90, maxErrors = 20, now = () => Date.now() } = {}) {
    this.version = version;
    this.maxFrameSamples = maxFrameSamples;
    this.maxErrors = maxErrors;
    this.now = now;
    this.frameSamples = [];
    this.errors = [];
    this.counts = { ...DEFAULT_COUNTS };
    this.render = { calls: 0, triangles: 0, geometries: 0, textures: 0 };
    this.performance = {};
    this.cleanupGlobalHandlers = null;
  }

  sampleFrame(deltaSeconds, counts = {}, rendererInfo = {}, performance = {}) {
    this.performance = { ...performance };
    if (Number.isFinite(deltaSeconds) && deltaSeconds > 0) {
      this.frameSamples.push(deltaSeconds);
      if (this.frameSamples.length > this.maxFrameSamples) this.frameSamples.shift();
    }
    this.counts = { ...DEFAULT_COUNTS, ...counts };
    this.render = {
      calls: Number(rendererInfo.render?.calls) || 0,
      triangles: Number(rendererInfo.render?.triangles) || 0,
      geometries: Number(rendererInfo.memory?.geometries) || 0,
      textures: Number(rendererInfo.memory?.textures) || 0,
    };
    return this.snapshot();
  }

  recordError(error, source = 'runtime') {
    const entry = {
      time: this.now(),
      source,
      message: messageFromError(error),
      stack: error instanceof Error ? error.stack || '' : '',
    };
    // Un mismo error repetido en bucle (p. ej. uno por fotograma) suma al contador en vez de
    // llenar la lista y esconder los demás.
    const last = this.errors[this.errors.length - 1];
    if (last && last.source === entry.source && last.message === entry.message) {
      last.count = (last.count || 1) + 1;
      last.time = entry.time;
      return last;
    }
    entry.count = 1;
    this.errors.push(entry);
    if (this.errors.length > this.maxErrors) this.errors.shift();
    return entry;
  }

  // Registra también lo que el juego escribe con console.error / console.warn y la pérdida del
  // contexto WebGL (causa típica de una pantalla negra). Devuelve una función que lo deshace.
  installConsoleCapture(consoleObject = globalThis.console, canvas = null) {
    const originals = {};
    for (const level of ['error', 'warn']) {
      const original = consoleObject?.[level];
      if (typeof original !== 'function') continue;
      originals[level] = original;
      consoleObject[level] = (...args) => {
        try {
          const text = args.map(arg => arg instanceof Error ? (arg.stack || arg.message) : (typeof arg === 'string' ? arg : (() => { try { return JSON.stringify(arg); } catch { return String(arg); } })())).join(' ');
          if (!/^\[(window\.error|unhandledrejection)\]/.test(text)) this.recordError(text.slice(0, 600), `console.${level}`);
        } catch { /* nunca romper el registro del navegador */ }
        return original.apply(consoleObject, args);
      };
    }
    const onLost = event => { event.preventDefault?.(); this.recordError('Se perdió el contexto WebGL (la GPU descartó el dibujo)', 'webgl'); };
    const onRestored = () => this.recordError('Se restauró el contexto WebGL', 'webgl');
    canvas?.addEventListener?.('webglcontextlost', onLost);
    canvas?.addEventListener?.('webglcontextrestored', onRestored);
    return () => {
      for (const [level, original] of Object.entries(originals)) consoleObject[level] = original;
      canvas?.removeEventListener?.('webglcontextlost', onLost);
      canvas?.removeEventListener?.('webglcontextrestored', onRestored);
    };
  }

  clearErrors() { this.errors.length = 0; }

  // Informe de texto listo para pegar: versión, dispositivo, métricas clave y errores con su pila.
  buildReport(env = {}) {
    const s = this.snapshot();
    const pad = n => String(n).padStart(2, '0');
    const when = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
    const lines = [
      `Your World v${s.version}`,
      env.userAgent ? `Navegador: ${env.userAgent}` : null,
      env.screen ? `Pantalla: ${env.screen}` : null,
      env.quality ? `Calidad: ${env.quality}` : null,
      env.extra ? `Ajustes: ${env.extra}` : null,
      `FPS ${s.fps.toFixed(0)} · cuadro ${s.frameMs.toFixed(1)} ms (p95 ${s.p95FrameMs.toFixed(1)}, máx ${s.maxFrameMs.toFixed(1)})`,
      `Criaturas ${s.counts.creatures} · árboles ${s.counts.trees} · dibujos ${s.render.calls} · triángulos ${s.render.triangles}`,
      `GPU: ${s.performance.gpu || '—'} · buffer ${s.performance.buffer || '—'}`,
      '',
      s.errors.length ? `Errores (${s.errors.length}):` : 'Sin errores registrados.',
    ];
    for (const e of s.errors) {
      lines.push(`- [${when(e.time)}] ${e.source}${e.count > 1 ? ` ×${e.count}` : ''}: ${e.message}`);
      if (e.stack) lines.push(e.stack.split('\n').slice(0, 6).map(l => `    ${l.trim()}`).join('\n'));
    }
    return lines.filter(l => l !== null).join('\n');
  }

  installGlobalHandlers(target = globalThis, onError = null) {
    this.cleanupGlobalHandlers?.();
    const handleError = event => {
      const entry = this.recordError(event?.error || event?.message || 'Error desconocido', 'window.error');
      onError?.(entry);
    };
    const handleRejection = event => {
      const entry = this.recordError(event?.reason || 'Promesa rechazada', 'unhandledrejection');
      onError?.(entry);
    };
    target.addEventListener?.('error', handleError);
    target.addEventListener?.('unhandledrejection', handleRejection);
    this.cleanupGlobalHandlers = () => {
      target.removeEventListener?.('error', handleError);
      target.removeEventListener?.('unhandledrejection', handleRejection);
      this.cleanupGlobalHandlers = null;
    };
    return this.cleanupGlobalHandlers;
  }

  snapshot() {
    const total = this.frameSamples.reduce((sum, value) => sum + value, 0);
    const averageFrameSeconds = this.frameSamples.length ? total / this.frameSamples.length : 0;
    const sorted = [...this.frameSamples].sort((a, b) => a - b);
    const percentile = fraction => (sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] || 0) * 1000;
    return {
      version: this.version,
      fps: averageFrameSeconds ? 1 / averageFrameSeconds : 0,
      frameMs: averageFrameSeconds * 1000,
      medianFrameMs: percentile(0.5),
      p95FrameMs: percentile(0.95),
      p99FrameMs: percentile(0.99),
      maxFrameMs: percentile(1),
      samples: this.frameSamples.length,
      counts: { ...this.counts },
      render: { ...this.render },
      performance: { ...this.performance },
      errors: this.errors.map(entry => ({ ...entry })),
    };
  }
}
