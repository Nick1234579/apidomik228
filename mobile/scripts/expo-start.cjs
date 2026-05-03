/**
 * Cursor/agents set CI=true; Expo then refuses prompts → HTTP 500 in Expo Go.
 * Strip CI-like env. Use --offline by default so the manifest does not require Expo login.
 *
 * In @expo/cli, --offline already forces host type "lan" (same network as the PC).
 * Do not pass --lan / --host lan together with --offline — CLI throws BAD_ARGS.
 * Passing only --lan without --offline triggers account/auth and fails in non-interactive mode.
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

/** Tunnel / localhost dev needs online Expo services; do not force --offline. */
function needsOnlineExpo(argv) {
  if (argv.includes('--tunnel')) return true;
  if (argv.includes('--localhost')) return true;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--host=')) {
      const v = a.slice('--host='.length);
      if (v === 'tunnel' || v === 'localhost') return true;
    }
    if (a === '--host') {
      const v = argv[i + 1];
      if (v === 'tunnel' || v === 'localhost') return true;
    }
  }
  return false;
}

/** Flags that duplicate "lan" while --offline is used — must be removed before adding --offline. */
function stripRedundantLanFlags(argv) {
  const out = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--lan') continue;
    if (a === '--host=lan') continue;
    if (a === '--host' && argv[i + 1] === 'lan') {
      i++;
      continue;
    }
    out.push(a);
  }
  return out;
}

const raw = process.argv.slice(2);
const online = needsOnlineExpo(raw);
const shouldOffline = !online;

let merged = shouldOffline ? stripRedundantLanFlags(raw) : [...raw];
if (shouldOffline) {
  merged = merged.filter((a) => a !== '--offline');
}

const args = ['expo', 'start'];
if (shouldOffline) args.push('--offline');
args.push(...merged);

// Same as `disableNetwork()` after `--offline`, but set immediately so manifest / code signing
// never calls `tryGetUserAsync()` (CI + no TTY → HTTP 500 + EXPO_TOKEN hint).
if (shouldOffline) {
  env.EXPO_OFFLINE = '1';
}

const child = spawn('npx', args, {
  stdio: 'inherit',
  env,
  shell: true,
});

child.on('exit', (code, signal) => {
  if (signal) process.exit(1);
  process.exit(code == null ? 0 : code);
});
