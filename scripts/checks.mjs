// Comprobaciones automáticas. Si alguna falla, no se publica nada y se mantiene la versión anterior.
import '../web/datos.js';
import '../web/metrics.js';

const { leerTabla, construir } = globalThis.DATOS;
const { groupBy, metrics } = globalThis.METRICS;
const DIA = 864e5;

export function comprobar(csvSitios, csvSemanal) {
  const errores = [], avisos = [];
  const mal = (msg) => errores.push(msg);
  let sitios, semanal;
  try { sitios = leerTabla('worksites', csvSitios); semanal = leerTabla('semanal', csvSemanal); } catch (e) { return { errores: [e.message], avisos }; }
  if (!sitios.length || !semanal.length) return { errores: ['Alguna de las dos pestañas está vacía.'], avisos };

  // 1. Lista de worksites: completa, sin repetidos y con una sola región por manager y un solo sector por cliente
  const ids = new Set();
  const una = { manager: ['region', new Map()], cliente: ['sector', new Map()] };
  for (const s of sitios) {
    const f = `worksites, fila ${s._fila}`;
    for (const c of ['worksite_id', 'worksite', 'cliente', 'sector', 'region', 'manager']) if (!s[c]) mal(`${f}: falta ${c}.`);
    if (ids.has(s.worksite_id)) mal(`${f}: el worksite_id ${s.worksite_id} está repetido.`);
    ids.add(s.worksite_id);
    for (const [k, [v, m]] of Object.entries(una)) {
      if (m.has(s[k]) && m.get(s[k]) !== s[v]) mal(`${f}: ${s[k]} aparece con más de un valor en ${v} (${m.get(s[k])} y ${s[v]}).`);
      m.set(s[k], s[v]);
    }
  }

  // 2. Cada fila semanal, por separado
  const vistas = new Set();
  for (const r of semanal) {
    const f = `semanal, fila ${r._fila}`;
    if (!r.semana) { mal(`${f}: la semana no es una fecha con formato AAAA-MM-DD.`); continue; }
    if (new Date(r.semana).getUTCDay() !== 1) mal(`${f}: ${r.semana} no es lunes.`);
    if (!ids.has(r.worksite_id)) mal(`${f}: el worksite ${r.worksite_id || '(vacío)'} no está en la pestaña worksites.`);
    const clave = `${r.semana} ${r.worksite_id}`;
    if (vistas.has(clave)) mal(`${f}: ${r.worksite_id} ya tiene datos en la semana ${r.semana}.`);
    vistas.add(clave);
    const vacios = Object.entries(r).filter(([, v]) => Number.isNaN(v)).map(([k]) => k);
    if (vacios.length) { mal(`${f}: ${vacios.join(', ')} no es un número válido.`); continue; }
    const negativos = Object.entries(r).filter(([, v]) => typeof v === 'number' && v < 0).map(([k]) => k);
    if (negativos.length) mal(`${f}: ${negativos.join(', ')} es negativo.`);
    if (r.asignados_final !== r.asignados_inicio + r.altas - r.bajas) mal(`${f}: asignados_final es ${r.asignados_final}, pero inicio + altas - bajas da ${r.asignados_inicio + r.altas - r.bajas}.`);
    if (r.asignados_final > r.solicitados) mal(`${f}: hay más asignados (${r.asignados_final}) que solicitados (${r.solicitados}).`);
    if (r.altas !== r.empiezan) mal(`${f}: altas (${r.altas}) y empiezan (${r.empiezan}) no coinciden.`);
    if (!(r.aplican >= r.pasan_background && r.pasan_background >= r.empiezan)) mal(`${f}: el embudo no cuadra (aplican ${r.aplican}, pasan ${r.pasan_background}, empiezan ${r.empiezan}).`);
    if (r.salario >= r.tarifa) mal(`${f}: el salario (${r.salario}) no es menor que la tarifa (${r.tarifa}).`);
  }
  if (errores.length) return { errores, avisos };

  // 3. Todas las semanas seguidas, y todos los worksites en todas
  const semanas = [...new Set(semanal.map((r) => r.semana))].sort();
  if (semanas.length < 52) mal(`Hay ${semanas.length} semanas y hacen falta al menos 52.`);
  for (let i = 1; i < semanas.length; i++) if (new Date(semanas[i]) - new Date(semanas[i - 1]) !== 7 * DIA) mal(`Faltan semanas entre ${semanas[i - 1]} y ${semanas[i]}.`);
  for (const s of semanas) { const n = [...ids].filter((id) => !vistas.has(`${s} ${id}`)); if (n.length) mal(`Semana ${s}: faltan datos de ${n.slice(0, 5).join(', ')}${n.length > 5 ? ` y ${n.length - 5} más` : ''}.`); }

  // 4. El final de una semana es el inicio de la siguiente
  const orden = [...semanal].sort((a, b) => a.worksite_id.localeCompare(b.worksite_id) || a.semana.localeCompare(b.semana));
  orden.forEach((r, i) => { const p = orden[i - 1]; if (p?.worksite_id === r.worksite_id && p.asignados_final !== r.asignados_inicio) mal(`semanal, fila ${r._fila}: ${r.worksite_id} empieza con ${r.asignados_inicio}, pero la semana anterior acabó con ${p.asignados_final}.`); });
  if (errores.length) return { errores, avisos };

  // 5. El revenue total es el mismo se agrupe como se agrupe
  const D = construir(sitios, semanal), total = metrics(D.rows);
  for (const k of ['region', 'manager', 'client', 'sector']) {
    const t = groupBy(D.rows, (r) => D.worksites[r.ws][k]).reduce((a, g) => a + g.revenue, 0);
    if (Math.abs(t - total.revenue) > 0.01) mal(`El revenue por ${k} (${t.toFixed(2)}) no coincide con el total (${total.revenue.toFixed(2)}).`);
  }

  // Aviso, no error: salto raro en la última semana
  const [antes, ahora] = [2, 1].map((n) => metrics(D.rows.filter((r) => r.week === D.WEEKS - n)).revenue);
  if (Math.abs(ahora / antes - 1) > 0.25) avisos.push(`El revenue de la última semana cambia un ${Math.round((ahora / antes - 1) * 100)} % frente a la anterior. Puede ser real, pero revísalo.`);
  return { errores, avisos, resumen: `${sitios.length} worksites, ${semanas.length} semanas, última ${semanas.at(-1)}, revenue de 52 semanas ${Math.round(total.revenue)} $` };
}
