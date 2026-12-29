# Reglas para este repositorio

- Dashboard en español de una agencia ficticia. No añadas datos reales ni nombres de empresas reales: el repositorio y la web pueden ser públicos.
- Las métricas y los umbrales se definen solo en `web/metrics.js`. No calcules métricas en `web/app.js`.
- Al agregar, suma numeradores y denominadores. Nunca hagas la media de porcentajes.
- Si cambias una columna del Sheet, actualiza `web/datos.js`, `scripts/checks.mjs`, los CSV de `data/` y las pruebas en el mismo cambio.
- No quites ni relajes una comprobación para que pase el workflow: corrige el dato o pregunta.
- Cada comprobación nueva lleva una prueba en `tests/` que rompe el dato y verifica que se detecta.
- Rojo y verde solo para alertas. Un único color de acento.
- Antes de abrir un pull request: `npm test` y `npm run build`. No hagas push directo a `main`.

## Definiciones

- Revenue = horas x tarifa
- Coste laboral = horas x salario x 1,15
- Margen bruto % = (revenue - coste laboral) / revenue
- Fill rate = asignados al final / solicitados
- Attrition semanal = bajas / asignados al inicio
- Conversión de onboarding = empiezan / aplican
- Para volver al umbral = margen bruto semanal que se recuperaría al llegar justo al umbral. Con varias alertas, la mayor, nunca la suma. La rotación no tiene coste en los datos: se mide en bajas de más por semana.
- La alerta de volumen se mide siempre en 13 semanas, sea cual sea el periodo elegido.
- Un diagnóstico solo compara lo que los datos sostienen: no sugieras una causa sin comprobar que distingue a ese worksite de los demás.
