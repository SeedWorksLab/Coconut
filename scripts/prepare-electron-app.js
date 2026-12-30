const fs = require('node:fs');
const path = require('node:path');
const DESKTOP_DEPENDENCIES = ['electron-updater'];

// The web export already contains the renderer's dependencies. Only the updater
// runs in Node; including the mobile dependency tree also ships native build caches.
function prepareElectronApp(root, destination) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const dependencies = Object.fromEntries(DESKTOP_DEPENDENCIES.map((name) => {
    if (!manifest.dependencies[name]) throw new Error(`Missing desktop runtime dependency: ${name}`);
    return [name, manifest.dependencies[name]];
  }));
  fs.mkdirSync(destination, { recursive: true });
  for (const name of ['electron', 'dist']) {
    fs.cpSync(path.join(root, name), path.join(destination, name), { recursive: true });
  }
  fs.writeFileSync(path.join(destination, 'package.json'), JSON.stringify({
    name: manifest.name,
    version: manifest.version,
    private: true,
    main: 'electron/main.js',
    dependencies,
  }, null, 2));
  const visited = new Set();
  function copyDependency(name, from) {
    const packageFile = require.resolve(`${name}/package.json`, { paths: [from] });
    const source = path.dirname(packageFile);
    if (visited.has(source)) return;
    visited.add(source);
    const relative = path.relative(path.join(root, 'node_modules'), source);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      throw new Error(`Desktop dependency is outside the app's node_modules: ${source}`);
    }
    const target = path.join(destination, 'node_modules', relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.cpSync(source, target, {
      recursive: true,
      filter: (entry) => entry !== path.join(source, 'node_modules'),
    });
    const pkg = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
    for (const child of Object.keys(pkg.dependencies || {})) copyDependency(child, source);
  }
  for (const name of Object.keys(dependencies)) copyDependency(name, root);
}

module.exports = { prepareElectronApp, DESKTOP_DEPENDENCIES };
