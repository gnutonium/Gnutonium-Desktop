import type { ElectrobunConfig } from 'electrobun';
import { version } from './package.json';

export default {
  app: { name: 'Gnutonium', identifier: 'org.gnutonium.desktop', version },
  build: {
    mainProcess: 'bun',
    watch: ['src/main', 'src/contract.ts', 'src/commands.ts', 'src/format.ts'],
    watchIgnore: [
      'output/**',
      '.hutch/**',
      ...(process.env.GNUTONIUM_DEV_URL ? ['src/view/**'] : []),
    ],
    mac: { icons: 'output/icon.iconset', codesign: false, notarize: false },
    win: { icon: 'output/icon.iconset/icon_256x256.png' },
    linux: { icon: 'output/icon.iconset/icon_512x512.png' },
    bun: { entrypoint: 'src/main/index.ts' },
    views: { main: { entrypoint: 'src/view/index.tsx' } },
    copy: {
      'output/tray-offline.png': 'views/main/tray-offline.png',
      'output/tray-connecting.png': 'views/main/tray-connecting.png',
      'output/tray-online.png': 'views/main/tray-online.png',
      'output/brand.png': 'views/main/brand.png',
      'src/view/index.html': 'views/main/index.html',
      'src/view/styles.css': 'views/main/styles.css',
      'src/view/controls.css': 'views/main/controls.css',
      'src/view/terminal.css': 'views/main/terminal.css',
      'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2':
        'views/main/inter.woff2',
      'node_modules/@fontsource-variable/inter/LICENSE': 'views/main/inter-license.txt',
      LICENSE: 'LICENSE',
    },
  },
  runtime: { rpcTransport: 'native' },
} satisfies ElectrobunConfig;
