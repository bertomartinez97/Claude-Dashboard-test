// Convierte el enlace de una pestaña, tal como se copia del navegador, en el enlace que devuelve su CSV.
export function urlCsv(enlace) {
  const id = /^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]+)/.exec(enlace)?.[1], gid = /[?#&]gid=(\d+)/.exec(enlace)?.[1];
  if (!id || !gid) throw new Error(`El enlace "${enlace}" no vale. Abre la pestaña en el navegador y copia la dirección entera, con su gid.`);
  return `https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`;
}
