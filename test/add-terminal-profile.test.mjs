import assert from 'node:assert/strict';
import { constants, readFileSync } from 'node:fs';
import { test } from 'node:test';
import path from 'node:path';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../codex/add-terminal-profile.js', import.meta.url), 'utf8');
const original = '{ "profiles": { "list": [ { "name": "Keep" } ] } }\r\n';

// Only the script itself is read from disk. All settings operations use this in-memory map.
function fixture(initial = original, existing = {}, args = [path.resolve('test-settings', 'settings.json')]) {
  const files = new Map([['', initial], ...Object.entries(existing)]);
  const log = [], writes = [], reads = [];
  const installDir = path.resolve('theme with spaces', 'codex');
  const settingsPath = path.resolve('test-settings', 'settings.json');
  const key = file => file.slice(file.lastIndexOf('settings.json') + 'settings.json'.length);
  const fs = {
    constants,
    readFileSync: file => { reads.push(file); return Buffer.from(files.get(key(file))); },
    copyFileSync(from, to, flags) {
      writes.push(key(to));
      if (files.has(key(to)) && flags === constants.COPYFILE_EXCL) {
        throw Object.assign(new Error('exists'), { code: 'EEXIST' });
      }
      files.set(key(to), files.get(key(from)));
    },
    writeFileSync(file, data) {
      writes.push(key(file));
      files.set(key(file), data);
    },
  };
  const run = () => runInNewContext(source, {
    require(name) {
      if (name === 'node:path') return path;
      assert.equal(name, 'fs'); return fs;
    },
    process: { argv: ['node', 'add-terminal-profile.js', ...args] },
    __dirname: installDir,
    TextDecoder, console: { log: line => log.push(line) },
  });
  return { files, log, writes, reads, fs, run, installDir, settingsPath };
}

test('first edit saves the exact input; a repeat performs no writes', () => {
  const { files, writes, run } = fixture();
  run();
  assert.equal(files.get('.bak'), original);
  const updated = files.get('');
  const { schemes, profiles } = JSON.parse(updated);
  assert.deepEqual(schemes.map(x => x.name), ['Hyacine Dusklight']);
  assert.deepEqual(profiles.list.map(x => x.name), ['Keep', '风堇 Hyacine']);
  writes.length = 0;
  run();
  assert.deepEqual(writes, []);
  assert.equal(files.get(''), updated);
  assert.equal(files.get('.bak'), original);
});

test('invalid JSON and unexpected structures never replace a working backup', () => {
  for (const input of ['{', '[]', '{"profiles":[]}', '{"schemes":[null]}', '{"profiles":{"list":{}}}']) {
    const { files, writes, run } = fixture(input, { '.bak': 'older' });
    assert.throws(run);
    assert.deepEqual(writes, []);
    assert.equal(files.get('.bak'), 'older');
    assert.equal(files.get(''), input);
  }
});

test('an interrupted write retains earlier backups and identifies a full recovery copy', () => {
  const { files, log, fs, run } = fixture(original, { '.bak': 'one', '.bak.1': 'two' });
  fs.writeFileSync = () => { files.set('', '{'); throw new Error('full'); };
  assert.throws(run, /full/);
  assert.equal(files.get('.bak'), 'one');
  assert.equal(files.get('.bak.1'), 'two');
  assert.equal(files.get('.bak.2'), original);
  assert.match(log[0], /settings\.json\.bak\.2$/);
});

test('a failed backup or concurrent edit stops the settings write', () => {
  const failed = fixture();
  failed.fs.copyFileSync = () => { throw new Error('denied'); };
  assert.throws(failed.run, /denied/);
  assert.equal(failed.files.get(''), original);
  const changed = fixture();
  const copy = changed.fs.copyFileSync;
  changed.fs.copyFileSync = (...args) => { copy(...args); changed.files.set('', '{}'); };
  assert.throws(changed.run, /changed during backup/);
  assert.equal(changed.files.get(''), '{}');
  assert.equal(changed.files.get('.bak'), original);
});

test('renaming the profile does not add its GUID again or rewrite settings', () => {
  const first = fixture();
  first.run();
  const settings = JSON.parse(first.files.get(''));
  const profile = settings.profiles.list.at(-1);
  profile.name = 'My terminal';
  profile.font.size = 18;
  const id = profile.guid;
  for (const guid of [id, id.toUpperCase(), id.slice(1, -1)]) {
    profile.guid = guid;
    const input = JSON.stringify(settings);
    const { files, writes, run } = fixture(input);
    run();
    assert.deepEqual(writes, []);
    assert.equal(files.get(''), input);
  }
});

test('a missing scheme is added without duplicating a renamed profile', () => {
  const renamed = { name: 'Custom', guid: '{a7c3f1e9-5b8d-4e2a-b6c1-9d0e4f8a2b31}', hidden: true };
  const input = JSON.stringify({ profiles: { list: [renamed] } });
  const { files, run } = fixture(input);
  run();
  const settings = JSON.parse(files.get(''));
  assert.deepEqual(settings.profiles.list, [renamed]);
  assert.deepEqual(settings.schemes.map(x => x.name), ['Hyacine Dusklight']);
  assert.equal(files.get('.bak'), input);
});

test('other GUIDs still allow insertion and a matching name still prevents it', () => {
  for (const name of ['Other', '风堇 Hyacine']) {
    const other = { name, guid: '{a7c3f1e9-5b8d-4e2a-b6c1-9d0e4f8a2b32}' };
    const { files, run } = fixture(JSON.stringify({ profiles: { list: [other] } }));
    run();
    const list = JSON.parse(files.get('')).profiles.list;
    assert.deepEqual(list[0], other);
    assert.equal(list.length, name === 'Other' ? 2 : 1);
  }
});

test('a single UTF-8 BOM is preserved in the updated settings and exact backup', () => {
  const input = '\uFEFF' + original;
  const { files, writes, run } = fixture(input, { '.bak': 'older backup' });
  run();
  assert.equal(files.get('.bak'), 'older backup');
  assert.equal(files.get('.bak.1'), input);
  const updated = files.get('');
  assert.ok(updated.startsWith('\uFEFF{'));
  const { schemes, profiles } = JSON.parse(updated.slice(1));
  assert.deepEqual(schemes.map(x => x.name), ['Hyacine Dusklight']);
  assert.deepEqual(profiles.list.map(x => x.name), ['Keep', '风堇 Hyacine']);

  // A subsequent run must leave the BOM and all bytes in place.
  writes.length = 0;
  run();
  assert.deepEqual(writes, []);
  assert.equal(files.get(''), updated);
  assert.equal(files.get('.bak.1'), input);
});

test('a renamed GUID is still a no-op in BOM-prefixed settings', () => {
  const first = fixture();
  first.run();
  const settings = JSON.parse(first.files.get(''));
  settings.profiles.list.at(-1).name = 'Another fixture name';
  const input = '\uFEFF' + JSON.stringify(settings);
  const { files, writes, run } = fixture(input);
  run();
  assert.deepEqual(writes, []);
  assert.equal(files.get(''), input);
});

test('double BOM, BOM-only, and malformed UTF-8 still fail without writing', () => {
  const invalid = Buffer.concat([Buffer.from('\uFEFF{"value":"'), Buffer.from([0xc3, 0x28]), Buffer.from('"}')]);
  for (const input of ['\uFEFF\uFEFF{}', '\uFEFF', invalid]) {
    const { files, writes, run } = fixture(input, { '.bak': 'older backup' });
    assert.throws(run);
    assert.deepEqual(writes, []);
    assert.equal(files.get('.bak'), 'older backup');
    assert.equal(files.get(''), input);
  }
});

test('requires exactly one explicit settings.json path before any reads or writes', () => {
  for (const args of [[], [''], ['other.json'], ['settings.json', 'extra']]) {
    const { run, reads, writes } = fixture(original, {}, args);
    assert.throws(run, /Usage:/);
    assert.deepEqual(reads, []);
    assert.deepEqual(writes, []);
  }
});

test('reads only the explicit settings path and resolves wallpaper from installation directory', () => {
  const { files, reads, run, installDir, settingsPath } = fixture();
  run();
  assert.equal(reads[0], settingsPath);
  assert.equal(JSON.parse(files.get('')).profiles.list.at(-1).backgroundImage,
    path.resolve(installDir, '..', 'wallpapers', 'hyacine-static.jpg'));
});
