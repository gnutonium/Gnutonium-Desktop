import { $ } from 'bun';
import { buildPortable } from './portable';

const os = { darwin: 'macos', win32: 'windows', linux: 'linux' }[process.platform as string];
const target = process.argv[2];
if (!os) throw Error(`Unsupported build host: ${process.platform}`);
if (target && target !== 'host' && target !== os)
  throw Error(
    `Run this installer build on ${target}, or run bun run build for all portable ZIPs.`,
  );

await $`bun run sdk`;
await $`bun run icons`;
await $`electrobun build --env=stable`;
if (!target) await buildPortable(os);
