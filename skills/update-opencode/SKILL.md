---
name: update-opencode
description: 'Actualizar @nyxur/opencode y su motor OpenCode v2 en Termux/Android. ORDEN OBLIGATORIO: primero el paquete npm, después el binario del motor. Use for: cuando el usuario pida actualizar opencode, update, actualizar el binario, update-opencode, actualizar el paquete nyxur, o cuando la versión del engine no coincida con la del binario.'
---

# Update OpenCode (@nyxur/opencode) — paquete primero, motor después

Actualiza `@nyxur/opencode` y su motor. La IA ejecuta los pasos y verifica al final. No pedir confirmación innecesaria: comprobar y aplicar.

## Orden obligatorio (leer antes de nada)

1. **Primero el paquete npm** `@nyxur/opencode`.
2. **Después el motor** desde `anomalyco/opencode`.

Nunca al revés. El paquete npm puede traer su propio `opencode.bin`; instalar el paquete primero evita que un motor nuevo quede con un launcher viejo.

El comando `opencode update` (o `:nx update`) ya respeta este orden:

```bash
opencode update --check     # estado de paquete y motor
opencode update             # paquete npm primero, motor después
opencode update --package   # solo el paquete
opencode update --engine    # solo el motor
```

## Regla crítica del motor v2

OpenCode ≥ 2.0 es **cliente/servidor**: el binario se relanza como `serve --service` usando `process.execPath`.

- Si se lanza con `grun`, el proceso real es `ld.so <binario>` y `/proc/self/exe` apunta a **`ld.so`**. El hijo queda `ld.so serve --service` y falla con:
  `serve: error while loading shared libraries: serve: cannot open shared object file`.
- **Solución:** `patchelf --set-interpreter` (**solo eso**) y ejecutar el binario **directamente**.
- **NUNCA** usar `patchelf --set-rpath` ni `grun -c`: corrompen Bun (segfault, exit 139).
- El runner glibc aporta `ld.so`, `patchelf` y librerías, pero **no se usa para lanzar el binario**.
- El launcher ya hace parcheo y lanzamiento directo (`prepareEngine`).

## Variables

| Variable | Valor | Efecto |
|---|---|---|
| `AUTO_UPDATE` | `1` (por defecto) | Si hay versión nueva, aplica. Si `0`, solo informa. |
| `UPDATE_CHANNEL` | `npm` (por defecto) | Fuente del paquete: `npm` o `github`. |
| `FALLBACK_TO_SCRIPT` | `1` (por defecto) | Si falla la descarga, ejecuta `setup-opencode.sh` sin re-descargar opencode. |

## Flujo de trabajo

1. **Detectar versión actual** (local, sin red):
   ```bash
   opencode --version --json
   ```
   Extraer `version` (paquete) y `engine` (binario).

2. **Consultar novedades**:
   ```bash
   npm view @nyxur/opencode version
   curl -sL https://api.github.com/repos/anomalyco/opencode/releases/latest
   ```
   Del release, extraer `tag_name` sin la `v` inicial.

3. **Comparar**. Si no hay novedades en ninguno, informar y terminar.

4. **PAQUETE npm primero** (sincroniza launcher, libs y UI):
   ```bash
   npm install -g @nyxur/opencode@latest @nyxur/xzp@agent
   ```

5. **MOTOR después** — descargar, extraer y parchear:
   ```bash
   PREFIX=/data/data/com.termux/files/usr
   TMP="$PREFIX/tmp"
   curl -L -o "$TMP/opencode-linux-arm64.tar.gz" \
     "https://github.com/anomalyco/opencode/releases/download/v${ENGINE_VERSION}/opencode-linux-arm64.tar.gz"
   rm -rf "$TMP/oc-extract" && mkdir -p "$TMP/oc-extract"
   tar -xzf "$TMP/opencode-linux-arm64.tar.gz" -C "$TMP/oc-extract"

   LD_SO="$(ls $PREFIX/glibc/lib/ld-* 2>/dev/null | head -n1)"
   "$PREFIX/glibc/bin/patchelf" --set-interpreter "$LD_SO" "$TMP/oc-extract/opencode"
   chmod 755 "$TMP/oc-extract/opencode"
   ```
   Verificar **ejecutando directo** (sin `grun`):
   ```bash
   "$TMP/oc-extract/opencode" --version
   "$TMP/oc-extract/opencode" --standalone models | head
   ```

6. **Respaldar y reemplazar el binario instalado**:
   ```bash
   BIN="$PREFIX/lib/node_modules/@nyxur/opencode/bin/opencode.bin"
   cp "$BIN" "$TMP/opencode.bin.bak"
   cp "$TMP/oc-extract/opencode" "$BIN"
   chmod 755 "$BIN"
   "$PREFIX/glibc/bin/patchelf" --set-interpreter "$LD_SO" "$BIN"
   ```
   Si el paso 4 reinstaló el paquete y trajo su propio binario, reaplicar este paso.

7. **Sincronizar `ENGINE_VERSION`** en `lib/version.js` del paquete instalado si quedó desalineado.

8. **Fallback** (`FALLBACK_TO_SCRIPT=1`): si falla la descarga, ejecutar `setup-opencode.sh` sin volver a descargar opencode.

9. **Verificar**:
   ```bash
   opencode --version --json
   "$PREFIX/glibc/bin/patchelf" --print-interpreter \
     "$PREFIX/lib/node_modules/@nyxur/opencode/bin/opencode.bin"
   "$PREFIX/lib/node_modules/@nyxur/opencode/bin/opencode.bin" --version
   ```
   Confirmar que `version` y `engine` son los objetivos y que el intérprete apunta a `$PREFIX/glibc/lib/ld-*`.

## Reglas de oro

- **Orden fijo**: paquete npm → motor. Jamás al revés.
- **Cero suposiciones**: verificar cada versión con comandos reales.
- **Limpiar temporales**: borrar `$PREFIX/tmp/opencode*` y `$PREFIX/tmp/oc-extract` al terminar.
- **No romper**: si algo falla, restaurar `opencode.bin.bak` y reportar.
- **Backup antes de tocar** el binario.
- **Parcheo correcto**: SOLO `patchelf --set-interpreter`.
- **Ejecución v2**: binario **DIRECTO**, nunca con `grun`.
