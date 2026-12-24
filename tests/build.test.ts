import { expect, test } from 'bun:test';
import { strToU8, strFromU8, unzipSync, zipSync } from 'fflate';
import { appResources, portableZip } from '../scripts/portable';
import pins from '../scripts/runtimes.json';
import type { Target } from '../scripts/runtimes';
import { dependencies } from '../package.json';

function stableBuild(bun = pins.bun) {
  const root = 'Gnutonium.app/Contents/Resources';
  return new Bun.Archive({
    [`${root}/build.json`]: JSON.stringify({
      electrobunVersion: dependencies.electrobun,
      runtimeVersions: { bun },
    }),
    [`${root}/version.json`]: '{"channel":"stable","updateAuthority":"direct"}',
    [`${root}/app/bun/index.js`]: 'backend',
    [`${root}/app/views/main/index.js`]: 'frontend',
    [`${root}/app/views/main/index.html`]: 'html',
    [`${root}/app/LICENSE`]: 'license',
    [`${root}/uninstall`]: 'host executable',
    'Gnutonium.app/Contents/MacOS/bun': 'host bun',
  });
}

test('portable builds reject incompatible runtimes', async () => {
  await expect(appResources(stableBuild('other'))).rejects.toThrow('runtimes.json');
});

test('portable ZIPs share the app but use the target runtime and launcher layout', async () => {
  const resources = await appResources(stableBuild());
  resources['app/icon.png'] = strToU8('icon');
  for (const os of ['linux', 'macos', 'windows'] as const) {
    for (const arch of ['x64', 'arm64'] as const) {
      const target: Target = `${os}-${arch}`;
      const windows = os === 'windows';
      const mac = os === 'macos';
      const root = mac ? 'Gnutonium.app/Contents' : 'Gnutonium';
      const bin = root + (mac ? '/MacOS' : '/bin');
      const bun = windows ? 'bun.exe' : 'bun';
      const runtime = {
        launcher: windows ? 'launcher.exe' : 'launcher',
        coreLibrary: 'core',
        nativeWrapper: 'native',
        asarLibrary: 'asar',
        bspatch: 'bspatch',
        zigZstd: 'zig-zstd',
        main: 'main.js',
        preloadFull: 'full.js',
        preloadSandboxed: 'sandboxed.js',
      };
      const core = new Bun.Archive({
        'native-devkit.json': JSON.stringify({
          target: { os: windows ? 'win' : os, arch },
          layout: { runtime },
        }),
        ...Object.fromEntries(Object.values(runtime).map((path) => [path, target])),
        'WebView2Loader.dll': 'loader',
      });
      const bunZip = zipSync({
        [pins.targets[target].bun.slice(0, -4) + '/' + bun]: strToU8(target),
      });
      const zip = unzipSync(await portableZip(target, resources, core, bunZip));
      expect(strFromU8(zip[`${bin}/${bun}`])).toBe(target);
      expect(strFromU8(zip[bin + (windows ? '/Gnutonium.exe' : '/launcher')])).toBe(target);
      expect(strFromU8(zip[`${root}/Resources/app/LICENSE`])).toBe('license');
      expect(strFromU8(zip[`${root}/Resources/app/bun/index.js`])).toBe('backend');
      expect(zip[`${root}/Resources/uninstall`]).toBeUndefined();
      expect(
        JSON.parse(strFromU8(zip[`${root}/Resources/version.json`])).updateAuthority,
      ).toBe('none');
      if (windows) expect(zip[`${bin}/WebView2Loader.dll`]).toBeDefined();
      if (mac)
        expect(strFromU8(zip[`${root}/Info.plist`])).toContain('<string>launcher</string>');
    }
  }
});
