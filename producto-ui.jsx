import React, { useState, useRef, useLayoutEffect } from 'react';

// Piezas de la ventana de producto (crear / editar / clonar) y de sus proveedores.

// Lo que la persona escribe -> número con punto decimal, como lo guarda el sistema.
// «1.500» es mil quinientos; «1,5» y «1.5» son uno y medio.
export const leerNumeroEscrito = (texto = '') => {
  let t = String(texto).replace(/[^\d.,-]/g, '');
  const negativo = t.startsWith('-');
  t = t.replace(/-/g, '').replace(/[.,]+$/, '');
  if (!t) return '';
  const punto = t.lastIndexOf('.');
  const coma = t.lastIndexOf(',');
  if (coma >= 0 && punto >= 0) {
    t = coma > punto ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  } else if (coma >= 0) {
    t = t.replace(',', '.');
  } else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, '');
  } else if (t.indexOf('.') !== punto) {
    t = `${t.slice(0, punto).replace(/\./g, '')}.${t.slice(punto + 1)}`;
  }
  if (t.startsWith('.')) t = `0${t}`;
  return negativo ? `-${t}` : t;
};

const mostrarNumero = (valor, decimales) => {
  const texto = String(valor ?? '').trim();
  if (!texto) return '';
  const numero = Number(texto);
  if (!Number.isFinite(numero)) return texto;
  return numero.toLocaleString('es-AR', { minimumFractionDigits: decimales, maximumFractionDigits: 4, useGrouping: 'always' });
};

// Muestra 1.500,00 cuando no se está escribiendo; mientras se escribe no toca el texto.
export const CampoNumeroSF = ({ value, onValor, onSalir, decimales = 0, ...resto }) => {
  const [escrito, setEscrito] = useState(null);
  const campoRef = useRef(null);
  const seleccionarRef = useRef(false);
  // Al entrar al campo queda todo seleccionado, antes de que llegue la primera tecla.
  useLayoutEffect(() => {
    if (!seleccionarRef.current) return;
    seleccionarRef.current = false;
    campoRef.current?.select();
  });
  const actual = String(value ?? '');
  const sirveEscrito = escrito !== null && leerNumeroEscrito(escrito) === actual;
  const enEdicion = sirveEscrito ? escrito : actual.replace('.', ',');
  return (
    <input
      {...resto}
      type="text"
      inputMode="decimal"
      value={escrito !== null ? enEdicion : mostrarNumero(actual, decimales)}
      ref={campoRef}
      onFocus={() => { seleccionarRef.current = true; setEscrito(actual.replace('.', ',')); }}
      onMouseUp={(e) => e.preventDefault()}
      onChange={(e) => {
        const texto = e.target.value.replace(/[^\d.,-]/g, '');
        setEscrito(texto);
        const numero = leerNumeroEscrito(texto);
        if (numero !== actual) onValor(numero);
      }}
      onBlur={() => { setEscrito(null); onSalir?.(); }}
    />
  );
};

// Un solo campo para los descuentos en cascada: «20 + 5».
export const CampoDescuentosSF = ({ valores = [], onValores, ...resto }) => {
  const [escrito, setEscrito] = useState(null);
  const unido = valores.filter((v) => String(v ?? '').trim() !== '').map((v) => String(v).replace('.', ',')).join(' + ');
  return (
    <input
      {...resto}
      type="text"
      inputMode="text"
      value={escrito ?? unido}
      onFocus={() => setEscrito(unido)}
      onChange={(e) => {
        const texto = e.target.value.replace(/[^\d.,+\s]/g, '');
        setEscrito(texto);
        const partes = texto.split('+').map((p) => p.trim().replace(',', '.')).filter(Boolean).slice(0, 5);
        onValores([0, 1, 2, 3, 4].map((i) => partes[i] ?? ''));
      }}
      onBlur={() => setEscrito(null)}
    />
  );
};

const P = 'html body .sf-app-shell';

export const ESTILOS_PRODUCTO = `
${P} .sf-modal-panel:has(.sf-np) { width: min(1180px, calc(100% - 24px)) !important; max-width: 1180px !important; }
${P} .sf-modal-body:has(.sf-np) { padding: 0 !important; background: var(--sfw-bg) !important; overflow-y: auto !important; }
.sf-np { display: flex; flex-direction: column; min-height: 100%; color: var(--sfw-text); }
.sf-np-cuerpo { display: flex; gap: 16px; padding: 16px; align-items: flex-start; }
.sf-np-datos { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
.sf-np-card { background: #fff; border: 1px solid var(--sfw-border); border-radius: 12px; padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; }
${P} .sf-np h3.sf-np-titulo { margin: 0 !important; font-size: 14px !important; font-weight: 700 !important; color: var(--sfw-text) !important; letter-spacing: 0 !important; text-transform: none !important; }
.sf-np-fila { display: grid; gap: 10px; grid-template-columns: repeat(var(--cols, 2), minmax(0, 1fr)); align-items: start; }
.sf-np-campo { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
${P} .sf-np .sf-np-campo > span { font-size: 12px !important; font-weight: 600 !important; color: var(--sfw-text-2) !important; letter-spacing: 0 !important; text-transform: none !important; }
${P} .sf-np :is(.sf-np-campo, .sf-np-conboton) :is(input:not([type=checkbox]):not([type=file]), select, textarea), ${P} .sf-np textarea.sf-np-texto {
  width: 100% !important; min-width: 0; height: 40px !important; min-height: 40px !important; padding: 0 10px !important; box-sizing: border-box;
  border: 1px solid var(--sfw-border-strong) !important; border-radius: 8px !important; background: #fff !important; color: var(--sfw-text) !important;
  font-size: 14px !important; font-weight: 500 !important; text-transform: none !important; letter-spacing: 0 !important; }
${P} .sf-np .sf-np-editor.sf-prov-editor { padding: 0 !important; }
${P} .sf-np .sf-np-editor :is(input, select):not([type=checkbox]) { font-size: 14px !important; }
${P} .sf-np textarea.sf-np-texto { height: 76px !important; padding: 9px 10px !important; }
${P} .sf-np input:disabled { background: #f1f4f7 !important; color: var(--sfw-text-2) !important; }
${P} .sf-np :is(input, select, textarea):focus { border-color: var(--sfw-accent) !important; box-shadow: 0 0 0 3px rgba(var(--sfw-accent-rgb),.16) !important; outline: none; }
.sf-np-conboton { display: flex; gap: 6px; }
.sf-np-mas { width: 40px; height: 40px; flex: none; display: inline-flex; align-items: center; justify-content: center; border: 1px solid var(--sfw-border-strong); border-radius: 8px; background: #fff; color: var(--sfw-accent); }
.sf-np-ayuda { font-size: 12px; color: var(--sfw-text-2); margin: 0; }
.sf-np-plegables { padding-top: 2px; padding-bottom: 2px; gap: 0; }
.sf-np-plegar { width: 100%; min-height: 46px; display: flex; align-items: center; justify-content: space-between; gap: 10px; border: 0; background: none; padding: 0; font-size: 14px; font-weight: 600; color: var(--sfw-text); text-align: left; }
.sf-np-plegar + .sf-np-plegar, .sf-np-plegado + .sf-np-plegar { border-top: 1px solid var(--sfw-border); }
.sf-np-plegar small { font-size: 13px; font-weight: 400; color: var(--sfw-text-2); }
.sf-np-plegar b { font-size: 13px; color: var(--sfw-accent); flex: none; }
.sf-np-plegado { padding-bottom: 12px; }
.sf-np-precio { width: 310px; flex: none; position: sticky; top: 16px; background: var(--sfw-accent-oscuro, #0d2f52); color: #fff; border-radius: 12px; padding: 18px; display: flex; flex-direction: column; gap: 14px; }
${P} .sf-np .sf-np-precio .sf-np-campo > span { color: var(--sfw-accent-tinte, #cfe0f3) !important; }
${P} .sf-np.sf-np.sf-np .sf-np-precio .sf-np-grande input { height: 62px !important; font-size: 30px !important; font-weight: 700 !important; border: 0 !important; }
.sf-np-ganas { background: #e3f4e8; color: #14532d; border-radius: 10px; padding: 12px 14px; }
.sf-np-ganas.es-perdida { background: #fde8e8; color: #8a1c1c; }
.sf-np-ganas span { display: block; font-size: 12px; font-weight: 600; }
.sf-np-ganas strong { font-size: 26px; font-weight: 700; }
.sf-np-desglose { display: flex; flex-direction: column; gap: 8px; border-top: 1px solid rgba(255,255,255,.22); padding-top: 12px; font-size: 13px; }
.sf-np-desglose div { display: flex; justify-content: space-between; gap: 10px; }
.sf-np-desglose span { color: var(--sfw-accent-tinte, #cfe0f3); }
.sf-np-letras { font-size: 11px; color: var(--sfw-accent-tinte, #cfe0f3); margin: -8px 0 0; }
.sf-np-pie { position: sticky; bottom: 0; z-index: 6; margin-top: auto; display: flex; align-items: center; justify-content: flex-end; gap: 10px; padding: 12px 16px; background: #fff; border-top: 1px solid var(--sfw-border); }
.sf-np-pie p { flex: 1; margin: 0; font-size: 12px; color: var(--sfw-text-2); }
.sf-np-btn { min-height: 42px; padding: 0 18px; border-radius: 8px; border: 1px solid var(--sfw-border-strong); background: #fff; color: var(--sfw-text); font-size: 14px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.sf-np-btn.es-borde { border-color: var(--sfw-accent); color: var(--sfw-accent); }
.sf-np-btn.es-principal { border-color: var(--sfw-accent); background: var(--sfw-accent); color: #fff; }
.sf-np-btn.es-quitar { border-color: transparent; color: #a4262c; }
.sf-np-btn:disabled { opacity: .6; }

/* pantalla de proveedores */
.sf-np-prov { position: fixed; inset: 0; z-index: 75; background: rgba(13,25,40,.45); display: flex; align-items: center; justify-content: center; padding: 16px; }
.sf-np-prov-panel { width: min(1180px, 100%); height: min(820px, 100%); background: var(--sfw-bg); border-radius: 12px; display: flex; flex-direction: column; overflow: hidden; }
.sf-np-prov-cabeza { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px; background: #fff; border-bottom: 1px solid var(--sfw-border); }
.sf-np-prov-cabeza strong { font-size: 18px; }
.sf-np-prov-cabeza span { font-size: 13px; color: var(--sfw-text-2); margin-left: 10px; }
.sf-np-prov-cuerpo { flex: 1; min-height: 0; display: flex; gap: 16px; padding: 16px; }
.sf-np-prov-lista, .sf-np-prov-alta { overflow-y: auto; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
.sf-np-prov-lista { flex: 1; }
.sf-np-prov-alta { width: 520px; flex: none; background: #fff; border-radius: 12px; padding: 18px; }
.sf-np-prov-alta > * { flex: none; }
.sf-np-fichaprov { flex: none; background: #fff; border: 2px solid #fff; border-radius: 10px; padding: 10px 14px; display: flex; flex-direction: column; gap: 6px; }
.sf-np-fichaprov .sf-np-ayuda { margin-top: 2px; }
.sf-np-acciones { display: flex; gap: 4px; margin-left: -10px; }
.sf-np-btn.es-chico { min-height: 30px; padding: 0 10px; font-size: 13px; border-color: transparent; color: var(--sfw-accent); }
.sf-np-btn.es-chico.es-quitar { color: #a4262c; }
.sf-np-btn.es-chico:hover { background: #f1f4f7; }
.sf-np-fichaprov.es-enuso { border-color: var(--sfw-accent); }
.sf-np-fichaprov h4 { margin: 0; font-size: 15px; font-weight: 700; display: flex; align-items: center; flex-wrap: wrap; gap: 4px 0; }
.sf-np-fichaprov h4 .sf-np-marca { padding: 2px 8px; font-size: 11px; margin-left: 8px; }
.sf-np-entre { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
.sf-np-marca { display: inline-block; border-radius: 20px; padding: 4px 10px; font-size: 12px; font-weight: 700; margin-left: 6px; white-space: nowrap; }
.sf-np-marca.es-enuso { background: var(--sfw-accent-soft); color: var(--sfw-accent-press); }
.sf-np-marca.es-barato { background: #e3f4e8; color: #14532d; }
.sf-np-neto { text-align: right; flex: none; }
.sf-np-neto strong { display: block; font-size: 20px; line-height: 1.2; }
${P} .sf-np .sf-unidad-compra > button { height: 40px !important; padding: 0 10px !important; border: 1px solid var(--sfw-border-strong) !important; border-radius: 8px !important; font-size: 14px !important; font-weight: 500 !important; color: var(--sfw-text) !important; }
${P} .sf-np .sf-unidad-compra > button > span.text-gray-400 { color: #8a94a3 !important; }
.sf-prov-usar { align-self: flex-start; border: 0; background: none; padding: 0; font-size: 12px; font-weight: 600; color: var(--sfw-accent); text-decoration: underline; }
.sf-np-total { display: flex; justify-content: space-between; align-items: center; gap: 10px; background: var(--sfw-accent-oscuro, #0d2f52); color: #fff; border-radius: 10px; padding: 12px 16px; font-size: 13px; }
.sf-np-total b { font-size: 22px; }

/* Estilo del sistema (Windows 11). La tarjeta azul del precio queda como está. */
${P} .sf-modal-body:has(.sf-np) { background: var(--sfw-bg) !important; }
.sf-np { color: var(--sfw-text); font-family: var(--sfw-font); }
.sf-np-cuerpo { gap: 12px; padding: 12px; }
.sf-np-datos { gap: 10px; }
${P} .sf-np.sf-np .sf-np-card { border: 1px solid var(--sfw-border) !important; border-radius: 8px !important; padding: 12px 14px !important; gap: 10px; box-shadow: none !important; }
${P} .sf-np.sf-np h3.sf-np-titulo { font-size: 14px !important; font-weight: 600 !important; color: var(--sfw-text) !important; }
${P} .sf-np.sf-np .sf-np-campo:not(.sf-np-precio *) > span { font-size: 12px !important; font-weight: 400 !important; color: var(--sfw-text-2) !important; }
.sf-np-campo { gap: 4px; }
${P} .sf-np.sf-np :is(input:not([type=checkbox]):not([type=file]), select, textarea):not(.sf-np-precio *),
${P} .sf-np.sf-np .sf-unidad-compra > button {
  height: 32px !important; min-height: 32px !important; padding: 0 10px !important;
  border: 1px solid var(--sfw-border-strong) !important; border-bottom-color: #8a8a8a !important; border-radius: 4px !important;
  background-color: #fff !important; box-shadow: none !important; color: var(--sfw-text) !important;
  font-size: 14px !important; font-weight: 400 !important; }
${P} .sf-np.sf-np textarea:not(.sf-np-precio *) { height: 64px !important; padding: 6px 10px !important; }
${P} .sf-np.sf-np :is(input, select, textarea):not(.sf-np-precio *):focus { border-color: var(--sfw-border-strong) !important; border-bottom: 2px solid var(--sfw-accent) !important; box-shadow: none !important; }
${P} .sf-np.sf-np input:disabled:not(.sf-np-precio *) { background-color: #f5f5f5 !important; color: var(--sfw-text-2) !important; }
${P} .sf-np.sf-np .sf-np-precio :is(input, select) { border-radius: 8px !important; }
.sf-np .sf-np-mas { width: 32px; height: 32px; border: 1px solid var(--sfw-border-strong); border-radius: 4px; color: var(--sfw-text); }
.sf-np .sf-np-mas:hover { background: #f5f5f5; }
.sf-np .sf-np-btn { min-height: 32px; padding: 0 14px; border-radius: 4px; border: 1px solid var(--sfw-border-strong); font-size: 14px; font-weight: 400; color: var(--sfw-text); }
.sf-np .sf-np-btn:hover:not(:disabled) { background: #f5f5f5; }
.sf-np .sf-np-btn.es-principal { border-color: var(--sfw-accent); background: var(--sfw-accent); color: #fff; font-weight: 600; }
.sf-np .sf-np-btn.es-principal:hover:not(:disabled) { background: var(--sfw-accent-hover); }
.sf-np .sf-np-btn.es-borde { border-color: var(--sfw-border-strong); color: var(--sfw-text); }
.sf-np .sf-np-btn.es-quitar { border-color: transparent; color: var(--sfw-danger); }
.sf-np .sf-np-btn.es-chico { min-height: 28px; padding: 0 8px; border-color: transparent; background: transparent; font-size: 13px; color: var(--sfw-accent); }
${P} .sf-modal-panel:has(.sf-np) .sf-modal-header h2 { font-size: 16px !important; line-height: 22px !important; font-weight: 600 !important; }
${P} .sf-np.sf-np .sf-prov-editor-ivatoggle { border-color: var(--sfw-border-strong) !important; border-radius: 4px !important; }
.sf-np .sf-np-btn.es-chico.es-quitar { color: var(--sfw-danger); }
.sf-np .sf-np-pie { padding: 10px 14px; border-top: 1px solid var(--sfw-border); }
.sf-np .sf-np-plegar { min-height: 40px; font-weight: 400; }
.sf-np .sf-np-plegar b { font-weight: 400; color: var(--sfw-accent); }
.sf-np .sf-np-ayuda { color: var(--sfw-text-2); }
/* proveedores */
.sf-np .sf-np-prov { background: rgba(0,0,0,.3); }
.sf-np .sf-np-prov-panel { background: var(--sfw-bg); border-radius: 8px; border: 1px solid var(--sfw-border); box-shadow: 0 8px 32px rgba(0,0,0,.18); }
.sf-np .sf-np-prov-cabeza { padding: 10px 14px; border-bottom: 1px solid var(--sfw-border); }
.sf-np .sf-np-prov-cabeza strong { font-size: 16px; font-weight: 600; }
.sf-np .sf-np-prov-cabeza span { color: var(--sfw-text-2); }
.sf-np .sf-np-prov-cuerpo { gap: 12px; padding: 12px; }
.sf-np .sf-np-prov-lista { gap: 8px; }
.sf-np .sf-np-prov-alta { width: 500px; border: 1px solid var(--sfw-border); border-radius: 8px; padding: 14px 16px; }
.sf-np .sf-np-fichaprov { border: 1px solid var(--sfw-border); border-radius: 8px; padding: 10px 12px; gap: 4px; position: relative; overflow: hidden; }
.sf-np .sf-np-fichaprov.es-enuso { border-color: var(--sfw-border); background: var(--sfw-sel-suave); }
.sf-np .sf-np-fichaprov.es-enuso::before { content: ''; position: absolute; left: 0; top: 10px; bottom: 10px; width: 3px; border-radius: 2px; background: var(--sfw-accent); }
.sf-np .sf-np-fichaprov h4 { font-size: 14px; font-weight: 600; }
.sf-np .sf-np-fichaprov h4 .sf-np-marca { border-radius: 4px; padding: 1px 6px; font-size: 11px; font-weight: 400; }
.sf-np .sf-np-marca.es-enuso { background: var(--sfw-accent-soft); color: var(--sfw-accent); }
.sf-np .sf-np-neto strong { font-size: 16px; font-weight: 600; }
${P} .sf-np.sf-np .sf-prov-editor .sf-prov-editor-titulo { font-size: 14px !important; font-weight: 600 !important; }
${P} .sf-np.sf-np .sf-prov-editor .sf-prov-editor-label { font-size: 12px !important; font-weight: 400 !important; color: var(--sfw-text-2) !important; }
${P} .sf-np.sf-np .sf-prov-editor .sf-prov-editor-total { border-radius: 4px !important; }
${P} .sf-np.sf-np .sf-prov-editor :is(button.sf-prov-editor-guardar, button.sf-prov-editor-cancelar) { height: 32px !important; min-height: 32px !important; border-radius: 4px !important; font-size: 14px !important; }
.sf-np .sf-prov-usar { color: var(--sfw-accent); font-weight: 400; }

@media (max-width: 900px) {
  .sf-np-cuerpo { display: contents; }
  .sf-np-datos { padding: 10px 10px 0; }
  .sf-np-precio { width: auto; position: sticky; bottom: 66px; top: auto; z-index: 5; border-radius: 0; margin-top: 10px; padding: 8px 12px; flex-direction: row; flex-wrap: wrap; align-items: flex-end; gap: 8px; }
  .sf-np-precio .sf-np-desglose, .sf-np-precio .sf-np-letras { display: none; }
  .sf-np-precio > .sf-np-campo { flex: 1 1 100%; gap: 2px; }
  .sf-np-precio > .sf-np-grande { flex: 1 1 55%; }
  ${P} .sf-np.sf-np.sf-np .sf-np-precio .sf-np-grande input { height: 44px !important; font-size: 22px !important; }
  .sf-np-precio > .sf-np-ganas { flex: 1 1 35%; padding: 4px 10px; }
  .sf-np-ganas strong { font-size: 18px; }
  .sf-np-precio > .sf-np-campo:not(.sf-np-grande) { order: 3; flex-direction: row; align-items: center; gap: 8px; }
  ${P} .sf-np .sf-np-precio > .sf-np-campo:not(.sf-np-grande) select { height: 34px !important; min-height: 34px !important; }
  .sf-np-fila { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sf-np-pie { margin-top: 0; }
  .sf-np-pie p, .sf-np-pie .es-secundario { display: none; }
  .sf-np-pie .es-principal { flex: 1; }
  .sf-np-prov { padding: 0; }
  .sf-np-prov-panel { height: 100%; border-radius: 0; }
  .sf-np-prov-cuerpo { flex-direction: column; overflow-y: auto; padding: 10px; }
  .sf-np-prov-lista, .sf-np-prov-alta { overflow: visible; width: auto; flex: none; }
}
`;
