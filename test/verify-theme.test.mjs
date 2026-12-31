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

test('accepts explicit repository-relative paths in both READMEs without double counting', t => {
  const dir = fixture(t);
  const baseline = verify(dir);
  assert.equal(baseline.status, 0, baseline.stderr);
  const paths = ['zcode/hyacine-theme.mjs', 'codex/Hyacine Dusklight.tmTheme',
    'codex/add-terminal-profile.js', 'icon/hyacine.ico', 'wallpapers/hyacine-static.jpg'];
  for (const name of ['README.md', 'README.en.md']) {
    const file = join(dir, name);
    let text = readFileSync(file, 'utf8');
    for (const path of paths) {
      assert.ok(text.includes(path));
      text = text.replaceAll(path, './' + path);
    }
    writeFileSync(file, text + '\n`icon/hyacine.ico`\n');
  }
  const result = verify(dir);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, baseline.stdout);
  assert.equal(result.stderr, baseline.stderr);
});

test('checks stale explicit-relative examples even when the valid asset is also named', t => {
  const dir = fixture(t);
  const readme = join(dir, 'README.en.md');
  const text = readFileSync(readme, 'utf8');
  for (const [example, missing] of [
    ['node ./zcode/not-shipped.mjs', 'zcode/not-shipped.mjs'],
    ['./wallpapers/not-shipped.jpg', 'wallpapers/not-shipped.jpg'],
  ]) {
    writeFileSync(readme, text + '\n`' + example + '`\n');
    const result = verify(dir);
    assert.notEqual(result.status, 0);
    assert.ok(result.stderr.includes('Missing or incorrectly capitalized asset: ' + missing), result.stderr);
  }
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

test('rejects an accidentally truncated PNG even when its ICO directory length matches', t => {
  const dir = fixture(t);
  const file = join(dir, 'icon/hyacine.ico');
  const good = readFileSync(file);
  const normal = verify(dir);
  assert.equal(normal.status, 0, normal.stderr);
  const payloadLength = good.readUInt32LE(14);
  const payloadAt = good.readUInt32LE(18);

  for (const [length, diagnostic] of [
    [Math.floor(payloadLength / 2), /Truncated PNG chunk in ICO/],
    [payloadLength - 12, /Missing PNG IEND in ICO/],
  ]) {
    const truncated = Buffer.from(good.subarray(0, payloadAt + length));
    // An exporter can record the number of available bytes after a partial copy.
    truncated.writeUInt32LE(length, 14);
    writeFileSync(file, truncated);
    const result = verify(dir);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, diagnostic);
    assert.match(result.stderr, /icon\/hyacine\.ico \(entry 1\)/);
  }

  writeFileSync(file, good);
  assert.equal(verify(dir).stdout, normal.stdout);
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

test('rejects a complete JPEG whose scan selects an undeclared frame component', t => {
  const dir = fixture(t);
  const file = join(dir, 'wallpapers/hyacine-static.jpg');
  // A complete 8x8 grayscale JPEG with just component 1.
  const good = Buffer.from(
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAoHBwgHBgoICAgLCgoLDhgQDg0NDh0VFhEYIx8l' +
    'JCIfIiEmKzcvJik0KSEiMEExNDk7Pj4+JS5ESUM8SDc9Pjv/wAALCAAIAAgBAREA/8QAHwAA' +
    'AQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQR' +
    'BRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RF' +
    'RkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ip' +
    'qrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEB' +
    'AAA/ACv/2Q==', 'base64');
  writeFileSync(file, good);
  const before = verify(dir);
  assert.equal(before.status, 0, before.stderr);
  const scan = good.indexOf(Buffer.from([0xff, 0xda]));
  assert.notEqual(scan, -1);
  assert.equal(good[scan + 4], 1); // one scan component
  assert.equal(good[scan + 5], 1); // its declared component ID
  const bad = Buffer.from(good);
  bad[scan + 5] = 2;
  writeFileSync(file, bad);
  const after = verify(dir);
  assert.notEqual(after.status, 0);
  assert.match(after.stderr, /Unknown JPEG scan component: wallpapers\/hyacine-static\.jpg/);
});

test('rejects repeated component selectors in a JPEG scan', t => {
  const dir = fixture(t);
  const file = join(dir, 'wallpapers/hyacine-static.jpg');
  // Synthetic 8x8 RGB JPEG, with three distinct component selectors.
  const good = Buffer.from(
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRof' +
    'Hh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwh' +
    'MjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAAR' +
    'CAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAA' +
    'AgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkK' +
    'FhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWG' +
    'h4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl' +
    '5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREA' +
    'AgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYk' +
    'NOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOE' +
    'hYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk' +
    '5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDyOiiiuw5D/9k=', 'base64');
  writeFileSync(file, good);
  assert.equal(verify(dir).status, 0);
  const scan = good.indexOf(Buffer.from([0xff, 0xda]));
  assert.notEqual(scan, -1);
  assert.equal(good[scan + 4], 3);
  assert.notEqual(good[scan + 5], good[scan + 7]);
  const bad = Buffer.from(good);
  bad[scan + 7] = bad[scan + 5];
  writeFileSync(file, bad);
  const result = verify(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Duplicate JPEG scan component: wallpapers\/hyacine-static\.jpg/);
});

test('rejects an ICO entry whose recorded length matches a partial image header', t => {
  const dir = fixture(t);
  const file = join(dir, 'icon/hyacine.ico');
  const ico = Buffer.alloc(29);
  ico.writeUInt16LE(1, 2); // ICO type
  ico.writeUInt16LE(1, 4); // one entry
  ico.writeUInt32LE(7, 14); // seven available bytes
  ico.writeUInt32LE(22, 18);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a]).copy(ico, 22);
  writeFileSync(file, ico);
  const result = verify(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Truncated ICO image header/);
});

test('rejects repeated component IDs in a JPEG frame', t => {
  const dir = fixture(t);
  const file = join(dir, 'wallpapers/hyacine-static.jpg');
  // Synthetic marker framing: two frame declarations and separate scans.
  const frame = Buffer.from([
    0xff, 0xd8, 0xff, 0xc0, 0, 14, 8, 0, 8, 0, 8, 2,
    1, 0x11, 0, 2, 0x11, 0,
  ]);
  const scan1 = Buffer.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0x11]);
  const scan2 = Buffer.from(scan1);
  scan2[5] = 2;
  const good = Buffer.concat([frame, scan1, scan2, Buffer.from([0xff, 0xd9])]);
  writeFileSync(file, good);
  assert.equal(verify(dir).status, 0);
  const bad = Buffer.from(good);
  bad[15] = 1; // duplicate frame component ID
  bad[frame.length + scan1.length + 5] = 1; // keep scan references declared
  writeFileSync(file, bad);
  const result = verify(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Duplicate JPEG frame component: wallpapers\/hyacine-static\.jpg/);
});

test('rejects a package that leaves out the documented verifier', t => {
  const dir = fixture(t);
  const file = join(dir, 'package.json');
  const pkg = JSON.parse(readFileSync(file, 'utf8'));
  pkg.files = pkg.files.filter(entry => entry !== 'scripts/verify-theme.mjs');
  writeFileSync(file, JSON.stringify(pkg));
  const result = verify(dir);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /package\.json files: scripts\/verify-theme\.mjs/);
});

test('checks fenced Terminal installer commands without consuming settings arguments', t => {
  const dir = fixture(t);
  const readme = join(dir, 'README.en.md');
  const text = readFileSync(readme, 'utf8');
  const command = 'node codex/add-terminal-profile.js "C:\\path\\to\\settings.json"';
  assert.ok(text.includes(command));
  writeFileSync(readme, text.replace(command, command.replace('node codex/', 'node ./codex/')));
  const good = verify(dir);
  assert.equal(good.status, 0, good.stderr);
  writeFileSync(readme, text.replace(command, command.replace('add-terminal-profile.js', 'not-shipped.js')));
  const bad = verify(dir);
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /Missing or incorrectly capitalized asset: codex\/not-shipped\.js/);
});
