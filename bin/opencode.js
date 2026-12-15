#!/data/data/com.termux/files/usr/bin/node

/* ── OpenCode Launcher v1.18.18 ────────────────────────── */
/*  Entry point: detecta entorno, setup si falta, ejecuta    */

import { spawn, spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { existsSync, readFileSync } from 'fs';
import os from 'os';

import { VERSION, ENGINE_VERSION } from '../lib/version.js';
import { XDG_STATE } from '../lib/config.js';
import { dim, cyan, red, yellow, badge, chips, notice, gradient, paint, RGB } from '../lib/ui.js';
import { uiSettings, themePalette, bannerInterval } from '../lib/theme.js';
import { getPlatform, getArch, getRunner, isTermux, getEnv, prepareEngine } from '../lib/termux.js';
import { getBinaryPath, checkBinary } from '../lib/download.js';
import { handleSlashCommands, showVersion } from '../lib/commands.js';
import { interactiveSetup, cmdSetup } from '../lib/setup.js';
import { importAgentsFromMarkdown } from '../lib/agent.js';
import { cmdUpdate, checkUpdates, installPackage, shouldAskUpdate, markUpdateDeclined } from '../lib/update.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const BIN_DIR = join(__dirname, '..', 'bin');
const binaryPath = getBinaryPath(BIN_DIR);

const ART = [
  '███╗   ██╗██╗   ██╗██╗  ██╗██╗   ██╗██████╗ ',
  '████╗  ██║╚██╗ ██╔╝╚██╗██╔╝██║   ██║██╔══██╗',
  '██╔██╗ ██║ ╚████╔╝  ╚███╔╝ ██║   ██║██████╔╝',
  '██║╚██╗██║  ╚██╔╝   ██╔██╗ ██║   ██║██╔══██╗',
  '██║ ╚████║   ██║   ██╔╝ ██╗╚██████╔╝██║  ██║',
  '╚═╝  ╚═══╝   ╚═╝   ╚═╝  ╚═╝ ╚═════╝ ╚═╝  ╚═╝',
];

function bannerPalettes() {
  const t = themePalette(uiSettings.theme);
  return [
    [t.primary, t.secondary, t.accent],
    [t.secondary, t.teal, t.violet],
    [t.accent, t.primary, t.info],
    [t.teal, t.violet, t.secondary],
  ];
}

function showBanner() {
  const tty = !!process.stdout.isTTY;
  const mode = uiSettings.banner;
  if (mode === 'off') return () => {};

  const palettes = bannerPalettes();
  const render = (frame) => {
    const stops = palettes[frame % palettes.length];
    const art = ART.map(line => gradient(line, stops)).join('\n');
    const rule = paint('━'.repeat(49), { fg: RGB.subtle, dim: true });
    const status = chips([
      { text: `v${VERSION}`, kind: 'primary' },
      { text: `motor v${ENGINE_VERSION}`, kind: 'info' },
      { text: 'Termux/Android', kind: 'muted' },
      { text: 'nyxur', kind: 'accent' },
    ]);
    return `${art}\n${rule}\n  ${status}\n  ${dim('Escribe :nx help para el panel del launcher · el motor conserva sus comandos.')}\n${rule}`;
  };

  if (!tty || mode === 'static') {
    process.stdout.write(render(0) + '\n');
    return () => {};
  }

  const clear = '\x1b[1;1H\x1b[2J';
  process.stdout.write(clear + render(0));
  let frame = 0;
  const id = setInterval(() => {
    frame++;
    process.stdout.write(clear + render(frame));
  }, bannerInterval);

  return () => {
    clearInterval(id);
    process.stdout.write(clear + render(frame) + '\n');
  };
}

function ensureSetup() {
  return interactiveSetup(BIN_DIR);
}

function checkEngineVersion(binPath, engine) {
  try {
    const useRunner = engine?.mode === 'runner';
    const cmd = useRunner ? engine.runner : binPath;
    const args = useRunner ? [binPath, '--version'] : ['--version'];
    const result = spawnSync(cmd, args, {
      encoding: 'utf-8', timeout: 8000, stdio: 'pipe'
    });
    const out = (result.stdout || '').trim();
    if (out && !out.includes('unknown') && !out.includes(ENGINE_VERSION)) {
      console.log(` ${yellow('⚠')} Engine v${ENGINE_VERSION} esperado, binario reporta: ${out}`);
      console.log(` ${dim('  Ejecuta: :nx update (dentro del launcher) u opencode update')}\n`);
    }
  } catch {}
}

async function hasRunningService() {
  try {
    const service = JSON.parse(readFileSync(join(XDG_STATE, 'service.json'), 'utf8'));
    const pid = Number(service.pid);
    if (!pid || !service.url) return false;
    try { process.kill(pid, 0); } catch { return false; }
    const response = await fetch(service.url, { signal: AbortSignal.timeout(1000) });
    return response.status < 500;
  } catch {
    return false;
  }
}

async function ensureManagedService(binaryPath, runner, env) {
  if (await hasRunningService()) return;

  // Bun records the ELF loader as process.execPath when launched by grun.
  // Its own service bootstrap then runs `loader serve`, which treats serve
  // as a shared library. Start the service through grun first so the CLI
  // connects to the registered server instead of spawning that broken child.
  const serviceEnv = { ...env };
  delete serviceEnv.LD_LIBRARY_PATH;
  const daemon = spawn(runner, [binaryPath, 'serve', '--service'], {
    detached: true,
    stdio: 'ignore',
    env: serviceEnv,
  });
  daemon.unref();

  let launchError = null;
  daemon.once('error', error => { launchError = error; });
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (await hasRunningService()) return;
    if (launchError) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(launchError
    ? `No se pudo iniciar el servicio OpenCode: ${launchError.message}`
    : 'El servicio OpenCode no informó que estuviera listo en 15 segundos');
}

async function maybePromptUpdate() {
  if (!process.stdin.isTTY || process.env.OPENCODE_NO_UPDATE_PROMPT === '1') return;
  try {
    const { confirm } = await import('../lib/ui.js');
    const updates = await checkUpdates({ quick: true });

    /* 1) Paquete npm primero. */
    if (updates.package.updateAvailable) {
      if (!updates.package.isGlobal) {
        console.log(notice('info', `Paquete npm v${updates.package.latest} disponible (código fuente local; no se autoinstala).`));
        console.log('');
      } else if (shouldAskUpdate(`pkg:${updates.package.latest}`)) {
        console.log(`\n ${badge('NUEVA', 'warn')} Paquete ${updates.package.name} v${updates.package.latest} (actual v${updates.package.current}).`);
        if (await confirm('¿Actualizar primero el paquete npm?', true)) {
          const ok = await installPackage(updates.package.latest);
          if (ok) {
            console.log(notice('success', 'Paquete actualizado. Reinicia opencode para usar el nuevo launcher.'));
            console.log('');
            process.exit(0);
          }
        } else {
          markUpdateDeclined(`pkg:${updates.package.latest}`);
        }
      }
      return;
    }

    /* 2) Después el motor. */
    if (updates.engine.updateAvailable && shouldAskUpdate(`eng:${updates.engine.latest}`)) {
      console.log(`\n ${badge('NUEVA', 'warn')} Motor v${updates.engine.latest} disponible (actual v${updates.engine.current}).`);
      if (await confirm('¿Actualizar el motor ahora?', false)) {
        const code = await cmdUpdate(BIN_DIR, { engineOnly: true });
        if (code === 0) {
          console.log(notice('success', 'Motor actualizado. Reinicia opencode.'));
          console.log('');
          process.exit(0);
        }
      } else {
        markUpdateDeclined(`eng:${updates.engine.latest}`);
      }
    }
  } catch {}
}

function detectXzpVersion() {
  try {
    const r = spawnSync('xzp', ['-h'], { stdio: 'pipe', timeout: 8000, encoding: 'utf-8' });
    if (r.status !== 0) return null;
    const out = `${r.stdout || ''}${r.stderr || ''}`.replace(/\x1b\[[0-9;]*m/g, '');
    if (/xzp read <archivo>/i.test(out) && /xzp write <archivo>/i.test(out)) return 'agent';
    if (out.includes('(beta)')) return 'beta';
    return 'stable';
  } catch {
    return null;
  }
}

async function main() {
  const rawArgs = process.argv.slice(2);

  /* TMPDIR es obligatorio en Termux: /tmp suele ser EROFS. */
  if (!process.env.TMPDIR || !existsSync(process.env.TMPDIR)) {
    const candidates = [
      join(getEnv()?.TERMUX_PREFIX || '', 'tmp'),
      '/data/data/com.termux/files/usr/tmp',
    ].filter(Boolean);
    const found = candidates.find(p => existsSync(p));
    if (found) process.env.TMPDIR = found;
  }

  /* ── Flags ── */
  const bypassIndex = rawArgs.indexOf('--bypass');
  const isBypass = bypassIndex !== -1;
  if (isBypass) rawArgs.splice(bypassIndex, 1);

  const noBannerIndex = rawArgs.indexOf('--no-banner');
  const isNoBanner = noBannerIndex !== -1;
  if (noBannerIndex !== -1) rawArgs.splice(noBannerIndex, 1);

  const setupIndex = rawArgs.indexOf('setup');
  const isSetup = setupIndex !== -1;
  if (isSetup) rawArgs.splice(setupIndex, 1);

  const jsonIndex = rawArgs.indexOf('--json');
  const isJson = jsonIndex !== -1;
  if (jsonIndex !== -1) rawArgs.splice(jsonIndex, 1);

  const xzpVersion = detectXzpVersion();

  /* ── Comandos que no necesitan setup ── */
  const noSetupCommands = ['/help', '/version', '/doctor', '/changelog', '/clean', '/nx', ':nx'];
  const firstArg = (rawArgs[0] || '').toLowerCase();
  const isPackageLaunch = firstArg.startsWith(':nx:')
    || (firstArg.startsWith(':') && firstArg.length > 1);
  const isNoSetupCmd = !!firstArg && (noSetupCommands.includes(firstArg) || isPackageLaunch);

  /* ── Setup directo ── */
  if (isSetup) {
    const { ensureDirs } = await import('../lib/config.js');
    ensureDirs();
    await cmdSetup(BIN_DIR, xzpVersion);
    process.exit(0);
  }

  /* ── Flags de info ── */
  if (rawArgs[0] === '--version' || rawArgs[0] === '-v') {
    showVersion(isJson);
    process.exit(0);
  }
  if (rawArgs[0] === '--help' || rawArgs[0] === '-h') {
    const { showHelp } = await import('../lib/commands.js');
    showHelp();
    process.exit(0);
  }

  /* ── Comandos slash ── */
  if (await handleSlashCommands(rawArgs, process.cwd(), { json: isJson })) {
    process.exit(0);
  }

  /* ── Actualización del motor ── */
  const updateCmd = (rawArgs[0] || '').toLowerCase();
  if (['update', 'upgrade', 'self-update', 'update-engine'].includes(updateCmd)) {
    process.exit(await cmdUpdate(BIN_DIR, {
      checkOnly: rawArgs.includes('--check'),
      force: rawArgs.includes('--force'),
      packageOnly: rawArgs.includes('--package'),
      engineOnly: rawArgs.includes('--engine'),
    }));
  }

  /* ── Flag --agent ── */
  let agentFlag = null;
  const agentIdx = rawArgs.indexOf('--agent');
  if (agentIdx !== -1 && rawArgs[agentIdx + 1]) {
    agentFlag = rawArgs[agentIdx + 1];
    rawArgs.splice(agentIdx, 2);
  }

  /* ── Detectar si hay mensaje y usar 'run' ── */
  const hasMessage = rawArgs.length > 0 && rawArgs.some(a => !a.startsWith('-'));
  const subcommands = ['run', 'agent', 'session', 'models', 'providers', 'upgrade', 'uninstall', 'serve', 'web', 'export', 'import', 'github', 'pr', 'db', 'plugin', 'mcp', 'acp', 'debug', 'completion'];
  const hasSubcommand = rawArgs.length > 0 && !rawArgs[0].startsWith('-') && subcommands.includes(rawArgs[0]);
  if (hasMessage && !hasSubcommand) {
    rawArgs.unshift('run');
  }

  /* ── Setup interactivo si faltan componentes ── */
  if (!isNoSetupCmd) {
    await ensureSetup();
  }

  /* ── Verificar binario ── */
  const binCheck = checkBinary(binaryPath);
  if (!binCheck.ok) {
    console.log(`\n ${red('✘ Motor no encontrado.')}`);
    console.log(`   Ejecuta: ${cyan('opencode setup')}`);
    console.log(`   O descarga manual: https://github.com/anomalyco/opencode/releases\n`);
    process.exit(1);
  }

  const engine = prepareEngine(binaryPath);
  if (engine.mode === 'error') {
    console.log(`\n ${red('✘ No se pudo preparar el motor OpenCode.')}`);
    console.log(`   ${dim('Causa:')} ${engine.reason === 'missing_runner'
      ? 'no se encontró grun (glibc-runner)'
      : 'no se pudo preparar el motor para Termux'}`);
    console.log(`   ${dim('Solución:')} ejecuta ${cyan('opencode setup')} (instala glibc-runner/patchelf)\n`);
    process.exit(1);
  }
  checkEngineVersion(binaryPath, engine);
  await maybePromptUpdate();

  /* ── Banner (solo en terminal interactiva y si está activo) ── */
  if (!isNoBanner && process.stdout.isTTY && uiSettings.banner !== 'off') {
    const stopBanner = showBanner();
    await new Promise(r => setTimeout(r, 800));
    stopBanner();
  }

  /* ── Ejecutar binario ── */
  let spawnCmd = binaryPath;
  let spawnArgs = rawArgs;

  if (engine.mode === 'runner') {
    spawnCmd = engine.runner;
    spawnArgs = [binaryPath, ...rawArgs];
  }

  if (agentFlag) {
    spawnArgs.push('--agent', agentFlag);
  }

  const { resolveConfigPath } = await import('../lib/config.js');
  const configPath = resolveConfigPath(process.cwd());

  const env = {
    ...process.env,
    PATH: `${process.env.PATH}:${join(getEnv().TERMUX_PREFIX, 'bin')}`,
    OPENCODE_MANAGED_BY_NYXUR: '1',
    OPENCODE_DISABLE_AUTOUPDATE: '1',
    OPENCODE_CONFIG: configPath,
    XZP_VERSION: xzpVersion || '',
    XZP_AGENT_MODE: process.env.XZP_AGENT_MODE || '1',
    XZP_NO_COLOR: process.env.XZP_NO_COLOR || '1',
    TERM: process.env.TERM || 'xterm-256color'
  };

  if (isBypass) {
    const { loadConfig } = await import('../lib/config.js');
    const { config } = loadConfig(process.cwd());
    config.permission = {
      bash: 'allow', edit: 'allow', read: 'allow',
      write: 'allow', external_directory: 'allow'
    };
    env.OPENCODE_CONFIG_CONTENT = JSON.stringify(config);
  }

  if (engine.mode === 'runner' && !rawArgs.includes('serve')) {
    await ensureManagedService(binaryPath, engine.runner, env);
  }

  const child = spawn(spawnCmd, spawnArgs, { stdio: 'inherit', env });
  child.on('exit', (code) => process.exit(code || 0));
  child.on('error', (err) => {
    console.error(`\n ${red('Error al iniciar OpenCode:')} ${err.message}`);
    console.log(` ${dim('Binario: ' + binaryPath)}`);
    console.log(` ${dim('Ejecuta: opencode setup')}\n`);
    process.exit(1);
  });
}

main().catch(err => {
  console.error(`\n ${red('Error fatal:')} ${err.message}\n`);
  process.exit(1);
});
