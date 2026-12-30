// Hidrología del terreno: erosión hidráulica y redes de ríos reales.
//
// 1. erodeTerrain(): gotas de lluvia que arrancan material de las pendientes y lo depositan abajo.
//    Talla valles en V, suaviza las laderas y deja crestas más naturales que el ruido solo.
// 2. computeRivers(): rellena las cuencas (Priority-Flood), calcula la dirección del agua y el
//    caudal acumulado de cada celda. Las celdas con mucho caudal son ríos: nacen como arroyos en las
//    laderas, se juntan en afluentes y crecen aguas abajo. Excava un cauce en U con orillas y
//    deja una superficie de agua que nunca sube corriente abajo. Las cuencas cerradas hondas
//    se convierten en lagos que desbordan por su punto más bajo.
//
// Todo opera sobre arrays tipados (sin THREE) para poder ejecutarse en un worker y probarse aislado.

const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const D8_DIST = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];

function makeRandom(seed) {
  let state = (Math.floor(Number(seed) * 2654435761) ^ 0x9e3779b9) >>> 0 || 1;
  return () => {
    state ^= state << 13; state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

// Montículo binario mínimo sobre (clave, índice): sin objetos para que valga en mapas de 500k celdas.
class MinHeap {
  constructor(capacity) { this.keys = new Float64Array(capacity); this.vals = new Int32Array(capacity); this.size = 0; }
  push(key, val) {
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= key) break;
      this.keys[i] = this.keys[p]; this.vals[i] = this.vals[p];
      i = p;
    }
    this.keys[i] = key; this.vals[i] = val;
  }
  pop() {
    const top = this.vals[0];
    const key = this.keys[--this.size], val = this.vals[this.size];
    if (this.size > 0) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= this.size) break;
        if (c + 1 < this.size && this.keys[c + 1] < this.keys[c]) c++;
        if (this.keys[c] >= key) break;
        this.keys[i] = this.keys[c]; this.vals[i] = this.vals[c];
        i = c;
      }
      this.keys[i] = key; this.vals[i] = val;
    }
    return top;
  }
}

// ---------------------------------------------------------------------------------------------
// Erosión hidráulica por gotas (variante del método clásico de Beyer). Modifica `height` in situ.
// ---------------------------------------------------------------------------------------------
export function erodeTerrain(height, size, { seed = 1, waterLevel = 5, maxHeight = 24, strength = 1, droplets = null } = {}) {
  const V = size + 1;
  const random = makeRandom(seed + 7919);
  const count = droplets ?? Math.min(260000, Math.round(size * size * 0.9 * strength));
  const INERTIA = 0.06, CAPACITY = 5, MIN_SLOPE = 0.012, DEPOSIT = 0.32, ERODE = 0.34, EVAPORATE = 0.014, GRAVITY = 4, LIFETIME = 38;
  const floor = waterLevel + 0.45;                 // no se erosiona el fondo marino ni la playa
  const RADIUS = 2;
  // Pesos del pincel de erosión (la gota arranca de varias celdas, no de una: valles suaves y no zanjas).
  const brush = [];
  let weightSum = 0;
  for (let dz = -RADIUS; dz <= RADIUS; dz++) for (let dx = -RADIUS; dx <= RADIUS; dx++) {
    const d = Math.hypot(dx, dz);
    if (d > RADIUS) continue;
    const w = Math.max(0, RADIUS + 0.4 - d);
    brush.push([dx, dz, w]); weightSum += w;
  }
  for (const b of brush) b[2] /= weightSum;

  const sample = (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z);
    const fx = x - ix, fz = z - iz;
    const i = iz * V + ix;
    const h00 = height[i], h10 = height[i + 1], h01 = height[i + V], h11 = height[i + V + 1];
    return {
      h: h00 * (1 - fx) * (1 - fz) + h10 * fx * (1 - fz) + h01 * (1 - fx) * fz + h11 * fx * fz,
      gx: (h10 - h00) * (1 - fz) + (h11 - h01) * fz,
      gz: (h01 - h00) * (1 - fx) + (h11 - h10) * fx,
    };
  };

  for (let n = 0; n < count; n++) {
    let x = 2 + random() * (size - 4), z = 2 + random() * (size - 4);
    // Solo nacen gotas en tierra firme: lo que cae al mar no esculpe nada.
    if (height[Math.floor(z) * V + Math.floor(x)] < floor) continue;
    let dirX = 0, dirZ = 0, speed = 1, water = 1, sediment = 0;
    for (let life = 0; life < LIFETIME; life++) {
      const ix = Math.floor(x), iz = Math.floor(z);
      if (ix < 1 || iz < 1 || ix >= size - 1 || iz >= size - 1) break;
      const here = sample(x, z);
      dirX = dirX * INERTIA - here.gx * (1 - INERTIA);
      dirZ = dirZ * INERTIA - here.gz * (1 - INERTIA);
      const len = Math.hypot(dirX, dirZ);
      if (len < 1e-6) break;
      dirX /= len; dirZ /= len;
      const nx = x + dirX, nz = z + dirZ;
      if (nx < 1 || nz < 1 || nx >= size - 1 || nz >= size - 1) break;
      const next = sample(nx, nz);
      const dh = next.h - here.h;
      if (here.h < floor && dh <= 0) break;
      const capacity = Math.max(-dh, MIN_SLOPE) * speed * water * CAPACITY;
      if (sediment > capacity || dh > 0) {
        // Deposita: rellena el hoyo si sube, o suelta el exceso de carga.
        const amount = dh > 0 ? Math.min(dh, sediment) : (sediment - capacity) * DEPOSIT;
        sediment -= amount;
        const fx = x - ix, fz = z - iz, i = iz * V + ix;
        height[i] += amount * (1 - fx) * (1 - fz);
        height[i + 1] += amount * fx * (1 - fz);
        height[i + V] += amount * (1 - fx) * fz;
        height[i + V + 1] += amount * fx * fz;
      } else {
        // Erosiona (nunca más que la propia pendiente, para no abrir pozos).
        const amount = Math.min((capacity - sediment) * ERODE, -dh);
        for (const [dx, dz, w] of brush) {
          const cx = ix + dx, cz = iz + dz;
          if (cx < 0 || cz < 0 || cx >= V || cz >= V) continue;
          const ci = cz * V + cx;
          if (height[ci] < floor) continue;
          const take = Math.min(amount * w, Math.max(0, height[ci] - floor));
          height[ci] -= take;
          sediment += take;
        }
      }
      speed = Math.sqrt(Math.max(0.01, speed * speed - dh * GRAVITY));
      water *= 1 - EVAPORATE;
      x = nx; z = nz;
    }
  }
  // Seguridad numérica: la erosión redistribuye material, jamás debe salirse del rango del juego.
  for (let i = 0; i < height.length; i++) height[i] = Math.max(0, Math.min(maxHeight, height[i]));
  return height;
}

// ---------------------------------------------------------------------------------------------
// Ríos y lagos.
// ---------------------------------------------------------------------------------------------
// Devuelve { riverMask, riverHeight, changed } y excava `height` e incrementa `moisture` in situ.
//   riverMask:   1 en celdas con agua de río/lago (water surface en riverHeight).
//   riverHeight: cota de la superficie del agua (siempre ≥ nivel del mar donde hay máscara).
export function computeRivers({ height, moisture, size, waterLevel = 5, seed = 1, density = 1, lakes = true }) {
  const V = size + 1, N = V * V;
  const riverMask = new Uint8Array(N), riverHeight = new Float32Array(N);
  const isSea = i => height[i] <= waterLevel;

  // --- 1. Priority-Flood: superficie "rellena" y árbol de drenaje hacia el mar / el borde del mundo ---
  const filled = new Float64Array(N);
  const parent = new Int32Array(N).fill(-1);
  const visited = new Uint8Array(N);
  const order = new Int32Array(N);
  let orderLen = 0;
  const heap = new MinHeap(N + 8);
  const seedCell = i => { visited[i] = 1; filled[i] = height[i]; heap.push(filled[i], i); };
  for (let z = 0; z < V; z++) for (let x = 0; x < V; x++) {
    const i = z * V + x;
    if (x === 0 || z === 0 || x === size || z === size || isSea(i)) seedCell(i);
  }
  const EPS = 1e-4;
  while (heap.size) {
    const c = heap.pop();
    order[orderLen++] = c;
    const cx = c % V, cz = (c - cx) / V;
    for (let d = 0; d < 8; d++) {
      const nx = cx + D8[d][0], nz = cz + D8[d][1];
      if (nx < 0 || nz < 0 || nx >= V || nz >= V) continue;
      const n = nz * V + nx;
      if (visited[n]) continue;
      visited[n] = 1;
      filled[n] = Math.max(height[n], filled[c] + EPS);
      parent[n] = c;
      heap.push(filled[n], n);
    }
  }

  const changed = new Set();
  // --- 2b. Cuencas cerradas: las pequeñas y hondas son lagos; las grandes y someras se rellenan de
  // sedimento hasta casi el nivel de desborde (llanura aluvial) para que no aparezca un mar interior. ---
  const lakeBasins = [];
  if (lakes) {
    const basin = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      if (filled[i] - height[i] >= 0.4 && filled[i] > waterLevel + 1.0 && !isSea(i)) basin[i] = 1;
    }
    const seen = new Uint8Array(N);
    const stack = [];
    const maxLake = Math.max(30, size * size * 0.0045);
    for (let i = 0; i < N; i++) {
      if (!basin[i] || seen[i]) continue;
      const cells = [];
      let deepest = 0;
      stack.push(i); seen[i] = 1;
      while (stack.length) {
        const c = stack.pop(); cells.push(c);
        deepest = Math.max(deepest, filled[c] - height[c]);
        const cx = c % V, cz = (c - cx) / V;
        for (let d = 0; d < 8; d++) {
          const nx = cx + D8[d][0], nz = cz + D8[d][1];
          if (nx < 0 || nz < 0 || nx >= V || nz >= V) continue;
          const n = nz * V + nx;
          if (basin[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
        }
      }
      const isLake = cells.length >= 12 && cells.length <= maxLake && deepest >= 0.9;
      if (isLake) lakeBasins.push(cells);
      else for (const c of cells) {
        // Llanura aluvial: deja una leve depresión para que el río la cruce sin inundarla.
        const target = filled[c] - 0.18;
        if (height[c] < target) { height[c] = target; changed.add(c); }
      }
    }
  }

  // --- 2. Caudal acumulado (cada celda aporta 1; se suma aguas abajo en orden inverso al de vaciado) ---
  const acc = new Float32Array(N).fill(1);
  for (let k = orderLen - 1; k >= 0; k--) {
    const c = order[k], p = parent[c];
    if (p >= 0) acc[p] += acc[c];
  }

  // --- 3. Qué celdas son río. Más húmedo = más ríos; el umbral crece con el área del mapa. ---
  const threshold = Math.max(60, Math.min(520, size * size * 0.0085)) / Math.max(0.3, density);
  const isRiver = new Uint8Array(N);
  for (let k = 0; k < orderLen; k++) {
    const c = order[k];
    if (height[c] <= waterLevel + 0.04 || parent[c] < 0) continue;
    const cx = c % V, cz = (c - cx) / V;
    if (cx < 3 || cz < 3 || cx > size - 3 || cz > size - 3) continue;
    const wet = 0.35 + 1.3 * (moisture ? moisture[c] : 0.5);
    if (acc[c] * wet >= threshold) isRiver[c] = 1;
  }
  // Un río no se corta a medias: si una celda es río, su desagüe también, hasta llegar al mar.
  for (let k = orderLen - 1; k >= 0; k--) {
    const c = order[k];
    if (!isRiver[c]) continue;
    const p = parent[c];
    if (p >= 0 && height[p] > waterLevel + 0.04) {
      const px = p % V, pz = (p - px) / V;
      if (px >= 2 && pz >= 2 && px <= size - 2 && pz <= size - 2) isRiver[p] = 1;
    }
  }
  const riverCells = [];
  for (let c = 0; c < N; c++) if (isRiver[c]) riverCells.push(c);

  // --- 4. Superficie de agua que solo baja corriente abajo (de más alto a más bajo) ---
  const bankH = new Float32Array(N);       // cota original de la orilla
  const depthOf = new Float32Array(N);
  const surface = new Float32Array(N).fill(Infinity);
  riverCells.sort((a, b) => filled[b] - filled[a]);
  for (const c of riverCells) {
    bankH[c] = height[c];
    const strength = acc[c] / threshold;
    depthOf[c] = Math.min(1.45, 0.5 + 0.3 * Math.log2(1 + strength));
  }
  for (const c of riverCells) {
    const raw = Math.min(height[c], filled[c]) - depthOf[c] * 0.42;
    let s = Math.min(raw, surface[c]);
    s = Math.max(waterLevel + 0.035, s);
    surface[c] = s;
    const p = parent[c];
    if (p >= 0) surface[p] = Math.min(surface[p], s);
  }

  // Suavizado: sin escalones ni picos entre celdas vecinas, la lámina baja en una pendiente continua.
  {
    const tmp = new Float32Array(N);
    for (let pass = 0; pass < 6; pass++) {
      for (const c of riverCells) {
        const cx = c % V, cz = (c - cx) / V;
        let sum = surface[c] * 2, w = 2;
        for (let d = 0; d < 8; d++) {
          const n = (cz + D8[d][1]) * V + cx + D8[d][0];
          if (isRiver[n] && Number.isFinite(surface[n])) { sum += surface[n]; w++; }
        }
        tmp[c] = Math.max(waterLevel + 0.035, sum / w);
      }
      for (const c of riverCells) surface[c] = tmp[c];
    }
  }

  // --- 5. Excavar el cauce: núcleo plano de ancho variable y orillas inclinadas ---
  const best = new Map();                   // celda -> { r, c } (el río más cercano)
  for (const c of riverCells) {
    const strength = acc[c] / threshold;
    const p = parent[c];
    const slope = p >= 0 ? Math.abs(height[c] - height[p]) / (Math.hypot((c % V) - (p % V), Math.floor(c / V) - Math.floor(p / V)) || 1) : 0;
    // Tramos empinados: cauce más estrecho (cascada) en vez de una cinta ancha que baja escalones.
    const core = Math.max(0.5, Math.min(2.1, (0.5 + 0.38 * Math.sqrt(strength)) / (1 + slope * 1.3)));   // semiancho del cauce en celdas
    const reach = core + 2.2;
    const cx = c % V, cz = (c - cx) / V, R = Math.ceil(reach);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const x = cx + dx, z = cz + dz;
      if (x < 1 || z < 1 || x >= size || z >= size) continue;
      const r = Math.hypot(dx, dz);
      if (r > reach) continue;
      const i = z * V + x;
      const prev = best.get(i);
      const score = r - core;
      if (!prev || score < prev.score) best.set(i, { r, c, core, score });
    }
  }
  for (const [i, { r, c, core }] of best) {
    const water = surface[c];
    if (!Number.isFinite(water)) continue;
    const bed = water - Math.max(0.28, depthOf[c] * 0.58);
    const slope = 0.85;
    const target = r <= core ? bed : bed + (r - core) * slope + (water - bed) * 0.2;
    if (height[i] > target) {
      // El suelo cede hacia el cauce; los bordes mezclan con el terreno original para que no haya escalón.
      const blend = r <= core ? 1 : 1 - Math.pow((r - core) / (2.2), 2) * 0.35;
      height[i] = height[i] + (target - height[i]) * Math.min(1, blend);
      changed.add(i);
    }
    if (moisture) moisture[i] = Math.min(1, moisture[i] + Math.max(0, 0.55 - r * 0.12));
    if (r <= core && water > waterLevel + 0.02 && height[i] < water - 0.04) {
      riverMask[i] = 1; riverHeight[i] = water;
    }
  }

  // --- 6. Lagos: las cuencas pequeñas y hondas detectadas antes de excavar se llenan de agua ---
  for (const lakeCells of lakeBasins) {
    for (const c of lakeCells) {
      if (riverMask[c] && riverHeight[c] >= filled[c]) continue;
      riverMask[c] = 1; riverHeight[c] = Math.max(riverHeight[c], filled[c]);
      if (moisture) moisture[c] = Math.min(1, moisture[c] + 0.5);
    }
  }
  // Lámina final continua: se promedia la cota del agua entre celdas de río vecinas (sin picos ni
  // escalones entre tramos) y las celdas que quedan por encima del agua pasan a ser orilla seca.
  {
    const cells = [];
    for (let i = 0; i < N; i++) if (riverMask[i]) cells.push(i);
    const tmp = new Float32Array(N);
    for (let pass = 0; pass < 5; pass++) {
      for (const c of cells) {
        const cx = c % V, cz = (c - cx) / V;
        let sum = riverHeight[c] * 2, w = 2;
        for (let d = 0; d < 8; d++) {
          const n = (cz + D8[d][1]) * V + cx + D8[d][0];
          if (n >= 0 && n < N && riverMask[n]) { sum += riverHeight[n]; w++; }
        }
        tmp[c] = sum / w;
      }
      for (const c of cells) riverHeight[c] = tmp[c];
    }
    addWaterfalls(height, riverMask, riverHeight, size, waterLevel);
    // Tramos casi verticales (>70°) quedan como barranco seco; los empinados moderados se mantienen como cascada.
    const steep = [];
    for (const c of cells) {
      const cx = c % V, cz = (c - cx) / V;
      let g = 0;
      for (let d = 0; d < 8; d++) {
        const n = (cz + D8[d][1]) * V + cx + D8[d][0];
        if (n >= 0 && n < N && riverMask[n]) g = Math.max(g, Math.abs(riverHeight[c] - riverHeight[n]) / Math.hypot(D8[d][0], D8[d][1]));
      }
      if (g > 2.8 && riverHeight[c] > waterLevel + 1.2) steep.push(c);
    }
    for (const c of steep) { riverMask[c] = 0; riverHeight[c] = 0; }
    for (const c of cells) {
      if (!riverMask[c]) continue;
      if (riverHeight[c] <= waterLevel + 0.02 || height[c] >= riverHeight[c] - 0.03) { riverMask[c] = 0; riverHeight[c] = 0; }
    }
  }
  // Un hilo de agua de un solo píxel suelto no vale: se quita el ruido.
  for (let z = 1; z < size; z++) for (let x = 1; x < size; x++) {
    const i = z * V + x;
    if (!riverMask[i]) continue;
    let n = 0;
    for (let d = 0; d < 8; d++) if (riverMask[(z + D8[d][1]) * V + x + D8[d][0]]) n++;
    if (n === 0) { riverMask[i] = 0; riverHeight[i] = 0; }
  }
  return { riverMask, riverHeight, changed, filled, acc, threshold, count: riverCells.length };
}

// Cascadas: en los tramos de montaña con más desnivel (≥1.1 en 8 celdas río abajo) la lámina cae de golpe en un
// escalón y queda una poza plana aguas abajo (el lecho se excava para alojarla). El resto del río no cambia.
function addWaterfalls(height, riverMask, riverHeight, size, waterLevel) {
  const V = size + 1, N = V * V, K = 8;
  const down = c => {
    const cx = c % V, cz = (c - cx) / V; let best = -1, bh = riverHeight[c] - 1e-4;
    for (let d = 0; d < 8; d++) {
      const x = cx + D8[d][0], z = cz + D8[d][1]; if (x < 1 || z < 1 || x >= size || z >= size) continue;
      const n = z * V + x; if (riverMask[n] && riverHeight[n] < bh) { bh = riverHeight[n]; best = n; }
    }
    return best;
  };
  const cands = [];
  for (let c = 0; c < N; c++) {
    if (!riverMask[c] || riverHeight[c] < waterLevel + 4) continue;
    let cur = c, ok = true;
    for (let k = 0; k < K; k++) { cur = down(cur); if (cur < 0) { ok = false; break; } }
    if (!ok) continue;
    const drop = riverHeight[c] - riverHeight[cur];
    if (drop >= 1.1) cands.push([drop, c]);
  }
  cands.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const maxFalls = Math.ceil(size * size / 18000) + 1, taken = [];
  for (const [, c] of cands) {
    if (taken.length >= maxFalls) break;
    const cx = c % V, cz = (c - cx) / V;
    if (taken.some(([x, z]) => Math.abs(x - cx) < 16 && Math.abs(z - cz) < 16)) continue;
    const chain = []; let cur = c;
    for (let k = 0; k < K; k++) { cur = down(cur); chain.push(cur); }
    const pool = Math.max(riverHeight[chain[K - 1]], riverHeight[c] - 2.4);
    for (const p of chain) {
      const px = p % V, pz = (p - px) / V;
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const n = (pz + dz) * V + px + dx;
        if (n < 0 || n >= N || !riverMask[n] || n === c) continue;
        if (riverHeight[n] > pool) { riverHeight[n] = pool; }
        if (height[n] > pool - 0.5) height[n] = pool - 0.5;
      }
    }
    taken.push([cx, cz]);
  }
}
