// Inicio de sesión con email y contraseña contra la API de Hostinger.
import { llamar, sesion, alVencerSesion, errorSF } from './api.js';
const principal = { app: { options: {}, name: '[DEFAULT]' }, currentUser: null, principal: true };
const oyentes = new Set();
let listo = false;
const avisar = () => oyentes.forEach((cb) => { try { cb(principal.currentUser); } catch (e) { console.error(e); } });
const usuario = (uid, email) => ({ uid, email, isAnonymous: false });
(async () => {
  const s = sesion.leer();
  if (s?.token) {
    try { const j = await llamar('yo'); principal.currentUser = usuario(j.uid, j.email); }
    catch (e) { if (e.code === 'unauthenticated') sesion.borrar(); else if (s.uid) principal.currentUser = usuario(s.uid, s.email); }
  }
  listo = true;
  avisar();
})();
alVencerSesion(() => { sesion.borrar(); principal.currentUser = null; avisar(); });
export const getAuth = (app) => (app && app.name && app.name !== '[DEFAULT]' ? { app, currentUser: null, principal: false } : principal);
export const onAuthStateChanged = (a, cb) => {
  if (!a?.principal) return () => {};
  oyentes.add(cb);
  if (listo) setTimeout(() => cb(principal.currentUser), 0);
  return () => oyentes.delete(cb);
};
export const signInWithEmailAndPassword = async (a, email, clave) => {
  const j = await llamar('ingresar', { email, clave }, { token: null });
  const u = usuario(j.uid, j.email);
  if (a?.principal) { sesion.guardar({ token: j.token, uid: j.uid, email: j.email }); principal.currentUser = u; avisar(); }
  return { user: u };
};
// Crea la cuenta de otra persona (consola o administrador de empresa) sin cambiar la sesión actual.
export const createUserWithEmailAndPassword = async (a, email, clave) => {
  const j = await llamar('crearCuenta', { email, clave });
  return { user: usuario(j.uid, j.email) };
};
export const signOut = async (a) => {
  if (!a?.principal) return;
  try { await llamar('salir'); } catch { /* igual se cierra acá */ }
  sesion.borrar(); principal.currentUser = null; avisar();
};
export const sendPasswordResetEmail = async () => { throw errorSF('auth/operation-not-allowed', 'En este sistema la contraseña nueva la pone la Consola.'); };
export const signInAnonymously = async () => { throw errorSF('auth/operation-not-allowed', 'No disponible.'); };
export const signInWithCustomToken = signInAnonymously;
if (typeof window !== 'undefined') {
  window.__sfBackend = {
    tipo: 'hostinger',
    restablecerClave: (email, clave) => llamar('restablecerClave', { email, clave }),
    cambiarClave: (actual, nueva) => llamar('cambiarClave', { actual, nueva }),
    resumenEmpresas: () => llamar('resumenEmpresas').then((j) => j.empresas || {}),
    cambiarAdminEmpresa: (empresaId, email, nombre) => llamar('cambiarAdminEmpresa', { empresaId, email, nombre }),
    eliminarEmpresa: (empresaId, confirmar) => llamar('eliminarEmpresa', { empresaId, confirmar })
  };
}
