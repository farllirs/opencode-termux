/* ── Actualización: paquete npm primero, motor después ───── */
import { spawn, spawnSync } from 'child_process';
import {
  existsSync, mkdirSync, readFileSync, writeFileSync, renameSync,
  chmodSync, copyFileSync, rmSync, readdirSync, statSync, mkdtempSync,
} from 'fs';
import { join, dirname, sep } from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { VERSION, ENGINE_VERSION, PKG_NAME } from './version.js';
import { getPlatform, getArch, getRunner, isTermux, patchBinaryInterpreter } from './termux.js';
import { getBinaryPath } from './download.js';
import { XDG_CACHE } from './config.js';
import {
  box, panel, dim, bold, green, red, yellow, cyan, successIcon, failIcon,
  warnIcon, infoIcon, notice, badge, chips, kv, table,
} from './ui.js';
import { spinIndeterminate, progressTask } from './spinner.js';
import { fetchJson, downloadFile, formatBytes, formatSpeed } from './net.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const VERSION_FILE = join(__dirname, 'version.js');
const NPM_CACHE_FILE = join(XDG_CACHE, 'npm-latest.json');
const ENGINE_CACHE_FILE = join(XDG_CACHE, 'engine-latest.json');
const DECLINED_FILE = join(XDG_CACHE, 'update-declined.json');
const CACHE_MS = 30 * 60 * 1000;
const API_URL = 'https://api.github.com/repos/anomalyco/opencode/releases/latest';
const RELEASES_URL = 'https://github.com/anomalyco/opencode/releases';
const NPM_LATEST_URL = `https://registry.npmjs.org/${encodeURIComponent(PKG_NAME).replace(/%40/g, '@')}/latest`;

export function compareVersions(a, b) {
  const pa = String(a).replace(/^v/, '').split(/[.+-]/).map(n => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/, '').split(/[.+-]/).map(n => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

export function isGlobalInstall() {
  return __dirname.includes(`${sep}node_modules${sep}`) && __dirname.includes(`${sep}@nyxur${sep}`);
}

function tempBase() {
  const t = process.env.TMPDIR;
  if (t && existsSync(t)) return t;
  const fallback = join(XDG_CACHE, 'tmp');
  mkdirSync(fallback, { recursive: true });
  return fallback;
}

function readCache(file) {
  try {
    const data = JSON.parse(readFileSync(file, 'utf-8'));
    if (data.version && Date.now() - data.checkedAt < CACHE_MS) return data.version;
  } catch {}
  return null;
}

function saveCache(file, version) {
  try {
    mkdirSync(XDG_CACHE, { recursive: true });
    writeFileSync(file, JSON.stringify({ version, checkedAt: Date.now() }, null, 2));
  } catch {}
}

export function shouldAskUpdate(version) {
  try {
    const data = JSON.parse(readFileSync(DECLINED_FILE, 'utf-8'));
    return data.version !== version;
  } catch {
    return true;
  }
}

export function markUpdateDeclined(version) {
  try {
    mkdirSync(XDG_CACHE, { recursive: true });
    writeFileSync(DECLINED_FILE, JSON.stringify({ version, declinedAt: Date.now() }, null, 2));
  } catch {}
}

/* ── Paquete npm ─────────────────────────────────────────── */
export async function fetchLatestNpmVersion({ force = false, quick = false } = {}) {
  if (!force) {
    const cached = readCache(NPM_CACHE_FILE);
    if (cached) return cached;
  }

  try {
    const data = await fetchJson(NPM_LATEST_URL, { timeout: quick ? 4000 : 20000 });
    const version = String(data.version || '').trim();
    if (version) { saveCache(NPM_CACHE_FILE, version); return version; }
  } catch {
    if (quick) return null;
  }
  if (quick) return null;

  const curl = spawnSync('curl', [
    '-fsSL', '--max-time', '20', '-H', 'User-Agent: nyxur-opencode', NPM_LATEST_URL,
  ], { encoding: 'utf-8', timeout: 30000 });
  if (curl.status === 0 && curl.stdout) {
    try {
      const version = String(JSON.parse(curl.stdout).version || '').trim();
      if (version) { saveCache(NPM_CACHE_FILE, version); return version; }
    } catch {}
  }

  const npm = spawnSync('npm', ['view', PKG_NAME, 'version', '--json'], {
    encoding: 'utf-8', timeout: 30000,
  });
  if (npm.status === 0 && npm.stdout) {
    try {
      const parsed = JSON.parse(npm.stdout);
      const version = typeof parsed === 'string' ? parsed.trim() : '';
      if (version) { saveCache(NPM_CACHE_FILE, version); return version; }
    } catch {
      const version = npm.stdout.trim().replace(/^"|"$/g, '');
      if (/^\d+\.\d+\.\d+/.test(version)) { saveCache(NPM_CACHE_FILE, version); return version; }
    }
  }
  return null;
}

function runAsync(cmd, args, { timeout = 600000, env = {} } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...env },
    });
    let output = '';
    child.stdout.on('data', d => { output += d.toString(); });
    child.stderr.on('data', d => { output += d.toString(); });
    const timer = setTimeout(() => {
      try { child.kill('SIGTERM'); } catch {}
      reject(new Error(`${cmd} excedió el tiempo límite`));
    }, timeout);
    child.on('error', err => { clearTimeout(timer); reject(err); });
    child.on('close', code => { clearTimeout(timer); resolve({ code, output }); });
  });
}

export async function installPackage(version) {
  const spinner = spinIndeterminate(1, 1, `Instalando ${PKG_NAME}@${version}...`);
  try {
    const { code, output } = await runAsync('npm', [
      'install', '-g', `${PKG_NAME}@${version}`,
      '--no-fund', '--no-audit', '--loglevel=error',
    ], { timeout: 600000 });
    if (code === 0) {
      spinner.succeed(`Paquete ${PKG_NAME} v${version} instalado`);
      return true;
    }
    spinner.fail(`npm salió con código ${code}`);
    const tail = output.trim().split('\n').slice(-6).join('\n');
    if (tail) console.log(dim(tail));
    return false;
  } catch (error) {
    spinner.fail(error.message);
    return false;
  }
}

/* ── Motor (GitHub) ──────────────────────────────────────── */
export async function fetchLatestEngineVersion({ force = false, quick = false } = {}) {
  if (!force) {
    const cached = readCache(ENGINE_CACHE_FILE);
    if (cached) return cached;
  }

  try {
    const data = await fetchJson(API_URL, { timeout: quick ? 4000 : 20000 });
    const version = String(data.tag_name || '').replace(/^v/, '');
    if (version) { saveCache(ENGINE_CACHE_FILE, version); return version; }
  } catch {
    if (quick) return null;
  }
  if (quick) return null;

  const api = spawnSync('curl', [
    '-fsSL', '--max-time', '20',
    '-H', 'Accept: application/vnd.github+json',
    '-H', 'User-Agent: nyxur-opencode',
    API_URL,
  ], { encoding: 'utf-8', timeout: 30000 });

  if (api.status === 0 && api.stdout) {
    try {
      const data = JSON.parse(api.stdout);
      const version = String(data.tag_name || '').replace(/^v/, '');
      if (version) { saveCache(ENGINE_CACHE_FILE, version); return version; }
    } catch {}
  }

  const redirect = spawnSync('curl', [
    '-fsSI', '--max-time', '20', `${RELEASES_URL}/latest`,
  ], { encoding: 'utf-8', timeout: 30000 });

  if (redirect.status === 0 && redirect.stdout) {
    const match = redirect.stdout.match(/\/tag\/v?([0-9]+\.[0-9]+\.[0-9]+)/);
    if (match) { saveCache(ENGINE_CACHE_FILE, match[1]); return match[1]; }
  }
  return null;
}

function findBinary(dir) {
  const names = ['opencode', 'opencode.bin', 'opencode.exe'];
  for (const name of names) {
    const candidate = join(dir, name);
    if (existsSync(candidate)) return candidate;
  }
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      for (const name of names) {
        const candidate = join(dir, entry.name, name);
        if (existsSync(candidate)) return candidate;
      }
    }
  } catch {}
  return null;
}

function verifyBinary(candidate, version) {
  const patched = isTermux ? patchBinaryInterpreter(candidate) : false;
  const runner = getRunner();
  const useRunner = !patched && !!runner;
  const cmd = useRunner ? runner : candidate;
  const args = useRunner ? [candidate, '--version'] : ['--version'];
  try {
    const r = spawnSync(cmd, args, { encoding: 'utf-8', timeout: 30000 });
    const out = `${r.stdout || ''}${r.stderr || ''}`.replace(/\x1b\[[0-9;]*m/g, '');
    return r.status === 0 && out.includes(version);
  } catch {
    return false;
  }
}

function updateVersionFile(version) {
  const source = readFileSync(VERSION_FILE, 'utf-8');
  const today = new Date().toISOString().slice(0, 10);
  const engineVersionPattern = /export const ENGINE_VERSION = '[^']*';/;
  if (!engineVersionPattern.test(source)) {
    throw new Error('No se encontró ENGINE_VERSION en version.js');
  }
  const next = source
    .replace(engineVersionPattern, `export const ENGINE_VERSION = '${version}';`)
    .replace(/export const BUILD_DATE = '[^']*';/, `export const BUILD_DATE = '${today}';`);

  // --force puede reinstalar exactamente la versión ya declarada. En ese
  // caso el archivo está correcto y no requiere escritura.
  if (next === source) return;

  const tmp = `${VERSION_FILE}.tmp`;
  writeFileSync(tmp, next);
  renameSync(tmp, VERSION_FILE);
}

export async function updateEngine(binDir, { version, force = false } = {}) {
  const target = version || await fetchLatestEngineVersion();
  if (!target) throw new Error('No se pudo consultar la última versión del motor');

  const from = ENGINE_VERSION;
  if (!force && compareVersions(target, from) <= 0) {
    return { updated: false, from, to: target };
  }

  const platform = getPlatform();
  const arch = getArch();
  const extension = platform === 'linux' ? '.tar.gz' : '.zip';
  const filename = `opencode-${platform}-${arch}${extension}`;
  const url = `${RELEASES_URL}/download/v${target}/${filename}`;
  const tmpRoot = mkdtempSync(join(tempBase(), 'opencode-update-'));
  const tmpFile = join(tmpRoot, filename);
  const extractDir = join(tmpRoot, 'extract');
  const binaryPath = getBinaryPath(binDir);
  const rollbackPath = join(tmpRoot, 'opencode.previous');
  let replaced = false;

  try {
    mkdirSync(extractDir, { recursive: true });

    const task = progressTask(`Descargando motor v${target}`);
    try {
      await downloadFile(url, tmpFile, {
        onProgress: p => task.update({
          received: p.received,
          total: p.total,
          extra: `${formatSpeed(p.bytesPerSecond)} · ${p.total ? `${formatBytes(p.total)}` : ''}`.trim(),
        }),
      });
      task.succeed(`Motor descargado (${formatBytes(statSync(tmpFile).size)})`);
    } catch (err) {
      task.fail('Descarga fallida');
      throw new Error(`Descarga fallida: ${url}`);
    }

    if (!existsSync(tmpFile) || statSync(tmpFile).size < 1024) {
      throw new Error(`Descarga inválida: ${url}`);
    }

    const extractSpin = spinIndeterminate(2, 4, 'Extrayendo binario...');
    const extract = platform === 'linux'
      ? spawnSync('tar', ['-xzf', tmpFile, '-C', extractDir], { stdio: 'pipe', timeout: 120000 })
      : spawnSync('unzip', ['-q', '-o', tmpFile, '-d', extractDir], { stdio: 'pipe', timeout: 120000 });
    if (extract.status !== 0) { extractSpin.fail('No se pudo extraer'); throw new Error('No se pudo extraer el binario descargado'); }
    extractSpin.succeed();

    const candidate = findBinary(extractDir);
    if (!candidate) throw new Error('El comprimido no contiene el binario opencode');
    if (statSync(candidate).size < 1024 * 1024) throw new Error('El binario descargado es demasiado pequeño');

    const verifySpin = spinIndeterminate(3, 4, `Verificando motor v${target}...`);
    if (!verifyBinary(candidate, target)) {
      verifySpin.fail('El binario no reporta la versión esperada');
      throw new Error(`El binario descargado no reporta la versión ${target}`);
    }
    verifySpin.succeed();

    const installSpin = spinIndeterminate(4, 4, 'Instalando y parcheando...');
    if (existsSync(binaryPath)) {
      copyFileSync(binaryPath, rollbackPath);
      chmodSync(rollbackPath, 0o755);
    }

    const staged = `${binaryPath}.new`;
    copyFileSync(candidate, staged);
    chmodSync(staged, 0o755);
    renameSync(staged, binaryPath);
    patchBinaryInterpreter(binaryPath);
    replaced = true;

    updateVersionFile(target);
    installSpin.succeed('Binario instalado');

    return {
      updated: true,
      from,
      to: target,
      sizeMB: (statSync(binaryPath).size / 1024 / 1024).toFixed(1),
      url,
    };
  } catch (error) {
    if (replaced && existsSync(rollbackPath)) {
      try {
        copyFileSync(rollbackPath, binaryPath);
        chmodSync(binaryPath, 0o755);
      } catch {}
    }
    throw error;
  } finally {
    try { rmSync(tmpRoot, { recursive: true, force: true }); } catch {}
  }
}

/* ── Consulta conjunta ───────────────────────────────────── */
export async function checkUpdates({ force = false, quick = false } = {}) {
  const [pkgLatest, engLatest] = await Promise.all([
    fetchLatestNpmVersion({ force, quick }),
    fetchLatestEngineVersion({ force, quick }),
  ]);
  return {
    package: {
      name: PKG_NAME,
      current: VERSION,
      latest: pkgLatest,
      updateAvailable: !!pkgLatest && compareVersions(pkgLatest, VERSION) > 0,
      isGlobal: isGlobalInstall(),
    },
    engine: {
      current: ENGINE_VERSION,
      latest: engLatest,
      updateAvailable: !!engLatest && compareVersions(engLatest, ENGINE_VERSION) > 0,
    },
  };
}

/* ── Comando /update ─────────────────────────────────────── */
export async function cmdUpdate(binDir, { checkOnly = false, force = false, packageOnly = false, engineOnly = false } = {}) {
  console.log(panel('CENTRO DE ACTUALIZACIÓN', [
    chips([
      { text: `paquete v${VERSION}`, kind: 'primary' },
      { text: `motor v${ENGINE_VERSION}`, kind: 'info' },
      { text: isGlobalInstall() ? 'instalación global' : 'código fuente', kind: 'muted' },
    ]),
  ], {
    style: 'primary',
    subtitle: 'Orden de seguridad: primero el paquete npm, después el motor.',
    footer: 'El motor anterior queda intacto si algo falla.',
  }));
  console.log('');

  const global = isGlobalInstall();

  const pkgSpin = spinIndeterminate(1, 2, `Consultando npm ${PKG_NAME}...`);
  let pkgLatest = null;
  try { pkgLatest = await fetchLatestNpmVersion({ force }); } catch {}
  if (pkgLatest) pkgSpin.succeed(`npm responde: v${pkgLatest}`);
  else pkgSpin.fail('No se pudo consultar npm');

  const engSpin = spinIndeterminate(2, 2, 'Consultando el motor en GitHub...');
  const engLatest = await fetchLatestEngineVersion({ force });
  if (engLatest) engSpin.succeed(`GitHub responde: v${engLatest}`);
  else engSpin.fail('No se pudo consultar GitHub');
  console.log('');

  const pkgUpdate = !!pkgLatest && compareVersions(pkgLatest, VERSION) > 0;
  const engUpdate = !!engLatest && compareVersions(engLatest, ENGINE_VERSION) > 0;
  const pkgLine = pkgUpdate
    ? `v${VERSION} → v${pkgLatest}  ${badge('NUEVA', 'warn')}`
    : `v${VERSION}  ${badge('AL DÍA', 'success')}${pkgLatest ? dim(`  (npm v${pkgLatest})`) : ''}`;
  const engLine = engUpdate
    ? `v${ENGINE_VERSION} → v${engLatest}  ${badge('NUEVA', 'warn')}`
    : `v${ENGINE_VERSION}  ${badge('AL DÍA', 'success')}`;

  console.log(panel('ESTADO', [
    kv('Paquete npm', pkgLine),
    kv('Instalación', global ? badge('global', 'info') : badge('local', 'muted')),
    kv('Motor', engLine),
  ], { style: pkgUpdate || engUpdate ? 'warn' : 'success' }));
  console.log('');

  if (checkOnly) {
    if (!pkgLatest && !engLatest) {
      console.log(notice('error', 'Sin conexión para comprobar actualizaciones.'));
      console.log('');
      return 1;
    }
    if (!pkgUpdate && !engUpdate) {
      console.log(notice('success', 'Todo al día. Nada que actualizar.'));
    } else {
      console.log(notice('tip', `Actualiza con: ${cyan('opencode update')}`));
    }
    console.log('');
    return 0;
  }

  let code = 0;
  let pkgDone = false;

  if (!engineOnly) {
    if (pkgUpdate) {
      if (!global) {
        console.log(notice('warn', 'Ejecutando desde código fuente; el paquete npm no se autoinstala aquí.'));
        console.log(notice('info', `Actualízalo manualmente: ${cyan(`npm i -g ${PKG_NAME}@latest`)}`));
        console.log('');
      } else {
        const ok = await installPackage(pkgLatest);
        if (ok) {
          pkgDone = true;
          console.log(notice('success', `Paquete actualizado a v${pkgLatest}. Reinicia opencode para usar el nuevo launcher.`));
          console.log('');
        } else {
          code = 1;
          console.log(notice('error', 'La actualización del paquete falló; no se tocará el motor.'));
          console.log('');
        }
      }
    } else {
      console.log(notice('success', `Paquete npm al día (v${VERSION})`));
      console.log('');
    }
  }

  if (!packageOnly && code === 0) {
    if (engUpdate || force) {
      const spinner = spinIndeterminate(1, 1, `Actualizando motor v${ENGINE_VERSION} → v${engLatest || ENGINE_VERSION}...`);
      try {
        const result = await updateEngine(binDir, { version: engLatest || ENGINE_VERSION, force });
        if (!result.updated) {
          spinner.succeed(`Motor ya actualizado (v${ENGINE_VERSION})`);
        } else {
          spinner.succeed(`Motor actualizado a v${result.to} (${result.sizeMB} MB)`);
        }
        console.log('');
      } catch (error) {
        spinner.fail('Actualización del motor fallida');
        console.log(notice('error', error.message));
        console.log(notice('info', 'El binario anterior quedó intacto.'));
        console.log('');
        code = 1;
      }
    } else if (!pkgUpdate) {
      console.log(notice('success', `Motor al día (v${ENGINE_VERSION})`));
      console.log('');
    }
  }

  console.log(panel('RESULTADO', [
    kv('Paquete', `${PKG_NAME} v${VERSION}${pkgDone ? ` → v${pkgLatest}` : ''}`),
    kv('Motor', `v${ENGINE_VERSION}${engUpdate && code === 0 ? ` → v${engLatest}` : ''}`),
    kv('Estado', code === 0 ? badge('TODO EN ORDEN', 'success') : badge('REVISAR', 'warn')),
  ], { style: code === 0 ? 'success' : 'warn' }));
  console.log('');

  return code;
}
