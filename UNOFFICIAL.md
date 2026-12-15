# Aviso de Versión No Oficial

Este paquete (`@nyxur/opencode`) **NO es una versión oficial** de OpenCode ni está afiliado con sus desarrolladores originales.

## Proyecto original

OpenCode es un proyecto de **anomalyco** — [github.com/anomalyco/opencode](https://github.com/anomalyco/opencode) — distribuido bajo la [licencia MIT](https://github.com/anomalyco/opencode/blob/dev/LICENSE).

Este paquete es un **fork adaptado para Termux/Android**: el motor y el código original pertenecen a sus autores; aquí solo se añade la integración con el entorno móvil.

## ¿Qué es esto?

Es un cliente modificado diseñado para funcionar de manera simple y eficiente en **Termux (Android)**.

### Modificaciones principales

1. **Motor integrado:** binario arm64 v1.18.18 incluido en el paquete.
2. **Setup interactivo:** preguntas guiadas que instalan motor y skills por separado.
3. **Motor glibc:** `glibc-repo` y `glibc-runner` se instalan por separado (instalarlos juntos falla).
4. **Sistema de recuperación:** si la descarga del binario falla, se ejecuta `setup-opencode.sh` sin volver a descargar opencode.
5. **Sistema de agentes:** creación y gestión de agentes con proveedores, modelos y herramientas.
6. **Skill de actualización:** `update-opencode` permite actualizar el paquete desde dentro de la interfaz.

### Paquetes del sistema

- **Motor:** `glibc-repo` + `glibc-runner` (requerido para ejecutar el binario)
- **Skills:** `git`, `python3`, `curl`, `ripgrep`, `jq`, `yq`, `unzip`, `tar`

El código original pertenece a los desarrolladores de OpenCode y se distribuye bajo la licencia MIT del proyecto original.
