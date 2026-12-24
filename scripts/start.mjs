import { spawn } from 'node:child_process';
const child = spawn(process.execPath, ['node_modules/electrobun/bin/electrobun.cjs', 'dev'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    GNUTONIUM_ARGS: JSON.stringify(process.argv.slice(2)),
    GNUTONIUM_CWD: process.cwd(),
  },
});
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => child.kill(sig));
child.on('exit', (code) => {
  process.exitCode = code ?? 0;
});
