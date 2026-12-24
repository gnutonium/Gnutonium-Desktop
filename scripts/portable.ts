import { strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { rename } from 'node:fs/promises';
import config from '../electrobun.config';
import pins from './runtimes.json';
import { runtimeArchives, type Target } from './runtimes';

const { name, identifier, version } = config.app;
type Files = Record<string, Uint8Array>;

export async function appResources(archive: Bun.Archive) {
  const entries = await archive.files([
    '**/Resources/app/**',
    '**/Resources/build.json',
    '**/Resources/version.json',
  ]);
  const files: Files = {};
  for (const [path, file] of entries) {
    const key = path.slice(path.indexOf('Resources/') + 'Resources/'.length);
    if (key === 'app/icon.png') continue;
    if (key === 'build.json' || key === 'version.json') {
      const metadata = JSON.parse(await file.text());
      if (
        key === 'build.json' &&
        (metadata.electrobunVersion !== pins.electrobun ||
          metadata.runtimeVersions?.bun !== pins.bun)
      ) {
        throw Error(
          'Refresh scripts/runtimes.json to match the Electrobun and Bun versions in the native build.',
        );
      }
      metadata.updateAuthority = 'none';
      files[key] = strToU8(JSON.stringify(metadata));
    } else {
      files[key] = await file.bytes();
    }
  }
  for (const key of [
    'build.json',
    'version.json',
    'app/bun/index.js',
    'app/views/main/index.js',
    'app/views/main/index.html',
  ]) {
    if (!files[key]) throw Error(`Missing ${key} in the native build`);
  }
  return files;
}

function macBundle(icon: Uint8Array): Files {
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>${name}</string>
  <key>CFBundleIdentifier</key><string>${identifier}</string>
  <key>CFBundleVersion</key><string>${version}</string>
  <key>CFBundleShortVersionString</key><string>${version}</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleExecutable</key><string>launcher</string>
  <key>CFBundleIconFile</key><string>appIcon.icns</string>
  <key>NSHighResolutionCapable</key><true/>
</dict></plist>`;
  const header = Buffer.alloc(16);
  header.write('icns');
  header.writeUInt32BE(icon.length + 16, 4);
  header.write('ic09', 8);
  header.writeUInt32BE(icon.length + 8, 12);
  return {
    'Info.plist': strToU8(plist),
    'Resources/appIcon.icns': Buffer.concat([header, icon]),
  };
}

export async function portableZip(
  target: Target,
  resources: Files,
  core: Bun.Archive,
  bun: Uint8Array,
) {
  const [os, arch] = target.split('-');
  const mac = os === 'macos';
  const win = os === 'windows';
  const root = mac ? `${name}.app/Contents` : name;
  const bin = mac ? 'MacOS' : 'bin';
  const entries = await core.files('*');
  function required(path: string) {
    const entry = entries.get(path);
    if (!entry) throw Error(`Missing ${path} in Electrobun core for ${target}`);
    return entry;
  }
  const manifest = await required('native-devkit.json').json();
  if (manifest.target.os !== (win ? 'win' : os) || manifest.target.arch !== arch) {
    throw Error(`Wrong Electrobun runtime for ${target}`);
  }
  const runtime = manifest.layout.runtime;
  const files: Zippable = {};
  function executable(path: string, data: Uint8Array) {
    if (!data?.length) throw Error(`Missing ${path} for ${target}`);
    files[`${root}/${bin}/${path}`] = [data, { os: 3, attrs: 0o100755 << 16 }];
  }
  for (const [path, data] of Object.entries(resources))
    files[`${root}/Resources/${path}`] = data;
  if (mac) {
    for (const [path, data] of Object.entries(macBundle(resources['app/icon.png'])))
      files[`${root}/${path}`] = data;
  } else {
    files[`${root}/Resources/appIcon.png`] = resources['app/icon.png'];
  }
  for (const path of [runtime.main, runtime.preloadFull, runtime.preloadSandboxed]) {
    files[`${root}/Resources/${path}`] = await required(path).bytes();
  }
  const binaries = [
    runtime.launcher,
    runtime.coreLibrary,
    runtime.nativeWrapper,
    runtime.asarLibrary,
    runtime.bspatch,
    runtime.zigZstd,
  ];
  if (win) binaries.push('WebView2Loader.dll');
  for (const path of binaries) {
    const filename = win && path === runtime.launcher ? `${name}.exe` : path;
    executable(filename, await required(path).bytes());
  }
  const bunName = win ? 'bun.exe' : 'bun';
  executable(
    bunName,
    unzipSync(bun)[pins.targets[target].bun.replace(/\.zip$/, '/') + bunName],
  );
  return zipSync(files, { level: 1, os: 3, attrs: 0o100644 << 16 });
}

export async function buildPortable(host: string) {
  const platform = host === 'windows' ? 'win' : host;
  const update = await Bun.file(
    `artifacts/stable-${platform}-${process.arch}-update.json`,
  ).json();
  const compressed = await Bun.file(`artifacts/${update.artifact.file}`).bytes();
  const resources = await appResources(new Bun.Archive(Bun.zstdDecompressSync(compressed)));
  resources['app/icon.png'] = await Bun.file(config.build.linux.icon).bytes();
  for (const target of Object.keys(pins.targets) as Target[]) {
    const output = `artifacts/${target}-${name}.zip`;
    console.log(`Packaging ${output}`);
    const [core, bun] = await runtimeArchives(target);
    const temp = `output/${target}-${process.pid}.zip`;
    await Bun.write(temp, await portableZip(target, resources, new Bun.Archive(core), bun));
    await rename(temp, output);
  }
}
