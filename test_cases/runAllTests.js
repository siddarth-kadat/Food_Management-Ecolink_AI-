const { spawnSync } = require('child_process');
const path = require('path');

const result = spawnSync('npx', ['jest', '--runInBand', '--verbose'], {
  cwd: __dirname,
  stdio: 'inherit',
  shell: true,
});

process.exit(result.status ?? 1);
