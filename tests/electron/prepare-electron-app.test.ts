import fs from 'node:fs';
import path from 'node:path';

const { prepareElectronApp } = require('../../scripts/prepare-electron-app');

test('stages only desktop code and the updater runtime dependency closure', () => {
  const fixture = fs.mkdtempSync('/tmp/opencode/coconut-packaging-');
  const root = path.join(fixture, 'source');
  const destination = path.join(fixture, 'desktop');
  const write = (name: string, value: string) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  };
  try {
    write('package.json', JSON.stringify({
      name: 'coconut', version: '1.0.0', dependencies: { 'electron-updater': '1.0.0', expo: '1.0.0' },
    }));
    write('electron/main.js', '// main');
    write('dist/index.html', '<html></html>');
    write('node_modules/electron-updater/package.json', JSON.stringify({
      name: 'electron-updater', dependencies: { runtime: '1.0.0' },
    }));
    write('node_modules/runtime/package.json', JSON.stringify({ name: 'runtime' }));
    write('node_modules/runtime/index.js', 'module.exports = true');
    write('node_modules/expo/android/build/large.so', 'must never ship');
    write('node_modules/electron-updater/node_modules/unused/android/build/large.so', 'must never ship');
    prepareElectronApp(root, destination);
    const pkg = JSON.parse(fs.readFileSync(path.join(destination, 'package.json'), 'utf8'));
    expect(pkg.dependencies).toEqual({ 'electron-updater': '1.0.0' });
    expect(pkg.main).toBe('electron/main.js');
    expect(fs.existsSync(path.join(destination, 'dist/index.html'))).toBe(true);
    expect(fs.existsSync(path.join(destination, 'node_modules/runtime/index.js'))).toBe(true);
    expect(fs.existsSync(path.join(destination, 'node_modules/expo'))).toBe(false);
    expect(fs.existsSync(path.join(destination, 'node_modules/electron-updater/node_modules/unused'))).toBe(false);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});
