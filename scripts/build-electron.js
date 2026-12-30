#!/usr/bin/env node
const { execSync, execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const { prepareElectronApp } = require('./prepare-electron-app');

const root = path.join(__dirname, '..');
process.chdir(root);

function run(cmd) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { stdio: 'inherit' });
}

// Build web export
run('npm run export:web');

fs.mkdirSync(path.join(root, 'build'), { recursive: true });
const staging = fs.mkdtempSync(path.join(root, 'build', 'electron-app-'));
try {
  prepareElectronApp(root, staging);
  execFileSync('npx', ['electron-builder', '--linux', '--publish', 'never',
    `--config.directories.app=${staging}`], {
    stdio: 'inherit',
  });
} finally {
  fs.rmSync(staging, { recursive: true, force: true });
}
