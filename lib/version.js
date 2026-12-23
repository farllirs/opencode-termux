import { readFileSync } from 'fs';

const pkgPath = new URL('../package.json', import.meta.url);
const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'));

export const VERSION = pkg.version;
export const PKG_NAME = pkg.name;
export const PKG_DESCRIPTION = pkg.description;

export const ENGINE_VERSION = '2.6.7';
export const BUILD_DATE = '2026-12-23';
export const DEFAULT_PROVIDER = 'opencode';
export const DEFAULT_MODEL = 'deepseek-v4.1-flash-free';
export const DEFAULT_MODEL_FULL = `${DEFAULT_PROVIDER}/${DEFAULT_MODEL}`;
