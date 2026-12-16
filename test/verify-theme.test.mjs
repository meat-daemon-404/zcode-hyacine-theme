import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'Hyacine 风堇 '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const file of ['scripts/verify-theme.mjs', 'package.json', 'README.md', 'README.en.md',
    'zcode', 'codex', 'icon', 'wallpapers']) {
    cpSync(new URL('../' + file, import.meta.url), join(dir, file), { recursive: true });
  }
  return dir;
}

function verify(dir) {
  return spawnSync(process.execPath, [join(dir, 'scripts/verify-theme.mjs')],
    { cwd: tmpdir(), encoding: 'utf8' });
}

test('resolves the package from the script, not the working directory', t => {
  const result = verify(fixture(t));
  assert.equal(result.status, 0, result.stderr);
});

test('rejects renamed assets, including case-only changes', t => {
  const dir = fixture(t);
  renameSync(join(dir, 'codex/Hyacine Dusklight.tmTheme'), join(dir, 'codex/hyacine Dusklight.tmTheme'));
  const result = verify(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /codex\/Hyacine Dusklight\.tmTheme/);
});

test('rejects missing package entries', t => {
  const dir = fixture(t);
  const file = join(dir, 'package.json');
  const pkg = JSON.parse(readFileSync(file, 'utf8'));
  pkg.files = pkg.files.filter(entry => entry !== 'wallpapers/');
  writeFileSync(file, JSON.stringify(pkg));
  const result = verify(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /package\.json files: wallpapers\//);
});

test('rejects stale commands even when the correct filename is documented elsewhere', t => {
  const dir = fixture(t);
  const file = join(dir, 'README.en.md');
  writeFileSync(file, readFileSync(file, 'utf8').replace('node zcode/hyacine-theme.mjs', 'node zcode/inject.js'));
  const result = verify(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Missing or incorrectly capitalized asset: zcode\/inject\.js/);
});

test('rejects non-empty icons with a truncated header, directory or image', t => {
  const dir = fixture(t);
  const file = join(dir, 'icon/hyacine.ico');
  const good = readFileSync(file);
  const malformed = [
    [good.subarray(0, 1), /Truncated ICO header/],
    [good.subarray(0, 21), /Truncated ICO directory/],
    [good.subarray(0, 22), /ICO image data is outside the file/],
  ];
  for (const [bytes, message] of malformed) {
    writeFileSync(file, bytes);
    const result = verify(dir);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, message);
  }
});

test('rejects mislabeled and truncated wallpaper JPEGs', t => {
  const dir = fixture(t);
  const file = join(dir, 'wallpapers/hyacine-static.jpg');
  const good = readFileSync(file);
  const bad = [
    [Buffer.from('this is not a JPEG'), /Missing JPEG start marker/],
    [good.subarray(0, 20), /JPEG segment|Missing JPEG end marker/],
    [good.subarray(0, good.length - 2), /Missing JPEG end marker/],
    [Buffer.from([0xff, 0xd8, 0xff, 0xd9]), /JPEG ended before a frame and scan/],
    [Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 2, 0xff, 0xd9]), /Invalid JPEG frame header/],
  ];
  for (const [bytes, message] of bad) {
    writeFileSync(file, bytes);
    const result = verify(dir);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, message);
  }
});

test('uses the real image end marker, not a lookalike inside metadata', t => {
  const dir = fixture(t);
  const file = join(dir, 'wallpapers/hyacine-static.jpg');
  const good = readFileSync(file);
  const metadata = Buffer.from([0xff, 0xef, 0x00, 0x06, 0x41, 0xff, 0xd9, 0x42]);
  const withMetadata = Buffer.concat([good.subarray(0, 2), metadata, good.subarray(2)]);
  // Keep metadata, but remove the actual EOI from the scan.
  writeFileSync(file, withMetadata.subarray(0, withMetadata.length - 2));
  let result = verify(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Missing JPEG end marker/);

  // One complete picture may have harmless trailing bytes.
  writeFileSync(file, Buffer.concat([withMetadata, Buffer.from('trailing bytes')]));
  result = verify(dir);
  assert.equal(result.status, 0, result.stderr);
});
