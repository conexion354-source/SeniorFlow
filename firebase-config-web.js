// Versión para la app de stock del celular (carga Firebase desde el CDN).
// Misma base de datos que firebase-config.js; no la usa el sistema principal.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-app.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js';
import { getStorage } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-storage.js';

const firebaseConfig = {
  apiKey: "AIzaSyCm35oVEiiFZr8bNgJZJXQp_6JJqMFSSD4",
  authDomain: "mundoledcontrol.firebaseapp.com",
  projectId: "mundoledcontrol",
  storageBucket: "mundoledcontrol.firebasestorage.app",
  messagingSenderId: "1058675840412",
  appId: "1:1058675840412:web:f5f739886abbd7b4fa2459",
  measurementId: "G-6TYTKKN90Y"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// La caja y los movimientos deben reflejar siempre el estado compartido de
// Firebase. No se habilita persistencia IndexedDB para evitar que una PC
// opere con una copia local vieja de la caja.
const db = getFirestore(app);
const storage = getStorage(app);

export { auth, db, storage, firebaseConfig };
