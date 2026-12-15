#!/data/data/com.termux/files/usr/bin/bash
# ============================================================
#  Setup / recuperación de @nyxur/opencode en Termux
#  Instala dependencias base, motor glibc y skills.
#  Es idempotente y no reinstala el paquete cuando se invoca
#  como fallback interno (SKIP_OPENCODE_INSTALL=1).
# ============================================================

set -u

PREFIX="${PREFIX:-/data/data/com.termux/files/usr}"
export DEBIAN_FRONTEND=noninteractive
export PATH="$PREFIX/bin:$PATH"

FAILED=0

log()  { printf '\n==> %s\n' "$*"; }
warn() { printf '  [!] %s\n' "$*" >&2; }
have() { command -v "$1" >/dev/null 2>&1; }

install_pkgs() {
  pkg install -y "$@" || {
    warn "pkg install $* falló"
    FAILED=1
    return 1
  }
}

if ! have pkg; then
  warn "No se encontró pkg. Este script solo funciona en Termux."
  exit 1
fi

log "Actualizando índices de Termux..."
pkg update -y || warn "pkg update falló; continúo con lo instalado."

log "Instalando sistema base (node/npm, git, curl, ssh)..."
install_pkgs nodejs git curl openssh

log "Instalando skills (tar, unzip, ripgrep, jq, yq, python)..."
install_pkgs tar unzip ripgrep jq yq python

log "Instalando motor glibc..."
install_pkgs glibc-repo
install_pkgs glibc-runner

if [ "${SKIP_OPENCODE_INSTALL:-0}" != "1" ]; then
  log "Instalando paquetes npm (@nyxur/opencode + @nyxur/xzp@agent)..."
  npm install -g @nyxur/opencode@latest @nyxur/xzp@agent || {
    warn "npm install falló; el paquete actual no se modificó"
    FAILED=1
  }
else
  log "SKIP_OPENCODE_INSTALL=1: no se reinstala @nyxur/opencode."
fi

log "Verificando..."
have node    && node --version    || { warn "node no disponible"; FAILED=1; }
have npm     && npm --version     || { warn "npm no disponible"; FAILED=1; }
have grun    && grun --version 2>/dev/null || true
have opencode && opencode --version || warn "opencode no está en PATH"

if [ "$FAILED" -ne 0 ]; then
  warn "La instalación terminó con errores. Revisa los mensajes anteriores."
  exit 1
fi

echo
echo "OK: dependencias y motor listos."
echo "Ejecuta 'opencode setup' si todavía falta el binario del motor."
