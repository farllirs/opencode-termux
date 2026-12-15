/* ── Personalización visual del launcher ───────────────────
 * Temas, estilos de spinner/barra, animaciones y banner.
 * Se guarda en $XDG_CONFIG/nyxur-ui.json y se lee al arrancar.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import { XDG_CONFIG } from './config.js';

const UI_FILE = join(XDG_CONFIG, 'nyxur-ui.json');

/* Cada tema define la paleta completa usada por theme.js. */
export const THEMES = {
  nebula: {
    label: 'Nebulosa',
    primary: [139, 92, 246], secondary: [34, 211, 238], accent: [244, 114, 182],
    success: [74, 222, 128], warn: [251, 191, 36], error: [248, 113, 113],
    info: [96, 165, 250], muted: [148, 163, 184], text: [226, 232, 240],
    subtle: [100, 116, 139], violet: [167, 139, 250], teal: [45, 212, 191],
  },
  aurora: {
    label: 'Aurora',
    primary: [52, 211, 153], secondary: [56, 189, 248], accent: [167, 139, 250],
    success: [74, 222, 128], warn: [250, 204, 21], error: [248, 113, 113],
    info: [56, 189, 248], muted: [148, 163, 184], text: [226, 232, 240],
    subtle: [100, 116, 139], violet: [167, 139, 250], teal: [45, 212, 191],
  },
  sunset: {
    label: 'Atardecer',
    primary: [251, 146, 60], secondary: [244, 114, 182], accent: [250, 204, 21],
    success: [163, 230, 53], warn: [250, 204, 21], error: [248, 113, 113],
    info: [96, 165, 250], muted: [168, 162, 158], text: [254, 243, 199],
    subtle: [120, 113, 108], violet: [196, 181, 253], teal: [45, 212, 191],
  },
  matrix: {
    label: 'Matrix',
    primary: [34, 197, 94], secondary: [74, 222, 128], accent: [163, 230, 53],
    success: [74, 222, 128], warn: [250, 204, 21], error: [248, 113, 113],
    info: [45, 212, 191], muted: [120, 153, 133], text: [220, 252, 231],
    subtle: [71, 110, 88], violet: [45, 212, 191], teal: [34, 197, 94],
  },
  mono: {
    label: 'Monocromo',
    primary: [203, 213, 225], secondary: [148, 163, 184], accent: [226, 232, 240],
    success: [203, 213, 225], warn: [148, 163, 184], error: [226, 232, 240],
    info: [148, 163, 184], muted: [100, 116, 139], text: [226, 232, 240],
    subtle: [71, 85, 105], violet: [203, 213, 225], teal: [148, 163, 184],
  },
};

/* Estilos de spinner disponibles. */
export const SPINNERS = {
  braille: ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'],
  dots:    ['⣾', '⣽', '⣻', '⢿', '⡿', '⣟', '⣯', '⣷'],
  line:    ['-', '\\', '|', '/'],
  pulse:   ['●', '◐', '○', '◑'],
  blocks:  ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█', '▇', '▆', '▅', '▄', '▃', '▂'],
};

export const BARS = ['gradient', 'solid', 'ascii'];
export const BANNERS = ['animated', 'static', 'off'];
export const GLYPH_SETS = ['rounded', 'ascii'];

export const DEFAULT_UI = {
  theme: 'nebula',
  animations: true,
  speed: 1,
  spinner: 'braille',
  bar: 'gradient',
  banner: 'animated',
  glyphs: 'rounded',
};

export function normalizeUi(raw = {}) {
  const u = { ...DEFAULT_UI };
  if (THEMES[raw.theme]) u.theme = raw.theme;
  if (typeof raw.animations === 'boolean') u.animations = raw.animations;
  if (Number.isFinite(raw.speed)) u.speed = Math.max(1, Math.min(4, Math.round(raw.speed)));
  if (SPINNERS[raw.spinner]) u.spinner = raw.spinner;
  if (BARS.includes(raw.bar)) u.bar = raw.bar;
  if (BANNERS.includes(raw.banner)) u.banner = raw.banner;
  if (GLYPH_SETS.includes(raw.glyphs)) u.glyphs = raw.glyphs;
  return u;
}

export function loadUiSettings() {
  try {
    if (!existsSync(UI_FILE)) return { ...DEFAULT_UI };
    return normalizeUi(JSON.parse(readFileSync(UI_FILE, 'utf-8')));
  } catch {
    return { ...DEFAULT_UI };
  }
}

export function saveUiSettings(patch = {}) {
  const next = normalizeUi({ ...loadUiSettings(), ...patch });
  try {
    mkdirSync(XDG_CONFIG, { recursive: true });
    writeFileSync(UI_FILE, JSON.stringify(next, null, 2) + '\n');
  } catch {}
  return next;
}

export function resetUiSettings() {
  return saveUiSettings({ ...DEFAULT_UI });
}

export function themePalette(name) {
  return THEMES[name] || THEMES.nebula;
}

export { UI_FILE };
