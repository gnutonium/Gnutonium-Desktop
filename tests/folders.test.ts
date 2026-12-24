import { expect, test } from 'bun:test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openFolder, showLinuxFolder } from '../src/main/folders';

test('the session file manager gets one correctly escaped folder URI', async () => {
  const folder = join(tmpdir(), "shared #1 & 2's 100% (live)");
  const calls: string[][] = [];
  const opened = await showLinuxFolder(folder, 'XFCE', async (program, args) => {
    calls.push([program, ...args]);
  });
  expect(opened).toBeTrue();
  expect(calls).toHaveLength(1);
  expect(calls[0][0]).toBe('gdbus');
  expect(calls[0]).toContain('org.freedesktop.FileManager1.ShowFolders');
  const uris = JSON.parse(calls[0].at(-2)!);
  expect(uris).toHaveLength(1);
  expect(fileURLToPath(uris[0])).toBe(folder);
});

test('XFCE prefers its own file manager launcher when the D-Bus request fails', async () => {
  const calls: string[][] = [];
  const opened = await showLinuxFolder(tmpdir(), 'X-Custom:Xfce', async (program, args) => {
    calls.push([program, ...args]);
    if (program === 'gdbus') throw Error('ServiceUnknown');
  });
  expect(opened).toBeTrue();
  expect(calls[1].slice(0, 3)).toEqual(['exo-open', '--launch', 'FileManager']);
  expect(fileURLToPath(calls[1][3])).toBe(tmpdir());
});

test('missing Linux helpers allow native fallback without invoking XFCE on other desktops', async () => {
  for (const desktop of ['XFCE', 'KDE']) {
    const calls: string[] = [];
    expect(
      await showLinuxFolder(tmpdir(), desktop, async (program) => {
        calls.push(program);
        throw Error('unavailable');
      }),
    ).toBeFalse();
    expect(calls).toEqual(desktop === 'XFCE' ? ['gdbus', 'exo-open'] : ['gdbus']);
  }
});

test('a file is never launched if the configured directory was replaced', async () => {
  await expect(openFolder(import.meta.path, () => true)).rejects.toThrow(
    'Shared folder unavailable',
  );
});
