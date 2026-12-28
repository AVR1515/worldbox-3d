// Iconos de línea propios (24×24, trazo currentColor) que sustituyen a los emojis de la interfaz.
// Un único «sprite» SVG se inserta en la página y el resto usa <use href="#i-nombre">.
const P = {
  // --- HUD ---
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  fwd: '<path d="M4 5l8 7-8 7zM12 5l8 7-8 7z"/>',
  fwd3: '<path d="M3 5l6 7-6 7zM10 5l6 7-6 7zM17 5v14"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/>',
  walk: '<circle cx="13" cy="4.5" r="2"/><path d="M9 21l2.5-6-2-2.5 2-5 3 3 3 .5M11.5 15L15 21M8 11l-2 3"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>',
  crown: '<path d="M3 18h18l-1.5-11-4.5 4-3-7-3 7-4.5-4z"/>',
  scroll: '<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 0 2 2H8a2 2 0 0 1-2-2zM9 8h7M9 12h7"/>',
  scale: '<path d="M12 3v18M5 21h14M5 7h14M5 7l-3 7a3.5 3.5 0 0 0 6 0zM19 7l-3 7a3.5 3.5 0 0 0 6 0z"/>',
  dots: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  people: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M17 4a4 4 0 0 1 0 8M22 21v-2a5 5 0 0 0-3-4.5"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  castle: '<path d="M4 21V8l3 2V6l3 2V4h4v4l3-2v4l3-2v13zM10 21v-5h4v5"/>',
  village: '<path d="M3 21V11l5-4 5 4v10zM13 21v-7l4-3 4 3v7M6 21v-5h4v5"/>',
  sheep: '<path d="M6 11a3 3 0 0 1 3-4 3.5 3.5 0 0 1 6 0 3 3 0 0 1 3 4 3 3 0 0 1-1 5H7a3 3 0 0 1-1-5zM8 16v4M16 16v4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M10.5 2.8h3l.6 2.6 1.9.8 2.3-1.4 2.1 2.1-1.4 2.3.8 1.9 2.6.6v3l-2.6.6-.8 1.9 1.4 2.3-2.1 2.1-2.3-1.4-1.9.8-.6 2.6h-3l-.6-2.6-1.9-.8-2.3 1.4-2.1-2.1 1.4-2.3-.8-1.9-2.6-.6v-3l2.6-.6.8-1.9-1.4-2.3 2.1-2.1 2.3 1.4 1.9-.8z"/>',
  save: '<path d="M5 3h11l3 3v15H5zM8 3v6h7V3M8 21v-7h8v7"/>',
  folder: '<path d="M3 6a1 1 0 0 1 1-1h5l2 3h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  axe: '<path d="m14 6 4 4M4 20l9-9M12 4c3 0 6 2 8 5l-4 3-5-5z"/>',
  leaf: '<path d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14zM5 19l8-8"/>',
  camera: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"/>',
  undo: '<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01"/>',
  chart: '<path d="M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-8"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01" stroke-width="2.4"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z"/>',
  home: '<path d="M3 11l9-8 9 8M5 10v11h14V10M10 21v-6h4v6"/>',
  // --- poderes ---
  inspect: '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
  raise: '<path d="M2 20l7-12 4 6 3-4 6 10z"/>',
  flatten: '<path d="M3 12h18M6 8l-3 4 3 4M18 8l3 4-3 4"/>',
  volcano: '<path d="M3 20 9 9h6l6 11zM10 9l-1-3M14 9l1-4M12 9V5"/>',
  lower: '<path d="M12 4v14M5 12l7 7 7-7"/>',
  water: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  tree: '<path d="M12 22v-6M12 3l6 8h-3l4 6H5l4-6H6z"/>',
  biome_forest: '<path d="M4 21c1-6 1-9 0-13 3 2 4 6 4 13M10 21c0-7 0-11 2-17 2 6 2 10 2 17M16 21c0-5 1-8 4-10-1 4-1 7-1 10M3 21h18"/>',
  biome_dry: '<path d="M10 21V6a2 2 0 0 1 4 0v15M10 14H7a1.5 1.5 0 0 1-1.5-1.5V10M14 12h3a1.5 1.5 0 0 0 1.5-1.5V8M7 21h10"/>',
  biome_swamp: '<path d="M8 17V6M12 17V3M16 17V8M3 21c2-2 4 1 6 0s3-2 6 0 4 1 6 0"/>',
  fire: '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-3 2-4 4-4 6-1-1-2-2-2-4-3 3-4 6-4 8 0 4 3 7 7 7z"/>',
  rain: '<path d="M7 15a4 4 0 0 1 0-8 5 5 0 0 1 9.5 1A3.5 3.5 0 0 1 17 15zM8 18l-1 3M12 18l-1 3M16 18l-1 3"/>',
  frost: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/>',
  heat: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  lava: '<path d="M3 21l6-12h6l6 12zM10 9L9 5M14 9l1-5M12 9V3"/>',
  lightning: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  meteor: '<circle cx="8" cy="16" r="4"/><path d="M11 13L21 3M14 17l7-7M7 10l7-7"/>',
  spawn_herb: '<path d="M6 11a3 3 0 0 1 3-4 3.5 3.5 0 0 1 6 0 3 3 0 0 1 3 4 3 3 0 0 1-1 5H7a3 3 0 0 1-1-5zM8 16v4M16 16v4"/>',
  spawn_carn: '<path d="M4 4l5 3h6l5-3v8a8 8 0 0 1-16 0zM9 13h.01M15 13h.01M10 17h4" />',
  spawn_fish: '<path d="M3 12c3-5 9-6 14-2l4-3v10l-4-3c-5 4-11 3-14-2zM8 11h.01"/>',
  spawn_boar: '<path d="M4 9a8 6 0 0 1 16 0v5a8 6 0 0 1-16 0zM8 9h.01M16 9h.01"/><ellipse cx="12" cy="14" rx="3.5" ry="2.3"/>',
  spawn_bear: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="13" r="8"/><circle cx="12" cy="15.5" r="2.3"/><path d="M9 11h.01M15 11h.01"/>',
  spawn_human: '<circle cx="12" cy="7" r="3.5"/><path d="M5 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/>',
  spawn_orc: '<circle cx="12" cy="9" r="6"/><path d="M9 8h.01M15 8h.01M10 13l-1 3M14 13l1 3M5 21v-1a5 5 0 0 1 3-4.5M19 21v-1a5 5 0 0 0-3-4.5"/>',
  spawn_elf: '<circle cx="12" cy="8" r="3.5"/><path d="M8.5 7L5 5M15.5 7L19 5M5 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/>',
  spawn_dwarf: '<path d="M4 20L15 9M9 4c4-2 9 0 11 5-2-1-4-1-6 1"/>',
  spawn_dragon: '<path d="M3 18c2-8 6-12 12-12l3-3 1 4 3 1-3 3c0 6-5 10-12 10zM15 9h.01"/>',
  spawn_demon: '<path d="M6 3c0 3 1 5 3 6M18 3c0 3-1 5-3 6"/><circle cx="12" cy="14" r="7"/><path d="M9.5 13h.01M14.5 13h.01M9.5 17c1.5 1 3.5 1 5 0"/>',
  spawn_skeleton: '<path d="M12 3a8 8 0 0 0-5 14v3h10v-3a8 8 0 0 0-5-14zM9.5 11h.01M14.5 11h.01M10 20v-3M14 20v-3"/>',
  spawn_mage: '<path d="M12 2l5 14H7zM4 16h16v3H4z"/>',
  spawn_fairy: '<path d="M12 12C8 4 3 5 3 9s5 5 9 3zM12 12c4-8 9-7 9-3s-5 5-9 3zM12 12l-3 8M12 12l3 8"/>',
  spawn_ghost: '<path d="M5 21V11a7 7 0 0 1 14 0v10l-3-2-2 2-2-2-2 2-2-2zM9.5 11h.01M14.5 11h.01"/>',
  spawn_alien: '<path d="M12 3c5 0 8 4 8 8 0 5-4 9-8 10-4-1-8-5-8-10 0-4 3-8 8-8zM7 10l3 2M17 10l-3 2"/>',
  control: '<path d="M6 8h12a4 4 0 0 1 4 4v1a3 3 0 0 1-5 2l-1-1H8l-1 1a3 3 0 0 1-5-2v-1a4 4 0 0 1 4-4zM8 10v3M6.5 11.5h3M16 11h.01M18 13h.01"/>',
  heal: '<path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z"/>',
  poison: '<path d="M9 3h6M10 3v6l-5 10a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-10V3M8 15h8"/>',
  shield: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>',
  madness: '<path d="M12 12a1.5 1.5 0 1 1 1.5 1.5A3.5 3.5 0 1 1 12 8.5 5.5 5.5 0 1 1 6.5 14 7.5 7.5 0 1 1 14 4"/>',
  curse: '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 4l16 16"/>',
  clone: '<rect x="3" y="3" width="12" height="12" rx="2"/><rect x="9" y="9" width="12" height="12" rx="2"/>',
  plague: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
  zombie: '<circle cx="12" cy="7" r="3.5"/><path d="M5 21v-3a5 5 0 0 1 5-5h4M14 13l6 2M10.5 6.5h.01M13.5 6.5h.01"/>',
  tornado: '<path d="M3 5h18M5 9h14M8 13h9M10 17h5M12 21h1"/>',
  acidrain: '<path d="M7 14a4 4 0 0 1 0-8 5 5 0 0 1 9.5 1A3.5 3.5 0 0 1 17 14zM8 17c1 1.5 1 2.5 0 3.5-1-1-1-2 0-3.5zM13 17c1 1.5 1 2.5 0 3.5-1-1-1-2 0-3.5z"/>',
  magnet: '<path d="M5 3v8a7 7 0 0 0 14 0V3h-4v8a3 3 0 0 1-6 0V3zM5 7h4M15 7h4"/>',
  earthquake: '<path d="M3 11l4-2 3 4 3-6 3 5 5-3M3 20h18"/>',
  landmine: '<path d="M3 17h18M5 17a7 7 0 0 1 14 0M12 6V3M8 8L6 6M16 8l2-2"/>',
  tnt: '<rect x="4" y="10" width="4" height="11"/><rect x="10" y="10" width="4" height="11"/><rect x="16" y="10" width="4" height="11"/><path d="M12 10V6l2-2"/>',
  bomb: '<circle cx="11" cy="14" r="7"/><path d="M15 8l3-3M18 5l2-1M19 2v2"/>',
  megabomb: '<circle cx="11" cy="14" r="7"/><path d="M15 8l3-3M17 3l1 2 2-1M6 14a5 5 0 0 1 5-5"/>',
  nuke: '<circle cx="12" cy="12" r="2"/><path d="M12 12L7.5 4.2A9 9 0 0 1 16.5 4.2zM12 12l-4.5 7.8A9 9 0 0 1 3 12zM12 12h9a9 9 0 0 1-4.5 7.8z"/>',
  antimatter: '<circle cx="12" cy="12" r="2.5"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(45 12 12)"/>',
  erase: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  diplomacy: '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>',
};

export const ICON_NAMES = Object.keys(P);
export function hasIcon(name) { return Object.prototype.hasOwnProperty.call(P, name); }
export function iconSvg(name, cls = 'ic') {
  if (!hasIcon(name)) return '';
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

// Inserta el sprite y rellena todos los [data-icon]. Seguro de llamar varias veces.
export function installIcons(root = document) {
  if (!document.getElementById('iconSprite')) {
    const sprite = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    sprite.id = 'iconSprite';
    sprite.setAttribute('aria-hidden', 'true');
    sprite.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    sprite.innerHTML = Object.entries(P).map(([n, d]) => `<symbol id="i-${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</symbol>`).join('');
    document.body.prepend(sprite);
  }
  hydrateIcons(root);
}
export function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => {
    const name = el.dataset.icon;
    if (el.dataset.iconDone === name) return;
    el.innerHTML = iconSvg(name);
    el.dataset.iconDone = name;
  });
}
