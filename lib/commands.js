/* ── Comandos slash y utilidades ─────────────────────────── */
import { VERSION, ENGINE_VERSION, DEFAULT_PROVIDER, DEFAULT_MODEL } from './version.js';
import { colors, box, successIcon, failIcon, warnIcon, infoIcon, dim, bold, green, cyan, yellow, red, magenta, question, confirm, printStatus, divider, table, PASTEL, notice, badge, chips, panel, sectionTitle, kv } from './ui.js';
import { listAgents, createAgent, deleteAgent, renameAgent, importAgentsFromMarkdown, getAgentsConfig, agentSummary } from './agent.js';
import { resolveConfigPath, loadConfig } from './config.js';
import { getBinaryPath, checkBinary, downloadBinary, installMotor, installSkills, cleanCache } from './download.js';
import { getPlatform, getArch, getRunner, checkPkg, isTermux, getEnv, getNodeVersion } from './termux.js';
import { cmdSetup } from './setup.js';
import { cmdUpdate } from './update.js';
import {
  loadUiSettings, saveUiSettings, resetUiSettings, themePalette,
  THEMES, SPINNERS, BARS, BANNERS, GLYPH_SETS, DEFAULT_UI, UI_FILE,
} from './uiconfig.js';
import { colorEnabled } from './theme.js';
import { existsSync, unlinkSync, chmodSync, readdirSync, statSync } from 'fs';
import { spawnSync } from 'child_process';
import { join } from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const BIN_DIR = join(__dirname, '..', 'bin');
const binaryPath = getBinaryPath(BIN_DIR);

/* Comandos que pertenecen al launcher. El resto de comandos con "/"
 * se dejan pasar intactos al motor para no secuestrar su interfaz. */
const PACKAGE_COMMANDS = new Set([
  'help', 'version', 'changelog', 'setup', 'update', 'upgrade', 'update-engine',
  'doctor', 'create-agent', 'agents', 'delete-agent', 'rename-agent',
  'import-agents', 'fix-perms', 'clean', 'bypass', 'ui',
]);

const CHANGELOG = [
  { version: '2.6.7', changes: [
    'Paquete sincronizado con OpenCode v2.6.7; binario arm64 integrado para Termux',
    'Parcheo del intérprete glibc ejecutado bajo grun en Termux',
    'README renovado con iconografía original de Soi, Rena y Nagí y recursos de release',
  ]},
  { version: '2.3.0', changes: [
    'Integración interna de xzp cambiada al canal agent (v2.x): toolkit de archivos, datos, red y ejecución',
    'Reglas del agente XZP reescritas para usar xzp nativamente y como respaldo de OpenCode',
    'Modo agente activado internamente (XZP_AGENT_MODE=1) y persistido con xzp --agent-on',
    'El setup instala @nyxur/xzp@agent y actualiza instalaciones estables al canal agent',
    'Detección del toolkit xzp por capacidades (read/write/ls), sin depender del número de versión',
    'README rediseñado: hero SVG, flujo de setup y tablero del agente XZP',
  ]},
  { version: '2.2.0', changes: [
    'Personalización visual desde la interfaz con :nx ui (menú interactivo y vista previa)',
    'Temas de color: Nebulosa, Aurora, Atardecer, Matrix y Monocromo',
    'Animaciones configurables: on/off, velocidad 1-4 y estilo de spinner (braille, dots, line, pulse, blocks)',
    'Barras de progreso con estilo degradado, sólido o ASCII',
    'Banner configurable: animado, estático o desactivado',
    'Conjunto de glifos redondeado o ASCII para terminales básicas',
    'Preferencias persistentes en nyxur-ui.json y flag --no-anim',
  ]},
  { version: '2.1.0', changes: [
    'Sistema híbrido: prefijo canónico :nx y alias /; los comandos desconocidos pasan intactos al motor',
    'La ayuda del launcher muestra también la ayuda nativa del motor sin taparla',
    'Actualización en orden seguro: primero el paquete npm, después el motor',
    'Descargas con progreso real (bytes, velocidad y ETA) usando HTTPS nativo',
    'Nuevo tema visual truecolor: paneles redondeados, degradados, badges y avisos',
    'Spinners y barras con animación suave, ETA y modo silencioso para scripts',
  ]},
  { version: '2.0.0', changes: [
    'Motor actualizado a OpenCode v2.4.4 (arquitectura cliente/servidor)',
    'Corregido el fallo "serve: cannot open shared object file" en Termux',
    'El binario se parchea con patchelf (solo intérprete glibc) y se ejecuta directo',
    'Evita lanzar el servicio interno a través de ld.so (causa raíz del error)',
    'Autoactualización adaptada: descarga, parchea y verifica en modo directo',
    'Modelo por defecto actualizado a opencode/deepseek-v4.1-flash-free',
  ]},
  { version: '1.19.4', changes: [
    'Motor actualizado a v1.19.4 (binario arm64 verificado con grun)',
    'Autoactualización integrada: opencode update / --check / --force',
    'Descarga, verificación y reemplazo atómico con rollback temporal',
    'setup-opencode.sh incluido dentro del paquete y fallback con reintento',
    'El setup detecta skills, motor y binario faltantes e instala todo',
    'Autoupdate interno del binario desactivado para evitar errores en Termux',
  ]},
  { version: '1.18.18', changes: [
    'Engine v1.18.18: binario arm64 oficial desde GitHub',
    'Corregida la versión del paquete (1.19.0 → 1.18.18)',
    'Instalación del motor: glibc-repo y glibc-runner por separado',
    'Sistema de recuperación: fallback a setup-opencode.sh sin re-descargar opencode',
    'Comando /update eliminado: ahora se actualiza con la skill update-opencode',
  ]},
  { version: '1.18.3', changes: [
    'Versión unificada: motor integrado + skills modulares',
    'Setup interactivo con preguntas guiadas',
    'Motor (glibc-runner) y binario descargables por separado',
    'UI mejorada con boxes consistentes',
    'Proveedor por defecto: OpenCode (Zen)',
    'Modelo por defecto: opencode/deepseek-v4-flash-free (gratis)',
    'Agente XZP oficial con 30 reglas personalizadas',
    'Config por defecto incluido en el paquete (lib/default-config.jsonc)',
    'Auto-instalación de @nyxur/xzp durante setup',
    'Nuevo comando: /rename-agent',
    'Nuevo comando: /clean para limpiar caché',
    'Mejor parsing de agentes desde .md',
    'Validación de nombres de agentes',
    'Detección automática de mensajes para modo run',
  ]},
  { version: '1.18.1', changes: [
    'Nuevo comando: opencode setup — instalación interactiva',
    'Paquete npm reducido: 156MB → 54kB (sin binario)',
    'Launcher redirige a opencode setup si faltan componentes',
    'Soporte mejorado para skills (git, python, unzip)',
  ]},
  { version: '1.18.0', changes: [
    'Versión centralizada en lib/version.js',
    'Flag --no-banner para modo scripting',
    'Chequeo de versión del engine vs launcher',
    'Comando /changelog con historial de cambios',
    'Comando /doctor --fix repara automáticamente',
  ]},
  { version: '1.17.4', changes: [
    'Soporte multi-arquitectura (arm64, x64, arm)',
    'Sistema de agentes con sub-agentes',
    'Comandos slash: /create-agent, /agents, /delete-agent',
    'Diagnóstico /doctor',
    'Modo bypass con --bypass',
  ]},
  { version: '1.17.2', changes: [
    'Primera versión estable para Termux',
    'Instalación simplificada de dependencias',
  ]},
];

function engineNativeHelp(maxLines = 16) {
  try {
    const r = spawnSync(binaryPath, ['--help'], { encoding: 'utf-8', timeout: 8000 });
    const out = String(r.stdout || '').replace(/\x1b\[[0-9;]*m/g, '').trim();
    if (r.status === 0 && out) return out.split('\n').slice(0, maxLines);
  } catch {}
  return null;
}

export function showHelp() {
  console.log(panel('NYXUR · COMANDOS', [
    `${badge('HÍBRIDO', 'primary')} ${dim('el launcher y el motor conviven sin taparse')}`,
  ], {
    style: 'primary',
    subtitle: 'Canónico: :nx <cmd>  ·  Los comandos con / siguen siendo alias.',
    footer: 'Si un comando no pertenece al paquete, pasa intacto al motor.',
  }));
  console.log('');

  const sections = [
    ['Sistema', [
      [':nx setup', 'Instalación interactiva del sistema'],
      [':nx update', 'Paquete npm primero, motor después (--check solo verifica)'],
      [':nx doctor', 'Diagnóstico completo (--fix repara)'],
      [':nx fix-perms', 'Reparar permisos del sistema'],
      [':nx clean', 'Limpiar archivos temporales y caché'],
      [':nx version', 'Información de la versión'],
      [':nx changelog', 'Historial de cambios'],
      [':nx help', 'Mostrar esta ayuda'],
    ]],
    ['Apariencia', [
      [':nx ui', 'Personalizar temas, animaciones y visualización'],
      [':nx ui theme <tema>', 'Elegir tema (nebula, aurora, sunset, matrix, mono)'],
      [':nx ui animations on|off', 'Activar o desactivar animaciones'],
      [':nx ui speed <1-4>', 'Velocidad de las animaciones'],
      [':nx ui spinner <estilo>', 'braille, dots, line, pulse, blocks'],
      [':nx ui bar <estilo>', 'Estilo de barra: gradient, solid, ascii'],
      [':nx ui banner <modo>', 'Banner: animated, static, off'],
      [':nx ui reset', 'Restablecer apariencia por defecto'],
    ]],
    ['Agentes', [
      [':nx agents', 'Listar agentes configurados'],
      [':nx create-agent', 'Crear un agente personalizado'],
      [':nx delete-agent', 'Eliminar un agente existente'],
      [':nx rename-agent', 'Renombrar un agente existente'],
      [':nx import-agents', 'Importar agentes desde archivos .md'],
    ]],
    ['Acciones', [
      [':nx bypass', 'Iniciar con permisos totales'],
    ]],
  ];

  for (const [title, items] of sections) {
    console.log(`  ${sectionTitle(title)}`);
    for (const [cmd, desc] of items) {
      console.log(`    ${cyan(cmd.padEnd(26))}${dim(desc)}`);
    }
    console.log('');
  }

  console.log(`  ${sectionTitle('Flags')}`);
  table([
    { label: '--bypass', value: 'Permisos totales (bash, edit, read, etc.)' },
    { label: '--no-banner', value: 'Omitir banner animado' },
    { label: '--no-anim', value: 'Desactivar animaciones en esta ejecución' },
    { label: '--agent <name>', value: 'Usar un agente específico' },
    { label: '--version, -v', value: 'Mostrar versión' },
    { label: '--help, -h', value: 'Mostrar ayuda' },
    { label: '--json', value: 'Salida en formato JSON (para version)' },
    { label: '--package', value: 'En update: solo el paquete npm' },
    { label: '--engine', value: 'En update: solo el motor' },
  ]);
  console.log('');
  console.log(notice('tip', `Alias rápido: ${cyan('/help')} · ${cyan('/update')} · ${cyan('/doctor')}`));
  console.log('');

  const native = engineNativeHelp();
  if (native) {
    console.log(`  ${sectionTitle('Motor nativo')} ${dim('(opencode --help)')}`);
    for (const line of native) console.log(`    ${dim(line)}`);
    console.log(`    ${dim('… lista completa: opencode --help')}`);
    console.log('');
  } else {
    console.log(notice('info', `Ayuda nativa del motor: ${cyan('opencode --help')}`));
    console.log('');
  }
}

export function showChangelog() {
  console.log(panel('HISTORIAL DE CAMBIOS', [
    `${badge(`v${VERSION}`, 'primary')} ${dim('versión instalada')}`,
  ], {
    style: 'primary',
    subtitle: 'Cada versión, sus cambios y el porqué.',
  }));
  console.log('');
  for (const entry of CHANGELOG) {
    const isCurrent = entry.version === VERSION;
    const tag = isCurrent ? ` ${badge('ACTUAL', 'success')}` : '';
    console.log(`  ${bold(cyan('v' + entry.version))}${tag}`);
    for (const change of entry.changes) {
      console.log(`    ${green('•')} ${change}`);
    }
    console.log('');
  }
}

/* ── Apariencia del launcher (:nx ui) ────────────────────── */

function uiPaint(rgb, text, { bold: isBold = false, dim: isDim = false } = {}) {
  if (!colorEnabled || !rgb) return String(text);
  let codes = '';
  if (isBold) codes += '\x1b[1m';
  if (isDim) codes += '\x1b[2m';
  return `${codes}\x1b[38;2;${rgb[0]};${rgb[1]};${rgb[2]}m${text}\x1b[0m`;
}

function uiSummaryLines(s) {
  const anim = s.animations ? green('activadas') : yellow('desactivadas');
  return [
    `${badge('TEMA', 'primary')} ${bold(THEMES[s.theme].label)} ${dim(`(${s.theme})`)}`,
    `${badge('ANIM', 'info')} ${anim} ${dim(`· velocidad ${s.speed}/4`)}`,
    `${badge('SPINNER', 'accent')} ${s.spinner} ${dim('· barra')} ${s.bar}`,
    `${badge('BANNER', 'muted')} ${s.banner} ${dim('· glifos')} ${s.glyphs}`,
    dim(`Archivo: ${UI_FILE}`),
  ];
}

function renderUiPreview(s) {
  const t = themePalette(s.theme);
  const rule = uiPaint(t.primary, '━'.repeat(46));
  console.log(rule);
  console.log(`  ${uiPaint(t.primary, THEMES[s.theme].label, { bold: true })} ${uiPaint(t.subtle, `· tema ${s.theme}`, { dim: true })}`);
  console.log(`  ${uiPaint(t.info, '● info')} ${uiPaint(t.success, '● ok')} ${uiPaint(t.warn, '● warn')} ${uiPaint(t.error, '● error')}`);
  const frames = SPINNERS[s.spinner] || SPINNERS.braille;
  console.log(`  ${uiPaint(t.secondary, frames.join(' '))} ${uiPaint(t.subtle, `spinner: ${s.spinner}`, { dim: true })}`);
  const width = 20;
  const filled = Math.round(width * 0.6);
  const fill = s.bar === 'ascii' ? '=' : '█';
  const empty = s.bar === 'ascii' ? '-' : '░';
  const stops = [t.primary, t.secondary, t.teal];
  let bar = '';
  for (let i = 0; i < width; i++) {
    if (i < filled) {
      const color = s.bar === 'solid' ? t.primary : stops[i % stops.length];
      bar += uiPaint(color, fill);
    } else {
      bar += uiPaint(t.subtle, empty, { dim: true });
    }
  }
  console.log(`  ${bar} ${uiPaint(t.subtle, `barra: ${s.bar}`, { dim: true })}`);
  console.log(rule);
}

function printUiSummary(s) {
  console.log(panel('APARIENCIA DEL LAUNCHER', uiSummaryLines(s), {
    style: 'primary',
    subtitle: 'Personaliza animaciones y visualización desde la interfaz.',
    footer: 'Ejemplos: :nx ui theme aurora · :nx ui animations off · :nx ui --json',
  }));
  console.log('');
}

function uiUsage() {
  console.log(notice('info', `Uso: ${cyan(':nx ui')} (interactivo) · ${cyan(':nx ui theme aurora')} · ${cyan(':nx ui speed 2')}`));
  console.log(dim('  Claves: theme, animations, speed (1-4), spinner, bar, banner, glyphs, reset'));
  console.log(dim(`  Temas: ${Object.keys(THEMES).join(', ')}`));
  console.log('');
}

function applyUiOption(s, key, value) {
  const k = String(key || '').toLowerCase();
  const v = String(value ?? '').toLowerCase();
  switch (k) {
    case 'theme':
      if (!THEMES[v]) return false;
      s.theme = v; return true;
    case 'animations': case 'anim':
      s.animations = !(v === 'off' || v === 'false' || v === '0' || v === 'no');
      return true;
    case 'speed': {
      const n = parseInt(v, 10);
      if (!Number.isFinite(n) || n < 1 || n > 4) return false;
      s.speed = n; return true;
    }
    case 'spinner':
      if (!SPINNERS[v]) return false;
      s.spinner = v; return true;
    case 'bar': case 'bar-style':
      if (!BARS.includes(v)) return false;
      s.bar = v; return true;
    case 'banner':
      if (!BANNERS.includes(v)) return false;
      s.banner = v; return true;
    case 'glyphs': case 'glyph':
      if (!GLYPH_SETS.includes(v)) return false;
      s.glyphs = v; return true;
    default:
      return false;
  }
}

async function chooseUiOption(title, entries) {
  console.log(`  ${sectionTitle(title)}`);
  entries.forEach(([id, label], i) => {
    console.log(`    ${cyan(String(i + 1).padStart(2))}) ${label} ${dim(`(${id})`)}`);
  });
  const answer = (await question(' Número: ')).trim().toLowerCase();
  if (!answer) return null;
  const n = parseInt(answer, 10);
  if (Number.isFinite(n) && n >= 1 && n <= entries.length) return entries[n - 1][0];
  if (entries.some(([id]) => id === answer)) return answer;
  return null;
}

async function interactiveUi(initial) {
  let draft = { ...initial };
  while (true) {
    console.log('');
    console.log(panel('APARIENCIA DEL LAUNCHER', uiSummaryLines(draft), {
      style: 'primary',
      subtitle: 'Ajusta y previsualiza. Los cambios se aplican al guardar.',
    }));
    console.log('');
    renderUiPreview(draft);
    console.log('');
    console.log(`  ${sectionTitle('Opciones')}`);
    console.log(`    ${cyan('1')} Tema ${dim(`(${THEMES[draft.theme].label})`)}`);
    console.log(`    ${cyan('2')} Animaciones ${draft.animations ? green('ON') : yellow('OFF')}`);
    console.log(`    ${cyan('3')} Estilo de spinner ${dim(`(${draft.spinner})`)}`);
    console.log(`    ${cyan('4')} Estilo de barra ${dim(`(${draft.bar})`)}`);
    console.log(`    ${cyan('5')} Banner ${dim(`(${draft.banner})`)}`);
    console.log(`    ${cyan('6')} Velocidad ${dim(`(${draft.speed}/4)`)}`);
    console.log(`    ${cyan('7')} Glifos ${dim(`(${draft.glyphs})`)}`);
    console.log(`    ${cyan('8')} Restablecer valores`);
    console.log(`    ${cyan('g')} Guardar y salir    ${cyan('q')} Salir sin guardar`);
    console.log('');
    const choice = (await question(' Opción: ')).trim().toLowerCase();

    if (!choice) continue;
    if (choice === 'q' || choice === 'salir') {
      console.log(notice('info', 'Cambios descartados.'));
      console.log('');
      return;
    }
    if (choice === 'g' || choice === 'guardar' || choice === 's') {
      saveUiSettings(draft);
      console.log(notice('success', 'Apariencia guardada. Se aplicará al reiniciar el launcher.'));
      console.log('');
      return;
    }

    switch (choice) {
      case '1': {
        const theme = await chooseUiOption('Tema', Object.keys(THEMES).map(k => [k, THEMES[k].label]));
        if (theme) draft.theme = theme;
        break;
      }
      case '2':
        draft.animations = !draft.animations;
        break;
      case '3': {
        const spinner = await chooseUiOption('Spinner', Object.keys(SPINNERS).map(k => [k, k]));
        if (spinner) draft.spinner = spinner;
        break;
      }
      case '4': {
        const bar = await chooseUiOption('Barra', BARS.map(k => [k, k]));
        if (bar) draft.bar = bar;
        break;
      }
      case '5': {
        const banner = await chooseUiOption('Banner', BANNERS.map(k => [k, k]));
        if (banner) draft.banner = banner;
        break;
      }
      case '6': {
        const answer = (await question(' Velocidad 1-4: ')).trim();
        const n = parseInt(answer, 10);
        if (Number.isFinite(n) && n >= 1 && n <= 4) draft.speed = n;
        break;
      }
      case '7': {
        const glyphs = await chooseUiOption('Glifos', GLYPH_SETS.map(k => [k, k]));
        if (glyphs) draft.glyphs = glyphs;
        break;
      }
      case '8':
        draft = { ...DEFAULT_UI };
        break;
      default:
        break;
    }
  }
}

export async function cmdUi(args = [], options = {}) {
  const json = !!options.json;
  const clean = args.filter(a => a !== '--json');
  let current = loadUiSettings();

  if (json && clean.length === 0) {
    console.log(JSON.stringify(current, null, 2));
    return true;
  }

  if (clean.length === 0) {
    if (!process.stdin.isTTY) { printUiSummary(current); return true; }
    await interactiveUi(current);
    return true;
  }

  const [key, ...restValues] = clean;
  const value = restValues.join(' ').trim();

  if (key.toLowerCase() === 'reset') {
    current = resetUiSettings();
    console.log(notice('success', 'Apariencia restablecida a los valores por defecto.'));
    console.log('');
    printUiSummary(current);
    return true;
  }

  if (!value) { uiUsage(); return true; }
  if (!applyUiOption(current, key, value)) { uiUsage(); return true; }

  saveUiSettings(current);
  console.log(notice('success', `Apariencia actualizada: ${bold(key)} = ${cyan(value)}`));
  console.log('');
  printUiSummary(current);
  return true;
}

export function showVersion(json = false) {
  const binCheck = checkBinary(binaryPath);
  const runner = getRunner();

  const data = {
    package: '@nyxur/opencode',
    version: VERSION,
    engine: ENGINE_VERSION,
    binary: binCheck.ok ? {
      path: binaryPath,
      size: `${(binCheck.size / 1024 / 1024).toFixed(1)} MB`,
      executable: true,
    } : null,
    binaryStatus: binCheck.ok ? 'ok' : binCheck.reason,
    environment: {
      platform: os.platform(),
      arch: os.arch(),
      node: process.version,
      termux: isTermux,
      prefix: isTermux ? getEnv().TERMUX_PREFIX : null,
      runner: runner || null,
    },
    config: resolveConfigPath(process.cwd()),
  };

  if (json) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }

  console.log(panel('INFORMACIÓN DE VERSIÓN', [
    chips([
      { text: `paquete v${VERSION}`, kind: 'primary' },
      { text: `motor v${ENGINE_VERSION}`, kind: 'info' },
    ]),
  ], {
    style: 'primary',
    subtitle: `${DEFAULT_PROVIDER}/${DEFAULT_MODEL}`,
  }));
  console.log('');
  table([
    { label: 'Paquete:', value: `${bold(cyan('@nyxur/opencode'))} ${green('v' + VERSION)}` },
    { label: 'Motor:', value: `v${ENGINE_VERSION}` },
    { label: 'Modelo:', value: `${DEFAULT_PROVIDER}/${DEFAULT_MODEL}` },
    { label: 'Node:', value: process.version },
    { label: 'Plataforma:', value: `${os.platform()} ${os.arch()}` },
  ]);
  console.log('');

  if (binCheck.ok) {
    printStatus('Binario OpenCode', true, `${(binCheck.size / 1024 / 1024).toFixed(1)} MB`);
    table([{ label: 'Path:', value: dim(binaryPath) }]);
  } else {
    printStatus('Binario OpenCode', false, binCheck.reason);
  }

  if (isTermux) {
    table([
      { label: 'Termux:', value: getEnv().TERMUX_PREFIX },
      { label: 'Runner:', value: runner ? dim(runner) : yellow('No instalado') },
    ]);
  }

  table([{ label: 'Config:', value: dim(resolveConfigPath(process.cwd())) }]);
  console.log('');
  console.log(notice('tip', `Actualización segura: ${cyan('opencode update')} · paquete npm primero, motor después`));
  console.log('');
}

export function showDoctor(cwd, fix = false) {
  console.log(box(fix ? 'DIAGNÓSTICO — MODO REPARACIÓN' : 'DIAGNÓSTICO DEL SISTEMA', [], 'cyan'));
  console.log('');

  const checks = [];
  const fixes = [];

  checks.push({
    name: 'Entorno Termux',
    ok: isTermux,
    detail: isTermux ? `PREFIX: ${getEnv().TERMUX_PREFIX}` : 'No detectado'
  });

  checks.push({
    name: 'Node.js',
    ok: true,
    detail: process.version
  });

  const runner = getRunner();
  const needsRunner = isTermux && !runner;
  checks.push({
    name: 'Motor (glibc-runner)',
    ok: !!runner,
    detail: runner ? `Disponible: ${runner}` : 'No instalado'
  });
  if (needsRunner && fix) fixes.push(() => installMotor());

  const binCheck = checkBinary(binaryPath);
  checks.push({
    name: 'Binario OpenCode',
    ok: binCheck.ok,
    detail: binCheck.ok ? `${(binCheck.size / 1024 / 1024).toFixed(1)} MB` : `Falta: ${binCheck.reason}`
  });
  if (!binCheck.ok && fix) fixes.push(() => {
    console.log(`   ${yellow('➜')} Descargando binario...\n`);
    downloadBinary(BIN_DIR);
  });

  const configPath = resolveConfigPath(cwd);
  const { config } = loadConfig(cwd);
  checks.push({
    name: 'Configuración',
    ok: !!configPath,
    detail: Object.keys(config).length > 0 ? `${configPath} (${Object.keys(config).length} claves)` : `${configPath} (vacía)`
  });

  const agentCount = Object.keys(getAgentsConfig(config) || {}).length;
  checks.push({
    name: 'Agentes',
    ok: agentCount > 0,
    detail: agentCount > 0 ? `${agentCount} agente(s)` : 'Ninguno'
  });

  const skills = ['curl', 'tar', 'git', 'python3', 'unzip', 'rg', 'jq', 'yq'];
  const installedSkills = skills.filter(s => checkPkg(s));
  checks.push({
    name: 'Skills',
    ok: installedSkills.length === skills.length,
    detail: `${installedSkills.length}/${skills.length} instaladas`
  });
  if (installedSkills.length < skills.length && fix) fixes.push(() => installSkills());

  for (const c of checks) {
    printStatus(c.name, c.ok, c.detail);
  }

  const passed = checks.filter(c => c.ok).length;
  console.log(`\n  ${bold('Resumen:')} ${passed}/${checks.length} checks pasados\n`);

  if (fix && fixes.length > 0) {
    console.log(box(`REPARANDO ${fixes.length} PROBLEMA(S)...`, [], 'yellow'));
    console.log('');
    for (const fixFn of fixes) {
      try { fixFn(); } catch (e) {
        console.log(`  ${failIcon()} ${red('Error en reparación: ' + e.message)}`);
      }
    }
    console.log(`\n  ${successIcon()} ${green(bold('Reparación completada. Ejecuta /doctor para verificar'))}\n`);
  } else if (fix && fixes.length === 0) {
    console.log(`  ${successIcon()} ${green(bold('No hay problemas que reparar'))}\n`);
  }
}

export function cmdFixPerms(cwd) {
  console.log(box('REPARAR PERMISOS', [], 'cyan'));
  console.log('');

  const paths = [
    { desc: 'Binario OpenCode', path: binaryPath, mode: 0o755 },
    { desc: 'Directorio bin/', path: BIN_DIR, mode: 0o755 },
    { desc: 'Directorio de trabajo', path: cwd, mode: 0o755 },
    { desc: 'Config XDG', path: join(os.homedir(), '.config', 'opencode'), mode: 0o755 }
  ];

  for (const { desc, path, mode } of paths) {
    try {
      if (existsSync(path)) {
        chmodSync(path, mode);
        console.log(`  ${successIcon()} ${desc}: ${dim('permisos corregidos')}`);
      } else {
        console.log(`  ${warnIcon()} ${desc}: ${dim('no existe')}`);
      }
    } catch (e) {
      console.log(`  ${failIcon()} ${desc}: ${e.message}`);
    }
  }

  if (isTermux && !getRunner()) {
    console.log('');
    installMotor();
  }

  console.log(`\n  ${successIcon()} ${green(bold('Proceso completado'))}\n`);
}

export async function cmdClean() {
  console.log(box('LIMPIAR CACHÉ', [], 'cyan'));
  console.log('');

  const tmpDir = os.tmpdir();
  const tmpFiles = readdirSync(tmpDir).filter(f => f.startsWith('opencode-'));
  let cleaned = 0;
  let freed = 0;

  for (const file of tmpFiles) {
    try {
      const filePath = join(tmpDir, file);
      const stat = statSync(filePath);
      freed += stat.size;
      unlinkSync(filePath);
      cleaned++;
      console.log(`  ${successIcon()} ${dim(file)}`);
    } catch {}
  }

  const cacheCleaned = await cleanCache();
  cleaned += cacheCleaned;

  if (cleaned === 0) {
    console.log(`  ${infoIcon()} No hay archivos temporales que limpiar\n`);
  } else {
    const freedMB = (freed / 1024 / 1024).toFixed(1);
    console.log(`\n  ${successIcon()} ${green(`${cleaned} archivo(s) eliminado(s), ${freedMB} MB liberados`)}\n`);
  }
}

function parseInvocation(args) {
  const first = args[0];
  if (!first) return null;
  const lower = first.toLowerCase();

  if (lower === ':nx' || lower === '/nx') {
    if (args[1]) {
      return {
        namespace: 'nx',
        name: args[1].replace(/^[:/]+/, '').toLowerCase(),
        rest: args.slice(2),
        consumed: 2,
      };
    }
    return { namespace: 'nx', name: 'help', rest: [], consumed: 1 };
  }
  if (lower.startsWith(':nx:')) {
    return { namespace: 'nx', name: lower.slice(4), rest: args.slice(1), consumed: 1 };
  }
  if (first.startsWith(':')) {
    return { namespace: 'nx', name: lower.slice(1), rest: args.slice(1), consumed: 1 };
  }
  if (first.startsWith('/')) {
    return { namespace: 'slash', name: lower.slice(1), rest: args.slice(1), consumed: 1 };
  }
  return null;
}

export async function handleSlashCommands(args, cwd, options = {}) {
  const inv = parseInvocation(args);
  if (!inv) return false;
  const { namespace, name, rest } = inv;

  /* Híbrido: si el comando no es nuestro, no lo secuestramos.
   * Con "/" se deja intacto al motor; con ":nx" se avisa del namespace. */
  if (!PACKAGE_COMMANDS.has(name)) {
    if (namespace === 'slash') return false;
    console.log(notice('warn', `Comando de paquete desconocido: ${bold(`:nx ${name}`)}`));
    console.log(notice('info', `Usa ${cyan(':nx help')}. Los comandos nativos del motor no se interceptan.`));
    console.log('');
    return true;
  }

  switch (name) {
    case 'help': showHelp(); return true;
    case 'version':
      showVersion(options.json || rest.includes('--json'));
      return true;
    case 'changelog': showChangelog(); return true;
    case 'setup':
      await cmdSetup(BIN_DIR);
      return true;
    case 'update':
    case 'upgrade':
    case 'update-engine':
      await cmdUpdate(BIN_DIR, {
        checkOnly: rest.includes('--check'),
        force: rest.includes('--force'),
        packageOnly: rest.includes('--package'),
        engineOnly: rest.includes('--engine'),
      });
      return true;
    case 'doctor':
      showDoctor(cwd, rest.includes('--fix'));
      return true;
    case 'ui':
      await cmdUi(rest, { json: options.json || rest.includes('--json') });
      return true;
    case 'create-agent': await createAgent(cwd); return true;
    case 'agents': listAgents(cwd); return true;
    case 'delete-agent': await deleteAgent(cwd); return true;
    case 'rename-agent': await renameAgent(cwd); return true;
    case 'import-agents': {
      const count = await importAgentsFromMarkdown(cwd);
      if (count > 0) {
        console.log(`\n  ${successIcon()} ${green(`${count} agente(s) importado(s)`)}`);
      } else {
        console.log(`\n  ${warnIcon()} No se encontraron agentes para importar`);
      }
      console.log('');
      return true;
    }
    case 'fix-perms': cmdFixPerms(cwd); return true;
    case 'clean': await cmdClean(); return true;
    case 'bypass':
      args.splice(0, inv.consumed);
      args.push('--bypass');
      return false;
  }
  return false;
}
