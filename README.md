# Nyxur OpenCode para Termux

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/opencode-logo-dark-square.png">
    <source media="(prefers-color-scheme: light)" srcset="assets/brand/opencode-logo-light-square.png">
    <img src="assets/brand/opencode-logo-light-square.png" width="64" alt="Logo cuadrado oficial de OpenCode, variante para fondo claro">
  </picture>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/generated/banner-dark/personalizado.png">
    <source media="(prefers-color-scheme: light)" srcset="assets/generated/banner-light/personalizado.png">
    <img src="assets/generated/banner-light/personalizado.png" alt="Nyxur OpenCode v2.6.7: motor OpenCode para Termux y Android ARM64">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/farllirs/opencode-termux/releases/tag/v2.6.7"><img src="https://img.shields.io/badge/release-v2.6.7-2878c8?style=flat-square" alt="Release preparado: v2.6.7"></a>
  <a href="https://github.com/farllirs/opencode-termux"><img src="https://img.shields.io/badge/plataforma-Termux%20%2F%20Android-3f7d65?style=flat-square" alt="Termux y Android"></a>
  <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/licencia-MIT-6c7280?style=flat-square" alt="Licencia MIT"></a>
</p>

**OpenCode v2.6.7 adaptado para Termux y Android ARM64.** Un launcher Nyxur prepara el motor, conserva los comandos nativos y añade el toolkit de agentes XZP.

> Fork no oficial de [OpenCode](https://github.com/anomalyco/opencode). El motor y el código original pertenecen a sus autores; este repositorio mantiene la adaptación para Termux/Android.

## Descargar e instalar

La release `v2.6.7` incluye el paquete instalable `nyxur-opencode-2.6.7.tgz`, el checksum SHA-256 y el código fuente de esta versión.

```bash
curl -LO https://github.com/farllirs/opencode-termux/releases/download/v2.6.7/nyxur-opencode-2.6.7.tgz
curl -LO https://github.com/farllirs/opencode-termux/releases/download/v2.6.7/SHA256SUMS
sha256sum -c SHA256SUMS
npm install -g ./nyxur-opencode-2.6.7.tgz
opencode setup
opencode
```

También se podrá instalar desde npm cuando se publique la versión sincronizada:

```bash
npm install -g @nyxur/opencode@2.6.7
opencode setup
```

Requisitos: Termux en Android ARM64 y Node.js 18 o posterior. `opencode setup` prepara el motor glibc, el binario y las skills.

## OpenCode en Termux

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/generated/ui-dark/personalizado.png">
  <source media="(prefers-color-scheme: light)" srcset="assets/generated/ui-light/personalizado.png">
  <img src="assets/generated/ui-light/personalizado.png" alt="Ilustración conceptual de OpenCode en Termux con sesión, archivos, agentes y toolkit XZP; no es una captura real">
</picture>

La pantalla es una ilustración original generada con HTML y Minasuki Render 1.2.0; representa el flujo de terminal y no es una captura real del motor.

## Qué incluye

- **Motor OpenCode v2.6.7** para Android ARM64, incluido en el paquete de esta versión.
- **Setup guiado** para instalar dependencias del sistema, glibc-runner, motor y skills.
- **Launcher Nyxur** con ayuda, diagnóstico, agentes, temas y actualización.
- **Agente XZP** con herramientas de archivos, edición, datos, red y ejecución.
- **Actualización en orden seguro:** primero el paquete npm y después el motor oficial; cada componente informa su versión por separado.
- **Arranque administrado en Termux:** OpenCode v2 usa un servicio cliente/servidor; el launcher inicia el servicio mediante `grun` para evitar que `ld.so` intente cargar `serve` como biblioteca.

## Comandos

| Comando | Acción |
|---|---|
| `opencode setup` | Preparar o reparar el entorno |
| `opencode update` | Consultar y actualizar paquete y motor |
| `opencode update --check` | Consultar versiones sin instalar |
| `opencode update --package` | Actualizar el paquete npm |
| `opencode update --engine` | Actualizar solo el motor |
| `:nx doctor` | Revisar componentes y rutas |
| `:nx agents` | Ver agentes configurados |
| `:nx ui` | Ajustar tema, banner y animaciones del launcher |
| `:nx help` | Ayuda del launcher y del motor |

Los comandos que no pertenecen a Nyxur pasan al motor OpenCode.

## Versiones y releases

Este paquete se sincroniza con la versión del motor incluido: **paquete v2.6.7 · motor v2.6.7**. La release publica un tarball instalable con el launcher, el binario y los recursos del paquete. GitHub también ofrece el código fuente comprimido de la etiqueta.

- [Releases y descargas](https://github.com/farllirs/opencode-termux/releases)
- [Registro de cambios](https://github.com/farllirs/opencode-termux/commits/main/)
- [Paquete npm `@nyxur/opencode`](https://www.npmjs.com/package/@nyxur/opencode)
- [OpenCode original](https://github.com/anomalyco/opencode)

## Solución de problemas

| Síntoma | Qué revisar |
|---|---|
| `Motor no encontrado` | Ejecuta `opencode setup` para instalar glibc-runner y el motor. |
| `serve: cannot open shared object file` | Inicia OpenCode desde el launcher Nyxur; el servicio debe pasar por `grun`. |
| El launcher avisa que las versiones no coinciden | Ejecuta `opencode update` y revisa paquete y motor por separado. |
| El motor no inicia después de una descarga | Ejecuta `opencode setup`; el launcher conserva el motor anterior si la instalación falla. |

## Licencia y autoría

El launcher Nyxur se distribuye bajo [MIT](https://opensource.org/licenses/MIT). El motor OpenCode original se rige por la licencia y autoría de [anomalyco/opencode](https://github.com/anomalyco/opencode). El logo de OpenCode se usa sin cambios conforme a las [guías oficiales de marca](https://opencode.ai/brand). OpenCode y su logo son marcas de Anomaly; este fork no implica patrocinio ni afiliación.

**farllirs** · [GitHub](https://github.com/farllirs) · [npm](https://www.npmjs.com/~nyxur)

<p align="center">
  <img src="assets/personajes/soi-subicon.svg" width="28" alt="Subicono decorativo original: gato">
  &nbsp;&nbsp;
  <img src="assets/personajes/rena-subicon.svg" width="28" alt="Subicono decorativo original: calavera">
  &nbsp;&nbsp;
  <img src="assets/personajes/nagi-subicon.svg" width="28" alt="Subicono decorativo original: estrella">
</p>

<p align="center"><sub>Subiconos decorativos del perfil; uso sujeto a las <a href="https://github.com/farllirs/farllirs/blob/main/personajes/LICENCIA-PERSONAJES.md">condiciones de uso de los personajes</a>.</sub></p>
