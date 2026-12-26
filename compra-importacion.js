import * as XLSX from 'xlsx';

export const CAMPOS_IMPORTACION_COMPRA = [
  { id: 'codigo', etiqueta: 'Código interno' },
  { id: 'codigoProveedor', etiqueta: 'Código proveedor' },
  { id: 'descripcion', etiqueta: 'Descripción' },
  { id: 'cantidad', etiqueta: 'Cantidad' },
  { id: 'unidad', etiqueta: 'Unidad' },
  { id: 'costoSinIva', etiqueta: 'Costo unitario SIN IVA' },
  { id: 'costoConIva', etiqueta: 'Costo unitario CON IVA' },
  { id: 'costo', etiqueta: 'Precio / costo unitario' },
  { id: 'descuento', etiqueta: 'Descuento %' },
  { id: 'iva', etiqueta: 'IVA %' },
  { id: 'proveedor', etiqueta: 'Proveedor' }
];

const limpio = (valor) => String(valor ?? '').replace(/\s+/g, ' ').trim();
const normalizar = (valor) => limpio(valor).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const numeroCompraImportada = (valor) => {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  const texto = limpio(valor).replace(/[^\d.,+\-]/g, '');
  if (!texto || !/\d/.test(texto)) return null;
  const ultimaComa = texto.lastIndexOf(',');
  const ultimoPunto = texto.lastIndexOf('.');
  let normalizado = texto;
  if (ultimaComa >= 0 && ultimoPunto >= 0) {
    const decimal = Math.max(ultimaComa, ultimoPunto);
    normalizado = `${texto.slice(0, decimal).replace(/[.,]/g, '')}.${texto.slice(decimal + 1)}`;
  } else if (ultimaComa >= 0 || ultimoPunto >= 0) {
    const separador = ultimaComa >= 0 ? ',' : '.';
    const partes = texto.split(separador);
    const decimales = partes.at(-1) || '';
    normalizado = partes.length > 2 || (decimales.length === 3 && partes[0] !== '0')
      ? partes.join('')
      : `${partes.slice(0, -1).join('') || '0'}.${decimales}`;
  }
  const numero = Number(normalizado);
  return Number.isFinite(numero) ? numero : null;
};

const patrones = {
  codigoProveedor: /cod(?:igo)?\.?\s*(?:del?\s*)?prov|referencia|ref\.?\s*prov/,
  codigo: /^(?:cod(?:igo)?|sku|ean|gtin|id\s*producto|articulo\s*n)/,
  descripcion: /descrip|detalle|denominacion|nombre\s*(?:del?\s*)?(?:producto|articulo)|^producto$|^articulo$/,
  cantidad: /^cant|cantidad|^qty$|^unidades$/,
  unidad: /^unidad$|^medida$|^u\.?m\.?$/,
  costoSinIva: /s\s*\/\s*iva|sin\s*iva|neto|no\s*incl/,
  costoConIva: /c\s*\/\s*iva|con\s*iva|final|incl|bruto/,
  costo: /^precio\b|costo\s*(?:unit|neto)?|valor\s*unit|^p\.?\s*unit|^p\.?\s*u\.?$|^importe\s*unit/,
  descuento: /descuento|^dto|^desc\.?\s*%/,
  iva: /^iva|alicuota/,
  proveedor: /^proveedor$|^fabricante$/
};

export const detectarEncabezadoCompra = (matriz = []) => {
  let mejor = { indice: 0, puntaje: -1 };
  matriz.slice(0, 25).forEach((fila, indice) => {
    const textos = (fila || []).map(normalizar);
    const puntaje = textos.reduce((total, texto) => total + Object.values(patrones).some((patron) => patron.test(texto)) * 2, 0);
    if (puntaje > mejor.puntaje) mejor = { indice, puntaje };
  });
  if (mejor.puntaje > 0) return mejor.indice;
  return Math.max(0, matriz.findIndex((fila) => (fila || []).some((valor) => limpio(valor))));
};

export const columnasCompraImportada = (matriz = [], encabezado = 0) => {
  const ancho = Math.max(0, ...(matriz.slice(Math.max(0, encabezado), encabezado + 20).map((fila) => fila?.length || 0)));
  return Array.from({ length: ancho }, (_, indice) => ({
    indice,
    nombre: limpio(matriz[encabezado]?.[indice]) || `Columna ${indice + 1}`,
    ejemplo: limpio(matriz[encabezado + 1]?.[indice])
  }));
};

export const sugerirMapeoCompra = (columnas = []) => {
  const mapeo = Object.fromEntries(CAMPOS_IMPORTACION_COMPRA.map((campo) => [campo.id, '']));
  const usadas = new Set();
  for (const campo of [...CAMPOS_IMPORTACION_COMPRA].sort((a, b) => (a.id === 'codigoProveedor' ? -1 : b.id === 'codigoProveedor' ? 1 : 0))) {
    const columna = columnas.find(({ indice, nombre }) => !usadas.has(indice) && patrones[campo.id].test(normalizar(nombre)));
    if (columna) { mapeo[campo.id] = String(columna.indice); usadas.add(columna.indice); }
  }
  return mapeo;
};

export const obtenerValorCompraImportada = (fila = [], indice = '') => indice === '' || indice === null || indice === undefined
  ? ''
  : limpio(fila[Number(indice)]);

export const filasCompraImportada = (matriz = [], encabezado = 0) => matriz
  .map((valores, indice) => ({ indice, valores }))
  .filter(({ indice, valores }) => indice > encabezado && (valores || []).some((valor) => limpio(valor)));

export const esFilaTotalCompra = (fila = [], mapeo = {}) => {
  const descripcion = normalizar(obtenerValorCompraImportada(fila, mapeo.descripcion));
  return /^(?:sub\s*total|total|iva\s*\d|neto\s*gravado|percepcion|retencion)(?:\b|$)/.test(descripcion);
};

export async function leerArchivoCompraExcel(archivo) {
  if (!archivo) throw new Error('Seleccioná un archivo Excel.');
  if (archivo.size > 15 * 1024 * 1024) throw new Error('El Excel supera 15 MB. Dividilo en archivos más pequeños.');
  if (!/\.(xlsx|xls|xlsm|csv)$/i.test(archivo.name || '')) throw new Error('Usá un archivo .xlsx, .xls, .xlsm o .csv.');
  const libro = XLSX.read(await archivo.arrayBuffer(), { type: 'array', cellDates: false, dense: true, WTF: false });
  const hojas = (libro.SheetNames || []).map((nombre) => {
    const matriz = XLSX.utils.sheet_to_json(libro.Sheets[nombre], { header: 1, defval: '', raw: false, blankrows: false })
      .map((fila) => (fila || []).map(limpio));
    if (matriz.length > 10000) throw new Error(`La hoja «${nombre}» supera 10.000 renglones. Dividí el archivo para revisarlo con seguridad.`);
    if (matriz.some((fila) => fila.length > 100)) throw new Error(`La hoja «${nombre}» supera 100 columnas. Quitá columnas innecesarias antes de cargarla.`);
    const encabezado = detectarEncabezadoCompra(matriz);
    const columnas = columnasCompraImportada(matriz, encabezado);
    return { nombre, matriz, encabezado, columnas, mapeo: sugerirMapeoCompra(columnas) };
  }).filter((hoja) => hoja.matriz.length);
  if (!hojas.length) throw new Error('El archivo no contiene hojas con datos.');
  return { nombreArchivo: archivo.name, hojas };
}

// Lectura de facturas de proveedores: PDF con texto o foto.
// Todo pasa en la computadora de quien carga: el archivo no se manda a ningún lado.
// La clave es la cuenta de cada renglón (cantidad × precio = importe): no hace
// falta conocer el formato del proveedor y sirve para confirmar lo leído.

const sinAcentos = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const redondear = (n, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

// Un importe puede venir «13.099,38», «1,032.03» o «1032.03». Con un solo separador
// y tres cifras hay dos lecturas posibles; la cuenta del renglón decide cuál.
export const leerImporte = (texto) => {
  const t = String(texto ?? '').replace(/[$\s*|]/g, '').replace(/[.,:;]+$/, '').replace(/^[.,\-–—]+(?=\d)/, '');
  if (!/^\d[\d.,]*$/.test(t)) return [];
  const punto = t.lastIndexOf('.');
  const coma = t.lastIndexOf(',');
  if (punto < 0 && coma < 0) return [Number(t)];
  const corte = Math.max(punto, coma);
  const entero = Number(t.slice(0, corte).replace(/[.,]/g, ''));
  const decimales = t.slice(corte + 1);
  const conDecimales = Number(`${entero}.${decimales || 0}`);
  const todoEntero = Number(t.replace(/[.,]/g, ''));
  if (punto >= 0 && coma >= 0) return [conDecimales];
  const separadores = (t.match(/[.,]/g) || []).length;
  if (separadores > 1) return decimales.length === 3 ? [todoEntero] : [conDecimales];
  return decimales.length === 3 ? [todoEntero, conDecimales] : [conDecimales];
};

const esPorcentaje = (t) => /^\d{1,3}(?:[.,]\d+)?\s*%$/.test(t.trim());
const cuitValido = (c) => { const s = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((acc, k, i) => acc + k * Number(c[i]), 0); const v = (11 - (s % 11)) % 11; return v === Number(c[10]); };
const FECHA = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/;
const aFechaIso = (m) => { if (!m) return ''; const [, d, mes, a] = m; return Number(mes) >= 1 && Number(mes) <= 12 && Number(d) >= 1 && Number(d) <= 31 ? `${a}-${mes.padStart(2, '0')}-${d.padStart(2, '0')}` : ''; };
const RE_TOTALES = /^(?:sub\s*total|total|importe\s*(?:neto|total)|neto|i\.?\s*v\.?\s*a|percep|retenc|descuento|son\s*pesos|c\.?a\.?e)/;

// Une las palabras de un mismo renglón siguiendo la más cercana a la derecha: así
// aguanta hojas torcidas o arrugadas, donde el renglón no queda derecho.
export const armarRenglones = (palabras = []) => {
  const separadas = palabras.flatMap((p) => { const m = /^(\d{1,3}(?:[.,]\d+)?%)(\d.*)$/.exec(String(p.t || '').trim()); if (!m) return [p]; const corte = p.x0 + (p.x1 - p.x0) * m[1].length / (m[1].length + m[2].length); return [{ ...p, t: m[1], x1: corte }, { ...p, t: m[2], x0: corte }]; });
  const lista = separadas.filter((p) => String(p.t || '').trim()).map((p) => ({ ...p, t: String(p.t).trim(), cy: (p.y0 + p.y1) / 2, h: Math.max(4, p.y1 - p.y0) })).sort((a, b) => a.x0 - b.x0);
  const altos = lista.map((p) => p.h).sort((a, b) => a - b);
  const alto = altos[Math.floor(altos.length / 2)] || 10;
  const siguiente = new Map(); const anterior = new Map();
  const pares = [];
  lista.forEach((a, i) => lista.forEach((b, j) => {
    if (i === j || b.x0 < a.x1 - alto * 0.6) return;
    const dy = Math.abs(a.cy - b.cy);
    if (dy > Math.max(alto, Math.min(a.h, b.h)) * 0.62) return;
    pares.push([Math.max(0, b.x0 - a.x1) + dy * 6, i, j]);
  }));
  pares.sort((a, b) => a[0] - b[0]).forEach(([, i, j]) => { if (!siguiente.has(i) && !anterior.has(j)) { siguiente.set(i, j); anterior.set(j, i); } });
  const renglones = [];
  lista.forEach((_, i) => {
    if (anterior.has(i)) return;
    const fila = []; for (let k = i; k !== undefined; k = siguiente.get(k)) fila.push(lista[k]);
    renglones.push({ palabras: fila, y: fila.reduce((acc, p) => acc + p.cy, 0) / fila.length, y0: fila[0].cy, texto: fila.map((p) => p.t).join(' ') });
  });
  return { renglones: renglones.sort((a, b) => a.y - b.y), alto };
};

const ROTULOS = {
  codigo: /^(?:cod|codigo|art\.?$|articulo|sku|ref)/, cantidad: /^cant/, descripcion: /^(?:descrip|detalle|producto|denominac)/,
  precio: /^(?:p\.?\s*unit|precio|pr\.|unitario)/, bultos: /^(?:bult|cajas?$|packs?$)/, porBulto: /^(?:uxb|u\s*[x/.]\s*b|un.*\bx\s*(?:bulto|caja))/, importe: /^(?:importe|sub\s*total|total)/, iva: /^(?:%?\s*iva|alic)/
};
const buscarEncabezado = (renglones) => {
  let mejor = null;
  renglones.forEach((fila, indice) => {
    const columnas = {};
    fila.palabras.forEach((p) => { const t = sinAcentos(p.t); Object.entries(ROTULOS).forEach(([id, re]) => { if (re.test(t) && !columnas[id]) columnas[id] = p; }); });
    const puntos = Object.keys(columnas).length;
    if (puntos >= 3 && (columnas.cantidad || columnas.descripcion) && (!mejor || puntos > mejor.puntos)) mejor = { indice, columnas, puntos, y: fila.y };
  });
  return mejor;
};
const centro = (p) => (p.x0 + p.x1) / 2;

// Busca en un renglón qué números son cantidad, precio e importe.
const resolverCuenta = (fila, encabezado) => {
  const numeros = [];
  fila.palabras.forEach((p, i) => {
    if (esPorcentaje(p.t) || fila.palabras[i + 1]?.t === '%') return;
    leerImporte(p.t).forEach((valor) => { if (valor > 0) numeros.push({ p, i, valor }); });
  });
  const descuentos = fila.palabras.filter((p) => esPorcentaje(p.t)).map((p) => leerImporte(p.t.replace('%', ''))[0]).filter((n) => n > 0 && n < 100 && ![21, 10.5, 27].includes(n));
  const factores = [[1, 0]];
  descuentos.forEach((d) => factores.push([1 - d / 100, d]));
  if (descuentos.length > 1) { const f = descuentos.reduce((acc, d) => acc * (1 - d / 100), 1); factores.push([f, redondear((1 - f) * 100, 4)]); }
  const colCantidad = encabezado?.columnas?.cantidad;
  let mejor = null;
  numeros.forEach((imp) => numeros.forEach((a) => numeros.forEach((b) => {
    if (a.i === b.i || a.i === imp.i || b.i === imp.i || a.p.x0 > imp.p.x0 || b.p.x0 > imp.p.x0) return;
    const [q, u] = [a, b];
    if (q.valor > 100000 || q.valor === imp.valor && u.valor !== 1) return;
    factores.forEach(([factor, descuento]) => {
      if (Math.abs(q.valor * u.valor * factor - imp.valor) > Math.max(0.03, q.valor * 0.0055 + 0.01, imp.valor * 0.00002)) return;
      let puntos = imp.p.x0 / 1000 - (descuento ? 0.5 : 0);
      if (colCantidad) puntos += 3 - Math.min(3, Math.abs(centro(q.p) - centro(colCantidad)) / 40);
      else { if (Number.isInteger(q.valor)) puntos += 1; if (q.valor <= u.valor) puntos += 0.5; }
      if (!mejor || puntos > mejor.puntos) mejor = { puntos, q, u, imp, descuento, confirmado: true };
    });
  })));
  // Cantidad en bultos: 3 x 20 = 60 unidades, y el precio es por unidad.
  const colB = encabezado?.columnas?.bultos; const colU = encabezado?.columnas?.porBulto;
  const porBultos = Boolean(colB && colU);
  if (!mejor || porBultos) {
    let compuesta = null;
    numeros.forEach((a) => numeros.forEach((b) => {
      if (b.i <= a.i || !Number.isInteger(a.valor) || !Number.isInteger(b.valor) || a.valor * b.valor > 100000) return;
      const signo = /^[x×*]$/i.test(fila.palabras[a.i + 1]?.t || '') && b.i === a.i + 2;
      const enColumnas = porBultos && Math.abs(centro(a.p) - centro(colB)) < Math.abs(centro(a.p) - centro(colU)) && Math.abs(centro(b.p) - centro(colU)) < Math.abs(centro(b.p) - centro(colB)) && b.i - a.i <= 2;
      if (!signo && !enColumnas) return;
      const q = a.valor * b.valor;
      numeros.forEach((u) => numeros.forEach((imp) => {
        if (u.i <= b.i || imp.i <= u.i) return;
        factores.forEach(([factor, descuento]) => {
          if (Math.abs(q * u.valor * factor - imp.valor) > Math.max(0.03, q * 0.0055 + 0.01, imp.valor * 0.00002)) return;
          const puntos = imp.p.x0 / 1000 - (descuento ? 0.5 : 0);
          if (!compuesta || puntos > compuesta.puntos) compuesta = { puntos, q: { p: a.p, i: a.i, valor: q }, u, imp, descuento, confirmado: true };
        });
      }));
    }));
    if (compuesta) return compuesta;
  }
  if (mejor) return mejor;
  // Falta un número (mancha, doblez): con dos alcanza si están en sus columnas.
  if (!encabezado) return null;
  const cerca = (n, col) => col && Math.abs(centro(n.p) - centro(col)) < (encabezado.ancho || 1000) * 0.07;
  const q = numeros.find((n) => cerca(n, colCantidad) && n.valor <= 100000);
  const imp = [...numeros].reverse().find((n) => cerca(n, encabezado.columnas.importe));
  const u = numeros.find((n) => cerca(n, encabezado.columnas.precio) && n.i !== q?.i && n.i !== imp?.i);
  if (q && imp && q.i !== imp.i) {
    const calculado = imp.valor / q.valor;
    const cifras = (n) => String(redondear(n)).replace(/\D/g, '').replace(/0+$/, '');
    return { q, u: { p: u?.p || imp.p, i: u ? u.i : imp.i, valor: redondear(calculado, 4) }, imp, descuento: 0, confirmado: Boolean(u) && cifras(u.valor) === cifras(calculado) };
  }
  if (q && u) return { q, u, imp: { p: u.p, i: u.i, valor: redondear(q.valor * u.valor) }, descuento: 0, confirmado: false };
  return null;
};

const LIMPIAR_CODIGO = /^[[(]|[\])]$/g;
const pareceCodigo = (t) => /\d/.test(t) && /^[A-Za-z0-9][A-Za-z0-9._/-]{2,}$/.test(t) && !/^\d+([.,]\d+)?(w|v|k|mm|cm|m|a|lm|hs|kg|g|l)$/i.test(t);
const leerRenglon = (fila, encabezado) => {
  if (RE_TOTALES.test(sinAcentos(fila.texto))) return null;
  const cuenta = resolverCuenta(fila, encabezado);
  if (!cuenta) return null;
  const usados = new Set([cuenta.q.i, cuenta.u.i, cuenta.imp.i]);
  const texto = fila.palabras.map((p, i) => ({ ...p, i })).filter((p) => !usados.has(p.i) && !/^[$*|_~—–-]+$/.test(p.t));
  const primeroConLetras = texto.find((p) => /[a-z]{3,}/i.test(p.t));
  if (!primeroConLetras) return null;
  const limite = Math.min(...[cuenta.q, cuenta.u, cuenta.imp].map((n) => n.p.x0).filter((x) => x > primeroConLetras.x0), Infinity);
  let codigo = '';
  let cuerpo = texto.filter((p) => p.x0 < limite && !(p.c !== undefined && p.c < 25));
  const corchete = /\[\s*([^\]]{2,30})\]/.exec(cuerpo.map((p) => p.t).join(' '));
  if (corchete) codigo = corchete[1].replace(/\s/g, '');
  else {
    const col = encabezado?.columnas?.codigo;
    const desc = encabezado?.columnas?.descripcion;
    const candidato = (col && cuerpo.filter((p) => pareceCodigo(p.t) || /^\d{2,}$/.test(p.t)).sort((a, b) => Math.abs(centro(a) - centro(col)) - Math.abs(centro(b) - centro(col))).find((p) => !desc || Math.abs(centro(p) - centro(col)) < Math.abs(centro(desc) - centro(col))))
      || (pareceCodigo(cuerpo[0]?.t || '') || /^\d{4,}$/.test(cuerpo[0]?.t || '') ? cuerpo[0] : null);
    if (candidato) { codigo = candidato.t.replace(LIMPIAR_CODIGO, ''); cuerpo = cuerpo.filter((p) => p.i !== candidato.i); }
  }
  let descripcion = cuerpo.map((p) => p.t).join(' ');
  if (corchete) descripcion = descripcion.slice(descripcion.indexOf(']') + 1);
  if (!codigo) { const m = /^([A-Z0-9][A-Z0-9._/-]{3,})\s+(?=\S)/.exec(descripcion); if (m && pareceCodigo(m[1])) { codigo = m[1]; descripcion = descripcion.slice(m[0].length); } }
  const conIva = /iva\s*:?\s*(\d{1,2}(?:[.,]\d+)?)\s*%/i.exec(fila.texto) || (encabezado?.columnas?.iva && /(?:^|\s)(21|10[.,]5|27|0)(?:[.,]0+)?\s*%/.exec(fila.texto));
  const exento = /\bexento\b/i.test(fila.texto);
  return {
    y: fila.y0, c: cuerpo.length ? cuerpo.reduce((acc, p) => acc + (p.c ?? 100), 0) / cuerpo.length : 0, x0: Math.min(...cuerpo.map((p) => p.x0)), x1: limite, codigo, descripcion: descripcion.replace(/\s+/g, ' ').trim(),
    cantidad: cuenta.q.valor, precio: cuenta.u.valor, importe: cuenta.imp.valor, descuento: cuenta.descuento, confirmado: cuenta.confirmado,
    iva: exento ? 'exento' : conIva ? String(Number(conIva[1].replace(',', '.'))) : ''
  };
};

const ultimoImporte = (texto) => { const m = [...String(texto).matchAll(/\d[\d.,]*(?!\s*%)(?![\d.,])/g)].map((x) => x[0]).filter((x) => /[.,]\d{1,2}$/.test(x)); return m.length ? leerImporte(m.at(-1))[0] || 0 : 0; };
const CODIGOS_AFIP = { 1: ['Factura', 'A'], 2: ['Nota de débito', 'A'], 3: ['Nota de crédito', 'A'], 6: ['Factura', 'B'], 7: ['Nota de débito', 'B'], 8: ['Nota de crédito', 'B'], 11: ['Factura', 'C'], 13: ['Nota de crédito', 'C'], 51: ['Factura', 'M'], 53: ['Nota de crédito', 'M'] };

const leerCabecera = (renglones, palabras, cuitPropio) => {
  const texto = renglones.map((r) => r.texto).join('\n');
  const plano = sinAcentos(texto);
  const cab = { tipo: '', letra: '', numero: '', fecha: '', vencimiento: '', cuit: '' };
  const codAfip = /cod(?:igo)?\.?\s*(?:n[ro°º.]*)?\s*0*(\d{1,2})\b/.exec(plano);
  if (codAfip && CODIGOS_AFIP[Number(codAfip[1])]) [cab.tipo, cab.letra] = CODIGOS_AFIP[Number(codAfip[1])];
  if (!cab.letra) {
    const sola = palabras.filter((p) => /^[ABCMX]$/.test(p.t)).sort((a, b) => (b.y1 - b.y0) - (a.y1 - a.y0))[0];
    if (sola) cab.letra = sola.t;
  }
  if (!cab.tipo) cab.tipo = /nota\s*de\s*credito/.test(plano) ? 'Nota de crédito' : /remito/.test(plano) && !/factura/.test(plano) ? 'Remito' : /nota\s*de\s*venta|presupuesto|pedido/.test(plano) && !/\bfactura\b/.test(plano) ? 'Remito' : /factura/.test(plano) ? 'Factura' : '';
  if (cab.letra === 'X') cab.tipo = 'Remito';
  const candidatos = renglones.flatMap((r) => [...r.texto.matchAll(/(\d{4,5})\s*-\s*(\d{8})(?!\d)/g)].map((m) => ({ m, t: sinAcentos(r.texto), y: r.y })))
    .filter(({ t }) => !/original|asociad|cbu|cvu/.test(t))
    .sort((a, b) => Number(/factura|numero|n[°ºro]/.test(b.t)) - Number(/factura|numero|n[°ºro]/.test(a.t)) || a.y - b.y);
  if (candidatos[0]) cab.numero = `${candidatos[0].m[1]}-${candidatos[0].m[2]}`;
  if (!cab.numero) {
    const corto = renglones.map((r) => /(?:^|\s)(?:n\s*[°ºro.]{1,3}|numero)\s*:?\s*(\d{6,8})(?!\d)/.exec(sinAcentos(r.texto).replace(/[°º]/g, 'o'))?.[1]).find(Boolean);
    if (corto) cab.numero = corto;
  }
  const venc = /(?:vencimiento|vto\b\.?)(?!\.?\s*(?:de\s*)?c\.?a\.?e)[^\d\n]{0,14}(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/.exec(plano);
  cab.vencimiento = aFechaIso(FECHA.exec(venc?.[1] || ''));
  const fecha = /fecha(?!\s*(?:de\s*)?(?:venc|vto|inicio))[^\d\n]{0,22}(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/.exec(plano);
  cab.fecha = aFechaIso(FECHA.exec(fecha?.[1] || ''));
  // El CUIT que aparece desde «Cliente» en adelante es el de quien compra.
  const corte = renglones.findIndex((r) => /\bcliente\b|\bsenor(?:es)?\b|\bsres\b/.test(sinAcentos(r.texto)));
  const cuitsDe = (lista) => [...lista.map((r) => r.texto).join('\n').matchAll(/(?<!\d)(20|23|24|27|30|33|34)[\s-]?(\d{8})[\s-]?(\d)(?!\d)/g)].map((m) => m.slice(1).join('')).filter((c) => c !== cuitPropio && cuitValido(c));
  const arriba = cuitsDe(corte < 0 ? renglones : renglones.slice(0, corte)); const abajo = corte < 0 ? [] : cuitsDe(renglones.slice(corte));
  cab.cuit = arriba.find((c) => /^3/.test(c)) || arriba[0] || abajo.find((c) => /^3/.test(c)) || '';
  return cab;
};
const leerTotales = (renglones) => {
  // Totales en columnas: los títulos en un renglón y los importes en el de abajo.
  const sueltos = [];
  renglones.forEach((r, k) => {
    const titulos = r.palabras.filter((p) => /[a-z]{2}/i.test(p.t));
    if (titulos.length < 3 || ultimoImporte(r.texto)) return;
    const importes = (renglones[k + 1]?.palabras || []).filter((p) => leerImporte(p.t).length);
    if (importes.length < 2 || importes.length !== renglones[k + 1].palabras.length) return;
    importes.forEach((p) => { const titulo = [...titulos].sort((a, b) => Math.abs(centro(a) - centro(p)) - Math.abs(centro(b) - centro(p)))[0]; sueltos.push({ texto: `${titulo.t} ${p.t}`, palabras: [titulo, p] }); });
  });
  let ivaSolo = 0;
  const t = { neto: 0, iva21: 0, iva105: 0, total: 0, percepcionIva: 0, percepcionIibb: 0, impuestosInternos: 0, impuestosMunicipales: 0 };
  [...sueltos, ...renglones].forEach((r) => {
    const plano = sinAcentos(r.texto).replace(/i\.?\s*v\.?\s*a\.?/g, 'iva').replace(/i\.?\s*i\.?\s*b\.?\s*b\.?/g, 'iibb');
    const importe = ultimoImporte(r.texto);
    if (!importe) return;
    const poner = (campo) => { if (!t[campo]) t[campo] = importe; };
    if (/percep.*iva|iva.*percep/.test(plano)) poner('percepcionIva');
    else if (/percep.*(iibb|ing|brut)|(iibb|ingresos brutos).*\d,\d\d/.test(plano)) poner('percepcionIibb');
    else if (/imp(?:uestos?|\.)?\s*int(?:ernos|\.|\s|$)/.test(plano)) poner('impuestosInternos');
    else if (/municip|tasa\s*(?:com|segur)/.test(plano)) poner('impuestosMunicipales');
    else if (/iva\s*(?:\(?\s*)?21|21\s*%\s*iva/.test(plano)) poner('iva21');
    else if (/iva\s*(?:\(?\s*)?10[.,]?5|10[.,]5\s*%\s*iva/.test(plano)) poner('iva105');
    else if (/^(?:importe\s*)?(?:sub\s*total|neto)|importe\s*neto|neto\s*gravado/.test(plano)) poner('neto');
    else if (/^iva\s*:?\s*\$?\s*\d/.test(plano)) ivaSolo = ivaSolo || importe;
    else if (/(?:^|\s)total(?!es)/.test(plano) && !/son pesos/.test(plano)) t.total = Math.max(t.total, importe);
  });
  // «IVA» sin decir la alícuota: la delata la proporción con el neto.
  if (ivaSolo && !t.iva21 && !t.iva105 && t.neto) {
    if (Math.abs(ivaSolo / t.neto - 0.21) < 0.0005) t.iva21 = ivaSolo;
    else if (Math.abs(ivaSolo / t.neto - 0.105) < 0.0005) t.iva105 = ivaSolo;
  }
  return t;
};

// Interpreta las hojas ya convertidas en palabras con posición.
export const interpretarFactura = (hojas = [], { cuitPropio = '', qr = null } = {}) => {
  let items = [];
  const todos = [];
  let encabezado = null;
  hojas.forEach((hoja, numeroHoja) => {
    const { renglones, alto } = armarRenglones(hoja.palabras);
    todos.push(...renglones.map((r) => ({ ...r, y: r.y + numeroHoja * 1e6 })));
    const propio = buscarEncabezado(renglones);
    if (propio) encabezado = { ...propio, ancho: hoja.ancho || Math.max(...hoja.palabras.map((p) => p.x1)) };
    const desde = propio ? propio.y : -Infinity;
    let actual = null; let ultimaY = 0; let cerrado = false;
    renglones.forEach((fila) => {
      if (fila.y <= desde + alto * 0.3 || cerrado) return;
      const plano = sinAcentos(fila.texto);
      const item = leerRenglon(fila, encabezado);
      if (item) { items.push({ ...item, y: item.y + numeroHoja * 1e6 }); actual = items.at(-1); ultimaY = item.y; return; }
      if (!actual) return;
      if (RE_TOTALES.test(plano) && ultimoImporte(fila.texto) > 0) { cerrado = true; return; }
      const sigue = fila.palabras.filter((p) => p.x0 >= actual.x0 - alto * 1.5 && p.x1 <= actual.x1 && !(p.c !== undefined && p.c < 40));
      const y = sigue[0]?.cy ?? fila.y;
      if (sigue.length && y - ultimaY < alto * 2.1 && y > ultimaY && /[a-z0-9]{2}/i.test(sigue.map((p) => p.t).join(''))) { actual.descripcion = `${actual.descripcion} ${sigue.map((p) => p.t).join(' ')}`.trim(); ultimaY = y; }
    });
  });
  const cabecera = leerCabecera(todos, hojas[0]?.palabras || [], cuitPropio);
  // Los totales están debajo del último renglón: arriba, un «IVA 21%» es de un producto.
  const ultimo = items.length ? Math.max(...items.map((it) => it.y)) : -Infinity;
  const totales = leerTotales(todos.filter((r) => r.y > ultimo + 1));
  return { ...cerrarDocumento({ cabecera, totales, items }, qr), texto: todos.map((r) => r.texto).join('\n') };
};

// Aplica lo que se sabe del comprobante entero: IVA de cada renglón, control del total.
export const cerrarDocumento = ({ cabecera, totales, items }, qr = null) => {
  const cab = { ...cabecera };
  const tot = { ...totales };
  if (qr) {
    if (CODIGOS_AFIP[qr.tipoCmp]) [cab.tipo, cab.letra] = CODIGOS_AFIP[qr.tipoCmp];
    if (qr.ptoVta && qr.nroCmp) cab.numero = `${String(qr.ptoVta).padStart(5, '0')}-${String(qr.nroCmp).padStart(8, '0')}`;
    if (/^\d{4}-\d{2}-\d{2}/.test(qr.fecha || '')) cab.fecha = qr.fecha.slice(0, 10);
    if (qr.cuit) cab.cuit = String(qr.cuit);
    if (Number(qr.importe) > 0) tot.total = Number(qr.importe);
  }
  const unico = tot.iva21 > 0 && !(tot.iva105 > 0) ? '21' : tot.iva105 > 0 && !(tot.iva21 > 0) ? '10.5' : '';
  const discrimina = ['A', 'M'].includes(cab.letra) || tot.iva21 + tot.iva105 > 0;
  const lista = items.map((it) => {
    const iva = it.iva === '0' ? '' : it.iva || (discrimina ? unico : '');
    // El precio impreso está redondeado: con el importe del renglón el total da exacto.
    const bruto = it.cantidad * it.precio * (1 - (it.descuento || 0) / 100);
    const precio = Math.abs(bruto - it.importe) > 0.004 && !it.descuento ? redondear(it.importe / it.cantidad, 4) : it.precio;
    return { ...it, iva, ivaDudoso: discrimina && !iva, precio };
  });
  const suma = lista.reduce((acc, it) => acc + it.importe, 0);
  const ivaCalculado = lista.reduce((acc, it) => acc + it.importe * (Number(it.iva) || 0) / 100, 0);
  const otros = tot.percepcionIva + tot.percepcionIibb + tot.impuestosInternos + tot.impuestosMunicipales;
  // Si los renglones ya suman el total, los precios traen el IVA adentro.
  const incluido = discrimina && tot.total > 0 && Math.abs(suma + otros - tot.total) < 1 && ivaCalculado > 1;
  const esperado = incluido || !discrimina ? suma + otros : suma + ivaCalculado + otros;
  const diferencia = tot.total > 0 ? redondear(esperado - tot.total) : null;
  return { ...cab, totales: tot, items: lista, suma: redondear(suma), modoIva: discrimina && !incluido ? 'mas_iva' : 'incluido', calculado: redondear(esperado), diferencia, coincide: diferencia !== null && Math.abs(diferencia) <= Math.max(1, lista.length * 0.05) };
};

// Une dos lecturas de la misma foto: cada una suele ver lo que la otra no.
export const unirLecturas = (a, b, qr = null) => {
  const alto = 30;
  const usados = new Set();
  const items = a.items.map((it) => {
    const j = b.items.findIndex((o, k) => !usados.has(k) && Math.abs(o.y - it.y) < alto);
    if (j < 0) return it;
    usados.add(j);
    const o = b.items[j];
    const base = it.confirmado || !o.confirmado ? it : o;
    const otra = base === it ? o : it;
    return { ...base, codigo: base.codigo || otra.codigo, iva: base.iva || otra.iva, descripcion: (otra.c > base.c && otra.descripcion.length >= base.descripcion.length * 0.8) ? otra.descripcion : base.descripcion };
  });
  b.items.forEach((o, k) => { if (!usados.has(k)) items.push(o); });
  const elegir = (x, y) => Object.fromEntries(Object.keys(x).map((k) => [k, x[k] || y[k]]));
  const { tipo, letra, numero, fecha, vencimiento, cuit } = elegir({ tipo: a.tipo, letra: a.letra, numero: a.numero, fecha: a.fecha, vencimiento: a.vencimiento, cuit: a.cuit }, b);
  return { ...cerrarDocumento({ cabecera: { tipo, letra, numero, fecha, vencimiento, cuit }, totales: elegir(a.totales, b.totales), items: items.sort((p, q) => p.y - q.y) }, qr), texto: `${a.texto || ''}\n${b.texto || ''}` };
};
// Inclinación de la parte de arriba a la derecha, donde van el número y la fecha.
export const inclinacionCabecera = (palabras = [], ancho = 1, alto = 1) => {
  const { renglones } = armarRenglones(palabras.filter((p) => p.x0 > ancho * 0.42 && p.y1 < alto * 0.3));
  const angulos = renglones.filter((r) => r.palabras.length >= 3 && r.palabras.at(-1).x1 - r.palabras[0].x0 > ancho * 0.12).map((r) => Math.atan2(r.palabras.at(-1).cy - r.palabras[0].cy, centro(r.palabras.at(-1)) - centro(r.palabras[0])) * 180 / Math.PI).sort((x, y) => x - y);
  return angulos.length ? angulos[Math.floor(angulos.length / 2)] : 0;
};
// Completa número, fecha y CUIT con una lectura del encabezado ya enderezado.
export const completarCabecera = (doc, palabras, cuitPropio = '') => {
  const { renglones } = armarRenglones(palabras);
  const extra = leerCabecera(renglones, palabras, cuitPropio);
  const salida = { ...doc };
  ['numero', 'fecha', 'vencimiento', 'cuit'].forEach((k) => { if (!salida[k]) salida[k] = extra[k]; });
  return { ...salida, texto: `${doc.texto || ''}\n${renglones.map((r) => r.texto).join('\n')}` };
};

export const leerQrArca = (texto) => {
  try { const p = new URL(texto).searchParams.get('p'); const d = JSON.parse(atob(p)); return d?.cuit ? d : null; } catch { return null; }
};

// Aclara sombras y arrugas: divide cada punto por el blanco de papel que lo rodea.
export const limpiarFoto = (gris, ancho, alto) => {
  const paso = 8; const W = Math.ceil(ancho / paso); const H = Math.ceil(alto / paso);
  let fondo = new Float32Array(W * H);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { let m = 0; for (let j = y * paso; j < Math.min(alto, (y + 1) * paso); j += 2) for (let i = x * paso; i < Math.min(ancho, (x + 1) * paso); i += 2) m = Math.max(m, gris[j * ancho + i]); fondo[y * W + x] = m; }
  const pasar = (f, r, modo) => { const salida = new Float32Array(W * H); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { let v = 0; let n = 0; for (let j = Math.max(0, y - r); j <= Math.min(H - 1, y + r); j += 1) for (let i = Math.max(0, x - r); i <= Math.min(W - 1, x + r); i += 1) { const u = f[j * W + i]; if (modo === 'max') v = Math.max(v, u); else { v += u; n += 1; } } salida[y * W + x] = modo === 'max' ? v : v / n; } return salida; };
  fondo = pasar(pasar(fondo, 2, 'max'), 4, 'media');
  const salida = new Uint8ClampedArray(ancho * alto);
  for (let y = 0; y < alto; y += 1) for (let x = 0; x < ancho; x += 1) {
    const fy = Math.min(H - 1, y / paso - 0.5 < 0 ? 0 : y / paso - 0.5); const fx = Math.min(W - 1, x / paso - 0.5 < 0 ? 0 : x / paso - 0.5);
    const y0 = Math.floor(fy); const x0 = Math.floor(fx); const y1 = Math.min(H - 1, y0 + 1); const x1 = Math.min(W - 1, x0 + 1); const dy = fy - y0; const dx = fx - x0;
    const b = (fondo[y0 * W + x0] * (1 - dx) + fondo[y0 * W + x1] * dx) * (1 - dy) + (fondo[y1 * W + x0] * (1 - dx) + fondo[y1 * W + x1] * dx) * dy;
    salida[y * ancho + x] = ((gris[y * ancho + x] / Math.max(40, b)) * 255 - 90) * 1.7;
  }
  return salida;
};

// Vota dígito por dígito entre varias lecturas del mismo número de comprobante.
export const acordarNumero = (textos = []) => {
  const lecturas = textos.flatMap((t) => [...String(t || '').matchAll(/(?<!\d)(\d{4,5})\s*-\s*(\d[\dOoIl%&$?SB]{7})(?!\d)/g)].map((m) => [m[1], m[2]]));
  if (!lecturas.length) return { numero: '', seguro: false };
  const largos = lecturas.map(([a]) => a.length); const largo = largos.filter((n) => n === 5).length * 2 >= largos.length ? 5 : 4;
  const utiles = lecturas.filter(([a]) => a.length === largo).map(([a, b]) => a + b);
  let seguro = utiles.length > 1; let numero = '';
  for (let i = 0; i < largo + 8; i += 1) {
    const votos = {};
    utiles.forEach((u) => { if (/\d/.test(u[i])) votos[u[i]] = (votos[u[i]] || 0) + 1; });
    const orden = Object.entries(votos).sort((a, b) => b[1] - a[1]);
    if (!orden.length) return { numero: '', seguro: false };
    if (orden[0][1] < 2 || (orden[1] && orden[1][1] === orden[0][1])) seguro = false;
    numero += orden[0][0];
  }
  return { numero: `${numero.slice(0, largo)}-${numero.slice(largo)}`, seguro };
};
