// Convierte el enlace del Sheet, tal como se copia del navegador, en el enlace que devuelve una pestaña como CSV.
// Si la pestaña no existe, Google devuelve la primera: lo detecta la comprobación de columnas.
export function urlCsv(enlace, pestaña) {
  const id = /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]+)/.exec(enlace)?.[1];
  if (!id) throw new Error(`El enlace "${enlace}" no es de un Google Sheet.`);
  return `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(pestaña)}`;
}
