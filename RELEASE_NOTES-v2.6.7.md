# Nyxur OpenCode v2.6.7

Paquete y motor sincronizados con OpenCode v2.6.7 para Termux y Android ARM64.

## Incluye

- Paquete npm instalable: `nyxur-opencode-2.6.7.tgz`.
- Binario OpenCode ARM64 integrado.
- Corrección del parcheo glibc: `patchelf` se ejecuta bajo `grun` en Termux.
- Launcher Nyxur con servicio administrado para el arranque cliente/servidor de OpenCode v2.
- README renovado con el logo oficial de OpenCode sin cambios, banner propio e ilustración conceptual en temas claro y oscuro.
- Tres subiconos originales del perfil, usados como detalle decorativo en el pie y copiados sin cambios.
- Checksum SHA-256 junto al tarball.

## Instalación desde el asset de GitHub

```bash
curl -LO https://github.com/farllirs/opencode-termux/releases/download/v2.6.7/nyxur-opencode-2.6.7.tgz
npm install -g ./nyxur-opencode-2.6.7.tgz
opencode setup
```

`opencode setup` prepara las dependencias de Termux y las skills.
