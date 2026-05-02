/**
 * Cursor/agents set CI=true; Expo then refuses prompts → HTTP 500 in Expo Go.
 * Strip CI-like env and use --offline so manifest does not require Expo account prompts.
 */
const { spawn } = require('child_process');

const env = { ...process.env };
const strip = [
  'CI',
  'CONTINUOUS_INTEGRATION',
  'GITHUB_ACTIONS',
  'GITLAB_CI',
  'BUILDKITE',
  'TEAMCITY_VERSION',
  'APPVEYOR',
  'CIRCLECI',
  'TRAVIS',
];
for (const k of strip) delete env[k];

const extra = process.argv.slice(2);
const args = ['expo', 'start'];
if (!extra.includes('--offline')) args.push('--offline');
args.push(...extra);

const child = spawn('npx', args, {
  stdio: 'inherit',
  env,
  shell: true,
});

child.on('exit', (code, signal) => {
  if (signal) process.exit(1);
  process.exit(code == null ? 0 : code);
});
