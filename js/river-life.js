import * as THREE from 'three';
const _foamDim = new THREE.Color(0.5, 0.52, 0.52), _foamFull = new THREE.Color(1, 1, 1), CONFIG_WL = 5, _rockColor = new THREE.Color();

// Objetos que flotan y son arrastrados por la corriente (hojas y troncos). Solo cosmético: no usa el RNG
// de la simulación. Se reaparecen cerca de la cámara para que siempre haya algo que ver donde se mira.
const LEAVES = 70, LOGS = 16, VIEW_RADIUS = 90, MAX_ROCKS = 260, SPRAY_MAX = 700, SPRAY_PER_FALL = 28;
const rockHash = (x, z) => { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); };

let _mistTex = null;
function mistTexture() {
  if (_mistTex || typeof document === 'undefined') return _mistTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); if (!g) return null;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,.9)'); grad.addColorStop(.35, 'rgba(255,255,255,.35)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  _mistTex = new THREE.CanvasTexture(c); return _mistTex;
}
let _foamTex = null;
function foamTexture() {
  if (_foamTex || typeof document === 'undefined') return _foamTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); if (!g) return null;
  const grad = g.createRadialGradient(32, 32, 6, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,255,255,.55)'); grad.addColorStop(.4, 'rgba(255,255,255,.8)'); grad.addColorStop(.75, 'rgba(255,255,255,.35)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${.1 + (i % 4) * .08})`; g.beginPath(); g.arc(8 + (i * 37) % 48, 8 + (i * 53) % 48, 1 + i % 3, 0, 6.3); g.fill(); }
  _foamTex = new THREE.CanvasTexture(c); return _foamTex;
}

export class RiverLife {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group(); this.group.name = 'River life';
    world.group.add(this.group);
    const leafGeo = new THREE.CircleGeometry(0.13, 5); leafGeo.rotateX(-Math.PI / 2);
    const logGeo = new THREE.CylinderGeometry(0.07, 0.08, 1, 5); logGeo.rotateZ(Math.PI / 2);
    this.leafMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    this.logMat = new THREE.MeshLambertMaterial({ color: 0x6b5238 });
    this.leaves = new THREE.InstancedMesh(leafGeo, this.leafMat, LEAVES);
    this.logs = new THREE.InstancedMesh(logGeo, this.logMat, LOGS);
    for (const m of [this.leaves, this.logs]) { m.frustumCulled = false; m.castShadow = false; m.count = 0; this.group.add(m); }
    const palette = [0x8a9a3a, 0xb8872e, 0x6f8c3a, 0xa8552a, 0x9aa04a].map(c => new THREE.Color(c));
    for (let i = 0; i < LEAVES; i++) this.leaves.setColorAt(i, palette[i % palette.length]);
    // Rocas en el cauce: la corriente rompe en ellas con una mancha de espuma aguas abajo.
    this.rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: 0x8b8a84 }), MAX_ROCKS);
    this.foam = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: foamTexture(), transparent: true, depthWrite: false, opacity: .85, fog: true }), MAX_ROCKS);
    for (const m of [this.rocks, this.foam]) { m.frustumCulled = false; m.count = 0; this.group.add(m); }
    this.rocks.castShadow = true; this.foam.renderOrder = 2;
    // Bruma y salpicaduras en la base de las cascadas (partículas aditivas que suben y se desvanecen).
    this.fallSites = [];
    this.sprayGeo = new THREE.BufferGeometry();
    this.sprayGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPRAY_MAX * 3), 3));
    this.sprayGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPRAY_MAX * 3), 3));
    this.spray = new THREE.Points(this.sprayGeo, new THREE.PointsMaterial({ map: mistTexture(), size: 0.75, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.spray.frustumCulled = false; this.spray.renderOrder = 3; this.spray.visible = false; this.group.add(this.spray);
    this.items = [];
    for (let i = 0; i < LEAVES + LOGS; i++) this.items.push({ x: 0, z: 0, yaw: 0, spin: 0, phase: Math.random() * 6.28, log: i >= LEAVES, alive: false, scale: 0.8 + Math.random() * 0.8 });
    this.cells = [];
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0); this._t = 0;
  }

  // Lista de celdas de agua en movimiento, para reaparecer objetos.
  rebuild() {
    const w = this.world, cells = [];
    for (let z = 1; z < w.size; z++) for (let x = 1; x < w.size; x++) {
      const i = z * w.verts + x;
      if (w.riverMask[i] && Math.hypot(w.riverFlow?.[i * 2] || 0, w.riverFlow?.[i * 2 + 1] || 0) > 0.3) cells.push(i);
    }
    this.cells = cells;
    // Colocación determinista de rocas (misma semilla → mismas rocas) en tramos con corriente y algo de fondo.
    const m4 = this._m, q = this._q, pos = this._p, sc = this._s, up = this._up;
    let n = 0;
    for (const i of cells) {
      if (n >= MAX_ROCKS) break;
      const x = i % w.verts, z = Math.floor(i / w.verts);
      if (rockHash(x, z) > 0.09) continue;
      const surface = w.riverHeight[i];
      if (surface < CONFIG_WL + 0.6 || surface - w.height[i] < 0.4) continue;
      // Solo bien dentro del cauce (vecinos a 2 celdas también son agua): la espuma no debe salirse a la orilla.
      let inside = true;
      for (let dz = -2; dz <= 2 && inside; dz++) for (let dx = -2; dx <= 2; dx++) if (!w.riverMask[i + dz * w.verts + dx]) { inside = false; break; }
      if (!inside) continue;
      const fx = w.riverFlow[i * 2], fz = w.riverFlow[i * 2 + 1], sp = Math.hypot(fx, fz) || 1;
      const r = 0.2 + rockHash(z, x) * 0.26, wx = x - w.half + (rockHash(x + 1, z) - .5) * .6, wz = z - w.half + (rockHash(x, z + 1) - .5) * .6;
      q.setFromAxisAngle(up, rockHash(x, z + 7) * 6.28);
      pos.set(wx, surface - r * 0.1, wz); sc.set(r * 1.2, r * 0.9, r);
      m4.compose(pos, q, sc); this.rocks.setMatrixAt(n, m4);
      this.rocks.setColorAt(n, _rockColor.setHSL(.09, .06, .36 + rockHash(x + 3, z) * .2));
      // Espuma alargada aguas abajo de la roca.
      q.setFromAxisAngle(up, Math.atan2(fx / sp, fz / sp) + Math.PI / 2 * 0);
      pos.set(wx + fx / sp * r * 1.9, surface + 0.02, wz + fz / sp * r * 1.9); sc.set(r * 4.6, 1, r * 3.0);
      q.setFromAxisAngle(up, Math.atan2(fx, fz) - Math.PI / 2); m4.compose(pos, q, sc); this.foam.setMatrixAt(n, m4); this.foam.setColorAt(n, _foamFull);
      n++;
    }
    // Cascadas: donde la lámina cae con fuerza entre celdas vecinas, bruma/espuma ancha en la base del salto.
    this.rocks.count = n;
    let falls = 0; this.fallSites.length = 0;
    for (const i of cells) {
      if (n >= MAX_ROCKS) break;
      const x = i % w.verts, z = Math.floor(i / w.verts), h0 = w.riverHeight[i];
      let g = 0, lx = 0, lz = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const j = i + dz * w.verts + dx; if (!w.riverMask[j]) continue;
        const d = (h0 - w.riverHeight[j]) / Math.hypot(dx, dz);
        if (d > g) { g = d; lx = dx; lz = dz; }
      }
      if (g < 0.34 || rockHash(x + 11, z + 5) > 0.6) continue;
      const wx = x - w.half + lx * 0.5, wz = z - w.half + lz * 0.5, sz = 1.2 + Math.min(1.3, g * 1.3);
      q.setFromAxisAngle(up, rockHash(x, z + 3) * 6.28); pos.set(wx, h0 - g * 0.6 + 0.04, wz); sc.set(sz, 1, sz);
      m4.compose(pos, q, sc); this.foam.setMatrixAt(n, m4); this.foam.setColorAt(n, _foamDim); n++; falls++;
      this.fallSites.push({ x: wx, y: h0 - g * 0.6 + 0.1, z: wz, k: rockHash(x, z + 9) * 6.28 });
    }
    this.fallCount = falls;
    this.foam.count = n; if (this.foam.instanceColor) this.foam.instanceColor.needsUpdate = true;
    this.rocks.instanceMatrix.needsUpdate = this.foam.instanceMatrix.needsUpdate = true;
    if (this.rocks.instanceColor) this.rocks.instanceColor.needsUpdate = true;
    for (const it of this.items) it.alive = false;
  }

  _spawn(it, camera) {
    const w = this.world, cells = this.cells;
    if (!cells.length) return false;
    let best = -1, bestD = Infinity;
    for (let k = 0; k < 24; k++) {
      const i = cells[(Math.random() * cells.length) | 0];
      const x = i % w.verts - w.half, z = Math.floor(i / w.verts) - w.half;
      const d = camera ? Math.hypot(x - camera.position.x, z - camera.position.z) : 0;
      if (d < bestD) { bestD = d; best = i; }
    }
    const bx = best % w.verts - w.half, bz = Math.floor(best / w.verts) - w.half;
    it.x = bx + (Math.random() - 0.5) * 0.8; it.z = bz + (Math.random() - 0.5) * 0.8;
    it.yaw = Math.random() * 6.28; it.spin = (Math.random() - 0.5) * 0.8; it.alive = true;
    return true;
  }

  update(dt, camera) {
    const w = this.world;
    if (!w.riverMesh?.visible || !this.cells.length) { this.leaves.count = this.logs.count = 0; this.rocks.visible = this.foam.visible = this.spray.visible = false; return; }
    this.rocks.visible = this.foam.visible = true;
    // Salpicaduras: solo cerca de la cámara; posición y brillo salen del tiempo (sin estado por partícula).
    {
      const pos = this.sprayGeo.attributes.position, col = this.sprayGeo.attributes.color;
      let n = 0;
      for (const site of this.fallSites) {
        if (n + SPRAY_PER_FALL > SPRAY_MAX) break;
        if (camera && Math.hypot(site.x - camera.position.x, site.z - camera.position.z) > 110) continue;
        for (let k = 0; k < SPRAY_PER_FALL; k++) {
          const ph = (this._t * 0.55 + k / SPRAY_PER_FALL + site.k) % 1, a = k * 2.4 + site.k, r = 0.25 + ph * (0.7 + (k % 3) * 0.25);
          pos.setXYZ(n, site.x + Math.cos(a) * r, site.y + ph * (0.9 + (k % 4) * 0.25), site.z + Math.sin(a) * r);
          const f = Math.sin(ph * Math.PI) * 0.34; col.setXYZ(n, f, f, f * 1.02); n++;
        }
      }
      this.sprayGeo.setDrawRange(0, n); pos.needsUpdate = true; col.needsUpdate = true;
      this.spray.visible = n > 0;
    }
    this._t += dt;
    let nl = 0, ng = 0;
    for (const it of this.items) {
      if (!it.alive && !this._spawn(it, camera)) continue;
      const f = w.riverFlowAt(it.x, it.z);
      if (!f) { it.alive = false; continue; }
      it.x += f[0] * dt * 0.85; it.z += f[1] * dt * 0.85;
      if (it.log) it.yaw += (Math.atan2(f[0], f[1]) - it.yaw) * Math.min(1, dt * 0.8); else it.yaw += it.spin * dt;
      // Reaparecer cerca de la cámara cuando se aleja demasiado.
      if (camera && Math.hypot(it.x - camera.position.x, it.z - camera.position.z) > VIEW_RADIUS * 1.6) { it.alive = false; continue; }
      const gx = it.x + w.half, gz = it.z + w.half, ix = Math.round(gx), iz = Math.round(gz), idx = iz * w.verts + ix;
      const surface = w.riverHeight[idx] || w.heightAtWorld(it.x, it.z);
      const bob = Math.sin(this._t * 2.2 + it.phase) * 0.015;
      this._p.set(it.x, surface + 0.035 + bob, it.z);
      this._q.setFromAxisAngle(this._up, it.log ? it.yaw + Math.PI / 2 : it.yaw);
      if (it.log) { this._s.set(it.scale * 1.1, 1, 1); this._m.compose(this._p, this._q, this._s); this.logs.setMatrixAt(ng++, this._m); }
      else { this._s.set(it.scale, 1, it.scale); this._m.compose(this._p, this._q, this._s); this.leaves.setMatrixAt(nl++, this._m); }
    }
    this.leaves.count = nl; this.logs.count = ng;
    this.leaves.instanceMatrix.needsUpdate = true; this.logs.instanceMatrix.needsUpdate = true;
    if (this.leaves.instanceColor) this.leaves.instanceColor.needsUpdate = true;
  }

  dispose() {
    this.leaves.geometry.dispose(); this.logs.geometry.dispose(); this.leafMat.dispose(); this.logMat.dispose();
    this.leaves.dispose(); this.logs.dispose();
    this.rocks.geometry.dispose(); this.rocks.material.dispose(); this.rocks.dispose();
    this.foam.geometry.dispose(); this.foam.material.dispose(); this.foam.dispose();
    this.sprayGeo.dispose(); this.spray.material.dispose();
    this.world.group.remove(this.group);
  }
}
