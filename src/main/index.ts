import Electrobun, { BrowserView, BrowserWindow, Utils, BuildConfig } from 'electrobun/main';
import { join } from 'node:path';
import type { DesktopRPC } from '../contract';
import { Engine } from './engine';
import { openFolder } from './folders';
import { statusReader } from './metrics';
import { parseLaunch } from './launch';
import { createTray } from './tray';

const dev = (await BuildConfig.get()).channel === 'dev';
const devUrl = process.env.GNUTONIUM_DEV_URL;
const url =
  dev && devUrl && /^http:\/\/127\.0\.0\.1:\d+\/$/.test(devUrl)
    ? devUrl
    : 'views://main/index.html';
const navigationRules = JSON.stringify(['^*', url]);

function monitorWindow(file: string) {
  const read = statusReader(file);
  let monitor: BrowserWindow;
  const rpc = BrowserView.defineRPC<DesktopRPC>({
    handlers: {
      requests: {
        role: () => 'monitor',
        status: read,
        closeMonitor: () => {
          setTimeout(() => monitor.close(), 50);
          return true;
        },
      },
    },
  });
  monitor = new BrowserWindow({
    title: 'Gnutonium · Transfer monitor',
    url,
    navigationRules,
    frame: { x: 155, y: 120, width: 840, height: 590 },
    rpc,
  });
}
async function open() {
  const args =
    dev && process.env.GNUTONIUM_ARGS
      ? JSON.parse(process.env.GNUTONIUM_ARGS)
      : process.argv.slice(2);
  const launch = parseLaunch(
    args,
    process.env.GNUTONIUM_CWD || process.cwd(),
    join(Utils.paths.userData, 'gnutella.json'),
  );
  if (launch.monitor) return monitorWindow(launch.file);

  let timer: ReturnType<typeof setTimeout> | undefined;
  let quitting = false,
    stopped = false;
  let tray: ReturnType<typeof createTray>;
  const engine = new Engine(launch.file, {
    monitorWindow,
    connectionChanged: () => tray?.refresh(),
    openFolder: (path) => openFolder(path, Utils.openPath),
    copy: (text) => Utils.clipboardWriteText(text),
    changed() {
      if (timer || quitting) return;
      timer = setTimeout(() => {
        timer = undefined;
        if (!quitting) rpc.send.changed(null);
      }, 250);
    },
  });
  const rpc = BrowserView.defineRPC<DesktopRPC>({
    handlers: {
      requests: {
        role: () => 'client',
        snapshot: (params) => ({ ...engine.snapshot(params), tray: tray?.preferences }),
        cancel: () => {
          engine.cancelWait();
          return true;
        },
        pick: async (type) => {
          const [path] = await Utils.openFileDialog({
            canChooseDirectory: type === 'directory',
            canChooseFiles: type === 'profile',
            allowsMultipleSelection: false,
            allowedFileTypes: type === 'profile' ? 'json' : '*',
          });
          return path || '';
        },
        act: async (params) => {
          if (params.type === 'trayPreference') {
            await tray.setPreference(params.key, params.enabled);
            return {};
          }
          const reply = await engine.act(params);
          if (reply.quit) setTimeout(() => Utils.quit(), 100);
          return reply;
        },
      },
    },
  });
  await engine.initialize();
  const window = new BrowserWindow({
    title: 'Gnutonium',
    url,
    navigationRules,
    frame: { x: 90, y: 70, width: 1150, height: 760 },
    rpc,
  });
  tray = createTray(window, engine, () => {
    if (!quitting) rpc.send.changed(null);
  });
  window.on('close', () => {
    if (!quitting) Utils.quit();
  });
  Electrobun.events.on('before-quit', (event) => {
    if (stopped) return;
    event.response = { allow: false };
    if (quitting) return;
    quitting = true;
    tray?.dispose();
    void engine
      .shutdown()
      .catch(async (error) => {
        await Utils.showMessageBox({
          type: 'error',
          title: 'Gnutonium',
          message: 'Could not finish saving the desktop profile.',
          detail: String(error),
        });
      })
      .finally(() => {
        stopped = true;
        Utils.quit();
      });
  });
  for (const line of launch.commands) {
    if (quitting) break;
    try {
      const reply = await engine.act({ type: 'command', line });
      if (reply.quit) {
        Utils.quit();
        break;
      }
      console.log(JSON.stringify(reply.output || reply.message || reply.session || 'OK'));
    } catch (error) {
      console.error(JSON.stringify(String(error)));
    }
  }
}
try {
  await open();
} catch (error) {
  await Utils.showMessageBox({
    type: 'error',
    title: 'Gnutonium',
    message: 'Could not open desktop data.',
    detail: String(error),
  });
  process.exit(1);
}
