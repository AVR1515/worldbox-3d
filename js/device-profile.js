// Perfil de calidad recomendado según el dispositivo. Solo se usa en el primer arranque (mientras el
// jugador no haya guardado ajustes propios): un móvil o tablet de gama media no debería empezar en «Alta».
export function recommendSettings({ coarse = false, minScreen = 1080, cores = 4, memory = null, dpr = 1 } = {}) {
  const lowMemory = memory != null && memory <= 2;
  if (coarse && minScreen <= 520) { // teléfono
    const strong = cores >= 8 && (memory == null || memory >= 4);
    return strong ? { quality: 'medium', populationLimit: 900 } : { quality: 'low', populationLimit: 600 };
  }
  if (coarse) { // tableta
    return cores >= 6 && !lowMemory ? { quality: 'medium', populationLimit: 1100 } : { quality: 'low', populationLimit: 800 };
  }
  // ordenador
  if (lowMemory || cores <= 2) return { quality: 'low', populationLimit: 800 };
  if (cores <= 4 || dpr >= 2.5) return { quality: 'medium', populationLimit: 1200 };
  return { quality: 'high', populationLimit: 1500 };
}

export function detectDevice(win = globalThis) {
  const nav = win.navigator || {};
  const coarse = !!win.matchMedia?.('(pointer: coarse)').matches;
  const screenW = win.screen?.width || win.innerWidth || 1280, screenH = win.screen?.height || win.innerHeight || 720;
  return { coarse, minScreen: Math.min(screenW, screenH), cores: nav.hardwareConcurrency || 4, memory: nav.deviceMemory ?? null, dpr: win.devicePixelRatio || 1 };
}
