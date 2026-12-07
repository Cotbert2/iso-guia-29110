const { execFileSync } = require('node:child_process');
const { readFileSync, writeFileSync } = require('node:fs');

const versionFiles = ['frontend/VERSION', 'backend/VERSION'];
const versionPattern = /^(v[0-9]+\.[0-9]+\.[0-9]+)(?:\.([0-9]+))?$/;

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function readGitVersion(reference) {
  try {
    git('rev-parse', '--verify', '--quiet', reference);
  } catch (error) {
    if (error.status === 1) return undefined;
    throw error;
  }
  return git('show', reference);
}

function parseVersion(contents, filename) {
  const match = versionPattern.exec(contents.trim());
  if (!match) {
    throw new Error(`${filename}: usa vX.Y.Z o vX.Y.Z.N.`);
  }
  return { prefix: match[1], counter: BigInt(match[2] ?? '0') };
}

function planIncrement(filename) {
  const working = readFileSync(filename, 'utf8');
  const staged = readGitVersion(`:${filename}`);
  const committed = readGitVersion(`HEAD:${filename}`);
  if ((staged === undefined && committed !== undefined) ||
      (staged !== undefined && staged !== working)) {
    throw new Error(`${filename}: agrega los cambios manuales al índice antes del commit.`);
  }

  const current = parseVersion(staged ?? working, filename);
  // Use HEAD for the counter so retrying an interrupted commit keeps the same number.
  const previous = committed === undefined ? 0n : parseVersion(committed, filename).counter;
  return { filename, contents: `${current.prefix}.${previous + 1n}\n` };
}

try {
  const changes = versionFiles.map(planIncrement);
  for (const { filename, contents } of changes) {
    writeFileSync(filename, contents);
  }
  git('add', '--', ...versionFiles);
} catch (error) {
  console.error(`VERSION: ${error.message}`);
  process.exitCode = 1;
}
