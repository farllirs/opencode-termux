/* ── UI compartida: paneles, boxes, formatos ──────────────── */
import readline from 'readline';
import {
  RGB, fg, bg, RESET, BOLD, DIM, ITALIC, UNDERLINE,
  gradient, paint, stripAnsi, visibleWidth, fit, truncate,
  glyph, colorEnabled, badgeStyle, barStyle,
} from './theme.js';

/* Compatibilidad: mapa de colores clásico. */
export const colors = {
  cyan:      fg(RGB.secondary), yellow: fg(RGB.warn),  green: fg(RGB.success),
  red:       fg(RGB.error),     magenta: fg(RGB.accent), blue: fg(RGB.info),
  white:     fg(RGB.white),     black: fg(RGB.black),
  bgCyan:    bg(RGB.secondary), bgGreen: bg(RGB.success), bgYellow: bg(RGB.warn),
  reset:     RESET,  bold: BOLD,  dim: DIM,
  italic:    ITALIC, underline: UNDERLINE,
  bgRed:     bg(RGB.error), bgBlue: bg(RGB.info), bgMagenta: bg(RGB.accent),
};

const PASTEL_RGB = [
  [179, 157, 219], [129, 212, 250], [244, 143, 177], [165, 214, 167],
  [206, 147, 216], [255, 204, 188], [179, 229, 252],
];
export const PASTEL = colorEnabled ? PASTEL_RGB.map(fg) : PASTEL_RGB.map(() => '');

const BOX_MIN = 46;
const BOX_MAX = 76;

const STYLE_MAP = {
  cyan: RGB.secondary, yellow: RGB.warn, green: RGB.success, red: RGB.error,
  magenta: RGB.accent, blue: RGB.info, primary: RGB.primary, info: RGB.info,
  warn: RGB.warn, success: RGB.success, error: RGB.error, accent: RGB.accent,
  muted: RGB.subtle, white: RGB.white,
};

function stopsFor(style) {
  if (Array.isArray(style) && Array.isArray(style[0])) return style;
  const base = STYLE_MAP[style] || RGB.primary;
  return [base, RGB.secondary, base];
}

function border(char, width, stops) {
  return gradient(char.repeat(width), stops);
}

/* Caja redondeada con degradado. Mantiene la firma clásica
 * box(title, lines, style). */
export function box(title, lines = [], style = 'cyan', opts = {}) {
  const stops = stopsFor(style);
  const padX = opts.padX ?? 1;
  const content = (Array.isArray(lines) ? lines : [lines]).map(String);

  let inner = Math.max(
    BOX_MIN,
    visibleWidth(title) + 4,
    ...content.map(line => visibleWidth(line) + padX * 2),
  );
  inner = Math.min(BOX_MAX, inner);

  const edge = fg(stops[0]);
  const titleText = gradient(truncate(title, inner - 4), stops);
  const titleLine = `${edge}${glyph.v}${RESET} ${titleText} ${fit('', Math.max(0, inner - 2 - visibleWidth(titleText)))}${edge}${glyph.v}${RESET}`;

  const top = `${edge}${glyph.tl}${RESET}${border(glyph.h, inner, stops)}${edge}${glyph.tr}${RESET}`;
  const bottom = `${edge}${glyph.bl}${RESET}${border(glyph.h, inner, stops)}${edge}${glyph.br}${RESET}`;

  const out = [top, titleLine];
  if (content.length > 0) {
    out.push(`${edge}${glyph.v}${RESET}${paint(glyph.h.repeat(inner), { fg: stops[1], dim: true })}${edge}${glyph.v}${RESET}`);
    for (const raw of content) {
      const text = truncate(raw, inner - padX * 2);
      const gap = ' '.repeat(Math.max(0, inner - padX * 2 - visibleWidth(text)));
      const line = `${' '.repeat(padX)}${text}${gap}${' '.repeat(padX)}`;
      out.push(`${edge}${glyph.v}${RESET}${line}${edge}${glyph.v}${RESET}`);
    }
  }
  out.push(bottom);
  return out.join('\n');
}

/* Panel con subtítulo y pie opcionales. */
export function panel(title, lines = [], opts = {}) {
  const { subtitle = '', footer = '', style = 'cyan' } = opts;
  const body = [];
  if (subtitle) body.push(paint(subtitle, { fg: RGB.muted, dim: true }));
  if (subtitle && lines.length) body.push('');
  body.push(...(Array.isArray(lines) ? lines : [lines]).map(String));
  if (footer) { body.push(''); body.push(paint(footer, { fg: RGB.subtle, dim: true })); }
  return box(title, body, style, opts);
}

export function badge(text, kind = 'info') {
  const [front, back] = badgeStyle(kind);
  if (!colorEnabled) return `[${text}]`;
  return `${BOLD}${fg(front)}${bg(back)} ${text} ${RESET}`;
}

export function chips(items) {
  return items.map(({ text, kind = 'muted' }) => badge(text, kind)).join(' ');
}

export function kv(label, value, labelWidth = 18) {
  return `  ${paint(label.padEnd(labelWidth), { fg: RGB.muted })}${value}`;
}

export function notice(kind, text) {
  const map = {
    info:    { icon: glyph.info,  color: RGB.info },
    success: { icon: glyph.check, color: RGB.success },
    warn:    { icon: glyph.warn,  color: RGB.warn },
    error:   { icon: glyph.cross, color: RGB.error },
    tip:     { icon: glyph.spark, color: RGB.accent },
  };
  const item = map[kind] || map.info;
  return `  ${paint(item.icon, { fg: item.color, bold: true })} ${text}`;
}

export function sectionTitle(title) {
  return `${gradient(glyph.diamond + ' ', [RGB.accent, RGB.primary])}${paint(title, { bold: true })}`;
}

export function successIcon() { return paint(glyph.check, { fg: RGB.success, bold: true }); }
export function failIcon()    { return paint(glyph.cross, { fg: RGB.error, bold: true }); }
export function warnIcon()    { return paint(glyph.warn,  { fg: RGB.warn, bold: true }); }
export function infoIcon()    { return paint(glyph.info,  { fg: RGB.info, bold: true }); }

export function dim(text)   { return paint(text, { fg: RGB.subtle, dim: true }); }
export function bold(text)  { return paint(text, { bold: true }); }
export function green(text) { return paint(text, { fg: RGB.success }); }
export function red(text)   { return paint(text, { fg: RGB.error }); }
export function cyan(text)  { return paint(text, { fg: RGB.secondary }); }
export function yellow(text){ return paint(text, { fg: RGB.warn }); }
export function magenta(text){ return paint(text, { fg: RGB.accent }); }

export function question(query) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(query, answer => { rl.close(); resolve(answer.trim()); }));
}

export async function confirm(query, defaultYes = true) {
  const hint = defaultYes ? 'Y/n' : 'y/N';
  const mark = colorEnabled ? `${BOLD}${fg(RGB.success)}?${RESET}` : '?';
  const answer = await question(` ${mark} ${query} ${paint(`[${hint}]`, { fg: RGB.subtle })} `);
  if (!answer) return defaultYes;
  const lower = answer.toLowerCase();
  return lower === 'y' || lower === 'yes';
}

export function table(entries, keyWidth = 22) {
  for (const { label, value } of entries) {
    console.log(`  ${paint(String(label).padEnd(keyWidth), { fg: RGB.muted })}${value}`);
  }
}

export function divider(char = glyph.hbar, width = BOX_MIN + 2) {
  console.log(paint(char.repeat(width), { fg: RGB.subtle, dim: true }));
}

export function printStatus(label, ok, detail = '') {
  const icon = ok ? successIcon() : failIcon();
  const status = ok ? green('OK') : red('FAIL');
  const extra = detail ? dim(detail) : '';
  console.log(`  ${icon} ${bold(String(label).padEnd(22))} ${status.padEnd(6)} ${extra}`);
}

export function progressBar(pct, width = 18) {
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const filled = Math.round(p / 100 * width);
  const stops = [RGB.primary, RGB.secondary, RGB.teal];
  const fill = barStyle === 'ascii' ? '=' : glyph.blocks[0];
  const empty = barStyle === 'ascii' ? '-' : glyph.blocks[3];
  if (!colorEnabled) return fill.repeat(filled) + empty.repeat(width - filled);
  let bar = '';
  for (let i = 0; i < width; i++) {
    if (i < filled) {
      const color = barStyle === 'solid' ? RGB.primary : stops[i % stops.length];
      bar += fg(color) + fill;
    } else {
      bar += paint(empty, { fg: RGB.subtle, dim: true });
    }
  }
  return bar + RESET;
}

export function stripColors(text = '') { return stripAnsi(text); }
export { gradient, paint, truncate, fit, visibleWidth, RGB, glyph };
