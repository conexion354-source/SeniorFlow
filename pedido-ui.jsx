import React from 'react';
import { CampoNumeroSF } from './producto-ui.jsx';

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

export const CuerpoPedido = ({
  paso, aviso, menuPdf, proveedor, proveedores, variosProveedores, onProveedor, fecha, onFecha, transporte, transportes, onTransporte,
  filas, onCampo, onCantidad, onQuitar, onBuscar, onManual, onExcel, leyendoExcel, onVaciar, descGral, onDescGral, notas, onNotas, formato, SelectSF
}) => (
  <div className="sf-ped">
    <div className="sf-ped-arriba"><PasosPedido paso={paso} />{menuPdf}</div>
    {aviso}
    <div className="sf-ped-card sf-ped-datos">
      <label><span>Proveedor *</span>
        <SelectSF value={proveedor} onChange={(e) => onProveedor(e.target.value)}>
          <option value="">{variosProveedores ? 'Varios proveedores' : 'Elegí un proveedor'}</option>
          {proveedores.map((nombre) => <option key={nombre} value={nombre}>{nombre}</option>)}
        </SelectSF>
      </label>
      <label><span>Fecha del pedido</span><input type="date" value={fecha} onChange={(e) => onFecha(e.target.value)} /></label>
      <label><span>Transporte o retiro</span>
        <input list="sf-ped-transportes" value={transporte} onChange={(e) => onTransporte(e.target.value)} placeholder="Opcional" />
        <datalist id="sf-ped-transportes">{transportes.map((t) => <option key={t} value={t} />)}</datalist>
      </label>
    </div>

    <div className="sf-ped-card sf-ped-productos">
      <div className="sf-ped-barra">
        <button type="button" className="sf-ped-buscar" onClick={onBuscar}>Agregar producto del inventario…</button>
        <button type="button" className="sf-ped-btn" onClick={onManual}>+ Manual</button>
        <button type="button" className="sf-ped-btn" onClick={onExcel} disabled={leyendoExcel}>{leyendoExcel ? 'Leyendo…' : 'Desde Excel'}</button>
        <label className="sf-ped-descgral" title="Completa el descuento de todos los productos."><span>Desc. general %</span><input type="text" inputMode="decimal" value={descGral} placeholder="0" onChange={(e) => onDescGral(e.target.value)} /></label>
        <button type="button" className="sf-ped-btn es-quitar" onClick={onVaciar} disabled={!filas.length}>Vaciar</button>
      </div>
      {!filas.length ? <p className="sf-ped-vacio">Agregá productos para armar el pedido.</p> : (
        <div className="sf-ped-tabla">
          <div className="sf-ped-fila sf-ped-titulos" aria-hidden="true"><span>Producto</span><span>Cantidad</span><span>Costo sin IVA</span><span>Desc. %</span><span>IVA</span><span>Subtotal</span><span /></div>
          {filas.map((f) => (
            <div className="sf-ped-fila" key={f.id}>
              <div className="sf-ped-producto">
                <input aria-label="Detalle del producto" placeholder="Detalle del producto" value={f.descripcion} onChange={(e) => onCampo(f.id, 'descripcion', e.target.value)} />
                <div className="sf-ped-codigos">
                  <span>Código {f.codigo || '—'}</span>
                  <label>Cód. proveedor <input value={f.codigoProveedor} placeholder="—" onChange={(e) => onCampo(f.id, 'codigoProveedor', e.target.value)} /></label>
                  {variosProveedores && <span>{f.proveedor || 'Sin proveedor'}</span>}
                </div>
              </div>
              <div className="sf-ped-cant">
                <em className="sf-ped-et" aria-hidden="true">Cantidad</em>
                <CampoNumeroSF aria-label="Cantidad" value={String(f.cantidad ?? '')} onValor={(v) => onCantidad(f.id, v)} />
                <SelectSF aria-label="Unidad" value={f.unidad} onChange={(e) => onCampo(f.id, 'unidad', e.target.value)}>
                  {f.unidades.map((u) => <option key={u.valor} value={u.valor}>{u.nombre}</option>)}
                </SelectSF>
              </div>
              <div><em className="sf-ped-et" aria-hidden="true">Costo sin IVA</em><CampoNumeroSF aria-label="Costo sin IVA" decimales={2} value={String(f.costo ?? '')} placeholder="0,00" onValor={(v) => onCampo(f.id, 'costoPesos', v)} />
                {f.descuentoProveedor > 0 && <small>−{String(f.descuentoProveedor).replace('.', ',')}% del proveedor</small>}
              </div>
              <div><em className="sf-ped-et" aria-hidden="true">Desc. %</em><CampoNumeroSF aria-label="Descuento" value={String(f.descuento ?? '')} placeholder="0" onValor={(v) => { if (Number(v || 0) <= 100) onCampo(f.id, 'descuento', v); }} /></div>
              <div>
                <em className="sf-ped-et" aria-hidden="true">IVA</em>
                <SelectSF aria-label="IVA" value={f.iva} onChange={(e) => onCampo(f.id, 'iva', e.target.value)}>
                  <option value="">No</option><option value="21">21%</option><option value="10.5">10,5%</option><option value="exento">Exento</option>
                </SelectSF>
              </div>
              <strong className="sf-ped-sub">{formato(f.subtotal)}</strong>
              <button type="button" className="sf-ped-quitar" aria-label={`Quitar ${f.descripcion || 'producto'}`} onClick={() => onQuitar(f.id)}>×</button>
            </div>
          ))}
        </div>
      )}
      <label className="sf-ped-notas"><span>Notas para el proveedor (salen en el PDF)</span><textarea value={notas} onChange={(e) => onNotas(e.target.value)} placeholder="Ej.: entregar por la mañana" /></label>
    </div>
  </div>
);

const P = 'html body .sf-app-shell';

export const ESTILOS_PEDIDO = `
${P} .sf-modal-panel.sf-ped-ventana { width: min(1280px, calc(100% - 24px)) !important; max-width: 1280px !important; }
${P} .sf-modal-panel.sf-ped-ventana > .sf-modal-body { padding: 0 !important; background: #eef1f5 !important; }
.sf-ped { display: flex; flex-direction: column; gap: 12px; padding: 14px 16px; color: #17202b; }
.sf-ped-arriba { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.sf-ped-pasos { list-style: none; margin: 0; padding: 0; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.sf-ped-pasos li { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 500; color: #5b6777; }
.sf-ped-pasos li + li::before { content: ''; width: 36px; height: 2px; background: #c3ccd8; }
.sf-ped-pasos li.es-actual, .sf-ped-pasos li.es-hecho { color: #17202b; }
.sf-ped-pasos li.es-actual { font-weight: 700; }
.sf-ped-pasos li > span { width: 28px; height: 28px; border-radius: 50%; border: 2px solid #c3ccd8; background: #fff; color: #5b6777; display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; box-sizing: border-box; }
.sf-ped-pasos li.es-actual > span, .sf-ped-pasos li.es-hecho > span { background: #005fb0; border-color: #005fb0; color: #fff; }
.sf-ped-pasos li.es-actual::before, .sf-ped-pasos li.es-hecho::before { background: #005fb0; }
.sf-ped-aviso { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; border-radius: 10px; padding: 10px 14px; font-size: 14px; background: #e0eefc; color: #00488a; }
.sf-ped-aviso.es-alerta { background: #fdf0d5; color: #6b4a00; }
.sf-ped-card { background: #fff; border: 1px solid #dde3ea; border-radius: 12px; }
.sf-ped-datos { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 2fr); gap: 12px; padding: 12px 16px; }
.sf-ped-datos label, .sf-ped-notas { display: flex; flex-direction: column; gap: 5px; min-width: 0; margin: 0; }
${P} .sf-ped :is(.sf-ped-datos, .sf-ped-notas) span { font-size: 12px !important; font-weight: 600 !important; color: #44505f !important; letter-spacing: 0 !important; text-transform: none !important; }
${P} .sf-ped :is(input, select, textarea) { width: 100% !important; min-width: 0 !important; box-sizing: border-box; height: 38px !important; min-height: 38px !important; padding: 0 10px !important; border: 1px solid #c3ccd8 !important; border-radius: 8px !important; background: #fff !important; color: #17202b !important; font-size: 14px !important; font-weight: 500 !important; text-transform: none !important; letter-spacing: 0 !important; }
${P} .sf-ped :is(input, select, textarea):focus { border-color: #005fb0 !important; box-shadow: 0 0 0 3px rgba(0,95,176,.16) !important; outline: none; }
${P} .sf-ped textarea { height: 56px !important; padding: 8px 10px !important; resize: vertical; }
.sf-ped-barra { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 14px; border-bottom: 1px solid #e5e9ef; }
.sf-ped-buscar { flex: 1 1 260px; min-height: 40px; text-align: left; padding: 0 12px; border: 1px solid #005fb0; border-radius: 8px; background: #f4f9ff; color: #005fb0; font-size: 14px; font-weight: 600; }
.sf-ped-descgral { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 13px; font-weight: 600; color: #44505f; white-space: nowrap; }
${P} .sf-ped .sf-ped-descgral input { width: 64px !important; text-align: right; }
.sf-ped-btn { min-height: 40px; padding: 0 16px; border-radius: 8px; border: 1px solid #c3ccd8; background: #fff; color: #17202b; font-size: 14px; font-weight: 600; white-space: nowrap; }
.sf-ped-btn.es-borde { border-color: #005fb0; color: #005fb0; }
.sf-ped-btn.es-principal { border-color: #005fb0; background: #005fb0; color: #fff; }
.sf-ped-btn.es-quitar { border-color: transparent; color: #a4262c; }
.sf-ped-btn:disabled { opacity: .55; }
.sf-ped-vacio { margin: 0; padding: 36px 16px; text-align: center; color: #5b6777; font-size: 14px; }
.sf-ped-tabla { max-height: max(180px, calc(100vh - 520px)); overflow-y: auto; }
.sf-ped-fila { display: grid; grid-template-columns: minmax(0, 1fr) 116px 128px 72px 92px 126px 40px; gap: 8px; align-items: start; padding: 9px 14px; border-bottom: 1px solid #edf0f4; }
.sf-ped-titulos { position: sticky; top: 0; z-index: 2; background: #f6f8fa; font-size: 12px; font-weight: 700; color: #5b6777; padding-top: 8px; padding-bottom: 8px; }
.sf-ped-titulos span:nth-child(n+2) { text-align: right; }
.sf-ped-producto, .sf-ped-cant { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.sf-ped-codigos { display: flex; align-items: center; gap: 4px 14px; flex-wrap: wrap; font-size: 12px; color: #5b6777; }
.sf-ped-codigos label { display: flex; align-items: center; gap: 6px; margin: 0; font-size: 12px; font-weight: 400; color: #5b6777; }
${P} .sf-ped .sf-ped-codigos input { width: 130px !important; height: 26px !important; min-height: 26px !important; font-size: 12px !important; }
${P} .sf-ped .sf-ped-fila > div:not(.sf-ped-producto) input { text-align: right; }
${P} .sf-ped .sf-ped-cant select { height: 28px !important; min-height: 28px !important; font-size: 12px !important; }
.sf-ped-fila small { display: block; text-align: right; font-size: 11px; color: #5b6777; }
.sf-ped-et { display: none; font-style: normal; font-size: 11px; font-weight: 600; color: #5b6777; margin-bottom: 3px; }
.sf-ped-sub { align-self: center; text-align: right; font-size: 14px; }
.sf-ped-quitar { width: 40px; height: 38px; border: 0; background: none; color: #a4262c; font-size: 20px; }
.sf-ped-notas { padding: 10px 14px 12px; }
${P} .sf-ped .sf-pu-pdf { position: relative; padding: 0 !important; border: 0 !important; background: transparent !important; }
${P} .sf-ped .sf-pu-pdf-flyout { left: auto; right: 0; }
${P} .sf-ped .sf-pu-pdf-flyout input { width: 36px !important; height: 18px !important; min-height: 18px !important; }
.sf-ped-pie { display: flex; align-items: center; gap: 24px; flex-wrap: wrap; }
.sf-ped-pie p { margin: 0; font-size: 13px; color: #44505f; }
.sf-ped-total span { display: block; font-size: 12px; color: #5b6777; }
.sf-ped-total strong { font-size: 26px; }
.sf-ped-botones { flex: 1; display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; }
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
