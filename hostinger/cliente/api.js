// Conexión con la API de SeniorFlow en Hostinger (api/index.php, en la misma carpeta del sistema).
const URL_API = (typeof window !== 'undefined' && window.SF_API_URL) || new URL('api/index.php', document.baseURI).href;
const CLAVE_SESION = 'seniorflow-sesion';
export const sesion = {
  leer() { try { return JSON.parse(localStorage.getItem(CLAVE_SESION) || 'null'); } catch { return null; } },
  guardar(s) { try { localStorage.setItem(CLAVE_SESION, JSON.stringify(s)); } catch { /* sin almacenamiento */ } },
  borrar() { try { localStorage.removeItem(CLAVE_SESION); } catch { /* sin almacenamiento */ } }
};
const CODIGOS = { permiso: 'permission-denied', 'no-existe': 'not-found', conflicto: 'aborted', 'sin-sesion': 'unauthenticated', interno: 'internal' };
export const errorSF = (code, message) => { const e = new Error(message || code); e.code = code; return e; };
const alVencer = new Set();
export const alVencerSesion = (f) => { alVencer.add(f); return () => alVencer.delete(f); };
export const llamar = async (accion, datos = {}, opciones = {}) => {
  const s = sesion.leer();
  const token = opciones.token !== undefined ? opciones.token : s?.token;
  let r;
  try {
    r = await fetch(URL_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ accion, ...datos }),
      cache: 'no-store'
    });
  } catch {
    throw errorSF('unavailable', 'No hay conexión con el servidor.');
  }
  let j = null;
  try { j = await r.json(); } catch { j = null; }
  if (!r.ok || !j || !j.ok) {
    const codigo = j?.codigo || (r.status >= 500 ? 'internal' : 'unavailable');
    if (codigo === 'sin-sesion' && token) alVencer.forEach((f) => { try { f(); } catch { /* nada */ } });
    throw errorSF(CODIGOS[codigo] || codigo, j?.error || 'No se pudo completar. Probá de nuevo.');
  }
  return j;
};
