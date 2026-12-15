/* ── Red: JSON y descargas con progreso real ──────────────── */
import https from 'node:https';
import http from 'node:http';
import { createWriteStream, mkdirSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import { URL } from 'node:url';

const USER_AGENT = 'nyxur-opencode';
const MAX_REDIRECTS = 6;

function request(url, { timeout = 30000, redirects = 0 } = {}) {
  return new Promise((resolve, reject) => {
    if (redirects > MAX_REDIRECTS) {
      reject(new Error('Demasiadas redirecciones'));
      return;
    }
    let parsed;
    try { parsed = new URL(url); } catch (err) { reject(err); return; }
    const mod = parsed.protocol === 'https:' ? https : http;
    const req = mod.get(parsed, {
      headers: { 'User-Agent': USER_AGENT, Accept: '*/*' },
      timeout,
    }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        const next = new URL(res.headers.location, parsed).toString();
        resolve(request(next, { timeout, redirects: redirects + 1 }));
        return;
      }
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`HTTP ${res.statusCode}${res.statusMessage ? ` ${res.statusMessage}` : ''}`));
        return;
      }
      resolve(res);
    });
    req.on('timeout', () => req.destroy(new Error('Tiempo de espera agotado')));
    req.on('error', reject);
  });
}

export async function fetchJson(url, { timeout = 20000 } = {}) {
  const res = await request(url, { timeout });
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    res.on('data', chunk => {
      size += chunk.length;
      if (size > 8 * 1024 * 1024) {
        res.destroy(new Error('Respuesta demasiado grande'));
        return;
      }
      chunks.push(chunk);
    });
    res.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (err) { reject(new Error(`JSON inválido: ${err.message}`)); }
    });
    res.on('error', reject);
  });
}

export async function fetchText(url, { timeout = 20000 } = {}) {
  const res = await request(url, { timeout });
  return new Promise((resolve, reject) => {
    let data = '';
    res.setEncoding('utf8');
    res.on('data', chunk => {
      data += chunk;
      if (data.length > 4 * 1024 * 1024) res.destroy(new Error('Respuesta demasiado grande'));
    });
    res.on('end', () => resolve(data));
    res.on('error', reject);
  });
}

/* Descarga a disco informando bytes, total y velocidad.
 * onProgress recibe { received, total, percent, bytesPerSecond }.
 */
export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = n / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i++; }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[i]}`;
}

export function formatSpeed(bytesPerSecond) {
  return `${formatBytes(bytesPerSecond)}/s`;
}

export async function downloadFile(url, destPath, { onProgress, timeout = 120000 } = {}) {
  mkdirSync(dirname(destPath), { recursive: true });
  const res = await request(url, { timeout });
  const total = Number(res.headers['content-length']) || 0;
  const file = createWriteStream(destPath);

  let received = 0;
  let lastReport = 0;
  let lastBytes = 0;
  let lastTime = Date.now();

  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = err => {
      if (settled) return;
      settled = true;
      try { file.destroy(); } catch { /* noop */ }
      try { res.destroy(); } catch { /* noop */ }
      try { unlinkSync(destPath); } catch { /* noop */ }
      reject(err);
    };

    res.on('data', chunk => {
      received += chunk.length;
      const now = Date.now();
      if (onProgress && now - lastReport >= 100) {
        const dt = (now - lastTime) / 1000;
        const bytesPerSecond = dt > 0 ? (received - lastBytes) / dt : 0;
        lastReport = now;
        lastBytes = received;
        lastTime = now;
        onProgress({
          received,
          total,
          percent: total ? Math.min(100, (received / total) * 100) : 0,
          bytesPerSecond,
        });
      }
    });

    res.on('error', cleanup);
    file.on('error', cleanup);

    file.on('finish', () => {
      if (settled) return;
      settled = true;
      if (onProgress) {
        onProgress({ received, total, percent: total ? 100 : 100, bytesPerSecond: 0 });
      }
      resolve({ path: destPath, bytes: received, total });
    });

    res.pipe(file);
  });
}
