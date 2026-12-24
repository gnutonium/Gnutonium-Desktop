<p align="center">
  <img src="docs/logo.png" alt="Gnutonium" width="360" />
</p>

# Gnutonium Desktop

Search Gnutella, browse peers’ shared files, and manage downloads on Linux, macOS, and Windows. The app runs the published [Gnutonium package](https://www.npmjs.com/package/gnutonium) in a Bun process and displays the results in a React webview.

![Gnutonium Desktop search window showing known peers, library size and file type filters](docs/screenshot.png)

## Run locally

Use Node.js 24 or newer and Bun 1.4.5. The first build downloads the pinned Electrobun SDK and build tools. On Linux install GTK 3 and WebKitGTK 4.1 (on Ubuntu, `libwebkit2gtk-4.1-0`). Windows uses WebView2. On macOS use macOS 14+ with Xcode Command Line Tools.

```sh
bun install --frozen-lockfile
bun run dev
```

- `bun run dev` runs Vite on loopback and opens the native application. Edit React components or CSS in `src/view/` for hot updates. React Fast Refresh preserves compatible component state. Edits to `src/main/`, `src/commands.ts` or `src/contract.ts` restart the app and reset live connections. Stop the watcher with Ctrl+C.
- `bun start` runs the native app using locally bundled UI assets without the Vite server.
- `bun run sdk` prepares the TypeScript SDK for editors after a clean install.

## First connection

The application starts offline. **Library → Open folder** shows the dedicated downloads directory. All files in that folder, including finished downloads, are offered to peers while the node is running. Leave unrelated files outside it. Use **Settings** to review the listening port, TLS, queue size and verification.

Select **Connect** to start discovery. Once a peer connects, enter keywords or paste a magnet URI. A magnet starts a search by SHA1 or text. Select a result's download arrow to start a transfer. Ctrl+K or Cmd+K focuses search. Select **Network** to connect to a specific peer, browse a peer or manage blocked addresses.

Disconnecting ends the current search sessions. Downloads and preferences persist in the desktop profile under Electrobun's app-specific user data directory. Development and stable releases use separate profiles. The default profile is independent of the CLI working directory.

## Search and transfers

- **Search** keeps each query and host browse in the sidebar. Use **All results** to see them together or **Manage searches** to combine or clear a subset. The filters include active, complete and failed searches.
- **Network** accepts a peer address such as `127.0.0.1:6346`. **Browse host** can request its library without an existing connection.
- **Details** opens from the info button or a double-click. Results include source, hashes, metadata and routing. Downloads show paths, errors, sources, retries and cooldowns. **Download as…** lets you choose a folder and unused file name. The desktop app refuses an existing destination.
- Select rows with checkboxes, Shift for a range, Ctrl or Cmd to toggle, or Ctrl+A or Cmd+A to select visible rows. Right-click for actions. Copy multiple magnets, queue files or pause, resume and remove transfers together. Use the status filter to work on one state. **Clear completed** only removes completed entries that match the current filters. Removing a job deletes its unfinished file and keeps completed files.
- **Downloads → Monitor** opens a read-only window for that profile. It reads the queue, share index and partial file sizes every second. Speeds and ETAs are estimates. Use arrows, j/k, Page Up/Down or Home/End to scroll, and q to close. Closing the main client also closes its monitor windows.

## System tray

The tray icon’s orbits and dots are **gray** when offline, **amber** while connecting or looking for peers, and **green** when connected to at least one peer.

When a tray is available, the main window’s **Minimize** and **Close** controls both hide Gnutonium by default. Downloads and sharing continue in the background. Select **Show Gnutonium** in the tray menu to restore the window or **Quit Gnutonium** to exit. The menu also shows peer and active transfer counts, download speed and controls for connections and downloads.

**Settings → General → System tray** lets you turn off either behavior independently. Changes take effect immediately. With both off, Minimize uses the taskbar or Dock and Close quits. Linux requires an AppIndicator host and `gdbus`. Without a tray the standard window controls behave normally. If the Linux tray disappears while the app is hidden, Gnutonium restores the window.

## Settings and diagnostics

**Settings → General** shows the configuration path, identity, profile switcher and **Save now** action. Open only trusted profiles. Close any CLI writer first. Desktop locks its profile and data directories against other desktop writers. A separate read-only monitor can follow either client.

**Settings → Network → Routing** defaults to **Auto**. You start as a leaf. Gnutonium can switch to ultrapeer when your connection is stable, other peers can reach you and your computer has enough memory. Choose **Leaf** to avoid relaying searches or **Ultrapeer** to relay them and accept leaf clients. Leave the ultrapeer connection limit blank to follow the current role (3 as a leaf, 40 as an ultrapeer). While connected, **Network** and the `status` command show your role, inbound reachability and why Auto chose that role.

Disconnect before switching profiles or changing network addresses, ports, network mode, connection limits, TTL or folders. Changing folders leaves existing files in place. Changing the data directory switches queues. **Transfers** covers concurrency, per-host limits, retry delay, retry limit, idle timeout and verification.

**Settings → Discovery → Add cache** saves a new HTTP or HTTPS GWebCache URL, even while connected. The entry starts as a candidate for future discovery. Disconnect to edit the list in bulk, then select **Save list**. Saving an empty list restores the bundled defaults.

**Activity** defaults to a summary. Select **Full traffic** for protocol messages, handshakes and incoming searches, **Downloads** for transfer events, or **Off** to stop recording. Freeze the display to inspect an event. The latest 500 entries stay in memory. Set ignored event names and tags such as `RX:QUERY` under **General**. This hides future matching entries in Activity and Commands. Existing entries and network behavior are unchanged.

## Keyboard and automation

Open **Commands** with Ctrl+Shift+P or Cmd+Shift+P. Type `help` for the command list. This prompt runs Gnutonium commands only. The transcript and history stay in memory when you close the panel and reset on a profile switch or restart.

![Gnutonium command terminal showing status, peers and downloads](docs/commands.png)

- Enter runs the prompt. Shift+Enter adds a line. Up and Down recall earlier commands and restore an unfinished draft.
- Tab cycles through matching commands and targets. Shift+Tab steps back through the matches.
- Ctrl+C interrupts a wait and skips pending commands. Ctrl+U clears text before the cursor. Ctrl+L clears the transcript. The `clear` command discards search results.
- Use `monitor all` to stream live events and `monitor off` to stop recording. The monitor mode is shared with **Activity**.
- A failed command leaves the following lines in the queue. Closing the panel stops the queue. Use `quit` to exit the app.

Commands use result numbers, search handles like `q2`, full search IDs, download handles like `d3`, lists, ascending ranges and status names. For example, `results q1,q3`, `info 1-3`, `magnet 2,5`, `pause active` and `resume failed`. Bare `clear` clears searches. Use an explicit domain for `clear searches all` or `clear downloads complete`.

Use the source launcher from the project directory for profile paths, startup commands and read-only status mode. Packaged launchers may ignore these arguments.

```sh
bun start --config ./gnutella.json --exec 'status' --exec 'sleep .5' --exec 'save' --exec 'quit'
bun start status --config ./gnutella.json
bun run cli --version
```

The first command creates a profile if needed. The status window requires an existing profile. Desktop launches offline even with startup commands. To connect, include `--exec 'start'` before network commands. Startup commands run without interactive confirmation. Use `bun run cli` with the original package's arguments for terminal-only use.

## Build

Run `bun run build` on Linux, macOS or Windows to create **six portable ZIPs** in `artifacts/` plus the native installer for the current machine. Stop the development watcher first to release Electrobun's project lock.

Each portable ZIP is named `<platform>-<arch>-Gnutonium.zip`. Choose `x64` or `arm64`, extract the entire ZIP and launch the app as shown below. The system webview requirements in [Run locally](#run-locally) still apply. Bun is bundled.

| Platform | Open after extraction         | Native build command    | Installer    |
| -------- | ----------------------------- | ----------------------- | ------------ |
| Linux    | `Gnutonium/bin/launcher`      | `bun run build:linux`   | Setup tar.gz |
| macOS    | `Gnutonium.app`               | `bun run build:macos`   | DMG          |
| Windows  | `Gnutonium/bin/Gnutonium.exe` | `bun run build:windows` | Setup.zip    |

For the Windows installer, extract the entire `*-Setup.zip` archive and run `Gnutonium-Setup.exe` from the extracted folder. Keep the hidden installer payload next to the executable. The separate `windows-<arch>-Gnutonium.zip` archive runs without installation.

The first full build downloads about 370 MiB of Bun and Electrobun runtimes from their GitHub releases. Subsequent builds reuse `output/runtimes/` and verify the SHA-256 checksums in `scripts/runtimes.json`. The ZIPs use the same bundled application code with each target's native launcher, libraries and Bun executable. Automatic updates are disabled in these archives.

Use `bun run build:host` to skip the ZIPs and build only the native installer and its supporting files. The platform-specific commands above do the same and check that the host OS matches. Electrobun requires a matching OS for each native installer.

## Binary releases

[Desktop builds](.github/workflows/build.yml) tests the app and builds a native installer on each of three runners. Pushes and manual runs also build all six portable ZIPs on Linux. You can download the build artifacts from the workflow run.

To prepare a release, check the version in `package.json` on `main`. In **Actions → Desktop builds → Run workflow**, select `main` and check **Create a draft release from main**. Once all three builds pass, the workflow verifies the ZIPs and attaches them, the three installers, and `SHA256SUMS` to a draft for `v<version>`. It stops if the tag or release already exists. If an upload fails, inspect the incomplete draft before retrying.

Review the draft, test the binaries on their target systems and add release notes before publishing. Builds are unsigned. Signing, notarization and an update feed are not configured. See the [Electrobun distribution guide](https://docs.electrobun.dev/electrobun/guides/bundling-and-distribution/) for signing options.

## Verification

`bun run verify` prepares the SDK, type-checks, runs tests, checks formatting and runs the full six-target build. `bun test tests` includes a two-node loopback integration test with gateway discovery and public bootstrap disabled. `bun run format` formats the project.

## Code map

- `src/main/engine.ts` owns the node lifecycle, command queue and view data.
- `src/main/index.ts` owns the native window, app data directory, clipboard and RPC.
- `src/contract.ts` defines the shared RPC contract.
- `src/view/` contains the React application, illustrations and styles.
- `electrobun.config.ts` and `scripts/` configure native packaging, icons and hot reload.
