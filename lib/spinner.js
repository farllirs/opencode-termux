/* ── UI: spinners, barras y tareas animadas ──────────────── */
import { colors, progressBar } from './ui.js';
import {
  RGB, fg, paint, gradient, glyph, animEnabled, animInterval, RESET, visibleWidth, truncate,
} from './theme.js';

const FRAMES = glyph.spinner;
const BAR_W = 16;
const LABEL_W = 46;
const CLEAR = '\r\x1b[2K';

function line(text, width = LABEL_W) {
  return truncate(String(text), width).padEnd(width);
}

function fmtDur(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  if (seconds < 60) return `${Math.ceil(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}m ${s}s`;
}

export async function spinTimed(n, total, text, ms) {
  const padded = line(text);
  if (!animEnabled) {
    process.stdout.write(`  ${colors.dim}[${n}/${total}] ${padded}${RESET}\n`);
    return;
  }
  let i = 0;
  const start = Date.now();
  const id = setInterval(() => {
    const e = Math.min((Date.now() - start) / ms * 100, 100);
    const frame = gradient(FRAMES[i % FRAMES.length], [RGB.primary, RGB.secondary]);
    process.stdout.write(`${CLEAR}  ${frame} ${paint(`[${n}/${total}]`, { fg: RGB.muted })} ${padded} ${progressBar(e, BAR_W)} ${paint(`${Math.floor(e)}%`, { fg: RGB.secondary })}`);
    i++;
  }, animInterval);
  return new Promise(resolve => setTimeout(() => {
    clearInterval(id);
    process.stdout.write(`${CLEAR}  ${paint(glyph.check, { fg: RGB.success, bold: true })} ${paint(`[${n}/${total}]`, { fg: RGB.muted })} ${padded} ${progressBar(100, BAR_W)} ${paint('100%', { fg: RGB.success })}\n`);
    resolve();
  }, ms));
}

export function spinIndeterminate(n, total, text) {
  let label = line(text);
  const prefix = paint(`[${n}/${total}]`, { fg: RGB.muted });
  let tick = 0;
  let stopped = false;

  const render = () => {
    const frame = gradient(FRAMES[tick % FRAMES.length], [RGB.primary, RGB.secondary, RGB.teal]);
    const trail = Math.floor(tick / 2) % 12;
    const track = Array.from({ length: 12 }, (_, i) => (i === trail ? glyph.diamond : glyph.h)).join('');
    const bar = gradient(track, [RGB.primary, RGB.secondary]);
    process.stdout.write(`${CLEAR}  ${frame} ${prefix} ${label} ${paint('[', { fg: RGB.subtle })}${bar}${paint(']', { fg: RGB.subtle })}`);
    tick++;
  };

  let id = null;
  const start = () => {
    if (!animEnabled) return;
    render();
    id = setInterval(render, animInterval);
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (id) clearInterval(id);
    if (animEnabled) process.stdout.write(CLEAR);
  };
  start();

  return {
    update(nextText) { label = line(nextText); },
    succeed(msg) {
      stop();
      process.stdout.write(`  ${paint(glyph.check, { fg: RGB.success, bold: true })} ${prefix} ${label} ${progressBar(100, BAR_W)} ${paint('100%', { fg: RGB.success })}\n`);
      if (msg) process.stdout.write(`  ${paint(msg, { fg: RGB.subtle, dim: true })}\n`);
    },
    fail(msg) {
      stop();
      process.stdout.write(`  ${paint(glyph.warn, { fg: RGB.warn, bold: true })} ${prefix} ${label} ${paint('ERROR', { fg: RGB.error, bold: true })}\n`);
      if (msg) process.stdout.write(`  ${paint(msg, { fg: RGB.subtle, dim: true })}\n`);
    },
    stop,
  };
}

/* Tarea con progreso real. update() acepta:
 *   pct, text, extra, received, total
 * Calcula porcentaje y ETA a partir de received/total cuando están disponibles.
 */
export function progressTask(initialText = '') {
  let label = line(initialText);
  let pct = 0;
  let extra = '';
  let received = 0;
  let total = 0;
  let startedAt = Date.now();
  let tick = 0;
  let finished = false;

  const render = () => {
    const p = Math.max(0, Math.min(100, pct));
    const frame = gradient(FRAMES[tick % FRAMES.length], [RGB.primary, RGB.secondary, RGB.teal]);
    let tail = `${progressBar(p, BAR_W)} ${paint(`${String(Math.floor(p)).padStart(3)}%`, { fg: RGB.secondary })}`;
    if (extra) tail += ` ${paint(extra, { fg: RGB.subtle, dim: true })}`;
    else if (total > 0 && p > 0 && p < 100) {
      const elapsed = (Date.now() - startedAt) / 1000;
      const eta = fmtDur(elapsed / (p / 100) - elapsed);
      if (eta) tail += ` ${paint(`ETA ${eta}`, { fg: RGB.subtle, dim: true })}`;
    }
    process.stdout.write(`${CLEAR}  ${frame} ${label} ${tail}`);
    tick++;
  };

  const id = animEnabled ? setInterval(render, animInterval) : null;
  if (animEnabled) render();

  const finish = (ok, msg) => {
    if (finished) return;
    finished = true;
    if (id) clearInterval(id);
    if (animEnabled) process.stdout.write(CLEAR);
    const icon = ok ? paint(glyph.check, { fg: RGB.success, bold: true }) : paint(glyph.warn, { fg: RGB.warn, bold: true });
    const final = animEnabled ? `${progressBar(ok ? 100 : Math.floor(pct), BAR_W)} ${paint(ok ? '100%' : `${Math.floor(pct)}%`, { fg: ok ? RGB.success : RGB.error })}` : '';
    process.stdout.write(`${animEnabled ? '  ' : '  '}${icon} ${label} ${final}\n`);
    if (msg) process.stdout.write(`  ${paint(msg, { fg: RGB.subtle, dim: true })}\n`);
  };

  return {
    setText(next) { label = line(next); },
    update(data = {}) {
      if (typeof data === 'number') data = { pct: data };
      if (data.text !== undefined) label = line(data.text);
      if (data.extra !== undefined) extra = String(data.extra);
      if (Number.isFinite(data.received)) received = data.received;
      if (Number.isFinite(data.total)) total = data.total;
      if (Number.isFinite(data.pct)) pct = data.pct;
      else if (total > 0) pct = (received / total) * 100;
      if (pct === 0 && received === 0) startedAt = Date.now();
    },
    succeed(msg) { pct = 100; finish(true, msg); },
    fail(msg) { finish(false, msg); },
    stop() { if (id) clearInterval(id); finished = true; if (animEnabled) process.stdout.write(CLEAR); },
  };
}

export async function typedText(text, delay = 8) {
  if (!animEnabled) { console.log(text); return; }
  for (const ch of String(text)) {
    process.stdout.write(ch);
    await new Promise(r => setTimeout(r, delay));
  }
  process.stdout.write('\n');
}

export { colors, progressBar };
