# Activos generados — @nyxur/opencode

Generado por SORENA el 2026-12-23 con minasuki-render 1.2.0.
Estas imágenes las generó el agente (o el motor del titular a petición suya): **no son arte original** y no sustituyen a las imágenes propias de la persona. No las edites a mano: regenéralas.

## Archivos

| Archivo | Receta | Tema | Formato | Tamaño | Alt | Fidelidad |
|---|---|---|---|---|---|---|
| `personalizado.png` | personalizado | — | png | 34439 B | Interfaz conceptual de OpenCode en Termux, ilustración generada en tema claro, no es captura real. | documentada |

## Uso en el README

Copia el fragmento que corresponda. Las rutas son relativas a la raíz del proyecto.

### Activo personalizado

```html
![Interfaz conceptual de OpenCode en Termux, ilustración generada en tema claro, no es captura real.](assets/generated/ui-light/personalizado.png)
```

## Datos contados

| Dato | Valor |
|---|---|
| Versión | v2.6.7 |
| Licencia | MIT |
| Archivos | 35 |
| Líneas de código | 3.828 |
| Lenguajes | JavaScript 98.5 %, Shell 1.5 % |
| Casos de prueba detectados | 0 |
| README | 170 líneas, 13 secciones |
| Commits | 1 |

Fuente: `tools/activos/estadisticas.mjs` (solo lectura). El detalle y las reglas de conteo están en el manifiesto `activos.json`.

## Regenerar

```bash
node tools/activos/generar.mjs <proyecto> --recetas personalizado --out assets/generated/ui-light --motor Minasuki Render --formato png --html /data/data/com.termux/files/usr/tmp/nyxur-branding/screen-light.html
```

El manifiesto `activos.json` (en `assets/generated/ui-light`) registra hash, receta, paleta, motor y fecha de cada archivo; compruébalo con `node tools/activos/verificar.mjs assets/generated/ui-light`.
