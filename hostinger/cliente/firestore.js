// Reemplazo de Firestore que guarda en la API de SeniorFlow en Hostinger.
// Mantiene el mismo uso que Firestore (collection, doc, onSnapshot, setDoc…),
// así el resto del sistema no cambia. Los cambios de otras computadoras llegan
// preguntando al servidor cada pocos segundos.
import { llamar, errorSF } from './api.js';

const ESP = '__sfOp';
const copia = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const nuevoId = () => {
  const c = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const b = new Uint8Array(20); crypto.getRandomValues(b);
  return Array.from(b, (x) => c[x % c.length]).join('');
};

// ---------- Referencias ----------
export const getFirestore = () => ({ tipo: 'sf-hostinger' });
export const collection = (db, ...p) => {
  const base = db && db.col && db.id ? `${db.col}/${db.id}` : '';
  return { type: 'collection', col: [base, ...p].filter(Boolean).join('/') };
};
export const doc = (a, ...p) => {
  if (a && a.type === 'collection') return { type: 'document', col: a.col, id: p.length ? p.join('/') : nuevoId(), get path() { return `${this.col}/${this.id}`; } };
  const partes = p.join('/').split('/');
  const id = partes.pop();
  return { type: 'document', col: partes.join('/'), id, get path() { return `${this.col}/${this.id}`; } };
};
const rutaDoc = (r) => `${r.col}/${r.id}`;

// ---------- Datos locales ----------
const docs = new Map(); // ruta -> { datos, version }
const porColeccion = new Map(); // col -> Set(id)
const pendientes = new Map(); // ruta -> escrituras en curso
const guardarLocal = (ruta, valor) => {
  const partes = ruta.split('/'); const id = partes.pop(); const col = partes.join('/');
  if (!porColeccion.has(col)) porColeccion.set(col, new Set());
  if (valor) { docs.set(ruta, valor); porColeccion.get(col).add(id); }
  else { docs.delete(ruta); porColeccion.get(col).delete(id); }
};

// ---------- Mismas reglas de fusión que el servidor ----------
const aplicar = (actual, v) => {
  if (v && typeof v === 'object' && v[ESP] === 'inc') return Number(actual || 0) + Number(v.x || 0);
  if (v && typeof v === 'object' && v[ESP] === 'union') { const arr = Array.isArray(actual) ? [...actual] : []; v.x.forEach((i) => { if (!arr.some((a) => JSON.stringify(a) === JSON.stringify(i))) arr.push(i); }); return arr; }
  if (v && typeof v === 'object' && v[ESP] === 'remove') { const arr = Array.isArray(actual) ? actual : []; return arr.filter((a) => !v.x.some((i) => JSON.stringify(a) === JSON.stringify(i))); }
  if (v && typeof v === 'object' && v[ESP] === 'delete') return undefined;
  if (v && typeof v === 'object' && v[ESP] === 'ts') return new Date().toISOString();
  return limpiarValor(v);
};
const limpiarValor = (v) => {
  if (v === null || typeof v !== 'object') return v;
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map(limpiarValor);
  const out = {};
  Object.entries(v).forEach(([k, x]) => { if (x === undefined) return; const r = aplicar(undefined, x); if (r !== undefined) out[k] = r; });
  return out;
};
const fusionar = (base, cambios, profundo) => {
  const out = { ...(base || {}) };
  Object.entries(cambios || {}).forEach(([k, v]) => {
    if (v === undefined) return;
    if (k.includes('.')) {
      const partes = k.split('.'); let obj = out;
      partes.slice(0, -1).forEach((pp) => { obj[pp] = { ...(obj[pp] && typeof obj[pp] === 'object' && !Array.isArray(obj[pp]) ? obj[pp] : {}) }; obj = obj[pp]; });
      const u = partes[partes.length - 1]; const r = aplicar(obj[u], v); if (r === undefined) delete obj[u]; else obj[u] = r;
      return;
    }
    if (profundo && v && typeof v === 'object' && !Array.isArray(v) && !v[ESP] && !(v instanceof Date) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) { out[k] = fusionar(out[k], v, true); return; }
    const r = aplicar(out[k], v); if (r === undefined) delete out[k]; else out[k] = r;
  });
  return out;
};
// Lo que viaja al servidor: fechas como texto, sin undefined.
const paraEnviar = (v) => JSON.parse(JSON.stringify(v ?? {}, (k, x) => (x instanceof Date ? x.toISOString() : x)));

// ---------- Fotos instantáneas (snapshots) ----------
const meta = { fromCache: false, hasPendingWrites: false };
const snapDoc = (ref) => {
  const d = docs.get(rutaDoc(ref));
  return { id: ref.id, ref, exists: () => Boolean(d), data: () => (d ? copia(d.datos) : undefined), get: (campo) => (d ? copia(d.datos?.[campo]) : undefined), metadata: meta };
};
const snapColeccion = (col) => {
  const ids = [...(porColeccion.get(col) || [])];
  const lista = ids.map((id) => snapDoc({ type: 'document', col, id }));
  return { docs: lista, empty: !lista.length, size: lista.length, forEach: (f) => lista.forEach(f), docChanges: () => [], metadata: meta };
};

// ---------- Escuchas y sondeo de cambios ----------
const vigilados = new Map(); // clave -> { tipo, ruta, seq, cargado, subs:Set }
const claveDe = (t) => (t.type === 'document' ? `doc:${rutaDoc(t)}` : `col:${t.col}`);
const avisar = (w) => {
  const s = w.tipo === 'doc' ? snapDoc(w.ref) : snapColeccion(w.ruta);
  w.subs.forEach((o) => { try { o.next(s); } catch (e) { console.error(e); } });
};
const avisarRuta = (ruta) => {
  const col = ruta.split('/').slice(0, -1).join('/');
  const a = vigilados.get(`col:${col}`); if (a?.cargado) avisar(a);
  const b = vigilados.get(`doc:${ruta}`); if (b?.cargado) avisar(b);
};
const cargar = async (w) => {
  w.cargando = true;
  try {
    if (w.tipo === 'doc') {
      const j = await llamar('leerDoc', { ruta: w.ruta });
      guardarLocal(w.ruta, j.doc ? { datos: j.doc.datos, version: j.doc.version } : null);
      w.seq = j.seq;
    } else {
      const j = await llamar('leerColeccion', { ruta: w.ruta });
      const antes = new Set(porColeccion.get(w.ruta) || []);
      j.docs.forEach((d) => { if (!pendientes.get(`${w.ruta}/${d.id}`)) guardarLocal(`${w.ruta}/${d.id}`, { datos: d.datos, version: d.version }); antes.delete(d.id); });
      antes.forEach((id) => { if (!pendientes.get(`${w.ruta}/${id}`)) guardarLocal(`${w.ruta}/${id}`, null); });
      w.seq = j.seq;
    }
    w.cargado = true; w.cargando = false;
    avisar(w);
  } catch (e) {
    w.cargando = false;
    if (e.code === 'unavailable') { setTimeout(() => { if (vigilados.get(w.clave) === w && !w.cargado) cargar(w); }, 4000); return; }
    w.subs.forEach((o) => { try { o.error?.(e); } catch { /* nada */ } });
  }
};
let sondeando = false;
const sondear = async () => {
  if (sondeando) return;
  const lista = [...vigilados.values()].filter((w) => w.cargado);
  if (!lista.length) return;
  sondeando = true;
  try {
    const desde = Math.min(...lista.map((w) => w.seq));
    const j = await llamar('cambios', { desde, vigilados: lista.map((w) => ({ ruta: w.ruta, tipo: w.tipo, seq: w.seq })) });
    const tocados = new Set();
    (j.cambios || []).forEach((c) => {
      (c.docs || []).forEach((d) => {
        const ruta = c.tipo === 'doc' ? c.ruta : `${c.ruta}/${d.id}`;
        if (pendientes.get(ruta)) return;
        const actual = docs.get(ruta);
        if (d.borrado) { if (actual) { guardarLocal(ruta, null); tocados.add(ruta); } return; }
        if (actual && actual.version > d.version) return;
        guardarLocal(ruta, { datos: d.datos, version: d.version }); tocados.add(ruta);
      });
    });
    lista.forEach((w) => { if (vigilados.get(w.clave) === w) w.seq = Math.max(w.seq, j.seq); });
    tocados.forEach(avisarRuta);
  } catch (e) {
    if (e.code !== 'unavailable' && e.code !== 'unauthenticated') console.warn('SeniorFlow: no se pudieron traer los cambios.', e);
  } finally { sondeando = false; }
};
const intervalo = () => (typeof document !== 'undefined' && document.hidden ? 20000 : 3000);
let reloj = null;
const programar = () => { clearTimeout(reloj); reloj = setTimeout(async () => { await sondear(); programar(); }, intervalo()); };
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { sondear(); programar(); } });
  window.addEventListener('focus', () => sondear());
  window.addEventListener('online', () => sondear());
}
programar();

export const onSnapshot = (t, a, b) => {
  const next = typeof a === 'function' ? a : a?.next;
  const error = typeof a === 'function' ? b : a?.error;
  const clave = claveDe(t);
  let w = vigilados.get(clave);
  if (!w) {
    w = { clave, tipo: t.type === 'document' ? 'doc' : 'col', ruta: t.type === 'document' ? rutaDoc(t) : t.col, ref: t, seq: 0, cargado: false, cargando: false, subs: new Set() };
    vigilados.set(clave, w);
  }
  const o = { next: next || (() => {}), error };
  w.subs.add(o);
  if (w.cargado) setTimeout(() => { if (w.subs.has(o)) o.next(w.tipo === 'doc' ? snapDoc(w.ref) : snapColeccion(w.ruta)); }, 0);
  else if (!w.cargando) cargar(w);
  return () => { w.subs.delete(o); if (!w.subs.size && vigilados.get(clave) === w) vigilados.delete(clave); };
};

// ---------- Escritura ----------
// Se aplica al instante en pantalla y se manda al servidor; si el servidor lo
// rechaza, se vuelve atrás y la operación falla con el motivo.
const enviar = async (ops, localmente) => {
  const previos = new Map();
  localmente.forEach(({ ruta, nuevo }) => {
    if (!previos.has(ruta)) previos.set(ruta, docs.get(ruta) || null);
    pendientes.set(ruta, (pendientes.get(ruta) || 0) + 1);
    const antes = docs.get(ruta);
    guardarLocal(ruta, nuevo === null ? null : { datos: nuevo, version: antes?.version || 0 });
  });
  new Set(localmente.map((x) => x.ruta)).forEach(avisarRuta);
  const soltar = () => localmente.forEach(({ ruta }) => { const n = (pendientes.get(ruta) || 1) - 1; if (n <= 0) pendientes.delete(ruta); else pendientes.set(ruta, n); });
  try {
    const j = await llamar('escribir', { ops });
    soltar();
    (j.resultados || []).forEach((r) => { if (!pendientes.get(r.ruta)) guardarLocal(r.ruta, r.version ? { datos: r.datos, version: r.version } : null); });
    new Set((j.resultados || []).map((r) => r.ruta)).forEach(avisarRuta);
    return j;
  } catch (e) {
    soltar();
    previos.forEach((v, ruta) => { if (!pendientes.get(ruta)) guardarLocal(ruta, v); });
    previos.forEach((v, ruta) => avisarRuta(ruta));
    throw e;
  }
};
const opSet = (ref, v, o) => {
  const ruta = rutaDoc(ref);
  const prev = docs.get(ruta)?.datos;
  return { op: { tipo: 'set', ruta, datos: paraEnviar(v), merge: Boolean(o?.merge) }, local: { ruta, nuevo: o?.merge ? fusionar(prev, v, true) : limpiarValor(v) } };
};
const opUpdate = (ref, v) => {
  const ruta = rutaDoc(ref);
  const prev = docs.get(ruta)?.datos;
  return { op: { tipo: 'update', ruta, datos: paraEnviar(v) }, local: { ruta, nuevo: fusionar(prev, v, false) } };
};
const opBorrar = (ref) => { const ruta = rutaDoc(ref); return { op: { tipo: 'borrar', ruta }, local: { ruta, nuevo: null } }; };

export const setDoc = async (ref, v, o) => { const x = opSet(ref, v, o); await enviar([x.op], [x.local]); };
export const updateDoc = async (ref, v) => { const x = opUpdate(ref, v); await enviar([x.op], [x.local]); };
export const deleteDoc = async (ref) => { const x = opBorrar(ref); await enviar([x.op], [x.local]); };
export const addDoc = async (c, v) => { const r = doc(c); await setDoc(r, v); return r; };

export const getDoc = async (ref) => {
  const ruta = rutaDoc(ref);
  const j = await llamar('leerDoc', { ruta });
  if (!pendientes.get(ruta)) guardarLocal(ruta, j.doc ? { datos: j.doc.datos, version: j.doc.version } : null);
  return snapDoc(ref);
};
// Consultas simples: solo «campo == valor» (el servidor filtra antes de mandar).
export const where = (campo, op, valor) => ({ campo: String(campo), op, valor });
export const query = (c, ...filtros) => ({ ...c, filtros: [...(c.filtros || []), ...filtros.filter((f) => f && f.op === '==')] });
export const getDocs = async (c) => {
  const j = await llamar('leerColeccion', { ruta: c.col, ...(c.filtros && c.filtros.length ? { donde: c.filtros.map((f) => [f.campo, f.valor]) } : {}) });
  const lista = j.docs.map((d) => ({ id: d.id, ref: { type: 'document', col: c.col, id: d.id }, exists: () => true, data: () => copia(d.datos), metadata: meta }));
  return { docs: lista, empty: !lista.length, size: lista.length, forEach: (f) => lista.forEach(f), docChanges: () => [], metadata: meta };
};

export const writeBatch = () => {
  const cola = [];
  const lote = {
    set: (ref, v, o) => { cola.push(opSet(ref, v, o)); return lote; },
    update: (ref, v) => { cola.push(opUpdate(ref, v)); return lote; },
    delete: (ref) => { cola.push(opBorrar(ref)); return lote; },
    commit: async () => { if (cola.length) await enviar(cola.map((x) => x.op), cola.map((x) => x.local)); }
  };
  return lote;
};

// Transacción: lee del servidor, arma los cambios y los graba solo si nadie
// tocó esos datos en el medio; si alguien los tocó, se vuelve a intentar.
export const runTransaction = async (db, fn) => {
  for (let intento = 1; intento <= 6; intento += 1) {
    const versiones = new Map();
    const cola = [];
    const tx = {
      get: async (ref) => {
        const ruta = rutaDoc(ref);
        const j = await llamar('leerDoc', { ruta });
        versiones.set(ruta, j.doc ? j.doc.version : 0);
        if (!pendientes.get(ruta)) guardarLocal(ruta, j.doc ? { datos: j.doc.datos, version: j.doc.version } : null);
        return snapDoc(ref);
      },
      set: (ref, v, o) => { cola.push(opSet(ref, v, o)); return tx; },
      update: (ref, v) => { cola.push(opUpdate(ref, v)); return tx; },
      delete: (ref) => { cola.push(opBorrar(ref)); return tx; }
    };
    const resultado = await fn(tx);
    if (!cola.length) return resultado;
    const yaControladas = new Set();
    const ops = cola.map((x) => {
      const op = { ...x.op };
      if (versiones.has(op.ruta) && !yaControladas.has(op.ruta)) { op.siVersion = versiones.get(op.ruta); yaControladas.add(op.ruta); }
      return op;
    });
    try {
      await enviar(ops, cola.map((x) => x.local));
      return resultado;
    } catch (e) {
      if (e.code !== 'aborted' || intento === 6) throw e;
      await new Promise((r) => setTimeout(r, 80 * intento + Math.random() * 120));
    }
  }
  throw errorSF('aborted', 'No se pudo guardar. Probá de nuevo.');
};

// ---------- Valores especiales ----------
export const increment = (x) => ({ [ESP]: 'inc', x: Number(x) || 0 });
export const arrayUnion = (...x) => ({ [ESP]: 'union', x });
export const arrayRemove = (...x) => ({ [ESP]: 'remove', x });
export const deleteField = () => ({ [ESP]: 'delete' });
export const serverTimestamp = () => ({ [ESP]: 'ts' });
