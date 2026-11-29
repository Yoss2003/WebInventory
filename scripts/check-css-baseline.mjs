import { execFileSync } from 'node:child_process';

const baseBranch = process.env.GITHUB_BASE_REF;
if (!baseBranch) {
  console.log('Style baseline check skipped: this check runs on pull requests.');
  process.exit(0);
}

function readMatches(ref) {
  let output = '';
  try {
    output = execFileSync(
      'git',
      ['grep', '-I', '-n', '-E', '(!important|::ng-deep)', ref, '--', '*.scss', '*.sass', '*.css'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
    );
  } catch (error) {
    if (error.status !== 1) throw error;
    output = error.stdout ?? '';
  }

  return {
    important: (output.match(/!important/g) ?? []).length,
    ngDeep: (output.match(/::ng-deep/g) ?? []).length
  };
}

const baseRef = `origin/${baseBranch}`;
const baseline = readMatches(baseRef);
const current = readMatches('HEAD');

console.log(`CSS baseline (${baseRef}): ${baseline.important} !important, ${baseline.ngDeep} ::ng-deep`);
console.log(`CSS current (HEAD):      ${current.important} !important, ${current.ngDeep} ::ng-deep`);

const errors = [];
if (current.important > baseline.important) {
  errors.push(`!important increased by ${current.important - baseline.important}`);
}
if (current.ngDeep > baseline.ngDeep) {
  errors.push(`::ng-deep increased by ${current.ngDeep - baseline.ngDeep}`);
}

if (errors.length) {
  console.error('CSS baseline check failed: ' + errors.join('; '));
  process.exitCode = 1;
} else {
  console.log('CSS baseline check passed: no increase in !important or ::ng-deep.');
}
