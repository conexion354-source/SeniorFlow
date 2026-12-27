import React from 'react';

// Piezas de la ventana de pedidos a proveedores.

const PASOS = ['Borrador', 'Enviado', 'Recibida'];

export const PasosPedido = ({ paso = 0 }) => (
  <ol className="sf-ped-pasos" aria-label="Estado del pedido">
    {PASOS.map((nombre, i) => {
      const hecho = i < paso || paso === 2;
      return (
        <li key={nombre} className={`${hecho ? 'es-hecho' : ''} ${i === paso ? 'es-actual' : ''}`} aria-current={i === paso ? 'step' : undefined}>
          <span aria-hidden="true">{hecho ? '✓' : i + 1}</span>{nombre}
        </li>
      );
    })}
  </ol>
);

export const PiePedido = ({ items, unidades, neto, iva, extras, total, paso, guardando, formato, onCerrar, onGuardar, onEnviar, onRecibir }) => (
  <div className="sf-ped-pie">
    <p>{items === 1 ? '1 producto' : `${items} productos`} · {unidades} unidades<br />Neto {formato(neto)} · IVA {formato(iva)}{Math.abs(extras) > 0.004 ? ` · Otros ${formato(extras)}` : ''}</p>
    <div className="sf-ped-total"><span>{paso === 2 ? 'Total' : 'Total estimado'}</span><strong>{formato(total)}</strong></div>
    <div className="sf-ped-botones">
      <button type="button" className="sf-ped-btn es-secundario" onClick={onCerrar}>{paso === 2 ? 'Cerrar' : 'Cancelar'}</button>
      <button type="button" className="sf-ped-btn es-borde" onClick={onGuardar} disabled={!items || guardando}>{guardando ? 'Guardando…' : paso === 0 ? 'Guardar borrador' : 'Guardar cambios'}</button>
      {paso === 0 && <button type="button" className="sf-ped-btn es-principal" onClick={onEnviar} disabled={!items || guardando}>Marcar como enviado</button>}
      {paso === 1 && <button type="button" className="sf-ped-btn es-principal" onClick={onRecibir} disabled={!items || guardando}>Recibir mercadería</button>}
    </div>
  </div>
);

const P = 'html body .sf-app-shell';

export const ESTILOS_PEDIDO = `
${P} .sf-modal-panel.sf-ped-ventana { width: min(1280px, calc(100% - 24px)) !important; max-width: 1280px !important; }
${P} .sf-modal-panel.sf-ped-ventana > .sf-modal-body { padding: 0 !important; background: var(--sfw-bg) !important; }
.sf-ped { display: flex; flex-direction: column; gap: 10px; padding: 12px; color: var(--sfw-text); font-family: var(--sfw-font); }
.sf-ped-arriba { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sf-ped-pasos { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sf-ped-pasos li { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 400; color: var(--sfw-text-2); }
.sf-ped-pasos li + li::before { content: ''; width: 28px; height: 1px; background: var(--sfw-border-strong); }
.sf-ped-pasos li.es-actual, .sf-ped-pasos li.es-hecho { color: var(--sfw-text); }
.sf-ped-pasos li.es-actual { font-weight: 600; }
.sf-ped-pasos li > span { width: 20px; height: 20px; border-radius: 50%; border: 1px solid #8a8a8a; background: #fff; color: var(--sfw-text-2); display: inline-flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 600; box-sizing: border-box; }
.sf-ped-pasos li.es-actual > span, .sf-ped-pasos li.es-hecho > span { background: var(--sfw-accent); border-color: var(--sfw-accent); color: #fff; }
.sf-ped-pasos li.es-actual::before, .sf-ped-pasos li.es-hecho::before { background: var(--sfw-accent); }
.sf-ped-aviso { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; border-radius: 4px; padding: 8px 12px; font-size: 14px; background: var(--sfw-accent-soft); border: 1px solid rgba(var(--sfw-accent-rgb),.25); color: var(--sfw-text); }
.sf-ped-aviso.es-alerta { background: #fff4ce; border-color: #f2dc9a; color: var(--sfw-text); }
.sf-ped-card { background: #fff; border: 1px solid var(--sfw-border); border-radius: 8px; }
.sf-ped-datos { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 2fr); gap: 10px 12px; padding: 12px 14px; }
.sf-ped-datos label, .sf-ped-notas { display: flex; flex-direction: column; gap: 5px; min-width: 0; margin: 0; }
${P} .sf-ped :is(.sf-ped-datos, .sf-ped-notas) span { font-size: 12px !important; font-weight: 400 !important; color: var(--sfw-text-2) !important; letter-spacing: 0 !important; text-transform: none !important; }
${P} .sf-ped :is(input, select, textarea) { width: 100% !important; min-width: 0 !important; box-sizing: border-box; height: 32px !important; min-height: 32px !important; padding: 0 10px !important; border: 1px solid var(--sfw-border-strong) !important; border-bottom-color: #8a8a8a !important; border-radius: 4px !important; background: #fff !important; box-shadow: none !important; color: var(--sfw-text) !important; font-size: 14px !important; font-weight: 400 !important; text-transform: none !important; letter-spacing: 0 !important; }
${P} .sf-ped :is(input, select, textarea):focus { border-color: var(--sfw-border-strong) !important; border-bottom: 2px solid var(--sfw-accent) !important; box-shadow: none !important; outline: none; }
${P} .sf-ped textarea { height: 56px !important; padding: 6px 10px !important; resize: vertical; }
.sf-ped-barra { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 12px; border-bottom: 1px solid var(--sfw-border); }
.sf-ped-buscar { flex: 1 1 260px; min-height: 32px; text-align: left; padding: 0 10px; border: 1px solid var(--sfw-border-strong); border-bottom-color: #8a8a8a; border-radius: 4px; background: #fff; color: var(--sfw-text-2); font-size: 14px; font-weight: 400; }
.sf-ped-buscar:hover { background: #f9f9f9; }
.sf-ped-descgral { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 13px; font-weight: 400; color: var(--sfw-text-2); white-space: nowrap; }
${P} .sf-ped .sf-ped-descgral input { width: 64px !important; text-align: right; }
.sf-ped-btn { min-height: 32px; padding: 0 14px; border-radius: 4px; border: 1px solid var(--sfw-border-strong); background: #fff; color: var(--sfw-text); font-size: 14px; font-weight: 400; white-space: nowrap; }
.sf-ped-btn:hover:not(:disabled) { background: #f5f5f5; }
.sf-ped-btn.es-borde { border-color: var(--sfw-border-strong); color: var(--sfw-text); }
.sf-ped-btn.es-principal { border-color: var(--sfw-accent); background: var(--sfw-accent); color: #fff; font-weight: 600; }
.sf-ped-btn.es-principal:hover:not(:disabled) { background: var(--sfw-accent-hover); }
.sf-ped-btn.es-quitar { border-color: transparent; color: var(--sfw-danger); }
.sf-ped-btn:disabled { opacity: .55; }
.sf-ped-vacio { margin: 0; padding: 36px 16px; text-align: center; color: var(--sfw-text-2); font-size: 14px; }
.sf-ped-tabla { max-height: max(180px, calc(100vh - 520px)); overflow-y: auto; }
.sf-ped-fila { display: grid; grid-template-columns: minmax(0, 1fr) 116px 128px 72px 92px 126px 32px; gap: 8px; align-items: start; padding: 6px 12px; border-bottom: 1px solid var(--sfw-border); }
.sf-ped-titulos { position: sticky; top: 0; z-index: 2; background: #fafafa; font-size: 12px; font-weight: 600; color: var(--sfw-text-2); padding-top: 8px; padding-bottom: 8px; }
.sf-ped-titulos span:nth-child(n+2) { text-align: right; }
.sf-ped-producto, .sf-ped-cant { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.sf-ped-codigos { display: flex; align-items: center; gap: 4px 14px; flex-wrap: wrap; font-size: 12px; color: var(--sfw-text-2); }
.sf-ped-codigos label { display: flex; align-items: center; gap: 6px; margin: 0; font-size: 12px; font-weight: 400; color: var(--sfw-text-2); }
${P} .sf-ped .sf-ped-codigos input { width: 130px !important; height: 24px !important; min-height: 24px !important; font-size: 12px !important; }
${P} .sf-ped .sf-ped-fila > div:not(.sf-ped-producto) input { text-align: right; }
${P} .sf-ped .sf-ped-cant select { height: 26px !important; min-height: 26px !important; font-size: 12px !important; }
.sf-ped-fila small { display: block; text-align: right; font-size: 11px; color: var(--sfw-text-2); }
.sf-ped-et { display: none; font-style: normal; font-size: 11px; font-weight: 600; color: var(--sfw-text-2); margin-bottom: 3px; }
.sf-ped-sub { align-self: center; text-align: right; font-size: 14px; }
.sf-ped-quitar { width: 32px; height: 32px; border: 0; border-radius: 4px; background: none; color: var(--sfw-text-2); font-size: 18px; }
.sf-ped-quitar:hover { background: #f5f5f5; color: var(--sfw-danger); }
.sf-ped-notas { padding: 10px 14px 12px; }
${P} .sf-ped .sf-pu-pdf { position: relative; padding: 0 !important; border: 0 !important; background: transparent !important; }
${P} .sf-ped .sf-pu-pdf-flyout { left: auto; right: 0; }
${P} .sf-ped .sf-pu-pdf-flyout input { width: 36px !important; height: 18px !important; min-height: 18px !important; }
.sf-ped-pie { display: flex; align-items: center; gap: 24px; flex-wrap: wrap; }
.sf-ped-pie p { margin: 0; font-size: 12px; color: var(--sfw-text-2); }
.sf-ped-total span { display: block; font-size: 12px; color: var(--sfw-text-2); }
.sf-ped-total strong { font-size: 20px; font-weight: 600; }
.sf-ped-botones { flex: 1; display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; }
/* Pedido dentro de la ventana de compra */
${P} .sf-ped-ventana-compra .sf-pu-card.is-order .sf-pu-f-est { grid-column: span 4; }
${P} .sf-ped-ventana-compra .sf-pu-card.is-order .sf-pu-f-fecha { grid-column: span 2; }
${P} .sf-ped-ventana-compra .sf-pu-card.is-order .sf-pu-f-transp { grid-column: span 4; }
${P} .sf-ped-ventana-compra .sf-pu-card.is-order .sf-pu-f-notas { grid-column: span 6; }
${P} .sf-ped-ventana-compra .sf-pu-card.is-order > .sf-pu-pdf { grid-column: span 2; justify-self: end; align-self: end; }
${P} .sf-ped-ventana-compra .sf-pu-pdf-flyout { left: auto; right: 0; }
${P} .sf-ped-ventana-compra .sf-pu-f-est .sf-ped-pasos { height: 32px; flex-wrap: nowrap; }
${P} .sf-ped-ventana-compra .sf-pu-f-notas > label { margin: 0 !important; font-size: 12px !important; font-weight: 400 !important; color: var(--sfw-text-2) !important; text-transform: none !important; letter-spacing: 0 !important; }
${P} .sf-purchase-workspace > .sf-ped-aviso { flex: none; }
/* Filas de productos más bajas: entran más en la ventana */
@media (min-width: 1024px) {
  ${P} .sf-modal-panel.sf-ped-ventana-compra { height: calc(95 * var(--sf-1vh, 1dvh)) !important; }
  ${P} .sf-modal-panel.sf-ped-ventana-compra > .sf-modal-body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
  ${P} .sf-modal-panel.sf-ped-ventana-compra .sf-purchase-workspace { flex: 1 1 auto; min-height: 0; }
  ${P} .sf-modal-panel.sf-ped-ventana-compra .sf-purchase-main { flex: 1 1 auto !important; min-height: 0 !important; }
  ${P} .sf-modal-panel.sf-ped-ventana-compra .sf-purchase-main > div:first-child { flex: 1 1 auto !important; min-height: 0 !important; display: flex !important; flex-direction: column !important; }
  ${P} .sf-modal-panel.sf-ped-ventana-compra .sf-purchase-items-scroll { flex: 1 1 auto !important; max-height: none !important; height: auto !important; }
}
${P} .sf-ped-ventana-compra .sf-pu-thead { height: 26px !important; }
${P} .sf-modal-panel.sf-ped-ventana-compra .divide-y.divide-y > div:not(#_a) { padding-top: 1px !important; padding-bottom: 1px !important; }
${P} .sf-ped-ventana-compra .divide-y > div > .sf-pu-row { gap: 2px !important; }
${P} .sf-modal-panel.sf-ped-ventana-compra .sf-pu-row.sf-pu-row :is(input, select):not(#_a):not(#_b) { height: 26px !important; min-height: 26px !important; font-size: 13px !important; }
${P} .sf-ped-ventana-compra .sf-pu-row > div[class*="border-emerald-100"] { height: 26px !important; }
${P} .sf-ped-ventana-compra .sf-pu-row > div[class*="border-emerald-100"] span { font-size: 13px !important; }
${P} .sf-modal-panel.sf-ped-ventana-compra .sf-pu-row.sf-pu-row > button:not(#_a) { width: 26px !important; height: 26px !important; min-height: 26px !important; min-width: 26px !important; padding: 0 !important; }
${P} .sf-ped-ventana-compra .sf-pu-card { padding-top: 8px !important; padding-bottom: 10px !important; gap: 6px 12px !important; }
${P} .sf-ped-ventana-compra .sf-purchase-item-header { padding-top: 4px !important; padding-bottom: 4px !important; }
${P} .sf-purchase-workspace > .sf-ped-pasos { flex: none; }
@media (max-width: 1023px) {
  ${P} .sf-ped-ventana-compra .sf-pu-card.is-order :is(.sf-pu-f-num, .sf-pu-f-fecha) { grid-column: span 6; }
  ${P} .sf-ped-ventana-compra .sf-pu-card.is-order :is(.sf-pu-f-prov, .sf-pu-f-transp, .sf-pu-f-notas, .sf-pu-f-est) { grid-column: 1 / -1; }
  ${P} .sf-ped-ventana-compra .sf-pu-thead { display: none !important; }
  ${P} .sf-ped-ventana-compra .sf-purchase-items-scroll { overflow-x: hidden !important; }
  ${P} .sf-ped-ventana-compra .divide-y > div > .sf-pu-row { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 6px 8px !important; }
  ${P} .sf-ped-ventana-compra .divide-y > div > .sf-pu-row > div:nth-child(2) { grid-column: 1 / -1; }
  ${P} .sf-ped-ventana-compra .divide-y > div > .sf-pu-row :is(input, select) { border-color: var(--sfw-border-strong) !important; background: #fff !important; }
  ${P} .sf-ped-ventana-compra .sf-purchase-actions-grid { flex-wrap: wrap; }
  ${P} .sf-ped-ventana-compra .sf-pu-card.is-order > .sf-pu-pdf { grid-column: 1 / -1; justify-self: start; }
}

@media (max-width: 900px) {
  .sf-ped { padding: 10px; }
  .sf-ped-pasos { flex: 1 1 100%; flex-wrap: nowrap; gap: 6px; }
  .sf-ped-pasos li { gap: 5px; font-size: 12px; }
  .sf-ped-pasos li > span { width: 22px; height: 22px; font-size: 11px; }
  .sf-ped-pasos li + li::before { width: 14px; }
  .sf-ped-datos { grid-template-columns: minmax(0, 1fr); }
  .sf-ped-tabla { max-height: none; }
  .sf-ped-titulos { display: none; }
  .sf-ped-fila { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .sf-ped-producto { grid-column: 1 / -1; }
  .sf-ped-et { display: block; }
  .sf-ped-sub { grid-column: 1; justify-self: start; }
  .sf-ped-quitar { justify-self: end; }
  .sf-ped-pie { gap: 8px; }
  .sf-ped-pie p { display: none; }
  .sf-ped-total { flex: 1 1 100%; display: flex; justify-content: space-between; align-items: baseline; }
  .sf-ped-botones { flex: 1 1 100%; }
  .sf-ped-botones .sf-ped-btn { flex: 1 1 40%; }
  .sf-ped-botones .es-secundario { display: none; }
}
`;
