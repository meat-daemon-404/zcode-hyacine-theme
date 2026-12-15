#!/usr/bin/env node
// Check the distributed files without running the ZCode watcher or the Terminal installer.
import assert from 'node:assert/strict';
import { closeSync, fstatSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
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

// An ICO can be non-empty yet truncated before a listed image ends.
function verifyIcoDirectory(asset) {
  const fd = openSync(join(root, asset), 'r');
  try {
    const size = fstatSync(fd).size;
    const header = Buffer.alloc(6);
    assert.equal(readSync(fd, header, 0, header.length, 0), header.length, 'Truncated ICO header: ' + asset);
    const count = header.readUInt16LE(4);
    assert.ok(header.readUInt16LE(0) === 0 && header.readUInt16LE(2) === 1 && count > 0,
      'Invalid ICO header: ' + asset);

    const directoryEnd = header.length + count * 16;
    assert.ok(directoryEnd <= size, 'Truncated ICO directory: ' + asset);
    const entry = Buffer.alloc(16);
    for (let i = 0; i < count; i++) {
      assert.equal(readSync(fd, entry, 0, entry.length, header.length + i * entry.length), entry.length,
        'Truncated ICO directory: ' + asset);
      const length = entry.readUInt32LE(8);
      const offset = entry.readUInt32LE(12);
      assert.ok(length > 0 && offset >= directoryEnd && offset + length <= size,
        'ICO image data is outside the file: ' + asset + ' (entry ' + (i + 1) + ')');
    }
  } finally {
    closeSync(fd);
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
  if (asset.toLowerCase().endsWith('.ico')) verifyIcoDirectory(asset);
  assert.ok([asset, dir, dir + '/'].some(entry => pkg.files.includes(entry)),
    `Asset not listed in package.json files: ${asset}`);
}

console.log(`[OK] Verified ${assets.size} theme assets and both READMEs.`);
