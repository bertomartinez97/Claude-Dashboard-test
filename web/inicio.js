// Carga los datos ya comprobados y arranca el dashboard.
(async () => {
  const pedir = async (f) => { const r = await fetch(f, { cache: 'no-cache' }); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; };
  try {
    const [sitios, semanal, meta] = await Promise.all([pedir('data/worksites.csv').then((r) => r.text()), pedir('data/semanal.csv').then((r) => r.text()), pedir('data/meta.json').then((r) => r.json())]);
    globalThis.DATA = DATOS.construir(DATOS.leerTabla('worksites', sitios), DATOS.leerTabla('semanal', semanal));
    document.getElementById('actualizado').textContent = `Datos leídos el ${new Date(meta.leido).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })} (${meta.origen}).`;
    const s = document.createElement('script'); s.src = 'app.js'; document.body.append(s);
  } catch (e) {
    document.getElementById('page').innerHTML = '<p class="empty">No se han podido cargar los datos. Recarga la página en unos minutos.</p>';
    console.error(e);
  }
})();
