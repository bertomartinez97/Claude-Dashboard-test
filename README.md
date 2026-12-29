# Staffing Ops

Dashboard de una agencia de staffing ficticia. Los datos están en un Google Sheet y la web se publica sola con GitHub. Todos los nombres y datos son inventados.

## Cómo encajan las piezas

```
Google Sheet  →  GitHub Actions  →  comprobaciones  →  GitHub Pages
(los datos)      (lee el Sheet)      (¿cuadran?)        (la web)
```

- Si los datos cuadran, se publica la web nueva.
- Si algo falla, no se publica nada: la web sigue con los últimos datos buenos y GitHub muestra qué fila hay que corregir.
- Se ejecuta con cada cambio en el código y cuando pulsas **Actions > Comprobar y publicar > Run workflow**. Cambiar el Sheet no publica nada por sí solo.
- No hay ejecución programada. Para que se actualice sola cada lunes, añade esto debajo de `on:` en `.github/workflows/publicar.yml`:

  ```yaml
    schedule:
      - cron: '0 6 * * 1'
  ```

| Pieza | Dónde está |
|---|---|
| Enlace del Sheet | `fuente.json` |
| Definición de cada métrica y umbrales de alerta | `web/metrics.js` |
| Comprobaciones | `scripts/checks.mjs` |
| Páginas y diseño | `web/app.js`, `web/style.css` |
| Cuándo y cómo se publica | `.github/workflows/publicar.yml` |
| Reglas para Claude Code | `CLAUDE.md` |

**¿Y Supabase?** Lovable lo usa como base de datos. Aquí ese papel lo hace el Sheet, y basta porque la web solo lee. Haría falta una base de datos si los usuarios escribieran desde la web o hubiera mucho más volumen.

## Puesta en marcha

1. En Drive, sube `data/staffing-ops-datos.xlsx` y ábrelo con Google Sheets. Guárdalo como hoja de cálculo de Google (Archivo > Guardar como Hojas de cálculo de Google).
2. Compártelo como **Cualquier persona con el enlace: lector**.
3. Copia el enlace del Sheet y pégalo en `fuente.json`. Las pestañas tienen que llamarse `worksites` y `semanal`. Sin enlace, se usan los datos de ejemplo de `data/`.
4. En GitHub, ve a **Settings > Pages** y elige **GitHub Actions** en *Source*.
5. Lanza **Run workflow**. La dirección de la web aparece al terminar.

## Tres pruebas para aprender

1. **Cambia un dato.** En `semanal`, filas 1944, 1984, 2024 y 2064 (Planta Wexcombe, últimas 4 semanas), pon la tarifa en 33 y lanza el workflow. Con el periodo de 4 semanas, su alerta de margen bajo desaparece.
2. **Rompe un dato.** Escribe "pendiente" en una celda de `horas`. El workflow falla, dice la fila y la web no cambia.
3. **Cambia el código.** Pide a Claude Code que suba el umbral de margen del 12 % al 15 %. Abrirá un pull request, se pasarán las comprobaciones y, cuando lo aceptes, se publicará.

La pestaña `control` calcula el total con fórmulas del Sheet, para contrastarlo con el dashboard en 52 semanas.

## Antes de usar datos reales

Este montaje es **público**: cualquiera con el enlace ve la web, el Sheet y, si el repositorio es público, el código. Para datos de empresa cambian dos piezas y el resto sirve igual:

- **Lectura:** una cuenta de servicio con acceso al Sheet privado, o una consulta SQL, con la clave guardada en los *secrets* de GitHub.
- **Publicación:** un alojamiento con inicio de sesión, el que apruebe IT.

## En tu ordenador

Con Node 22 o posterior: `npm test` pasa las pruebas y `npm run build` prepara la web en `dist/`. Para verla: `npx serve dist`.
