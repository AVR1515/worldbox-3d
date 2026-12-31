import { groundGrassMaterial, lowestSupport } from './ground-support.js';
import { SimplexNoise } from './noise.js';
import { GroundDetails } from './ground-details.js';
import { RiverLife } from './river-life.js';
import { getFoliageAtlas, createTreeGeometry, createGrassGeometry } from './botanical-geometry.js';
import * as THREE from 'three';
import { ConvexGeometry } from '../node_modules/three/examples/jsm/geometries/ConvexGeometry.js';
import { resolveGraphics } from './graphics-config.js';
import { createOceanMaterial, updateSeabed } from './ocean-material.js';
import { loadEnvironmentMesh, addVegetationWind } from './environment-assets.js';
import { TreeRenderer } from './tree-renderer.js';
import { generateBaseTerrain, regionalClimate, regionalClimateSample } from './world-generation.js';
import { traceRiver, RIVER_DEPTH, MAX_RIVER_CUT } from './river-routing.js';
import { computeRivers } from './hydrology.js';
import { riverVertex, riverSurfaceAt, computeShoreDepth } from './river-surface.js';
import { bridgeHeightAt } from './river-bridges.js';
import { SimplifyModifier } from '../node_modules/three/examples/jsm/modifiers/SimplifyModifier.js';
// Relative path, not the bare "three-mesh-bvh" specifier: this project's import map (index.html)
// only maps "three" itself, matching how every other non-"three" package (SimplifyModifier above,
// EffectComposer, etc.) is already imported here — a bare specifier resolves fine under Vite's
// dev/build server, but a plain static server (Live Server, README's documented alternative) has
// no bundler to rewrite it and the browser's native module loader rejects it outright.
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from '../node_modules/three-mesh-bvh/src/index.js';

// Fase 11: the cursor raycasts against the terrain on every pointer move, and without an
// acceleration structure Three.js tests every triangle of it — ~115k on the large map. This
// patches the prototypes globally (the library's intended usage): any geometry that calls
// .computeBoundsTree() gets O(log n) raycasts instead, everything else is unaffected.
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

export const CONFIG = {
  SIZE: 180,         // quads per side (default/medium)
  MAX_H: 17,
  WATER_LEVEL: 5,
  MAX_TREES: 7500,
  MAX_GRASS: 36000,
};

// World is now ~3x its original playable area (linear x1.8) across every preset.
export const SIZE_PRESETS = { pequeno: 132, mediano: 180, grande: 240, gigante: 720 };

export const BIOME_IDS = Object.freeze([
  'ocean', 'beach', 'grassland', 'forest', 'desert', 'swamp',
  'jungle', 'savanna', 'tundra', 'alpine', 'volcanic', 'autumn', 'meadow',
]);
export const MINERAL_IDS = Object.freeze(['none', 'stone', 'gold', 'gems']);
const BIOME_INDEX = Object.freeze(Object.fromEntries(BIOME_IDS.map((id, index) => [id, index])));
const BIOME_TINTS = Object.freeze({
  autumn: 0x8f8a3e, meadow: 0x7fb347, ocean: 0x346477, beach: 0xc4b58a, grassland: 0x6aa23a, forest: 0x3a6f33,
  desert: 0xcba966, swamp: 0x4d6238, jungle: 0x2e7c34, savanna: 0x9a9a4c,
  tundra: 0xaebcab, alpine: 0x8d9398, volcanic: 0x3b302e,
});

// El orden es parte del formato de guardado (treeKind guarda el índice): solo se añade al final.
const TREE_KINDS = ['round', 'pine', 'dry', 'autumn', 'birch', 'palm', 'cypress', 'oak'];
const TREE_KIND_CAP = 2600;
const TREE_DENSITY_BY_BIOME = { autumn: 0.35, meadow: 0.09, jungle: 0.52, forest: 0.42, swamp: 0.24, grassland: 0.17, savanna: 0.08, tundra: 0.07, desert: 0.015 };
const GRASS_BIOMES = new Set(['grassland', 'forest', 'jungle', 'savanna', 'autumn', 'meadow']);
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

const HUMIDITY_BIAS = { arido: -0.26, normal: 0, exuberante: 0.26 };
const CLIMATE_MOISTURE_BIAS = { mixto: 0, templado: 0, arido: -0.2, artico: 0.05, tropical: 0.25 };
// artico used to be 3.2 — enough that even a modest arctic hill (real height ~10, nowhere near
// MAX_H=17) sampled the color ramp as if it were near a mountain's rocky/snow line, turning an
// ordinary low tundra region into a solid pale patch (reported live, with a screenshot). A
// colder look for arctic regions should come from their own tundra biome tint, not from lying
// about how high the ground actually is by 4x arido's own bias.
const CLIMATE_HEIGHT_BIAS = { templado: 0, arido: 0.8, artico: 1.0, tropical: -2.6 };
const WATER_BIAS_HEIGHT = { bajo: 1.6, normal: 0, alto: -1.8 };

function smoothstep(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
function lerp(a, b, t) { return a + (b - a) * t; }

function normalizedSize(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return CONFIG.SIZE;
  return Math.max(16, Math.min(720, Math.round(n)));
}

function seedState(seed) {
  const text = String(seed);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0 || 0x9e3779b9;
}

// Deterministic per-cell hash, independent of RNG draw order — used for anything
// (grass placement, tree-kind wobble) that must reproduce identically after a save/restore
// without re-running the sequential seeded RNG from world generation.
function cellHash(vx, vz, salt) {
  let h = (vx * 374761393 + vz * 668265263 + salt * 2246822519) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = (h ^ (h >>> 16)) >>> 0;
  return h / 4294967296;
}

const WL = CONFIG.WATER_LEVEL, MH = CONFIG.MAX_H;
// Breakpoints must stay in ascending h order — sampleRamp() walks the array once, assuming
// each successive h is larger, and silently produces the wrong segment (or a discontinuous
// jump when a later lookup skips two entries at once) if that's violated. With WATER_LEVEL=5
// and MAX_H=17, a former "WL + 9.0" (14) breakpoint landed *after* "MH - 4.0" (13) here, so any
// height crossing 14 jumped straight past the intended green highlands into the rock/snow
// colors meant for genuinely near-peak terrain — most visible as a stark pale-blue patch
// wherever CLIMATE_HEIGHT_BIAS pushes an otherwise ordinary hill over that line (reported live,
// with a screenshot, as an ugly light-blue area covering part of the arctic biome). Removed
// rather than reordered: reordering would still leave a color that dips back to green for one
// unit right before the rock transition, which reads as an equally unnatural glitch.
const WET_RAMP = [
  { h: 0,          c: 0x18425a },
  { h: WL - 1.2,   c: 0x2f6f82 },
  { h: WL,         c: 0xcdbd91 },
  { h: WL + 0.7,   c: 0xdccfa4 },
  { h: WL + 2.0,   c: 0x6b9f40 },
  { h: MH - 4.0,   c: 0x7d7867 },
  { h: MH - 1.4,   c: 0x898a80 },
  { h: MH,         c: 0x999b91 },
];
const DRY_RAMP = [
  { h: 0,          c: 0x18425a },
  { h: WL - 1.2,   c: 0x2f6f82 },
  { h: WL,         c: 0xcdbd91 },
  { h: WL + 0.7,   c: 0xdccfa4 },
  { h: WL + 2.0,   c: 0x85994a },
  { h: MH - 4.0,   c: 0x867f6e },
  { h: MH - 1.4,   c: 0x898a80 },
  { h: MH,         c: 0x999b91 },
];
const SWAMP_TINT = new THREE.Color(0x54633f);
const _biomeTint = new THREE.Color();

function sampleRamp(ramp, h, out) {
  let i = 0;
  while (i < ramp.length - 2 && ramp[i + 1].h < h) i++;
  const a = ramp[i], b = ramp[i + 1];
  const span = Math.max(0.0001, b.h - a.h);
  const t = Math.min(1, Math.max(0, (h - a.h) / span));
  const ca = _tmpA.set(a.c), cb = _tmpB.set(b.c);
  out.copy(ca).lerp(cb, t);
  return out;
}
const _tmpA = new THREE.Color(), _tmpB = new THREE.Color(), _wetC = new THREE.Color(), _dryC = new THREE.Color();
const _terrainColorOut = new THREE.Color();
const _patchWarm = new THREE.Color(), _patchDark = new THREE.Color();
const _pnHash = (x, z) => { const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return v - Math.floor(v); };
function patchNoise(x, z) {
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = _pnHash(x0, z0), b = _pnHash(x0 + 1, z0), c = _pnHash(x0, z0 + 1), d = _pnHash(x0 + 1, z0 + 1);
  return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz;
}

// Breaks up the terrain's flat vertex-colored look with a cheap two-octave value-noise
// multiply, computed per-fragment in GLSL rather than baked into a tiled texture — a tiled
// texture would need seamless noise to avoid visible repeats at this scale, while an analytic
// hash has none. Same onBeforeCompile technique the water/river shaders already use here.
function applyTerrainDetailShader(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vDetailWorldPos;\nvarying vec3 vDetailNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vDetailWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vDetailNormal = normalize(mat3(modelMatrix) * normal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
      varying vec3 vDetailWorldPos;
      varying vec3 vDetailNormal;
      float terrainHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float terrainNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        float a = terrainHash(i), b = terrainHash(i + vec2(1.0, 0.0));
        float c = terrainHash(i + vec2(0.0, 1.0)), d = terrainHash(i + vec2(1.0, 1.0));
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
      }
      // Patrón de roca por proyección plana: x = tono por bloque, y = juntas, z = fisuras, w = granulado.
      vec4 rockTex(vec2 uv) {
        uv += (vec2(terrainNoise(uv * 1.6), terrainNoise(uv * 1.6 + 9.0)) - 0.5) * 0.9;
        vec2 bu = uv * vec2(2.2, 2.7);
        float row = floor(bu.y);
        bu.x += row * 0.5 + terrainHash(vec2(row, 3.0)) * 4.0;
        vec2 id = floor(bu), bf = fract(bu);
        float tone = terrainHash(id + 7.0);
        float edge = min(min(bf.x, 1.0 - bf.x), min(bf.y, 1.0 - bf.y));
        float joint = 1.0 - smoothstep(0.03, 0.12, edge + terrainNoise(uv * 11.0) * 0.05);
        float cr = 1.0 - abs(terrainNoise(uv * 6.5 + 3.0) * 2.0 - 1.0);
        float crack = smoothstep(0.92, 0.99, cr);
        float grain = terrainHash(floor(uv * 46.0)) * 0.6 + terrainNoise(uv * 17.0) * 0.4;
        return vec4(tone, joint, crack, grain);
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float detailN = terrainNoise(vDetailWorldPos.xz * 2.3) * 0.55 + terrainNoise(vDetailWorldPos.xz * 7.5) * 0.45;
      float meadow = terrainNoise(vDetailWorldPos.xz * 0.18);
      // En laderas el ruido proyectado en planta se estira (rayas borrosas): su detalle fino solo vale en suelo llano.
      float slopeFlat = smoothstep(0.6, 0.94, abs(normalize(vDetailNormal)).y);
      diffuseColor.rgb *= 0.92 + (detailN - 0.5) * 0.2 * slopeFlat + meadow * 0.18;
      {
        // Grano fino y variación de tono por píxel (solo de cerca): rompe la suavidad del color por vértice.
        float nearK = 1.0 - smoothstep(25.0, 110.0, length(vViewPosition));
        float grain = terrainNoise(vDetailWorldPos.xz * 24.0) * 0.6 + terrainNoise(vDetailWorldPos.xz * 61.0) * 0.4;
        float patchH = terrainNoise(vDetailWorldPos.xz * 0.55);
        diffuseColor.rgb *= 1.0 + (grain - 0.5) * 0.34 * nearK * slopeFlat;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.07, 1.03, 0.92), smoothstep(0.5, 0.9, patchH) * 0.25);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.9, 1.0, 0.93), smoothstep(0.62, 0.2, patchH) * 0.2);
        // Suelo desnudo (tierra) en laderas medias, con motas de guijarros.
        float soilSlope = smoothstep(0.07, 0.2, 1.0 - abs(normalize(vDetailNormal)).y) * (1.0 - smoothstep(0.2, 0.34, 1.0 - abs(normalize(vDetailNormal)).y));
        float pebbles = step(0.9, terrainNoise(vDetailWorldPos.xz * 22.0)) * nearK;
        vec3 soilC = vec3(0.36, 0.28, 0.19) * (0.8 + grain * 0.4);
        diffuseColor.rgb = mix(diffuseColor.rgb, soilC, soilSlope * smoothstep(5.6, 6.4, vDetailWorldPos.y) * 0.55);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.44, 0.40), pebbles * 0.35);
      }
      // Nieve: ventisqueros anchos, sombras azuladas en las hondonadas y destellos finos de cristales.
      float snowK = smoothstep(0.58, 0.8, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)));
      if (snowK > 0.0) {
        float drift = terrainNoise(vDetailWorldPos.xz * 0.32) * 0.6 + terrainNoise(vDetailWorldPos.xz * 1.1) * 0.4;
        float nearS = 1.0 - smoothstep(30.0, 120.0, length(vViewPosition));
        float sparkle = step(0.965, terrainNoise(vDetailWorldPos.xz * 55.0)) * nearS;
        vec3 snowShade = mix(vec3(0.78, 0.86, 0.97), vec3(1.0, 1.0, 1.0), smoothstep(0.25, 0.75, drift));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * snowShade, snowK * 0.8);
        diffuseColor.rgb += sparkle * 0.18 * snowK;
      }
      // Slope-based exposed bedrock. Vertical projections preserve detail on cliff walls.
      vec3 rockNormal = abs(normalize(vDetailNormal));
      float cliff = smoothstep(0.16, 0.46, 1.0 - rockNormal.y);
      cliff *= smoothstep(5.0, 5.6, vDetailWorldPos.y);
      // Preserve charred ground rather than repainting burns as clean stone.
      cliff *= smoothstep(0.025, 0.085, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
      float sideMix = rockNormal.x / max(0.001, rockNormal.x + rockNormal.z);
      vec2 rockUV = vec2(mix(vDetailWorldPos.x, vDetailWorldPos.z, sideMix), vDetailWorldPos.y);
      float rockGrain = mix(terrainNoise(vDetailWorldPos.xy * 4.8), terrainNoise(vDetailWorldPos.zy * 4.8), sideMix);
      float strataWarp = terrainNoise(rockUV * 0.7);
      float strata = sin(vDetailWorldPos.y * 8.0 + strataWarp * 3.5);
      float seam = (1.0 - smoothstep(0.035, 0.13, abs(strata))) * smoothstep(0.3, 0.65, terrainNoise(rockUV * 2.2));
      float warmth = smoothstep(0.85, 1.25, diffuseColor.r / max(diffuseColor.g, 0.001));
      // Roca de dos tonos (gris frío / arenisca cálida) con variación ancha, veta fina y grietas; sin motas oscuras.
      float rockMacro = terrainNoise(rockUV * 0.32 + 11.0);
      vec3 rockColor = mix(vec3(0.47, 0.465, 0.44), vec3(0.58, 0.47, 0.34), clamp(smoothstep(0.35, 0.7, rockMacro) * 0.7 + warmth * 0.5, 0.0, 1.0));
      float rockFine = terrainNoise(rockUV * 9.0) * 0.55 + terrainNoise(rockUV * 22.0) * 0.45;
      rockColor *= 0.95 + strata * 0.03;
      rockColor *= 1.0 - seam * 0.12;
      // Triplanar nítido: dos planos verticales mezclados solo cerca de las esquinas (sin estirar el patrón).
      float wzx = smoothstep(0.38, 0.62, rockNormal.x / max(0.001, rockNormal.x + rockNormal.z));
      vec4 rt = mix(rockTex(vDetailWorldPos.xy), rockTex(vDetailWorldPos.zy), wzx);
      rockColor *= 0.84 + rt.x * 0.3;
      rockColor *= 1.0 - rt.y * 0.11 - rt.z * 0.2;
      rockColor *= 0.92 + rt.w * 0.16;
      // Musgo y liquen en los rellanos poco inclinados de la roca.
      rockColor = mix(rockColor, vec3(0.30, 0.42, 0.20), smoothstep(0.55, 0.85, rockNormal.y) * smoothstep(0.45, 0.75, terrainNoise(rockUV * 3.0)) * 0.45);
      cliff *= 0.86 + strataWarp * 0.14;
      diffuseColor.rgb = mix(diffuseColor.rgb, rockColor, cliff);
      float terrainCliff = cliff;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        // Relieve fino: pequeñas irregularidades del suelo y grietas en la roca, solo de cerca.
        float bumpFade = 1.0 - smoothstep(60.0, 190.0, length(vViewPosition));
        if (bumpFade > 0.0) {
          vec2 bp = vDetailWorldPos.xz;
          float b0 = terrainNoise(bp * 3.1) * 0.6 + terrainNoise(bp * 9.0) * 0.4;
          float bx = terrainNoise((bp + vec2(0.1, 0.0)) * 3.1) * 0.6 + terrainNoise((bp + vec2(0.1, 0.0)) * 9.0) * 0.4;
          float bz = terrainNoise((bp + vec2(0.0, 0.1)) * 3.1) * 0.6 + terrainNoise((bp + vec2(0.0, 0.1)) * 9.0) * 0.4;
          vec3 bumpW = vec3(-(bx - b0), 0.0, -(bz - b0)) * 10.0 * (0.14 * slopeFlat + terrainCliff * 0.5 + snowK * 0.3);
          if (terrainCliff > 0.05) {
            vec2 rp = mix(vDetailWorldPos.xy, vDetailWorldPos.zy, smoothstep(0.38, 0.62, rockNormal.x / max(0.001, rockNormal.x + rockNormal.z)));
            vec4 r0 = rockTex(rp), rx = rockTex(rp + vec2(0.05, 0.0)), ry = rockTex(rp + vec2(0.0, 0.05));
            float h0 = r0.w * 0.5 - r0.y * 0.9 - r0.z * 0.6, hx = rx.w * 0.5 - rx.y * 0.9 - rx.z * 0.6, hy = ry.w * 0.5 - ry.y * 0.9 - ry.z * 0.6;
            vec3 tangent = normalize(vec3(rockNormal.z, 0.0, -rockNormal.x) + vec3(0.0001));
            bumpW += (tangent * (h0 - hx) + vec3(0.0, 1.0, 0.0) * (h0 - hy)) * 3.0 * terrainCliff;
          }
          normal = normalize(normal + (viewMatrix * vec4(bumpW, 0.0)).xyz * bumpFade);
        }
      }`);
  };
}

const _grassDir = new THREE.Vector3(), _grassViewProj = new THREE.Matrix4(), _grassInv = new THREE.Matrix4(), _grassFrustum = new THREE.Frustum();

const _turfC = new THREE.Color(), _bankBed = new THREE.Color(), _bankMud = new THREE.Color(), _bankSand = new THREE.Color();

export class World {
  constructor(scene, opts = {}) {
    this.scene = scene;
    this.graphics = resolveGraphics();
    this._waterQualityUniform = { value: this.graphics.water };
    this._windStrengthUniform = { value: 1 };
    this.laws = opts.laws || {};
    this.events = opts.events || null;
    this.seed = null;
    this.mapType = 'island';
    this.mountainLevel = 1;
    this.humidity = 'normal';
    this.climate = 'templado';
    this.waterLevelPreset = 'normal';
    this._climateHeightBias = 0;
    this._configureSize(opts.size || CONFIG.SIZE);

    this.activeFires = new Map();
    this.burntRegrow = new Map();
    this.saplings = new Map();
    this.treeSlots = new Map(); // cellIndex -> { kind, slot }
    this.treeCellsByKind = Object.fromEntries(TREE_KINDS.map(kind => [kind, []]));
    this._treeVisualRevision = 0;
    this.nextTreeSlotByKind = Object.fromEntries(TREE_KINDS.map(kind => [kind, 0]));
    this._waterT = 0;
    this._waterTimeUniform = { value: 0 };
    this._naturalRegrowthT = 0;
    this._seedRngState = 1;
    this._terrainColorDirty = false;
    this._terrainGeometryDirty = false;
    this._terrainDirtyBounds = null;
    this._grassVisualDirty = false;
    this._grassRefreshDelay = 0;
    this._riverVisualDirty = false;
    this._riverRefreshDelay = 0;
    this._climateVisualDirty = false;
    this._climateRefreshDelay = 0;
    this._mineralVisualDirty = false;
    this._mineralRefreshDelay = 0;
    this._climateCursor = 0;
    this._climateTick = 0;
    this._weatherTimer = 18;
    this.rainRemaining = 0;
    this.navigationRevision = 0;
    this.activeLava = new Set();
    this._disposed = false;

    this.group = new THREE.Group();
    scene.add(this.group);
  }

  _configureSize(size) {
    this.size = normalizedSize(size);
    const areaScale = Math.max(1, (this.size / 240) ** 2);
    this.treeKindCapacity = Math.ceil(TREE_KIND_CAP * areaScale);
    this.grassCapacity = Math.ceil(CONFIG.MAX_GRASS * areaScale * 2.6);
    this.maxNaturalTrees = Math.ceil(CONFIG.MAX_TREES * areaScale);
    this.verts = this.size + 1;
    this.n = this.verts * this.verts;
    this.half = this.size / 2;
    this.height = new Float32Array(this.n);
    this.moisture = new Float32Array(this.n);
    this.jitter = new Float32Array(this.n);
    this.treeState = new Uint8Array(this.n);
    this.treeKindArr = new Uint8Array(this.n);
    this.burnt = new Uint8Array(this.n);
    // Marks the flattened dirt plaza under a settlement (see flattenArea()/markSettlementGround()
    // in settlements.js's foundSettlement()/onLevelUp()) — read by colorAt() to paint it the same
    // dirt tone as a house's own path, instead of whatever biome color the terrain would show.
    this.settlementGround = new Uint8Array(this.n);
    this.swampy = new Uint8Array(this.n);
    this.riverMask = new Uint8Array(this.n);
    this.riverHeight = new Float32Array(this.n);
    this.biome = new Uint8Array(this.n);
    this.temperature = new Float32Array(this.n);
    this.lava = new Uint8Array(this.n);
    this.ice = new Uint8Array(this.n);
    this.danger = new Float32Array(this.n);
    this.mineralType = new Uint8Array(this.n);
    this.mineralAmount = new Float32Array(this.n);
  }

  _resetSeededRandom(seed) { this._seedRngState = seedState(seed); }
  _seededRandom() {
    let s = this._seedRngState >>> 0;
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    this._seedRngState = s || 0x9e3779b9;
    return (this._seedRngState >>> 0) / 4294967296;
  }

  idx(vx, vz) { return vz * this.verts + vx; }
  inBounds(vx, vz) { return vx >= 0 && vz >= 0 && vx <= this.size && vz <= this.size; }
  gridToWorld(vx, vz) { return [vx - this.half, vz - this.half]; }
  worldToGrid(x, z) {
    return [Math.round(Math.min(this.size, Math.max(0, x + this.half))), Math.round(Math.min(this.size, Math.max(0, z + this.half)))];
  }

  heightAtWorld(x, z) {
    const gx = Math.min(this.size - 0.0001, Math.max(0, x + this.half));
    const gz = Math.min(this.size - 0.0001, Math.max(0, z + this.half));
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const fx = gx - ix, fz = gz - iz;
    const h00 = this.height[this.idx(ix, iz)];
    const h10 = this.height[this.idx(ix + 1, iz)];
    const h01 = this.height[this.idx(ix, iz + 1)];
    const h11 = this.height[this.idx(ix + 1, iz + 1)];
    // The rendered quad is split along the b-c diagonal (see buildTerrainMesh),
    // so use the same two planar triangles instead of bilinear interpolation.
    if (fx + fz <= 1) return h00 + (h10 - h00) * fx + (h01 - h00) * fz;
    return h10 * (1 - fz) + h01 * (1 - fx) + h11 * (fx + fz - 1);
  }

  riverSurfaceAtWorld(x, z) { return riverSurfaceAt(this, x, z); }

  setBridges(bridges) {
    this._bridges = bridges;
    this._bridgeCells = new Map();
    this._bridgeGrid = null;
    // Cada celda guarda solo los tramos cercanos (no el puente entero): la consulta por criatura es O(1).
    for (const bridge of bridges) {
      const radius = bridge.width / 2 + .3, pts = bridge.points;
      const segs = [];
      for (let i = 1; i < pts.length; i++) segs.push({ width: bridge.width, points: [pts[i - 1], pts[i]] });
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], mine = [segs[i - 1], segs[i]].filter(Boolean);
        for (let z=Math.floor(p.z+this.half-radius);z<=Math.floor(p.z+this.half+radius);z++) for(let x=Math.floor(p.x+this.half-radius);x<=Math.floor(p.x+this.half+radius);x++) {
          if (!this.inBounds(x,z)) continue;
          const key=this.idx(x,z), list=this._bridgeCells.get(key)||[];
          for (const seg of mine) if(!list.includes(seg))list.push(seg);
          this._bridgeCells.set(key,list);
        }
      }
    }
    this.navigationRevision++;
  }

  bridgeHeightAtWorld(x, z) {
    const cells = this._bridgeCells;
    if (!cells || !cells.size) return null;
    let grid = this._bridgeGrid;
    if (!grid) { grid = this._bridgeGrid = new Array(this.n); for (const [k, v] of cells) grid[k] = v; }
    const gx = Math.floor(x + this.half), gz = Math.floor(z + this.half);
    if (gx < 0 || gz < 0 || gx >= this.verts || gz >= this.verts) return null;
    const list = grid[gz * this.verts + gx];
    return list ? bridgeHeightAt(list, x, z) : null;
  }

  // ¿Un cuerpo de ese radio choca con un árbol, arbusto o roca grande? (el pasto y las flores no bloquean)
  blocksMovement(x, z, radius = 0.25) {
    const cx = Math.round(x + this.half), cz = Math.round(z + this.half);
    const props = this._propColliders;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const vx = cx + dx, vz = cz + dz;
      if (vx < 0 || vz < 0 || vx > this.size || vz > this.size) continue;
      const i = vz * this.verts + vx;
      if (this.treeState[i] === 2) {
        const ex = x - (vx - this.half), ez = z - (vz - this.half), r = radius + 0.26;
        if (ex * ex + ez * ez < r * r) return true;
      }
      const list = props?.get(i);
      if (list) for (const o of list) {
        const ex = x - o.x, ez = z - o.z, r = radius + o.r;
        if (ex * ex + ez * ez < r * r) return true;
      }
    }
    return false;
  }

  // A cell counts as water either below global sea level or inside a carved river/lake
  // (which can sit well above sea level) — otherwise land creatures would happily walk
  // straight across an elevated lake since its terrain height is technically dry.
  isWaterWorld(x, z) {
    if (this.heightAtWorld(x, z) <= CONFIG.WATER_LEVEL) return true;
    const [vx, vz] = this.worldToGrid(x, z);
    return this.inBounds(vx, vz) && this.riverMask[this.idx(vx, vz)] === 1;
  }
  isWater(vx, vz) {
    const i = this.idx(vx, vz);
    return this.height[i] <= CONFIG.WATER_LEVEL || this.riverMask[i] === 1;
  }
  isFlatEnough(vx, vz, tol = 1.1) {
    const h = this.height[this.idx(vx, vz)];
    for (const [nx, nz] of this.neighbors4(vx, vz)) {
      if (Math.abs(this.height[this.idx(nx, nz)] - h) > tol) return false;
    }
    return true;
  }
  hasTree(vx, vz) { return this.treeState[this.idx(vx, vz)] === 2; }
  isBurning(vx, vz) { return this.activeFires.has(this.idx(vx, vz)); }
  groundY(vx, vz) { return this.height[this.idx(vx, vz)]; }

  generate(opts = {}) {
    this._prepareGeneration(opts);
    const generated = generateBaseTerrain(this._generationPayload());
    return this._finishGeneration(generated);
  }

  _prepareGeneration(opts = {}) {
    const requestedSeed = Number(opts.seed ?? Math.random() * 10000);
    const seed = Number.isFinite(requestedSeed) ? requestedSeed : 1;
    const mapType = opts.mapType || 'island';
    const mountainLevel = opts.mountainLevel ?? 1;
    const humidity = HUMIDITY_BIAS[opts.humidity] !== undefined ? opts.humidity : 'normal';
    const climate = CLIMATE_MOISTURE_BIAS[opts.climate] !== undefined ? opts.climate : 'templado';
    const waterLevelPreset = WATER_BIAS_HEIGHT[opts.waterLevel] !== undefined ? opts.waterLevel : 'normal';
    this.seed = seed;
    this.mapType = mapType;
    this.mountainLevel = mountainLevel;
    this.humidity = humidity;
    this.climate = climate;
    this.waterLevelPreset = waterLevelPreset;
    this._climateHeightBias = CLIMATE_HEIGHT_BIAS[climate] || 0;
    if (opts.laws) this.laws = opts.laws;
    this._resetSeededRandom(seed);
    this.height.fill(0);
    this.moisture.fill(0);
    this.jitter.fill(0);
    this.treeState.fill(0);
    this._constructionTreeMask = null;
    this._roadGrassMask = null;
    this.treeKindArr.fill(0);
    this.burnt.fill(0);
    this.settlementGround.fill(0);
    this.swampy.fill(0);
    this.riverMask.fill(0);
    this.riverHeight.fill(0);
    this.biome.fill(0);
    this.temperature.fill(0);
    this.lava.fill(0);
    this.ice.fill(0);
    this.danger.fill(0);
    this.mineralType.fill(0);
    this.mineralAmount.fill(0);
    this.activeFires.clear();
    this.burntRegrow.clear();
    this.saplings.clear();
    this.treeSlots.clear();
    this.activeLava.clear();
    for (const kind of TREE_KINDS) { this.treeCellsByKind[kind].length = 0; this.nextTreeSlotByKind[kind] = 0; }
    this._waterT = 0;
    this._naturalRegrowthT = 0;
    this._terrainColorDirty = false;
    this._terrainGeometryDirty = false;
    this._grassVisualDirty = false;
    this._grassRefreshDelay = 0;
    this._riverVisualDirty = false;
    this._riverRefreshDelay = 0;
    this._climateVisualDirty = false;
    this._climateRefreshDelay = 0;
    this._mineralVisualDirty = false;
    this._mineralRefreshDelay = 0;
    this._climateCursor = 0;
    this._climateTick = 0;
    this._weatherTimer = 14 + this._seededRandom() * 12;
    this.rainRemaining = 0;
    this.navigationRevision++;
    this._terrainDirtyBounds = null;
    return this;
  }

  async generateAsync(opts = {}) {
    if (typeof Worker !== 'function') return this.generate(opts);
    this._prepareGeneration(opts);
    const worker = new Worker(new URL('./world-generation.worker.js', import.meta.url), { type: 'module' });
    try {
      const generated = await new Promise((resolve, reject) => {
        worker.onmessage = event => {
          if (event.data?.error) reject(new Error(event.data.error));
          else resolve(event.data);
        };
        worker.onerror = event => reject(event.error || new Error(event.message || 'Falló el trabajador de generación'));
        worker.postMessage(this._generationPayload());
      });
      return this._finishGeneration(generated);
    } finally {
      worker.terminate();
    }
  }

  _generationPayload() {
    return {
      size: this.size, seed: this.seed, mapType: this.mapType, mountainLevel: this.mountainLevel,
      humidity: this.humidity, climate: this.climate, waterLevelPreset: this.waterLevelPreset,
      maxHeight: CONFIG.MAX_H, waterLevel: CONFIG.WATER_LEVEL,
    };
  }

  _finishGeneration(generated) {
    if (!generated?.height || generated.height.length !== this.n) throw new Error('La generación del terreno devolvió datos incompletos');
    this.height = generated.height instanceof Float32Array ? generated.height : new Float32Array(generated.height);
    this.moisture = generated.moisture instanceof Float32Array ? generated.moisture : new Float32Array(generated.moisture);
    this.jitter = generated.jitter instanceof Float32Array ? generated.jitter : new Float32Array(generated.jitter);
    this._seedRngState = Number(generated.rngState) >>> 0 || seedState(this.seed);
    this.carveHydrology();
    this.rebuildEcology();
    this.generateMinerals();
    this.buildTerrainMesh();
    this.buildWaterMesh();
    this.buildRiverMesh();
    this.buildClimateOverlays();
    this.buildMineralMesh();
    this.buildRainMesh();
    this.buildTreeMeshes();
    this.buildGrassMesh();
    this.scatterInitialTrees();
    this.scatterGrass();
    return this;
  }

  climateAt(vx, vz) {
    return this.climate === 'mixto' ? regionalClimate(vx, vz, this.size, this.seed) : this.climate;
  }

  baselineTemperature(vx, vz) {
    const base = this.climate === 'mixto' ? regionalClimateSample(vx, vz, this.size, this.seed).temperature : (({ templado: 21, arido: 31, artico: -7, tropical: 29 })[this.climate] ?? 21);
    const latitude = Math.abs((vz - this.half) / Math.max(1, this.half));
    const elevation = Math.max(0, this.height[this.idx(vx, vz)] - CONFIG.WATER_LEVEL);
    return base - latitude * (this.climate === 'mixto' ? 3 : 17) - elevation * (this.climate === 'mixto' ? 0.45 : 1.05);
  }

  _classifyBiome(vx, vz) {
    const i = this.idx(vx, vz);
    const height = this.height[i], moisture = this.moisture[i], temperature = this.temperature[i];
    let id;
    if (this.lava[i]) id = 'volcanic';
    else if (this.isWater(vx, vz)) id = 'ocean';
    else if (height <= CONFIG.WATER_LEVEL + 0.75) id = 'beach';
    else if (height >= CONFIG.MAX_H - 2.2) id = 'alpine';
    else if (temperature <= 2) id = 'tundra';
    else if (this.swampy[i]) id = 'swamp';
    else if (moisture <= 0.16) id = 'desert';
    else if (temperature >= 22 && moisture >= 0.7) id = 'jungle';
    else if (temperature >= 23 && moisture < 0.43) id = 'savanna';
    else if (moisture >= 0.56 && temperature > 2 && temperature < 12) id = 'autumn';
    else if (moisture >= 0.56) id = 'forest';
    else if (moisture >= 0.38 && temperature > 10 && temperature < 22) id = 'meadow';
    else id = 'grassland';
    this.biome[i] = BIOME_INDEX[id];
    const frozen = this.isWater(vx, vz) && temperature <= -2 && !this.lava[i];
    this.ice[i] = frozen ? 1 : 0;
    this.danger[i] = this.lava[i] ? 100 : (this.activeFires.has(i) ? 60 : (id === 'swamp' ? 8 : 0));
    return id;
  }

  rebuildEcology() {
    for (let vz = 0; vz <= this.size; vz++) {
      for (let vx = 0; vx <= this.size; vx++) {
        this.temperature[this.idx(vx, vz)] = this.baselineTemperature(vx, vz);
        this._classifyBiome(vx, vz);
      }
    }
  }

  biomeIdAt(vx, vz) {
    if (!this.inBounds(vx, vz)) return 'ocean';
    return BIOME_IDS[this.biome[this.idx(vx, vz)]] || 'grassland';
  }

  generateMinerals() {
    this.mineralType.fill(0);
    this.mineralAmount.fill(0);
    for (let vz = 2; vz < this.size - 2; vz++) {
      for (let vx = 2; vx < this.size - 2; vx++) {
        const i = this.idx(vx, vz);
        const height = this.height[i];
        if (this.isWater(vx, vz) || height < CONFIG.WATER_LEVEL + 1.4) continue;
        const richness = Math.max(0, (height - CONFIG.WATER_LEVEL) / (CONFIG.MAX_H - CONFIG.WATER_LEVEL));
        if (this._seededRandom() > 0.012 + richness * 0.032) continue;
        const roll = this._seededRandom();
        const type = roll < 0.7 ? 1 : (roll < 0.94 ? 2 : 3);
        this.mineralType[i] = type;
        this.mineralAmount[i] = 18 + this._seededRandom() * 62 * (0.65 + richness);
      }
    }
  }

  findNearestMineral(x, z, maxRadius = 22) {
    const [vx, vz] = this.worldToGrid(x, z);
    let best = null, bestDistance = maxRadius * maxRadius;
    const radius = Math.ceil(maxRadius);
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const gx = vx + dx, gz = vz + dz;
        if (!this.inBounds(gx, gz)) continue;
        const i = this.idx(gx, gz);
        if (!this.mineralType[i] || this.mineralAmount[i] <= 0) continue;
        const distance = dx * dx + dz * dz;
        if (distance < bestDistance) best = { vx: gx, vz: gz, index: i, distance: Math.sqrt(distance) }, bestDistance = distance;
      }
    }
    return best;
  }

  mineNearest(x, z, amount = 1, maxRadius = 22) {
    const deposit = this.findNearestMineral(x, z, maxRadius);
    if (!deposit) return null;
    const extracted = Math.min(Math.max(0, amount), this.mineralAmount[deposit.index]);
    this.mineralAmount[deposit.index] -= extracted;
    const type = MINERAL_IDS[this.mineralType[deposit.index]] || 'stone';
    if (this.mineralAmount[deposit.index] <= 0.001) {
      this.mineralAmount[deposit.index] = 0;
      this.mineralType[deposit.index] = 0;
    }
    this.scheduleMineralRefresh();
    return { type, amount: extracted, vx: deposit.vx, vz: deposit.vz };
  }

  _traceDownhillTrail(startVx, startVz, salt, surfaceHeight = this.height[this.idx(startVx, startVz)] - 0.35, lakeRadius = 0) {
    return traceRiver(this, startVx, startVz, surfaceHeight, CONFIG.WATER_LEVEL, lakeRadius);
  }

  _lakeSurface(vx, vz, radius) {
    // Use the lowest part of the pool, so water cannot float off a hillside.
    let surface = this.height[this.idx(vx, vz)] - 0.35;
    this.forEachInRadius(vx, vz, radius * 0.45, (x, z) => {
      surface = Math.min(surface, this.height[this.idx(x, z)] - 0.15);
    });
    return Math.max(CONFIG.WATER_LEVEL, surface);
  }

  _carveLake(vx, vz, radius, surface, changed) {
    this.forEachInRadius(vx, vz, radius, (x, z, t) => {
      const i = this.idx(x, z), original = this.height[i];
      const floor = surface - RIVER_DEPTH;
      if (original - floor > MAX_RIVER_CUT) return;
      const core = t <= 0.45;
      const blend = core ? 1 : smoothstep((1 - t) / 0.55);
      this.height[i] = Math.max(original - MAX_RIVER_CUT, lerp(original, Math.min(original, floor), blend));
      this.moisture[i] = Math.min(1, this.moisture[i] + blend * 0.4);
      if (core && this.height[i] < surface) {
        this.riverMask[i] = surface > CONFIG.WATER_LEVEL ? 1 : 0;
        this.riverHeight[i] = this.riverMask[i] ? surface : 0;
      }
      changed.add(i);
    });
  }

  _carveRiverBed(trail, sourceHeight, changed = new Set()) {
    // Choose the nearest sample once per vertex, so overlapping brushes cannot
    // repeatedly erode upstream banks to the level of downstream water.
    const samples = new Map();
    let surface = sourceHeight;
    for (let k = 0; k < trail.length; k++) {
      const [vx, vz, plannedSurface] = trail[k];
      surface = Math.max(CONFIG.WATER_LEVEL, Math.min(surface,
        plannedSurface ?? this.height[this.idx(vx, vz)] - 0.08));
      const width = 1.35 + (k / Math.max(1, trail.length - 1)) * 0.65;
      this.forEachInRadius(vx, vz, width, (x, z, t) => {
        const i = this.idx(x, z);
        if (!samples.has(i) || t < samples.get(i).t) samples.set(i, { t, surface });
      });
    }
    for (const [i, sample] of samples) {
      const original = this.height[i], water = sample.surface;
      const floor = water - RIVER_DEPTH;
      if (this.riverMask[i]) continue;
      const core = sample.t <= 0.55;
      const blend = core ? 1 : smoothstep((1 - sample.t) / 0.45);
      this.height[i] = Math.max(original - MAX_RIVER_CUT, lerp(original, Math.min(original, floor), blend));
      this.moisture[i] = Math.min(1, this.moisture[i] + blend * 0.55);
      if (core && this.height[i] < water && original >= water - 0.8) {
        this.riverMask[i] = water > CONFIG.WATER_LEVEL ? 1 : 0;
        this.riverHeight[i] = this.riverMask[i] ? water : 0;
      }
      changed.add(i);
    }
    return changed;
  }

  // Red de ríos real: cuencas, afluentes y lagos de cuenca (ver js/hydrology.js).
  carveHydrology() {
    const out = computeRivers({
      height: this.height, moisture: this.moisture, size: this.size,
      waterLevel: CONFIG.WATER_LEVEL, seed: this.seed,
      density: this.humidity === 'arido' ? 0.55 : this.humidity === 'exuberante' ? 1.5 : 1,
    });
    this.riverMask.set(out.riverMask);
    this.riverHeight.set(out.riverHeight);
    this.hydrology = { rivers: out.count, threshold: out.threshold };
  }

  carveRivers(count) {
    for (let r = 0; r < count; r++) {
      let best = null, bestH = -1;
      for (let t = 0; t < 26; t++) {
        const vx = 4 + Math.floor(this._seededRandom() * Math.max(1, this.size - 8));
        const vz = 4 + Math.floor(this._seededRandom() * Math.max(1, this.size - 8));
        const h = this.height[this.idx(vx, vz)];
        if (!this.isWater(vx, vz) && h > bestH) { bestH = h; best = [vx, vz]; }
      }
      if (!best || bestH < CONFIG.WATER_LEVEL + 5) continue;
      const radius = 2.5 + this._seededRandom() * (this.size > 160 ? 3 : 2);
      const surface = this._lakeSurface(best[0], best[1], radius);
      const trail = this._traceDownhillTrail(best[0], best[1], r, surface, radius * 0.45);
      const changed = new Set();
      this._carveLake(best[0], best[1], radius, surface, changed);
      this._carveRiverBed(trail, surface, changed);
    }
  }

  // Extend a consistent surface to neighboring dry vertices, then clip each
  // triangle against the actual ground. Shores meet terrain without vertical
  // water walls, floating skirts, or cracks between independently built quads.
  // Campo de corriente: hacia donde baja la lámina de agua entre celdas de río vecinas (unidades/s).
  // Se deriva del propio mapa, así que sirve también en partidas guardadas. Las celdas de orilla
  // heredan la corriente de su vecino de agua más cercano para que el flujo no se corte en el borde.
  computeRiverFlow() {
    const N = this.n, V = this.verts;
    if (!this.riverFlow || this.riverFlow.length !== N * 2) this.riverFlow = new Float32Array(N * 2);
    const flow = this.riverFlow; flow.fill(0);
    for (let z = 1; z < this.size; z++) for (let x = 1; x < this.size; x++) {
      const i = z * V + x;
      if (!this.riverMask[i]) continue;
      let fx = 0, fz = 0, n = 0;
      const h0 = this.riverHeight[i];
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
        if ((!dx && !dz) || x + dx < 0 || z + dz < 0 || x + dx > this.size || z + dz > this.size) continue;
        const j = i + dz * V + dx;
        if (!this.riverMask[j]) continue;
        const d2 = dx * dx + dz * dz, drop = h0 - this.riverHeight[j];
        fx += drop * dx / d2; fz += drop * dz / d2; n++;
      }
      const m = Math.hypot(fx, fz);
      if (m < 1e-5 || !n) { continue; }
      const speed = Math.min(2.4, 0.35 + Math.sqrt(m) * 4.2);
      flow[i * 2] = fx / m * speed; flow[i * 2 + 1] = fz / m * speed;
    }
    // Suavizar y extender un par de celdas hacia las orillas.
    const tmp = new Float32Array(flow.length);
    for (let pass = 0; pass < 14; pass++) {
      tmp.set(flow);
      for (let z = 1; z < this.size; z++) for (let x = 1; x < this.size; x++) {
        const i = z * V + x;
        let sx = 0, sz = 0, w = 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const j = i + dz * V + dx, fxx = flow[j * 2], fzz = flow[j * 2 + 1];
          if (!fxx && !fzz) continue;
          sx += fxx; sz += fzz; w++;
        }
        if (w) { tmp[i * 2] = sx / w * (this.riverMask[i] ? 1 : 0.9); tmp[i * 2 + 1] = sz / w * (this.riverMask[i] ? 1 : 0.9); }
      }
      flow.set(tmp);
    }
  }

  // Corriente en un punto del mundo (bilineal sobre el campo); null si no hay río.
  riverFlowAt(wx, wz) {
    if (!this.riverFlow) return null;
    const gx = wx + this.half, gz = wz + this.half, x = Math.floor(gx), z = Math.floor(gz);
    if (x < 0 || z < 0 || x >= this.size || z >= this.size) return null;
    const V = this.verts, fx = gx - x, fz = gz - z, i = z * V + x;
    if (!this.riverMask[i] && !this.riverMask[i + 1] && !this.riverMask[i + V] && !this.riverMask[i + V + 1]) return null;
    const f = this.riverFlow;
    const vx = (f[i * 2] * (1 - fx) + f[(i + 1) * 2] * fx) * (1 - fz) + (f[(i + V) * 2] * (1 - fx) + f[(i + V + 1) * 2] * fx) * fz;
    const vz = (f[i * 2 + 1] * (1 - fx) + f[(i + 1) * 2 + 1] * fx) * (1 - fz) + (f[(i + V) * 2 + 1] * (1 - fx) + f[(i + V + 1) * 2 + 1] * fx) * fz;
    return [vx, vz];
  }

  buildRiverMesh() {
    if (this.riverMesh) {
      this.group.remove(this.riverMesh);
      this.riverMesh.geometry.dispose();
    }
    const positions = [], colors = [], flows = [], indices = [];
    this.computeRiverFlow();
    const V = this.verts, size = this.size;
    // Malla de agua dilatada 2 celdas más allá de la máscara: la orilla ya no la recorta la malla sino el
    // shader, píxel a píxel, con la profundidad real (agua − terreno interpolado). Así el borde es una curva
    // suave y el agua se vuelve transparente de forma gradual sobre el fondo, como en los juegos actuales.
    const ring = new Int8Array(this.n).fill(-1), surfaceY = new Float32Array(this.n);
    const queue = [];
    for (let i = 0; i < this.n; i++) if (this.riverMask[i]) { ring[i] = 0; surfaceY[i] = this.riverHeight[i]; queue.push(i); }
    for (let r = 1; r <= 2; r++) {
      const next = [];
      for (const i of queue) {
        const x = i % V, z = (i - x) / V;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx > size || zz > size) continue;
          const j = zz * V + xx; if (ring[j] >= 0) continue;
          let sum = 0, w = 0;
          for (let ez = -1; ez <= 1; ez++) for (let ex = -1; ex <= 1; ex++) {
            const x2 = xx + ex, z2 = zz + ez; if (x2 < 0 || z2 < 0 || x2 > size || z2 > size) continue;
            const k = z2 * V + x2; if (ring[k] >= 0 && ring[k] < r) { if (!ex && !ez) continue; const wt = 1 / Math.hypot(ex, ez); sum += surfaceY[k] * wt; w += wt; }
          }
          if (!w) continue;
          ring[j] = r; surfaceY[j] = sum / w; next.push(j);
        }
      }
      queue.length = 0; queue.push(...next);
    }
    const vid = new Int32Array(this.n).fill(-1);
    const useVertex = i => {
      if (vid[i] >= 0) return vid[i];
      const x = i % V, z = (i - x) / V, ground = this.height[i];
      // Fuera del cauce el agua nunca flota más de unos centímetros sobre un suelo más bajo.
      // La orilla la recorta el campo de costa del shader; la superficie sigue plana más allá de la máscara (sin pendientes bruscas).
      const y = ring[i] === 0 ? surfaceY[i] : Math.min(surfaceY[i], ground + 0.3);
      const mouth = 1 - Math.min(1, Math.max(0, (y - CONFIG.WATER_LEVEL) / 0.7));
      positions.push(x - this.half, y, z - this.half);
      colors.push(0, 0, 0, mouth);
      flows.push(this.riverFlow[i * 2], this.riverFlow[i * 2 + 1]);
      return vid[i] = positions.length / 3 - 1;
    };
    for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
      const a = z * V + x, b = a + 1, c = a + V, d = c + 1;
      if (ring[a] < 0 && ring[b] < 0 && ring[c] < 0 && ring[d] < 0) continue;
      if (ring[a] < 0 || ring[b] < 0 || ring[c] < 0 || ring[d] < 0) continue; // solo celdas con nivel de agua definido en las 4 esquinas
      const ia = useVertex(a), ib = useVertex(b), ic = useVertex(c), id = useVertex(d);
      indices.push(ia, ic, ib, ib, ic, id);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 4));
    geo.setAttribute('aFlow', new THREE.BufferAttribute(new Float32Array(flows), 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    // Lit (MeshLambertMaterial, not the old unlit MeshBasicMaterial) so rivers pick up the same
    // sun/sky lighting as the ocean surface (ocean-material.js) instead of reading as a flat,
    // disconnected color right where a river meets the lit sea. Lambert rather than Standard/
    // Physical: the full PBR fragment shader (BRDF + envMap sampling) measurably raised frame
    // time whenever a lot of river surface was on screen (e.g. zooming/panning out over a big
    // lake), which pushed DynamicResolution (dynamic-resolution.js) into rescaling the renderer
    // more often — and that rescale resizes the composer's render targets (bloom, SSAO, SMAA) on
    // the main thread, which is what actually showed up as a black flash. Lambert's much cheaper
    // per-fragment lighting avoids feeding that loop while still shading with the scene's lights.
    // The material itself is built once and reused across rebuilds: this method reruns on every
    // terraform stroke and disaster (scheduleRiverRefresh), and recreating a lit material each
    // time forced a fresh WebGLProgram compile per rebuild — cheap for the old unlit
    // MeshBasicMaterial, but a multi-frame main-thread stall for a lit shader, especially once
    // compiled several times in a row while sculpting terrain.
    // Textura con las alturas del terreno: el shader del agua calcula la profundidad real de cada píxel.
    // Terreno suavizado solo en torno al agua: el contorno de profundidad 0 sale como una curva limpia.
    if (!this._riverGround || this._riverGround.image.data.length !== this.n) {
      this._riverGround?.dispose();
      this._riverGround = new THREE.DataTexture(new Float32Array(this.n), this.verts, this.verts, THREE.RedFormat, THREE.FloatType);
      this._riverGround.minFilter = this._riverGround.magFilter = THREE.NearestFilter;
    }
    {
      const g = this._riverGround.image.data; g.set(this.height);
      const cells = [];
      for (let i = 0; i < this.n; i++) if (ring[i] >= 0) cells.push(i);
      const tmpG = new Float32Array(cells.length);
      for (let pass = 0; pass < 3; pass++) {
        for (let k = 0; k < cells.length; k++) {
          const i = cells[k], x = i % V; if (x < 1 || x >= size || i < V || i >= this.n - V) { tmpG[k] = g[i]; continue; }
          tmpG[k] = (g[i] * 4 + g[i - 1] * 2 + g[i + 1] * 2 + g[i - V] * 2 + g[i + V] * 2 + g[i - V - 1] + g[i - V + 1] + g[i + V - 1] + g[i + V + 1]) / 16;
        }
        for (let k = 0; k < cells.length; k++) g[cells[k]] = tmpG[k];
      }
    }
    this._riverGround.needsUpdate = true;
    // Campo de orilla: máscara del río muy suavizada; su contorno cero es la línea de costa del agua (curva limpia, sin dientes de sierra).
    computeShoreDepth(this);
    if (!this._riverShore || this._riverShore.image.data.length !== this.n) {
      this._riverShore?.dispose();
      this._riverShore = new THREE.DataTexture(new Float32Array(this.n), this.verts, this.verts, THREE.RedFormat, THREE.FloatType);
      this._riverShore.minFilter = this._riverShore.magFilter = THREE.NearestFilter;
    }
    this._riverShore.image.data.set(this.shoreDepth); this._riverShore.needsUpdate = true;
    if (!this._riverUniforms) this._riverUniforms = { uRvGround: { value: null }, uRvShore: { value: null }, uRvGrid: { value: 1 }, uRvHalf: { value: 1 } };
    this._riverUniforms.uRvGround.value = this._riverGround; this._riverUniforms.uRvShore.value = this._riverShore;
    this._riverUniforms.uRvGrid.value = this.verts; this._riverUniforms.uRvHalf.value = this.half;
    if (!this._riverMaterial) {
      const mat = new THREE.MeshPhongMaterial({
        vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        specular: 0xb6c6d0, shininess: 150,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      });
      const uTime = this._waterTimeUniform, ru = this._riverUniforms;
      mat.onBeforeCompile = shader => {
        shader.uniforms.uTime = uTime;
        Object.assign(shader.uniforms, ru);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vRiverPosition; varying vec2 vFlow; attribute vec2 aFlow;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
          vRiverPosition = position; vFlow = aFlow;`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
            uniform float uTime; uniform sampler2D uRvGround; uniform sampler2D uRvShore; uniform float uRvGrid; uniform float uRvHalf;
            varying vec3 vRiverPosition; varying vec2 vFlow;
            float rvGround(vec2 p) {
              vec2 cell = clamp(p + uRvHalf, vec2(0.0), vec2(uRvGrid - 1.0001));
              vec2 base = floor(cell), f = fract(cell);
              float a = texture2D(uRvGround, (base + vec2(.5,.5)) / uRvGrid).r;
              float b = texture2D(uRvGround, (base + vec2(1.5,.5)) / uRvGrid).r;
              float c = texture2D(uRvGround, (base + vec2(.5,1.5)) / uRvGrid).r;
              float d = texture2D(uRvGround, (base + vec2(1.5,1.5)) / uRvGrid).r;
              return f.x + f.y <= 1.0 ? a + (b - a) * f.x + (c - a) * f.y : b * (1.0 - f.y) + c * (1.0 - f.x) + d * (f.x + f.y - 1.0);
            }
            float rvShore(vec2 p) {
              vec2 cell = clamp(p + uRvHalf, vec2(0.0), vec2(uRvGrid - 1.0001));
              vec2 base = floor(cell), f = fract(cell);
              float a = texture2D(uRvShore, (base + vec2(.5,.5)) / uRvGrid).r;
              float b = texture2D(uRvShore, (base + vec2(1.5,.5)) / uRvGrid).r;
              float c = texture2D(uRvShore, (base + vec2(.5,1.5)) / uRvGrid).r;
              float d = texture2D(uRvShore, (base + vec2(1.5,1.5)) / uRvGrid).r;
              return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
            }
            float rvHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
            float rvNoise(vec2 p) {
              vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
              return mix(mix(rvHash(i), rvHash(i + vec2(1.0, 0.0)), f.x), mix(rvHash(i + vec2(0.0, 1.0)), rvHash(i + vec2(1.0, 1.0)), f.x), f.y);
            }
            // Altura de ola: ruido isotrópico «arrastrado» a lo largo de la corriente (promedio de muestras desplazadas),
            // sin rotar coordenadas por celda, así no aparecen costuras ni rayas en V donde cambia la dirección.
            float rvWave(vec2 p, vec2 sm) {
              float a = rvNoise(p * 1.7) + rvNoise((p - sm) * 1.7) + rvNoise((p - sm * 2.0) * 1.7);
              float b = rvNoise(p * 3.6 + 7.0) + rvNoise((p - sm * 0.8) * 3.6 + 7.0);
              return a * 0.19 + b * 0.18;
            }`)
          .replace('#include <color_fragment>', `#include <color_fragment>
            float rvDepth = vRiverPosition.y - rvGround(vRiverPosition.xz);
            float rvShoreF = rvShore(vRiverPosition.xz);
            if (rvDepth < 0.012 || rvShoreF < 0.0) discard;
            float mouthK = diffuseColor.a;
            float depthT = clamp(rvDepth / 1.1, 0.0, 1.0);
            float deepK = depthT * depthT * (3.0 - 2.0 * depthT);
            vec3 shallowC = vec3(0.30, 0.56, 0.50), deepC = vec3(0.03, 0.30, 0.40);
            vec3 waterC = mix(shallowC, deepC, deepK);
            waterC = mix(waterC, vec3(0.09, 0.39, 0.38), mouthK);
            float waterA = mix(0.5, 0.95, sqrt(deepK)) * smoothstep(0.012, 0.06, rvDepth) * smoothstep(0.0, 0.05, rvShoreF);
            waterA = mix(waterA, max(waterA, 0.9 * smoothstep(0.012, 0.1, rvDepth) * smoothstep(0.0, 0.05, rvShoreF)), mouthK);
            diffuseColor = vec4(waterC, waterA);
            float spd = length(vFlow);
            vec2 rvDir = spd > 0.02 ? vFlow / spd : vec2(0.7, 0.7);
            vec2 rvSm = rvDir * (0.18 + 0.32 * min(spd, 1.6) + 1.3 * smoothstep(1.8, 2.4, spd));
            float ph0 = fract(uTime * 0.3), ph1 = fract(uTime * 0.3 + 0.5);
            float rvBlend = abs(ph0 * 2.0 - 1.0);
            vec2 drift = vec2(0.05, 0.035) * uTime;
            vec2 rp0 = vRiverPosition.xz - vFlow * ph0 * 1.0 + drift, rp1 = vRiverPosition.xz - vFlow * ph1 * 1.0 + drift;
            float wv = mix(rvWave(rp0, rvSm), rvWave(rp1, rvSm), rvBlend);
            diffuseColor.rgb *= 0.82 + wv * 0.24;
            // Espuma: franja en la orilla (por profundidad real) y en los tramos rápidos, rota por ruido.
            float foamN = mix(rvNoise(rp0 * 2.6), rvNoise(rp1 * 2.6), rvBlend);
            float shoreFoam = (1.0 - smoothstep(0.012, 0.05, rvDepth)) * smoothstep(0.5, 0.75, foamN + 0.1);
            float rapidFoam = smoothstep(0.62, 0.85, foamN) * smoothstep(1.2, 2.0, spd) * 0.6 + smoothstep(1.9, 2.4, spd) * 0.5 * smoothstep(0.5, 0.8, foamN);
            float foam = clamp(shoreFoam + rapidFoam, 0.0, 0.85) * (1.0 - mouthK * 0.5);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.96, 0.95), clamp(foam + smoothstep(1.8, 2.4, spd) * 0.22, 0.0, 0.75));
            diffuseColor.a = max(diffuseColor.a, foam * 0.92 * smoothstep(0.012, 0.08, rvDepth));`)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            {
              float e = 0.08;
              float h0a = rvWave(rp0, rvSm), h1a = rvWave(rp1, rvSm);
              float gx0 = rvWave(rp0 + vec2(e, 0.0), rvSm) - h0a, gz0 = rvWave(rp0 + vec2(0.0, e), rvSm) - h0a;
              float gx1 = rvWave(rp1 + vec2(e, 0.0), rvSm) - h1a, gz1 = rvWave(rp1 + vec2(0.0, e), rvSm) - h1a;
              float amp = (0.5 + 0.7 * min(spd, 1.6)) / e * 0.2;
              vec3 bump = vec3(-mix(gx0, gx1, rvBlend), 0.0, -mix(gz0, gz1, rvBlend)) * amp;
              normal = normalize(normal + (viewMatrix * vec4(bump, 0.0)).xyz);
            }`)
          .replace('#include <opaque_fragment>', `
            vec3 rvV = normalize(vViewPosition);
            float fres = pow(1.0 - clamp(dot(rvV, normal), 0.0, 1.0), 3.0);
            // Reflejo del cielo: dirección reflejada en el mundo → degradado horizonte/cénit con el color de la niebla.
            vec3 rvR = inverseTransformDirection(reflect(-rvV, normal), viewMatrix);
            vec3 rvSky = mix(fogColor, fogColor * vec3(0.62, 0.8, 1.1) + vec3(0.02, 0.05, 0.1), smoothstep(0.0, 0.7, rvR.y));
            outgoingLight = mix(outgoingLight, rvSky, clamp(0.12 + fres * 0.62, 0.0, 0.75) * smoothstep(0.02, 0.25, rvDepth));
            diffuseColor.a = mix(diffuseColor.a, 1.0, fres * 0.3 * smoothstep(0.02, 0.2, rvDepth));
            #include <opaque_fragment>`);
      };
      this._riverMaterial = mat;
    }
    const mesh = new THREE.Mesh(geo, this._riverMaterial);
    mesh.frustumCulled = false;
    mesh.visible = indices.length > 0;
    mesh.renderOrder = 1;
    this.riverMesh = mesh;
    this.group.add(mesh);
    this._riverVisualDirty = false;
    if (!this.riverLife) this.riverLife = new RiverLife(this);
    this.riverLife.rebuild();
  }

  // Ice sits at a
  // frozen-water height (from riverHeight/sea level) that can differ from a dry neighboring
  // corner's full terrain height by a lot on a cold mountainside, which used to render as the
  // same kind of cliff wall. Lava doesn't have that mismatch (its "active" height is just the
  // ground +0.1), so this is a no-op behavior change there, but sharing one code path keeps
  // both consistent instead of drifting.
  _buildClimateOverlay(existing, field, { color, opacity, emissive = 0x000000 } = {}) {
    if (existing) {
      this.group.remove(existing);
      existing.geometry.dispose();
      existing.material.dispose();
    }
    const isIce = field === this.ice;
    const activeHeight = i => isIce ? Math.max(CONFIG.WATER_LEVEL, this.riverHeight[i] || CONFIG.WATER_LEVEL) + 0.1 : this.height[i] + 0.1;
    const positions = [];
    const colors = [];
    const indices = [];
    const tint = new THREE.Color(color);
    let any = false;
    for (let z = 0; z < this.size; z++) {
      for (let x = 0; x < this.size; x++) {
        const ia = this.idx(x, z), ib = this.idx(x + 1, z), ic = this.idx(x, z + 1), id = this.idx(x + 1, z + 1);
        const aa = field[ia] === 1, ab = field[ib] === 1, ac = field[ic] === 1, ad = field[id] === 1;
        if (!aa && !ab && !ac && !ad) continue;
        let rim = CONFIG.WATER_LEVEL;
        if (isIce) {
          let sum = 0, count = 0;
          if (aa) { sum += activeHeight(ia); count++; }
          if (ab) { sum += activeHeight(ib); count++; }
          if (ac) { sum += activeHeight(ic); count++; }
          if (ad) { sum += activeHeight(id); count++; }
          if (count) rim = sum / count;
        }
        const cornerHeight = (i, active) => active ? activeHeight(i) : (isIce ? Math.min(this.height[i], rim + 0.15) : this.height[i]);
        const [ax, az] = this.gridToWorld(x, z);
        const [bx, bz] = this.gridToWorld(x + 1, z);
        const [cx, cz] = this.gridToWorld(x, z + 1);
        const [dx, dz] = this.gridToWorld(x + 1, z + 1);
        const base = positions.length / 3;
        positions.push(
          ax, cornerHeight(ia, aa), az, bx, cornerHeight(ib, ab), bz,
          cx, cornerHeight(ic, ac), cz, dx, cornerHeight(id, ad), dz,
        );
        // El hielo se desvanece hacia el borde del mundo y donde apenas hiela, para no dejar un
        // corte recto de celdas sobre el mar.
        const fade = i => {
          if (!isIce) return 1;
          const edge = Math.min(i % this.verts, (i / this.verts) | 0, this.size - (i % this.verts), this.size - ((i / this.verts) | 0));
          const edgeFade = smoothstep(Math.min(1, edge / 14));
          const cold = 0.4 + 0.6 * Math.min(1, Math.max(0, (-2 - this.temperature[i]) / 6));
          return edgeFade * cold;
        };
        const pushColor = (active, i) => colors.push(tint.r, tint.g, tint.b, active ? opacity * fade(i) : 0);
        pushColor(aa, ia); pushColor(ab, ib); pushColor(ac, ic); pushColor(ad, id);
        indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        any = true;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 4));
    geometry.setIndex(indices);
    // MeshStandardMaterial is lit and needs a normal attribute — without one, WebGL falls back to
    // the attribute's zero default, and normalize(vec3(0,0,0)) in the lighting shader is NaN. That
    // NaN pixel color then spreads: UnrealBloomPass's Gaussian blur passes average each pixel with
    // its neighbors, so a single frame with NaN ice pixels (present whenever climate:'mixto' rolls
    // an arctic region large enough to matter, never for a uniform climate) corrupts progressively
    // more of the bloom buffer at each of its 5 mip levels — reproduced live as a black screen on
    // NVIDIA/ANGLE (WebGL logged "Framebuffer is incomplete: Attachment has zero size" once the
    // corruption hit a render target) and as a severe, escalating frame-time collapse on Intel
    // integrated graphics (no such warning, just DynamicResolution driving the resolution to its
    // floor trying to compensate). Confirmed by toggling ice-mesh visibility and material
    // roughness/metalness live: only removing the mesh (or, here, giving it real normals) fixes it
    // — the material's reflectivity settings were not the cause.
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, transparent: true, opacity: 1, depthWrite: false,
      roughness: field === this.ice ? 0.18 : 0.7, metalness: field === this.ice ? 0.18 : 0,
      emissive, emissiveIntensity: field === this.lava ? 0.75 : 0, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.visible = any;
    mesh.renderOrder = 2;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  buildClimateOverlays() {
    this.iceMesh = this._buildClimateOverlay(this.iceMesh, this.ice, { color: 0xb9e4ef, opacity: 0.72 });
    this.lavaMesh = this._buildClimateOverlay(this.lavaMesh, this.lava, { color: 0xff5a19, opacity: 0.92, emissive: 0xff2b00 });
    this._climateVisualDirty = false;
  }

  buildMineralMesh() {
    if (this.mineralMeshes?.length) {
      for (const m of this.mineralMeshes) { this.group.remove(m); m.dispose?.(); }
      this.mineralMeshes[0].geometry.dispose();
      this.mineralMeshes[0].material.dispose();
    } else if (this.mineralMesh) {
      this.group.remove(this.mineralMesh);
      this.mineralMesh.geometry.dispose();
      this.mineralMesh.material.dispose();
    }
    const geometry = new THREE.DodecahedronGeometry(0.22, 1);
    geometry.translate(0, 0.18, 0);
    // polygonOffset pushes the rock slightly toward the camera in the depth test only (same
    // technique terrain-roads.js's road material uses) — without it, a rock's lower faces sit
    // almost exactly at the terrain's own surface (see the -0.09*scale embed below), and two
    // coincident surfaces z-fight: which one wins the depth test flips pixel-by-pixel as the
    // camera moves, reading as the rock's shading flickering/"moving" on its own.
    const material = new THREE.MeshStandardMaterial({
      roughness: 0.88, metalness: 0.04,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    // Las rocas se reparten en sectores (cada uno su InstancedMesh) para que la GPU descarte
    // por vista y por sombra las que no se ven: en un mapa grande eran 3.200 rocas siempre dibujadas.
    const MAX_ROCKS = 3200, SECTOR = 48;
    const buckets = new Map();
    let total = 0;
    for (let z = 1; z < this.size && total < MAX_ROCKS; z++) {
      for (let x = 1; x < this.size && total < MAX_ROCKS; x++) {
        const i = this.idx(x, z);
        if (!this.mineralType[i] || this.mineralAmount[i] <= 0) continue;
        const key = Math.floor(x / SECTOR) + ',' + Math.floor(z / SECTOR);
        let list = buckets.get(key); if (!list) buckets.set(key, list = []);
        list.push(i); total++;
      }
    }
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    const meshes = [];
    for (const list of buckets.values()) {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach((i, n) => {
        const x = i % this.verts, z = (i - x) / this.verts, type = this.mineralType[i];
        const [wx, wz] = this.gridToWorld(x, z);
        const scale = 0.75 + Math.min(1, this.mineralAmount[i] / 70) * 0.65;
        matrix.compose(
          new THREE.Vector3(wx, lowestSupport(this, wx, wz, .23 * scale) - 0.09 * scale, wz),
          new THREE.Quaternion().setFromAxisAngle(_upAxis, cellHash(x, z, 941) * Math.PI * 2),
          new THREE.Vector3(scale, scale, scale),
        );
        mesh.setMatrixAt(n, matrix);
        color.set(type === 1 ? 0x85847d : (type === 2 ? 0xa58a53 : 0x807488));
        mesh.setColorAt(n, color);
      });
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.group.add(mesh);
      meshes.push(mesh);
    }
    if (!meshes.length) { // sin rocas: una malla vacía mantiene viva la geometría y el material compartidos
      const empty = new THREE.InstancedMesh(geometry, material, 1);
      empty.count = 0; empty.frustumCulled = false; this.group.add(empty); meshes.push(empty);
    }
    this.mineralMeshes = meshes;
    this.mineralMesh = meshes[0];
    const primary = meshes[0];
    loadEnvironmentMesh('./assets/packs/ImageToStl.com_free_pack_rocks_stylized/mesh-3.glb', 0.44).then(model => {
      if (!model || this._disposed || this.mineralMeshes !== meshes) return;
      primary.geometry.dispose();
      // Rebuild a closed shell from the asset silhouette; no overlapping interior
      // surfaces or unreliable imported normals can flicker as the camera moves.
      const points = [], position = model.geometry.attributes.position;
      for (let i = 0; i < position.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(position, i));
      // Solo ~28 puntos de la silueta: la envolvente convexa pasa de ~300 a ~50 triángulos por roca.
      const step = Math.max(1, Math.floor(points.length / 28));
      const shell = new ConvexGeometry(points.filter((_, k) => k % step === 0));
      shell.computeBoundingSphere();
      for (const m of meshes) { m.geometry = shell; m.computeBoundingSphere(); }
    });
    this._mineralVisualDirty = false;
  }

  buildRainMesh() {
    if (this.rainMesh) {
      this.group.remove(this.rainMesh);
      this.rainMesh.geometry.dispose();
      this.rainMesh.material.dispose();
    }
    // Lluvia en trazos que sigue a la cámara: un volumen de ±RAIN_R alrededor del punto de mira.
    const count = 1700, R = 46;
    const positions = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = (cellHash(i, 17, 3) - 0.5) * 2 * R, y = cellHash(i, 29, 7) * 40, z = (cellHash(i, 43, 11) - 0.5) * 2 * R;
      positions.set([x, y + 0.75, z, x, y, z], i * 6);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.LineBasicMaterial({ color: 0xc4dcee, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
    this.rainMesh = new THREE.LineSegments(geometry, material);
    this.rainFocus = this.rainFocus || { x: 0, z: 0 };
    this.rainMesh.visible = false;
    this.rainMesh.frustumCulled = false;
    this.group.add(this.rainMesh);
  }

  colorAt(i, out = _terrainColorOut) {
    const h = this.height[i];
    if (this.burnt[i]) return out.set(0x2c2724).multiplyScalar(this.jitter[i]);
    // Short village turf separates garden plots from the packed-earth street network.
    const hEff = h;
    sampleRamp(WET_RAMP, hEff, _wetC);
    sampleRamp(DRY_RAMP, hEff, _dryC);
    const m = h <= CONFIG.WATER_LEVEL + 0.5 ? 0.5 : this.moisture[i];
    const c = out.copy(_dryC).lerp(_wetC, m);
    if (this.swampy[i] && h > CONFIG.WATER_LEVEL && h < CONFIG.WATER_LEVEL + 3.5) c.lerp(SWAMP_TINT, 0.55);
    const biomeId = BIOME_IDS[this.biome[i]] || 'grassland';
    // Blend continuous environmental fields rather than jumping between biome IDs.
    const temp = this.temperature[i];
    _biomeTint.set(BIOME_TINTS.desert).lerp(_wetC.set(BIOME_TINTS.grassland), smoothstep((m-.10)/.32));
    _biomeTint.lerp(_wetC.set(BIOME_TINTS.forest), smoothstep((m-.44)/.32));
    _biomeTint.lerp(_wetC.set(BIOME_TINTS.jungle), smoothstep((temp-21)/9)*smoothstep((m-.62)/.25));
    _biomeTint.lerp(_wetC.set(BIOME_TINTS.autumn), smoothstep((16-temp)/7)*smoothstep((m-.48)/.2)*smoothstep((temp-1)/7));
    _biomeTint.lerp(_wetC.set(0x929e87), smoothstep((6-temp)/12));
    _biomeTint.lerp(_wetC.set(0x888a7e), smoothstep((h-(CONFIG.MAX_H-3))/3)*.8);
    if (this.swampy[i]) _biomeTint.lerp(_wetC.set(BIOME_TINTS.swamp),.55);
    if (this.lava[i]) _biomeTint.set(BIOME_TINTS.volcanic);
    c.lerp(_biomeTint, .9*smoothstep((h-CONFIG.WATER_LEVEL-.5)/1.8));
    const snow = smoothstep((-temp-1)/9);
    const summitSnow = smoothstep((h-(CONFIG.MAX_H-.6))/.6)*smoothstep((8-temp)/10)*.6;
    if (biomeId !== 'ocean' && !this.lava[i]) c.lerp(_wetC.set(0xe4e9e7), Math.max(snow,summitSnow));
    // Manchas de color a gran escala (claros secos, zonas húmedas, suelo oscuro): rompen la uniformidad.
    const px = i % this.verts, pz = (i / this.verts) | 0;
    const patch = patchNoise(px / 7, pz / 7);
    if (h > CONFIG.WATER_LEVEL + 1 && biomeId !== 'ocean' && !this.lava[i]) {
      c.lerp(_patchWarm.set(0x9fb04a), Math.max(0, patch - .5) * .42);
      c.lerp(_patchDark.set(0x3d6b31), Math.max(0, .42 - patch) * .5);
    }
    // Variación a escala de región (≈25 celdas): zonas de pasto lima y de verde profundo, como en un mapa pintado a mano.
    if (h > CONFIG.WATER_LEVEL + 1.5 && biomeId !== 'ocean' && biomeId !== 'desert' && biomeId !== 'tundra' && !this.lava[i] && snow < .2) {
      const macro = patchNoise(px / 23 + 50, pz / 23 - 20), macro2 = patchNoise(px / 11 - 9, pz / 11 + 31);
      c.lerp(_patchWarm.set(0x98b845), Math.max(0, macro - .52) * .85);
      c.lerp(_patchDark.set(0x2f6a3a), Math.max(0, .4 - macro) * .75);
      c.multiplyScalar(.93 + macro2 * .14);
    }
    // Cauce y orillas: lecho de grava y limo bajo el agua, suelo húmedo y oscuro en las márgenes.
    if (this.riverMask[i]) {
      c.lerp(_bankBed.set(0x7b7560), .75);
    } else if (h > CONFIG.WATER_LEVEL + .3 && !this.lava[i]) {
      let near = 9;
      for (let dz = -3; dz <= 3 && near > 1; dz++) for (let dx = -3; dx <= 3; dx++) {
        const x = px + dx, z = pz + dz;
        if (x < 0 || z < 0 || x > this.size || z > this.size) continue;
        if (this.riverMask[z * this.verts + x]) { const d = Math.hypot(dx, dz); if (d < near) near = d; }
      }
      if (near < 4) {
        const t = 1 - near / 4;
        c.lerp(_bankMud.set(0x4d4636), t * t * .6);
        c.lerp(_bankSand.set(0xb5a77c), Math.max(0, 1 - near / 1.6) * .25);
      }
    }
    c.multiplyScalar(this.jitter[i]);
    // Césped de aldea: mezcla suave con el pasto natural (antes un color plano distinto que dibujaba rectángulos).
    if (this.settlementGround[i] && Math.min(c.r, c.g, c.b) < .6) c.lerp(_turfC.set(0x7aa84c), .45).multiplyScalar(.97 + this.jitter[i] * .06);
    return c;
  }

  _disposeTerrainChunks() {
    for (const chunk of this._terrainChunks || []) { this.group.remove(chunk); chunk.geometry.dispose(); }
    this._terrainChunks = [];
  }

  // El terreno se dibuja en bloques que comparten los mismos buffers (posición, color, normal) pero
  // tienen su propio índice y volumen: la cámara y la luz solo dibujan los bloques que ven.
  // Índice de baja resolución (una de cada dos filas/columnas) con los bordes del bloque a resolución
  // completa, de modo que no queden grietas con los bloques vecinos (T-junctions).
  _coarseTerrainIndex(cx, cz, x1, z1) {
    const V = this.verts, out = [];
    const id = (x, z) => z * V + x;
    for (let z = cz; z < z1; z += 2) {
      for (let x = cx; x < x1; x += 2) {
        const bottom = z === cz, top = z + 2 === z1, left = x === cx, right = x + 2 === x1;
        if (!bottom && !top && !left && !right) {
          const a = id(x, z), b = id(x + 2, z), c = id(x, z + 2), d = id(x + 2, z + 2);
          out.push(a, c, b, b, c, d);
          continue;
        }
        const ring = [];
        ring.push(id(x, z)); if (bottom) ring.push(id(x + 1, z));
        ring.push(id(x + 2, z)); if (right) ring.push(id(x + 2, z + 1));
        ring.push(id(x + 2, z + 2)); if (top) ring.push(id(x + 1, z + 2));
        ring.push(id(x, z + 2)); if (left) ring.push(id(x, z + 1));
        const apexId = id(x + (left ? 2 : 0), z + (bottom ? 2 : 0));
        const a = ring.indexOf(apexId), n = ring.length;
        for (let i = 1; i < n - 1; i++) {
          const p0 = ring[a], p1 = ring[(a + i) % n], p2 = ring[(a + i + 1) % n];
          out.push(p0, p2, p1); // mismo sentido de giro que el índice completo
        }
      }
    }
    return new Uint32Array(out);
  }

  // Elige por bloque la resolución según la distancia a la cámara (con histéresis para evitar parpadeo).
  updateTerrainLod(camera) {
    if (!camera || !this._terrainChunks?.length) return;
    const cp = camera.position;
    for (const chunk of this._terrainChunks) {
      const lod = chunk.userData.lod;
      if (!lod?.coarse) continue;
      const d = Math.hypot(cp.x - lod.cx, cp.z - lod.cz) + Math.max(0, cp.y - 20) * 0.5;
      const want = lod.using ? d > 95 : d > 125;
      if (want === !!lod.using) continue;
      lod.using = want ? 1 : 0;
      chunk.geometry.setIndex(want ? lod.coarse : lod.full);
    }
  }

  _buildTerrainChunks(geo, material) {
    this._disposeTerrainChunks();
    const size = this.size, V = this.verts;
    const chunkCells = Math.max(24, Math.ceil(size / 12 / 4) * 4);
    const lodEnabled = size >= 300;
    const top = CONFIG.MAX_H + 4;
    for (let cz = 0; cz < size; cz += chunkCells) {
      for (let cx = 0; cx < size; cx += chunkCells) {
        const x1 = Math.min(size, cx + chunkCells), z1 = Math.min(size, cz + chunkCells);
        const indices = new Uint32Array((x1 - cx) * (z1 - cz) * 6);
        let k = 0;
        for (let z = cz; z < z1; z++) {
          for (let x = cx; x < x1; x++) {
            const a = z * V + x, b = a + 1, c = a + V, d = c + 1;
            indices[k++] = a; indices[k++] = c; indices[k++] = b; indices[k++] = b; indices[k++] = c; indices[k++] = d;
          }
        }
        const chunkGeo = new THREE.BufferGeometry();
        chunkGeo.setAttribute('position', geo.attributes.position);
        chunkGeo.setAttribute('color', geo.attributes.color);
        chunkGeo.setAttribute('normal', geo.attributes.normal);
        chunkGeo.setIndex(new THREE.BufferAttribute(indices, 1));
        const coarse = lodEnabled && (x1 - cx) % 2 === 0 && (z1 - cz) % 2 === 0 && x1 - cx >= 8 && z1 - cz >= 8 ? this._coarseTerrainIndex(cx, cz, x1, z1) : null;
        const [minX, minZ] = this.gridToWorld(cx, cz), [maxX, maxZ] = this.gridToWorld(x1, z1);
        chunkGeo.boundingBox = new THREE.Box3(new THREE.Vector3(minX, -2, minZ), new THREE.Vector3(maxX, top, maxZ));
        chunkGeo.boundingSphere = chunkGeo.boundingBox.getBoundingSphere(new THREE.Sphere());
        const chunk = new THREE.Mesh(chunkGeo, material);
        chunk.castShadow = true; chunk.receiveShadow = true;
        chunk.matrixAutoUpdate = false; chunk.name = 'Terrain chunk';
        chunk.userData.lod = { full: chunkGeo.index, coarse: coarse && new THREE.BufferAttribute(coarse, 1), cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, using: 0 };
        this._terrainChunks.push(chunk);
        this.group.add(chunk);
      }
    }
  }

  buildTerrainMesh() {
    this._disposeTerrainChunks();
    if (this.terrainMesh) {
      this.group.remove(this.terrainMesh);
      this.terrainMesh.geometry.disposeBoundsTree?.();
      this.terrainMesh.geometry.dispose();
      this.terrainMesh.material.dispose();
    }
    const V = this.verts;
    const positions = new Float32Array(this.n * 3);
    const colors = new Float32Array(this.n * 3);
    for (let vz = 0; vz < V; vz++) {
      for (let vx = 0; vx < V; vx++) {
        const i = this.idx(vx, vz);
        const [wx, wz] = this.gridToWorld(vx, vz);
        positions[i * 3] = wx;
        positions[i * 3 + 1] = this.height[i];
        positions[i * 3 + 2] = wz;
        const c = this.colorAt(i);
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
      }
    }
    const indices = [];
    for (let z = 0; z < this.size; z++) {
      for (let x = 0; x < this.size; x++) {
        const a = this.idx(x, z), b = this.idx(x + 1, z), c = this.idx(x, z + 1), d = this.idx(x + 1, z + 1);
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    geo.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(0, CONFIG.MAX_H * 0.5, 0),
      Math.sqrt(this.half * this.half * 2 + CONFIG.MAX_H * CONFIG.MAX_H * 0.25),
    );
    // Built once here; refreshTerrainRegion() below keeps it in sync with edits via refit()
    // instead of rebuilding it from scratch on every brush stroke.
    geo.computeBoundsTree();
    // FrontSide, not DoubleSide: the camera rig never dips below the terrain's own surface
    // (see CameraRig's polar clamp), so the back face was shaded and shadow-mapped on every
    // one of this mesh's ~115k triangles (large map) for a face nothing ever sees.
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.0, side: THREE.FrontSide });
    applyTerrainDetailShader(mat);
    const mesh = new THREE.Mesh(geo, mat);
    // La malla completa solo sirve para los rayos (selección con BVH y ediciones); se dibuja por bloques.
    mesh.visible = false;
    this.terrainMesh = mesh;
    this.group.add(mesh);
    this._buildTerrainChunks(geo, mat);
    this._terrainColorDirty = false;
    this._terrainGeometryDirty = false;
    this._terrainDirtyBounds = null;
  }

  _markTerrainDirty(vx, vz) {
    if (!this._terrainDirtyBounds) {
      this._terrainDirtyBounds = { minX: vx, minZ: vz, maxX: vx, maxZ: vz };
      return;
    }
    const bounds = this._terrainDirtyBounds;
    bounds.minX = Math.min(bounds.minX, vx);
    bounds.minZ = Math.min(bounds.minZ, vz);
    bounds.maxX = Math.max(bounds.maxX, vx);
    bounds.maxZ = Math.max(bounds.maxZ, vz);
  }

  _markAttributeRows(attribute, bounds, itemSize) {
    attribute.clearUpdateRanges?.();
    if (attribute.addUpdateRange) {
      for (let z = bounds.minZ; z <= bounds.maxZ; z++) {
        const start = this.idx(bounds.minX, z) * itemSize;
        attribute.addUpdateRange(start, (bounds.maxX - bounds.minX + 1) * itemSize);
      }
    } else {
      attribute.updateRange.offset = this.idx(bounds.minX, bounds.minZ) * itemSize;
      attribute.updateRange.count = (this.idx(bounds.maxX, bounds.maxZ) - this.idx(bounds.minX, bounds.minZ) + 1) * itemSize;
    }
    attribute.needsUpdate = true;
  }

  refreshTerrainRegion() {
    if (!this.terrainMesh || (!this._terrainColorDirty && !this._terrainGeometryDirty)) return;
    const geo = this.terrainMesh.geometry;
    const dirty = this._terrainDirtyBounds || { minX: 0, minZ: 0, maxX: this.size, maxZ: this.size };
    const bounds = {
      minX: Math.max(0, dirty.minX), minZ: Math.max(0, dirty.minZ),
      maxX: Math.min(this.size, dirty.maxX), maxZ: Math.min(this.size, dirty.maxZ),
    };
    if (this._terrainColorDirty) this._markAttributeRows(geo.attributes.color, bounds, 3);
    if (this._terrainGeometryDirty) {
      if (this._seabedTexture) updateSeabed(this);
      this._markAttributeRows(geo.attributes.position, bounds, 3);
      const normal = geo.attributes.normal;
      const normalBounds = {
        minX: Math.max(0, bounds.minX - 1), minZ: Math.max(0, bounds.minZ - 1),
        maxX: Math.min(this.size, bounds.maxX + 1), maxZ: Math.min(this.size, bounds.maxZ + 1),
      };
      for (let z = normalBounds.minZ; z <= normalBounds.maxZ; z++) {
        for (let x = normalBounds.minX; x <= normalBounds.maxX; x++) {
          const left = this.height[this.idx(Math.max(0, x - 1), z)];
          const right = this.height[this.idx(Math.min(this.size, x + 1), z)];
          const down = this.height[this.idx(x, Math.max(0, z - 1))];
          const up = this.height[this.idx(x, Math.min(this.size, z + 1))];
          const nx = left - right, ny = 2, nz = down - up;
          const length = Math.hypot(nx, ny, nz) || 1;
          normal.setXYZ(this.idx(x, z), nx / length, ny / length, nz / length);
        }
      }
      this._markAttributeRows(normal, normalBounds, 3);
      // Positions moved — the bounds tree built in buildTerrainMesh() is now stale for this
      // region. refit() updates node bounds from the current positions in place; much cheaper
      // than computeBoundsTree()'s full rebuild, which would otherwise re-run on every brush
      // stroke while terraforming.
      geo.boundsTree?.refit();
    }
    this._terrainColorDirty = false;
    this._terrainGeometryDirty = false;
    this._terrainDirtyBounds = null;
  }

  writeVertex(vx, vz, updatePosition = true) {
    const i = this.idx(vx, vz);
    const pos = this.terrainMesh.geometry.attributes.position;
    const col = this.terrainMesh.geometry.attributes.color;
    this._markTerrainDirty(vx, vz);
    if (updatePosition) {
      pos.setY(i, this.height[i]);
      if (this._grassGroundTexture) this._grassGroundTexture.needsUpdate = true;
      this._terrainGeometryDirty = true;
    }
    const c = this.colorAt(i);
    col.setXYZ(i, c.r, c.g, c.b);
    this._terrainColorDirty = true;
  }

  buildWaterMesh() {
    if (this.waterMesh) {
      this.group.remove(this.waterMesh);
      this.waterMesh.geometry.dispose();
      this.waterMesh.material.dispose();
    }
    updateSeabed(this);
    const span = this.size + 64;
    const waterSegCap = [32, 200, 260, 320][Math.max(0, Math.min(3, this.graphics.water | 0))];
    const seg = this.graphics.water === 0 ? 32 : Math.min(waterSegCap, Math.round(span * (this.graphics.water >= 3 ? 1 : 0.6)));
    const geo = new THREE.PlaneGeometry(span, span, seg, seg);
    geo.rotateX(-Math.PI / 2);
    // Keep the coastal grid resolution; stretch only its outermost ring beyond
    // the camera's far plane. This adds no vertices or draw calls.
    const horizon = Math.max(10000, span);
    const positions = geo.attributes.position;
    for (let z = 0; z <= seg; z++) {
      for (let x = 0; x <= seg; x++) {
        const i = z * (seg + 1) + x;
        if (x === 0 || x === seg) positions.setX(i, x === 0 ? -horizon : horizon);
        if (z === 0 || z === seg) positions.setZ(i, z === 0 ? -horizon : horizon);
      }
    }
    const mat = createOceanMaterial(this);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = CONFIG.WATER_LEVEL;
    mesh.receiveShadow = false;
    this.waterMesh = mesh;
    this.group.add(mesh);
  }

  // ---------- Trees (round / pine / dry archetypes, each independently instanced) ----------
  setGraphics(settings = {}) {
    const next = resolveGraphics(settings), previous = this.graphics;
    this.graphics = next;
    this._grassCamera = null;
    this._waterQualityUniform.value = next.water;
    this._windStrengthUniform.value = next.wind ? 1 : 0;
    if (this.waterMesh && next.water !== previous.water) this.buildWaterMesh();
    if (this.grassMesh && next.vegetation !== previous.vegetation) this.scatterGrass();
  }

  _treeArchetype(kind) {
    if (kind === 'pine') {
      return {
        trunkGeo: new THREE.CylinderGeometry(0.045, 0.09, 1, 5),
        trunkMat: new THREE.MeshStandardMaterial({ color: 0x4a3420, roughness: 1 }),
        aGeo: new THREE.ConeGeometry(0.42, 0.62, 7),
        aMat: new THREE.MeshStandardMaterial({ color: 0x347443, roughness: 0.9, flatShading: true }),
        bGeo: new THREE.ConeGeometry(0.3, 0.46, 7),
        bMat: new THREE.MeshStandardMaterial({ color: 0x4c9650, roughness: 0.9, flatShading: true }),
      };
    }
    if (kind === 'dry') {
      return {
        trunkGeo: new THREE.CylinderGeometry(0.04, 0.075, 1, 5),
        trunkMat: new THREE.MeshStandardMaterial({ color: 0x6b5a3f, roughness: 1 }),
        aGeo: new THREE.IcosahedronGeometry(0.22, 0),
        aMat: new THREE.MeshStandardMaterial({ color: 0x8a7a4a, roughness: 1, flatShading: true }),
        bGeo: new THREE.IcosahedronGeometry(0.15, 0),
        bMat: new THREE.MeshStandardMaterial({ color: 0x746540, roughness: 1, flatShading: true }),
      };
    }
    return {
      trunkGeo: new THREE.CylinderGeometry(0.055, 0.1, 1, 5),
      trunkMat: new THREE.MeshStandardMaterial({ color: 0x5b3d24, roughness: 1 }),
      aGeo: new THREE.IcosahedronGeometry(0.46, 0),
      aMat: new THREE.MeshStandardMaterial({ color: 0x3d8b3f, roughness: 0.9, flatShading: true }),
      bGeo: new THREE.IcosahedronGeometry(0.32, 0),
      bMat: new THREE.MeshStandardMaterial({ color: 0x62a84e, roughness: 0.9, flatShading: true }),
    };
  }

  buildTreeMeshes() {
    this.treeRenderer?.dispose();
    this.treeRenderer = null;
    this._treeVisualRevision++;
    if (this.treeMeshes) {
      for (const kind of TREE_KINDS) {
        const set = this.treeMeshes[kind];
        for (const geometry of set.lods || []) geometry.dispose();
        this.group.remove(set.trunk, set.foliageA, set.foliageB);
        set.trunk.dispose(); set.foliageA.dispose(); set.foliageB.dispose();
        set.trunk.geometry.dispose(); set.trunk.material.dispose();
        set.trunk.customDepthMaterial?.dispose();
        set.foliageA.geometry.dispose(); set.foliageA.material.dispose();
        set.foliageB.geometry.dispose(); set.foliageB.material.dispose();
      }
    }
    this.treeMeshes = {};
    this.treeJitterByKind = {};
    for (const kind of TREE_KINDS) {
      const arch = this._treeArchetype(kind);
      const trunk = new THREE.InstancedMesh(arch.trunkGeo, arch.trunkMat, this.treeKindCapacity);
      const foliageA = new THREE.InstancedMesh(arch.aGeo, arch.aMat, this.treeKindCapacity);
      const foliageB = new THREE.InstancedMesh(arch.bGeo, arch.bMat, this.treeKindCapacity);
      trunk.castShadow = foliageA.castShadow = foliageB.castShadow = true;
      trunk.receiveShadow = foliageA.receiveShadow = foliageB.receiveShadow = true;
      trunk.frustumCulled = foliageA.frustumCulled = foliageB.frustumCulled = false;
      for (const mesh of [trunk, foliageA, foliageB]) {
        mesh.count = 0;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      }
      this.group.add(trunk, foliageA, foliageB);
      this.treeMeshes[kind] = { trunk, foliageA, foliageB };
      const jitterArr = new Float32Array(this.treeKindCapacity);
      for (let s = 0; s < this.treeKindCapacity; s++) jitterArr[s] = this._seededRandom();
      this.treeJitterByKind[kind] = jitterArr;
      const set = this.treeMeshes[kind];
      trunk.geometry.dispose(); trunk.material.dispose();
      trunk.geometry = createTreeGeometry(kind);
      const atlas = getFoliageAtlas();
      trunk.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, map: atlas || null, alphaTest: atlas ? .4 : 0, side: THREE.DoubleSide });
      addVegetationWind(trunk.material, this._waterTimeUniform, this._windStrengthUniform, 4.2);
      trunk.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: atlas || null, alphaTest: atlas ? .4 : 0 });
      addVegetationWind(trunk.customDepthMaterial, this._waterTimeUniform, this._windStrengthUniform, 4.2);
      foliageA.visible = foliageB.visible = false;
      set.asset = true;
      set.lods = [createTreeGeometry(kind, 1), createTreeGeometry(kind, 2)];
    }
  }

  _decideTreeKind(i) {
    const biome = BIOME_IDS[this.biome[i]] || 'grassland';
    const vx = i % this.verts, vz = Math.floor(i / this.verts);
    const roll = cellHash(vx, vz, 77);
    const warm = this.temperature[i];
    const hAbove = this.height[i] - CONFIG.WATER_LEVEL;
    // Palmeras en playas cálidas, oasis y selvas húmedas.
    if (warm > 19 && !this.swampy[i] && ((hAbove < 2.6 && roll < .38) || (biome === 'jungle' && roll < .12) || (biome === 'desert' && this.moisture[i] > .16 && roll < .55))) return 5;
    if (this.swampy[i] || biome === 'swamp' || biome === 'desert' || biome === 'savanna') return 2;
    if (biome === 'tundra' || biome === 'alpine') return 1;
    if (biome === 'forest' && this.temperature[i] < 17 && cellHash(vx, vz, 31) < .65) return 1;
    if (biome === 'autumn') return roll > .86 ? 7 : 3;
    // Cipreses/álamos: siluetas altas y estrechas junto a prados y orillas de agua.
    if ((biome === 'meadow' || biome === 'grassland') && roll > .9) return 6;
    if (biome === 'meadow' || (biome === 'forest' && cellHash(vx, vz, 51) > .7)) return 4;
    // Robles de copa ancha en bosques y praderas húmedas templadas.
    if ((biome === 'forest' || biome === 'grassland') && warm > 8 && warm < 24 && roll > .5 && roll < .66) return 7;
    const m = this.moisture[i];
    const hEff = this.height[i] + this._climateHeightBias;
    if (m < 0.24) return 2;
    if (hEff > CONFIG.MAX_H - 6.5 || this.climate === 'artico') return 1;
    return 0;
  }

  // On large/lush worlds (e.g. a "grande" continent under tropical climate) the raw biome
  // densities below can demand far more trees of one kind (usually 'round', from jungle/forest)
  // than this.treeKindCapacity allows. Scanning row-by-row and hard-stopping once a kind's slots run out
  // used to leave the rest of the continent completely bald past that point. Instead we first
  // estimate demand per kind, then scale each kind's chance down so the cap is spent evenly
  // across the whole map rather than exhausted in the first rows scanned.
  _hasNaturalTreeSpace(vx, vz) {
    const spacing = this.humidity === 'exuberante' ? 1.5 : this.humidity === 'arido' ? 3.2 : 2.8;
    const radius = Math.ceil(spacing);
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dz * dz >= spacing * spacing || !this.inBounds(vx + dx, vz + dz)) continue;
        if (this.treeState[this.idx(vx + dx, vz + dz)]) return false;
      }
    }
    return true;
  }

  scatterInitialTrees() {
    const groveNoise = new SimplexNoise(Number(this.seed) + 317);
    const habitat = (x, z) => {
      const patch = groveNoise.fbm(x * .035, z * .035, 3, 2, .5);
      const slope = Math.hypot(this.height[this.idx(Math.min(this.size,x+1),z)] - this.height[this.idx(Math.max(0,x-1),z)], this.height[this.idx(x,Math.min(this.size,z+1))] - this.height[this.idx(x,Math.max(0,z-1))]);
      return (.12 + smoothstep((patch + .3) / .65) * 1.5) * Math.max(.15, 1 - slope * .45);
    };
    const expectedByKind = Object.fromEntries(TREE_KINDS.map(kind => [kind, 0]));
    for (let vz = 0; vz <= this.size; vz += 1) {
      for (let vx = 0; vx <= this.size; vx += 1) {
        const i = this.idx(vx, vz);
        const h = this.height[i];
        if (h <= CONFIG.WATER_LEVEL + 0.4 || h >= CONFIG.MAX_H - 4 || this.riverMask[i]) continue;
        const forestish = h > CONFIG.WATER_LEVEL + 1.2 && h < CONFIG.MAX_H - 4.5;
        if (!forestish) continue;
        const biome = BIOME_IDS[this.biome[i]] || 'grassland';
        const density = (TREE_DENSITY_BY_BIOME[biome] ?? 0.03) * habitat(vx, vz) * ({ arido: 0.35, normal: 0.72, exuberante: 1.7 }[this.humidity] ?? 1);
        if (density <= 0) continue;
        expectedByKind[TREE_KINDS[this._decideTreeKind(i)]] += density;
      }
    }
    const scaleByKind = {};
    for (const kind of TREE_KINDS) scaleByKind[kind] = expectedByKind[kind] > this.treeKindCapacity ? this.treeKindCapacity / expectedByKind[kind] : 1;

    for (let vz = 0; vz <= this.size; vz += 1) {
      for (let vx = 0; vx <= this.size; vx += 1) {
        const i = this.idx(vx, vz);
        const h = this.height[i];
        if (h <= CONFIG.WATER_LEVEL + 0.4 || h >= CONFIG.MAX_H - 4 || this.riverMask[i]) continue;
        const forestish = h > CONFIG.WATER_LEVEL + 1.2 && h < CONFIG.MAX_H - 4.5;
        const biome = BIOME_IDS[this.biome[i]] || 'grassland';
        const density = (TREE_DENSITY_BY_BIOME[biome] ?? 0.03) * habitat(vx, vz) * ({ arido: 0.35, normal: 0.72, exuberante: 1.7 }[this.humidity] ?? 1);
        const kind = TREE_KINDS[this._decideTreeKind(i)];
        const chance = forestish ? density * scaleByKind[kind] : 0;
        if (this._seededRandom() < chance && this._hasNaturalTreeSpace(vx, vz)) this.plantTree(vx, vz, true);
      }
    }
  }

  buildGrassMesh() {
    this._grassGroundTexture?.dispose();
    if (this.grassMesh) {
      this.group.remove(this.grassMesh);
      this.grassMesh.geometry.dispose();
      this.grassMesh.material.dispose();
    }
    // NOTE: instanceColor combined with vertexColors on this material used to render every
    // blade solid black (a real InstancedMesh/MeshStandardMaterial interaction, verified
    // live) — grass now uses a single flat-shaded material and gets its variety from
    // per-instance scale/rotation instead of per-instance color.
    const geo = createGrassGeometry();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geo, mat, this.grassCapacity);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    const zero = new THREE.Matrix4().compose(new THREE.Vector3(0, -80, 0), new THREE.Quaternion(), new THREE.Vector3(0.0001, 0.0001, 0.0001));
    for (let s = 0; s < this.grassCapacity; s++) mesh.setMatrixAt(s, zero);
    this.grassMesh = mesh;
    this.grassCount = 0;
    this.group.add(mesh);
    // Matas lejanas: pocas briznas anchas (mismo material); cerca se usa la mata detallada.
    if (this.grassFarMesh) { this.group.remove(this.grassFarMesh); this.grassFarMesh.geometry.dispose(); }
    const far = new THREE.InstancedMesh(createGrassGeometry(true), mat, Math.ceil(this.grassCapacity * .7));
    far.frustumCulled = false; far.castShadow = false; far.receiveShadow = true; far.count = 0;
    this.grassFarMesh = far;
    this.group.add(far);
    addVegetationWind(mat, this._waterTimeUniform, this._windStrengthUniform, .5);
    this._grassGroundTexture = groundGrassMaterial(mat, this);
  }

  scatterGrass() {
    if (!this.grassMesh) return;
    if (this._grassGroundTexture) this._grassGroundTexture.needsUpdate = true;
    const density = Math.min(1, this.grassCapacity * 1.4 / (this.size * this.size)) * this.graphics.vegetation;
    const clumpCopies = { low: 1, medium: 2, high: 3, ultra: 4 }[this.graphics.quality] || 2;
    let count = 0;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let vz = 0; vz <= this.size && count < this.grassCapacity; vz++) {
      for (let vx = 0; vx <= this.size && count < this.grassCapacity; vx++) {
        const i = this.idx(vx, vz);
        const h = this.height[i];
        const slope = Math.hypot(this.height[this.idx(Math.min(this.size,vx+1),vz)]-this.height[this.idx(Math.max(0,vx-1),vz)],this.height[this.idx(vx,Math.min(this.size,vz+1))]-this.height[this.idx(vx,Math.max(0,vz-1))])*.5;
        if(slope > .8) continue;
        if (!GRASS_BIOMES.has(BIOME_IDS[this.biome[i]]) || this.burnt[i] || this.lava[i] || this.isWater(vx, vz)) continue;
        if (h <= CONFIG.WATER_LEVEL + 0.35 || h >= CONFIG.MAX_H - 5) continue;
        if (this.swampy[i] || this.moisture[i] < 0.22 || this.settlementGround[i]) continue;
        if (this._roadGrassMask?.[i]) continue;
        // Macizos: manchas de hierba muy densa (varias matas por celda) rodeadas de zonas más ralas.
        const patch = Math.sin(vx * .21 + Math.sin(vz * .13) * 2.1) * Math.sin(vz * .17 + Math.cos(vx * .11) * 1.7);
        const lush = patch > -.15 ? 1 : 0;
        const copies = lush ? clumpCopies : Math.max(1, clumpCopies - 1);
        if (cellHash(vx, vz, 777) > Math.min(1, density * 1.25)) continue;
        // Keep the complete tuft footprint off adjacent beach/cleared cells.
        if (DIRS8.some(([dx, dz]) => !this.inBounds(vx + dx, vz + dz)
          || !GRASS_BIOMES.has(BIOME_IDS[this.biome[this.idx(vx + dx, vz + dz)]])
          || this.settlementGround[this.idx(vx + dx, vz + dz)])) continue;
        const [wx, wz] = this.gridToWorld(vx, vz);
        for (let k = 0; k < copies && count < this.grassCapacity; k++) {
          const salt = k * 31;
          const jx = (cellHash(vx, vz, 3 + salt) - 0.5) * 0.8;
          const jz = (cellHash(vx, vz, 4 + salt) - 0.5) * 0.8;
          // Lusher (taller) tufts where moisture is higher instead of a per-instance tint.
          const moistScale = 0.85 + this.moisture[i] * 0.5;
          const scale = (0.75 + cellHash(vx, vz, 5 + salt) * 0.75) * moistScale * (lush ? 1.08 : 0.9);
          q.setFromAxisAngle(_upAxis, cellHash(vx, vz, 6 + salt) * Math.PI * 2);
          v3.set(wx + jx, this.heightAtWorld(wx + jx, wz + jz) - 0.02, wz + jz);
          sc.set(scale * 1.75, scale * (0.85 + cellHash(vx, vz, 7 + salt) * 0.45), scale * 1.75);
          m4.compose(v3, q, sc);
          this.grassMesh.setMatrixAt(count, m4);
          count++;
        }
      }
    }
    this.grassCount = count;
    this.grassMesh.count = count;
    this._grassMatrices = this.grassMesh.instanceMatrix.array.slice(0, count * 16);
    this._grassCamera = null;
    this._grassLodDelay = 0;
    this.grassMesh.instanceMatrix.needsUpdate = true;
    this._grassVisualDirty = false;
    if (!this.groundDetails) this.groundDetails = new GroundDetails(this);
    this.groundDetails.rebuild();
  }

  // Claro de pasto alrededor del ser controlado (radio 0 = sin claro).
  setGrassClear(x, z, r) { const u = this._grassClearUniform; if (u) u.value.set(x, z, r); }

  scheduleGrassRefresh(delay = 0.22) {
    this._grassVisualDirty = true;
    this._grassRefreshDelay = Math.max(0, delay);
  }

  scheduleRiverRefresh(delay = 0.12) {
    this._riverVisualDirty = true;
    this._riverRefreshDelay = Math.max(0, delay);
  }

  scheduleClimateRefresh(delay = 0.1) {
    this._climateVisualDirty = true;
    this._climateRefreshDelay = Math.max(0, delay);
  }

  scheduleMineralRefresh(delay = 0.18) {
    this._mineralVisualDirty = true;
    this._mineralRefreshDelay = Math.max(0, delay);
  }

  startRain(duration = 18) {
    this.rainRemaining = Math.max(this.rainRemaining, Math.max(1, Number(duration) || 18));
    if (this.rainMesh) this.rainMesh.visible = true;
    this.events?.emit?.('weather:rain', { duration: this.rainRemaining });
  }

  applyHeat(vx, vz, radius, amount = 30, createLava = false) {
    let changed = false;
    this.forEachInRadius(vx, vz, radius, (x, z, t) => {
      const i = this.idx(x, z), strength = smoothstep(1 - t);
      this.temperature[i] += amount * strength;
      if (createLava && strength > 0.28 && !this.isWater(x, z)) {
        this.lava[i] = 1;
        this.activeLava.add(i);
        this.temperature[i] = Math.max(this.temperature[i], 105);
        if (this.treeState[i]) this.removeTree(x, z);
      }
      if (this.ice[i] && this.temperature[i] > 0) this.ice[i] = 0;
      this._classifyBiome(x, z);
      this.writeVertex(x, z, false);
      changed = true;
    });
    if (changed) {
      this.navigationRevision++;
      this.scheduleClimateRefresh();
      this.scheduleGrassRefresh();
      this.refreshTerrainRegion();
      this._emitTerrainChanged(vx, vz, radius);
    }
  }

  applyCold(vx, vz, radius, amount = 28) {
    let changed = false;
    this.forEachInRadius(vx, vz, radius, (x, z, t) => {
      const i = this.idx(x, z), strength = smoothstep(1 - t);
      this.temperature[i] -= amount * strength;
      if (this.lava[i] && this.temperature[i] < 58) {
        this.lava[i] = 0;
        this.activeLava.delete(i);
      }
      this._classifyBiome(x, z);
      this.writeVertex(x, z, false);
      changed = true;
    });
    if (changed) {
      this.navigationRevision++;
      this.scheduleClimateRefresh();
      this.scheduleGrassRefresh();
      this.refreshTerrainRegion();
      this._emitTerrainChanged(vx, vz, radius);
    }
  }

  updateVisuals(dt, camera = null) {
    const elapsed = Math.max(0, Number(dt) || 0);
    // Rebuild before filtering, so a refresh never renders the entire grass reserve
    // for one frame while the camera is far above the ground.
    if (this._grassVisualDirty) {
      this._grassRefreshDelay -= elapsed;
      if (this._grassRefreshDelay <= 0) this.scatterGrass();
    }
    this.groundDetails?.update(camera);
    this.riverLife?.update(elapsed, camera);
    this._terrainLodDelay = (this._terrainLodDelay || 0) - elapsed;
    if (camera && this._terrainLodDelay <= 0) { this._terrainLodDelay = 0.2; this.updateTerrainLod(camera); }
    if (camera && this.treeMeshes && Object.values(this.treeMeshes).every(set => set.asset && set.lods)) {
      if (!this.treeRenderer) {
        this.treeRenderer = new TreeRenderer(this);
        for (const set of Object.values(this.treeMeshes)) set.trunk.visible = false;
      }
      this.treeRenderer.update(camera);
    }
    this._grassLodDelay = (this._grassLodDelay || 0) - elapsed;
    if (camera && this.grassMesh && this._grassMatrices && this._grassLodDelay <= 0) {
      this._grassLodDelay = 0.25;
      // Rebuild when the camera moved OR turned: the visible set is a view frustum, not a ring.
      camera.getWorldDirection(_grassDir);
      const turned = !this._grassDirection || this._grassDirection.dot(_grassDir) < .9995;
      if (!this._grassCamera || turned || this._grassCamera.distanceToSquared(camera.position) > 1) {
        this._grassCamera = camera.position.clone();
        this._grassDirection = (this._grassDirection || new THREE.Vector3()).copy(_grassDir);
        camera.updateMatrixWorld();
        _grassViewProj.multiplyMatrices(camera.projectionMatrix, _grassInv.copy(camera.matrixWorld).invert());
        _grassFrustum.setFromProjectionMatrix(_grassViewProj);
        const planes = _grassFrustum.planes;
        const radius = this.graphics.quality === 'ultra' ? 48 : this.graphics.quality === 'high' ? 38 : 26;
        const nearAll = 5; // always keep the tufts right under/around the camera (no popping when turning)
        const margin = 3;  // tuft + wind sway
        const source = this._grassMatrices, target = this.grassMesh.instanceMatrix.array;
        const farMesh = this.grassFarMesh, farTarget = farMesh?.instanceMatrix.array, farCap = farMesh ? farMesh.instanceMatrix.count : 0;
        const nearR2 = radius * radius * .2;
        let farVisible = 0;
        const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
        let visible = 0;
        for (let i = 0; i < this.grassCount; i++) {
          const offset = i * 16;
          const x = source[offset + 12], y = source[offset + 13], z = source[offset + 14];
          const dx = x - cx, dy = y - cy, dz = z - cz;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > radius * radius) continue;
          if (d2 > radius * radius * .36 && (i & 1)) continue; // lejos, la mitad de las matas (se sigue viendo tupido)
          if (d2 > nearAll * nearAll) {
            let outside = false;
            for (let k = 0; k < 6; k++) {
              const n = planes[k].normal;
              if (n.x * x + n.y * y + n.z * z + planes[k].constant < -margin) { outside = true; break; }
            }
            if (outside) continue;
          }
          if (farTarget && d2 > nearR2) {
            if (farVisible < farCap) farTarget.set(source.subarray(offset, offset + 16), farVisible++ * 16);
            continue;
          }
          target.set(source.subarray(offset, offset + 16), visible++ * 16);
        }
        this.grassMesh.count = visible;
        this.grassMesh.instanceMatrix.clearUpdateRanges?.();
        this.grassMesh.instanceMatrix.addUpdateRange?.(0, Math.max(1, visible) * 16);
        this.grassMesh.instanceMatrix.needsUpdate = true;
        if (farMesh) {
          farMesh.count = farVisible;
          farMesh.instanceMatrix.clearUpdateRanges?.();
          farMesh.instanceMatrix.addUpdateRange?.(0, Math.max(1, farVisible) * 16);
          farMesh.instanceMatrix.needsUpdate = true;
        }
      }
    }
    if (this._riverVisualDirty) {
      this._riverRefreshDelay -= elapsed;
      if (this._riverRefreshDelay <= 0) {
        this.buildRiverMesh();
        this._riverVisualDirty = false;
      }
    }
    if (this._climateVisualDirty) {
      this._climateRefreshDelay -= elapsed;
      if (this._climateRefreshDelay <= 0) this.buildClimateOverlays();
    }
    if (this._mineralVisualDirty) {
      this._mineralRefreshDelay -= elapsed;
      if (this._mineralRefreshDelay <= 0) this.buildMineralMesh();
    }
  }

  allocTreeSlot(kind, i) {
    // A world that never had buildTreeMeshes() run (e.g. a test fixture that hand-builds terrain
    // without going through generate()) has nowhere to put a tree — decline instead of crashing,
    // the same way running out of capacity already declines rather than throwing.
    if (!this.treeMeshes) return null;
    if (this.nextTreeSlotByKind[kind] >= this.treeKindCapacity) return null;
    const slot = this.nextTreeSlotByKind[kind]++;
    this.treeCellsByKind[kind][slot] = i;
    const set = this.treeMeshes[kind];
    set.trunk.count = set.foliageA.count = set.foliageB.count = slot + 1;
    this.treeSlots.set(i, { kind, slot });
    return slot;
  }

  updateTreeInstance(kind, slot, vx, vz, growth) {
    if (slot == null) return;
    this._treeVisualRevision++;
    const i = this.idx(vx, vz);
    const [wx, wz] = this.gridToWorld(vx, vz);
    const baseY = this.height[i];
    const jitter = this.treeJitterByKind[kind][slot];
    const set = this.treeMeshes[kind];
    const rot = new THREE.Quaternion().setFromAxisAngle(_upAxis, jitter * Math.PI * 2);

    if (set.asset) {
      const scale = (0.85 + jitter * 0.3) * growth;
      const matrix = new THREE.Matrix4().compose(new THREE.Vector3(wx, lowestSupport(this, wx, wz, .17 * scale) - .03, wz), rot, new THREE.Vector3(scale * (.85 + jitter * .3), scale * (.9 + jitter * .3), scale));
      set.trunk.setMatrixAt(slot, matrix);
      set.trunk.instanceMatrix.needsUpdate = true;
      return;
    }

    if (kind === 'pine') {
      const scaleMul = (0.8 + jitter * 0.5) * growth;
      const trunkH = (0.85 + jitter * 0.35) * growth;
      const trunkM = new THREE.Matrix4().compose(new THREE.Vector3(wx, baseY + trunkH / 2, wz), rot, new THREE.Vector3(scaleMul, trunkH, scaleMul));
      set.trunk.setMatrixAt(slot, trunkM);
      const base = baseY + trunkH;
      const aScale = scaleMul * (1.05 + jitter * 0.2);
      const aM = new THREE.Matrix4().compose(new THREE.Vector3(wx, base + 0.28 * aScale, wz), rot, new THREE.Vector3(aScale, aScale, aScale));
      set.foliageA.setMatrixAt(slot, aM);
      const bScale = scaleMul * (0.72 + jitter * 0.18);
      const bM = new THREE.Matrix4().compose(new THREE.Vector3(wx, base + 0.62 * aScale, wz), rot, new THREE.Vector3(bScale, bScale, bScale));
      set.foliageB.setMatrixAt(slot, bM);
    } else if (kind === 'dry') {
      const scaleMul = (0.7 + jitter * 0.5) * growth;
      const trunkH = (0.55 + jitter * 0.35) * growth;
      const trunkM = new THREE.Matrix4().compose(new THREE.Vector3(wx, baseY + trunkH / 2, wz), rot, new THREE.Vector3(scaleMul, trunkH, scaleMul));
      set.trunk.setMatrixAt(slot, trunkM);
      const base = baseY + trunkH;
      const aScale = scaleMul * (0.6 + jitter * 0.3);
      const ang = jitter * Math.PI * 2 + 1.4;
      const aM = new THREE.Matrix4().compose(new THREE.Vector3(wx + Math.cos(ang) * 0.12 * scaleMul, base + 0.14 * aScale, wz + Math.sin(ang) * 0.12 * scaleMul), rot, new THREE.Vector3(aScale, aScale, aScale));
      set.foliageA.setMatrixAt(slot, aM);
      const bScale = scaleMul * (0.4 + jitter * 0.22);
      const bM = new THREE.Matrix4().compose(new THREE.Vector3(wx - Math.cos(ang) * 0.14 * scaleMul, base + 0.28 * bScale, wz - Math.sin(ang) * 0.14 * scaleMul), rot, new THREE.Vector3(bScale, bScale, bScale));
      set.foliageB.setMatrixAt(slot, bM);
    } else {
      const scaleMul = (0.75 + jitter * 0.5) * growth;
      const trunkH = (0.5 + jitter * 0.3) * growth;
      const trunkM = new THREE.Matrix4().compose(new THREE.Vector3(wx, baseY + trunkH / 2, wz), rot, new THREE.Vector3(scaleMul, trunkH, scaleMul));
      set.trunk.setMatrixAt(slot, trunkM);
      const foliageBase = baseY + trunkH;
      const aScale = scaleMul * (0.95 + jitter * 0.25);
      const aM = new THREE.Matrix4().compose(new THREE.Vector3(wx, foliageBase + 0.24 * aScale, wz), rot, new THREE.Vector3(aScale, aScale, aScale));
      set.foliageA.setMatrixAt(slot, aM);
      const bScale = scaleMul * (0.6 + jitter * 0.25);
      const off = 0.22 * scaleMul;
      const ang2 = jitter * Math.PI * 2 + 2.1;
      const bM = new THREE.Matrix4().compose(new THREE.Vector3(wx + Math.cos(ang2) * off, foliageBase + 0.42 * aScale, wz + Math.sin(ang2) * off), rot, new THREE.Vector3(bScale, bScale, bScale));
      set.foliageB.setMatrixAt(slot, bM);
    }
    set.trunk.instanceMatrix.needsUpdate = true;
    set.foliageA.instanceMatrix.needsUpdate = true;
    set.foliageB.instanceMatrix.needsUpdate = true;
  }

  treeGrowthAt(i) {
    if (this.treeState[i] !== 1) return 1;
    const sapling = this.saplings.get(i);
    if (!sapling || sapling.total <= 0) return 0.12;
    return 0.12 + 0.88 * (1 - Math.max(0, sapling.rem) / sapling.total);
  }

  updateTreeAt(vx, vz) {
    const i = this.idx(vx, vz);
    const rec = this.treeSlots.get(i);
    if (!rec || this.treeState[i] === 0) return;
    this.updateTreeInstance(rec.kind, rec.slot, vx, vz, this.treeGrowthAt(i));
  }

  refreshTreeKind(vx, vz) {
    const i = this.idx(vx, vz);
    const rec = this.treeSlots.get(i);
    if (!rec || this.treeState[i] === 0) return false;
    const desiredKindIndex = this._decideTreeKind(i);
    const desiredKind = TREE_KINDS[desiredKindIndex];
    if (rec.kind === desiredKind) return false;

    const jitter = this.treeJitterByKind[rec.kind]?.[rec.slot] ?? 0.5;
    const growth = this.treeGrowthAt(i);
    this.hideTreeInstance(rec.kind, rec.slot);
    this.treeSlots.delete(i);

    let slot = this.allocTreeSlot(desiredKind, i);
    if (slot == null) {
      slot = this.allocTreeSlot(rec.kind, i);
      if (slot != null) {
        this.treeJitterByKind[rec.kind][slot] = jitter;
        this.updateTreeInstance(rec.kind, slot, vx, vz, growth);
      }
      return false;
    }

    this.treeKindArr[i] = desiredKindIndex;
    this.treeJitterByKind[desiredKind][slot] = jitter;
    this.updateTreeInstance(desiredKind, slot, vx, vz, growth);
    return true;
  }

  hideTreeInstance(kind, slot) {
    const set = this.treeMeshes[kind];
    const cells = this.treeCellsByKind[kind];
    const last = cells.length - 1;
    if (slot < 0 || slot > last) return;
    this._treeVisualRevision++;
    // Keep live instances contiguous: hiding a matrix still submits its vertices.
    if (slot !== last) {
      const movedCell = cells[last];
      cells[slot] = movedCell;
      this.treeSlots.get(movedCell).slot = slot;
      this.treeJitterByKind[kind][slot] = this.treeJitterByKind[kind][last];
    }
    for (const mesh of [set.trunk, set.foliageA, set.foliageB]) {
      if (slot !== last) {
        mesh.instanceMatrix.array.copyWithin(slot * 16, last * 16, (last + 1) * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
      mesh.count = last;
    }
    cells.pop();
    this.nextTreeSlotByKind[kind] = last;
  }

  plantTree(vx, vz, instant = false) {
    if (!this.inBounds(vx, vz)) return false;
    const i = this.idx(vx, vz);
    if (this._constructionTreeMask?.[i]) return false;
    if (this.treeState[i] !== 0) return false;
    const h = this.height[i];
    // riverMask, not just the sea-level check below: a mountain river's water surface sits well
    // above CONFIG.WATER_LEVEL, so height alone let trees spawn right on top of (or overlapping)
    // a carved river/lake bed instead of just near the ocean shoreline.
    if (h <= CONFIG.WATER_LEVEL + 0.3 || h >= CONFIG.MAX_H - 3.5 || this.riverMask[i]) return false;
    const kindIdx = this._decideTreeKind(i);
    const kind = TREE_KINDS[kindIdx];
    const slot = this.allocTreeSlot(kind, i);
    if (slot == null) return false;
    this.treeKindArr[i] = kindIdx;
    this.treeState[i] = instant ? 2 : 1;
    if (instant) {
      this.updateTreeInstance(kind, slot, vx, vz, 1);
    } else {
      const total = 8 + Math.random() * 6;
      this.saplings.set(i, { rem: total, total });
      this.updateTreeInstance(kind, slot, vx, vz, 0.12);
    }
    return true;
  }

  removeTree(vx, vz) {
    const i = this.idx(vx, vz);
    this.activeFires.delete(i);
    this.danger[i] = this.lava[i] ? 100 : (this.biomeIdAt(vx, vz) === 'swamp' ? 8 : 0);
    if (this.treeState[i] === 0) return;
    this.treeState[i] = 0;
    const rec = this.treeSlots.get(i);
    if (rec) {
      this.hideTreeInstance(rec.kind, rec.slot);
      this.treeSlots.delete(i);
    }
    this.saplings.delete(i);
  }

  igniteTree(vx, vz) {
    const i = this.idx(vx, vz);
    if (this.treeState[i] === 0 || this.activeFires.has(i)) return false;
    this.activeFires.set(i, 3 + Math.random() * 2.5);
    this.danger[i] = 60;
    this.navigationRevision++;
    return true;
  }

  neighbors4(vx, vz) {
    const out = [];
    const cand = [[vx + 1, vz], [vx - 1, vz], [vx, vz + 1], [vx, vz - 1]];
    for (const [x, z] of cand) if (this.inBounds(x, z)) out.push([x, z]);
    return out;
  }

  forEachInRadius(vx, vz, radius, cb) {
    const r = Math.ceil(radius);
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = vx + dx, z = vz + dz;
        if (!this.inBounds(x, z)) continue;
        const dist = Math.sqrt(dx * dx + dz * dz);
        if (dist > radius) continue;
        cb(x, z, dist / Math.max(radius, 0.0001));
      }
    }
  }

  _emitTerrainChanged(vx, vz, radius) {
    const r = Math.max(0, Math.ceil(radius));
    this.events?.emit?.('world:terrainChanged', {
      minX: Math.max(0, vx - r), minZ: Math.max(0, vz - r),
      maxX: Math.min(this.size, vx + r), maxZ: Math.min(this.size, vz + r),
    });
  }

  // Con `target`, `delta` (0..1) es la fuerza con que cada celda se acerca a esa altura (aplanar).
  terraform(vx, vz, radius, delta, target = null) {
    this.forEachInRadius(vx, vz, radius, (x, z, t) => {
      const i = this.idx(x, z);
      const ease = smoothstep(1 - t);
      let h = target == null ? this.height[i] + delta * ease : this.height[i] + (target - this.height[i]) * Math.min(1, delta * ease);
      h = Math.max(0, Math.min(CONFIG.MAX_H, h));
      this.height[i] = h;
      if (this.riverMask[i]) {
        if ((target != null || delta > 0) && h > this.riverHeight[i] + 0.08) {
          this.riverMask[i] = 0;
          this.riverHeight[i] = 0;
        }
      }
      if (h <= CONFIG.WATER_LEVEL && this.treeState[i] !== 0) this.removeTree(x, z);
      if (h <= CONFIG.WATER_LEVEL && this.mineralType[i]) {
        this.mineralType[i] = 0;
        this.mineralAmount[i] = 0;
        this.scheduleMineralRefresh();
      }
      this.temperature[i] = this.baselineTemperature(x, z);
      this._classifyBiome(x, z);
      this.writeVertex(x, z);
      if (this.treeState[i] !== 0) this.updateTreeAt(x, z);
    });
    this.scheduleGrassRefresh();
    this.scheduleRiverRefresh();
    this.navigationRevision++;
    this.scheduleClimateRefresh();
    this.refreshTerrainRegion();
    this._emitTerrainChanged(vx, vz, radius);
  }

  // Deshacer/rehacer del esculpido: copia de las alturas y restauración dispersa de celdas.
  captureHeights() { return new Float32Array(this.height); }

  diffHeights(before) {
    const idxs = [];
    for (let i = 0; i < before.length; i++) if (before[i] !== this.height[i]) idxs.push(i);
    if (!idxs.length) return null;
    const cells = Int32Array.from(idxs);
    return { cells, old: Float32Array.from(idxs, i => before[i]), now: Float32Array.from(idxs, i => this.height[i]) };
  }

  applyHeights(cells, values) {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let n = 0; n < cells.length; n++) {
      const i = cells[n], x = i % this.verts, z = (i - x) / this.verts;
      const h = values[n];
      this.height[i] = h;
      if (this.riverMask[i] && h > this.riverHeight[i] + 0.08) { this.riverMask[i] = 0; this.riverHeight[i] = 0; }
      if (h <= CONFIG.WATER_LEVEL && this.treeState[i] !== 0) this.removeTree(x, z);
      if (h <= CONFIG.WATER_LEVEL && this.mineralType[i]) { this.mineralType[i] = 0; this.mineralAmount[i] = 0; this.scheduleMineralRefresh(); }
      this.temperature[i] = this.baselineTemperature(x, z);
      this._classifyBiome(x, z);
      this.writeVertex(x, z);
      if (this.treeState[i] !== 0) this.updateTreeAt(x, z);
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    if (!cells.length) return;
    this.scheduleGrassRefresh();
    this.scheduleRiverRefresh();
    this.navigationRevision++;
    this.scheduleClimateRefresh();
    this.refreshTerrainRegion();
    this.events?.emit?.('world:terrainChanged', { minX, minZ, maxX, maxZ });
  }

  // Same side effects as terraform() (rivers, minerals, biome/climate, tree height sync), but
  // blends height toward a fixed targetHeight instead of adding a delta — used when a settlement
  // is founded or grows, so its houses sit on level ground instead of whatever slope the raw
  // generated terrain happened to have there (reported after real play: houses tilted or
  // half-buried on anything but flat terrain). Unlike terraform()'s whole-radius smoothstep (a
  // soft peak, fine for a mound tool), a plaza needs an actual flat interior: ease stays at 1
  // out to `radius - FLATTEN_EDGE`, then eases down to raw terrain over that margin, so the flat
  // core doesn't shrink to almost nothing on the larger radii later levels use.
  //
  // Water and river tiles are left untouched rather than blended toward targetHeight: raising a
  // shoreline cell up to a coastal city's own (land) height silently destroyed the very shore a
  // dock needs — isCoastal() found no water left nearby, so newly founded coastal cities stopped
  // getting a pier at all — and doing the same to a river tile erased it outright wherever a city
  // happened to sit near or over one. A settlement's flat pad now stops right at the water's edge
  // and steps around a river instead of paving over either (reported live: rivers not interacting
  // with cities, and cities losing their ports).
  flattenArea(vx, vz, radius, targetHeight) {
    // Scaled with radius, not fixed — a fixed margin blends a large hilltop settlement's edge
    // over the same short distance as a tiny one, which is what turned the step between the flat
    // plaza and steeply sloped natural terrain into a near-vertical, unnaturally sharp cliff wall
    // wherever a city landed on anything but flat ground (reported live with a screenshot).
    const FLATTEN_EDGE = Math.max(1.5, radius * 0.3);
    this.forEachInRadius(vx, vz, radius, (x, z, t) => {
      const i = this.idx(x, z);
      if (this.height[i] <= CONFIG.WATER_LEVEL || this.riverMask[i]) return;
      const edgeT = FLATTEN_EDGE > 0 ? Math.max(0, Math.min(1, (radius - t * radius) / FLATTEN_EDGE)) : 1;
      const ease = smoothstep(edgeT);
      let h = this.height[i] + (targetHeight - this.height[i]) * ease;
      h = Math.max(0, Math.min(CONFIG.MAX_H, h));
      this.height[i] = h;
      if (h <= CONFIG.WATER_LEVEL && this.treeState[i] !== 0) this.removeTree(x, z);
      if (h <= CONFIG.WATER_LEVEL && this.mineralType[i]) {
        this.mineralType[i] = 0;
        this.mineralAmount[i] = 0;
        this.scheduleMineralRefresh();
      }
      this.temperature[i] = this.baselineTemperature(x, z);
      this._classifyBiome(x, z);
      this.writeVertex(x, z);
      if (this.treeState[i] !== 0) this.updateTreeAt(x, z);
    });
    this.scheduleGrassRefresh();
    this.scheduleRiverRefresh();
    this.navigationRevision++;
    this.scheduleClimateRefresh();
    this.refreshTerrainRegion();
    this._emitTerrainChanged(vx, vz, radius);
  }

  // Marks the ground within `radius` as a settlement's cleared dirt plaza (see colorAt()) and
  // clears every tree still standing in it outright — flattenArea() above only removes a tree if
  // flattening happened to submerge it, which doesn't help on a hilltop settlement where nothing
  // is anywhere near the water line. A flattened plaza with trees still poking through it is
  // exactly the "houses colliding with plants" problem this was written to fix.
  // Limita la pendiente entre celdas vecinas dentro de un radio (corta lomas y rellena hondonadas, sin aplanar todo):
  // la ciudad conserva el relieve del sitio pero ninguna calle ni muralla se encuentra con un escalón vertical.
  // El efecto se desvanece hacia el borde del radio para no dejar un reborde.
  limitSlope(vx, vz, radius, maxSlope = 0.42, iterations = 18) {
    const cells = [];
    this.forEachInRadius(vx, vz, radius, (x, z, t) => {
      const i = this.idx(x, z);
      if (this.height[i] <= CONFIG.WATER_LEVEL + 0.05 || this.riverMask[i]) return;
      cells.push({ x, z, i, k: t < 0.75 ? 1 : Math.max(0, (1 - t) / 0.25) });
    });
    if (!cells.length) return;
    const floor = CONFIG.WATER_LEVEL + 0.25;
    const original = new Map(cells.map(c => [c.i, this.height[c.i]]));
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let it = 0; it < iterations; it++) {
      let moved = 0;
      for (const c of cells) {
        for (const [dx, dz] of dirs) {
          const nx = c.x + dx, nz = c.z + dz;
          if (!this.inBounds(nx, nz)) continue;
          const j = this.idx(nx, nz);
          if (this.height[j] <= CONFIG.WATER_LEVEL || this.riverMask[j]) continue;
          const d = this.height[c.i] - this.height[j];
          const excess = Math.abs(d) - maxSlope;
          if (excess <= 0) continue;
          const step = excess * 0.5 * c.k * 0.8, dir = Math.sign(d);
          this.height[c.i] = Math.max(floor, Math.min(CONFIG.MAX_H, this.height[c.i] - dir * step));
          if (original.has(j)) this.height[j] = Math.max(floor, Math.min(CONFIG.MAX_H, this.height[j] + dir * step));
          moved += step;
        }
      }
      if (moved < 0.01) break;
    }
    let changed = false;
    for (const c of cells) {
      if (Math.abs(this.height[c.i] - original.get(c.i)) < 0.003) continue;
      changed = true;
      this.temperature[c.i] = this.baselineTemperature(c.x, c.z);
      this._classifyBiome(c.x, c.z);
      this.writeVertex(c.x, c.z);
      if (this.treeState[c.i] !== 0) this.updateTreeAt(c.x, c.z);
    }
    if (!changed) return;
    this.scheduleGrassRefresh();
    this.scheduleRiverRefresh();
    this.navigationRevision++;
    this.scheduleClimateRefresh();
    this.refreshTerrainRegion();
    this._emitTerrainChanged(vx, vz, radius);
  }

  markSettlementGround(vx, vz, radius) {
    this.forEachInRadius(vx, vz, radius, (x, z) => {
      const i = this.idx(x, z);
      // Left as water/river rather than packed-earth plaza — see flattenArea()'s own water/river
      // exemption just above for why (docks need real shoreline left nearby, rivers shouldn't
      // vanish under a city).
      if (this.height[i] <= CONFIG.WATER_LEVEL || this.riverMask[i]) return;
      this.settlementGround[i] = 1;
      if (this.treeState[i] !== 0) this.removeTree(x, z);
      this.writeVertex(x, z, false);
    });
    this.scheduleGrassRefresh();
  }

  // Trace against unmodified terrain. Repainting a pool preserves its level.
  floodWater(vx, vz, radius) {
    if (!this.inBounds(vx, vz)) return;
    const source = this.idx(vx, vz);
    const existing = this.riverMask[source] || this.height[source] <= CONFIG.WATER_LEVEL;
    const surface = this.riverMask[source] ? this.riverHeight[source] : this._lakeSurface(vx, vz, radius);
    const trail = !existing && surface > CONFIG.WATER_LEVEL
      ? this._traceDownhillTrail(vx, vz, 0, surface, radius * 0.45) : [];
    const changed = new Set();
    this._carveLake(vx, vz, radius, surface, changed);
    this._carveRiverBed(trail, surface, changed);
    let minX = vx, maxX = vx, minZ = vz, maxZ = vz;
    for (const i of changed) {
      const x = i % this.verts, z = Math.floor(i / this.verts);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      if (this.isWater(x, z)) {
        if (this.treeState[i]) this.removeTree(x, z);
        if (this.mineralType[i]) {
          this.mineralType[i] = 0; this.mineralAmount[i] = 0;
          this.scheduleMineralRefresh();
        }
      }
      this.temperature[i] = this.baselineTemperature(x, z);
      this._classifyBiome(x, z);
      this.writeVertex(x, z);
      if (this.treeState[i]) this.updateTreeAt(x, z);
    }
    this.scheduleGrassRefresh();
    this.scheduleRiverRefresh();
    this.navigationRevision++;
    this.scheduleClimateRefresh();
    this.refreshTerrainRegion();
    this.events?.emit?.('world:terrainChanged', { minX, minZ, maxX, maxZ });
  }

  paintBiome(vx, vz, radius, moistureTarget, plant = false, swamp = false) {
    const target = Math.max(0, Math.min(1, Number(moistureTarget) || 0));
    this.forEachInRadius(vx, vz, radius, (x, z, t) => {
      const i = this.idx(x, z);
      const strength = smoothstep(1 - t);
      this.moisture[i] = lerp(this.moisture[i], target, strength * 0.78);
      if (swamp) {
        if (strength > 0.1) this.swampy[i] = 1;
        if (strength > 0.2 && this.treeState[i] === 0 && this._seededRandom() < strength * 0.22) this.plantTree(x, z, false);
      } else {
        if (strength > 0.1) this.swampy[i] = 0;
        if (plant && strength > 0.15 && this.treeState[i] === 0 && this._seededRandom() < strength * 0.34) {
          this.plantTree(x, z, false);
        } else if (!plant && this.moisture[i] < 0.12 && this.treeState[i] !== 0 && this._seededRandom() < strength * 0.24) {
          this.removeTree(x, z);
        }
      }
      if (this.treeState[i] !== 0) this.refreshTreeKind(x, z);
      this._classifyBiome(x, z);
      this.writeVertex(x, z, false);
    });
    this.scheduleGrassRefresh();
    this.navigationRevision++;
    this.refreshTerrainRegion();
    this._emitTerrainChanged(vx, vz, radius);
  }

  plantTreesInRadius(vx, vz, radius) {
    this.forEachInRadius(vx, vz, radius, (x, z) => { if (Math.random() < 0.6) this.plantTree(x, z, false); });
  }

  igniteInRadius(vx, vz, radius) {
    this.forEachInRadius(vx, vz, radius, (x, z) => { if (this.treeState[this.idx(x, z)] > 0) this.igniteTree(x, z); });
  }

  setBurntVisual(vx, vz, val) {
    const i = this.idx(vx, vz);
    const next = val ? 1 : 0;
    if (this.burnt[i] === next) return;
    this.burnt[i] = next;
    this.writeVertex(vx, vz, false);
  }

  meteorImpact(vx, vz, radius) {
    this.terraform(vx, vz, radius, -7);
    this.igniteInRadius(vx, vz, radius * 1.4);
  }

  // Nearest fully-grown tree cell to a world point, within maxRadius cells — used by lumberjacks.
  findNearestTree(x, z, maxRadius) {
    const [vx, vz] = this.worldToGrid(x, z);
    const r = Math.ceil(maxRadius);
    let best = null, bestD = maxRadius * maxRadius;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const gx = vx + dx, gz = vz + dz;
        if (!this.inBounds(gx, gz)) continue;
        if (this.treeState[this.idx(gx, gz)] !== 2) continue;
        const d2 = dx * dx + dz * dz;
        if (d2 > bestD) continue;
        bestD = d2;
        best = [gx, gz];
      }
    }
    if (!best) return null;
    const [wx, wz] = this.gridToWorld(best[0], best[1]);
    return { gx: best[0], gz: best[1], wx, wz };
  }

  // Is this coastal cell adjacent to open water within `radius` cells? Used for docks.
  isCoastal(vx, vz, radius = 3) {
    let found = false;
    this.forEachInRadius(vx, vz, radius, (x, z) => { if (this.isWater(x, z)) found = true; });
    return found;
  }

  _updateRainVisual(dt) {
    if (!this.rainMesh) return;
    this.rainMesh.visible = this.rainRemaining > 0;
    if (!this.rainMesh.visible) return;
    const attribute = this.rainMesh.geometry.attributes.position;
    const positions = attribute.array;
    const fall = dt * 30;
    for (let i = 0; i < positions.length; i += 6) {
      positions[i + 1] -= fall; positions[i + 4] -= fall;
      if (positions[i + 4] < 0) { positions[i + 1] += 40; positions[i + 4] += 40; }
    }
    attribute.needsUpdate = true;
    if (this.rainFocus) this.rainMesh.position.set(this.rainFocus.x, 0, this.rainFocus.z);
  }

  _updateClimate(dt) {
    this._weatherTimer -= dt;
    if (this.laws.weather !== false && this._weatherTimer <= 0) {
      const wetChance = this.humidity === 'exuberante' || this.climate === 'tropical' ? 0.72 : (this.humidity === 'arido' ? 0.12 : 0.38);
      if (this._seededRandom() < wetChance) this.startRain(12 + this._seededRandom() * 16);
      this._weatherTimer = 24 + this._seededRandom() * 30;
    }
    if (this.rainRemaining > 0) this.rainRemaining = Math.max(0, this.rainRemaining - dt);
    this._updateRainVisual(dt);
    this._climateTick += dt;
    if (this._climateTick < 0.5) return;
    const elapsed = this._climateTick;
    this._climateTick = 0;
    let terrainChanged = false;
    let surfaceChanged = false;
    const work = Math.min(this.n, 320);
    for (let step = 0; step < work; step++) {
      const i = this._climateCursor++ % this.n;
      const vx = i % this.verts, vz = Math.floor(i / this.verts);
      const previousBiome = this.biome[i], previousIce = this.ice[i], previousLava = this.lava[i];
      const baseline = this.baselineTemperature(vx, vz);
      const cooling = this.lava[i] ? 0.018 : 0.045;
      this.temperature[i] += (baseline - this.temperature[i]) * Math.min(1, elapsed * cooling);
      if (this.rainRemaining > 0) {
        this.moisture[i] = Math.min(1, this.moisture[i] + elapsed * 0.018);
        this.temperature[i] -= elapsed * 0.06;
      }
      if (this.lava[i] && this.temperature[i] < 48) {
        this.lava[i] = 0;
        this.activeLava.delete(i);
      }
      this._classifyBiome(vx, vz);
      if (previousBiome !== this.biome[i]) {
        this.writeVertex(vx, vz, false);
        terrainChanged = true;
      }
      if (previousIce !== this.ice[i] || previousLava !== this.lava[i]) surfaceChanged = true;
    }
    if (this.rainRemaining > 0 && this.activeFires.size) {
      for (const index of [...this.activeFires.keys()].slice(0, 12)) {
        if (this._seededRandom() < 0.3) {
          this.activeFires.delete(index);
          const vx = index % this.verts, vz = Math.floor(index / this.verts);
          this.danger[index] = this.biomeIdAt(vx, vz) === 'swamp' ? 8 : 0;
        }
      }
    }
    if (terrainChanged || surfaceChanged) {
      this.navigationRevision++;
      if (surfaceChanged) this.scheduleClimateRefresh();
      if (terrainChanged) this.scheduleGrassRefresh(0.4);
    }
  }

  update(dt) {
    this._updateClimate(dt);
    for (const [i, t] of Array.from(this.activeFires.entries())) {
      const rem = t - dt;
      const gx = i % this.verts, gz = Math.floor(i / this.verts);
      if (rem <= 0) {
        this.removeTree(gx, gz);
        this.burntRegrow.set(i, 22 + Math.random() * 15);
        this.setBurntVisual(gx, gz, true);
      } else {
        this.activeFires.set(i, rem);
        if (this.laws.fireSpread !== false && Math.random() < dt * 0.5) {
          for (const [nx, nz] of this.neighbors4(gx, gz)) {
            const ni = this.idx(nx, nz);
            if (this.treeState[ni] > 0 && !this.activeFires.has(ni) && Math.random() < 0.4) {
              this.igniteTree(nx, nz);
            }
          }
        }
      }
    }
    if (this.laws.naturalRegrowth !== false) {
      for (const [i, t] of Array.from(this.burntRegrow.entries())) {
        const rem = t - dt;
        if (rem <= 0) {
          const gx = i % this.verts, gz = Math.floor(i / this.verts);
          this.setBurntVisual(gx, gz, false);
          this.burntRegrow.delete(i);
          if (this.treeState[i] === 0 && this.moisture[i] > 0.26 && Math.random() < 0.62) this.plantTree(gx, gz, false);
        } else this.burntRegrow.set(i, rem);
      }
    }
    for (const [i, s] of Array.from(this.saplings.entries())) {
      const rem = s.rem - dt;
      const gx = i % this.verts, gz = Math.floor(i / this.verts);
      const rec = this.treeSlots.get(i);
      if (rem <= 0) {
        this.treeState[i] = 2;
        this.saplings.delete(i);
        if (rec) this.updateTreeInstance(rec.kind, rec.slot, gx, gz, 1);
      } else {
        s.rem = rem;
        const growth = 0.12 + 0.88 * (1 - rem / s.total);
        if (rec) this.updateTreeInstance(rec.kind, rec.slot, gx, gz, growth);
      }
    }
    if (this.laws.naturalRegrowth !== false) {
      this._naturalRegrowthT += dt;
      const cycles = Math.min(3, Math.floor(this._naturalRegrowthT / 7));
      if (cycles > 0) this._naturalRegrowthT -= cycles * 7;
      for (let cycle = 0; cycle < cycles; cycle++) {
        const attempts = Math.max(1, Math.floor(this.size * this.size / 9000));
        for (let a = 0; a < attempts; a++) {
          if (this.treeSlots.size >= this.maxNaturalTrees) break;
          const gx = 1 + Math.floor(Math.random() * Math.max(1, this.size - 1));
          const gz = 1 + Math.floor(Math.random() * Math.max(1, this.size - 1));
          const i = this.idx(gx, gz);
          if (this.treeState[i] !== 0 || this.burnt[i] || this.moisture[i] < 0.38) continue;
          if (!this._hasNaturalTreeSpace(gx, gz)) continue;
          if (Math.random() < 0.42) this.plantTree(gx, gz, false);
        }
      }
    }
    this.refreshTerrainRegion();
    this._waterT += dt;
    this._waterTimeUniform.value = this._waterT;
    if (this.waterMesh) this.waterMesh.position.y = CONFIG.WATER_LEVEL + Math.sin(this._waterT * 0.35) * 0.015;
  }

  serialize() {
    const treeVisuals = [];
    for (const [i, rec] of this.treeSlots) treeVisuals.push([i, this.treeJitterByKind[rec.kind]?.[rec.slot] ?? 0.5]);
    return {
      version: 3,
      size: this.size,
      seed: this.seed,
      mapType: this.mapType,
      mountainLevel: this.mountainLevel,
      humidity: this.humidity,
      climate: this.climate,
      waterLevelPreset: this.waterLevelPreset,
      laws: { ...this.laws },
      height: Array.from(this.height),
      moisture: Array.from(this.moisture),
      jitter: Array.from(this.jitter),
      treeState: Array.from(this.treeState),
      treeKind: Array.from(this.treeKindArr),
      burnt: Array.from(this.burnt),
      settlementGround: Array.from(this.settlementGround),
      swampy: Array.from(this.swampy),
      riverMask: Array.from(this.riverMask),
      riverHeight: Array.from(this.riverHeight),
      biome: Array.from(this.biome),
      temperature: Array.from(this.temperature),
      lava: Array.from(this.lava),
      ice: Array.from(this.ice),
      mineralType: Array.from(this.mineralType),
      mineralAmount: Array.from(this.mineralAmount),
      treeVisuals,
      activeFires: Array.from(this.activeFires),
      burntRegrow: Array.from(this.burntRegrow),
      saplings: Array.from(this.saplings, ([i, s]) => [i, { rem: s.rem, total: s.total }]),
      waterTime: this._waterT,
      naturalRegrowthTime: this._naturalRegrowthT,
      rngState: this._seedRngState >>> 0,
      rainRemaining: this.rainRemaining,
      weatherTimer: this._weatherTimer,
      climateCursor: this._climateCursor,
    };
  }

  restore(data) {
    const state = data?.world && data.height == null ? data.world : data;
    if (!state || typeof state !== 'object') throw new TypeError('Estado de mundo inválido');

    const size = normalizedSize(state.size);
    const expected = (size + 1) * (size + 1);
    const isArrayLike = value => Array.isArray(value) || ArrayBuffer.isView(value);
    if (!isArrayLike(state.height) || state.height.length !== expected ||
        !isArrayLike(state.moisture) || state.moisture.length !== expected) {
      throw new Error('El guardado del mundo está incompleto o no coincide con su tamaño');
    }
    const readFloat = (source, fallback, clampMin, clampMax) => {
      const out = new Float32Array(expected);
      for (let i = 0; i < expected; i++) {
        const value = Number(source?.[i]);
        const valid = Number.isFinite(value) ? value : fallback;
        out[i] = Math.max(clampMin, Math.min(clampMax, valid));
      }
      return out;
    };
    const readByte = (source, max) => {
      const out = new Uint8Array(expected);
      if (!isArrayLike(source)) return out;
      for (let i = 0; i < expected; i++) out[i] = Math.max(0, Math.min(max, Number(source[i]) || 0));
      return out;
    };

    const height = readFloat(state.height, 0, 0, CONFIG.MAX_H);
    const moisture = readFloat(state.moisture, 0.5, 0, 1);
    const jitter = readFloat(isArrayLike(state.jitter) ? state.jitter : null, 1, 0.5, 1.5);
    const treeState = readByte(state.treeState, 2);
    const treeKindArr = readByte(state.treeKind, TREE_KINDS.length - 1);
    const burnt = readByte(state.burnt, 1);
    const settlementGround = readByte(state.settlementGround, 1);
    const swampy = readByte(state.swampy, 1);
    const riverMask = readByte(state.riverMask, 1);
    const riverHeight = readFloat(state.riverHeight, 0, 0, CONFIG.MAX_H);
    const hasEcology = isArrayLike(state.biome) && state.biome.length === expected &&
      isArrayLike(state.temperature) && state.temperature.length === expected;
    const hasMinerals = isArrayLike(state.mineralType) && state.mineralType.length === expected &&
      isArrayLike(state.mineralAmount) && state.mineralAmount.length === expected;
    const biome = readByte(state.biome, BIOME_IDS.length - 1);
    const temperature = readFloat(state.temperature, 0, -80, 180);
    const lava = readByte(state.lava, 1);
    const ice = readByte(state.ice, 1);
    const mineralType = readByte(state.mineralType, MINERAL_IDS.length - 1);
    const mineralAmount = readFloat(state.mineralAmount, 0, 0, 10000);

    this._configureSize(size);
    this.height = height;
    this.moisture = moisture;
    this.jitter = jitter;
    this.treeState = treeState;
    this._constructionTreeMask = null;
    this._roadGrassMask = null;
    this.treeKindArr = treeKindArr;
    this.burnt = burnt;
    this.settlementGround = settlementGround;
    this.swampy = swampy;
    this.riverMask = riverMask;
    this.riverHeight = riverHeight;
    this.biome = biome;
    this.temperature = temperature;
    this.lava = lava;
    this.ice = ice;
    this.mineralType = mineralType;
    this.mineralAmount = mineralAmount;
    const restoredSeed = Number(state.seed);
    this.seed = Number.isFinite(restoredSeed) ? restoredSeed : 1;
    this.mapType = typeof state.mapType === 'string' ? state.mapType : 'island';
    this.mountainLevel = Number.isFinite(Number(state.mountainLevel)) ? Number(state.mountainLevel) : 1;
    this.humidity = HUMIDITY_BIAS[state.humidity] !== undefined ? state.humidity : 'normal';
    this.climate = CLIMATE_MOISTURE_BIAS[state.climate] !== undefined ? state.climate : 'templado';
    this.waterLevelPreset = WATER_BIAS_HEIGHT[state.waterLevelPreset] !== undefined ? state.waterLevelPreset : 'normal';
    this._climateHeightBias = CLIMATE_HEIGHT_BIAS[this.climate] || 0;
    if (!hasEcology) this.rebuildEcology();
    else {
      this.activeLava.clear();
      for (let i = 0; i < this.n; i++) {
        if (this.lava[i]) this.activeLava.add(i);
        const id = BIOME_IDS[this.biome[i]] || 'grassland';
        this.danger[i] = this.lava[i] ? 100 : (id === 'swamp' ? 8 : 0);
      }
    }
    if (state.laws && typeof state.laws === 'object') Object.assign(this.laws, state.laws);
    this._resetSeededRandom(this.seed);
    if (!hasMinerals) this.generateMinerals();
    this.activeFires.clear();
    this.burntRegrow.clear();
    this.saplings.clear();
    this.treeSlots.clear();
    for (const kind of TREE_KINDS) { this.treeCellsByKind[kind].length = 0; this.nextTreeSlotByKind[kind] = 0; }
    this._waterT = Number.isFinite(Number(state.waterTime)) ? Number(state.waterTime) : 0;
    this._naturalRegrowthT = Number.isFinite(Number(state.naturalRegrowthTime)) ? Math.max(0, Number(state.naturalRegrowthTime)) : 0;

    if (Array.isArray(state.saplings)) {
      for (const entry of state.saplings) {
        const i = Number(entry?.[0]);
        const rem = Number(entry?.[1]?.rem), total = Number(entry?.[1]?.total);
        if (!Number.isInteger(i) || i < 0 || i >= this.n || this.treeState[i] !== 1) continue;
        if (Number.isFinite(rem) && Number.isFinite(total) && total > 0) this.saplings.set(i, { rem: Math.max(0, rem), total });
      }
    }
    for (let i = 0; i < this.n; i++) if (this.treeState[i] === 1 && !this.saplings.has(i)) this.treeState[i] = 2;
    // Older saves can carry trees planted before plantTree() checked riverMask (only sea level
    // was excluded), so a save from that era can still load with trees standing in a carved
    // river/lake — clear those out now instead of recreating the same water-logged tree forever.
    for (let i = 0; i < this.n; i++) {
      if (this.riverMask[i] && this.treeState[i] !== 0) { this.treeState[i] = 0; this.saplings.delete(i); }
    }

    this.buildTerrainMesh();
    this.buildWaterMesh();
    this.buildRiverMesh();
    this.buildClimateOverlays();
    this.buildMineralMesh();
    this.buildRainMesh();
    this.buildTreeMeshes();
    this.buildGrassMesh();
    const savedVisuals = new Map();
    if (Array.isArray(state.treeVisuals)) {
      for (const entry of state.treeVisuals) {
        const i = Number(entry?.[0]), value = Number(entry?.[1]);
        if (Number.isInteger(i) && i >= 0 && i < this.n && Number.isFinite(value)) savedVisuals.set(i, Math.max(0, Math.min(1, value)));
      }
    }
    for (let i = 0; i < this.n; i++) {
      if (this.treeState[i] === 0) continue;
      const kindIdx = Math.max(0, Math.min(TREE_KINDS.length - 1, this.treeKindArr[i]));
      const kind = TREE_KINDS[kindIdx];
      const slot = this.allocTreeSlot(kind, i);
      if (slot == null) { this.treeState[i] = 0; this.saplings.delete(i); continue; }
      if (savedVisuals.has(i)) this.treeJitterByKind[kind][slot] = savedVisuals.get(i);
      const gx = i % this.verts, gz = Math.floor(i / this.verts);
      this.updateTreeInstance(kind, slot, gx, gz, this.treeGrowthAt(i));
    }
    if (Array.isArray(state.activeFires)) {
      for (const entry of state.activeFires) {
        const i = Number(entry?.[0]), time = Number(entry?.[1]);
        if (Number.isInteger(i) && i >= 0 && i < this.n && this.treeState[i] !== 0 && Number.isFinite(time) && time > 0) {
          this.activeFires.set(i, time);
          this.danger[i] = Math.max(this.danger[i], 60);
        }
      }
    }
    if (Array.isArray(state.burntRegrow)) {
      for (const entry of state.burntRegrow) {
        const i = Number(entry?.[0]), time = Number(entry?.[1]);
        if (Number.isInteger(i) && i >= 0 && i < this.n && this.burnt[i] && Number.isFinite(time) && time > 0) this.burntRegrow.set(i, time);
      }
    }
    this.scatterGrass();
    this.rainRemaining = Math.max(0, Number(state.rainRemaining) || 0);
    this._weatherTimer = Math.max(0.1, Number(state.weatherTimer) || 20);
    this._climateCursor = Math.max(0, Math.trunc(Number(state.climateCursor) || 0)) % this.n;
    if (this.rainMesh) this.rainMesh.visible = this.rainRemaining > 0;
    const rngState = Number(state.rngState);
    if (Number.isInteger(rngState) && rngState >= 0) this._seedRngState = rngState >>> 0 || 0x9e3779b9;
    this._disposed = false;
    return this;
  }

  _disposeMesh(mesh) {
    if (!mesh) return;
    this.group?.remove(mesh);
    mesh.dispose?.();
    mesh.geometry?.disposeBoundsTree?.(); // no-op for geometries that never had one
    mesh.geometry?.dispose?.();
    mesh.customDepthMaterial?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) material?.dispose?.();
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._grassGroundTexture?.dispose();
    this._grassGroundTexture = null;
    this.groundDetails?.dispose();
    this.groundDetails = null;
    this.riverLife?.dispose();
    this.riverLife = null;
    this.treeRenderer?.dispose();
    this.treeRenderer = null;
    this._seabedTexture?.dispose();
    this._disposeTerrainChunks();
    this._disposeMesh(this.terrainMesh);
    this._disposeMesh(this.waterMesh);
    this._disposeMesh(this.riverMesh);
    this._disposeMesh(this.grassMesh);
    if (this.grassFarMesh) { this.group.remove(this.grassFarMesh); this.grassFarMesh.geometry.dispose(); this.grassFarMesh = null; }
    this._disposeMesh(this.iceMesh);
    this._disposeMesh(this.lavaMesh);
    if (this.mineralMeshes?.length) { for (const m of this.mineralMeshes) this.group?.remove(m); this._disposeMesh(this.mineralMeshes[0]); }
    else this._disposeMesh(this.mineralMesh);
    this.mineralMeshes = null;
    this._disposeMesh(this.rainMesh);
    if (this.treeMeshes) {
      for (const kind of TREE_KINDS) {
        const set = this.treeMeshes[kind];
        for (const geometry of set.lods || []) geometry.dispose();
        this._disposeMesh(set.trunk);
        this._disposeMesh(set.foliageA);
        this._disposeMesh(set.foliageB);
      }
    }
    this.terrainMesh = null;
    this.waterMesh = null;
    this.riverMesh = null;
    this.grassMesh = null;
    this.iceMesh = null;
    this.lavaMesh = null;
    this.mineralMesh = null;
    this.rainMesh = null;
    this.treeMeshes = null;
    this.group?.clear?.();
    this.scene?.remove?.(this.group);
    this.activeFires.clear();
    this.burntRegrow.clear();
    this.saplings.clear();
    this.treeSlots.clear();
    this.activeLava.clear();
  }

  biomeLabel(vx, vz) {
    const labels = {
      autumn: 'Bosque otoñal', meadow: 'Pradera florida', ocean: 'Océano', beach: 'Playa', grassland: 'Pradera', forest: 'Bosque', desert: 'Desierto',
      swamp: 'Pantano', jungle: 'Jungla', savanna: 'Sabana', tundra: 'Tundra', alpine: 'Alta montaña', volcanic: 'Terreno volcánico',
    };
    return labels[this.biomeIdAt(vx, vz)] || 'Pradera';
  }

  mineralLabel(vx, vz) {
    if (!this.inBounds(vx, vz)) return '';
    const index = this.idx(vx, vz);
    if (this.mineralAmount[index] <= 0) return '';
    return ({ stone: 'Piedra', gold: 'Oro', gems: 'Gemas' })[MINERAL_IDS[this.mineralType[index]]] || '';
  }

  raycastPick(raycaster) {
    const hits = raycaster.intersectObject(this.terrainMesh, false);
    if (!hits.length) return null;
    const hit = hits[0];
    const [gx, gz] = this.worldToGrid(hit.point.x, hit.point.z);
    return { gx, gz, point: hit.point };
  }
}

const _upAxis = new THREE.Vector3(0, 1, 0);
