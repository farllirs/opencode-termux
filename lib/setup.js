/* ── Setup interactivo ──────────────────────────────────── */
import { colors, box, successIcon, failIcon, warnIcon, dim, bold, green, cyan, yellow, question, confirm, printStatus, divider } from './ui.js';
import { spinIndeterminate } from './spinner.js';
import { getBinaryPath, checkBinary, downloadBinary, installMotor, installSkills } from './download.js';
import { getPlatform, getArch, getRunner, isTermux, checkPkg } from './termux.js';
import { ensureDirs, loadConfig, saveConfig, XDG_CONFIG } from './config.js';
import { VERSION, ENGINE_VERSION, DEFAULT_PROVIDER, DEFAULT_MODEL, DEFAULT_MODEL_FULL } from './version.js';
import { spawnSync } from 'child_process';
import { existsSync, readFileSync, copyFileSync, mkdirSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import os from 'os';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DEFAULT_CONFIG_PATH = join(__dirname, 'default-config.jsonc');

function printHeader() {
  console.log(box('INSTALACIÓN DE OpenCode', [
    `${dim('Plataforma:')} ${getPlatform()}-${getArch()}`,
    `${dim('Termux:')}     ${isTermux ? 'Sí' : 'No'}`,
    `${dim('Engine:')}     v${ENGINE_VERSION}`,
    `${dim('Paquete:')}    v${VERSION}`,
  ], 'cyan'));
  console.log('');
}

function printStatusPanel(binDir) {
  const binaryPath = getBinaryPath(binDir);
  const binCheck = checkBinary(binaryPath);
  const runner = getRunner();

  console.log(box('ESTADO DEL SISTEMA', [], 'cyan'));
  console.log('');

  const motorOk = isTermux ? !!runner : true;
  printStatus('Motor (glibc-runner)', motorOk, motorOk ? `Path: ${runner}` : 'No instalado');
  printStatus('Binario OpenCode', binCheck.ok, binCheck.ok ? `${(binCheck.size / 1024 / 1024).toFixed(1)} MB` : binCheck.reason);

  const skills = ['curl', 'tar', 'git', 'python3', 'unzip', 'rg', 'jq', 'yq'];
  const installedSkills = skills.filter(s => checkPkg(s));
  const missingSkills = skills.filter(s => !checkPkg(s));

  if (missingSkills.length === 0) {
    printStatus('Skills', true, `${skills.length}/${skills.length} instaladas`);
  } else {
    printStatus('Skills', false, `${installedSkills.length}/${skills.length} — faltan: ${missingSkills.join(', ')}`);
  }
  console.log('');
}

function initDefaultConfig() {
  const userConfigDir = XDG_CONFIG;
  const userConfigPath = join(userConfigDir, 'opencode.jsonc');

  if (existsSync(userConfigPath)) {
    return false;
  }

  if (!existsSync(DEFAULT_CONFIG_PATH)) {
    return false;
  }

  try {
    mkdirSync(userConfigDir, { recursive: true });
    copyFileSync(DEFAULT_CONFIG_PATH, userConfigPath);
    return true;
  } catch {
    return false;
  }
}

/* Detecta el toolkit por capacidades, no por número de versión:
 * si la ayuda incluye read/write/ls del toolkit agente, es canal agent. */
function detectXzpChannel() {
  try {
    const r = spawnSync('xzp', ['-h'], { stdio: 'pipe', timeout: 8000, encoding: 'utf-8' });
    const out = `${r.stdout || ''}${r.stderr || ''}`.replace(/\x1b\[[0-9;]*m/g, '');
    if (/xzp read <archivo>/i.test(out) && /xzp write <archivo>/i.test(out)) return 'agent';
    if (r.status === 0) return 'stable';
  } catch {}
  return null;
}

function activateXzpAgent() {
  try {
    const r = spawnSync('xzp', ['--agent-on'], { stdio: 'pipe', timeout: 10000, encoding: 'utf-8' });
    return r.status === 0;
  } catch {
    return false;
  }
}

function installSkillsFromPackage() {
  const packageSkillsDir = join(__dirname, '..', 'skills');
  const userSkillsDir = join(os.homedir(), '.config', 'opencode', 'skills');
  if (!existsSync(packageSkillsDir)) return 0;

  let copied = 0;
  for (const skillName of readdirSync(packageSkillsDir)) {
    const src = join(packageSkillsDir, skillName);
    const dst = join(userSkillsDir, skillName);
    try {
      mkdirSync(dst, { recursive: true });
      for (const entry of readdirSync(src)) {
        copyFileSync(join(src, entry), join(dst, entry));
      }
      copied++;
    } catch {}
  }
  return copied;
}

function installXzp() {
  const s = spinIndeterminate(1, 2, 'Instalando @nyxur/xzp (canal agent)...');
  try {
    const r = spawnSync('npm', ['install', '-g', '@nyxur/xzp@agent'], {
      stdio: 'pipe', timeout: 180000
    });
    if (r.status === 0) {
      s.succeed('@nyxur/xzp (agent) instalado correctamente');
      if (activateXzpAgent()) {
        console.log(`  ${successIcon()} ${green('Modo agente activado')}\n`);
      }
      return true;
    }
    s.fail('npm install @nyxur/xzp@agent falló');
    return false;
  } catch (e) {
    s.fail(`Error: ${e.message}`);
    return false;
  }
}

export async function cmdSetup(binDir, { auto = false } = {}) {
  printHeader();
  ensureDirs();

  const installedSkills = installSkillsFromPackage();
  if (installedSkills > 0) {
    console.log(`  ${successIcon()} ${green(`${installedSkills} skill(s) instalada(s) desde el paquete (update-opencode)`)}\n`);
  }

  initDefaultConfig();

  const xzpChannel = detectXzpChannel();

  if (!xzpChannel) {
    console.log(`${bold(yellow('▸ @nyxur/xzp · toolkit agente'))}`);
    console.log(`  ${dim('Toolkit de archivos, datos, red y ejecución para agentes (canal agent 2.x).')}\n`);
    if (auto || await confirm('¿Instalar @nyxur/xzp en modo agente?')) {
      installXzp();
    } else {
      console.log(`\n  ${warnIcon()} @nyxur/xzp no instalado. El agente XZP no tendrá su toolkit de respaldo.\n`);
    }
    console.log('');
  } else if (xzpChannel !== 'agent') {
    console.log(`${bold(yellow('▸ @nyxur/xzp · actualizar a modo agente'))}`);
    console.log(`  ${dim('Detectado xzp estable. El canal agent (2.x) añade herramientas de archivos y ejecución para el agente.')}\n`);
    if (auto || await confirm('¿Cambiar @nyxur/xzp al canal agent?')) {
      installXzp();
    } else {
      console.log(`\n  ${warnIcon()} Se mantiene xzp estable; el agente usará solo los atajos clásicos.\n`);
    }
    console.log('');
  } else {
    console.log(`  ${successIcon()} ${green('@nyxur/xzp en modo agente ya instalado')}\n`);
  }

  const binaryPath = getBinaryPath(binDir);
  const binCheck = checkBinary(binaryPath);
  const runner = getRunner();

  const needsMotor = isTermux && !runner;
  const needsBinary = !binCheck.ok;
  const skills = ['curl', 'tar', 'git', 'python3', 'unzip', 'rg', 'jq', 'yq'];
  const missingSkills = skills.filter(s => !checkPkg(s));

  if (!needsMotor && !needsBinary && missingSkills.length === 0) {
    console.log(`  ${successIcon()} ${green('Motor, binario y skills ya instalados.')}\n`);
    printStatusPanel(binDir);
    return true;
  }

  if (needsMotor) {
    console.log(`${bold(yellow('▸ Motor (glibc-repo + glibc-runner)'))}`);
    console.log(`  ${dim('Sin esto, el binario de OpenCode no puede ejecutarse en Termux.')}\n`);
    if (auto || await confirm('¿Instalar el motor?')) {
      const ok = installMotor();
      if (!ok) {
        console.log(`\n  ${failIcon()} ${red('No se pudo instalar el motor.')}`);
        console.log(`  ${dim('Instala manualmente: pkg install glibc-repo -y && pkg install glibc-runner -y')}\n`);
      }
    } else {
      console.log(`\n  ${warnIcon()} Motor no instalado. OpenCode no podrá ejecutarse.\n`);
    }
    console.log('');
  }

  if (missingSkills.length > 0) {
    console.log(`${bold(yellow('▸ Skills / Habilidades'))}`);
    console.log(`  ${dim('Paquetes: ' + missingSkills.join(', '))}`);
    console.log(`  ${dim('Permiten usar todas las funciones de OpenCode (búsqueda, scripts, etc.)')}\n`);
    if (auto || await confirm('¿Instalar las skills?')) {
      const ok = installSkills();
      if (!ok) {
        console.log(`\n  ${warnIcon()} Algunas skills no se pudieron instalar.\n`);
      }
    } else {
      console.log(`\n  ${warnIcon()} Skills no instaladas. OpenCode funcionará en modo básico.\n`);
    }
    console.log('');
  }

  if (needsBinary) {
    console.log(`${bold(yellow(`▸ Binario OpenCode (v${ENGINE_VERSION})`))}`);
    console.log(`  ${dim('Motor de OpenCode descargado desde GitHub.')}\n`);
    if (auto || await confirm('¿Descargar el binario?')) {
      const ok = downloadBinary(binDir);
      if (!ok) {
        console.log(`\n  ${failIcon()} ${red('No se pudo descargar el binario.')}`);
        console.log(`  ${dim('Descarga manual: https://github.com/anomalyco/opencode/releases')}\n`);
      }
    } else {
      console.log(`\n  ${failIcon()} ${red('Sin binario, OpenCode no puede funcionar.')}\n`);
    }
    console.log('');
  }

  printStatusPanel(binDir);

  console.log(`  ${successIcon()} ${green(bold('Instalación completada'))}`);
  console.log(`  ${dim('Ejecuta \'opencode\' para iniciar')}\n`);
  return true;
}

export async function interactiveSetup(binDir) {
  const binaryPath = getBinaryPath(binDir);
  const binCheck = checkBinary(binaryPath);
  const runner = getRunner();
  const needsBinary = !binCheck.ok;
  const needsRunner = isTermux && !runner;
  const skills = ['curl', 'tar', 'git', 'python3', 'unzip', 'rg', 'jq', 'yq'];
  const missingSkills = skills.filter(s => !checkPkg(s));

  if (!needsBinary && !needsRunner && missingSkills.length === 0) return true;

  console.log(box('CONFIGURACIÓN INCOMPLETA', [
    'Faltan componentes para ejecutar OpenCode.',
    '',
    needsRunner ? `${warnIcon()} Motor glibc (no instalado)` : '',
    needsBinary ? `${warnIcon()} Binario OpenCode (no descargado)` : '',
    missingSkills.length ? `${warnIcon()} Skills: ${missingSkills.join(', ')}` : '',
    '',
    'Puedo descargar e instalar todo automáticamente.',
  ].filter(Boolean), 'yellow'));
  console.log('');

  if (await confirm('¿Instalar los componentes faltantes ahora?', true)) {
    return cmdSetup(binDir, { auto: true });
  }

  console.log(`  ${warnIcon()} Instalación cancelada. Ejecuta: ${cyan('opencode setup')}\n`);
  return false;
}
