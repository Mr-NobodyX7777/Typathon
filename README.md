# Typathon — Local Web Typing Arcade

A GPU-accelerated falling-word typing arcade built with React, Vite, TypeScript, Tailwind CSS, Express, WebSockets, WebAssembly, IndexedDB, Service Workers, and native browser hardware APIs.

## One-click setup and automatic updates

Extract this folder and launch the game with the file for your operating system:

- **Windows:** double-click `START_GAME.bat`
- **macOS:** double-click `START_GAME.command` (right-click → Open the first time if Gatekeeper asks)
- **Linux:** run `./START_GAME.sh`

Each launch:

1. Uses your Node.js if it is new enough. Otherwise it downloads a private copy of Node.js 24 from nodejs.org, checks its SHA-256, and keeps it in `~/.typathon/node` (Windows: `%LOCALAPPDATA%\Typathon\node`). No administrator rights needed.
2. If online, installs a newer published GitHub Release of the game when there is one (see [RELEASING.md](RELEASING.md)).
3. Installs npm dependencies on first run, and again only when `package.json` or Node.js changes.
4. Starts the game at **http://localhost:3000** and opens your browser.

The first run needs internet. Later runs work offline. If a new release fails to install or start, the previous version is restored. Updates never touch `.env`, `.data/`, `node_modules`, `.git`, `user-data/`, `userdata/`, `saves/` or `logs/`.

## Manual start

```bash
npm install
npm run dev
```

Then open **http://localhost:3000** in a modern browser.

## Production build

```bash
npm run build
npm start
```

## Included local web execution features

1. **Sandboxed Security:** browser sandbox with `nosniff`, `no-referrer`, and restricted `Permissions-Policy` headers.
2. **WebAssembly Engine:** scoring, combo multipliers, WPM math, and JS-vs-Wasm benchmark.
3. **GPU Background:** WebGL2 shader background with WebGPU adapter detection.
4. **Instant Play (PWA):** web app manifest and in-app install prompt.
5. **Cross-Platform:** Windows, macOS, Linux, and ChromeOS via a modern browser and Node.js runtime.
6. **Client-Side Storage:** IndexedDB for profile progress, settings, session logs, and cached word banks.
7. **Offline Capability:** Service Worker precaching for smooth offline solo play after initial load.
8. **Native Browser APIs:** gamepad controls, pointer lock, spatial audio, and WebSocket multiplayer.

## Publishing updates

See [RELEASING.md](RELEASING.md) for the release workflow. Update `package.json`'s version, run `npm run release:prepare`, then upload both generated files from `release/` to a GitHub Release with the matching `vX.Y.Z` tag. Existing installations check the latest published release at startup and verify its archive using SHA-256 before installing it.
