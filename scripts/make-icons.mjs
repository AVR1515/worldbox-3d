// Rasteriza public/icons/icon.svg a los PNG que necesita la PWA (usa el Chromium de Playwright).
import { chromium } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const svg = await readFile(path.join(dir, 'icon.svg'), 'utf8');
// Versión "maskable": el motivo ocupa ~62 % central (zona segura) sobre fondo a sangre.
const inner = svg.replace(/<svg[^>]*>/, '').replace('</svg>', '');
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><g transform="translate(256 256) scale(.72) translate(-256 -256)">${inner}</g></svg>`;
const bleed = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#070b18"/>${maskable.replace(/<svg[^>]*>/, '').replace('</svg>', '')}</svg>`;

const targets = [
  ['icon-192.png', svg, 192], ['icon-512.png', svg, 512],
  ['maskable-512.png', bleed, 512], ['apple-touch-icon.png', svg, 180],
  ['favicon-32.png', svg, 32],
];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await browser.newPage();
for (const [name, src, size] of targets) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${src}`);
  await writeFile(path.join(dir, name), await page.screenshot({ omitBackground: true }));
  console.log('icons/' + name);
}
await browser.close();
