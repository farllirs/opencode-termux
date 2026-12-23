/* ── Entorno Termux / Sistema ────────────────────────────── */
import { execSync } from 'child_process';
import { existsSync, readFileSync, openSync, readSync, closeSync } from 'fs';
import { join } from 'path';
import os from 'os';

const DEFAULT_TERMUX_PREFIX = '/data/data/com.termux/files/usr';
const TERMUX_PREFIX = process.env.PREFIX || DEFAULT_TERMUX_PREFIX;
const PREFIX_CANDIDATES = [...new Set([TERMUX_PREFIX, DEFAULT_TERMUX_PREFIX])];

export const isTermux = !!(
  process.env.PREFIX ||
  process.env.TERMUX_VERSION ||
  existsSync('/data/data/com.termux') ||
  existsSync('/data/data/com.termux/files/usr/bin/pkg')
);

export function getEnv() {
  return { TERMUX_PREFIX, isTermux };
}

export function getPlatform() {
  const p = os.platform();
  if (p === 'android') return 'linux';
  return p;
}

export function getArch() {
  const a = os.arch();
  const map = { arm64: 'arm64', x64: 'x64', arm: 'arm', ia32: 'x86' };
  return map[a] || a;
}

export function getRunner() {
  if (!isTermux) return null;
  for (const prefix of PREFIX_CANDIDATES) {
    const grunPath = join(prefix, 'bin', 'grun');
    if (existsSync(grunPath)) return grunPath;
  }
  return null;
}

export function getGlibcLoader() {
  const arch = os.arch();
  const names = arch === 'x64'
    ? ['ld-linux-x86-64.so.2']
    : arch === 'arm'
      ? ['ld-linux-armhf.so.3', 'ld-linux.so.3']
      : ['ld-linux-aarch64.so.1'];
  for (const prefix of PREFIX_CANDIDATES) {
    const libDir = join(prefix, 'glibc', 'lib');
    for (const name of names) {
      const candidate = join(libDir, name);
      if (existsSync(candidate)) return candidate;
    }
    try {
      const found = execSync(`ls ${libDir}/ld-* 2>/dev/null | head -n1`, { encoding: 'utf-8', timeout: 5000 }).trim();
      if (found) return found;
    } catch {}
  }
  return null;
}

export function getPatchelf() {
  for (const prefix of PREFIX_CANDIDATES) {
    const candidate = join(prefix, 'glibc', 'bin', 'patchelf');
    if (existsSync(candidate)) return candidate;
  }
  try {
    const found = execSync('command -v patchelf 2>/dev/null', { encoding: 'utf-8', timeout: 5000 }).trim();
    if (found) return found;
  } catch {}
  return null;
}

/**
 * Lee el PT_INTERP (intérprete dinámico) directamente del ELF, sin subprocesos.
 * Instantáneo y fiable: evita timeouts de `patchelf` que hacían caer al modo runner.
 */
export function readElfInterp(binaryPath) {
  let fd;
  try {
    fd = openSync(binaryPath, 'r');
    const eh = Buffer.alloc(64);
    readSync(fd, eh, 0, 64, 0);
    if (eh[0] !== 0x7f || eh[1] !== 0x45 || eh[2] !== 0x4c || eh[3] !== 0x46) return null;
    const is64 = eh[4] === 2;
    const le = eh[5] === 1;
    if (!le) return null;

    let phoff, phentsize, phnum;
    if (is64) {
      phoff = Number(eh.readBigUInt64LE(0x20));
      phentsize = eh.readUInt16LE(0x36);
      phnum = eh.readUInt16LE(0x38);
    } else {
      phoff = eh.readUInt32LE(0x1c);
      phentsize = eh.readUInt16LE(0x2a);
      phnum = eh.readUInt16LE(0x2c);
    }
    if (!phoff || !phentsize || !phnum || phnum > 4096) return null;

    const ph = Buffer.alloc(phentsize);
    for (let i = 0; i < phnum; i++) {
      readSync(fd, ph, 0, phentsize, phoff + i * phentsize);
      if (ph.readUInt32LE(0) !== 3) continue; // PT_INTERP = 3
      let off, size;
      if (is64) {
        off = Number(ph.readBigUInt64LE(8));
        size = Number(ph.readBigUInt64LE(32));
      } else {
        off = ph.readUInt32LE(4);
        size = ph.readUInt32LE(16);
      }
      if (!size || size > 4096) return null;
      const str = Buffer.alloc(size);
      readSync(fd, str, 0, size, off);
      const val = str.toString('utf8').replace(/\0[\s\S]*$/, '').trim();
      return val || null;
    }
    return null;
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch {}
    }
  }
}

export function readInterpreter(binaryPath) {
  const elf = readElfInterp(binaryPath);
  if (elf !== null) return elf;
  const patchelf = getPatchelf();
  if (!patchelf) return null;
  try {
    const runner = getRunner();
    const prefix = isTermux && runner ? `"${runner}" ` : '';
    return execSync(`${prefix}"${patchelf}" --print-interpreter "${binaryPath}"`, { encoding: 'utf-8', timeout: 30000 }).trim() || null;
  } catch {
    return null;
  }
}

export function patchBinaryInterpreter(binaryPath, loader = getGlibcLoader()) {
  if (!isTermux || !loader) return false;
  const patchelf = getPatchelf();
  if (!patchelf) return false;
  try {
    if (readElfInterp(binaryPath) === loader) return true;
    const runner = getRunner();
    const prefix = isTermux && runner ? `"${runner}" ` : '';
    execSync(`${prefix}"${patchelf}" --set-interpreter "${loader}" "${binaryPath}"`, { stdio: 'pipe', timeout: 300000 });
    return readElfInterp(binaryPath) === loader || readInterpreter(binaryPath) === loader;
  } catch {
    return readElfInterp(binaryPath) === loader;
  }
}

export function prepareEngine(binaryPath) {
  const runner = getRunner();
  if (!isTermux) return { mode: 'direct', runner: null, patched: false };
  // OpenCode v2 necesita glibc; ejecutar vía grun configura sus bibliotecas.
  // La inicialización administrada del launcher evita que Bun relance `serve`
  // usando ld.so como ejecutable.
  if (runner) return { mode: 'runner', runner, patched: false };
  return { mode: 'error', runner: null, patched: false, reason: 'missing_runner' };
}

export function checkPkg(name) {
  try {
    execSync(`command -v ${name} 2>/dev/null`, { stdio: 'pipe', timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

export function getTermuxVersion() {
  try {
    const vFile = '/data/data/com.termux/files/home/.termux/termux.properties';
    if (existsSync(vFile)) {
      const content = readFileSync(vFile, 'utf-8');
      const match = content.match(/version=(\d+)/);
      if (match) return parseInt(match[1]);
    }
  } catch {}
  return null;
}

export function getNodeVersion() {
  return process.version;
}

export { TERMUX_PREFIX };
