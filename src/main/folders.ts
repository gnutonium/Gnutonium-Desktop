import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const execute = promisify(execFile);
type Launch = (program: string, args: string[]) => Promise<unknown>;

export async function showLinuxFolder(
  folder: string,
  desktop = process.env.XDG_CURRENT_DESKTOP ?? '',
  launch: Launch = (program, args) => execute(program, args, { timeout: 7000 }),
) {
  const uri = pathToFileURL(folder).href;
  try {
    await launch('gdbus', [
      'call',
      '--session',
      '--timeout',
      '5',
      '--dest',
      'org.freedesktop.FileManager1',
      '--object-path',
      '/org/freedesktop/FileManager1',
      '--method',
      'org.freedesktop.FileManager1.ShowFolders',
      JSON.stringify([uri]),
      '',
    ]);
    return true;
  } catch {
    if (!desktop.toLowerCase().split(':').includes('xfce')) return false;
  }
  try {
    await launch('exo-open', ['--launch', 'FileManager', uri]);
    return true;
  } catch {
    return false;
  }
}

export async function openFolder(folder: string, nativeOpen: (path: string) => boolean) {
  const info = await stat(folder).catch(() => undefined);
  if (!info?.isDirectory()) throw Error('Shared folder unavailable: ' + folder);
  if (process.platform === 'linux' && (await showLinuxFolder(folder))) return;
  if (!nativeOpen(folder)) throw Error('Could not open the shared folder: ' + folder);
}
