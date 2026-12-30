import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';

// Desplegable propio de SeniorFlow.
// El campo cerrado sigue siendo un <select> (así conserva todo su estilo y su
// lugar en la pantalla), pero la lista que se abre NO es la del navegador:
// la dibuja el sistema, con el mismo aspecto en todas las pantallas.

const aplanarOpciones = (hijos, acumulado = []) => {
  React.Children.forEach(hijos, (hijo) => {
    if (!hijo || typeof hijo !== 'object') return;
    if (hijo.type === React.Fragment) {
      aplanarOpciones(hijo.props.children, acumulado);
      return;
    }
    if (hijo.type === 'optgroup') {
      aplanarOpciones(hijo.props.children, acumulado);
      return;
    }
    if (hijo.type === 'option') {
      const texto = React.Children.toArray(hijo.props.children).map((x) => (typeof x === 'string' || typeof x === 'number' ? String(x) : '')).join('');
      acumulado.push({
        valor: hijo.props.value !== undefined ? String(hijo.props.value) : texto,
        etiqueta: hijo.props.label || texto,
        deshabilitada: Boolean(hijo.props.disabled)
      });
    }
  });
  return acumulado;
};

const SelectSF = ({ children, onChange, value, disabled, multiple, size, onMouseDown, onKeyDown, ...resto }) => {
  const refSelect = useRef(null);
  const refLista = useRef(null);
  const [abierto, setAbierto] = useState(false);
  const [posicion, setPosicion] = useState({ top: 0, left: 0, ancho: 0, arriba: false, maxAlto: 280 });
  const [resaltado, setResaltado] = useState(-1);
  const busquedaRef = useRef({ texto: '', t: 0 });
  const tocoConMouse = useRef(false);

  const opciones = useMemo(() => aplanarOpciones(children, []), [children]);
  const valorTexto = value === undefined || value === null ? '' : String(value);

  // Si es un select múltiple o con tamaño (lista visible) no se toca.
  const esNativoNecesario = Boolean(multiple) || (size && Number(size) > 1);

  const calcularPosicion = () => {
    const el = refSelect.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const espacioAbajo = window.innerHeight - r.bottom - 12;
    const espacioArriba = r.top - 12;
    const alto = Math.min(280, Math.max(opciones.length * 34 + 8, 60));
    const arriba = espacioAbajo < Math.min(alto, 180) && espacioArriba > espacioAbajo;
    setPosicion({
      top: arriba ? r.top - 4 : r.bottom + 4,
      left: r.left,
      ancho: Math.max(r.width, 140),
      arriba,
      maxAlto: Math.max(120, Math.min(280, arriba ? espacioArriba : espacioAbajo))
    });
  };

  const abrir = () => {
    if (disabled || !opciones.length) return;
    calcularPosicion();
    const idx = opciones.findIndex((o) => o.valor === valorTexto);
    setResaltado(idx >= 0 ? idx : opciones.findIndex((o) => !o.deshabilitada));
    setAbierto(true);
  };

  const cerrar = () => setAbierto(false);

  const elegir = (opcion) => {
    if (!opcion || opcion.deshabilitada) return;
    cerrar();
    if (typeof onChange === 'function' && opcion.valor !== valorTexto) {
      const objetivo = { value: opcion.valor, name: resto.name, id: resto.id };
      onChange({ target: objetivo, currentTarget: objetivo, type: 'change', preventDefault() {}, stopPropagation() {} });
    }
    refSelect.current?.focus();
  };

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => {
      if (refLista.current?.contains(e.target) || refSelect.current?.contains(e.target)) return;
      cerrar();
    };
    const alScroll = (e) => { if (!refLista.current?.contains(e.target)) cerrar(); };
    document.addEventListener('mousedown', fuera, true);
    window.addEventListener('scroll', alScroll, true);
    window.addEventListener('resize', cerrar);
    return () => {
      document.removeEventListener('mousedown', fuera, true);
      window.removeEventListener('scroll', alScroll, true);
      window.removeEventListener('resize', cerrar);
    };
  }, [abierto]);

  useEffect(() => {
    if (!abierto || resaltado < 0) return;
    const nodo = refLista.current?.querySelector(`[data-idx="${resaltado}"]`);
    nodo?.scrollIntoView?.({ block: 'nearest' });
  }, [abierto, resaltado]);

  if (esNativoNecesario) {
    return <select {...resto} value={value} onChange={onChange} disabled={disabled} multiple={multiple} size={size} onMouseDown={onMouseDown} onKeyDown={onKeyDown}>{children}</select>;
  }

  const siguienteHabilitada = (desde, paso) => {
    if (!opciones.length) return -1;
    let i = desde;
    for (let n = 0; n < opciones.length; n += 1) {
      i += paso;
      if (i < 0) i = opciones.length - 1;
      if (i >= opciones.length) i = 0;
      if (!opciones[i].deshabilitada) return i;
    }
    return desde;
  };

  const manejarTeclado = (e) => {
    if (typeof onKeyDown === 'function') onKeyDown(e);
    if (e.defaultPrevented || disabled) return;
    if (!abierto) {
      if (e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown')) { e.preventDefault(); abrir(); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar(); return; }
    if (e.key === 'Tab') { cerrar(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setResaltado((i) => siguienteHabilitada(i, 1)); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); setResaltado((i) => siguienteHabilitada(i, -1)); return; }
    if (e.key === 'Home') { e.preventDefault(); setResaltado(siguienteHabilitada(-1, 1)); return; }
    if (e.key === 'End') { e.preventDefault(); setResaltado(siguienteHabilitada(opciones.length, -1)); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir(opciones[resaltado]); return; }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const ahora = Date.now();
      busquedaRef.current = { texto: (ahora - busquedaRef.current.t > 700 ? '' : busquedaRef.current.texto) + e.key.toLowerCase(), t: ahora };
      const idx = opciones.findIndex((o) => !o.deshabilitada && o.etiqueta.toLowerCase().startsWith(busquedaRef.current.texto));
      if (idx >= 0) setResaltado(idx);
    }
  };

  return (
    <>
      <select
        {...resto}
        ref={refSelect}
        value={value}
        disabled={disabled}
        onChange={() => {}}
        onMouseDown={(e) => {
          tocoConMouse.current = true;
          if (typeof onMouseDown === 'function') onMouseDown(e);
          if (e.defaultPrevented || disabled) return;
          // Evita que se abra la lista del navegador y abre la del sistema.
          e.preventDefault();
          refSelect.current?.focus();
          if (abierto) cerrar(); else abrir();
        }}
        onClick={(e) => {
          // Un clic en la etiqueta («Precios», «Sucursal»…) llega como clic al campo
          // sin pasar por mousedown: ahí el navegador abriría su propia lista.
          if (tocoConMouse.current) { tocoConMouse.current = false; return; }
          e.preventDefault();
          if (disabled) return;
          refSelect.current?.focus();
          if (!abierto) abrir();
        }}
        onKeyDown={manejarTeclado}
        aria-haspopup="listbox"
        aria-expanded={abierto}
      >
        {children}
      </select>
      {abierto && createPortal(
        <div
          ref={refLista}
          role="listbox"
          className="sf-sel-lista"
          style={{
            position: 'fixed',
            left: posicion.left,
            width: posicion.ancho,
            ...(posicion.arriba ? { bottom: window.innerHeight - posicion.top } : { top: posicion.top }),
            maxHeight: posicion.maxAlto,
            overflowY: 'auto',
            background: '#f9f9f9',
            border: '1px solid rgba(0,0,0,.1)',
            borderRadius: 8,
            boxShadow: '0 8px 16px rgba(0,0,0,.14)',
            padding: 4,
            zIndex: 2147483000,
            fontFamily: '"Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif'
          }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {opciones.map((o, idx) => {
            const seleccionada = o.valor === valorTexto;
            const activa = idx === resaltado;
            return (
              <div
                key={`${o.valor}-${idx}`}
                role="option"
                aria-selected={seleccionada}
                data-idx={idx}
                onMouseEnter={() => !o.deshabilitada && setResaltado(idx)}
                onClick={() => elegir(o)}
                className={`sf-sel-op${seleccionada ? ' is-sel' : ''}${activa ? ' is-act' : ''}`}
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  minHeight: 32,
                  padding: '0 12px',
                  borderRadius: 4,
                  fontSize: 14,
                  fontWeight: 400,
                  color: o.deshabilitada ? '#a0a0a0' : '#1a1a1a',
                  background: activa ? 'rgba(0,0,0,.06)' : (seleccionada ? 'rgba(0,0,0,.04)' : 'transparent'),
                  cursor: o.deshabilitada ? 'not-allowed' : 'default',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
                title={o.etiqueta}
              >
                {o.etiqueta === '' ? ' ' : o.etiqueta}
              </div>
            );
          })}
        </div>,
        document.body
      )}
    </>
  );
};

export default SelectSF;
