import { createHash } from 'node:crypto';
import { rename } from 'node:fs/promises';
import pins from './runtimes.json';

export type Target = keyof typeof pins.targets;

async function download(url: string, digest: string) {
  const path = `output/runtimes/${digest}`;
  const cache = Bun.file(path);
  const matches = (data: Uint8Array) =>
    createHash('sha256').update(data).digest('hex') === digest;
  if (await cache.exists()) {
    const data = await cache.bytes();
    if (matches(data)) return data;
  }

  console.log(`Downloading ${url}`);
  const response = await fetch(url);
  if (!response.ok) throw Error(`${url} returned HTTP ${response.status}`);
  const data = await response.bytes();
  if (!matches(data)) throw Error(`SHA-256 mismatch for ${url}`);
  const temp = `${path}.${process.pid}.tmp`;
  await Bun.write(temp, data);
  await rename(temp, path);
  return data;
}

export function runtimeArchives(target: Target) {
  const { core, coreSha256, bun, bunSha256 } = pins.targets[target];
  return Promise.all([
    download(
      `https://github.com/blackboardsh/electrobun/releases/download/v${pins.electrobun}/${core}`,
      coreSha256,
    ),
    download(
      `https://github.com/oven-sh/bun/releases/download/bun-v${pins.bun}/${bun}`,
      bunSha256,
    ),
  ]);
}
