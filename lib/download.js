/* ── Descarga del binario OpenCode ──────────────────────── */
import { spawnSync } from 'child_process';
import { existsSync, mkdirSync, unlinkSync, renameSync, chmodSync, statSync, readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import os from 'os';
import { spinIndeterminate, progressTask } from './spinner.js';
import { downloadFile, formatSpeed } from './net.js';
import { colors, dim, green, red, yellow, cyan, bold, successIcon, failIcon, warnIcon, question, confirm } from './ui.js';
import { getPlatform, getArch, checkPkg, isTermux, patchBinaryInterpreter } from './termux.js';
import { ENGINE_VERSION } from './version.js';
import { XDG_CACHE } from './config.js';

const CHECKSUM_FILE = join(XDG_CACHE, 'opencode-checksums.json');

export function getBinaryPath(binDir) {
  return join(binDir, 'opencode.bin');
}

export function installMotor() {
  const s = spinIndeterminate(1, 4, 'Instalando motor (glibc-repo + glibc-runner)...');
  try {
    const run = (args, timeout = 600000) => {
      const r = spawnSync('pkg', args, { stdio: 'pipe', timeout });
      return r.status === 0;
    };

    if (!run(['update', '-y'])) {
      s.fail('pkg update falló');
      return false;
    }
    if (!run(['install', 'glibc-repo', '-y'])) {
      s.fail('pkg install glibc-repo falló');
      return false;
    }
    if (!run(['install', 'glibc-runner', '-y'])) {
      s.fail('pkg install glibc-runner falló');
      return false;
    }

    s.succeed();
    return true;
  } catch (e) {
    s.fail(`Error: ${e.message}`);
    return false;
  }
}

export function installSkills() {
  const skills = [
    { bin: 'curl',    pkg: 'curl' },
    { bin: 'tar',     pkg: 'tar' },
    { bin: 'git',     pkg: 'git' },
    { bin: 'python3', pkg: 'python' },
    { bin: 'unzip',   pkg: 'unzip' },
    { bin: 'rg',      pkg: 'ripgrep' },
    { bin: 'jq',      pkg: 'jq' },
    { bin: 'yq',      pkg: 'yq' },
  ];

  const missing = skills.filter(s => !checkPkg(s.bin));
  if (missing.length === 0) {
    const s = spinIndeterminate(1, 1, 'Skills ya instaladas');
    s.succeed();
    return true;
  }

  let installed = 0;
  let failed = 0;

  for (const skill of missing) {
    const s = spinIndeterminate(installed + failed + 1, missing.length, `Instalando ${skill.pkg}...`);
    try {
      const r = spawnSync('pkg', ['install', skill.pkg, '-y'], {
        stdio: 'pipe', timeout: 120000
      });
      if (r.status === 0) {
        s.succeed();
        installed++;
      } else {
        s.fail(`pkg install ${skill.pkg} falló`);
        failed++;
      }
    } catch (e) {
      s.fail(`Error: ${e.message}`);
      failed++;
    }
  }

  if (failed > 0) {
    console.log(`  ${yellow('⚠')} ${dim(`${failed} skill(s) no se pudieron instalar`)}`);
  }

  return failed === 0;
}

function loadChecksums() {
  try {
    if (existsSync(CHECKSUM_FILE)) {
      return JSON.parse(readFileSync(CHECKSUM_FILE, 'utf-8'));
    }
  } catch {}
  return {};
}

function saveChecksums(data) {
  try {
    mkdirSync(join(XDG_CACHE), { recursive: true });
    writeFileSync(CHECKSUM_FILE, JSON.stringify(data, null, 2));
  } catch {}
}

import { execSync } from 'child_process';

function verifyChecksum(filePath, expected) {
  if (!expected) return true;
  try {
    const hash = execSync(`sha256sum "${filePath}"`, { encoding: 'utf-8' }).split(' ')[0];
    return hash === expected;
  } catch {
    return true;
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const SETUP_SCRIPT_CANDIDATES = [
  join(__dirname, '..', 'scripts', 'setup-opencode.sh'),
  '/storage/emulated/0/teto-guide/setup-opencode.sh',
  join(process.env.HOME || '', 'recovery', 'setup-opencode.sh'),
];

export function runSetupFallback() {
  const script = SETUP_SCRIPT_CANDIDATES.find(p => existsSync(p));
  if (!script) {
    console.log(`  ${yellow('⚠')} No se encontró setup-opencode.sh para el fallback.`);
    return false;
  }

  console.log(`  ${yellow('⚠')} Descarga fallida. Ejecutando script de recuperación:`);
  console.log(`  ${dim(script)} (sin re-descargar opencode)\n`);

  const r = spawnSync('bash', [script], {
    stdio: 'inherit',
    timeout: 600000,
    env: {
      ...process.env,
      SKIP_OPENCODE_INSTALL: '1',
    },
  });

  if (r.status === 0) {
    console.log(`\n  ${green('✔')} Script de recuperación completado.\n`);
    return true;
  }
  console.log(`\n  ${red('✘')} Script de recuperación falló (exit ${r.status}).\n`);
  return false;
}

export async function downloadBinary(binDir, version = ENGINE_VERSION, opts = {}) {
  const binaryPath = getBinaryPath(binDir);
  const platform = getPlatform();
  const arch = getArch();

  const extractor = platform === 'linux' ? 'tar' : 'unzip';
  if (!checkPkg(extractor)) {
    const s = spinIndeterminate(1, 2, `Instalando ${extractor} para extraer...`);
    try {
      spawnSync('pkg', ['install', extractor, '-y'], { stdio: 'pipe', timeout: 60000 });
      if (checkPkg(extractor)) { s.succeed(); }
      else { s.fail(`Instala ${extractor}: pkg install ${extractor}`); return false; }
    } catch { s.fail(); return false; }
  }

  const extension = platform === 'linux' ? '.tar.gz' : '.zip';
  const filename = `opencode-${platform}-${arch}${extension}`;
  const url = `https://github.com/anomalyco/opencode/releases/download/v${version}/${filename}`;
  const tmpFile = join(os.tmpdir(), filename);

  const checksums = loadChecksums();
  const expectedSha = checksums[filename];

  for (let attempt = 1; attempt <= 3; attempt++) {
    const s = progressTask(`Descargando motor v${version} (intento ${attempt}/3)`);
    try {
      await downloadFile(url, tmpFile, {
        onProgress: p => s.update({
          received: p.received,
          total: p.total,
          extra: `${formatSpeed(p.bytesPerSecond)} · ${p.total ? `${Math.floor(p.percent)}%` : ''}`.trim(),
        }),
      });

      if (!existsSync(tmpFile) || statSync(tmpFile).size === 0) {
        s.fail(`Intento ${attempt} fallido`);
        if (attempt < 3) continue;
        console.log(`  URL: ${url}`);
        console.log(`  Descarga manual: curl -L -o ${filename} ${url}`);
        console.log(`  Luego extrae y mueve a: ${binaryPath}`);
        if (opts.allowFallback === false) return false;
        if (!runSetupFallback()) return false;
        console.log(`  ${green('✔')} Dependencias listas. Reintentando descarga...\n`);
        return downloadBinary(binDir, version, { allowFallback: false });
      }

      const sizeMB = (statSync(tmpFile).size / 1024 / 1024).toFixed(1);
      s.succeed(`Motor descargado (${sizeMB} MB)`);

      if (expectedSha) {
        try {
          const hash = execSync(`sha256sum "${tmpFile}"`, { encoding: 'utf-8' }).split(' ')[0];
          if (hash !== expectedSha) {
            console.log(`  ${yellow('⚠')} Checksum no coincide, continuando de todos modos...`);
          }
        } catch {}
      }

      const s2 = spinIndeterminate(2, 2, 'Extrayendo...');
      mkdirSync(binDir, { recursive: true });

      let extractOk = false;
      if (platform === 'linux') {
        const r = spawnSync('tar', ['-xzf', tmpFile, '-C', binDir], { stdio: 'pipe', timeout: 30000 });
        extractOk = r.status === 0;
      } else {
        const r = spawnSync('unzip', ['-q', '-o', tmpFile, '-d', binDir], { stdio: 'pipe', timeout: 30000 });
        extractOk = r.status === 0;
      }

      if (!extractOk) {
        s2.fail('Error al extraer');
        if (existsSync(tmpFile)) unlinkSync(tmpFile);
        return false;
      }

      const extractedFile = join(binDir, 'opencode' + (platform === 'windows' ? '.exe' : ''));
      if (existsSync(extractedFile)) {
        if (existsSync(binaryPath)) unlinkSync(binaryPath);
        renameSync(extractedFile, binaryPath);
      }
      if (existsSync(tmpFile)) unlinkSync(tmpFile);
      chmodSync(binaryPath, 0o755);
      patchBinaryInterpreter(binaryPath);

      s2.succeed();
      return true;
    } catch (err) {
      if (existsSync(tmpFile)) { try { unlinkSync(tmpFile); } catch {} }
      if (attempt < 3) continue;
      s.fail(`Error tras 3 intentos: ${err.message}`);
    }
  }
  return false;
}

export function checkBinary(binaryPath) {
  if (!existsSync(binaryPath)) return { ok: false, reason: 'not_found' };
  try {
    const stat = statSync(binaryPath);
    if (stat.size < 1024 * 1024) return { ok: false, reason: 'too_small', size: stat.size };
    if (!(stat.mode & 0o111)) return { ok: false, reason: 'not_executable', size: stat.size };
    return { ok: true, size: stat.size };
  } catch {
    return { ok: false, reason: 'stat_error' };
  }
}

export async function cleanCache() {
  const { rmSync } = await import('fs');
  const cacheDir = XDG_CACHE;
  let cleaned = 0;

  const targets = [
    join(cacheDir, 'opencode-checksums.json'),
    join(os.tmpdir(), 'opencode-linux-arm64.tar.gz'),
    join(os.tmpdir(), 'opencode-linux-x64.tar.gz'),
    join(os.tmpdir(), 'opencode-linux-arm.tar.gz'),
  ];

  for (const target of targets) {
    try {
      if (existsSync(target)) {
        rmSync(target, { force: true });
        cleaned++;
      }
    } catch {}
  }

  return cleaned;
}
