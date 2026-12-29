// Lee los datos, los comprueba y, solo si están bien, prepara la web en dist/.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { appendFileSync } from 'node:fs';
import { comprobar } from './checks.mjs';
import { urlCsv } from './sheet.mjs';

const raiz = new URL('../', import.meta.url);
const fuente = JSON.parse(await readFile(new URL('fuente.json', raiz), 'utf8'));
const pestañas = ['worksites', 'semanal'];
const puestas = pestañas.filter((p) => fuente[p]);
const informe = (t) => { console.log(t); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, t + '\n\n'); };
const parar = (t) => { informe(t); process.exit(1); };

if (puestas.length === 1) parar(`En fuente.json falta el enlace de la pestaña "${pestañas.find((p) => !fuente[p])}".`);
const leer = async (p) => {
  if (!puestas.length) return readFile(new URL(`data/${p}.csv`, raiz), 'utf8');
  const r = await fetch(urlCsv(fuente[p]), { signal: AbortSignal.timeout(60000) });
  const t = await r.text();
  // Si el Sheet no está compartido, Google devuelve una página de inicio de sesión, no un CSV
  if (!r.ok || !/csv/.test(r.headers.get('content-type') ?? '')) throw new Error(`No se puede leer la pestaña "${p}" (respuesta ${r.status}). Revisa que el Sheet esté compartido como "Cualquier persona con el enlace: lector".`);
  return t;
};

let csv;
try { csv = await Promise.all(pestañas.map(leer)); } catch (e) { parar(e.message); }
const { errores, avisos, resumen } = comprobar(...csv);
avisos.forEach((a) => informe(`Aviso: ${a}`));
if (errores.length) parar(`Datos con ${errores.length} ${errores.length === 1 ? 'error' : 'errores'}. No se publica nada.\n\n${errores.slice(0, 20).map((e) => `- ${e}`).join('\n')}${errores.length > 20 ? `\n- y ${errores.length - 20} más` : ''}`);

const dist = new URL('dist/', raiz);
await rm(dist, { recursive: true, force: true });
await cp(new URL('web/', raiz), dist, { recursive: true });
await mkdir(new URL('data/', dist), { recursive: true });
await Promise.all(pestañas.map((p, i) => writeFile(new URL(`data/${p}.csv`, dist), csv[i])));
await writeFile(new URL('data/meta.json', dist), JSON.stringify({ leido: new Date().toISOString(), origen: puestas.length ? 'Google Sheet' : 'archivo de ejemplo' }));
informe(`Datos correctos: ${resumen}.`);
