// firebase-config-web.js carga Firebase desde el CDN, igual que este archivo.
// El firebase-config.js del sistema principal usa paquetes npm (se compila
// dentro de app.js) y el navegador no puede abrirlo suelto: por eso la app de
// stock quedaba trabada en «Conectando...».
import { auth, db, storage } from './firebase-config-web.js?v=seniorflow-stock-mobile-20261209-11';
import { signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-auth.js';
import { collection as firestoreCollection, doc as firestoreDoc, onSnapshot, updateDoc } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-firestore.js';
import { ref as storageRef, uploadString, getDownloadURL } from 'https://www.gstatic.com/firebasejs/12.11.0/firebase-storage.js';

const collection = (database, ...path) => firestoreCollection(database, ...path);
const doc = (database, ...path) => firestoreDoc(database, ...path);

const $ = (id) => document.getElementById(id);
const els = {
  loginScreen: $('loginScreen'),
  appScreen: $('appScreen'),
  loginForm: $('loginForm'),
  loginBtn: $('loginBtn'),
  accessCode: $('accessCode'),
  loginStatus: $('loginStatus'),
  syncStatus: $('syncStatus'),
  installBtn: $('installBtn'),
  logoutBtn: $('logoutBtn'),
  searchInput: $('searchInput'),
  searchPanel: $('searchPanel'),
  scanBtn: $('scanBtn'),
  scanBarcodeBtn: $('scanBarcodeBtn'),
  cameraPanel: $('cameraPanel'),
  video: $('video'),
  cameraStatus: $('cameraStatus'),
  stopScanBtn: $('stopScanBtn'),
  results: $('results'),
  selectedCard: $('selectedCard'),
  productImage: $('productImage'),
  productTitle: $('productTitle'),
  productMeta: $('productMeta'),
  productStock: $('productStock'),
  photoInput: $('photoInput'),
  photoGalleryInput: $('photoGalleryInput'),
  photoHint: $('photoHint'),
  modoSumarBtn: $('modoSumarBtn'),
  modoFinalBtn: $('modoFinalBtn'),
  qtyLabel: $('qtyLabel'),
  qtyHint: $('qtyHint'),
  switchCamBtn: $('switchCamBtn'),
  continuoChk: $('continuoChk'),
  proveedorInput: $('proveedorInput'),
  listaProveedores: $('listaProveedores'),
  proveedoresActuales: $('proveedoresActuales'),
  qtyMinusBtn: $('qtyMinusBtn'),
  qtyPlusBtn: $('qtyPlusBtn'),
  quickChips: $('quickChips'),
  cancelSheetBtn: $('cancelSheetBtn'),
  photoPreview: $('photoPreview'),
  stockForm: $('stockForm'),
  qtyInput: $('qtyInput'),
  codigoBarrasNuevo: $('codigoBarrasNuevo'),
  codigoProveedorLectura: $('codigoProveedorLectura'),
  saveBtn: $('saveBtn'),
  changeProductBtn: $('changeProductBtn'),
  status: $('status')
};

let productos = [];
let configuracion = null;
let configuracionLista = false;
let usuarioActual = { nombre: 'Control de stock' };
let productoSeleccionado = null;
let deferredPrompt = null;
let scannerCodigo = null;
let fotoNuevaDataUrl = '';
let destinoEscaner = 'buscar';
let modoCarga = localStorage.getItem('stockAppModo') === 'final' ? 'final' : 'sumar';
let camarasDisponibles = [];
let camaraActualId = localStorage.getItem('stockAppCamara') || '';
let fotoComprimiendo = false;
let proveedoresMaestro = [];
let temporizadorAviso = 0;
const DEMO = new URLSearchParams(window.location.search).has('demo');

const normalizarTexto = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const normalizarCodigo = (value) => String(value || '').replace(/[\s\-_.]/g, '').toUpperCase().trim();
const numero = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const parsed = parseFloat(String(value || '0').replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 0;
};
// Lo que viene de un <input type="number"> ya usa punto decimal: «1.5» es
// uno y medio (numero() le sacaba el punto y quedaba 15).
const numeroInput = (value) => {
  const texto = String(value ?? '').trim().replace(',', '.');
  if (!texto) return NaN;
  const n = Number(texto);
  return Number.isFinite(n) ? n : NaN;
};
const ahoraIso = () => new Date().toISOString();
const vibrar = (ms = 60) => { try { navigator.vibrate?.(ms); } catch {} };
const escapar = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[char]));

const obtenerImagen = (producto) => {
  if (producto?.imagen) return producto.imagen;
  if (Array.isArray(producto?.imagenes) && producto.imagenes[0]) return producto.imagenes[0];
  if (producto?.imagenPrincipal) return producto.imagenPrincipal;
  return '';
};

const obtenerCodigoProveedorLectura = (producto) => {
  if (producto?.codigoProveedor) return String(producto.codigoProveedor);
  const costos = Array.isArray(producto?.proveedoresCostos)
    ? producto.proveedoresCostos
    : (Array.isArray(producto?.costosProveedores) ? producto.costosProveedores : []);
  const encontrado = costos.find((item) => item?.codigoProveedor);
  return encontrado?.codigoProveedor ? String(encontrado.codigoProveedor) : '';
};

const costosProveedorDe = (producto) => (Array.isArray(producto?.proveedoresCostos)
  ? producto.proveedoresCostos
  : (Array.isArray(producto?.costosProveedores) ? producto.costosProveedores : []));

const proveedorPrincipalDe = (producto) => {
  if (producto?.proveedor) return String(producto.proveedor);
  const costos = costosProveedorDe(producto);
  return String((costos.find((c) => c?.recomendado) || costos[0])?.proveedor || '');
};

const codigoDeProveedor = (producto, proveedor) => {
  const clave = normalizarTexto(proveedor);
  if (!clave) return '';
  const costo = costosProveedorDe(producto).find((c) => normalizarTexto(c?.proveedor) === clave);
  if (costo?.codigoProveedor) return String(costo.codigoProveedor);
  if (normalizarTexto(producto?.proveedor) === clave && producto?.codigoProveedor) return String(producto.codigoProveedor);
  return '';
};

// Lista de proveedores para elegir: los del maestro de proveedores más los
// que ya figuran en productos, sin repetir.
const renderListaProveedores = () => {
  const vistos = new Map();
  const agregar = (nombre) => {
    const texto = String(nombre || '').trim();
    const clave = normalizarTexto(texto);
    if (clave && !vistos.has(clave)) vistos.set(clave, texto);
  };
  proveedoresMaestro.forEach(agregar);
  productos.forEach((producto) => {
    agregar(producto?.proveedor);
    costosProveedorDe(producto).forEach((c) => agregar(c?.proveedor));
  });
  const nombres = Array.from(vistos.values()).sort((a, b) => a.localeCompare(b, 'es'));
  els.listaProveedores.innerHTML = nombres.map((nombre) => `<option value="${escapar(nombre)}"></option>`).join('');
};

const renderProveedoresActuales = (producto) => {
  const lista = costosProveedorDe(producto)
    .filter((c) => c?.proveedor)
    .map((c) => `${c.proveedor}${c.codigoProveedor ? ` (${c.codigoProveedor})` : ''}`);
  els.proveedoresActuales.textContent = lista.length ? `Proveedores cargados: ${lista.join(' · ')}` : 'Este producto todavía no tiene proveedores cargados.';
};

const camposProducto = (producto) => {
  return [
    producto?.descripcion,
    producto?.detalle,
    producto?.codigo,
    producto?.codigoInterno,
    producto?.codigoBarras,
    producto?.marca,
    producto?.categoria
  ];
};

const tokensBusqueda = (query) => normalizarTexto(query).split(/\s+/).filter(Boolean);

const productoCoincide = (producto, query) => {
  const texto = normalizarTexto(query);
  const codigo = normalizarCodigo(query);
  if (!texto && !codigo) return false;
  const tokens = tokensBusqueda(query);
  const campos = camposProducto(producto);
  const textoCompuesto = normalizarTexto(campos.join(' '));

  return tokens.every((token) => textoCompuesto.includes(token)) || campos.some((campo) => {
    const textField = normalizarTexto(campo);
    const codeField = normalizarCodigo(campo);
    return textField.includes(texto) || (!!codigo && codeField.includes(codigo));
  });
};

const renderStatus = (message, tone = 'slate') => {
  window.clearTimeout(temporizadorAviso);
  els.status.textContent = message || '';
  els.status.className = tone === 'ok' ? 'ok' : (tone === 'error' ? 'error' : '');
  if (message) temporizadorAviso = window.setTimeout(() => { els.status.textContent = ''; }, tone === 'error' ? 5000 : 3200);
};

const renderResults = () => {
  // Con un producto abierto no se redibuja la lista (antes reaparecía debajo
  // de la ficha cada vez que cambiaba cualquier producto en la base).
  if (productoSeleccionado) return;
  const query = els.searchInput.value.trim();
  els.results.innerHTML = '';
  els.results.classList.remove('hidden');
  if (query.length < 2) {
    els.results.innerHTML = '<div class="hint-card"><strong>Buscá o escaneá un producto</strong>Escribí al menos 2 letras o números, o tocá «Escanear código».</div>';
    return;
  }
  const matches = productos
    .filter((producto) => productoCoincide(producto, query))
    .sort((a, b) => String(a.descripcion || '').localeCompare(String(b.descripcion || ''), 'es'))
    .slice(0, 30);

  if (matches.length === 0) {
    els.results.innerHTML = '<div class="hint-card"><strong>Sin resultados</strong>No encontré productos con esa búsqueda.</div>';
    return;
  }

  matches.forEach((producto) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'item';
    const stock = stockDe(producto);
    const nivel = stock <= 0 ? 'zero' : (stock <= 3 ? 'low' : '');
    const proveedor = proveedorPrincipalDe(producto);
    button.innerHTML = `
      <span class="thumb">${obtenerImagen(producto) ? `<img src="${escapar(obtenerImagen(producto))}" alt="" loading="lazy" decoding="async">` : '<svg class="i"><use href="#ic-box"/></svg>'}</span>
      <span class="item-body">
        <span class="item-title">${escapar(producto.descripcion || 'Producto sin nombre')}</span>
        <span class="item-meta">${escapar(producto.codigo || 'Sin código')}${proveedor ? ` · ${escapar(proveedor)}` : ''}</span>
      </span>
      <span class="pill ${nivel}">${escapar(+stock.toFixed(3))}<small>${escapar(producto.unidad || 'unid')}</small></span>
    `;
    button.addEventListener('click', () => seleccionarProducto(producto));
    els.results.appendChild(button);
  });
};

const stockDe = (producto) => numero(producto?.cantidad ?? producto?.stock ?? 0);

const renderModo = () => {
  const sumar = modoCarga === 'sumar';
  els.modoSumarBtn.classList.toggle('is-on', sumar);
  els.modoFinalBtn.classList.toggle('is-on', !sumar);
  els.qtyLabel.textContent = sumar ? 'Cantidad que ingresa' : 'Stock contado';
  els.quickChips.classList.toggle('hidden', !sumar);
  els.qtyInput.removeAttribute('min');
  if (!sumar) els.qtyInput.setAttribute('min', '0');
  renderHintCantidad();
};

const renderHintCantidad = () => {
  if (!productoSeleccionado) { els.qtyHint.textContent = ''; return; }
  const actual = stockDe(productoSeleccionado);
  const unidad = productoSeleccionado.unidad || 'unid.';
  const valor = numeroInput(els.qtyInput.value);
  if (modoCarga === 'sumar') {
    els.qtyHint.textContent = Number.isFinite(valor) ? `Queda en ${+(actual + valor).toFixed(3)} ${unidad} (hoy ${actual}).` : `Hoy hay ${actual} ${unidad}.`;
  } else {
    els.qtyHint.textContent = Number.isFinite(valor) ? `Diferencia: ${valor - actual >= 0 ? '+' : ''}${+(valor - actual).toFixed(3)} ${unidad}.` : `Hoy hay ${actual} ${unidad}.`;
  }
};

const cambiarModo = (modo) => {
  modoCarga = modo === 'final' ? 'final' : 'sumar';
  localStorage.setItem('stockAppModo', modoCarga);
  if (productoSeleccionado) els.qtyInput.value = modoCarga === 'sumar' ? '' : String(stockDe(productoSeleccionado));
  renderModo();
  els.qtyInput.focus();
};

const seleccionarProducto = (producto) => {
  productoSeleccionado = producto;
  const stock = numero(producto.cantidad ?? producto.stock ?? 0);
  els.productImage.src = obtenerImagen(producto) || '';
  els.productImage.style.display = obtenerImagen(producto) ? 'block' : 'none';
  els.productTitle.textContent = producto.descripcion || 'Producto sin nombre';
  els.productMeta.textContent = `Codigo ${producto.codigo || '-'} · ${producto.categoria || 'Sin categoria'}`;
  els.productStock.textContent = `Stock actual: ${stock} ${producto.unidad || 'unid.'}`;
  els.codigoBarrasNuevo.value = producto.codigoBarras || '';
  els.proveedorInput.value = proveedorPrincipalDe(producto);
  els.codigoProveedorLectura.value = codigoDeProveedor(producto, els.proveedorInput.value) || obtenerCodigoProveedorLectura(producto);
  renderProveedoresActuales(producto);
  els.qtyInput.value = modoCarga === 'sumar' ? '' : String(stock);
  fotoNuevaDataUrl = '';
  els.photoInput.value = '';
  els.photoGalleryInput.value = '';
  els.photoHint.textContent = 'Sacá una foto o elegila de la galería.';
  els.photoPreview.src = obtenerImagen(producto) || '';
  els.photoPreview.classList.toggle('hidden', !obtenerImagen(producto));
  els.results.classList.add('hidden');
  els.searchPanel.classList.add('hidden');
  els.selectedCard.classList.remove('hidden');
  renderModo();
  renderStatus('');
  window.setTimeout(() => els.qtyInput.focus(), 50);
};

const volverAlBuscadorStock = (mensaje = '') => {
  productoSeleccionado = null;
  els.selectedCard.classList.add('hidden');
  els.searchPanel.classList.remove('hidden');
  els.results.classList.remove('hidden');
  els.searchInput.value = '';
  els.qtyInput.value = '0';
  els.codigoBarrasNuevo.value = '';
  els.codigoProveedorLectura.value = '';
  els.proveedorInput.value = '';
  fotoNuevaDataUrl = '';
  els.photoInput.value = '';
  els.photoGalleryInput.value = '';
  els.photoPreview.src = '';
  els.photoPreview.classList.add('hidden');
  els.qtyHint.textContent = '';
  renderResults();
  renderStatus(mensaje, mensaje ? 'ok' : 'slate');
  els.searchInput.focus();
};

const actualizarProductoSeleccionado = async (event) => {
  event.preventDefault();
  if (!productoSeleccionado?.id) return;
  if (fotoComprimiendo) { renderStatus('Esperá: se está preparando la foto.', 'error'); return; }
  // Se usa el stock más reciente que llegó de la base (otra venta pudo
  // cambiarlo mientras la ficha estaba abierta).
  const productoVivo = productos.find((item) => item.id === productoSeleccionado.id) || productoSeleccionado;
  const stockActualVivo = stockDe(productoVivo);
  const valorIngresado = numeroInput(els.qtyInput.value);
  const sinCantidad = !Number.isFinite(valorIngresado);
  if (modoCarga === 'final' && (sinCantidad || valorIngresado < 0)) {
    renderStatus('Indicá un stock final válido (0 o más).', 'error');
    return;
  }
  const nuevoStockIngresado = modoCarga === 'sumar'
    ? stockActualVivo + (sinCantidad ? 0 : valorIngresado)
    : valorIngresado;
  if (nuevoStockIngresado < 0) {
    renderStatus('Con ese ingreso el stock quedaría negativo.', 'error');
    return;
  }

  const codigoBarrasNuevo = els.codigoBarrasNuevo.value.trim();
  const codigoProveedorNuevo = els.codigoProveedorLectura.value.trim();
  const codigoBarrasNuevoNorm = normalizarCodigo(codigoBarrasNuevo);
  const codigosActualesProducto = [
    productoSeleccionado.codigo,
    productoSeleccionado.codigoInterno,
    productoSeleccionado.codigoBarras
  ].map((codigo) => normalizarCodigo(codigo)).filter(Boolean);
  const codigoNuevoYaEsDelProducto = codigoBarrasNuevoNorm && codigosActualesProducto.includes(codigoBarrasNuevoNorm);
  if (codigoBarrasNuevoNorm && !codigoNuevoYaEsDelProducto) {
    const duplicado = productos.find((producto) => producto.id !== productoSeleccionado.id && [
      producto.codigo,
      producto.codigoInterno,
      producto.codigoBarras
    ].some((codigo) => normalizarCodigo(codigo) === codigoBarrasNuevoNorm));
    if (duplicado) {
      renderStatus(`Ese código de barras ya está usado por: ${duplicado.descripcion || duplicado.codigo}`, 'error');
      return;
    }
  }

  const stockActual = stockActualVivo;
  const nuevoStock = +nuevoStockIngresado.toFixed(4);
  const variacionStock = nuevoStock - stockActual;
  const fecha = ahoraIso();
  const cambiaStock = Math.abs(variacionStock) > 0.00001;
  const payload = {
    fechaActualizacion: fecha,
    ultimaModificacion: fecha
  };
  if (cambiaStock) Object.assign(payload, {
    cantidad: nuevoStock,
    stock: nuevoStock,
    fechaActualizacionStock: fecha,
    fechaActualizacion: fecha,
    ultimaModificacion: fecha,
    ultimoIngresoStockRapido: {
      fecha,
      cantidad: variacionStock,
      usuario: usuarioActual?.nombre || usuarioActual?.usuario || '',
      nota: '',
      proveedor: ''
    },
    ultimoControlStock: {
      fecha,
      cantidad: nuevoStock,
      ingreso: variacionStock,
      usuario: usuarioActual?.nombre || usuarioActual?.usuario || '',
      nota: '',
      proveedor: '',
      origen: 'stock_app'
    }
  });
  if (codigoBarrasNuevo && !codigoNuevoYaEsDelProducto) payload.codigoBarras = codigoBarrasNuevo;
  // Proveedor + código: se guarda en la lista de proveedores del producto
  // (la misma que usa el sistema para costos y listas de precios). Si el
  // proveedor no estaba, se agrega; si estaba, se le actualiza el código.
  const proveedorElegido = els.proveedorInput.value.trim();
  const proveedorAnteriorPrincipal = proveedorPrincipalDe(productoVivo);
  if (proveedorElegido) {
    const clave = normalizarTexto(proveedorElegido);
    const costos = costosProveedorDe(productoVivo).map((c) => ({ ...c }));
    const indice = costos.findIndex((c) => normalizarTexto(c?.proveedor) === clave);
    const codigoAnterior = indice >= 0 ? String(costos[indice]?.codigoProveedor || '') : null;
    if (indice < 0 || codigoAnterior !== codigoProveedorNuevo) {
      if (indice >= 0) {
        costos[indice] = { ...costos[indice], codigoProveedor: codigoProveedorNuevo };
      } else {
        costos.push({
          id: `prov-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          proveedor: proveedorElegido,
          codigoProveedor: codigoProveedorNuevo,
          costo: '',
          moneda: 'ARS',
          ivaIncluido: false,
          actualizado: fecha.slice(0, 10),
          recomendado: costos.length === 0
        });
      }
      payload.proveedoresCostos = costos;
    }
    // El proveedor principal del producto se completa si no tenía, o se
    // actualiza el código si el elegido es el principal.
    if (!proveedorAnteriorPrincipal) {
      payload.proveedor = proveedorElegido;
      payload.codigoProveedor = codigoProveedorNuevo;
    } else if (normalizarTexto(proveedorAnteriorPrincipal) === clave && String(productoVivo.codigoProveedor || '') !== codigoProveedorNuevo) {
      payload.codigoProveedor = codigoProveedorNuevo;
    }
  } else if (codigoProveedorNuevo && codigoProveedorNuevo !== obtenerCodigoProveedorLectura(productoSeleccionado)) {
    renderStatus('Elegí a qué proveedor pertenece ese código.', 'error');
    els.proveedorInput.closest('details')?.setAttribute('open', '');
    els.proveedorInput.focus();
    return;
  }
  if (!cambiaStock && !fotoNuevaDataUrl && !payload.codigoBarras && payload.codigoProveedor === undefined && !payload.proveedoresCostos) {
    renderStatus(modoCarga === 'sumar' ? 'Escribí cuántas unidades ingresan, o cargá una foto o un código.' : 'No hay cambios para guardar.', 'error');
    return;
  }

  els.saveBtn.disabled = true;
  els.saveBtn.textContent = 'Actualizando...';
  try {
    if (fotoNuevaDataUrl && DEMO) {
      payload.imagen = fotoNuevaDataUrl;
    } else if (fotoNuevaDataUrl) {
      els.saveBtn.textContent = 'Subiendo foto...';
      const rutaFoto = `productos/${productoSeleccionado.id}/stock-app-${Date.now()}.jpg`;
      const referenciaFoto = storageRef(storage, rutaFoto);
      await uploadString(referenciaFoto, fotoNuevaDataUrl, 'data_url');
      const fotoUrl = await getDownloadURL(referenciaFoto);
      payload.imagen = fotoUrl;
      payload.imagenPrincipal = fotoUrl;
      payload.imagenes = [fotoUrl, ...(Array.isArray(productoSeleccionado.imagenes) ? productoSeleccionado.imagenes : []).filter((imagen) => imagen && imagen !== fotoUrl)].slice(0, 8);
      els.saveBtn.textContent = 'Actualizando...';
    }
    if (DEMO) {
      Object.assign(productoSeleccionado, payload);
    } else {
      await updateDoc(doc(db, 'productos', productoSeleccionado.id), payload);
    }
    vibrar(40);
    const unidad = productoSeleccionado.unidad || 'unid.';
    volverAlBuscadorStock(cambiaStock ? `Listo. Stock: ${stockActual} → ${nuevoStock} ${unidad}` : 'Listo. Cambios guardados.');
    if (els.continuoChk.checked) { destinoEscaner = 'buscar'; iniciarCamara(); }
  } catch (error) {
    console.error(error);
    renderStatus(`No se pudo actualizar: ${error.message || error}`, 'error');
  } finally {
    els.saveBtn.disabled = false;
    els.saveBtn.textContent = 'Guardar';
  }
};

const iniciarSesion = (event) => {
  event.preventDefault();
  if (!configuracionLista) {
    els.loginStatus.textContent = 'Esperá un momento: todavía estamos sincronizando el acceso.';
    return;
  }
  const codigo = String(els.accessCode.value || '').trim();
  if (configuracion?.stockAppActiva === false) {
    els.loginStatus.textContent = 'La app móvil de stock está desactivada desde Ajustes.';
    return;
  }
  if (!configuracion?.codigoAccesoStock) {
    els.loginStatus.textContent = 'Todavía no se definió el código de acceso. Configuralo en Ajustes > Inventario.';
    return;
  }
  if (codigo !== String(configuracion.codigoAccesoStock)) {
    els.loginStatus.textContent = 'El código de acceso no es correcto.';
    return;
  }
  sessionStorage.setItem('stockAppAccessCode', codigo);
  els.loginScreen.classList.add('hidden');
  els.appScreen.classList.remove('hidden');
  els.searchInput.focus();
};

const cerrarSesion = () => {
  sessionStorage.removeItem('stockAppAccessCode');
  els.appScreen.classList.add('hidden');
  els.loginScreen.classList.remove('hidden');
  els.accessCode.value = '';
};

const restaurarSesion = () => {
  const codigo = sessionStorage.getItem('stockAppAccessCode');
  if (codigo && configuracion?.stockAppActiva !== false && codigo === String(configuracion?.codigoAccesoStock || '')) {
    els.loginScreen.classList.add('hidden');
    els.appScreen.classList.remove('hidden');
  }
};

// La foto se achica a 1280 px y JPEG antes de subirla: una foto de celular
// (4-8 MB) tardaba mucho con datos móviles. Queda en ~150-300 KB.
const comprimirImagen = (archivo, ladoMax = 1280, calidad = 0.82) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(archivo);
  const img = new Image();
  img.onload = () => {
    try {
      const escala = Math.min(1, ladoMax / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const ancho = Math.max(1, Math.round(img.naturalWidth * escala));
      const alto = Math.max(1, Math.round(img.naturalHeight * escala));
      const canvas = document.createElement('canvas');
      canvas.width = ancho; canvas.height = alto;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, ancho, alto);
      ctx.drawImage(img, 0, 0, ancho, alto);
      resolve(canvas.toDataURL('image/jpeg', calidad));
    } catch (error) { reject(error); } finally { URL.revokeObjectURL(url); }
  };
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen.')); };
  img.src = url;
});

const leerFotoNueva = async (archivo) => {
  if (!archivo) return;
  if (!archivo.type.startsWith('image/')) { renderStatus('Elegí una imagen válida.', 'error'); return; }
  if (archivo.size > 25 * 1024 * 1024) { renderStatus('La foto es demasiado grande (más de 25 MB).', 'error'); return; }
  fotoComprimiendo = true;
  els.saveBtn.disabled = true;
  els.photoHint.textContent = 'Preparando foto...';
  try {
    fotoNuevaDataUrl = await comprimirImagen(archivo);
    els.photoPreview.src = fotoNuevaDataUrl;
    els.photoPreview.classList.remove('hidden');
    els.photoHint.textContent = 'Foto nueva lista. Se guarda con «Guardar cambios».';
    renderStatus('Foto lista para guardar junto con el cambio.', 'ok');
  } catch (error) {
    console.error(error);
    fotoNuevaDataUrl = '';
    els.photoHint.textContent = 'Sacá una foto o elegila de la galería.';
    renderStatus('No se pudo procesar la foto. Probá de nuevo.', 'error');
  } finally {
    fotoComprimiendo = false;
    els.saveBtn.disabled = false;
  }
};

const cargarLectorCodigos = () => new Promise((resolve, reject) => {
  if (window.Html5Qrcode) {
    resolve();
    return;
  }
  const scriptId = 'html5-qrcode-lib';
  let script = document.getElementById(scriptId);
  if (!script) {
    script = document.createElement('script');
    script.id = scriptId;
    script.src = 'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';
    script.async = true;
    document.body.appendChild(script);
  }
  script.addEventListener('load', () => resolve(), { once: true });
  script.addEventListener('error', () => reject(new Error('No se pudo cargar el lector de codigos.')), { once: true });
});

const iniciarCamara = async () => {
  try {
    if (!window.isSecureContext) {
      renderStatus('La camara solo funciona con HTTPS. Abrí la app desde el link https publicado y volvé a instalar el acceso.', 'error');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      renderStatus('Este navegador no permite usar la camara. Podés cargar el codigo manualmente en el buscador.', 'error');
      return;
    }
    try {
      const permiso = await navigator.permissions?.query?.({ name: 'camera' });
      if (permiso?.state === 'denied') {
        renderStatus('La camara está bloqueada. En Android: mantené apretado el icono de la app > Info > Permisos > Cámara > Permitir.', 'error');
        return;
      }
    } catch {}
    // Android puede rechazar una configuración de resolución concreta aunque
    // la cámara exista. Pedimos permiso con alternativas simples y usamos el
    // identificador real de la cámara que el propio teléfono abrió.
    let pruebaCamara;
    let errorPrueba;
    const intentosPermiso = [
      { video: { facingMode: { ideal: 'environment' } }, audio: false },
      { video: true, audio: false }
    ];
    for (const restricciones of intentosPermiso) {
      try {
        pruebaCamara = await navigator.mediaDevices.getUserMedia(restricciones);
        break;
      } catch (error) {
        errorPrueba = error;
      }
    }
    if (!pruebaCamara) throw errorPrueba || new Error('No se pudo abrir la cámara.');
    const idCamaraActiva = pruebaCamara.getVideoTracks?.()[0]?.getSettings?.().deviceId || '';
    pruebaCamara.getTracks().forEach((track) => track.stop());
    // Algunos equipos Android tardan un instante en liberar la cámara.
    await new Promise((resolve) => window.setTimeout(resolve, 180));
    await cargarLectorCodigos();
    await detenerCamara();
    els.cameraPanel.classList.remove('hidden');
    const formatos = window.Html5QrcodeSupportedFormats || {};
    const formatosSoportados = [
      formatos.QR_CODE, formatos.AZTEC, formatos.CODABAR, formatos.CODE_39,
      formatos.CODE_93, formatos.CODE_128, formatos.DATA_MATRIX, formatos.EAN_8,
      formatos.EAN_13, formatos.ITF, formatos.PDF_417, formatos.UPC_A, formatos.UPC_E
    ].filter((formato) => typeof formato === 'number');
    const config = {
      fps: 14,
      qrbox: { width: 300, height: 180 },
      aspectRatio: 1.777778,
      rememberLastUsedCamera: false,
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      formatsToSupport: formatosSoportados.length ? formatosSoportados : undefined
    };
    const onScanSuccess = async (decodedText) => {
      const codigo = String(decodedText || '').trim();
      if (!codigo) return;
      await detenerCamara();
      vibrar(80);
      if (destinoEscaner === 'codigo_barras' && productoSeleccionado) {
        els.codigoBarrasNuevo.value = codigo;
        renderStatus('Código de barras leído. Guardá para aplicarlo al producto.', 'ok');
      } else {
        els.searchInput.value = codigo;
        // Si el código coincide exacto con un solo producto, se abre directo.
        const codigoNorm = normalizarCodigo(codigo);
        const exactos = productos.filter((producto) => [producto.codigo, producto.codigoInterno, producto.codigoBarras, obtenerCodigoProveedorLectura(producto)]
          .some((valor) => valor && normalizarCodigo(valor) === codigoNorm));
        if (exactos.length === 1) {
          seleccionarProducto(exactos[0]);
          renderStatus(`Código ${codigo}: ${exactos[0].descripcion || 'producto'} abierto.`, 'ok');
          return;
        }
        productoSeleccionado = null;
        renderResults();
        renderStatus(exactos.length > 1 ? 'Ese código está en varios productos: elegí uno.' : 'Código detectado. Elegí el producto para actualizar.', exactos.length ? 'ok' : 'error');
      }
    };
    scannerCodigo = new window.Html5Qrcode('reader');
    // No dependemos de getCameras(): en algunos Android devuelve una lista
    // vacía aun después de conceder el permiso. Probamos la cámara que acabamos
    // de abrir y, si hace falta, las alternativas estándar.
    try {
      camarasDisponibles = (await window.Html5Qrcode.getCameras?.()) || [];
    } catch { camarasDisponibles = []; }
    els.switchCamBtn.classList.toggle('hidden', camarasDisponibles.length < 2);
    const recordada = camarasDisponibles.find((cam) => cam.id === camaraActualId)?.id || '';
    const trasera = camarasDisponibles.find((cam) => /back|rear|trasera|environment|posterior/i.test(cam.label || ''))?.id || '';
    const fuentes = [
      ...(recordada ? [recordada] : []),
      ...(trasera && trasera !== recordada ? [trasera] : []),
      ...(idCamaraActiva ? [idCamaraActiva] : []),
      { facingMode: { ideal: 'environment' } },
      { facingMode: 'user' }
    ];
    let ultimoError;
    let iniciada = false;
    for (const fuente of fuentes) {
      try {
        await scannerCodigo.start(fuente, config, onScanSuccess, () => {});
        iniciada = true;
        if (typeof fuente === 'string') camaraActualId = fuente;
        const nombreCamara = camarasDisponibles.find((cam) => cam.id === camaraActualId)?.label || '';
        els.cameraStatus.textContent = nombreCamara ? `Apuntá al código · ${nombreCamara}` : 'Apuntá al código.';
        break;
      } catch (error) {
        ultimoError = error;
      }
    }
    if (!iniciada) throw ultimoError || new Error('No se pudo iniciar el lector.');
  } catch (error) {
    console.error(error);
    await detenerCamara();
    const nombreError = String(error?.name || '');
    if (/notallowed|permission|security/i.test(nombreError)) {
      renderStatus('No pude abrir la camara porque el permiso está bloqueado. Revisá permisos de Cámara para esta app o reinstalá desde Chrome/HTTPS.', 'error');
    } else if (/notfound|overconstrained/i.test(nombreError)) {
      renderStatus('No encontré cámara disponible. Escribí el código manualmente o probá abrir desde Chrome actualizado.', 'error');
    } else {
      renderStatus('No pude abrir la camara. Si el permiso está activo, cerrá y abrí la app otra vez; mientras tanto podés buscar manualmente.', 'error');
    }
  }
};

// Recorre todas las cámaras del teléfono (trasera, gran angular, macro,
// frontal); la elegida queda recordada para la próxima vez.
const cambiarCamara = async () => {
  if (camarasDisponibles.length < 2) return;
  const indice = camarasDisponibles.findIndex((cam) => cam.id === camaraActualId);
  const siguiente = camarasDisponibles[(indice + 1) % camarasDisponibles.length];
  camaraActualId = siguiente.id;
  localStorage.setItem('stockAppCamara', camaraActualId);
  await detenerCamara();
  await iniciarCamara();
};

const detenerCamara = async () => {
  const scanner = scannerCodigo;
  scannerCodigo = null;
  if (scanner) {
    try { await scanner.stop(); } catch {}
    try {
      const clearResult = scanner.clear?.();
      if (clearResult && typeof clearResult.then === 'function') await clearResult;
    } catch {}
  }
  els.cameraPanel.classList.add('hidden');
};

const renderInstallButton = () => {
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent || '');
  const installed = localStorage.getItem('stockAppInstalled') === '1' || window.matchMedia('(display-mode: standalone)').matches;
  if (isIOS || installed) {
    els.installBtn.classList.add('hidden');
    return;
  }
  els.installBtn.classList.toggle('hidden', !deferredPrompt);
};

const instalarApp = async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice.catch(() => null);
  if (choice?.outcome === 'accepted') localStorage.setItem('stockAppInstalled', '1');
  deferredPrompt = null;
  renderInstallButton();
};

const iniciarDatos = async () => {
  try {
    await signInAnonymously(auth);
  } catch (error) {
    console.warn('Auth anonima no disponible, intento continuar con sesion existente.', error);
  }
  onAuthStateChanged(auth, () => {
    onSnapshot(doc(db, 'sistema', 'configuracion'), (snapshot) => {
      configuracion = snapshot.exists() ? snapshot.data() : {};
      configuracionLista = true;
      els.loginBtn.disabled = false;
      els.loginBtn.textContent = 'Entrar';
      els.loginStatus.textContent = '';
      restaurarSesion();
    }, (error) => {
      console.error(error);
      configuracionLista = false;
      els.loginBtn.disabled = true;
      els.loginBtn.textContent = 'Sin conexión';
      els.loginStatus.textContent = 'No pude leer la configuración de acceso. Revisá Firebase.';
    });
    onSnapshot(collection(db, 'proveedores'), (snapshot) => {
      proveedoresMaestro = snapshot.docs.map((item) => item.data()?.nombre).filter(Boolean);
      renderListaProveedores();
    }, (error) => console.warn('No se pudo leer el maestro de proveedores.', error));
    onSnapshot(collection(db, 'productos'), (snapshot) => {
      productos = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
      els.syncStatus.textContent = `${productos.length} productos sincronizados`;
      renderListaProveedores();
      if (productoSeleccionado) {
        const vivo = productos.find((item) => item.id === productoSeleccionado.id);
        if (vivo) {
          productoSeleccionado = vivo;
          els.productStock.textContent = `Stock actual: ${stockDe(vivo)} ${vivo.unidad || 'unid.'}`;
          renderHintCantidad();
        }
      }
      renderResults();
    }, (error) => {
      console.error(error);
      els.syncStatus.textContent = 'Error leyendo inventario';
      renderStatus('No pude leer productos. Revisa reglas de Firebase.', 'error');
    });
  });
};

if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw-stock-app.js?v=seniorflow-stock-mobile-20261209-11').catch(console.warn);
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
  renderInstallButton();
});
window.addEventListener('appinstalled', () => {
  localStorage.setItem('stockAppInstalled', '1');
  deferredPrompt = null;
  renderInstallButton();
});

els.loginForm.addEventListener('submit', iniciarSesion);
els.logoutBtn.addEventListener('click', cerrarSesion);
els.searchInput.addEventListener('input', () => {
  productoSeleccionado = null;
  els.selectedCard.classList.add('hidden');
  els.searchPanel.classList.remove('hidden');
  els.results.classList.remove('hidden');
  renderResults();
});
els.scanBtn.addEventListener('click', () => { destinoEscaner = 'buscar'; iniciarCamara(); });
els.scanBarcodeBtn.addEventListener('click', () => { destinoEscaner = 'codigo_barras'; iniciarCamara(); });
els.stopScanBtn.addEventListener('click', detenerCamara);
els.stockForm.addEventListener('submit', actualizarProductoSeleccionado);
els.changeProductBtn.addEventListener('click', () => volverAlBuscadorStock(''));
els.photoInput.addEventListener('change', (event) => leerFotoNueva(event.target.files?.[0]));
els.photoGalleryInput.addEventListener('change', (event) => leerFotoNueva(event.target.files?.[0]));
els.modoSumarBtn.addEventListener('click', () => cambiarModo('sumar'));
els.modoFinalBtn.addEventListener('click', () => cambiarModo('final'));
els.qtyInput.addEventListener('input', renderHintCantidad);
els.switchCamBtn.addEventListener('click', cambiarCamara);
const sumarCantidad = (delta) => {
  const actual = numeroInput(els.qtyInput.value);
  const base = Number.isFinite(actual) ? actual : 0;
  const siguiente = +(base + delta).toFixed(3);
  els.qtyInput.value = String(modoCarga === 'final' ? Math.max(0, siguiente) : siguiente);
  renderHintCantidad();
  vibrar(10);
};
els.qtyMinusBtn.addEventListener('click', () => sumarCantidad(-1));
els.qtyPlusBtn.addEventListener('click', () => sumarCantidad(1));
els.quickChips.addEventListener('click', (event) => {
  const boton = event.target.closest('[data-suma]');
  if (boton) sumarCantidad(Number(boton.dataset.suma) || 0);
});
els.cancelSheetBtn.addEventListener('click', () => volverAlBuscadorStock(''));
els.proveedorInput.addEventListener('change', () => {
  if (!productoSeleccionado) return;
  const codigo = codigoDeProveedor(productoSeleccionado, els.proveedorInput.value);
  els.codigoProveedorLectura.value = codigo;
});
els.continuoChk.checked = localStorage.getItem('stockAppContinuo') === '1';
els.continuoChk.addEventListener('change', () => localStorage.setItem('stockAppContinuo', els.continuoChk.checked ? '1' : '0'));
els.installBtn.addEventListener('click', instalarApp);
renderInstallButton();
renderModo();
renderResults();
if (DEMO) {
  // Vista previa del diseño con productos de ejemplo (stock-app.html?demo).
  // No se conecta a la base ni guarda nada.
  productos = [
    { id: 'd1', descripcion: 'Lámpara LED 9W E27 luz fría', codigo: '000123', codigoBarras: '7791234567890', categoria: 'Lámparas', cantidad: 48, unidad: 'unid', proveedor: 'Sica', codigoProveedor: 'SC-9W', proveedoresCostos: [{ proveedor: 'Sica', codigoProveedor: 'SC-9W', recomendado: true }] },
    { id: 'd2', descripcion: 'Cable unipolar 2.5 mm celeste Trefilcon', codigo: '000456', categoria: 'Cables', cantidad: 2, unidad: 'mt', proveedor: 'Grupo Warnes', proveedoresCostos: [{ proveedor: 'Grupo Warnes', codigoProveedor: '1090-C', recomendado: true }] },
    { id: 'd3', descripcion: 'Precinto plástico negro 300 mm (x100)', codigo: '000789', categoria: 'Accesorios', cantidad: 0, unidad: 'unid' },
    { id: 'd4', descripcion: 'Llave térmica 2P 20A curva C', codigo: '000997', categoria: 'Protecciones', cantidad: 12, unidad: 'unid', proveedor: 'Electro Independencia', proveedoresCostos: [{ proveedor: 'Electro Independencia', codigoProveedor: '1130', recomendado: true }] },
    { id: 'd5', descripcion: 'Cinta aisladora negra Hella 20 m', codigo: '001307', categoria: 'Accesorios', cantidad: 35, unidad: 'unid', proveedor: 'Grupo Warnes', proveedoresCostos: [{ proveedor: 'Grupo Warnes', codigoProveedor: 'H43450', recomendado: true }] }
  ];
  proveedoresMaestro = ['Sica', 'Grupo Warnes', 'Electro Independencia', 'Mayorista Norte'];
  els.syncStatus.textContent = `${productos.length} productos de ejemplo`;
  renderListaProveedores();
  els.loginScreen.classList.add('hidden');
  els.appScreen.classList.remove('hidden');
  els.searchInput.value = 'ca';
  renderResults();
} else {
  iniciarDatos();
}
