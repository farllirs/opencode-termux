/* ── Tema visual nyx (truecolor, sin dependencias) ─────────
 * Paleta, degradados, estilos y glifos compartidos.
 * La personalización se lee de uiconfig.js al arrancar.
 */
import { loadUiSettings, themePalette, SPINNERS } from './uiconfig.js';

export { themePalette };

const env = process.env;

export const isTTY = !!process.stdout.isTTY;
export const colorEnabled = isTTY && !env.NO_COLOR && env.TERM !== 'dumb';

export const uiSettings = loadUiSettings();

/* --no-anim en la línea de comandos gana sobre la configuración. */
const argvNoAnim = process.argv.includes('--no-anim');
export const animEnabled = colorEnabled && !argvNoAnim && !env.NYX_NO_ANIM && uiSettings.animations !== false;
export const animSpeed = Math.max(1, Math.min(4, Number(uiSettings.speed) || 1));
export const animInterval = Math.round(90 / animSpeed);
export const bannerInterval = Math.round(220 / animSpeed);

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

const palette = themePalette(uiSettings.theme);
export const RGB = {
  primary:   palette.primary,
  secondary: palette.secondary,
  accent:    palette.accent,
  success:   palette.success,
  warn:      palette.warn,
  error:     palette.error,
  info:      palette.info,
  muted:     palette.muted,
  text:      palette.text,
  subtle:    palette.subtle,
  white:     [248, 250, 252],
  black:     [15, 23, 42],
  violet:    palette.violet,
  teal:      palette.teal,
};

export function fg(rgb) {
  if (!colorEnabled || !rgb) return '';
  return `\x1b[38;2;${rgb[0]};${rgb[1]};${rgb[2]}m`;
}

export function bg(rgb) {
  if (!colorEnabled || !rgb) return '';
  return `\x1b[48;2;${rgb[0]};${rgb[1]};${rgb[2]}m`;
}

export const RESET = colorEnabled ? '\x1b[0m' : '';
export const BOLD = colorEnabled ? '\x1b[1m' : '';
export const DIM = colorEnabled ? '\x1b[2m' : '';
export const ITALIC = colorEnabled ? '\x1b[3m' : '';
export const UNDERLINE = colorEnabled ? '\x1b[4m' : '';
export const REVERSE = colorEnabled ? '\x1b[7m' : '';

const ANSI_RE = /\x1b\[[0-9;]*m/g;

export function stripAnsi(text = '') {
  return String(text).replace(ANSI_RE, '');
}

export function visibleWidth(text = '') {
  return [...stripAnsi(text)].length;
}

export function mix(a, b, t) {
  const k = clamp(t, 0, 1);
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

export function sample(stops, t) {
  if (!stops || stops.length === 0) return RGB.text;
  if (stops.length === 1) return stops[0];
  const k = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.floor(k);
  if (i >= stops.length - 1) return stops[stops.length - 1];
  return mix(stops[i], stops[i + 1], k - i);
}

export function gradient(text, stops = [RGB.primary, RGB.secondary]) {
  if (!colorEnabled) return String(text);
  if (/\x1b\[/.test(text)) return String(text);
  const chars = [...String(text)];
  if (chars.length === 0) return '';
  const out = [];
  for (let i = 0; i < chars.length; i++) {
    const t = chars.length === 1 ? 0 : i / (chars.length - 1);
    out.push(fg(sample(stops, t)) + chars[i]);
  }
  return out.join('') + RESET;
}

export function paint(text, opts = {}) {
  if (!colorEnabled) return String(text);
  let out = '';
  if (opts.bold) out += BOLD;
  if (opts.dim) out += DIM;
  if (opts.italic) out += ITALIC;
  if (opts.underline) out += UNDERLINE;
  if (opts.reverse) out += REVERSE;
  if (opts.bg) out += bg(opts.bg);
  if (opts.fg) out += fg(opts.fg);
  return out + String(text) + (out ? RESET : '');
}

export function truncate(text, width) {
  const plain = stripAnsi(text);
  if (plain.length <= width) return text;
  if (width <= 1) return '…';
  return plain.slice(0, width - 1) + '…';
}

export function fit(text, width) {
  const vis = visibleWidth(text);
  if (vis === width) return text;
  if (vis > width) return truncate(text, width);
  return text + ' '.repeat(width - vis);
}

const GLYPH_ROUNDED = {
  tl: '╭', tr: '╮', bl: '╰', br: '╯',
  h: '─', v: '│', hbar: '━',
  diamond: '◆', dot: '●', small: '·', arrow: '›', pointer: '▸',
  check: '✔', cross: '✘', warn: '⚠', info: 'ℹ', bolt: '⚡', spark: '✦',
  blocks: ['█', '▓', '▒', '░'],
  triangle: '▲', triangleDown: '▼',
};

const GLYPH_ASCII = {
  tl: '+', tr: '+', bl: '+', br: '+',
  h: '-', v: '|', hbar: '=',
  diamond: '*', dot: '*', small: '.', arrow: '>', pointer: '>',
  check: '+', cross: 'x', warn: '!', info: 'i', bolt: '!', spark: '*',
  blocks: ['#', '=', '-', ' '],
  triangle: '^', triangleDown: 'v',
};

export const spinFrames = SPINNERS[uiSettings.spinner] || SPINNERS.braille;
export const barStyle = uiSettings.bar || 'gradient';

export const glyph = {
  ...(uiSettings.glyphs === 'ascii' ? GLYPH_ASCII : GLYPH_ROUNDED),
  spinner: spinFrames,
};

export function badgeStyle(kind = 'info') {
  const map = {
    info: [RGB.info, RGB.black],
    success: [RGB.success, RGB.black],
    warn: [RGB.warn, RGB.black],
    error: [RGB.error, RGB.black],
    primary: [RGB.primary, RGB.white],
    accent: [RGB.accent, RGB.black],
    muted: [RGB.subtle, RGB.white],
  };
  return map[kind] || map.info;
}
