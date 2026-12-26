// Add "Hyacine Dusklight" scheme + themed "风堇 Hyacine" profile to Windows Terminal
const fs = require('fs');
const nodePath = require('node:path');
const args = process.argv.slice(2);
if (args.length !== 1 || !args[0].trim() ||
    nodePath.basename(args[0]).toLowerCase() !== 'settings.json') {
  throw new Error('Usage: node add-terminal-profile.js <path/to/settings.json>');
}
const path = nodePath.resolve(args[0]);
const wallpaper = nodePath.resolve(__dirname, '..', 'wallpapers', 'hyacine-static.jpg');
const original = fs.readFileSync(path);
// Retain an existing UTF-8 BOM when serializing; admit exactly one at the start.
const decoded = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(original);
const bom = decoded.startsWith('\uFEFF') ? '\uFEFF' : '';
const s = JSON.parse(decoded.slice(bom.length));
const isObject = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const isList = x => x === undefined || (Array.isArray(x) && x.every(isObject));
if (!isObject(s) || !isList(s.schemes) ||
    (s.profiles !== undefined && (!isObject(s.profiles) || !isList(s.profiles.list)))) {
  throw new Error('Unexpected Windows Terminal settings structure; no changes made.');
}

s.schemes = s.schemes || [];
s.profiles = s.profiles || {};
s.profiles.list = s.profiles.list || [];
const addScheme = !s.schemes.some(x => x.name === 'Hyacine Dusklight');
const profileGuid = '{a7c3f1e9-5b8d-4e2a-b6c1-9d0e4f8a2b31}';
// A user can rename the profile without changing its GUID.
const addProfile = !s.profiles.list.some(x => {
  const guid = typeof x.guid === 'string' ? x.guid.toLowerCase() : '';
  return x.name === '风堇 Hyacine' || guid === profileGuid || guid === profileGuid.slice(1, -1);
});
if (addScheme) {
  s.schemes.push({
    name: 'Hyacine Dusklight',
    background: '#221E42',
    foreground: '#F0E6F6',
    cursorColor: '#FF8FC0',
    selectionBackground: '#5A3A68',
    black: '#14121F',
    red: '#FF6E8E',
    green: '#7FE0B0',
    yellow: '#F5C56A',
    blue: '#82D0EC',
    purple: '#B49AE8',
    cyan: '#8FDCD2',
    white: '#E9E2F5',
    brightBlack: '#6F6690',
    brightRed: '#FF8FB0',
    brightGreen: '#9CEBC6',
    brightYellow: '#FFD98F',
    brightBlue: '#A5D8F5',
    brightPurple: '#C9B2F2',
    brightCyan: '#B0EAE2',
    brightWhite: '#FFFFFF',
  });
}

if (addProfile) {
  s.profiles.list.push({
    name: '风堇 Hyacine',
    guid: profileGuid,
    commandline: '%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
    startingDirectory: '%USERPROFILE%',
    colorScheme: 'Hyacine Dusklight',
    backgroundImage: wallpaper,
    backgroundImageOpacity: 0.16,
    backgroundImageStretchMode: 'uniformToFill',
    useAcrylic: false,
    font: { size: 12 },
  });
}

function createBackup() {
  for (let i = 0; ; i++) {
    const backup = path + '.bak' + (i ? '.' + i : '');
    try {
      fs.copyFileSync(path, backup, fs.constants.COPYFILE_EXCL);
      return backup;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}

if (addScheme || addProfile) {
  const updated = bom + JSON.stringify(s, null, 4);
  const backup = createBackup();
  if (!fs.readFileSync(backup).equals(original) || !fs.readFileSync(path).equals(original)) {
    throw new Error('WT settings changed during backup; settings not updated.');
  }
  console.log('WT settings backup: ' + backup);
  fs.writeFileSync(path, updated);
  console.log('WT settings updated: schemes=' + s.schemes.length + ' profiles=' + s.profiles.list.length);
} else {
  console.log('WT settings unchanged: scheme and profile already present.');
}
