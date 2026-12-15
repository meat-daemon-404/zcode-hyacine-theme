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
