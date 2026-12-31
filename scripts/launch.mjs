/** Startup: recover, update, install dependencies, start the game, open the browser. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { recover, update } from './auto-update.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 3000);
const URL_ = `http://localhost:${PORT}`;
const STAMP = path.join(ROOT, 'node_modules', '.typathon-stamp');
process.chdir(ROOT);

async function healthy() {
  try { return (await (await fetch(`${URL_}/api/health`, { signal: AbortSignal.timeout(1000) })).json()).ok === true; }
  catch { return false; }
}

function openBrowser() {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', URL_]]
    : process.platform === 'darwin' ? ['open', [URL_]] : ['xdg-open', [URL_]];
  const child = spawn(cmd, args, { stdio: 'ignore', detached: true });
  child.on('error', () => console.log(`Open ${URL_} in your browser.`));
  child.unref();
}

/** Installs only when something changed, so later launches work offline. */
function installDependencies() {
  const stamp = crypto.createHash('sha256')
    .update(fs.readFileSync(path.join(ROOT, 'package.json')))
    .update(`${process.platform} ${process.arch} ${process.versions.modules}`)
    .digest('hex');
  try { if (fs.readFileSync(STAMP, 'utf8') === stamp) return true; } catch {}
  console.log('Installing game dependencies (this needs internet)...');
  if (spawnSync('npm install --no-audit --no-fund', { cwd: ROOT, stdio: 'inherit', shell: true }).status !== 0) return false;
  fs.writeFileSync(STAMP, stamp);
  return true;
}

/** Resolves with the running server process, or null if it did not come up. */
async function startServer() {
  const cli = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  if (!fs.existsSync(cli)) return null;
  const server = spawn(process.execPath, [cli, 'server.ts'], { cwd: ROOT, stdio: 'inherit' });
  let exited = false;
  server.on('exit', () => { exited = true; });
  for (let i = 0; i < 120 && !exited; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (!exited && await healthy()) return server;
  }
  server.kill();
  return null;
}

async function main() {
  recover();
  if (await healthy()) { console.log('Typathon is already running.'); openBrowser(); return; }

  const pending = await update();
  let server = installDependencies() ? await startServer() : null;

  if (pending) {
    if (server) pending.commit();
    else {
      console.log('[Update] The new version did not start. Restoring the previous one.');
      pending.rollback();
      server = installDependencies() ? await startServer() : null;
    }
  } else if (!server) {
    server = await startServer(); // A failed refresh may still leave a usable install.
  }

  if (!server) throw new Error(`The game could not start. See the messages above (is port ${PORT} in use?).`);
  openBrowser();
  console.log('Typathon is running. Keep this window open; press Ctrl+C to stop.');
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => server.kill());
  server.on('exit', (code) => process.exit(code ?? 0));
}

main().catch((e) => { console.error(e.message); process.exit(1); });
