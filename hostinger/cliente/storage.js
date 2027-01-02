// Fotos: se suben a la carpeta archivos/ del hosting por medio de la API.
import { llamar } from './api.js';
const urls = new Map();
export const getStorage = () => ({});
export const ref = (s, ruta) => ({ ruta: String(ruta || ''), fullPath: String(ruta || '') });
export const uploadString = async (r, valor, formato) => {
  const dataUrl = formato === 'data_url' ? valor : `data:image/jpeg;base64,${valor}`;
  const j = await llamar('subir', { ruta: r.ruta, valor: dataUrl });
  urls.set(r.ruta, j.url);
  return { ref: r };
};
export const getDownloadURL = async (r) => urls.get(r.ruta) || (await llamar('urlArchivo', { ruta: r.ruta })).url;
