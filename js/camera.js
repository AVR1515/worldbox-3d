import * as THREE from 'three';

export class CameraRig {
  constructor(camera, dom, target) {
    this.camera = camera;
    this.dom = dom;
    // `azimuth`, `polar`, `distance` y `target` son los valores DESEADOS (el resto del juego los lee
    // y escribe). La cámara real (`_az`, `_pol`, `_dist`, `_tgt`) los sigue con suavizado exponencial:
    // arranque y frenada graduales, sin saltos bruscos al girar, hacer zoom o desplazarse.
    this.target = target.clone();
    this.azimuth = Math.PI * 0.25;
    this.polar = Math.PI * 0.32;
    this.distance = 46;
    this.lift = 0; // altura sobre el suelo (vuelo vertical)
    this.analog = { moveX: 0, moveZ: 0, lookX: 0, lookY: 0 }; // palancas táctiles, -1..1
    this.minDist = 6;
    this.maxDist = 240;
    this.panDisabled = false;
    this.aerial = false;
    this._closeFollow = false;
    this.firstPerson = false;
    this.shakeTime = 0; this.shakeDuration = 0; this.shakeIntensity = 0;
    this.keys = {};
    this._smoothReady = false;
    this._az = this.azimuth; this._pol = this.polar; this._dist = this.distance; this._tgt = this.target.clone();
    this._dragButton = -1;
    this._lastX = 0; this._lastY = 0;
    this._pointer = null;
    this._ray = new THREE.Raycaster();
    this._plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._hit = new THREE.Vector3();
    this._ndc = new THREE.Vector2();
    // Un dedo se reserva para pintar/aplicar la herramienta (js/main.js). Dos dedos controlan la
    // cámara como en cualquier juego móvil: pellizcar = zoom, girar los dedos = rotar, arrastrar = mover.
    // `multiTouch` evita que se aplique la herramienta mientras dura el gesto.
    this._touches = new Map();
    this._pinch = null;
    this._singleTouchLast = null;
    this.multiTouch = false;
    // main.js lo asigna a `() => currentTool === 'inspect'`: con la herramienta de inspección el dedo
    // único orbita la cámara (no hay nada que pintar).
    this.isRotateTool = null;

    dom.addEventListener('contextmenu', e => e.preventDefault());
    dom.addEventListener('pointerdown', e => {
      this._trackPointer(e);
      if (e.pointerType === 'touch') {
        this._touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this._touches.size === 1) this._singleTouchLast = { x: e.clientX, y: e.clientY };
        if (this._touches.size === 2) {
          this.multiTouch = true;
          this._singleTouchLast = null;
          const [a, b] = [...this._touches.values()];
          this._pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), angle: Math.atan2(b.y - a.y, b.x - a.x), midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2 };
        }
        return;
      }
      // Con la mano (herramienta de movimiento) el botón izquierdo también arrastra el mapa.
      if (e.button === 2 || e.button === 1 || (e.button === 0 && this.isRotateTool?.())) {
        this._dragButton = e.button;
        this._lastX = e.clientX; this._lastY = e.clientY;
        dom.setPointerCapture?.(e.pointerId);
      }
    });
    const releaseTouch = e => {
      if (e.pointerType !== 'touch') return;
      this._touches.delete(e.pointerId);
      if (this._touches.size < 2) { this.multiTouch = false; this._pinch = null; }
      if (this._touches.size < 1) this._singleTouchLast = null;
    };
    dom.addEventListener('pointerup', e => { this._dragButton = -1; releaseTouch(e); });
    dom.addEventListener('pointercancel', releaseTouch);
    dom.addEventListener('pointerleave', e => { this._dragButton = -1; releaseTouch(e); });
    dom.addEventListener('pointermove', e => {
      this._trackPointer(e);
      if (e.pointerType === 'touch') {
        if (!this._touches.has(e.pointerId)) return;
        this._touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (this._touches.size === 1 && this._singleTouchLast && this.isRotateTool?.()) {
          const dx = e.clientX - this._singleTouchLast.x, dy = e.clientY - this._singleTouchLast.y;
          this._singleTouchLast = { x: e.clientX, y: e.clientY };
          // Un dedo: arrastrar el mapa (agarrar); si la cámara está atada a una criatura, orbitar a su alrededor.
          if (!this.panDisabled) this._panPixels(dx, dy);
          else if (!this.aerial) this._rotate(dx, dy);
        } else if (this._touches.size === 2 && this._pinch) {
          const [a, b] = [...this._touches.values()];
          const dist = Math.hypot(a.x - b.x, a.y - b.y), angle = Math.atan2(b.y - a.y, b.x - a.x);
          const midX = (a.x + b.x) / 2, midY = (a.y + b.y) / 2;
          if (dist > 8 && this._pinch.dist > 8) this._zoomAt(this._pinch.dist / dist, midX, midY, true);
          if (!this.aerial) {
            let dAngle = angle - this._pinch.angle;
            if (dAngle > Math.PI) dAngle -= Math.PI * 2; else if (dAngle < -Math.PI) dAngle += Math.PI * 2;
            this.azimuth -= dAngle;
          }
          if (!this.panDisabled) this._panPixels(midX - this._pinch.midX, midY - this._pinch.midY);
          this._pinch = { dist, angle, midX, midY };
        }
        return;
      }
      if (this._dragButton === -1) return;
      const dx = e.clientX - this._lastX, dy = e.clientY - this._lastY;
      this._lastX = e.clientX; this._lastY = e.clientY;
      if ((this._dragButton === 2 && !this.aerial && !e.shiftKey) || (this._dragButton === 0 && this.panDisabled && !this.aerial)) {
        this._rotate(dx, dy);
      } else if (!this.panDisabled) {
        this._panPixels(dx, dy);
      }
    });
    dom.addEventListener('wheel', e => {
      e.preventDefault();
      this._trackPointer(e);
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
      const delta = Math.max(-240, Math.min(240, e.deltaY * unit));
      this._zoomAt(Math.exp(delta * 0.0013), e.clientX, e.clientY, false);
    }, { passive: false });

    window.addEventListener('keydown', e => { this.keys[e.code] = true; });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; });
    globalThis.document?.addEventListener?.('visibilitychange', () => { if (document.hidden) this.keys = {}; });
  }

  _trackPointer(e) { this._pointer = { x: e.clientX, y: e.clientY }; }

  // Punto del suelo bajo un píxel de la pantalla (plano a la altura del pivote), o null.
  _groundPoint(clientX, clientY) {
    const rect = this.dom.getBoundingClientRect?.();
    if (!rect || !rect.width || !rect.height) return null;
    this._ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -(((clientY - rect.top) / rect.height) * 2 - 1));
    this._ray.setFromCamera(this._ndc, this.camera);
    this._plane.constant = -this.target.y;
    const hit = this._ray.ray.intersectPlane(this._plane, this._hit);
    if (!hit || hit.distanceTo(this.camera.position) > this._dist * 4) return null;
    return hit;
  }

  // Zoom multiplicativo que mantiene fijo el punto bajo el puntero/dedos: acercar entra donde miras.
  _zoomAt(factor, clientX, clientY) {
    const before = this.distance;
    const next = Math.min(this.maxDist, Math.max(this.minDist, before * factor));
    if (next === before) return;
    if (!this.panDisabled && !this._closeFollow && !this.firstPerson) {
      const p = this._groundPoint(clientX, clientY);
      if (p) {
        const k = next / before;
        this.target.x = p.x + (this.target.x - p.x) * k;
        this.target.z = p.z + (this.target.z - p.z) * k;
      }
    }
    this.distance = next;
  }

  _rotate(dx, dy) {
    this.azimuth -= dx * 0.0062;
    this.polar = Math.min(Math.PI * 0.49, Math.max(0.1, this.polar - dy * 0.0048));
  }

  // Arrastre "de agarre": el terreno sigue al dedo/cursor 1:1 (según zoom e inclinación).
  _panPixels(dx, dy) {
    const height = this.dom.clientHeight || this.dom.height || 800;
    const unit = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this._dist / height;
    const vertical = this.aerial ? 1 : 1 / Math.max(0.32, Math.cos(this._pol));
    const fx = Math.sin(this._az), fz = Math.cos(this._az);
    this.target.x += (-fz * dx * unit) + (-fx * dy * unit * vertical);
    this.target.z += (fx * dx * unit) + (-fz * dy * unit * vertical);
  }

  // Lleva la cámara real hasta los valores deseados al instante (carga de partida, nuevo mundo…).
  snap() { this._smoothReady = false; }

  setAerial(active, size = 180, fit = true) {
    if (active && !this.aerial) this._orbitState = {
      polar: this.polar, azimuth: this.azimuth, distance: this.distance,
      maxDist: this.maxDist, target: this.target.clone(),
    };
    this.aerial = Boolean(active);
    if (this.aerial) {
      this.polar = 0.001;
      this.azimuth = 0;
      if (fit) {
        const halfFov = THREE.MathUtils.degToRad(this.camera.fov / 2);
        const distance = size * 0.6 / (Math.tan(halfFov) * Math.min(1, this.camera.aspect));
        this.maxDist = Math.max(240, distance * 1.3);
        this.distance = distance;
        this.target.set(0, 0, 0);
      } else this.maxDist = Math.max(240, this.distance * 1.3);
    } else if (this._orbitState) {
      const saved = this._orbitState;
      this.polar = saved.polar;
      this.azimuth = saved.azimuth;
      this.distance = saved.distance;
      this.maxDist = saved.maxDist;
      this.target.copy(saved.target);
      this._orbitState = null;
    }
  }

  // Close third-person follow for "Vista humana" (js/main.js) — same save/restore pattern as
  // setAerial() below, but only touches polar/distance/minDist/maxDist, not azimuth: azimuth stays
  // whatever the player last had it at, so toggling human view on/off doesn't spin the camera
  // around. minDist (normally 8, tuned for the RTS-scale orbit camera) has to drop too, or the
  // very next wheel-zoom tick clamps distance straight back out of close-follow range.
  setCloseFollow(active) {
    if (active && !this._closeFollow) this._closeFollowState = {
      polar: this.polar, distance: this.distance, minDist: this.minDist, maxDist: this.maxDist,
    };
    this._closeFollow = Boolean(active);
    if (this._closeFollow) {
      this.polar = 1.12;
      this.minDist = 2.5;
      this.maxDist = Math.max(this.maxDist, 14);
      this.distance = 6.2;
    } else if (this._closeFollowState) {
      const saved = this._closeFollowState;
      this.polar = saved.polar; this.distance = saved.distance;
      this.minDist = saved.minDist; this.maxDist = saved.maxDist;
      this._closeFollowState = null;
    }
    this.firstPerson = false; // always re-enter human view in third person
  }

  setFirstPerson(active) {
    this.firstPerson = Boolean(active) && this._closeFollow;
  }

  // Punchy feedback for explosions/impacts: a decaying random jitter on top of wherever the
  // orbit/first-person math already placed the camera this frame. Intensity is in world units
  // (roughly meters of jitter at its peak); callers scale it down with distance from the blast
  // so a nuke on the far side of the map doesn't shake the camera as hard as one under your nose.
  shake(intensity, duration = 0.4) {
    if (!(intensity > 0)) return;
    // Keep the strongest shake in flight rather than averaging two overlapping ones away.
    if (intensity >= this.shakeIntensity) { this.shakeIntensity = intensity; this.shakeDuration = duration; }
    this.shakeTime = Math.max(this.shakeTime || 0, duration);
  }

  update(dt, worldHalfSize, heightSampler) {
    if (this.aerial) { this.polar = 0.001; this.azimuth = 0; }
    const sprint = (this.keys['ShiftLeft'] || this.keys['ShiftRight']) ? 2.6 : 1;
    if (!this.panDisabled) {
      const panSpeed = Math.max(6, this._dist) * 0.9 * dt * sprint;
      const forward = new THREE.Vector3(Math.sin(this.azimuth), 0, Math.cos(this.azimuth));
      const right = new THREE.Vector3(forward.z, 0, -forward.x);
      if (this.keys['KeyW'] || this.keys['ArrowUp']) this.target.addScaledVector(forward, -panSpeed);
      if (this.keys['KeyS'] || this.keys['ArrowDown']) this.target.addScaledVector(forward, panSpeed);
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) this.target.addScaledVector(right, -panSpeed);
      if (this.keys['KeyD'] || this.keys['ArrowRight']) this.target.addScaledVector(right, panSpeed);
    }
    // Subir / bajar (T / G o botones ▲▼): vuelo vertical, la cámara se eleva sobre el terreno.
    const rise = (this.keys['KeyT'] ? 1 : 0) - (this.keys['KeyG'] ? 1 : 0);
    if (rise && !this.aerial && !this.panDisabled && !this.firstPerson) {
      const nl = Math.min(160, Math.max(0, this.lift + rise * Math.max(8, this._dist * 0.5) * dt * sprint));
      this.target.y += nl - this.lift; this.lift = nl;
    }
    const A = this.analog, dead = v => Math.abs(v) < .12 ? 0 : (v - Math.sign(v) * .12) / .88;
    const mx = dead(A.moveX), mz = dead(A.moveZ), lx = dead(A.lookX), ly = dead(A.lookY);
    if (!this.panDisabled && (mx || mz)) {
      const f = new THREE.Vector3(Math.sin(this.azimuth), 0, Math.cos(this.azimuth)), r = new THREE.Vector3(f.z, 0, -f.x);
      const sp = Math.max(6, this._dist) * 1.1 * dt;
      this.target.addScaledVector(f, mz * sp * Math.abs(mz)).addScaledVector(r, mx * sp * Math.abs(mx));
    }
    // «Mirar» gira la cabeza sobre el sitio (la cámara es el jugador): la posición se conserva y el
    // punto de mira se desplaza, en vez de orbitar alrededor de un punto fijo del mapa.
    const lookKeys = this.keys['KeyQ'] || this.keys['KeyE'] || this.keys['KeyR'] || this.keys['KeyF'];
    const lookInPlace = !this.aerial && !this.panDisabled && !this.firstPerson && !this._closeFollow && (lx || ly || lookKeys);
    let eye = null;
    if (lookInPlace) {
      const sp0 = Math.sin(this.polar), cp0 = Math.cos(this.polar);
      eye = new THREE.Vector3(this.target.x + this.distance * sp0 * Math.sin(this.azimuth), this.target.y + this.distance * cp0, this.target.z + this.distance * sp0 * Math.cos(this.azimuth));
    }
    if (!this.aerial) this.azimuth -= lx * Math.abs(lx) * dt * 2.2;
    if (!this.aerial && !this.panDisabled && ly) this.polar = Math.min(Math.PI * 0.56, Math.max(0.1, this.polar - ly * Math.abs(ly) * dt * 1.5));
    if (!this.aerial) {
      if (this.keys['KeyQ']) this.azimuth += dt * 1.7;
      if (this.keys['KeyE']) this.azimuth -= dt * 1.7;
    }
    if (!this.aerial && !this.panDisabled) {
      if (this.keys['KeyR'] || this.keys['PageUp']) this.polar = Math.max(0.1, this.polar - dt * 1.3);
      if (this.keys['KeyF'] || this.keys['PageDown']) this.polar = Math.min(Math.PI * 0.49, this.polar + dt * 1.3);
    }
    if (eye) {
      const sp1 = Math.sin(this.polar), cp1 = Math.cos(this.polar);
      this.target.set(eye.x - this.distance * sp1 * Math.sin(this.azimuth), eye.y - this.distance * cp1, eye.z - this.distance * sp1 * Math.cos(this.azimuth));
      this._lookHold = 0.35;
      this._lookT = this.target.clone();
      // Sin suavizado extra mientras se mira: la cámara queda exactamente en su sitio.
      this._az = this.azimuth; this._pol = this.polar; this._dist = this.distance; this._tgt.copy(this.target);
    }
    if (this._lookHold > 0) this._lookHold -= dt;
    // Acercar / alejar con el teclado (Z / X) o con los botones táctiles.
    if (!this.aerial && (this.keys['KeyZ'] || this.keys['KeyX'])) {
      const k = Math.exp(((this.keys['KeyX'] ? 1 : 0) - (this.keys['KeyZ'] ? 1 : 0)) * dt * 1.4 * sprint);
      this.distance = Math.min(this.maxDist, Math.max(this.minDist, this.distance * k));
    }
    // Tras mirar, el punto de mira puede quedar fuera del mapa mientras la cámara sigue dentro:
    // solo se recorta cuando algo más (mover, arrastrar) cambia el objetivo.
    const keepLook = this._lookT && !eye && Math.hypot(this.target.x - this._lookT.x, this.target.z - this._lookT.z) < 1e-3;
    if (!keepLook && !eye) this._lookT = null;
    if (worldHalfSize && !eye && !keepLook) {
      this.target.x = Math.max(-worldHalfSize, Math.min(worldHalfSize, this.target.x));
      this.target.z = Math.max(-worldHalfSize, Math.min(worldHalfSize, this.target.z));
    }
    // El pivote sigue la altura del terreno: girar/inclinar orbita el punto del suelo que miras.
    if (heightSampler && !this.panDisabled && !this.aerial && !this.firstPerson && !this._closeFollow && !(this._lookHold > 0) && !this._lookT) {
      const ground = heightSampler(this.target.x, this.target.z);
      if (Number.isFinite(ground)) this.target.y += (ground + this.lift - this.target.y) * (dt > 0 ? 1 - Math.exp(-7 * dt) : 1);
    }

    // Suavizado exponencial hacia los valores deseados.
    const k = rate => (dt > 0 && this._smoothReady ? 1 - Math.exp(-rate * dt) : 1);
    const follow = this.panDisabled || this._closeFollow;
    const rotRate = this.firstPerson ? 40 : 15;
    this._az += (this.azimuth - this._az) * k(rotRate);
    this._pol += (this.polar - this._pol) * k(rotRate);
    this._dist += (this.distance - this._dist) * k(11);
    this._tgt.x += (this.target.x - this._tgt.x) * k(follow ? 13 : 16);
    this._tgt.y += (this.target.y - this._tgt.y) * k(follow ? 13 : 16);
    this._tgt.z += (this.target.z - this._tgt.z) * k(follow ? 13 : 16);
    this._smoothReady = true;

    const sp = Math.sin(this._pol), cp = Math.cos(this._pol);
    const dirX = sp * Math.sin(this._az), dirY = cp, dirZ = sp * Math.cos(this._az);
    const t = this._tgt;
    if (this.firstPerson) {
      // Misma orientación que la órbita, pero colocada en el propio objetivo y mirando hacia fuera.
      this.camera.position.set(t.x - dirX * 0.15, t.y - dirY * 0.15, t.z - dirZ * 0.15);
      this._lookAtTmp = this._lookAtTmp || new THREE.Vector3();
      this._lookAtTmp.set(t.x - dirX, t.y - dirY, t.z - dirZ);
      this.camera.lookAt(this._lookAtTmp);
    } else {
      // Si algo (un árbol, una loma) se interpone entre la cámara y el ser controlado, la cámara se acerca sola.
      let dist = this._dist;
      if (this.occluder && this.followOcclusion && this._closeFollow) {
        let free = this._dist;
        for (let d = 0.8; d <= this._dist; d += 0.25) {
          if (this.occluder(t.x + d * dirX, t.y + d * dirY, t.z + d * dirZ, t)) { free = Math.max(1.1, d - 1.0); break; }
        }
        const prev = this._occDist ?? this._dist;
        this._occDist = prev + (free - prev) * (dt > 0 ? 1 - Math.exp(-(free < prev ? 14 : 2.2) * dt) : 1);
        dist = Math.min(this._dist, this._occDist);
      } else this._occDist = null;
      this.camera.position.set(t.x + dist * dirX, t.y + dist * dirY, t.z + dist * dirZ);
      this.camera.lookAt(t);
    }
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const kk = this.shakeDuration > 0 ? this.shakeTime / this.shakeDuration : 0;
      const mag = this.shakeIntensity * kk * kk; // ease-out: golpe fuerte, calma rápida
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag * 0.6;
      this.camera.position.z += (Math.random() - 0.5) * mag;
      if (!this.firstPerson) this.camera.lookAt(t);
    }
    // La cámara nunca queda bajo el suelo que tiene debajo (el plano cercano quedaría dentro del terreno).
    if (heightSampler) {
      const clearance = this.firstPerson ? 0.3 : (this._closeFollow ? 0.5 : 1.2);
      const groundY = heightSampler(this.camera.position.x, this.camera.position.z);
      if (Number.isFinite(groundY) && this.camera.position.y < groundY + clearance) {
        this.camera.position.y = groundY + clearance;
        if (!this.firstPerson) this.camera.lookAt(t);
      }
    }
  }
}
