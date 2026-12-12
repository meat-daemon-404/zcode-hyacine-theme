#!/usr/bin/env node
// Check the distributed files without running the ZCode watcher or the Terminal installer.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const required = [
  'zcode/hyacine-theme.mjs',
  'codex/Hyacine Dusklight.tmTheme',
  'codex/add-terminal-profile.js',
  'icon/hyacine.ico',
  'wallpapers/hyacine-static.jpg',
];

const assets = new Set();
for (const readme of ['README.md', 'README.en.md']) {
  const text = readFileSync(join(root, readme), 'utf8');
  // Check commands too: a correct filename elsewhere must not mask a stale example.
  const paths = new Set();
  for (const [, path] of text.matchAll(/`(?:node )?((?:zcode|codex|icon|wallpapers)\/[^\n`]+)`/g)) {
    assets.add(path);
    paths.add(path);
  }
  for (const asset of required) {
    assert.ok(paths.has(asset), `${readme} must reference ${asset}`);
  }
}

const dirs = readdirSync(root);
for (const asset of assets) {
  const [dir, name, ...extra] = asset.split('/');
  // stat alone would accept incorrect capitalization on case-insensitive filesystems.
  assert.ok(!extra.length && dirs.includes(dir) && readdirSync(join(root, dir)).includes(name),
    `Missing or incorrectly capitalized asset: ${asset}`);
  const stat = statSync(join(root, asset));
  assert.ok(stat.isFile() && stat.size > 0, `Expected a non-empty file: ${asset}`);
  assert.ok([asset, dir, dir + '/'].some(entry => pkg.files.includes(entry)),
    `Asset not listed in package.json files: ${asset}`);
}

console.log(`[OK] Verified ${assets.size} theme assets and both READMEs.`);
