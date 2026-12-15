# @nyxur/opencode

<p align="center">
  <img src="https://cdn.jsdelivr.net/npm/@nyxur/opencode@2.3.0/assets/readme/hero.svg" width="100%" alt="@nyxur/opencode: OpenCode para Termux/Android con motor arm64 integrado, setup guiado y agente XZP; terminal con la salida real de opencode --version">
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@nyxur/opencode"><img src="https://img.shields.io/npm/v/@nyxur/opencode?style=flat-square&logo=npm&color=C2410C" alt="Versión en npm"></a>
  <a href="https://www.npmjs.com/package/@nyxur/opencode"><img src="https://img.shields.io/npm/dm/@nyxur/opencode?style=flat-square&logo=npm&color=C2410C" alt="Descargas en npm"></a>
  <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/npm/l/@nyxur/opencode?style=flat-square&color=C2410C" alt="Licencia MIT"></a>
  <a href="https://github.com/farllirs"><img src="https://img.shields.io/badge/GitHub-farllirs-181717?style=flat-square&logo=github" alt="GitHub de farllirs"></a>
</p>

Cliente de **OpenCode** adaptado para **Termux/Android**: motor arm64 integrado, setup guiado, agente XZP y actualización con rollback. Un comando y a trabajar.

> **Fork no oficial** de [OpenCode](https://github.com/anomalyco/opencode) (licencia MIT). El motor y el código original pertenecen a sus autores; este paquete añade la adaptación para Termux/Android.

## Instalación rápida

Requisitos: **Termux** en Android (aarch64 recomendado) y **Node.js 18+**. El setup instala el resto.

```bash
npm install -g @nyxur/opencode
opencode setup
opencode
```

`opencode setup` es interactivo y deja el motor, el binario y las skills listos. Después, `opencode` arranca el agente.

## Primer arranque

<p align="center">
  <img src="https://cdn.jsdelivr.net/npm/@nyxur/opencode@2.3.0/assets/readme/workflow.svg" width="100%" alt="Flujo de cuatro pasos: instalar el paquete npm, preparar motor y binario con opencode setup, arrancar el agente y actualizar en orden paquete-motor con rollback">
</p>

El setup instala paso a paso, en este orden:

1. **Base del sistema** — `pkg update` + `nodejs`, `git`, `curl`, `openssh`.
2. **Skills** — `python3`, `ripgrep`, `jq`, `yq`, `unzip`, `tar`.
3. **Motor glibc** — `glibc-repo` y `glibc-runner` **por separado**; instalarlos juntos falla.
4. **Binario arm64** — descargado del release oficial, parcheado (`patchelf --set-interpreter`) y verificado antes de instalarse.
5. **@nyxur/xzp** — toolkit agente (canal agent): archivos, datos, red y ejecución.
6. **Skills del paquete** — `update-opencode` se copia a `~/.config/opencode/skills/`.

Si la descarga del binario falla, el sistema ejecuta automáticamente el script de recuperación incluido (`scripts/setup-opencode.sh`) **sin volver a descargar opencode** (`SKIP_OPENCODE_INSTALL=1`) y reintenta la descarga.

## Comandos del launcher

La forma canónica es `:nx <comando>`. Los alias con `/` siguen funcionando. **Los comandos que no pertenecen al paquete pasan intactos al motor**: el launcher no responde "comando desconocido" ni tapa la interfaz original.

| Comando | Descripción |
|---|---|
| `opencode setup` / `:nx setup` | Instalación interactiva del sistema |
| `:nx update` | Paquete npm primero, motor después (`--check`, `--package`, `--engine`) |
| `opencode --agent <nombre>` | Usar un agente específico |
| `opencode --no-banner` | Omitir el banner animado |
| `opencode --bypass` | Iniciar con permisos totales |
| `:nx doctor` | Diagnóstico completo (`--fix` repara) |
| `:nx fix-perms` | Reparar permisos del sistema |
| `:nx clean` | Limpiar caché y temporales |
| `:nx version` | Información de versión (`--json`) |
| `:nx changelog` | Historial de cambios |
| `:nx help` | Ayuda del launcher + ayuda nativa del motor |

### Agentes

| Comando | Descripción |
|---|---|
| `:nx agents` | Listar agentes configurados |
| `:nx create-agent` | Crear un agente personalizado |
| `:nx delete-agent` | Eliminar un agente existente |
| `:nx rename-agent` | Renombrar un agente existente |
| `:nx import-agents` | Importar agentes desde archivos `.md` |

## Agente XZP

<p align="center">
  <img src="https://cdn.jsdelivr.net/npm/@nyxur/opencode@2.3.0/assets/readme/xzp-toolkit.svg" width="100%" alt="El agente XZP reúne las herramientas del canal agent de xzp: archivos, edición, seguridad, datos, ejecución y red, más contexto, árbol y almacenamiento Android, como respaldo si OpenCode falla">
</p>

El paquete incluye el agente **XZP**, preconfigurado con reglas para Termux/Android y el toolkit del canal **agent** de `@nyxur/xzp`:

- Archivos (`xzp read`, `xzp ls`, `xzp find`, `xzp grep`).
- Edición atómica con backup (`xzp write`, `xzp patch`).
- Datos JSON (`xzp json`).
- Ejecución auditada (`xzp exec`).
- Red (`xzp http`).
- Borrado reversible (`xzp trash`, `xzp undo`, `xzp audit`).
- Contexto y árbol del proyecto (`xzp context`, `xzp tree`).
- Almacenamiento Android (`xzp android`) y shell segura (`xzp safe-shell`).
- Modo agente (`XZP_AGENT_MODE=1`, `xzp --agent-on`).

Si una función de OpenCode falla o no existe, XZP usa su toolkit como respaldo antes de recurrir a shell cruda.

## Actualizar

Orden de seguridad obligatorio: **primero el paquete npm, después el motor**.

```bash
opencode update           # paquete npm primero; luego el motor
opencode update --check   # solo comprueba ambos
opencode update --package # solo el paquete npm
opencode update --engine  # solo el motor
opencode update --force   # reinstala aunque sea la misma versión
```

Flujo automático:

1. Consulta `@nyxur/opencode` en el registry de npm.
2. Si hay versión nueva, instala el paquete primero (`npm install -g`) para que el launcher y la UI queden al día.
3. Después consulta el último release de `anomalyco/opencode` en GitHub.
4. Descarga el binario arm64, le fija el intérprete glibc (`patchelf --set-interpreter`) y lo ejecuta **directo** para verificar.
5. Solo si la verificación pasa, reemplaza `bin/opencode.bin` de forma atómica y actualiza `ENGINE_VERSION`, con rollback temporal si algo falla.

Al arrancar, si hay paquete nuevo se ofrece **primero**; el motor se ofrece después. La autoupdate interna del binario queda desactivada (`OPENCODE_DISABLE_AUTOUPDATE=1`) para evitar el error de actualización en Termux.

También sigue disponible la skill `update-opencode` con el flujo completo.

## Solución de problemas

| Problema | Causa | Solución |
|---|---|---|
| `Motor no encontrado` | Falta `glibc-runner` | `opencode setup` o `pkg install glibc-repo -y && pkg install glibc-runner -y` |
| `El engine no coincide con el binario` | Versiones desalineadas | `opencode update` |
| El setup se queda en la descarga del binario | Red interrumpida | El sistema reintenta 3 veces y usa `scripts/setup-opencode.sh` como fallback |
| `:nx doctor` marca checks en rojo | Componentes rotos | `opencode doctor --fix` repara automáticamente |
| Permisos denegados al ejecutar | binario sin `+x` | `opencode /fix-perms` |
| `serve: cannot open shared object file` (código 127) | binario v2 lanzado con `grun` o sin parchear | `opencode update --force` |

Si nada funciona: `opencode setup` o `opencode update --force`.

## Características

| Característica | Detalle |
|---|---|
| Binario integrado | Engine v2.4.4 (arm64, parcheado y verificado) |
| Motor glibc | `glibc-repo` + `glibc-runner` por separado |
| Multi-arquitectura | arm64, x64, arm |
| Modelo por defecto | `opencode/deepseek-v4.1-flash-free` (gratis) |
| Actualización | `opencode update` (verificación, reemplazo atómico y rollback) |
| Recuperación | Script `scripts/setup-opencode.sh` dentro del paquete |

## Roadmap

- [x] Binario integrado en el paquete
- [x] Setup interactivo guiado
- [x] Sistema de recuperación (fallback a script)
- [x] Skill de actualización dentro de opencode
- [x] Autoactualización del motor integrada (`opencode update`)
- [ ] Compresión del binario para npm y git
- [ ] Plugins de terceros

## Contribuir

1. Fork del repositorio.
2. Rama con la funcionalidad: `git checkout -b feature/nombre`.
3. Commit y push: `git commit -m "feat: descripción"`.
4. Pull request.

## Licencia

Distribuido bajo la licencia [MIT](https://opensource.org/licenses/MIT).

El motor y el código de OpenCode original están sujetos a la [licencia MIT del proyecto OpenCode](https://github.com/anomalyco/opencode/blob/dev/LICENSE) y a sus autores. Este paquete solo añade la adaptación para Termux/Android.

## Autor

**farllirs** — [GitHub](https://github.com/farllirs) · [npm](https://www.npmjs.com/~nyxur)

> **Nota:** Este proyecto es un fork modificado y no oficial. Ver [UNOFFICIAL.md](./UNOFFICIAL.md).
