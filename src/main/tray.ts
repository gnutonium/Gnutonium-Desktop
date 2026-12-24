import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Tray, Utils, type BrowserWindow } from 'electrobun/main';
import type { TrayPreferences } from '../contract';
import type { Engine } from './engine';
import { downloadTargets, trayImage, trayMenu } from './tray-menu';

const execute = promisify(execFile);

async function hasHost() {
  if (process.platform !== 'linux') return true;
  try {
    const { stdout } = await execute(
      'gdbus',
      [
        'call',
        '--session',
        '--dest',
        'org.kde.StatusNotifierWatcher',
        '--object-path',
        '/StatusNotifierWatcher',
        '--method',
        'org.freedesktop.DBus.Properties.Get',
        'org.kde.StatusNotifierWatcher',
        'IsStatusNotifierHostRegistered',
      ],
      { timeout: 2000 },
    );
    return stdout.includes('<true>');
  } catch {
    return false;
  }
}

export function createTray(window: BrowserWindow, engine: Engine, changed: () => void) {
  const settings = join(Utils.paths.userData, 'tray.json');
  let icon: Tray | undefined;
  let preferences: TrayPreferences;
  let state: 'visible' | 'hiding' | 'hidden' = 'visible';
  let minimizeCheck: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let lastMenu = '';
  let timer: ReturnType<typeof setInterval> | undefined;
  let recovery: ReturnType<typeof setInterval> | undefined;

  function show() {
    clearTimeout(minimizeCheck);
    clearInterval(recovery);
    state = 'visible';
    if (disposed) return;
    if (window.isMinimized()) window.unminimize();
    window.show();
    changed();
  }

  async function hide(reason: 'minimize' | 'close') {
    if (disposed || state === 'hidden' || !icon?.visible) return;
    state = 'hiding';
    const available = await hasHost();
    if (disposed || state !== 'hiding') return;
    state = 'visible';
    if (!available) {
      disable();
      return;
    }
    if (reason === 'minimize' && (!preferences.minimizeToTray || !window.isMinimized()))
      return;
    window.hide();
    state = 'hidden';
    if (process.platform === 'linux') {
      recovery = setInterval(async () => {
        if (!(await hasHost()) && state === 'hidden') disable();
      }, 15000);
    }
  }

  function checkMinimized() {
    if (!disposed && state === 'visible' && preferences.minimizeToTray && window.isMinimized())
      void hide('minimize').catch(report);
  }

  function update() {
    if (!icon || disposed) return;
    const status = engine.transferStatus();
    const image = trayImage(status);
    if (image !== icon.image) icon.setImage(image);
    const menu = trayMenu(status);
    const key = JSON.stringify(menu);
    if (key === lastMenu) return;
    icon.setMenu(menu);
    lastMenu = key;
  }

  function refresh() {
    try {
      checkMinimized();
      update();
    } catch (error) {
      console.warn('Tray update failed', error);
      disable();
    }
  }

  async function handle(action: string) {
    if (disposed) return;
    if (action === 'show' || action === '') return show();
    if (action === 'quit') return Utils.quit();
    if (action === 'start' || action === 'stop') await engine.act({ type: action });
    else if (action === 'pause' || action === 'resume') {
      const ids = downloadTargets(engine.transferStatus().jobs, action);
      if (!ids.length) return;
      const reply = await engine.act({ type: 'batch', kind: action, ids });
      if (reply.failed?.length) throw Error(reply.message);
    } else return;
    if (!disposed) {
      update();
      changed();
    }
  }

  function report(error: unknown) {
    if (disposed) return;
    show();
    void Utils.showMessageBox({
      type: 'error',
      title: 'Gnutonium',
      message: 'Tray action failed',
      detail: String(error),
    });
  }

  function dispose() {
    disposed = true;
    clearTimeout(minimizeCheck);
    clearInterval(timer);
    clearInterval(recovery);
    const previous = icon;
    icon = undefined;
    try {
      previous?.remove();
    } catch (error) {
      console.warn('Tray cleanup failed', error);
    }
  }

  function disable() {
    if (disposed) return;
    if (state === 'hidden' || !window.isVisible()) show();
    dispose();
    changed();
  }

  async function initialize() {
    if (!(await hasHost())) return;
    const saved = await Bun.file(settings)
      .json()
      .catch(() => null);
    preferences = {
      closeToTray: saved?.closeToTray !== false,
      minimizeToTray: saved?.minimizeToTray !== false,
    };
    if (disposed) return;
    icon = new Tray({ image: trayImage(engine.transferStatus()), template: false });
    if (!icon.visible) {
      icon = undefined;
      return;
    }
    icon.on('tray-clicked', (event) => {
      const { action } = (event as { data: { action: string } }).data;
      void handle(action).catch(report);
    });
    update();
    window.on('blur', () => {
      clearTimeout(minimizeCheck);
      minimizeCheck = setTimeout(checkMinimized, 150);
    });
    timer = setInterval(refresh, 3000);
    window.on('will-close', (event) => {
      if (!preferences.closeToTray || disposed || !icon?.visible) return;
      (event as { response: { allow: boolean } }).response = { allow: false };
      void hide('close').catch(report);
    });
    changed();
  }
  void initialize().catch((error) => {
    console.warn('System tray unavailable', error);
    dispose();
  });
  return {
    get preferences() {
      return icon?.visible ? preferences : undefined;
    },
    async setPreference(key: keyof TrayPreferences, enabled: boolean) {
      if (!icon?.visible) throw Error('System tray unavailable.');
      const next = { ...preferences, [key]: enabled };
      await Bun.write(settings, JSON.stringify(next));
      preferences = next;
    },
    refresh,
    dispose,
  };
}
