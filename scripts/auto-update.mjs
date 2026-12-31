/** Typathon release updater: manifest + SHA-256 + in-place copy with rollback. */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OWNER = 'Mr-NobodyX7777', REPO = 'Typathon';
const MANIFEST_URL = `https://github.com/${OWNER}/${REPO}/releases/latest/download/release-manifest.json`;
const VERSION_FILE = path.join(ROOT, '.typathon-version.json');
const BACKUP = path.join(ROOT, '.typathon-backup');
const JOURNAL = path.join(BACKUP, 'journal.json');
const FAILED = path.join(ROOT, '.typathon-failed');
// Top-level names an update never writes or deletes.
const PRESERVE = new Set(['.env', '.env.local', '.env.production', '.git', '.data', 'node_modules', 'user-data', 'userdata', 'saves', 'logs', 'release', '.typathon-backup', '.typathon-failed', '.typathon-version.json']);

async function request(url, timeout = 120000) {
  const r = await fetch(url, { headers: { 'User-Agent': 'Typathon-Release-Updater', Accept: 'application/octet-stream' }, signal: AbortSignal.timeout(timeout), redirect: 'follow' });
  if (!r.ok) throw new Error(`HTTP ${r.status} while requesting ${url}`);
  return r;
}
function hashFile(file) {
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r'), b = Buffer.alloc(1024 * 1024);
  try { let n; while ((n = fs.readSync(fd, b, 0, b.length, null)) > 0) h.update(b.subarray(0, n)); }
  finally { fs.closeSync(fd); }
  return h.digest('hex');
}
function validate(m) {
  if (!m || m.schemaVersion !== 1 || typeof m.version !== 'string' || !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(m.version) ||
      typeof m.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(m.sha256) || typeof m.assetUrl !== 'string' ||
      typeof m.assetName !== 'string' || !m.assetName.endsWith('.tar.gz')) throw new Error('Invalid or unsupported release manifest.');
  const u = new URL(m.assetUrl);
  if (u.protocol !== 'https:' || u.hostname !== 'github.com') throw new Error('Release asset must use HTTPS on github.com.');
  return m;
}
function cmp(a,b) { const x=a.split(/[.+-]/).slice(0,3).map(Number), y=b.split(/[.+-]/).slice(0,3).map(Number); for(let i=0;i<3;i++) if((x[i]||0)!==(y[i]||0)) return (x[i]||0)-(y[i]||0); return 0; }
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } };

function listFiles(dir, base = '') {
  return fs.readdirSync(path.join(dir, base), { withFileTypes: true }).flatMap((e) => {
    if (!base && PRESERVE.has(e.name)) return [];
    const rel = base ? `${base}/${e.name}` : e.name;
    return e.isDirectory() ? listFiles(dir, rel) : e.isFile() ? [rel] : [];
  });
}

function copyFile(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  // Releases packaged on Windows lose the executable bit.
  if (/\.(sh|command)$/.test(dst)) fs.chmodSync(dst, 0o755);
}

/** Undo a half-finished or broken update. Safe to call on every start. */
export function recover() {
  if (fs.existsSync(JOURNAL)) {
    const { saved, added } = JSON.parse(fs.readFileSync(JOURNAL, 'utf8'));
    for (const rel of added) fs.rmSync(path.join(ROOT, rel), { force: true });
    for (const rel of saved) copyFile(path.join(BACKUP, 'files', rel), path.join(ROOT, rel));
    console.log('[Update] Previous version restored.');
  }
  fs.rmSync(BACKUP, { recursive: true, force: true });
}

function apply(source, manifest) {
  const files = listFiles(source);
  const removed = (readJson(VERSION_FILE).files || []).filter((rel) =>
    !files.includes(rel) && !PRESERVE.has(rel.split('/')[0]) && !rel.split('/').includes('..') && !path.isAbsolute(rel));
  const changed = files.filter((rel) => {
    const dst = path.join(ROOT, rel);
    return !fs.existsSync(dst) || !fs.readFileSync(dst).equals(fs.readFileSync(path.join(source, rel)));
  });
  const added = changed.filter((rel) => !fs.existsSync(path.join(ROOT, rel)));
  const saved = [...changed, ...removed, '.typathon-version.json'].filter((rel) => fs.existsSync(path.join(ROOT, rel)));
  if (!saved.includes('.typathon-version.json')) added.push('.typathon-version.json');

  // Back up first, then write the journal, then modify.
  for (const rel of saved) copyFile(path.join(ROOT, rel), path.join(BACKUP, 'files', rel));
  fs.writeFileSync(JOURNAL, JSON.stringify({ saved, added }));
  for (const rel of changed) copyFile(path.join(source, rel), path.join(ROOT, rel));
  for (const rel of removed) fs.rmSync(path.join(ROOT, rel), { force: true });
  fs.writeFileSync(VERSION_FILE, JSON.stringify({ version: manifest.version, sha256: manifest.sha256, installedAt: new Date().toISOString(), files }, null, 2));
}

/** Installs a newer release if there is one. Returns { commit, rollback } or null. */
export async function update() {
  let temp;
  try {
    console.log('[Update] Checking for a newer version...');
    const manifest = validate(await (await request(MANIFEST_URL, 8000)).json());
    const installed = [readJson(VERSION_FILE).version, readJson(path.join(ROOT, 'package.json')).version].filter(Boolean);
    const current = installed.sort(cmp).pop() || '0.0.0';
    if (cmp(manifest.version, current) <= 0) { console.log(`[Update] Version ${current} is current.`); return null; }
    let failed = '';
    try { failed = fs.readFileSync(FAILED, 'utf8'); } catch {}
    if (failed === manifest.sha256) { console.log(`[Update] Skipping ${manifest.version}: it failed to start last time.`); return null; }

    console.log(`[Update] Downloading Typathon ${manifest.version}...`);
    temp = fs.mkdtempSync(path.join(os.tmpdir(), 'typathon-release-'));
    const data = Buffer.from(await (await request(manifest.assetUrl)).arrayBuffer());
    if (manifest.sizeBytes && data.length !== manifest.sizeBytes) throw new Error('Download size mismatch.');
    const archive = path.join(temp, 'release.tar.gz');
    fs.writeFileSync(archive, data);
    if (hashFile(archive) !== manifest.sha256.toLowerCase()) throw new Error('SHA-256 mismatch.');

    const extracted = path.join(temp, 'extracted');
    fs.mkdirSync(extracted);
    // Relative names: some Windows tar builds misread drive letters.
    const tar = spawnSync('tar', ['-xzf', '../release.tar.gz'], { cwd: extracted, stdio: 'inherit', windowsHide: true });
    if (tar.status !== 0) throw new Error('Cannot extract the release archive.');
    const source = [extracted, ...fs.readdirSync(extracted).map((n) => path.join(extracted, n))]
      .find((p) => fs.existsSync(path.join(p, 'package.json')) && fs.existsSync(path.join(p, 'scripts', 'launch.mjs')));
    if (!source) throw new Error('Release does not contain a complete Typathon game.');

    apply(source, manifest);
    console.log(`[Update] Files for ${manifest.version} are in place.`);
    return {
      commit() { fs.rmSync(BACKUP, { recursive: true, force: true }); fs.rmSync(FAILED, { force: true }); },
      rollback() { recover(); fs.writeFileSync(FAILED, manifest.sha256); },
    };
  } catch (e) {
    recover();
    console.log(`[Update] Skipped (${e.message}). Using the installed version.`);
    return null;
  } finally {
    if (temp) fs.rmSync(temp, { recursive: true, force: true });
  }
}
