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
  'scripts/verify-theme.mjs',
];

const assets = new Set();
for (const readme of ['README.md', 'README.en.md']) {
  const text = readFileSync(join(root, readme), 'utf8');
  // Check commands too, and treat ./ as the same repository-root asset path.
  const paths = new Set();
  for (const [, path] of text.matchAll(/`(?:node )?(?:\.\/)?((?:zcode|codex|icon|wallpapers|scripts)\/[^\n`]+)`/g)) {
    assets.add(path);
    paths.add(path);
  }
  // Also check fenced shell examples such as the Terminal installer command.
  // A script path is one argument; the following settings path is not an asset.
  for (const [, block] of text.matchAll(/^[ \t]{0,3}```[^\r\n]*\r?\n([\s\S]*?)^[ \t]{0,3}```[ \t]*\r?$/gm)) {
    for (const [, path] of block.matchAll(/^[ \t]*node[ \t]+(?:\.\/)?((?:zcode|codex|scripts)\/[^\s`]+)(?=[ \t\r]|$)/gm)) {
      assets.add(path);
      paths.add(path);
    }
  }
  for (const asset of required) {
    assert.ok(paths.has(asset), `${readme} must reference ${asset}`);
  }
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// A size-consistent ICO entry can still contain a partial PNG. Check only
// its chunk framing; do not decode pixels or assume older bitmap entries are PNG.
function verifyIcoPng(fd, start, size, label) {
  const header = Buffer.alloc(8);
  if (size < header.length || readSync(fd, header, 0, header.length, start) !== header.length ||
      !header.equals(PNG_SIGNATURE)) return;

  const first = start + header.length;
  const end = start + size;
  let hasImageData = false;
  for (let pos = first; pos + 12 <= end;) {
    assert.equal(readSync(fd, header, 0, header.length, pos), header.length,
      'Truncated PNG chunk header in ICO: ' + label);
    const length = header.readUInt32BE(0);
    const type = header.toString('ascii', 4);
    assert.ok(length <= end - pos - 12, 'Truncated PNG chunk in ICO: ' + label);
    if (pos === first) {
      assert.ok(type === 'IHDR' && length === 13, 'Missing PNG IHDR in ICO: ' + label);
    }
    if (type === 'IDAT') hasImageData = true;
    if (type === 'IEND') {
      assert.ok(hasImageData && length === 0, 'Incomplete PNG image in ICO: ' + label);
      return;
    }
    pos += length + 12; // Length, type, payload, CRC.
  }
  assert.fail('Missing PNG IEND in ICO: ' + label);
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
      const label = asset + ' (entry ' + (i + 1) + ')';
      assert.ok(length > 0 && offset >= directoryEnd && offset + length <= size,
        'ICO image data is outside the file: ' + label);
      // Even the smallest bitmap header is 12 bytes; a shorter entry cannot hold an image.
      assert.ok(length >= 12, 'Truncated ICO image header: ' + label);
      verifyIcoPng(fd, offset, length, label);
    }
  } finally {
    closeSync(fd);
  }
}

// Marker/layout sanity only; this is not a pixel decoder.
function verifyJpegMarkers(asset) {
  const data = readFileSync(join(root, asset));
  assert.ok(data[0] === 0xff && data[1] === 0xd8, 'Missing JPEG start marker: ' + asset);
  let offset = 2;
  let frameComponents = null;
  let scan = false;
  let inScan = false;

  while (offset < data.length) {
    if (inScan) {
      offset = data.indexOf(0xff, offset);
      if (offset < 0) break;
    }
    assert.equal(data[offset], 0xff, 'Expected a JPEG marker: ' + asset);
    while (data[offset] === 0xff) offset++;
    if (offset === data.length) break;
    const marker = data[offset++];
    const restart = marker >= 0xd0 && marker <= 0xd7;
    // Entropy-coded bytes may escape FF with 00 or contain a restart marker.
    if (inScan && (marker === 0x00 || restart)) continue;
    if (marker === 0xd9) {
      assert.ok(frameComponents && scan, 'JPEG ended before a frame and scan: ' + asset);
      return;
    }
    inScan = false;
    assert.ok(marker !== 0x00 && marker !== 0xd8 && !restart, 'Unexpected JPEG marker: ' + asset);
    if (marker === 0x01) continue; // TEM is standalone.

    assert.ok(offset + 2 <= data.length, 'Truncated JPEG segment: ' + asset);
    const length = data.readUInt16BE(offset);
    assert.ok(length >= 2 && offset + length <= data.length, 'Invalid or truncated JPEG segment: ' + asset);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const components = length >= 8 ? data[offset + 7] : 0;
      assert.ok(components > 0 && length === 8 + 3 * components && data.readUInt16BE(offset + 5) > 0,
        'Invalid JPEG frame header: ' + asset);
      frameComponents = new Set();
      for (let i = 0; i < components; i++) {
        const component = data[offset + 8 + 3 * i];
        assert.ok(!frameComponents.has(component), 'Duplicate JPEG frame component: ' + asset);
        frameComponents.add(component);
      }
    }
    if (marker === 0xda) {
      assert.ok(frameComponents, 'JPEG scan precedes its frame: ' + asset);
      const components = length >= 6 ? data[offset + 2] : 0;
      assert.ok(components > 0 && length === 6 + 2 * components, 'Invalid JPEG scan header: ' + asset);
      // A progressive scan may select only some components of the frame.
      // T.81 B.2.3: each scan selector must refer to a declared component.
      const selectors = new Set();
      for (let i = 0; i < components; i++) {
        const selector = data[offset + 3 + 2 * i];
        assert.ok(frameComponents.has(selector), 'Unknown JPEG scan component: ' + asset);
        assert.ok(!selectors.has(selector), 'Duplicate JPEG scan component: ' + asset);
        selectors.add(selector);
      }
      scan = inScan = true;
    }
    // Jump over metadata and table payloads, which can contain marker-like bytes.
    offset += length;
  }
  assert.fail('Missing JPEG end marker: ' + asset);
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
  if (/\.jpe?g$/i.test(asset)) verifyJpegMarkers(asset);
  assert.ok([asset, dir, dir + '/'].some(entry => pkg.files.includes(entry)),
    `Asset not listed in package.json files: ${asset}`);
}

console.log(`[OK] Verified ${assets.size} theme assets and both READMEs.`);
