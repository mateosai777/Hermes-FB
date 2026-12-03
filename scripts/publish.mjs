#!/usr/bin/env node
/**
 * Publishes a new release:
 *   1. bumps the patch version by exactly +1 (3.22.0 -> 3.22.1),
 *   2. rebuilds the frontend,
 *   3. regenerates the OTA manifest from dist/,
 *   4. commits everything,
 *   5. pushes to origin + the legacy mirror repo (so old clients can update).
 *
 * Usage: node scripts/publish.mjs "commit message"
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const message = process.argv[2] || 'chore(release): publish new build';

const run = (cmd, args, options = {}) => {
  console.log(`$ ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { cwd: root, stdio: 'inherit', ...options });
};

const runQuiet = (cmd, args) => {
  try {
    return execFileSync(cmd, args, { cwd: root, encoding: 'utf-8' }).trim();
  } catch {
    return '';
  }
};

// 1. version +1
run('node', ['scripts/bump-version.mjs', 'patch']);
const release = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf-8'));

// 2. build
run('npm', ['run', 'build']);

// 3. manifest from the freshly built dist/
run('npx', [
  'tsx',
  '-e',
  "import { generateOtaManifest } from './server/otaUpdate.service'; generateOtaManifest(process.cwd()).then(m => console.log('manifest', m.version, m.commitHash, m.files.length, 'files'));",
]);

// 4. commit
run('git', ['add', '-A']);
run('git', ['commit', '-m', `${message} (v${release.version})`]);

// 5. push to origin and to the legacy repo used by older installs
run('git', ['push', 'origin', 'main']);

const mirrorUrl = runQuiet('git', ['remote', 'get-url', 'mirror']);
if (!mirrorUrl) {
  run('git', ['remote', 'add', 'mirror', 'https://github.com/mateosai777/Fluent-Buddy.git']);
}
run('git', ['push', 'mirror', 'main', '--force']);

console.log(`\nPublished v${release.version} (build ${release.build}) to origin + mirror.`);
