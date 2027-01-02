// Part-Time Duck Market · versión web (pantallas)
(function () {
  'use strict';
  const L = window.L, DB = window.DB;
  // Versión de esta página. Al publicar cambios: subir este número, el de version.json y el ?v= de index.html.
  const VERSION = '2026.12.31.4';
  const S = { perfil: null, personas: [], fecha: L.hoyChile(), suc: 'TODAS', planSuc: null, planDia: null, quincena: null, pagoSel: null, conc: null, concTab: 0 };

  // ================================================================== utilidades
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tiene = (p) => !!S.perfil && (S.perfil.admin || (S.perfil.permisos || []).indexOf(p) >= 0);
  const visibles = () => (S.perfil.admin || tiene('VerOtras')) ? L.SUCURSALES.slice() : [S.perfil.sucursal].filter(Boolean);
  const escribibles = () => (S.perfil.admin || tiene('EditarOtras')) ? visibles() : [S.perfil.sucursal].filter(Boolean);
  const planificables = () => !tiene('Planificar') ? [] : (S.perfil.admin || tiene('PlanificarOtras')) ? visibles() : [S.perfil.sucursal].filter(Boolean);
  const montos = () => tiene('VerMontos') || tiene('Pagos');
  const pesoV = (v) => montos() ? L.peso(v) : '—';
  // variación frente al mes anterior: ▲ sube (rojo), ▼ baja (verde), ► casi igual (gris)
  // semáforo de gasto por local (Tablero y Reportes): verde hasta +5%, amarillo hasta +15%, rojo más
  const LEYENDA_SEMAFORO = 'Verde: hasta 5% más que el mes anterior. Amarillo: entre 5% y 15% más. Rojo: más de 15% más.';
  const semaforo = (act, ant) => {
    if (!ant && !act) return { txt: 'Sin gasto', cls: 'gris', pct: null };
    if (!ant) return { txt: 'Sin base', cls: 'aviso', pct: null };
    const pct = (act - ant) / ant * 100;
    if (pct <= 5) return { txt: 'Verde', cls: 'ok', pct };
    if (pct <= 15) return { txt: 'Amarillo', cls: 'aviso', pct };
    return { txt: 'Rojo', cls: 'mal', pct };
  };
  // filas de la tabla "Gasto por local" (lista de { s, a, b, sem })
  const filasSemaforo = (lista) => lista.map((x) => '<tr><td class="fuerte" data-t="Local">' + esc(x.s) + '</td><td class="num" data-t="Mes anterior">' + pesoV(x.b) + '</td><td class="num" data-t="Este mes">' + pesoV(x.a) + '</td><td class="num" data-t="Variación">' + pctFlecha(x.sem.pct) + '</td><td data-t="Semáforo"><span class="' + x.sem.cls + '">● ' + x.sem.txt + '</span></td></tr>').join('');
  // choque de horario de una persona en CUALQUIER local (espeja la regla de la base, SQL 09)
  const minH = (h) => { const [a, b] = String(h).slice(0, 5).split(':').map(Number); return a * 60 + b; };
  const finH = (e, s) => { const sm = minH(s); return sm === 0 ? 1440 : sm <= minH(e) ? sm + 1440 : sm; };
  const cruzaH = (e1, s1, e2, s2) => minH(e1) < finH(e2, s2) && minH(e2) < finH(e1, s1);
  const cuerpoRut = (r) => { const s = L.normRut(r || ''); return s.length > 1 ? s.slice(0, -1) : ''; };
  const mismaPersona = (x, nombre, rut) => (cuerpoRut(x.rut) && cuerpoRut(x.rut) === cuerpoRut(rut)) || L.normNombre(x.nombre) === L.normNombre(nombre);
  // opts: { turno: id del turno que se edita, sucursal: local del turno (sus planificaciones del mismo local no cuentan) }
  async function choqueHorario(fecha, nombre, rut, entrada, salida, opts) {
    opts = opts || {};
    const [tt, pp] = await Promise.all([DB.turnos({ desde: fecha, hasta: fecha }), DB.plan({ desde: fecha, hasta: fecha })]);
    const t = tt.find((x) => x.id !== opts.turno && mismaPersona(x, nombre, rut) && cruzaH(entrada, salida, x.entrada, x.salida));
    if (t) return nombre + ' ya tiene asignado un turno en ' + t.sucursal + ' (' + t.entrada + '–' + t.salida + ') en ese rango horario.';
    const p = pp.find((x) => x.estado === 'PLANIFICADO' && (!opts.sucursal || x.sucursal !== opts.sucursal) && mismaPersona(x, nombre, rut) && cruzaH(entrada, salida, x.entrada, x.salida));
    if (p) return nombre + ' ya está planificado en ' + p.sucursal + ' (' + p.entrada + '–' + p.salida + ') en ese rango horario.';
    return null;
  }
  const pctFlecha = (p) => p == null ? '—' : (p > 0.5 ? '<span class="mal">▲</span>' : p < -0.5 ? '<span class="ok">▼</span>' : '<span class="gris">►</span>') + ' ' + (p > 0 ? '+' : '') + p.toFixed(1) + '%';
  const hoy = () => L.hoyChile();
  const ICO = {
    tablero: '<rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="7" height="7" rx="1"></rect>',
    registro: '<rect x="3" y="4" width="18" height="17" rx="2"></rect><path d="M8 2v4M16 2v4M3 10h18"></path>',
    planificador: '<path d="M9 11l3 3 8-8"></path><path d="M20 12v7a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2h9"></path>',
    dias: '<rect x="3" y="4" width="18" height="17" rx="2"></rect><path d="M3 10h18M12 13v5M9.5 15.5h5"></path>',
    pagos: '<rect x="2" y="5" width="20" height="14" rx="2"></rect><path d="M2 10h20"></path>',
    pagoslocal: '<rect x="2" y="5" width="20" height="14" rx="2"></rect><path d="M2 10h20"></path>',
    'reem-pagos': '<rect x="3" y="4" width="18" height="17" rx="2"></rect><path d="M3 10h18M8 2v4M16 2v4M9 15l2 2 4-4"></path>',
    conciliacion: '<path d="M7 7h11l-3-3M17 17H6l3 3"></path>',
    personas: '<circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20a6.5 6.5 0 0113 0"></path><path d="M16 4.5a3.5 3.5 0 010 7M18 14a6 6 0 013.5 6"></path>',
    reportes: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"></path>',
    historial: '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path>',
    calidad: '<path d="M9 11l3 3 8-8"></path><path d="M20 12v7a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2h9"></path>',
    usuarios: '<rect x="4" y="11" width="16" height="10" rx="2"></rect><path d="M8 11V7a4 4 0 018 0v4"></path>',
    buscar: '<circle cx="11" cy="11" r="7"></circle><path d="M21 21l-4.3-4.3"></path>',
    respaldo: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"></path>', 'vac-publicar': '<path d="M12 19V5M5 12l7-7 7 7"></path>', 'vac-resumen': '<rect x="3" y="4" width="18" height="17" rx="2"></rect><path d="M3 10h18M8 2v4M16 2v4"></path>', 'vac-calendario': '<rect x="3" y="4" width="18" height="17" rx="2"></rect><path d="M3 10h18M8 2v4M16 2v4"></path>', 'vac-general': '<rect x="3" y="4" width="18" height="17" rx="2"></rect><path d="M3 10h18M8 2v4M16 2v4"></path>', 'vac-solicitud': '<rect x="3" y="4" width="18" height="17" rx="2"></rect><path d="M3 10h18M8 2v4M16 2v4"></path>', 'vac-aprobacion': '<rect x="3" y="4" width="18" height="17" rx="2"></rect><path d="M3 10h18M8 2v4M16 2v4"></path>', 'vac-reportes': '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"></path>', 'vac-reemplazos': '<path d="M7 16V4M3 8l4-4 4 4M17 8v12M13 16l4 4 4-4"></path>', 'vac-comprobantes': '<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"></path><path d="M14 2v6h6"></path>'
  };
  const icono = (n, t) => '<svg aria-hidden="true" width="' + (t || 18) + '" height="' + (t || 18) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICO[n] + '</svg>';
  const est = (txt, tipo) => '<span class="est ' + tipo + '">' + esc(txt) + '</span>';
  const opciones = (lista, sel) => lista.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return '<option value="' + esc(v) + '"' + (String(v) === String(sel) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('');

  let tMsg;
  function mensaje(txt, mal) {
    let m = $('.mensaje'); if (!m) { m = document.createElement('div'); m.setAttribute('role', 'status'); document.body.appendChild(m); }
    m.className = 'mensaje' + (mal ? ' mal' : ''); m.textContent = txt; clearTimeout(tMsg); tMsg = setTimeout(() => m.remove(), mal ? 7000 : 3500);
  }
  const falla = (e) => mensaje(e && e.message ? e.message : String(e), true);

  // diálogo con formulario: resuelve con un objeto con los campos (o null si se cancela)
  function dialogo(titulo, cuerpo, opts) {
    opts = opts || {};
    return new Promise((resolver) => {
      const d = document.createElement('dialog');
      d.innerHTML = '<form method="dialog"><h2>' + esc(titulo) + '</h2>' + cuerpo + '<div class="error oculto"></div><div class="botones" style="justify-content:flex-end">' +
        (opts.sinCancelar ? '' : '<button type="button" class="btn" data-x>Cancelar</button>') +
        '<button type="submit" class="btn ' + (opts.peligro ? 'peligro' : 'pri') + '">' + esc(opts.boton || 'Aceptar') + '</button></div></form>';
      document.body.appendChild(d);
      const f = $('form', d), err = $('.error', d);
      const cerrar = (v) => { d.close(); d.remove(); resolver(v); };
      $('[data-x]', d) && $('[data-x]', d).addEventListener('click', () => cerrar(null));
      d.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(null); });
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const datos = {}; new FormData(f).forEach((v, k) => { datos[k] = v; });
        f.querySelectorAll('input[type=checkbox]').forEach((c) => { if (c.name && !c.dataset.multi) datos[c.name] = c.checked; });
        if (opts.validar) {
          const btn = f.querySelector('[type=submit]'); btn.disabled = true;
          try { const r = await opts.validar(datos, f); if (r) { err.textContent = r; err.classList.remove('oculto'); btn.disabled = false; return; } }
          catch (ex) { err.textContent = ex.message || String(ex); err.classList.remove('oculto'); btn.disabled = false; return; }
        }
        cerrar(datos);
      });
      d.showModal();
      if (opts.alAbrir) opts.alAbrir(f);
      const primero = f.querySelector('input:not([type=hidden]), select, textarea'); if (primero) primero.focus();
    });
  }
  const confirmar = (titulo, txt, boton, peligro) => dialogo(titulo, '<p style="margin:0;white-space:pre-line">' + esc(txt) + '</p>', { boton: boton || 'Sí', peligro }).then((r) => !!r);

  // Informe en Excel de verdad (.xlsx con SheetJS). Sin la librería (sin internet) baja el CSV de siempre.
  window.descargarExcel = (nombre, filas) => descargarExcel(nombre, filas);
  function descargarExcel(nombre, filas) {
    if (!window.XLSX) return descargarCSV(nombre.replace(/\.xlsx$/, '.csv'), filas);
    const numero = (c) => (typeof c === 'string' && /^-?\d+(\.\d+)?$/.test(c.trim()) ? Number(c) : c);
    const datos = filas.map((f) => f.map(numero));
    const libro = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(libro, window.XLSX.utils.aoa_to_sheet(datos), 'Datos');
    window.XLSX.writeFile(libro, nombre.replace(/\.csv$/, '.xlsx'));
  }

  // Pagos quincenales en Excel: bordes, encabezados azules, montos en pesos ($) y títulos resaltados.
  // libro de Excel con varias hojas (cifras como número)
  function descargarLibroVarias(nombre, hojas) {
    if (!window.XLSX) return descargarCSV(nombre.replace(/\.xlsx$/, '.csv'), hojas[0].filas);
    const libro = window.XLSX.utils.book_new();
    hojas.forEach((h) => window.XLSX.utils.book_append_sheet(libro, window.XLSX.utils.aoa_to_sheet(h.filas), h.nombre));
    window.XLSX.writeFile(libro, nombre.replace(/\.csv$/, '.xlsx'));
  }

  function descargarExcelPagos(nombre, filas) {
    if (!window.XLSX) return descargarCSV(nombre.replace(/\.xlsx$/, '.csv'), filas);
    const numero = (c) => (typeof c === 'string' && /^-?\d+(\.\d+)?$/.test(c.trim()) ? Number(c) : c);
    const datos = filas.map((f) => f.map(numero));
    const ws = hojaPagosBonita(datos);
    const libro = window.XLSX.utils.book_new();
    window.XLSX.utils.book_append_sheet(libro, ws, 'Pagos');
    window.XLSX.writeFile(libro, nombre.replace(/\.csv$/, '.xlsx'));
  }
  function hojaPagosBonita(aoa) {
    const ws = window.XLSX.utils.aoa_to_sheet(aoa);
    if (!ws['!ref']) return ws;
    const rng = window.XLSX.utils.decode_range(ws['!ref']);
    const linea = { style: 'thin', color: { rgb: '9AA8B8' } };
    const borde = { top: linea, bottom: linea, left: linea, right: linea };
    const PESOS = ['Pagos', 'Locomoción', 'Total', 'Pagado', 'Saldo', 'Pago'];
    let cabecera = null;                       // nombres de columnas de la tabla actual
    for (let R = rng.s.r; R <= rng.e.r; R++) {
      const fila = aoa[R] || [];
      if (!fila.length) { cabecera = null; continue; }
      const primera = fila[0] == null ? '' : String(fila[0]);
      const esTitulo = primera === 'Quincena' || (fila.length === 1 && primera !== '');
      const esCab = primera === 'Nombre';
      if (esCab) cabecera = fila.map((x) => String(x == null ? '' : x));
      for (let C = rng.s.c; C <= rng.e.c; C++) {
        const cell = ws[window.XLSX.utils.encode_cell({ r: R, c: C })];
        if (!cell) continue;
        const st = { border: borde, alignment: { vertical: 'center' } };
        if (esTitulo) st.font = { bold: true, sz: 12, color: { rgb: '12355B' } };
        else if (esCab) {
          st.font = { bold: true, color: { rgb: 'FFFFFF' } };
          st.fill = { fgColor: { rgb: '12355B' } };
          st.alignment = { horizontal: C === 0 ? 'left' : 'center', vertical: 'center', wrapText: true };
        } else if (cell.t === 'n') {
          const esPeso = cabecera && PESOS.includes(cabecera[C]);
          cell.z = esPeso ? '"$"#,##0' : '#,##0';
          st.alignment = { horizontal: 'right', vertical: 'center' };
        }
        cell.s = st;
      }
    }
    const cols = [];
    for (let C = rng.s.c; C <= rng.e.c; C++) {
      let max = 10;
      for (let R = rng.s.r; R <= rng.e.r; R++) { const v = aoa[R] && aoa[R][C]; if (v != null) max = Math.max(max, String(v).length); }
      cols.push({ wch: Math.min(max + 3, 40) });
    }
    ws['!cols'] = cols;
    return ws;
  }

  function descargarCSV(nombre, filas) {
    const txt = '﻿' + filas.map((f) => f.map((c) => { const s = c == null ? '' : String(c); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(';')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  }

  // campo de persona con sugerencias (nombre o RUT) · al elegir llama alElegir(persona)
  function campoPersona(input, cajaSug, alElegir) {
    const pintar = () => {
      const lista = L.sugerirPersonas(S.personas, input.value, 6);
      const exacta = L.buscarPersona(S.personas, input.value);
      if (!input.value.trim() || (exacta && lista.length <= 1)) { cajaSug.innerHTML = ''; cajaSug.classList.add('oculto'); return; }
      cajaSug.innerHTML = lista.length ? lista.map((p) => '<button type="button" data-id="' + p.id + '">' + esc(p.nombre) + (p.rut ? '<small>' + esc(p.rut) + '</small>' : '') + '</button>').join('')
        : '<div class="nota" style="padding:10px 12px">No está en la base de part-time. Se guardará como persona nueva' + (tiene('Personas') ? '.' : ' (avisa a la oficina).') + '</div>';
      cajaSug.classList.remove('oculto');
    };
    input.addEventListener('input', pintar);
    input.addEventListener('focus', pintar);
    input.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { const b = cajaSug.querySelector('button'); if (b) { e.preventDefault(); b.focus(); } } });
    cajaSug.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-id]'); if (!b) return;
      const p = S.personas.find((x) => String(x.id) === b.dataset.id); input.value = p.nombre; cajaSug.classList.add('oculto'); alElegir && alElegir(p);
    });
    cajaSug.addEventListener('keydown', (e) => {
      const bs = [...cajaSug.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && i < bs.length - 1) { e.preventDefault(); bs[i + 1].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); (i > 0 ? bs[i - 1] : input).focus(); }
      if (e.key === 'Escape') { cajaSug.classList.add('oculto'); input.focus(); }
    });
  }
  const nombreOficial = (texto) => { const p = L.buscarPersona(S.personas, texto); return p ? { nombre: p.nombre, rut: p.rut || '' } : { nombre: L.nombrePropio(texto), rut: '' }; };

  // ================================================================== entrada
  function pantallaEntrada(error) {
    window.onhashchange = null;
    document.body.innerHTML = '<main class="login"><form autocomplete="on">' +
      '<div class="marca"><div class="logo"><img src="logo_pato.png" alt="Duck Market"></div><div><b>Duck Market</b><span>Gestión de personas</span></div></div>' +
      (DB.demo ? '<div class="error" style="background:var(--avisof);color:var(--aviso)">MODO DE PRUEBA: datos de ejemplo, no se guarda nada. Entra como admin, gerente, andes, encinas o sanmartin con cualquier clave.</div>' : '') +
      '<label class="campo">Usuario<input name="u" autocomplete="username" required autocapitalize="none"></label>' +
      '<label class="campo">Clave<input name="c" type="password" autocomplete="current-password" required></label>' +
      '<div class="error' + (error ? '' : ' oculto') + '">' + esc(error || '') + '</div>' +
      '<button class="btn pri" type="submit">Entrar</button><p class="nota" style="text-align:center">v' + VERSION + '</p></form></main>';
    const f = $('form');
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); const b = $('button', f); b.disabled = true; b.textContent = 'Entrando…';
      try { S.perfil = await DB.entrar(f.u.value, f.c.value); montar(); }
      catch (ex) { pantallaEntrada(ex.message); }
    });
    f.u.focus();
    pintarAvisoVersion();
  }

  // ================================================================== estructura
  const SECCIONES = [
    { id: 'tablero', txt: 'Tablero', ve: () => true },
    { id: 'registro', txt: 'Registro del día', ve: () => true },
    { id: 'planificador', txt: 'Planificador', ve: () => tiene('Planificar') || tiene('DiasPlan') || tiene('ReportesPlan') },
    { id: 'buscar', txt: 'Buscar persona', ve: () => true },
    { id: 'pagos', txt: 'Pagos quincenales', ve: () => tiene('Pagos') },
    { id: 'pagoslocal', txt: 'Pagos de mi local', ve: () => tiene('VerPagosLocal') && !tiene('Pagos') },
    { id: 'reem-pagos', txt: 'Vacaciones (reemplazos)', ve: () => tiene('Pagos') || !!S.perfil.admin || VACDIR() },
    { id: 'conciliacion', txt: 'Conciliar Mercado Pago', ve: () => tiene('Conciliar') },
    { grupo: 'ADMINISTRACIÓN' },
    { id: 'dias', txt: 'Días a planificar', ve: () => tiene('DiasPlan') },
    { id: 'personas', txt: 'Personas', ve: () => tiene('Personas') },
    { id: 'reportes', txt: 'Reportes', ve: () => tiene('VerResumen') || tiene('ReportesPlan') },
    { id: 'historial', txt: 'Historial de cambios', ve: () => tiene('Historial') },
    { id: 'calidad', txt: 'Calidad de datos', ve: () => !!S.perfil.admin },
    { id: 'usuarios', txt: 'Usuarios y permisos', ve: () => S.perfil.admin || tiene('Usuarios') },
    { id: 'respaldo', txt: 'Respaldo de datos', ve: () => !!S.perfil.admin },
    { grupo: 'VACACIONES' },
    { id: 'vac-publicar', txt: 'Publicar vacaciones', ve: () => !!S.perfil.admin && !!S.vacAcceso },
    { id: 'vac-resumen', txt: 'Resumen', ve: () => !!S.vacAcceso && !!S.vacPublicado },
    { id: 'vac-calendario', txt: 'Calendario por local', ve: () => !!S.vacAcceso && !!S.vacPublicado },
    { id: 'vac-general', txt: 'Vista general', ve: () => !!S.vacAcceso && !!S.vacPublicado },
    { id: 'vac-solicitud', txt: 'Nueva solicitud', ve: () => !!S.vacAcceso && !!S.vacPublicado },
    { id: 'vac-aprobacion', txt: 'Aprobaciones', ve: () => !!S.vacAcceso && VACDIR() },
    { id: 'vac-reemplazos', txt: 'Reemplazos', ve: () => !!S.vacAcceso },
    { id: 'vac-reportes', txt: 'Reportes', ve: () => !!S.vacAcceso && !!S.vacPublicado },
    { id: 'vac-comprobantes', txt: 'Comprobantes', ve: () => !!S.vacAcceso && VACDIR() }
  ];
  // pantalla de elección: quien tiene Part-Time y vacaciones elige a dónde entra
  function pantallaElegir() {
    document.body.innerHTML = '<main class="login elegir"><div class="elegir-tit"><div class="logo"><img src="logo_pato.png" alt="Duck Market"></div><h1>¿A dónde entras?</h1><p>Hola, ' + esc(S.perfil.usuario) + '</p></div>' +
      '<div class="elegir-op"><button type="button" class="opcion" data-modo="pt"><b>Part-Time</b><span>Registro del día, planificador, pagos y reportes</span></button>' +
      '<button type="button" class="opcion" data-modo="vac"><b>Vacaciones</b><span>Calendario y solicitudes del personal de planta</span></button></div>' +
      '<button type="button" class="btn" id="b-salir-el">Salir</button></main>';
    document.querySelectorAll('[data-modo]').forEach((b) => { b.onclick = () => { S.modo = b.dataset.modo; montar(); }; });
    $('#b-salir-el').onclick = async () => { await DB.salir(); S.perfil = null; S.modo = null; location.hash = ''; pantallaEntrada(); };
  }

  async function montar() {
    try { S.personas = await DB.personasLista(); } catch (e) { S.personas = []; }
    try { S.vacAcceso = await window.VAC.acceso(); } catch (e) { S.vacAcceso = null; }
    try { S.vacPublicado = S.vacAcceso ? await window.VAC.publicado() : false; } catch (e) { S.vacPublicado = false; }
    if (S.vacAcceso && S.vacPublicado && !S.modo) return pantallaElegir();
    S.modo = S.modo || 'pt';
    if (S.modo === 'vac' && location.hash.indexOf('#/vac-') !== 0) location.hash = '#/vac-resumen';
    if (S.modo === 'pt' && location.hash.indexOf('#/vac-') === 0) location.hash = '#/tablero';
    S.planSuc = S.planSuc || planificables()[0] || visibles()[0];
    if (visibles().length === 1) S.suc = visibles()[0];
    const items = []; let grupo = null;
    for (const s of SECCIONES) {
      if (s.grupo) { grupo = s.grupo; continue; }
      if (!s.ve()) continue;
      if ((s.id.indexOf('vac-') === 0) !== (S.modo === 'vac')) continue;
      if (grupo) { items.push('<div class="grupo">' + grupo + '</div>'); grupo = null; }
      items.push('<a href="#/' + s.id + '" data-sec="' + s.id + '">' + icono(s.id) + '<span>' + s.txt + '</span>' + (s.id === 'planificador' ? '<span class="globo oculto" id="globo-plan"></span>' : '') + '</a>');
    }
    const nomRol = { admin: 'Administrador', gerente: 'Gerente', sucursal: 'Sucursal' }[S.perfil.rol] || S.perfil.rol || '';
    const rol = S.perfil.admin ? 'Administrador' : nomRol + (S.perfil.sucursal ? ' · ' + S.perfil.sucursal : '');
    const esAdmVac = !!S.vacAcceso && (S.vacAcceso.rol === 'administracion' || S.vacAcceso.rol === 'gerencia');
    const ayuda = S.modo === 'vac' ? 'ayuda/' + (esAdmVac ? 'Instructivo_Admin_Vacaciones.pdf' : 'Instructivo_Vacaciones.pdf') : 'ayuda/' + (S.perfil.admin ? 'Instructivo_Admin_PartTime.pdf' : 'Instructivo_PartTime.pdf');
    document.body.innerHTML = '<div class="app"><nav class="menu" aria-label="Secciones">' +
      '<div class="marca"><div class="logo"><img src="logo_pato.png" alt="Duck Market"></div><div><b>Duck Market</b><span>' + (S.modo === 'vac' ? 'Vacaciones' : 'Part-Time') + '</span></div></div>' + items.join('') +
      '<div class="yo"><b>' + esc(S.perfil.usuario) + '</b><span>' + esc(rol) + '</span>' + (S.vacAcceso ? '<button type="button" id="b-cambiar">Cambiar de sección</button>' : '') + '<a class="ayuda-enlace" href="' + ayuda + '" target="_blank" rel="noopener" style="display:block;color:#F5B400;font-weight:600;margin:6px 0;text-decoration:none">Ayuda (instructivo)</a>' + '<button type="button" id="b-clave">Cambiar mi clave</button><button type="button" id="b-salir">Salir</button><span class="ver">Versión ' + VERSION + '</span></div></nav>' +
      '<div class="principal"><div class="barra-movil"><button type="button" id="b-menu" aria-label="Abrir menú"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"></path></svg></button><b id="tit-movil">Part-Time</b></div>' +
      (DB.demo ? '<div class="aviso-demo">MODO DE PRUEBA · datos de ejemplo, nada se guarda en la base</div>' : '') +
      '<div id="vista"></div></div></div>';
    $('#b-salir').onclick = async () => { await DB.salir(); S.perfil = null; S.modo = null; location.hash = ''; pantallaEntrada(); };
    if ($('#b-cambiar')) $('#b-cambiar').onclick = () => { S.modo = null; montar(); };
    // cierre automático tras 30 minutos sin uso (equipos compartidos)
    window.__ultimaActividad = Date.now();
    if (!window.__inactividad) {
      window.__inactividad = true;
      ['click', 'keydown', 'touchstart', 'scroll'].forEach((ev) => document.addEventListener(ev, () => { window.__ultimaActividad = Date.now(); }, { passive: true }));
      setInterval(() => { const b = document.querySelector('#b-salir'); if (b && Date.now() - window.__ultimaActividad > 30 * 60 * 1000) { window.__ultimaActividad = Date.now(); b.click(); } }, 60 * 1000);
    }
    $('#b-clave').onclick = cambiarClave;
    $('#b-menu').onclick = () => $('.menu').classList.toggle('abierto');
    // el menú se cierra al tocar cualquier cosa dentro de él (enlace o botón) y al tocar fuera (fondo oscuro)
    $('.menu').addEventListener('click', () => $('.menu').classList.remove('abierto'));
    if (!window.__menuCerrarAfuera) { window.__menuCerrarAfuera = true; document.addEventListener('click', (e) => { const m = document.querySelector('.menu'); if (m && m.classList.contains('abierto') && !e.target.closest('.menu') && !e.target.closest('#b-menu')) m.classList.remove('abierto'); }); }
    window.onhashchange = ir;
    pintarAvisoVersion();
    ir();
    avisarPendientes();
  }
  async function avisarPendientes() {
    if (!tiene('Planificar')) return;
    try {
      const p = (await DB.plan({ desde: L.sumarDias(hoy(), -14), hasta: hoy() })).filter((x) => x.estado === 'PLANIFICADO' && planificables().indexOf(x.sucursal) >= 0);
      const g = $('#globo-plan'); if (g && p.length) { g.textContent = p.length; g.classList.remove('oculto'); g.title = p.length + ' por confirmar asistencia'; }
    } catch (e) { /* sin aviso */ }
  }
  async function cambiarClave() {
    const r = await dialogo('Cambiar mi clave', '<label class="campo">Clave nueva<input name="a" type="password" minlength="8" required autocomplete="new-password"></label>' +
      '<label class="campo">Repetir clave nueva<input name="b" type="password" minlength="8" required autocomplete="new-password"></label><p class="nota">Mínimo 8 caracteres.</p>',
    { boton: 'Cambiar', validar: async (d) => { if (d.a !== d.b) return 'Las claves no coinciden.'; await DB.cambiarClave(d.a); } });
    if (r) mensaje('Clave cambiada.');
  }
  async function ir() {
    if (!$('#vista')) return;
    const id = (location.hash.replace(/^#\/?/, '') || 'tablero').split('?')[0];
    const sec = SECCIONES.find((s) => s.id === id && s.ve()) || SECCIONES[0];
    document.querySelectorAll('.menu a').forEach((a) => a.classList.toggle('activo', a.dataset.sec === sec.id));
    $('#tit-movil').textContent = sec.txt;
    const v = $('#vista'); v.innerHTML = '<div class="cargando">Cargando…</div>';
    try { await VISTAS[sec.id](v); } catch (e) { v.innerHTML = '<div class="zona"><div class="error">' + esc(e.message || e) + '</div></div>'; }
  }
  const cabecera = (titulo, sub, extra) => '<header class="cabecera"><div class="titulo"><h1>' + esc(titulo) + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (extra || '') + '</header>';
  const tarjeta = (t, cifra, sub, oscura) => '<div class="tarjeta' + (oscura ? ' oscura' : '') + '"><span>' + esc(t) + '</span><span class="cifra">' + cifra + '</span><small>' + (sub || '') + '</small></div>';

  // ================================================================== REGISTRO DEL DÍA
  async function vistaRegistro(v, editar) {
    const f = S.fecha, sucs = visibles(), q = L.quincenaDe(f);
    const [turnosQ, planes] = await Promise.all([DB.turnos({ desde: q.desde, hasta: q.hasta }), DB.plan({ desde: f, hasta: f })]);
    const filtro = (x) => S.suc === 'TODAS' ? sucs.indexOf(x.sucursal) >= 0 : x.sucursal === S.suc;
    const turnos = turnosQ.filter((t) => t.fecha === f && filtro(t));
    const plan = planes.filter(filtro);
    const planDe = new Map(plan.filter((p) => p.turno_id).map((p) => [p.turno_id, p]));
    const pend = plan.filter((p) => p.estado === 'PLANIFICADO'), noAsis = plan.filter((p) => p.estado === 'NO ASISTIÓ');
    const totalDia = turnos.reduce((s, t) => s + Number(t.total), 0), locDia = turnos.reduce((s, t) => s + Number(t.locomocion), 0);
    const totalQ = turnosQ.filter(filtro).reduce((s, t) => s + Number(t.total), 0);
    const puedeReg = tiene('Registrar') && escribibles().length > 0;
    const puedeEditarFecha = (fe) => tiene('EditarAnteriores') || fe >= hoy();
    const puedePlan = (p) => planificables().indexOf(p.sucursal) >= 0 && p.fecha <= hoy();

    const filas = [];
    for (const t of turnos) {
      const p = planDe.get(t.id);
      const acc = [];
      if (tiene('Modificar') && escribibles().indexOf(t.sucursal) >= 0 && puedeEditarFecha(t.fecha)) acc.push('<button class="btn chico" data-acc="editar" data-id="' + t.id + '">Editar</button>');
      if (tiene('Eliminar') && escribibles().indexOf(t.sucursal) >= 0 && puedeEditarFecha(t.fecha)) acc.push('<button class="btn chico peligro" data-acc="eliminar" data-id="' + t.id + '" aria-label="Eliminar turno de ' + esc(t.nombre) + '">Eliminar</button>');
      filas.push({ orden: t.entrada, html: '<tr' + (editar && editar.id === t.id ? ' class="sel"' : '') + '><td class="fuerte" data-t="Persona">' + esc(t.nombre) + (t.obs ? '<div class="nota">' + esc(t.obs) + '</div>' : '') + '</td><td class="gris" data-t="Sucursal">' + esc(t.sucursal) + (t.funcion ? '<div class="nota">' + esc(L.nombreFuncion(t.funcion)) + '</div>' : '') + '</td><td data-t="Horario">' + t.entrada + ' – ' + t.salida + '</td><td class="num" data-t="Horas">' + L.horasTxt(t.horas) + '</td>' +
        '<td class="num" data-t="Pago">' + pesoV(t.pago) + '</td><td class="num gris" data-t="Locom.">' + (Number(t.locomocion) ? pesoV(t.locomocion) : '—') + '</td><td class="num fuerte" data-t="Total">' + pesoV(t.total) + '</td>' +
        '<td data-t="Estado">' + (p ? est('Planificado · asistió', 'ok') : est('Registrado', 'ok')) + '</td><td data-t=""><div class="botones">' + acc.join('') + '</div></td></tr>' });
    }
    for (const p of pend.concat(noAsis)) {
      const acc = p.estado === 'PLANIFICADO' && puedePlan(p) ? '<button class="btn chico pri" data-acc="asistio" data-id="' + p.id + '">Asistió</button><button class="btn chico peligro" data-acc="noasistio" data-id="' + p.id + '">No asistió</button>' : '';
      filas.push({ orden: p.entrada, html: '<tr><td class="fuerte" data-t="Persona">' + esc(p.nombre) + (p.motivo ? '<div class="nota">' + esc(p.motivo) + '</div>' : '') + '</td><td class="gris" data-t="Sucursal">' + esc(p.sucursal) + (p.funcion ? '<div class="nota">' + esc(L.nombreFuncion(p.funcion)) + '</div>' : '') + '</td><td data-t="Horario">' + p.entrada + ' – ' + p.salida + '</td><td class="num" data-t="Horas">' + L.horasTxt(p.horas) + '</td>' +
        '<td class="num" data-t="Pago">' + pesoV(p.pago) + '</td><td class="num gris" data-t="Locom.">' + (Number(p.locomocion) ? pesoV(p.locomocion) : '—') + '</td><td class="num gris" data-t="Total">' + pesoV(p.total) + '</td>' +
        '<td data-t="Estado">' + (p.estado === 'PLANIFICADO' ? est(p.fecha > hoy() ? 'Planificado' : 'Planificado · por confirmar', 'info') : est('No asistió', 'mal')) + '</td><td data-t=""><div class="botones">' + acc + '</div></td></tr>' });
    }
    filas.sort((a, b) => a.orden.localeCompare(b.orden));
    const tabs = (sucs.length > 1 ? [['TODAS', 'Todas']] : []).concat(sucs.map((s) => [s, s]));
    const e = editar || {};
    const sucForm = e.sucursal || (S.suc !== 'TODAS' && escribibles().indexOf(S.suc) >= 0 ? S.suc : escribibles()[0]);

    v.innerHTML = cabecera('Registro del día', esc(L.fechaLarga(f)) + ' · ' + esc(L.quincenaTxt(q)),
      '<div class="botones"><button class="btn" data-acc="dia" data-d="-1" aria-label="Día anterior">‹</button><label class="campo"><span class="sr">Fecha</span><input type="date" id="r-fecha" value="' + f + '" max="' + L.sumarDias(hoy(), 60) + '"></label>' +
      '<button class="btn" data-acc="dia" data-d="1" aria-label="Día siguiente">›</button>' + (f !== hoy() ? '<button class="btn" data-acc="hoy">Hoy</button>' : '') + '</div>' +
      (puedeReg ? '<button class="btn ama solo-movil" data-acc="ir-form">Registrar turno</button>' : '')) +
      (tabs.length > 1 ? '<div class="zona"><div class="pestanas" role="tablist" aria-label="Sucursal">' + tabs.map(([k, t]) => '<button type="button" role="tab" data-acc="suc" data-s="' + k + '" aria-selected="' + (S.suc === k) + '">' + esc(t) + '</button>').join('') + '</div></div>' : '') +
      '<section class="tarjetas" aria-label="Resumen">' +
      tarjeta('Turnos del día', String(turnos.length), turnos.length + ' registrados' + (plan.length ? ' · ' + plan.length + ' planificados' : '')) +
      tarjeta('Total del día', pesoV(totalDia), locDia && montos() ? 'incluye ' + L.peso(locDia) + ' de locomoción' : '') +
      tarjeta('Por confirmar asistencia', '<span style="color:' + (pend.length ? '#A35A00' : 'inherit') + '">' + pend.length + '</span>', pend.length ? 'planificados para este día' : 'nada pendiente') +
      tarjeta('Quincena ' + L.quincenaTxt(q, true), pesoV(totalQ), turnosQ.filter(filtro).length + (turnosQ.filter(filtro).length === 1 ? ' turno registrado' : ' turnos registrados'), true) + '</section>' +
      '<section class="rejilla"><div class="caja ancho2"><div class="caja-tit"><h2>Turnos · ' + esc(S.suc === 'TODAS' ? 'todas las sucursales' : S.suc) + '</h2>' +
      (tiene('Exportar') ? '<button class="btn chico" data-acc="exportar">Descargar día (Excel)</button>' : '') + '</div>' +
      (filas.length ? '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Persona</th><th>Sucursal</th><th>Horario</th><th class="num">Horas</th><th class="num">Pago</th><th class="num">Locom.</th><th class="num">Total</th><th>Estado</th><th><span class="sr">Acciones</span></th></tr></thead><tbody>' +
        filas.map((x) => x.html).join('') + '</tbody></table></div>' : '<div class="vacio">No hay turnos ' + (f === hoy() ? 'hoy' : 'este día') + '.</div>') + '</div>' +
      (puedeReg ? '<form class="caja" id="f-turno" autocomplete="off"><div class="caja-tit"><h2>' + (e.id ? 'Modificar turno N°' + e.id : 'Registrar turno') + '</h2>' + (e.id ? '<button type="button" class="btn chico" data-acc="nuevo">Nuevo</button>' : '') + '</div>' +
        (escribibles().length > 1 ? '<label class="campo">Sucursal<select name="sucursal">' + opciones(escribibles(), sucForm) + '</select></label>' : '<input type="hidden" name="sucursal" value="' + esc(sucForm) + '">') +
        '<label class="campo">Persona (nombre o RUT)<input name="nombre" required value="' + esc(e.nombre || '') + '" autocomplete="off"></label><div class="sugerencias oculto" id="sug"></div><div id="aviso-plan"></div>' +
        '<label class="campo">Función<select name="funcion" required><option value="">Elegir…</option>' + opciones(L.FUNCIONES, e.funcion || '') + '</select></label>' +
        '<div class="campos2"><label class="campo">Entrada<input name="entrada" type="time" required value="' + esc(e.entrada || '09:00') + '"></label><label class="campo">Salida<input name="salida" type="time" required value="' + esc(e.salida || '15:00') + '"></label>' +
        '<label class="campo">Colación (min)<input name="colacion" type="number" min="0" step="5" value="' + esc(e.colacion || 0) + '"></label><label class="campo">Pago del turno<input name="pago" inputmode="numeric" required value="' + esc(e.pago != null ? e.pago : '') + '"></label></div>' +
        '<label class="campo">Locomoción (opcional)<input name="locomocion" inputmode="numeric" value="' + esc(Number(e.locomocion) ? e.locomocion : '') + '" placeholder="0"></label>' +
        '<label class="campo">Observación<input name="obs" value="' + esc(e.obs || '') + '" placeholder="Opcional"></label>' +
        '<div class="total-linea"><span id="t-horas">—</span><b id="t-total">—</b></div><input type="hidden" name="id" value="' + esc(e.id || '') + '">' +
        '<button class="btn ama" type="submit">' + (e.id ? 'Guardar cambios' : 'Guardar turno') + '</button>' +
        (f < hoy() && !tiene('EditarAnteriores') ? '<p class="nota">Ojo: registras en un día anterior; después no podrás modificarlo.</p>' : '') + '</form>' : '') + '</section>';

    $('#r-fecha', v).onchange = (ev) => { if (ev.target.value) { S.fecha = ev.target.value; vistaRegistro(v); } };
    v.onclick = async (ev) => {
      const b = ev.target.closest('[data-acc]'); if (!b) return;
      const a = b.dataset.acc;
      if (a === 'dia') { S.fecha = L.sumarDias(S.fecha, Number(b.dataset.d)); return vistaRegistro(v); }
      if (a === 'hoy') { S.fecha = hoy(); return vistaRegistro(v); }
      if (a === 'suc') { S.suc = b.dataset.s; return vistaRegistro(v); }
      if (a === 'nuevo') return vistaRegistro(v);
      if (a === 'ir-form') { const fr = $('#f-turno', v); fr.scrollIntoView({ behavior: 'smooth' }); fr.nombre.focus({ preventScroll: true }); return; }
      if (a === 'editar') return vistaRegistro(v, turnos.find((t) => String(t.id) === b.dataset.id));
      if (a === 'eliminar') {
        const t = turnos.find((x) => String(x.id) === b.dataset.id);
        if (!(await confirmar('Eliminar turno', '¿Eliminar el turno de ' + t.nombre + ' (' + t.sucursal + ', ' + L.fechaTxt(t.fecha) + ', ' + t.entrada + '–' + t.salida + ')?\nQueda anotado en el historial.', 'Eliminar', true))) return;
        try { await DB.eliminarTurno(t.id); mensaje('Turno eliminado.'); vistaRegistro(v); } catch (e2) { falla(e2); }
      }
      if (a === 'asistio') { const p = plan.find((x) => String(x.id) === b.dataset.id); if (await confirmarAsistencia(p, turnosQ)) vistaRegistro(v); }
      if (a === 'noasistio') { const p = plan.find((x) => String(x.id) === b.dataset.id); if (await marcarNoAsistio(p)) vistaRegistro(v); }
      if (a === 'exportar') descargarExcel('PartTime_' + f + '.csv', [['N°', 'Fecha', 'Sucursal', 'Función', 'Nombre', 'RUT', 'Entrada', 'Salida', 'Colación', 'Horas', 'Pago', 'Locomoción', 'Total', 'Observación', 'Registrado por']]
        .concat(turnos.map((t) => [t.id, L.fechaTxt(t.fecha), t.sucursal, L.nombreFuncion(t.funcion), t.nombre, t.rut, t.entrada, t.salida, t.colacion, L.horasTxt(t.horas), montos() ? t.pago : '', montos() ? t.locomocion : '', montos() ? t.total : '', t.obs, t.creado_por])));
    };

    const form = $('#f-turno', v);
    if (!form) return;
    const recalcular = () => {
      const h = L.calcHoras(form.entrada.value, form.salida.value, form.colacion.value);
      $('#t-horas', v).textContent = h == null ? '—' : L.horasTxt(h) + ' h · total del turno';
      $('#t-total', v).textContent = L.peso(L.num(form.pago.value) + L.num(form.locomocion.value));
    };
    const avisoPlan = () => {
      const n = L.normNombre(form.nombre.value), p = pend.find((x) => L.normNombre(x.nombre) === n && x.sucursal === form.sucursal.value);
      $('#aviso-plan', v).innerHTML = p && !e.id ? '<div class="ayuda" style="background:#EAF1FA;color:var(--azul)"><b>Estaba planificada para este día</b> (' + esc(p.entrada) + '–' + esc(p.salida) + ', ' + pesoV(p.total) + '). Al guardar se confirma su asistencia.</div>' : '';
      if (p && !e.id && !form.pago.value) { form.entrada.value = p.entrada; form.salida.value = p.salida; form.pago.value = p.pago; form.locomocion.value = Number(p.locomocion) || ''; recalcular(); }
    };
    campoPersona(form.nombre, $('#sug', v), () => { avisoPlan(); form.entrada.focus(); });
    form.addEventListener('input', recalcular);
    form.nombre.addEventListener('change', avisoPlan);
    form.sucursal && form.sucursal.addEventListener && form.sucursal.addEventListener('change', avisoPlan);
    recalcular();
    if (!e.id) form.nombre.focus();
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const per = nombreOficial(form.nombre.value);
      const t = { id: form.id.value ? Number(form.id.value) : null, fecha: f, sucursal: form.sucursal.value, nombre: per.nombre, rut: per.rut || (e.rut || ''), funcion: form.funcion.value,
        entrada: form.entrada.value, salida: form.salida.value, colacion: L.num(form.colacion.value), pago: L.num(form.pago.value), locomocion: L.num(form.locomocion.value), obs: form.obs.value.trim() };
      if (!t.nombre) return mensaje('Escribe el nombre de la persona.', true);
      // feriados irrenunciables: no se registran turnos (la base también lo impide)
      const bloq = (await DB.feriados().catch(() => [])).find((x) => x.fecha === t.fecha && x.bloqueado);
      if (bloq) return mensaje('No se registran turnos el ' + L.fechaLarga(t.fecha) + ': ' + bloq.nombre + ' (feriado irrenunciable).', true);
      if (L.calcHoras(t.entrada, t.salida, t.colacion) === 0) return mensaje('Revisa el horario: el turno queda en 0 horas.', true);
      if (!t.pago && !(await confirmar('Pago en cero', 'El pago del turno está en $0. ¿Guardar igual?'))) return;
      const choque = await choqueHorario(t.fecha, t.nombre, t.rut, t.entrada, t.salida, { turno: t.id, sucursal: t.sucursal });
      if (choque) return mensaje(choque, true);
      const repetido = turnos.find((x) => x.id !== t.id && L.normNombre(x.nombre) === L.normNombre(t.nombre) && x.sucursal === t.sucursal);
      if (repetido && !(await confirmar('Ya tiene un turno', t.nombre + ' ya tiene un turno este día en ' + t.sucursal + ' (' + repetido.entrada + '–' + repetido.salida + '). ¿Agregar otro?'))) return;
      const btn = form.querySelector('[type=submit]'); btn.disabled = true;
      try {
        const p = !t.id && pend.find((x) => L.normNombre(x.nombre) === L.normNombre(t.nombre) && x.sucursal === t.sucursal);
        if (p && p.fecha <= hoy() && planificables().indexOf(p.sucursal) >= 0) { await DB.confirmarPlan(p.id, t); mensaje('Turno guardado y asistencia confirmada.'); }
        else { await DB.guardarTurno(t); mensaje(t.id ? 'Cambios guardados.' : 'Turno guardado.'); }
        if (!L.buscarPersona(S.personas, t.nombre)) S.personas.push({ id: 'n' + Date.now(), nombre: t.nombre, rut: t.rut, activo: true, variantes: '' });
        vistaRegistro(v);
      } catch (e2) { falla(e2); btn.disabled = false; }
    });
  }

  async function confirmarAsistencia(p, turnosConocidos) {
    let turnos = turnosConocidos;
    if (!turnos) turnos = await DB.turnos({ desde: p.fecha, hasta: p.fecha, sucursal: p.sucursal });
    const ya = turnos.find((t) => t.fecha === p.fecha && t.sucursal === p.sucursal && L.normNombre(t.nombre) === L.normNombre(p.nombre));
    const r = await dialogo('Confirmar asistencia', '<p class="nota" style="margin:0"><b>' + esc(p.nombre) + '</b> · ' + esc(p.sucursal) + ' · ' + L.fechaTxt(p.fecha) + '</p>' +
      (ya ? '<label class="check"><input type="checkbox" name="enlazar" checked> Ya tiene el turno N°' + esc(ya.id) + ' registrado (' + esc(ya.entrada) + '–' + esc(ya.salida) + '): usar ese, no crear otro</label>' : '') +
      '<div class="campos2"><label class="campo">Entrada<input name="entrada" type="time" required value="' + esc(p.entrada) + '"></label><label class="campo">Salida<input name="salida" type="time" required value="' + esc(p.salida) + '"></label>' +
      '<label class="campo">Colación (min)<input name="colacion" type="number" min="0" step="5" value="' + Number(p.colacion || 0) + '"></label><label class="campo">Pago<input name="pago" inputmode="numeric" value="' + Number(p.pago) + '"></label></div>' +
      '<label class="campo">Locomoción<input name="locomocion" inputmode="numeric" value="' + (Number(p.locomocion) || '') + '"></label><label class="campo">Observación<input name="obs" value="' + esc(p.obs || '') + '"></label>',
    { boton: 'Asistió', validar: (d) => DB.confirmarPlan(p.id, { entrada: d.entrada, salida: d.salida, colacion: L.num(d.colacion), pago: L.num(d.pago), locomocion: L.num(d.locomocion), obs: d.obs }, d.enlazar && ya ? ya.id : null).then(() => null) });
    if (r) mensaje('Asistencia confirmada: ' + p.nombre + '.');
    return !!r;
  }
  async function marcarNoAsistio(p) {
    const r = await dialogo('No asistió', '<p class="nota" style="margin:0"><b>' + esc(p.nombre) + '</b> · ' + esc(p.sucursal) + ' · ' + L.fechaTxt(p.fecha) + '</p><label class="campo">Motivo (opcional)<input name="motivo" placeholder="Ej. avisó enfermo"></label>',
      { boton: 'Marcar no asistió', peligro: true, validar: (d) => DB.inasistencia(p.id, d.motivo).then(() => null) });
    if (r) mensaje('Anotado: ' + p.nombre + ' no asistió.');
    return !!r;
  }

  // ================================================================== PLANIFICADOR
  async function vistaPlanificador(v) {
    const sucs = visibles();
    if (sucs.indexOf(S.planSuc) < 0) S.planSuc = sucs[0];
    const suc = S.planSuc, desde = L.sumarDias(hoy(), -14), hasta = L.sumarDias(hoy(), 120);
    const [dias, planes] = await Promise.all([DB.dias({ desde, hasta }), DB.plan({ desde, hasta, sucursal: suc })]);
    const activos = dias.filter((d) => d.activo !== false && (Number((d.dotacion || {})[suc]) > 0 || planes.some((p) => p.fecha === d.fecha)));
    if (!S.planDia || !activos.some((d) => d.fecha === S.planDia)) S.planDia = (activos.find((d) => d.fecha >= hoy()) || activos[activos.length - 1] || {}).fecha || null;
    const puede = planificables().indexOf(suc) >= 0;
    const dia = activos.find((d) => d.fecha === S.planDia);
    const delDia = dia ? planes.filter((p) => p.fecha === dia.fecha) : [];
    const cob = dia ? L.cobertura(dia, planes, suc) : null;

    const lista = activos.map((d) => {
      const c = L.cobertura(d, planes, suc), pend = planes.filter((p) => p.fecha === d.fecha && p.estado === 'PLANIFICADO').length;
      const tipo = d.fecha < hoy() ? (pend ? 'aviso' : 'neu') : (c.asign >= c.pedida ? 'ok' : c.asign === 0 ? 'mal' : 'aviso');
      return '<button type="button" class="dia-btn" data-acc="dia" data-f="' + d.fecha + '" aria-pressed="' + (d.fecha === S.planDia) + '"><span><b>' + esc(L.diaSemana(d.fecha)) + ' ' + L.fechaTxt(d.fecha) + '</b><small>' + esc(d.nombre || '') + (d.fecha < hoy() && pend ? ' · ' + pend + ' por confirmar' : '') + '</small></span>' + est(c.asign + ' de ' + c.pedida, tipo) + '</button>';
    }).join('');

    // activos arriba; quitados (cancelados) al final, bajo los libres
    const filaPlan = (p) => {
      const tipo = { 'PLANIFICADO': p.fecha <= hoy() ? 'aviso' : 'info', 'ASISTIÓ': 'ok', 'NO ASISTIÓ': 'mal', 'CANCELADO': 'neu' }[p.estado];
      const txt = p.estado === 'PLANIFICADO' ? (p.fecha <= hoy() ? 'Por confirmar' : 'Asignado') : p.estado === 'ASISTIÓ' ? 'Asistió · turno N°' + p.turno_id : p.estado === 'NO ASISTIÓ' ? 'No asistió' : 'Cancelado';
      const acc = [];
      if (puede && p.estado === 'PLANIFICADO') {
        if (p.fecha <= hoy()) acc.push('<button class="btn chico pri" data-acc="asistio" data-id="' + p.id + '">Asistió</button><button class="btn chico peligro" data-acc="noasistio" data-id="' + p.id + '">No asistió</button>');
        if (p.fecha >= hoy()) acc.push('<button class="btn chico" data-acc="editar" data-id="' + p.id + '">Editar</button><button class="btn chico peligro" data-acc="cancelar" data-id="' + p.id + '">Quitar</button>');
      }
      // el admin puede quitar una planificación ya confirmada (p. ej. si la persona no llegó o fue reemplazada)
      if (puede && p.estado === 'ASISTIÓ' && S.perfil.admin) acc.push('<button class="btn chico peligro" data-acc="cancelar" data-id="' + p.id + '">Quitar</button>');
      return '<tr><td class="fuerte" data-t="Persona">' + esc(p.nombre) + (p.motivo ? '<div class="nota">' + esc(p.motivo) + '</div>' : '') + '</td><td data-t="Horario">' + p.entrada + ' – ' + p.salida + '</td><td class="num" data-t="Pago">' + pesoV(p.total) + '</td><td data-t="Estado">' + est(txt, tipo) + '</td><td data-t="">' + '<div class="botones">' + acc.join('') + '</div></td></tr>';
    };
    const filas = delDia.filter((p) => p.estado !== 'CANCELADO').map(filaPlan).join('');
    const filasCanc = delDia.filter((p) => p.estado === 'CANCELADO').map(filaPlan).join('');
    const libres = cob ? Math.max(cob.pedida - delDia.filter((p) => p.estado !== 'CANCELADO').length, 0) : 0;
    const filasLibres = Array.from({ length: libres }, () => '<tr><td class="gris" data-t="Persona">Sin asignar</td><td class="gris" data-t="Horario">—</td><td class="num gris" data-t="Pago">—</td><td data-t="Estado">' + est('Libre', 'neu') + '</td><td></td></tr>').join('');
    const pct = cob && cob.pedida ? Math.min(100, Math.round(100 * cob.asign / cob.pedida)) : 0;

    v.innerHTML = cabecera('Planificador · ' + suc, 'La oficina define los días y la dotación. ' + (puede ? 'Tú asignas a las personas y confirmas si asistieron.' : 'Vista de consulta.'),
      sucs.length > 1 ? '<label class="campo">Sucursal<select id="p-suc">' + opciones(sucs, suc) + '</select></label>' : '') +
      '<section class="rejilla"><div class="caja"><h2>Días planificados</h2>' + (lista || '<div class="vacio">La oficina aún no define días' + (tiene('DiasPlan') ? '. <a href="#/dias">Definir días</a>' : '') + '.</div>') +
      '<div class="ayuda"><b style="color:var(--azul)">Cómo se usa:</b> desde hoy hacia adelante se asigna. Desde el mismo día hacia atrás se confirma “Asistió” o “No asistió”; al confirmar se crea el turno solo.</div></div>' +
      (dia ? '<div class="caja ancho2"><div class="caja-tit"><div style="flex:1"><h2 style="font-size:18px">' + esc(L.fechaLarga(dia.fecha)) + '</h2><p class="nota">' + esc(dia.nombre || '') + ' · dotación pedida: ' + cob.pedida + ' personas</p></div>' +
        est(cob.asign + ' de ' + cob.pedida + ' cubiertos', cob.asign >= cob.pedida ? 'ok' : 'aviso') +
        (puede && dia.fecha <= hoy() && delDia.filter((p) => p.estado === 'PLANIFICADO').length > 1 ? '<button class="btn chico pri" data-acc="todos">Asistieron todos</button>' : '') + '</div>' +
        '<div class="progreso"><div style="width:' + pct + '%;background:' + (cob.asign >= cob.pedida ? '#1F7A4A' : '#D99A00') + '"></div></div>' +
        '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Persona</th><th>Horario</th><th class="num">Pago</th><th>Estado</th><th><span class="sr">Acciones</span></th></tr></thead><tbody>' + filas + filasLibres + filasCanc + '</tbody></table></div>' +
        (puede && (dia.fecha >= hoy() || S.perfil.admin) ? '<form id="f-plan" class="campos-auto ayuda" autocomplete="off"><label class="campo" style="grid-column:1/-1">Asignar persona<input name="nombre" required placeholder="Nombre o RUT"></label><div class="sugerencias oculto" id="sug" style="grid-column:1/-1"></div>' +
          '<label class="campo">Función<select name="funcion" required><option value="">Elegir…</option>' + opciones(L.FUNCIONES, '') + '</select></label>' +
          '<label class="campo">Entrada<input name="entrada" type="time" required value="09:00"></label><label class="campo">Salida<input name="salida" type="time" required value="15:00"></label>' +
          '<label class="campo">Pago<input name="pago" inputmode="numeric" required></label><label class="campo">Locomoción<input name="locomocion" inputmode="numeric" placeholder="0"></label>' +
          '<label class="campo" style="grid-column:1/-1">Observación<input name="obs" placeholder="Opcional"></label><button class="btn ama" type="submit">Asignar</button></form>' : '') + '</div>' : '') + '</section>';

    const s = $('#p-suc', v); if (s) s.onchange = () => { S.planSuc = s.value; S.planDia = null; vistaPlanificador(v); };
    v.onclick = async (ev) => {
      const b = ev.target.closest('[data-acc]'); if (!b) return;
      const p = planes.find((x) => String(x.id) === b.dataset.id);
      if (b.dataset.acc === 'dia') { S.planDia = b.dataset.f; return vistaPlanificador(v); }
      if (b.dataset.acc === 'todos') {
        const pend = delDia.filter((x) => x.estado === 'PLANIFICADO');
        if (!(await confirmar('Asistieron todos', 'Se confirmará la asistencia de ' + pend.length + ' personas con el horario y pago planificados:\n' + pend.map((x) => '· ' + x.nombre + ' ' + x.entrada + '–' + x.salida).join('\n'), 'Confirmar todos'))) return;
        let n = 0;
        try {
          const ya = await DB.turnos({ desde: dia.fecha, hasta: dia.fecha, sucursal: suc });
          for (const x of pend) {
            const t = ya.find((y) => L.normNombre(y.nombre) === L.normNombre(x.nombre) && !planes.some((z) => z.turno_id === y.id));
            await DB.confirmarPlan(x.id, x, t ? t.id : null); n++;
          }
          mensaje(n + ' asistencias confirmadas.');
        } catch (e) { falla(e); }
        return vistaPlanificador(v);
      }
      if (b.dataset.acc === 'asistio' && await confirmarAsistencia(p)) return vistaPlanificador(v);
      if (b.dataset.acc === 'noasistio' && await marcarNoAsistio(p)) return vistaPlanificador(v);
      if (b.dataset.acc === 'cancelar' && await confirmar('Quitar asignación', '¿Quitar a ' + p.nombre + ' del ' + L.fechaTxt(p.fecha) + '?', 'Quitar', true)) {
        try { await DB.cancelarPlan(p.id, 'Quitado por ' + S.perfil.usuario); mensaje('Asignación quitada.'); vistaPlanificador(v); } catch (e) { falla(e); }
      }
      if (b.dataset.acc === 'editar') {
        const r = await dialogo('Editar asignación', '<p class="nota" style="margin:0"><b>' + esc(p.nombre) + '</b> · ' + L.fechaTxt(p.fecha) + '</p><label class="campo">Función<select name="funcion"><option value="">Sin definir</option>' + opciones(L.FUNCIONES, p.funcion || '') + '</select></label><div class="campos2"><label class="campo">Entrada<input name="entrada" type="time" value="' + p.entrada + '"></label><label class="campo">Salida<input name="salida" type="time" value="' + p.salida + '"></label>' +
          '<label class="campo">Pago<input name="pago" inputmode="numeric" value="' + Number(p.pago) + '"></label><label class="campo">Locomoción<input name="locomocion" inputmode="numeric" value="' + (Number(p.locomocion) || '') + '"></label></div><label class="campo">Observación<input name="obs" value="' + esc(p.obs) + '"></label>',
        { boton: 'Guardar', validar: (d) => DB.guardarPlan(Object.assign({}, p, { funcion: d.funcion, entrada: d.entrada, salida: d.salida, pago: L.num(d.pago), locomocion: L.num(d.locomocion), obs: d.obs })).then(() => null) });
        if (r) { mensaje('Asignación actualizada.'); vistaPlanificador(v); }
      }
    };
    const f = $('#f-plan', v);
    if (f) {
      campoPersona(f.nombre, $('#sug', v), () => f.entrada.focus());
      f.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const per = nombreOficial(f.nombre.value);
        const choqueP = await choqueHorario(dia.fecha, per.nombre, per.rut, f.entrada.value, f.salida.value, {});
        if (choqueP) return mensaje(choqueP, true);
        if (delDia.some((p) => p.estado !== 'CANCELADO' && L.normNombre(p.nombre) === L.normNombre(per.nombre)) && !(await confirmar('Ya está asignada', per.nombre + ' ya está asignada este día. ¿Asignarla otra vez?'))) return;
        try {
          await DB.guardarPlan({ fecha: dia.fecha, sucursal: suc, nombre: per.nombre, rut: per.rut, funcion: f.funcion.value, entrada: f.entrada.value, salida: f.salida.value, pago: L.num(f.pago.value), locomocion: L.num(f.locomocion.value), obs: f.obs.value.trim() });
          mensaje(per.nombre + ' asignada al ' + L.fechaTxt(dia.fecha) + '.'); vistaPlanificador(v);
        } catch (e) { falla(e); }
      });
    }
  }

  // ================================================================== DÍAS A PLANIFICAR (oficina)
  async function vistaDias(v) {
    const desde = L.sumarDias(hoy(), -30);
    const [dias, feriados, planes] = await Promise.all([DB.dias({ desde }), DB.feriados().catch(() => []), DB.plan({ desde })]);
    const filas = dias.map((d) => '<tr data-f="' + d.fecha + '"><td class="fuerte" data-t="Fecha">' + esc(L.diaSemana(d.fecha)) + ' ' + L.fechaTxt(d.fecha) + '</td><td data-t="Nombre"><input aria-label="Nombre del día" name="nombre" value="' + esc(d.nombre) + '" style="min-height:36px;border:1px solid var(--borde2);border-radius:8px;padding:0 8px;width:100%"></td>' +
      L.SUCURSALES.map((s) => { const c = L.cobertura(d, planes, s); return '<td class="num" data-t="' + s + '"><input aria-label="Dotación ' + s + '" name="' + s + '" type="number" min="0" value="' + Number((d.dotacion || {})[s] || 0) + '" style="width:64px;min-height:36px;border:1px solid var(--borde2);border-radius:8px;padding:0 6px"><div class="nota">' + c.asign + ' asignados</div></td>'; }).join('') +
      '<td data-t="Activo"><input type="checkbox" name="activo" aria-label="Activo"' + (d.activo !== false ? ' checked' : '') + '></td><td data-t=""><div class="botones"><button class="btn chico pri" data-acc="guardar">Guardar</button><button class="btn chico peligro" data-acc="borrar">Quitar</button></div></td></tr>').join('');
    v.innerHTML = cabecera('Días a planificar', 'Defines qué días se planifican (domingos, feriados) y cuántas personas necesita cada sucursal.',
      '<div class="botones"><button class="btn" data-acc="sugerir">Sugerir domingos y feriados</button></div>') +
      '<section class="rejilla"><div class="caja ancho2"><div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Fecha</th><th>Nombre</th>' + L.SUCURSALES.map((s) => '<th class="num">' + s + '</th>').join('') + '<th>Activo</th><th></th></tr></thead><tbody>' +
      (filas || '<tr><td colspan="7" class="vacio">Aún no hay días. Agrega uno o usa “Sugerir”.</td></tr>') + '</tbody></table></div></div>' +
      '<form class="caja" id="f-dia"><h2>Agregar día</h2><label class="campo">Fecha<input type="date" name="fecha" required min="' + hoy() + '"></label><label class="campo">Nombre<input name="nombre" placeholder="Ej. Domingo, Fiestas Patrias"></label>' +
      '<div class="campos2">' + L.SUCURSALES.map((s) => '<label class="campo">' + s + '<input type="number" min="0" name="' + s + '" value="2"></label>').join('') + '</div><button class="btn ama" type="submit">Agregar</button></form></section>';
    const f = $('#f-dia', v);
    f.fecha.addEventListener('change', () => { if (f.fecha.value && !f.nombre.value) { const fe = feriados.find((x) => x.fecha === f.fecha.value); f.nombre.value = fe ? fe.nombre : L.diaSemana(f.fecha.value).replace(/^./, (c) => c.toUpperCase()); } });
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (dias.some((d) => d.fecha === f.fecha.value)) return mensaje('Ese día ya está en la lista.', true);
      const dot = {}; L.SUCURSALES.forEach((s) => { dot[s] = Number(f[s].value || 0); });
      try { await DB.guardarDia({ fecha: f.fecha.value, nombre: f.nombre.value.trim(), dotacion: dot, activo: true }); mensaje('Día agregado.'); vistaDias(v); } catch (e) { falla(e); }
    });
    v.onclick = async (ev) => {
      const b = ev.target.closest('[data-acc]'); if (!b) return;
      if (b.dataset.acc === 'sugerir') {
        const ya = new Set(dias.map((d) => d.fecha)), sug = [];
        for (let i = 0; i <= 60; i++) {
          const fe = L.sumarDias(hoy(), i), fer = feriados.find((x) => x.fecha === fe);
          if (ya.has(fe) || (fer && fer.abierto === false)) continue;
          if (fer || L.aFecha(fe).getDay() === 0) sug.push([fe, fer ? fer.nombre : 'Domingo']);
        }
        if (!sug.length) return mensaje('No hay domingos ni feriados nuevos en los próximos 60 días.');
        const r = await dialogo('Sugerir días', '<p class="nota" style="margin:0">Domingos y feriados de los próximos 60 días que aún no están:</p><div style="max-height:260px;overflow:auto">' +
          sug.map(([fe, n], i) => '<label class="check"><input type="checkbox" data-multi="1" name="s' + i + '" checked> ' + esc(L.diaSemana(fe)) + ' ' + L.fechaTxt(fe) + ' · ' + esc(n) + '</label>').join('') + '</div>' +
          '<div class="campos2">' + L.SUCURSALES.map((s) => '<label class="campo">Dotación ' + s + '<input type="number" min="0" name="' + s + '" value="2"></label>').join('') + '</div>', { boton: 'Agregar seleccionados' });
        if (!r) return;
        const dot = {}; L.SUCURSALES.forEach((s) => { dot[s] = Number(r[s] || 0); });
        try { for (let i = 0; i < sug.length; i++) if (r['s' + i]) await DB.guardarDia({ fecha: sug[i][0], nombre: sug[i][1], dotacion: dot, activo: true }); mensaje('Días agregados.'); vistaDias(v); } catch (e) { falla(e); }
        return;
      }
      const tr = b.closest('tr'), fe = tr.dataset.f, d = dias.find((x) => x.fecha === fe);
      if (b.dataset.acc === 'guardar') {
        const dot = {}; L.SUCURSALES.forEach((s) => { dot[s] = Number($('[name="' + s + '"]', tr).value || 0); });
        try { await DB.guardarDia({ fecha: fe, nombre: $('[name=nombre]', tr).value.trim(), dotacion: dot, activo: $('[name=activo]', tr).checked, obs: d.obs }); mensaje('Día guardado.'); } catch (e) { falla(e); }
      }
      if (b.dataset.acc === 'borrar') {
        const n = planes.filter((p) => p.fecha === fe && p.estado !== 'CANCELADO').length;
        if (!(await confirmar('Quitar día', '¿Quitar el ' + L.fechaTxt(fe) + ' de los días a planificar?' + (n ? '\nYa tiene ' + n + ' personas asignadas: mejor desmárcalo como inactivo.' : ''), 'Quitar', true))) return;
        try { await DB.eliminarDia(fe); vistaDias(v); } catch (e) { falla(e); }
      }
    };
  }

  // ================================================================== PAGOS QUINCENALES
  const ESTADO_PAGO = { 'PENDIENTE': 'neu', 'PARCIAL': 'aviso', 'PAGADO': 'ok', 'PAGADO DE MÁS': 'mal' };
  // ----- pagos: datos para transferir y comprobante de pago (imprimible como PDF)
  async function copiarTransferencia(sel, per, q) {
    const texto = [sel.nombre, per && per.banco ? 'Banco: ' + per.banco : '', per && per.tipo_cuenta ? 'Tipo: ' + per.tipo_cuenta : '',
      per && per.cuenta ? 'Cuenta: ' + per.cuenta : '', per && per.rut ? 'RUT: ' + per.rut : '', 'Monto a pagar: ' + L.peso(Math.max(sel.saldo, 0)), L.quincenaTxt(q)].filter(Boolean).join('\n');
    try { await navigator.clipboard.writeText(texto); mensaje('Datos copiados. Pégalos en la transferencia.'); }
    catch (e) { window.prompt('Copia estos datos:', texto); }
  }
  const ptNum = (n) => 'PT-' + String(n).padStart(6, '0');
  // comprobante de pago en PDF (descarga directa; jsPDF desde cdnjs)
  function descargarComprobantePdf(a, sel, per, q, numero) {
    if (!window.jspdf) return mensaje('No se pudo cargar el generador de PDF. Revisa la conexión e intenta de nuevo.', true);
    const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    const x = 20; let y = 25;
    const fila = (k, v) => { doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(k, x, y); doc.setFont('helvetica', 'normal'); doc.text(String(v), x + 62, y); y += 8; };
    doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(18, 53, 91); doc.text('Duck Market - Comprobante de pago', x, y); y += 7;
    doc.setFontSize(10); doc.setTextColor(0, 0, 0); doc.setFont('helvetica', 'normal'); doc.text('Part-Time - ' + (numero ? ptNum(numero) : 'pago N° ' + a.id), x, y); y += 4;
    doc.setDrawColor(18, 53, 91); doc.setLineWidth(0.8); doc.line(x, y, 190, y); y += 10;
    fila('Persona', sel.nombre);
    fila('RUT', (per && per.rut) || '-');
    fila('Banco / cuenta', per && per.banco ? (per.banco + ' ' + (per.tipo_cuenta || '') + ' ' + (per.cuenta || '')).trim() : '-');
    fila('Quincena', L.quincenaTxt(q));
    fila('Sucursales', sel.sucursales);
    fila('Total de la quincena', L.peso(sel.total));
    fila('Pagado antes de este pago', L.peso(sel.pagado - a.monto));
    fila('Monto de este pago', L.peso(a.monto));
    fila('Fecha de pago', a.fecha_pago ? L.fechaTxt(a.fecha_pago) : '-');
    fila('Medio / observación', (a.obs || '-') + (a.comprobante ? ' - MP ' + a.comprobante : ''));
    fila('Saldo que queda', L.peso(Math.max(sel.saldo, 0)));
    y += 28;
    doc.setLineWidth(0.3); doc.setDrawColor(120, 120, 120);
    doc.line(x, y, x + 70, y); doc.line(120, y, 190, y); y += 5;
    doc.setFontSize(9); doc.text('Recibí conforme: ' + sel.nombre, x, y); doc.text('Autorizado por', 120, y);
    doc.save((numero ? 'Comprobante_' + ptNum(numero) : 'Pago_' + a.id) + '_' + sel.nombre.replace(/\s+/g, '_') + '.pdf');
  }
  function abrirComprobante(a, sel, per, q) {
    const f = (d) => d ? L.fechaTxt(d) : '—';
    const html = '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Comprobante de pago N° ' + a.id + '</title><style>body{font-family:Arial,sans-serif;color:#111;margin:32px;max-width:720px}h1{color:#12355B;font-size:20px;margin:0 0 4px}.enc{border-bottom:3px solid #12355B;padding-bottom:10px;margin-bottom:18px}table{width:100%;border-collapse:collapse;font-size:14px}th,td{border-bottom:1px solid #ddd;padding:9px 8px;text-align:left}th{width:42%;background:#f4f6f9}.firmas{display:flex;justify-content:space-between;gap:40px;margin-top:70px;font-size:13px}.firmas div{flex:1;text-align:center}.firmas span{display:block;border-top:1px solid #111;margin-bottom:6px}</style></head><body>' +
      '<div class="enc"><h1>Duck Market · Comprobante de pago</h1><div>Part-Time · N° ' + a.id + '</div></div>' +
      '<table><tr><th>Persona</th><td>' + esc(sel.nombre) + '</td></tr><tr><th>RUT</th><td>' + esc((per && per.rut) || '—') + '</td></tr>' +
      '<tr><th>Quincena</th><td>' + esc(L.quincenaTxt(q)) + '</td></tr><tr><th>Sucursales</th><td>' + esc(sel.sucursales) + '</td></tr>' +
      '<tr><th>Total de la quincena</th><td>' + L.peso(sel.total) + '</td></tr><tr><th>Pagado antes de este pago</th><td>' + L.peso(sel.pagado - a.monto) + '</td></tr>' +
      '<tr><th>Monto de este pago</th><td><b>' + L.peso(a.monto) + '</b></td></tr><tr><th>Fecha de pago</th><td>' + f(a.fecha_pago) + '</td></tr>' +
      '<tr><th>Medio / observación</th><td>' + esc(a.obs || '—') + (a.comprobante ? ' · MP ' + esc(a.comprobante) : '') + '</td></tr>' +
      '<tr><th>Saldo que queda (a la fecha)</th><td>' + L.peso(Math.max(sel.saldo, 0)) + '</td></tr></table>' +
      '<div class="firmas"><div><span></span>Recibí conforme</div><div><span></span>Autorizado por</div></div>' +
      '</body></html>';
    const w = window.open('', '_blank');
    if (!w) return mensaje('El navegador bloqueó la ventana. Permite ventanas emergentes para ver el comprobante.', true);
    w.document.open(); w.document.write(html); w.document.close();
    // sin <script> en la ventana (la política de contenido lo bloquea): la imprime esta misma página
    setTimeout(() => { w.focus(); w.print(); }, 400);
  }

  async function vistaPagos(v, filtro) {
    filtro = filtro || { estado: 'Todos', texto: '' };
    const qs = L.ultimasQuincenas(12);
    if (!S.quincena) S.quincena = qs[0].clave;
    const q = L.quincenaDeClave(S.quincena);
    const [turnos, abonos, personas] = await Promise.all([DB.turnos({ desde: q.desde, hasta: q.hasta }), DB.abonos(), DB.personas().catch(() => [])]);
    const cps = await DB.comprobantesPartime().catch(() => []);
    const numPT = new Map(cps.map((c) => [Number(c.abono_id), Number(c.numero)]));
    const filas = L.resumenQuincena(turnos, abonos, q).filter((f) => f.total > 0 || f.pagado > 0); // solo quienes tienen pagos en la quincena
    const vis = filas.filter((f) => (!S.pagoSuc || S.pagoSuc === 'TODAS' || String(f.sucursales).includes(S.pagoSuc)) && (filtro.estado === 'Todos' || (filtro.estado === 'Con saldo' ? f.saldo > 0.5 : f.estado === filtro.estado)) && (!filtro.texto || L.normNombre(f.nombre).includes(L.normNombre(filtro.texto))));
    // con filtro de sucursal, las tarjetas muestran solo lo de ese local (el pagado se reparte según su peso en el total de cada persona)
    const suc = (S.pagoSuc && S.pagoSuc !== 'TODAS') ? S.pagoSuc : null;
    const sucTot = (f) => f.turnos.filter((t) => t.sucursal === suc).reduce((s, t) => s + Number(t.total), 0);
    const porSuc = suc ? filas.filter((f) => sucTot(f) > 0).map((f) => { const tS = sucTot(f), pS = f.total ? f.pagado * tS / f.total : 0; return { total: tS, pagado: pS, saldo: tS - pS, pagada: tS - pS <= 0.5 }; }) : null;
    const base = suc ? porSuc : filas;
    const tot = base.reduce((s, f) => s + f.total, 0), pag = base.reduce((s, f) => s + f.pagado, 0), conSaldo = suc ? porSuc.filter((f) => f.saldo > 0.5) : filas.filter((f) => f.saldo > 0.5);
    // saldos de quincenas cerradas hace más de 15 días
    const limite = L.sumarDias(hoy(), -15);
    const todosT = await DB.turnos({ desde: '2024-11-01', hasta: hoy() }).catch(() => []);
    const viejos = [];
    L.ultimasQuincenas(24).forEach((x) => {
      const q2 = L.quincenaDeClave(x.clave);
      if (q2.hasta >= limite) return;
      const tq = todosT.filter((t) => t.fecha >= q2.desde && t.fecha <= q2.hasta);
      L.resumenQuincena(tq, abonos, q2).filter((f) => f.saldo > 0.5).forEach((f) => viejos.push({ nombre: f.nombre, clave: q2.clave, saldo: f.saldo }));
    });
    const porPersonaV = {};
    viejos.forEach((x) => { const k = L.normNombre(x.nombre); const g = porPersonaV[k] || (porPersonaV[k] = { nombre: x.nombre, total: 0, quincenas: [] }); g.total += x.saldo; g.quincenas.push(x.clave); });
    const gruposV = Object.values(porPersonaV).sort((a, b) => b.total - a.total);
    const alertaHtml = gruposV.length ? '<section class="caja" style="margin-bottom:14px;border-color:#B42318"><h2 class="mal">Saldos de más de 15 días (' + gruposV.length + ' persona' + (gruposV.length === 1 ? '' : 's') + ')</h2>' +
      '<p class="nota" style="margin:0 0 6px">Quincenas ya cerradas con saldo pendiente. Revísalos antes de pagar la quincena actual.</p>' +
      gruposV.slice(0, 20).map((g) => '<div style="display:flex;gap:8px;padding:4px 0;border-bottom:1px solid var(--linea)"><span style="flex:1" class="fuerte">' + esc(g.nombre) + '</span><span class="nota">' + esc(g.quincenas.slice(0, 3).join(', ')) + (g.quincenas.length > 3 ? '…' : '') + '</span><b>' + L.peso(g.total) + '</b></div>').join('') + '</section>' : '';

    // pago a varias personas a la vez (saldo completo de cada una)
    const pendientesV = vis.filter((f) => f.saldo > 0.5);
    const pagoVariosHtml = (pendientesV.length && tiene('RegistrarPago')) ? '<div class="caja" style="margin-top:14px"><h2>Pagar a varias personas</h2><p class="nota" style="margin:0 0 6px">Marca a quienes vas a pagar su saldo completo de esta quincena.</p>' +
      '<div style="max-height:260px;overflow:auto">' + pendientesV.map((f) => '<label style="display:flex;gap:8px;align-items:center;padding:4px 0;border-bottom:1px solid var(--linea)"><input type="checkbox" data-pv="' + esc(f.nombre) + '"><span style="flex:1">' + esc(f.nombre) + '</span><b>' + L.peso(f.saldo) + '</b></label>').join('') + '</div>' +
      '<button type="button" class="btn ama" data-acc="pagar-varios" style="margin-top:10px">Registrar pagos marcados</button>' +
      (typeof DB.enviarPagosMp === 'function' && window.CONFIG_PARTTIME.mpPagos === true ? ' <button type="button" class="btn" data-acc="pagar-mp" style="margin-top:10px">Pagar por Mercado Pago</button>' : '') + '</div>' : '';

    let sel = filas.find((f) => f.nombre === S.pagoSel) || vis[0];
    const per = sel ? L.buscarPersona(personas, sel.nombre, sel.rut) : null;
    // panaderos: se pagan por liquidación de sueldo. Aquí solo se informan (todo el mes) y a fin de mes se dan de baja.
    const mes = q.desde.slice(0, 7), finMes = L.iso(new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0));
    let bajas = [], sinTablaBajas = false;
    try { bajas = await DB.bajasLiquidacion(); } catch (e) { sinTablaBajas = true; }
    const turnosMes = (q.desde === mes + '-01' && q.hasta === finMes) ? turnos : await DB.turnos({ desde: mes + '-01', hasta: finMes });
    const liq = L.resumenLiquidacion(turnosMes, bajas, mes).filter((f) => (!S.pagoSuc || S.pagoSuc === 'TODAS' || String(f.sucursales).includes(S.pagoSuc)) && (!filtro.texto || L.normNombre(f.nombre).includes(L.normNombre(filtro.texto))));
    const mesTxt = L.MESES[Number(mes.slice(5, 7)) - 1] + ' ' + mes.slice(0, 4);
    const puedeBaja = !sinTablaBajas && tiene('RegistrarPago'), pendLiq = liq.filter((f) => !f.baja);
    const liqHtml = liq.length ? '<div class="caja" style="margin-top:14px;grid-column:1/-1;min-width:0" id="liquidacion"><div class="caja-tit"><h2>Panadería · por liquidación de sueldo (' + esc(mesTxt) + ')</h2></div>' +
      '<p class="nota" style="margin:0 0 6px">Solo informativo: los panaderos se pagan en su liquidación, no aquí. No suman al saldo de la quincena ni se pueden pagar ni conciliar. ' +
      'A fin de mes, cuando ya se pagaron, márcalos y dalos de baja.</p>' +
      (sinTablaBajas ? '<div class="error">Falta ejecutar en Supabase el archivo sql/36_panaderos_liquidacion.sql para poder dar de baja.</div>' : '') +
      '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr>' + (puedeBaja ? '<th><span class="sr">Marcar</span></th>' : '') + '<th>Persona</th><th>Sucursales</th><th class="num">Días</th><th class="num">Total del mes</th><th>Estado</th><th></th></tr></thead><tbody>' +
      liq.map((f) => '<tr>' + (puedeBaja ? '<td data-t="">' + (f.baja ? '' : '<input type="checkbox" data-liq="' + esc(f.nombre) + '" aria-label="Marcar ' + esc(f.nombre) + '" style="width:20px;height:20px">') + '</td>' : '') +
        '<td class="fuerte" data-t="Persona">' + esc(f.nombre) + '</td><td class="gris" data-t="Sucursales">' + esc(f.sucursales) + '</td><td class="num" data-t="Días">' + f.dias + '</td><td class="num fuerte" data-t="Total del mes">' + L.peso(f.total) + '</td>' +
        '<td data-t="Estado">' + (f.baja ? est('Dado de baja ' + L.fechaTxt(String(f.baja.dado_el).slice(0, 10)).slice(0, 5) + ' · ' + f.baja.dado_por, 'ok') : est('Por liquidación', 'aviso')) + '</td>' +
        '<td data-t="">' + (f.baja && tiene('AnularPago') ? '<button class="btn chico peligro" data-acc="anular-baja" data-id="' + f.baja.id + '">Anular baja</button>' : '') + '</td></tr>').join('') +
      '</tbody><tfoot><tr>' + (puedeBaja ? '<td></td>' : '') + '<td colspan="3">' + liq.length + ' panadero' + (liq.length === 1 ? '' : 's') + '</td><td class="num">' + L.peso(liq.reduce((s, f) => s + f.total, 0)) + '</td><td colspan="2"></td></tr></tfoot></table></div>' +
      (puedeBaja && pendLiq.length ? '<div class="botones" style="margin-top:10px"><button type="button" class="btn" data-acc="liq-todos">Marcar todos</button><button type="button" class="btn ama" data-acc="baja-liq">Dar de baja (pagado por liquidación)</button></div>' : '') + '</div>' : '';
    // pagos del más reciente al más antiguo (por fecha de pago; sin fecha, por el fin de su quincena)
    const ordenPagos = (a, b) => {
      const clave = (x) => String(x.fecha_pago || x.hasta || x.quincena || '');
      return clave(b).localeCompare(clave(a)) || Number(b.id) - Number(a.id);
    };
    const tablaPagos = (lista) => '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Persona</th><th>Sucursales</th><th class="num">Días</th><th class="num">Total</th><th class="num">Pagado</th><th class="num">Saldo</th><th>Estado</th></tr></thead><tbody>' + lista.map((f) => '<tr class="clic' + (sel && f.nombre === sel.nombre ? ' sel' : '') + '" data-acc="ver" data-n="' + esc(f.nombre) + '"><td class="fuerte" data-t="Persona"><button class="enlace" data-acc="ver" data-n="' + esc(f.nombre) + '">' + esc(f.nombre) + '</button></td><td class="gris" data-t="Sucursales">' + esc(f.sucursales) + '</td><td class="num" data-t="Días">' + f.dias + '</td>' +
          '<td class="num" data-t="Total">' + L.peso(f.total) + '</td><td class="num gris" data-t="Pagado">' + L.peso(f.pagado) + '</td><td class="num fuerte" data-t="Saldo">' + L.peso(f.saldo) + '</td><td data-t="Estado">' + est(f.estado === 'PARCIAL' ? 'Abono' : f.estado.charAt(0) + f.estado.slice(1).toLowerCase(), ESTADO_PAGO[f.estado]) + '</td></tr>').join('') + '</tbody></table></div>';

    v.innerHTML = cabecera('Pagos quincenales', 'Cada persona suma lo trabajado en todas las sucursales. Un pago bloquea los cambios de esos turnos para los encargados.',
      '<label class="campo">Quincena<select id="g-q">' + opciones(qs.map((x) => [x.clave, L.quincenaTxt(x)]), S.quincena) + '</select></label><button class="btn" data-acc="revisar">Revisar antes de pagar</button>' + (tiene('Exportar') ? '<button class="btn" data-acc="exportar">Descargar (Excel)</button>' : '')) +
      alertaHtml + '<section class="tarjetas">' + tarjeta(suc ? 'Total ' + suc : 'Total quincena', L.peso(tot), (suc ? porSuc.length : filas.length) + ' personas · ' + (suc ? turnos.filter((t) => t.sucursal === suc && !L.esPanaderia(t)).length : turnos.filter((t) => !L.esPanaderia(t)).length) + ' turnos' + (suc ? ' en ' + suc : '')) + tarjeta('Pagado', '<span style="color:#1F7A4A">' + L.peso(pag) + '</span>', base.filter((f) => suc ? f.pagada : f.estado === 'PAGADO').length + ' pagadas · ' + filas.filter((f) => f.estado === 'PARCIAL').length + ' con abono') +
      tarjeta('Saldo por pagar', L.peso(tot - pag), conSaldo.length + ' personas con saldo', true) + '</section>' +
      '<section class="rejilla"><div class="caja ancho2"><div class="caja-tit"><h2>Personas de la quincena</h2><label class="campo"><span class="sr">Sucursal</span><select id="g-suc">' + opciones([['TODAS', 'Todas las sucursales'], ['ANDES', 'ANDES'], ['ENCINAS', 'ENCINAS'], ['SAN MARTIN', 'SAN MARTIN']], S.pagoSuc || 'TODAS') + '</select></label>' + '<label class="campo"><span class="sr">Estado</span><select id="g-est">' + opciones(['Todos', 'Con saldo', 'PENDIENTE', 'PARCIAL', 'PAGADO', 'PAGADO DE MÁS'], filtro.estado) + '</select></label>' +
      '<label class="campo"><span class="sr">Buscar persona</span><input type="search" id="g-txt" placeholder="Buscar persona" value="' + esc(filtro.texto) + '"></label></div>' +
      (vis.length ? tablaPagos(vis) : '<div class="vacio">No hay personas con ese filtro en esta quincena.</div>') + '</div>' + pagoVariosHtml + liqHtml +
      (sel ? '<div class="caja" id="detalle"><div><h2>' + esc(sel.nombre) + '</h2><p class="nota">' + esc(L.quincenaTxt(q)) + (per && per.banco ? ' · ' + esc(per.banco) + ' ' + esc(per.tipo_cuenta) + ' ' + esc(per.cuenta) + (per.rut ? ' · RUT ' + esc(per.rut) : '') : '') + '</p><button type="button" class="btn chico ' + (sel.saldo > 0.5 ? 'ama' : '') + '" data-acc="copiar"' + (sel.saldo > 0.5 ? '' : ' disabled title="Sin saldo por pagar"') + '>Copiar datos para transferir</button></div>' +
        '<div>' + sel.turnos.map((t) => '<div style="display:flex;gap:10px;padding:8px 0;border-bottom:1px solid var(--linea)"><span class="gris" style="width:48px">' + L.fechaTxt(t.fecha).slice(0, 5) + '</span><span style="flex:1;font-weight:600">' + esc(t.sucursal) + '</span><span>' + L.peso(t.total) + '</span></div>').join('') + '</div>' +
        (sel.abonos.length ? '<div><b class="nota">Pagos</b>' + sel.abonos.slice().sort(ordenPagos).map((a) => '<div style="display:flex;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--linea)' + (a.estado === 'ANULADO' ? ';text-decoration:line-through;color:var(--gris)' : '') + '"><span style="flex:1">N°' + a.id + (numPT.has(a.id) ? ' · ' + ptNum(numPT.get(a.id)) + (a.estado === 'ANULADO' ? ' (ANULADO)' : '') : '') + ' · ' + L.fechaTxt(a.fecha_pago) + (a.comprobante ? ' · MP ' + esc(a.comprobante) : '') + '<div class="nota">' + esc(a.obs) + '</div></span><b>' + L.peso(a.monto) + '</b>' +
          (a.estado === 'VIGENTE' ? '<button class="btn chico" data-acc="comp" data-id="' + a.id + '">Comprobante</button>' + (numPT.has(a.id) ? '<button class="btn chico" data-acc="pdf" data-id="' + a.id + '">Descargar PDF</button>' : (tiene('Pagos') ? '<button class="btn chico" data-acc="emitir" data-id="' + a.id + '">Emitir comprobante</button>' : '')) : '') + (a.estado === 'VIGENTE' && tiene('AnularPago') ? '<button class="btn chico peligro" data-acc="anular" data-id="' + a.id + '">Anular</button>' : '') + '</div>').join('') + '</div>' : '') +
        (() => { const hist = abonos.filter((a) => L.normNombre(a.nombre) === L.normNombre(sel.nombre)).sort(ordenPagos).slice(0, 8);
          return hist.length ? '<div style="margin-bottom:10px"><b class="nota">Historial de pagos</b>' + hist.map((a) => '<div style="display:flex;gap:8px;padding:4px 0;border-bottom:1px solid var(--linea)"><span style="flex:1">' + esc(a.quincena) + ' · ' + (a.fecha_pago ? L.fechaTxt(a.fecha_pago) : 'sin fecha') + '</span><b>' + L.peso(a.monto) + '</b>' + (a.estado === 'ANULADO' ? '<span class="nota">anulado</span>' : '') + '</div>').join('') + '</div>' : ''; })() +
        '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;text-align:center"><div class="ayuda"><div>Total</div><b>' + L.peso(sel.total) + '</b></div><div class="ayuda"><div>Pagado</div><b>' + L.peso(sel.pagado) + '</b></div><div class="ayuda" style="background:var(--azul);color:#fff"><div>Saldo</div><b>' + L.peso(sel.saldo) + '</b></div></div>' +
        (sel.saldo > 0.5 && tiene('RegistrarPago') ? '<form id="f-pago" style="display:flex;flex-direction:column;gap:10px"><div class="campos2"><label class="campo">Monto a pagar<input name="monto" inputmode="numeric" required value="' + Math.round(sel.saldo) + '"></label><label class="campo">Fecha de pago<input type="date" name="fecha" required value="' + hoy() + '"></label></div>' +
          '<label class="campo">Medio / observación<input name="obs" value="Transferencia"></label><label class="campo">N° transacción / comprobante<input name="comp" placeholder="Opcional (ej. ID de Mercado Pago)"></label>' +
          '<label class="campo" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="imprimir"> Imprimir comprobante (PDF) al registrar el pago</label><button class="btn ama" type="submit">Registrar pago</button><p class="nota">Si pagas menos que el saldo queda como abono y el resto sigue pendiente.</p></form>' : '<div class="ayuda">' + (sel.saldo < -0.5 ? 'Se pagó ' + L.peso(-sel.saldo) + ' de más: revisa los pagos.' : sel.saldo > 0.5 ? 'Saldo pendiente de ' + L.peso(sel.saldo) + '.' : 'Quincena pagada completa.') + '</div>') + '</div>' : '') + '</section>';

    $('#g-q', v).onchange = (e) => { S.quincena = e.target.value; S.pagoSel = null; vistaPagos(v, filtro); };
    $('#g-suc', v).onchange = (e) => { S.pagoSuc = e.target.value; vistaPagos(v, filtro); };
    $('#g-est', v).onchange = (e) => vistaPagos(v, { estado: e.target.value, texto: filtro.texto });
    let tTxt; $('#g-txt', v).oninput = (e) => { clearTimeout(tTxt); tTxt = setTimeout(() => vistaPagos(v, { estado: filtro.estado, texto: e.target.value }).then(() => { const i = $('#g-txt', v); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }), 350); };
    v.onclick = async (ev) => {
      const b = ev.target.closest('[data-acc]'); if (!b) return;
      if (b.dataset.acc === 'ver') { S.pagoSel = b.dataset.n; await vistaPagos(v, filtro); const d = $('#detalle', v); if (d && window.innerWidth < 900) d.scrollIntoView({ behavior: 'smooth' }); return; }
      if (b.dataset.acc === 'revisar') {
        const [planes, pers] = await Promise.all([DB.plan({ desde: q.desde, hasta: q.hasta }), DB.personas().catch(() => personas)]);
        const lista = L.revisarQuincena(turnos, planes, pers, q);
        const tipo = (t) => /duplicado|cruzan|sin confirmar/.test(t) ? 'mal' : /0/.test(t) ? 'aviso' : 'neu';
        await dialogo('Revisar ' + L.quincenaTxt(q), lista.length ? '<p class="nota" style="margin:0">' + lista.length + ' cosas que conviene corregir antes de pagar:</p><div style="max-height:55vh;overflow:auto"><table><tbody>' +
          lista.map((x) => '<tr><td>' + est(x[0], tipo(x[0])) + '</td><td class="gris" style="white-space:nowrap">' + L.fechaTxt(x[1]).slice(0, 5) + ' ' + esc(x[2]) + '</td><td><b>' + esc(x[3]) + '</b><div class="nota">' + esc(x[4]) + '</div></td></tr>').join('') + '</tbody></table></div>'
          : '<p style="margin:0">Todo en orden: no hay planificados sin confirmar, turnos duplicados, pagos en $0 ni personas fuera de la base.</p>', { boton: 'Cerrar', sinCancelar: true });
        return;
      }
      if (b.dataset.acc === 'pagar-mp') {
        // registra el pago de cada persona marcada y lo envía a Mercado Pago en un solo lote
        const marcados = [...v.querySelectorAll('input[data-pv]:checked')].map((i) => i.dataset.pv);
        if (!marcados.length) return mensaje('Marca al menos una persona.', true);
        const correoOk = (c) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(c || '').trim());
        const elegidas = filas.filter((f) => marcados.includes(f.nombre));
        const conDestino = [], sinDestino = [];
        elegidas.forEach((f) => { const p2 = L.buscarPersona(personas, f.nombre, f.rut); (p2 && /mercado\s*pago/i.test(p2.banco || '') && correoOk(p2.cuenta) ? conDestino : sinDestino).push(f); });
        if (!conDestino.length) return mensaje('Ninguna de las marcadas tiene destino de Mercado Pago válido (en Personas: banco "Mercado Pago" y correo en Cuenta).', true);
        const total = conDestino.reduce((a, f) => a + f.saldo, 0);
        const txt = 'Se registrará el pago de ' + conDestino.length + ' persona(s) por ' + L.peso(total) + ' y se enviará el dinero a su cuenta de Mercado Pago.\nUna vez enviado no se puede cancelar desde la web.' +
          (sinDestino.length ? '\n\nNo se pagan (sin destino de Mercado Pago válido): ' + sinDestino.map((f) => f.nombre).join(', ') + '.' : '') + '\n\n¿Confirmas el envío?';
        if (!(await confirmar('Pagar por Mercado Pago', txt, 'Registrar y enviar', true))) return;
        const ids = [];
        try {
          for (const f of conDestino) {
            const per2 = L.buscarPersona(personas, f.nombre, f.rut);
            ids.push(await DB.registrarAbono({ nombre: f.nombre, rut: f.rut || (per2 && per2.rut) || '', quincena: q.clave, monto: f.saldo, fecha_pago: hoy(), obs: 'Mercado Pago (Payouts)', comprobante: '' }));
          }
        } catch (e) {
          falla(e);
          if (ids.length) mensaje('Se registraron ' + ids.length + ' pago(s) antes del error (N° ' + ids.join(', N° ') + '). Revísalos antes de seguir.', true);
          return vistaPagos(v, filtro);
        }
        let reintentar = true;
        while (reintentar) {
          try {
            const res = await DB.enviarPagosMp(ids);
            mensaje('Pagos enviados a Mercado Pago: ' + ids.length + ' persona(s), ' + L.peso(total) + '. Lote ' + (res.lote || '') + '.');
            reintentar = false;
          } catch (e) {
            reintentar = await confirmar('Envío no completado', 'Los pagos ya están registrados (N° ' + ids.join(', N° ') + ').\nMotivo: ' + e.message + '\n\n¿Reintentar el envío ahora?', 'Reintentar');
            if (!reintentar) mensaje('Los pagos quedaron registrados sin enviar. Revisa el envío antes de volver a intentarlo.', true);
          }
        }
        return vistaPagos(v, filtro);
      }
      if (b.dataset.acc === 'pagar-varios') {
        const marcados = [...v.querySelectorAll('input[data-pv]:checked')].map((i) => i.dataset.pv);
        if (!marcados.length) return mensaje('Marca al menos una persona.', true);
        const lista = filas.filter((f) => marcados.includes(f.nombre));
        const total = lista.reduce((a, f) => a + f.saldo, 0);
        if (!(await confirmar('Pagar a varias personas', 'Registrar el pago de ' + lista.length + ' persona(s) por ' + L.peso(total) + ' (saldo completo de cada una)?', 'Registrar'))) return;
        try {
          for (const f of lista) {
            const per2 = L.buscarPersona(personas, f.nombre, f.rut);
            await DB.registrarAbono({ nombre: f.nombre, rut: f.rut || (per2 && per2.rut) || '', quincena: q.clave, monto: f.saldo, fecha_pago: hoy(), obs: 'Pago múltiple', comprobante: '' });
          }
          mensaje('Pagos registrados: ' + lista.length + ' persona(s), ' + L.peso(total) + '.');
          vistaPagos(v, filtro);
        } catch (e) { falla(e); }
        return;
      }
      if (b.dataset.acc === 'liq-todos') { v.querySelectorAll('input[data-liq]').forEach((i) => { i.checked = true; }); return; }
      if (b.dataset.acc === 'baja-liq') {
        const marcados = [...v.querySelectorAll('input[data-liq]:checked')].map((i) => i.dataset.liq);
        if (!marcados.length) return mensaje('Marca a los panaderos que ya se pagaron por liquidación.', true);
        const elegidos = liq.filter((f) => marcados.includes(f.nombre)), total = elegidos.reduce((s, f) => s + f.total, 0);
        if (!(await confirmar('Dar de baja por liquidación', 'Se dará de baja ' + mesTxt + ' de ' + elegidos.length + ' panadero(s) por ' + L.peso(total) + ', como pagado en su liquidación de sueldo:\n' +
          elegidos.map((f) => '· ' + f.nombre + ' ' + L.peso(f.total)).join('\n') + '\n\nNo registra ningún pago ni mueve dinero; queda anotado en el historial.', 'Dar de baja'))) return;
        try { const n = await DB.darBajaLiquidacion(mes, elegidos.map((f) => f.nombre)); mensaje(n + ' panadero(s) dados de baja en ' + mesTxt + '.'); } catch (e) { falla(e); }
        return vistaPagos(v, filtro);
      }
      if (b.dataset.acc === 'anular-baja') {
        const f = liq.find((x) => x.baja && String(x.baja.id) === b.dataset.id);
        if (!f || !(await confirmar('Anular baja', '¿Anular la baja de ' + f.nombre + ' (' + mesTxt + ')? Vuelve a quedar "Por liquidación".', 'Anular', true))) return;
        try { await DB.anularBajaLiquidacion(f.baja.id); mensaje('Baja anulada.'); } catch (e) { falla(e); }
        return vistaPagos(v, filtro);
      }
      if (b.dataset.acc === 'copiar') { await copiarTransferencia(sel, per, q); return; }
      if (b.dataset.acc === 'comp') { const a = sel.abonos.find((x) => String(x.id) === b.dataset.id); if (a) abrirComprobante(a, sel, per, q); return; }
      if (b.dataset.acc === 'pdf') { const a = sel.abonos.find((x) => String(x.id) === b.dataset.id); if (a) descargarComprobantePdf(a, sel, per, q, numPT.get(a.id)); return; }
      if (b.dataset.acc === 'emitir') { try { const n = await DB.emitirComprobantePartime(Number(b.dataset.id)); mensaje('Comprobante ' + ptNum(n) + ' emitido.'); await vistaPagos(v, filtro); } catch (e) { falla(e); } return; }
      if (b.dataset.acc === 'anular') {
        const a = sel.abonos.find((x) => String(x.id) === b.dataset.id);
        if (!(await confirmar('Anular pago', '¿Anular el pago N°' + a.id + ' de ' + a.nombre + ' por ' + L.peso(a.monto) + '?\nEl saldo de la quincena vuelve a quedar pendiente.', 'Anular', true))) return;
        try { await DB.anularAbono(a.id); mensaje('Pago anulado.'); vistaPagos(v, filtro); } catch (e) { falla(e); }
      }
      if (b.dataset.acc === 'exportar') {
        const rows = [['Quincena', L.quincenaTxt(q)], [], ['Nombre', 'RUT', 'Sucursales', 'Días', 'Horas', 'Pagos', 'Locomoción', 'Total', 'Pagado', 'Saldo', 'Estado', 'Banco', 'Tipo de cuenta', 'N° de cuenta']];
        filas.forEach((f) => { const p = L.buscarPersona(personas, f.nombre, f.rut) || {}; rows.push([f.nombre, f.rut || p.rut, f.sucursales, f.dias, L.horasTxt(f.horas), f.pagos, f.locomocion, f.total, f.pagado, f.saldo, f.estado, p.banco, p.tipo_cuenta, p.cuenta]); });
        rows.push([], ['Detalle por turno'], ['Nombre', 'Fecha', 'Sucursal', 'Entrada', 'Salida', 'Horas', 'Pago', 'Locomoción', 'Total']);
        filas.forEach((f) => f.turnos.forEach((t) => rows.push([f.nombre, L.fechaTxt(t.fecha), t.sucursal, t.entrada, t.salida, L.horasTxt(t.horas), t.pago, t.locomocion, t.total])));
        descargarExcelPagos('PartTime_Pagos_' + q.clave + '.csv', rows);
      }
    };
    const fp = $('#f-pago', v);
    if (fp) fp.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const monto = L.num(fp.monto.value);
      if (monto <= 0) return mensaje('El monto debe ser mayor que cero.', true);
      if (monto > sel.saldo + 0.5 && !(await confirmar('Monto mayor que el saldo', 'Vas a pagar ' + L.peso(monto) + ' y el saldo es ' + L.peso(sel.saldo) + '. ¿Registrar igual?'))) return;
      try {
        const id = await DB.registrarAbono({ nombre: sel.nombre, rut: sel.rut || (per && per.rut) || '', quincena: q.clave, monto, fecha_pago: fp.fecha.value, obs: fp.obs.value.trim(), comprobante: fp.comp.value.trim() });
        const n = await DB.emitirComprobantePartime(Number(id)); // el comprobante interno siempre se emite
        mensaje('Pago N°' + id + ' registrado: ' + sel.nombre + ' ' + L.peso(monto) + '. Comprobante ' + ptNum(n) + '.');
        await vistaPagos(v, filtro);
        if (fp.imprimir && fp.imprimir.checked) { const bp = v.querySelector('button[data-acc="pdf"][data-id="' + id + '"]'); if (bp) bp.click(); }
      } catch (e) { falla(e); }
    });
  }

  // ================================================================== CONCILIACIÓN MERCADO PAGO
  async function vistaConciliacion(v) {
    const c = S.conc;
    const tabs = c ? [['Transferencias a part-time', c.res.partTime.length], ['Pagos sin respaldo', c.res.sinRespaldo.length], ['Otras transferencias', c.res.otras.length]] : [];
    const ESTC = { 'SUGERIDO': 'info', 'CONCILIADO': 'ok', 'YA REGISTRADO': 'ok', 'SIN SALDO': 'mal' };
    let tabla = '';
    if (c && S.concTab === 0) tabla = '<table class="tarjetas-movil"><thead><tr><th><span class="sr">Elegir</span></th><th>Fecha</th><th>Destinatario en la cartola</th><th>Persona</th><th class="num">Monto</th><th>Se aplica a</th><th>Estado</th></tr></thead><tbody>' +
      c.res.partTime.map((f, i) => '<tr><td data-t="">' + (f.estado === 'SUGERIDO' && tiene('RegistrarPago') ? '<input type="checkbox" class="c-sel" data-i="' + i + '" aria-label="Elegir"' + (c.marcadas.has(i) ? ' checked' : '') + ' style="width:20px;height:20px">' : '') + '</td><td class="gris" data-t="Fecha">' + L.fechaTxt(f.fecha) + '</td>' +
        '<td data-t="Destinatario" style="font-family:Consolas,monospace;font-size:13px">' + esc(f.destinatario) + '</td><td class="fuerte" data-t="Persona">' + esc(f.persona) + '<div class="nota">calce ' + f.calce + '</div></td><td class="num fuerte" data-t="Monto">' + L.peso(f.monto) + '</td>' +
        '<td data-t="Se aplica a" style="font-size:13px">' + esc(f.detalle) + '</td><td data-t="Estado">' + est(f.estado === 'SUGERIDO' ? 'Sugerido' : f.estado.charAt(0) + f.estado.slice(1).toLowerCase(), ESTC[f.estado]) + '</td></tr>').join('') + '</tbody></table>';
    if (c && S.concTab === 1) tabla = '<p class="nota">Pagos anotados en el sistema con fecha dentro de la cartola, que no aparecen como transferencia (pueden ser efectivo u otra cuenta).</p><table class="tarjetas-movil"><thead><tr><th>N° pago</th><th>Fecha</th><th>Persona</th><th class="num">Monto</th><th>Quincena</th><th>Medio</th></tr></thead><tbody>' +
      c.res.sinRespaldo.map((a) => '<tr><td data-t="N°">' + a.id + '</td><td data-t="Fecha">' + L.fechaTxt(a.fecha_pago) + '</td><td class="fuerte" data-t="Persona">' + esc(a.nombre) + '</td><td class="num" data-t="Monto">' + L.peso(a.monto) + '</td><td data-t="Quincena">' + esc(L.quincenaTxt(a, true)) + '</td><td class="gris" data-t="Medio">' + esc(a.obs) + '</td></tr>').join('') + '</tbody></table>';
    if (c && S.concTab === 2) tabla = '<p class="nota">Transferencias cuyo destinatario no se reconoce como part-time. ' + (tiene('EditarPersonas') ? 'Si una sí lo es, vincúlala a la persona y desde ahí se reconoce sola.' : '') + '</p><table class="tarjetas-movil"><thead><tr><th>Fecha</th><th>Destinatario</th><th class="num">Monto</th><th></th></tr></thead><tbody>' +
      c.res.otras.map((t, i) => '<tr><td class="gris" data-t="Fecha">' + L.fechaTxt(t.fecha) + '</td><td data-t="Destinatario" style="font-family:Consolas,monospace;font-size:13px">' + esc(t.destinatario || '(sin nombre)') + '</td><td class="num" data-t="Monto">' + L.peso(t.monto) + '</td><td data-t="">' + (tiene('EditarPersonas') && t.destinatario ? '<button class="btn chico" data-acc="vincular" data-i="' + i + '">Vincular a persona</button>' : '') + '</td></tr>').join('') + '</tbody></table>';
    const cuenta = (e) => c ? c.res.partTime.filter((f) => f.estado === e).length : 0;
    const sinComp = c ? c.res.partTime.filter((f) => f.estado === 'CONCILIADO' && f.idPago) : [];

    v.innerHTML = cabecera('Conciliar con Mercado Pago', 'Sube el estado de cuenta (account_statement…csv) y se cruza cada transferencia con lo que se debe a cada part-time.') +
      '<section class="zona"><label class="caja" style="flex-direction:row;flex-wrap:wrap;align-items:center;border:2px dashed #9FB3CA;cursor:pointer">' +
      '<svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#1D4E89" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9z"></path><path d="M14 3v6h6"></path><path d="M12 18v-6M9 15l3-3 3 3"></path></svg>' +
      '<span style="flex:1 1 240px"><b style="color:var(--azul)">' + (c ? esc(c.archivo) : 'Elegir estado de cuenta (.csv)') + '</b><br><span class="nota">' + (c ? 'Período ' + L.fechaTxt(c.cart.desde) + ' al ' + L.fechaTxt(c.cart.hasta) + ' · ' + c.cart.totalMovs + ' movimientos · ' + c.cart.transferencias.length + ' transferencias enviadas. Haz clic para cambiarlo.' : 'Mercado Pago → Tu dinero → Reportes → Estado de cuenta. El archivo no sale de este equipo: se lee aquí.') + '</span></span>' +
      '<input type="file" id="c-arch" accept=".csv,text/csv" class="sr"><span class="btn">' + (c ? 'Cambiar archivo' : 'Elegir archivo') + '</span></label></section>' +
      (c ? '<section class="tarjetas">' + tarjeta('Transferencias a part-time', String(c.res.partTime.length), 'de ' + c.cart.transferencias.length + ' enviadas') + tarjeta('Sugeridas para registrar', '<span style="color:var(--azul2)">' + cuenta('SUGERIDO') + '</span>', 'calzan con un saldo pendiente') +
        tarjeta('Ya registradas', '<span style="color:#1F7A4A">' + (cuenta('CONCILIADO') + cuenta('YA REGISTRADO')) + '</span>', cuenta('CONCILIADO') + ' sin N° de transacción guardado') + tarjeta('Pagos sin respaldo', '<span style="color:#A3330F">' + c.res.sinRespaldo.length + '</span>', 'anotados, no están en la cartola') + '</section>' +
        '<section class="zona"><div class="caja"><div class="botones"><div class="pestanas" role="tablist">' + tabs.map(([t, n], i) => '<button type="button" role="tab" data-acc="tab" data-i="' + i + '" aria-selected="' + (S.concTab === i) + '">' + t + ' (' + n + ')</button>').join('') + '</div><span style="flex:1"></span>' +
        (S.concTab === 0 ? (tiene('RegistrarPago') ? '<button class="btn" data-acc="todas">Seleccionar sugeridas</button><button class="btn ama" data-acc="registrar">Registrar pagos seleccionados</button>' : '') + (sinComp.length ? '<button class="btn" data-acc="comp">Guardar N° de transacción (' + sinComp.length + ')</button>' : '') : '') +
        (tiene('Exportar') ? '<button class="btn" data-acc="exportar">Descargar (Excel)</button>' : '') + '</div><div class="tabla-caja">' + tabla + '</div></div></section>' : '');

    $('#c-arch', v).onchange = async (e) => {
      const arch = e.target.files[0]; if (!arch) return;
      try {
        const cart = L.leerCartolaMP(await arch.text());
        mensaje('Leyendo pagos y turnos…');
        await recalcularConc(cart, arch.name);
        S.concTab = 0; vistaConciliacion(v);
      } catch (ex) { falla(ex); }
    };
    v.onchange = (e) => { const x = e.target.closest('.c-sel'); if (x) { const i = Number(x.dataset.i); x.checked ? c.marcadas.add(i) : c.marcadas.delete(i); } };
    v.onclick = async (ev) => {
      const b = ev.target.closest('[data-acc]'); if (!b) return;
      const a = b.dataset.acc;
      if (a === 'tab') { S.concTab = Number(b.dataset.i); return vistaConciliacion(v); }
      if (a === 'todas') { c.res.partTime.forEach((f, i) => { if (f.estado === 'SUGERIDO') c.marcadas.add(i); }); return vistaConciliacion(v); }
      if (a === 'registrar') {
        const elegidas = [...c.marcadas].map((i) => c.res.partTime[i]).filter((f) => f && f.estado === 'SUGERIDO');
        if (!elegidas.length) return mensaje('Marca las transferencias que quieres registrar.', true);
        const movs = elegidas.reduce((s, f) => s.concat(f.asignacion.map((x) => Object.assign({}, x, { fecha_pago: f.fecha, comprobante: f.id }))), []);
        if (!(await confirmar('Registrar pagos', 'Se registrarán ' + movs.length + ' pagos por ' + L.peso(movs.reduce((s, x) => s + x.monto, 0)) + ', con su N° de transacción de Mercado Pago. ¿Continuar?', 'Registrar'))) return;
        try { for (const m of movs) await DB.registrarAbono({ nombre: m.nombre, rut: m.rut, quincena: m.quincena, monto: m.monto, fecha_pago: m.fecha_pago, obs: 'Mercado Pago · transferencia ' + m.comprobante, comprobante: m.comprobante }); mensaje(movs.length + ' pagos registrados.'); }
        catch (e) { falla(e); }
        await recalcularConc(c.cart, c.archivo); return vistaConciliacion(v);
      }
      if (a === 'comp') {
        try { for (const f of sinComp) await DB.marcarComprobante(f.idPago, f.id); mensaje('N° de transacción guardado en ' + sinComp.length + ' pagos.'); } catch (e) { falla(e); }
        await recalcularConc(c.cart, c.archivo); return vistaConciliacion(v);
      }
      if (a === 'vincular') {
        const t = c.res.otras[Number(b.dataset.i)];
        const lista = (await DB.personas()).filter((p) => p.activo !== false);
        const r = await dialogo('Vincular destinatario', '<p class="nota" style="margin:0">“<b>' + esc(t.destinatario) + '</b>” es esta persona (se guarda como otro nombre suyo):</p><label class="campo">Persona<select name="p" required><option value="">Elegir…</option>' + opciones(lista.map((p) => [p.id, p.nombre]), '') + '</select></label>', { boton: 'Vincular' });
        if (!r || !r.p) return;
        const p = lista.find((x) => String(x.id) === r.p);
        try { await DB.guardarPersona(Object.assign({}, p, { variantes: L.variantes(p).slice(1).concat([t.destinatario]).filter((x, i, arr) => arr.findIndex((y) => L.normNombre(y) === L.normNombre(x)) === i).join('|') })); S.personas = await DB.personasLista(); mensaje('Vinculado.'); }
        catch (e) { falla(e); }
        await recalcularConc(c.cart, c.archivo); return vistaConciliacion(v);
      }
      if (a === 'exportar') {
        const rows = [['Conciliación Mercado Pago', L.fechaTxt(c.cart.desde) + ' al ' + L.fechaTxt(c.cart.hasta)], [], ['Fecha', 'ID transacción', 'Destinatario', 'Persona', 'Calce', 'Monto', 'Estado', 'Detalle']];
        c.res.partTime.forEach((f) => rows.push([L.fechaTxt(f.fecha), f.id, f.destinatario, f.persona, f.calce, f.monto, f.estado, f.detalle]));
        rows.push([], ['Pagos sin respaldo'], ['N° pago', 'Fecha', 'Persona', 'Monto', 'Medio']);
        c.res.sinRespaldo.forEach((x) => rows.push([x.id, L.fechaTxt(x.fecha_pago), x.nombre, x.monto, x.obs]));
        rows.push([], ['Otras transferencias'], ['Fecha', 'ID transacción', 'Destinatario', 'Monto']);
        c.res.otras.forEach((t) => rows.push([L.fechaTxt(t.fecha), t.id, t.destinatario, t.monto]));
        descargarExcel('Conciliacion_MP_' + c.cart.desde + '_' + c.cart.hasta + '.csv', rows);
      }
    };
  }
  async function recalcularConc(cart, archivo) {
    const desde = L.quincenaDe(L.sumarDias(cart.desde, -120)).desde;
    const [turnos, abonos, personas] = await Promise.all([DB.turnos({ desde }), DB.abonos(), DB.personas()]);
    S.conc = { cart, archivo, res: L.conciliar(cart, personas, turnos, abonos), marcadas: new Set() };
  }

  // ================================================================== PERSONAS
  const BANCOS = ['BancoEstado', 'Banco de Chile', 'Banco Santander', 'BCI', 'Scotiabank', 'Banco Itaú', 'Banco Falabella', 'Banco Ripley', 'Banco Security', 'Banco BICE', 'Banco Consorcio', 'Coopeuch', 'Mercado Pago', 'Tenpo', 'Prepago Los Héroes'];
  const TIPOS = ['Cuenta RUT', 'Cuenta Vista', 'Cuenta Corriente', 'Cuenta de Ahorro', 'Chequera Electrónica'];
  async function vistaPersonas(v, texto, selId) {
    const lista = await DB.personas();
    const t = L.normNombre(texto || '');
    const vis = lista.filter((p) => !t || L.variantes(p).some((x) => L.normNombre(x).includes(t)) || (/\d/.test(texto || '') && L.normRut(p.rut).includes(L.normRut(texto))));  // RUT solo si se escribieron números (vacío coincidía con todo)
    const p = selId === 'nueva' ? { activo: true } : lista.find((x) => x.id === selId) || null;
    const campo = (k, tit, extra) => '<label class="campo">' + tit + '<input name="' + k + '" value="' + esc(p[k] || '') + '"' + (extra || '') + '></label>';
    const edita = tiene('EditarPersonas');
    const vb = tiene('VerBancos');   // datos bancarios: solo con el permiso VerBancos
    v.innerHTML = cabecera('Personas', lista.length + ' part-time en la base. Los datos bancarios solo los ve quien tiene el permiso Ver datos bancarios.', edita ? '<button class="btn ama" data-acc="nueva">Agregar persona</button>' : '') +
      '<section class="rejilla"><div class="caja ancho2"><label class="campo"><span class="sr">Buscar</span><input type="search" id="p-txt" placeholder="Buscar por nombre o RUT" value="' + esc(texto || '') + '"></label>' +
      '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Nombre</th><th>RUT</th><th>Teléfono</th>' + (vb ? '<th>Banco</th>' : '') + '<th>Estado</th></tr></thead><tbody>' +
      vis.map((x) => '<tr class="clic' + (p && p.id === x.id ? ' sel' : '') + '" data-acc="ver" data-id="' + x.id + '"><td class="fuerte" data-t="Nombre"><button class="enlace" data-acc="ver" data-id="' + x.id + '">' + esc(x.nombre) + '</button></td><td data-t="RUT">' + esc(x.rut) + '</td><td data-t="Teléfono">' + esc(x.telefono) + '</td>' + (vb ? '<td class="gris" data-t="Banco">' + esc(x.banco) + '</td>' : '') + '<td data-t="Estado">' + (x.activo !== false ? est('Activo', 'ok') : est('Inactivo', 'neu')) + '</td></tr>').join('') +
      '</tbody></table></div></div>' +
      (p ? '<form class="caja" id="f-per"><h2>' + (p.id ? 'Editar persona' : 'Nueva persona') + '</h2>' + campo('nombre', 'Nombre completo', ' required') + '<div class="campos2">' + campo('rut', 'RUT') + campo('telefono', 'Teléfono', ' inputmode="tel"') + '</div>' + campo('correo', 'Correo', ' type="email"') + campo('direccion', 'Dirección') +
        (vb ? '<div class="campos2"><label class="campo">Banco<input name="banco" list="l-bancos" value="' + esc(p.banco || '') + '"></label><label class="campo">Tipo de cuenta<select name="tipo_cuenta"><option value=""></option>' + opciones(TIPOS, p.tipo_cuenta) + '</select></label></div>' : '') +
        (vb ? campo('cuenta', 'N° de cuenta') : '') + '<label class="campo">Otros nombres (como aparece en transferencias), separados por |<input name="variantes" value="' + esc(p.variantes || '') + '"></label>' + campo('obs', 'Observación') +
        '<label class="check"><input type="checkbox" name="activo"' + (p.activo !== false ? ' checked' : '') + '> Activo (aparece al registrar)</label><datalist id="l-bancos">' + BANCOS.map((b) => '<option value="' + b + '"></option>').join('') + '</datalist>' +
        (edita ? '<button class="btn ama" type="submit">Guardar</button>' : '<p class="nota">Solo consulta: no tienes permiso para modificar personas.</p>') + '</form>' : '<div class="caja"><p class="nota">Elige una persona para ver' + (edita ? ' o editar' : '') + ' sus datos.</p></div>') + '</section>';
    let tt; $('#p-txt', v).oninput = (e) => { clearTimeout(tt); tt = setTimeout(() => vistaPersonas(v, e.target.value, selId).then(() => { const i = $('#p-txt', v); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }), 300); };
    v.onclick = (ev) => { const b = ev.target.closest('[data-acc]'); if (!b) return; if (b.dataset.acc === 'nueva') vistaPersonas(v, texto, 'nueva'); if (b.dataset.acc === 'ver') vistaPersonas(v, texto, Number(b.dataset.id)); };
    const f = $('#f-per', v);
    if (f && !edita) f.querySelectorAll('input, select').forEach((x) => { x.disabled = true; });
    if (f && edita) f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const d = {}; new FormData(f).forEach((x, k) => { d[k] = String(x).trim(); }); d.activo = f.activo.checked;
      d.nombre = L.nombrePropio(d.nombre); d.correo = d.correo.toLowerCase();
      if (d.rut) { const r = L.formatearRut(d.rut); if (!r) return mensaje('El RUT no es válido (revisa el dígito verificador).', true); d.rut = r; }
      try { const g = await DB.guardarPersona(Object.assign({}, p, d)); S.personas = await DB.personasLista(); mensaje('Datos guardados.'); vistaPersonas(v, texto, g.id); } catch (e) { falla(e); }
    });
  }

  // ================================================================== REPORTES
  // formato de las hojas de Excel: títulos, encabezados azules, totales en negrita, bordes y números con separador
  function hojaBonita(aoa) {
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    if (!ws['!ref']) return ws;
    const rng = XLSX.utils.decode_range(ws['!ref']);
    const borde = { top: { style: 'thin', color: { rgb: 'C9D2DC' } }, bottom: { style: 'thin', color: { rgb: 'C9D2DC' } }, left: { style: 'thin', color: { rgb: 'C9D2DC' } }, right: { style: 'thin', color: { rgb: 'C9D2DC' } } };
    const CAB = ['Sucursal', 'Persona', 'Función', 'Quincena'];
    for (let R = rng.s.r; R <= rng.e.r; R++) {
      const fila = aoa[R] || [];
      const primera = fila.length ? String(fila[0] == null ? '' : fila[0]) : '';
      const esTitulo = fila.length === 1 && primera !== '';
      const esCab = fila.length > 1 && CAB.includes(primera);
      const esTot = fila.length > 1 && (primera === 'TOTAL' || primera === 'Total');
      for (let C = rng.s.c; C <= rng.e.c; C++) {
        const cell = ws[XLSX.utils.encode_cell({ r: R, c: C })];
        if (!cell) continue;
        const st = { border: borde, alignment: { vertical: 'center' } };
        if (esTitulo) st.font = { bold: true, sz: 12, color: { rgb: '12355B' } };
        else if (esCab) { st.font = { bold: true, color: { rgb: 'FFFFFF' } }; st.fill = { fgColor: { rgb: '12355B' } }; st.alignment = { horizontal: C === 0 ? 'left' : 'center', vertical: 'center', wrapText: true }; }
        else if (esTot) { st.font = { bold: true }; st.fill = { fgColor: { rgb: 'E8EEF6' } }; }
        if (cell.t === 'n') { cell.z = '#,##0'; if (!esCab) st.alignment = { horizontal: 'right', vertical: 'center' }; }
        cell.s = st;
      }
    }
    const cols = [];
    for (let C = rng.s.c; C <= rng.e.c; C++) {
      let max = 10;
      for (let R = rng.s.r; R <= rng.e.r; R++) { const v = aoa[R] && aoa[R][C]; if (v != null) max = Math.max(max, String(v).length); }
      cols.push({ wch: Math.min(max + 3, 45) });
    }
    ws['!cols'] = cols;
    return ws;
  }
  // exportación mensual para contabilidad: Excel con 4 hojas; cada resumen separa 1ª quincena, 2ª quincena y total
  async function exportarMensualXlsx(mes, turnos, sucs, pers, persPan) {
    if (typeof XLSX === 'undefined') return mensaje('No se pudo cargar el generador de Excel. Revisa la conexión y vuelve a intentar.', true);
    const esPan = (t) => t.funcion === 'PANADERIA';
    const q1 = (t) => Number(String(t.fecha).slice(8, 10)) <= 15;
    const t1 = turnos.filter(q1), t2 = turnos.filter((t) => !q1(t));
    const quinc = [mes + '-Q1', mes + '-Q2'];
    const todos = await DB.abonos().catch(() => []);
    const pagos = todos.filter((a) => a.estado === 'VIGENTE' && quinc.includes(a.quincena));
    const libro = XLSX.utils.book_new();
    const suma = (lista, f) => lista.reduce((a, t) => a + f(t), 0);
    const tot = (t) => Number(t.total);
    // 1) resumen por sucursal: bloques 1ª quincena, 2ª quincena y total del mes
    const r1 = [];
    const bloque = (titulo, lista) => {
      r1.push([titulo]);
      r1.push(['Sucursal', 'Turnos', 'Total sin panadería', 'Panadería', 'Total con panadería']);
      let tt = [0, 0, 0, 0];
      sucs.forEach((s2) => {
        const ts = lista.filter((t) => t.sucursal === s2);
        const pan = suma(ts.filter(esPan), tot), tt2 = suma(ts, tot);
        r1.push([s2, ts.length, Math.round(tt2 - pan), Math.round(pan), Math.round(tt2)]);
        tt = [tt[0] + ts.length, tt[1] + (tt2 - pan), tt[2] + pan, tt[3] + tt2];
      });
      r1.push(['TOTAL', tt[0], Math.round(tt[1]), Math.round(tt[2]), Math.round(tt[3])]);
      r1.push([]);
    };
    bloque('1ª quincena (1 al 15)', t1);
    bloque('2ª quincena (16 al fin de mes)', t2);
    bloque('Total del mes', turnos);
    XLSX.utils.book_append_sheet(libro, hojaBonita(r1), 'Resumen');
    // 2) detalle por persona: turnos y total de cada quincena y del mes
    const det = {};
    const ficha = (t) => { const k = L.normNombre(t.nombre); return det[k] || (det[k] = { nombre: t.nombre, sucs: new Set(), a: { n: 0, m: 0 }, b: { n: 0, m: 0 }, horas: 0, pan: 0, loc: 0 }); };
    turnos.forEach((t) => {
      const x = ficha(t), q = q1(t) ? x.a : x.b;
      x.sucs.add(t.sucursal); q.n++; q.m += tot(t); x.horas += Number(t.horas);
      if (esPan(t)) x.pan += tot(t);
      x.loc += Number(t.locomocion);
    });
    const r2 = [['Persona', 'Sucursales', 'Turnos 1ª quincena', 'Total 1ª quincena', 'Turnos 2ª quincena', 'Total 2ª quincena', 'Turnos del mes', 'Total del mes', 'Horas', 'Panadería', 'Locomoción']];
    Object.values(det).sort((a, b) => a.nombre.localeCompare(b.nombre)).forEach((x) =>
      r2.push([x.nombre, [...x.sucs].join(', '), x.a.n, Math.round(x.a.m), x.b.n, Math.round(x.b.m), x.a.n + x.b.n, Math.round(x.a.m + x.b.m), Math.round(x.horas * 100) / 100, Math.round(x.pan), Math.round(x.loc)]));
    XLSX.utils.book_append_sheet(libro, hojaBonita(r2), 'Detalle por persona');
    // 3) por función: 1ª quincena, 2ª quincena y total
    const FUN = { CAJA: 'Caja', ROTICERIA: 'Rotisería', REPONEDOR: 'Reponedor', ENCARGADO: 'Encargado', PANADERIA: 'Panadería', '': 'Sin definir' };
    const r3 = [['Función', 'Turnos 1ª quincena', 'Total 1ª quincena', 'Turnos 2ª quincena', 'Total 2ª quincena', 'Turnos del mes', 'Total del mes']];
    Object.keys(FUN).forEach((k) => {
      const a = t1.filter((t) => (t.funcion || '') === k), b = t2.filter((t) => (t.funcion || '') === k);
      if (!a.length && !b.length) return;
      r3.push([FUN[k], a.length, Math.round(suma(a, tot)), b.length, Math.round(suma(b, tot)), a.length + b.length, Math.round(suma(a, tot) + suma(b, tot))]);
    });
    XLSX.utils.book_append_sheet(libro, hojaBonita(r3), 'Por función');
    // 4) pagos del mes (cada pago indica su quincena)
    const r4 = [['Quincena', 'Persona', 'Monto pagado', 'Fecha de pago', 'Total de la quincena', 'Saldo', 'Observación']];
    pagos.sort((a, b) => String(a.quincena).localeCompare(String(b.quincena)) || String(a.nombre).localeCompare(String(b.nombre)))
      .forEach((a) => r4.push([a.quincena, a.nombre, Math.round(a.monto), a.fecha_pago || '', a.total_quincena != null ? Math.round(a.total_quincena) : '', a.saldo_despues != null ? Math.round(a.saldo_despues) : '', a.obs || '']));
    XLSX.utils.book_append_sheet(libro, hojaBonita(r4), 'Pagos del mes');
    XLSX.writeFile(libro, 'PartTime_' + mes + '_contabilidad.xlsx');
  }

  async function vistaReportes(v, mes) {
    mes = mes || hoy().slice(0, 7);
    const desde = mes + '-01', hasta = L.iso(new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0));
    const sucF = S.repSuc && S.repSuc !== 'TODAS' ? S.repSuc : null;
    const [turnosTodos, planesTodos] = await Promise.all([DB.turnos({ desde, hasta }), DB.plan({ desde, hasta })]);
    const turnos = turnosTodos.filter((t) => !sucF || t.sucursal === sucF);
    const planes = planesTodos.filter((p) => !sucF || p.sucursal === sucF);
    // comparación por local: mismo período del mes anterior (si el mes es el actual, hasta hoy)
    const [ay, am] = mes.split('-').map(Number), ultDia = (y, m) => new Date(y, m, 0).getDate();
    const pAy = am === 1 ? ay - 1 : ay, pAm = am === 1 ? 12 : am - 1, pMes = pAy + '-' + String(pAm).padStart(2, '0');
    const diaHoy = mes === hoy().slice(0, 7) ? Number(hoy().slice(8, 10)) : ultDia(ay, am);
    const dActual = Math.min(diaHoy, ultDia(ay, am)), dPrev = Math.min(diaHoy, ultDia(pAy, pAm));
    const prevDesde = pMes + '-01', prevHasta = pMes + '-' + String(dPrev).padStart(2, '0');
    const actDesde = mes + '-01', actHasta = mes + '-' + String(dActual).padStart(2, '0');
    const turnosPrev = await DB.turnos({ desde: prevDesde, hasta: prevHasta });
    // gasto por función: mes completo, y mes anterior completo para comparar
    const turnosMesAnt = (await DB.turnos({ desde: pMes + '-01', hasta: L.iso(new Date(pAy, pAm, 0)) }).catch(() => [])).filter((t) => !sucF || t.sucursal === sucF);
    const FUN_NOM = { CAJA: 'Caja', ROTICERIA: 'Rotisería', REPONEDOR: 'Reponedor', ENCARGADO: 'Encargado', PANADERIA: 'Panadería', '': 'Sin definir' };
    const porFun = (lista) => { const m = {}; lista.forEach((t) => { const k = t.funcion || ''; const x = m[k] || (m[k] = { n: 0, monto: 0 }); x.n++; x.monto += Number(t.total); }); return m; };
    const fa = porFun(turnos), fb = porFun(turnosMesAnt);
    const prevPers = {};
    turnosMesAnt.forEach((t) => { const k = L.normNombre(t.nombre); prevPers[k] = (prevPers[k] || 0) + Number(t.total); });
    // acumulado del año a la fecha, por sucursal
    const anio = (await DB.turnos({ desde: ay + '-01-01', hasta }).catch(() => [])).filter((t) => !sucF || t.sucursal === sucF);
    const accPor = {};
    visibles().forEach((x) => { accPor[x] = { n: 0, monto: 0 }; });
    anio.forEach((t) => { const x = accPor[t.sucursal]; if (x) { x.n++; x.monto += Number(t.total); } });
    const accTot = Object.values(accPor).reduce((a, x) => a + x.monto, 0);
    // presupuesto del mes por local: la administración lo cambia; lo ven quienes tienen Resumen o Reportes de planificación (SQL 33)
    const puedePres = tiene('VerResumen') || tiene('ReportesPlan');
    const presMes = puedePres ? await DB.presupuestos(mes).catch(() => []) : [];
    const gastoSuc = (s2) => turnos.filter((t) => t.sucursal === s2).reduce((a, t) => a + Number(t.total), 0);
    const esAdmin = !!S.perfil.admin;
    const filasPres = visibles().map((s2) => {
      const pr = (presMes.find((x) => x.sucursal === s2) || {}).monto || 0;
      const g = gastoSuc(s2);
      const pct = pr ? g / pr * 100 : null;
      const estado = pct === null ? '<span class="gris">Sin presupuesto</span>' : pct > 100 ? '<span class="mal">● Superado</span>' : pct >= 90 ? '<span class="aviso">● Cerca del límite</span>' : '<span class="ok">● Dentro</span>';
      return '<tr><td class="fuerte" data-t="Local">' + esc(s2) + '</td><td class="num" data-t="Presupuesto">' + (esAdmin ? '<input type="number" min="0" step="1000" data-pres="' + esc(s2) + '" value="' + pr + '" style="width:130px;text-align:right">' : pesoV(pr)) +
        '</td><td class="num" data-t="Gastado">' + pesoV(g) + '</td><td class="num" data-t="% usado">' + (pct === null ? '—' : pct.toFixed(0) + '%') + '</td><td data-t="Estado">' + estado + '</td></tr>';
    }).join('');
    const presHtml = '<section class="caja" style="margin-bottom:14px"><h2>Presupuesto del mes por local</h2><p class="nota" style="margin:0 0 8px">Aviso al llegar al 90% del presupuesto y alerta al superarlo.</p>' +
      '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Local</th><th class="num">Presupuesto</th><th class="num">Gastado</th><th class="num">% usado</th><th>Estado</th></tr></thead><tbody>' + filasPres + '</tbody></table></div>' +
      (esAdmin ? '<button type="button" class="btn ama" data-acc="guardar-pres" style="margin-top:10px">Guardar presupuesto</button>' : '') + '</section>';
    const accHtml = '<section class="caja" style="margin-bottom:14px"><h2>Acumulado del año (enero a la fecha)</h2>' +
      '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Sucursal</th><th class="num">Turnos</th><th class="num">Total</th><th class="num">% del total</th></tr></thead><tbody>' +
      Object.keys(accPor).map((k) => '<tr><td class="fuerte" data-t="Sucursal">' + esc(k) + '</td><td class="num" data-t="Turnos">' + accPor[k].n + '</td><td class="num fuerte" data-t="Total">' + pesoV(accPor[k].monto) + '</td><td class="num" data-t="% del total">' + (accTot ? (accPor[k].monto / accTot * 100).toFixed(1) : '0') + '%</td></tr>').join('') +
      '<tr style="font-weight:700"><td>Total</td><td class="num">' + anio.length + '</td><td class="num">' + pesoV(accTot) + '</td><td class="num">100%</td></tr></tbody></table></div></section>';
    const totFun = turnos.reduce((a, t) => a + Number(t.total), 0);
    const filasFun = Object.keys(FUN_NOM).filter((k) => fa[k] || fb[k]).map((k) => {
      const a = fa[k] || { n: 0, monto: 0 }, b = fb[k] || { n: 0, monto: 0 };
      const pct = b.monto ? (a.monto - b.monto) / b.monto * 100 : null;
      return '<tr><td class="fuerte" data-t="Función">' + esc(FUN_NOM[k]) + '</td><td class="num" data-t="Turnos">' + a.n + '</td><td class="num" data-t="Monto">' + pesoV(a.monto) +
        '</td><td class="num" data-t="% del total">' + (totFun ? (a.monto / totFun * 100).toFixed(1) : '0') + '%</td><td class="num" data-t="Mes anterior">' + pesoV(b.monto) +
        '</td><td class="num" data-t="Variación">' + (pct === null ? '—' : pctFlecha(pct)) + '</td></tr>';
    }).join('');
    const funcHtml = '<section class="caja" style="margin-bottom:14px"><h2>Gasto por función</h2><p class="nota" style="margin:0 0 8px">Cuánto se pagó en cada función este mes, comparado con el mes anterior completo.</p>' +
      '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Función</th><th class="num">Turnos</th><th class="num">Monto</th><th class="num">% del total</th><th class="num">Mes anterior</th><th class="num">Variación</th></tr></thead><tbody>' +
      (filasFun || '<tr><td colspan="6" class="nota">Sin turnos este mes.</td></tr>') + '</tbody></table></div></section>';
    const gasto = (lista, s, d1, d2) => lista.filter((t) => t.sucursal === s && t.fecha >= d1 && t.fecha <= d2).reduce((a, t) => a + Number(t.total), 0);
    const filasComp = visibles().map((s) => { const a = gasto(turnos, s, actDesde, actHasta), b = gasto(turnosPrev, s, prevDesde, prevHasta); return { s, a, b, sem: semaforo(a, b) }; });
    const compHtml = '<section class="caja" style="margin-bottom:14px"><h2>Gasto por local: mes anterior vs este mes</h2>' +
      '<p class="nota" style="margin:0 0 8px">Comparado con el mismo período: del 1 al ' + dActual + ' de ' + L.MESES[am - 1] + ' contra del 1 al ' + dPrev + ' de ' + L.MESES[pAm - 1] + '. ' + LEYENDA_SEMAFORO + '</p>' +
      '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Local</th><th class="num">Mes anterior</th><th class="num">Este mes</th><th class="num">Variación</th><th>Semáforo</th></tr></thead><tbody>' +
      filasSemaforo(filasComp) +
      '</tbody></table></div></section>';
    const porPer = new Map();
    turnos.forEach((t) => { const k = t.nombre; const x = porPer.get(k) || { nombre: k, turnos: 0, horas: 0, total: 0, sucs: new Set() }; x.turnos++; x.horas += Number(t.horas); x.total += Number(t.total); x.sucs.add(t.sucursal); porPer.set(k, x); });
    const porSuc = visibles().map((s) => { const ts = turnos.filter((t) => t.sucursal === s); return { s, n: ts.length, h: ts.reduce((a, t) => a + Number(t.horas), 0), tot: ts.reduce((a, t) => a + Number(t.total), 0) }; });
    const asis = new Map();
    planes.filter((p) => p.estado !== 'CANCELADO' && p.fecha <= hoy()).forEach((p) => { const x = asis.get(p.nombre) || { nombre: p.nombre, plan: 0, si: 0, no: 0, pend: 0 }; x.plan++; if (p.estado === 'ASISTIÓ') x.si++; else if (p.estado === 'NO ASISTIÓ') x.no++; else x.pend++; asis.set(p.nombre, x); });
    const costoPlan = planes.filter((p) => p.estado !== 'CANCELADO').reduce((a, p) => a + Number(p.total), 0);
    const costoReal = turnos.filter((t) => planes.some((p) => p.turno_id === t.id)).reduce((a, t) => a + Number(t.total), 0);
    const meses = []; for (let i = 0; i < 12; i++) { const d = new Date(Number(hoy().slice(0, 4)), Number(hoy().slice(5, 7)) - 1 - i, 1); meses.push([L.iso(d).slice(0, 7), L.MESES[d.getMonth()] + ' ' + d.getFullYear()]); }
    // panaderos: sus pagos se tratan aparte, así que van en una tabla propia
    const armarPersonas = (lista) => { const m = new Map(); lista.forEach((t) => { const k = t.nombre; const x = m.get(k) || { nombre: k, turnos: 0, horas: 0, total: 0, sucs: new Set() }; x.turnos++; x.horas += Number(t.horas); x.total += Number(t.total); x.sucs.add(t.sucursal); m.set(k, x); }); return [...m.values()].filter((x) => x.total > 0).sort((a, b) => b.total - a.total); };  // solo quienes tienen pagos asignados
    const pers = armarPersonas(turnos.filter((t) => t.funcion !== 'PANADERIA'));
    const persPan = armarPersonas(turnos.filter((t) => t.funcion === 'PANADERIA'));
    v.innerHTML = cabecera('Reportes', 'Resumen del mes y cumplimiento de la planificación.', '<label class="campo">Sucursal<select id="r-suc">' + opciones([['TODAS', 'Todas'], ['ANDES', 'ANDES'], ['ENCINAS', 'ENCINAS'], ['SAN MARTIN', 'SAN MARTIN']], S.repSuc || 'TODAS') + '</select></label>' + '<label class="campo">Mes<select id="r-mes">' + opciones(meses, mes) + '</select></label>' + (tiene('Exportar') ? '<button class="btn" data-acc="exportar">Descargar (Excel)</button><button class="btn" id="r-ficha">Ficha por persona (Excel)</button>' : '')) +
      compHtml + funcHtml + accHtml + (puedePres ? presHtml : '') + '<section class="tarjetas">' + porSuc.map((x) => tarjeta(x.s, pesoV(x.tot), x.n + ' turnos · ' + L.horasTxt(x.h) + ' h')).join('') + tarjeta('Planificado vs real', pesoV(costoReal), 'planificado ' + pesoV(costoPlan), true) + '</section>' +
      '<section class="rejilla"><div class="caja ancho2"><h2>Por persona</h2><div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Persona</th><th>Sucursales</th><th class="num">Turnos</th><th class="num">Horas</th><th class="num">Total</th><th class="num">Mes anterior</th><th class="num">Variación</th></tr></thead><tbody>' +
      pers.map((x) => { const ant = prevPers[L.normNombre(x.nombre)] || 0; return '<tr><td class="fuerte" data-t="Persona">' + esc(x.nombre) + '</td><td class="gris" data-t="Sucursales">' + esc([...x.sucs].join(', ')) + '</td><td class="num" data-t="Turnos">' + x.turnos + '</td><td class="num" data-t="Horas">' + L.horasTxt(x.horas) + '</td><td class="num fuerte" data-t="Total">' + pesoV(x.total) + '</td><td class="num" data-t="Mes anterior">' + pesoV(ant) + '</td><td class="num" data-t="Variación">' + (ant ? pctFlecha((x.total - ant) / ant * 100) : '—') + '</td></tr>'; }).join('') +
      '</tbody></table></div></div>' + (persPan.length ? '<div class="caja ancho2" style="margin-top:14px"><h2>Panadería · pagos aparte</h2><div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Persona</th><th>Sucursales</th><th class="num">Turnos</th><th class="num">Horas</th><th class="num">Total</th></tr></thead><tbody>' + persPan.map((x) => '<tr><td class="fuerte" data-t="Persona">' + esc(x.nombre) + '</td><td class="gris" data-t="Sucursales">' + esc([...x.sucs].join(', ')) + '</td><td class="num" data-t="Turnos">' + x.turnos + '</td><td class="num" data-t="Horas">' + L.horasTxt(x.horas) + '</td><td class="num fuerte" data-t="Total">' + pesoV(x.total) + '</td></tr>').join('') + '</tbody></table></div></div>' : '') + '<div class="caja"><h2>Asistencia a lo planificado</h2>' + (asis.size ? '<table class="tarjetas-movil"><thead><tr><th>Persona</th><th class="num">Plan.</th><th class="num">Asistió</th><th class="num">Faltó</th></tr></thead><tbody>' +
        [...asis.values()].sort((a, b) => b.no - a.no || b.plan - a.plan).map((x) => '<tr><td>' + esc(x.nombre) + '</td><td class="num">' + x.plan + '</td><td class="num">' + x.si + '</td><td class="num" style="color:' + (x.no ? 'var(--mal)' : 'inherit') + '">' + x.no + (x.pend ? ' <span class="nota">(' + x.pend + ' sin confirmar)</span>' : '') + '</td></tr>').join('') + '</tbody></table>' : '<p class="nota">No hay planificación en este mes.</p>') + '</div></section>';
    async function guardarPresupuestos(vv, m) {
      try {
        for (const i of [...vv.querySelectorAll('input[data-pres]')]) {
          const monto = L.num(i.value);
          if (!(monto >= 0)) return mensaje('El presupuesto de ' + i.dataset.pres + ' no es válido.', true);
          await DB.guardarPresupuesto({ mes: m, sucursal: i.dataset.pres, monto });
        }
        mensaje('Presupuesto guardado.');
        vistaReportes(vv, m);
      } catch (e) { falla(e); }
    }
    // ficha por persona: resumen, turnos del mes y TODOS los pagos (cualquier quincena, anulados incluidos)
    const btnFicha = $('#r-ficha', v);
    if (btnFicha) btnFicha.onclick = async () => {
      try {
        const [todosT, historico, todosA, pers] = await Promise.all([DB.turnos({ desde, hasta }), DB.turnos({ desde: '2000-01-01', hasta }), DB.abonos(), DB.personas().catch(() => [])]);
        const turnosMes = todosT.filter((t) => !sucF || t.sucursal === sucF);
        const clave = (n) => L.normNombre(n);
        const abonosDe = (n) => todosA.filter((a) => clave(a.nombre) === clave(n)).sort((x, y) => String(y.fecha_pago || '').localeCompare(String(x.fecha_pago || '')) || String(y.quincena).localeCompare(String(x.quincena)) || Number(y.id) - Number(x.id));
        const nombres = new Map();
        turnosMes.forEach((t) => { if (!nombres.has(clave(t.nombre))) nombres.set(clave(t.nombre), t.nombre); });
        todosA.filter((a) => String(a.quincena || '').slice(0, 7) === mes).forEach((a) => { if (!nombres.has(clave(a.nombre))) nombres.set(clave(a.nombre), a.nombre); });
        const resumen = [['Persona', 'RUT', 'Banco', 'Tipo de cuenta', 'N° de cuenta', 'Turnos del mes', 'Horas del mes', 'Total turnos del mes', 'Total turnos hasta fin de mes', 'Pagos vigentes hasta fin de mes', 'SALDO a fin de mes (turnos - pagos)']];
        const hojaT = [['Persona', 'Fecha', 'Sucursal', 'Entrada', 'Salida', 'Horas', 'Pago', 'Locomoción', 'Total']];
        const hojaP = [['Persona', 'Quincena que paga', 'Fecha de pago', 'N° pago', 'Monto', 'Estado']];
        [...nombres.values()].sort((a, b) => a.localeCompare(b, 'es')).forEach((nombre) => {
          const p = L.buscarPersona(pers, nombre, '') || {};
          const ts = turnosMes.filter((t) => clave(t.nombre) === clave(nombre)).sort((x, y) => String(x.fecha).localeCompare(String(y.fecha)));
          const ps = abonosDe(nombre);
          const totT = ts.reduce((a, t) => a + Number(t.total || 0), 0);
          const horas = ts.reduce((a, t) => a + Number(t.horas || 0), 0);
          const totP = ps.filter((a) => a.estado === 'VIGENTE').reduce((a, x) => a + Number(x.monto || 0), 0);
          const tHist = historico.filter((t) => clave(t.nombre) === clave(nombre)).reduce((a, t) => a + Number(t.total || 0), 0);
          const pHist = ps.filter((a) => a.estado === 'VIGENTE' && String(a.quincena || '').slice(0, 7) <= mes).reduce((a, x) => a + Number(x.monto || 0), 0);
          resumen.push([nombre, p.rut || '', p.banco || '', p.tipo_cuenta || '', p.cuenta || '', ts.length, horas, totT, tHist, pHist, tHist - pHist]);
          ts.forEach((t) => hojaT.push([nombre, L.fechaTxt(t.fecha), t.sucursal, t.entrada, t.salida, Number(t.horas || 0), Number(t.pago || 0), Number(t.locomocion || 0), Number(t.total || 0)]));
          ps.forEach((a) => hojaP.push([nombre, a.quincena, a.fecha_pago ? L.fechaTxt(a.fecha_pago) : 'sin fecha registrada', a.id, Number(a.monto || 0), a.estado === 'ANULADO' ? 'ANULADO' : 'VIGENTE']));
        });
        descargarLibroVarias('PartTime_Ficha_' + mes + '.csv', [{ nombre: 'Resumen', filas: resumen }, { nombre: 'Turnos', filas: hojaT }, { nombre: 'Pagos', filas: hojaP }]);
      } catch (e) { falla(e); }
    };
    $('#r-mes', v).onchange = (e) => vistaReportes(v, e.target.value);
    $('#r-suc', v).onchange = (e) => { S.repSuc = e.target.value; vistaReportes(v, mes); };
    v.onclick = (ev) => {
      if (ev.target.closest('[data-acc=guardar-pres]')) { guardarPresupuestos(v, mes); return; }
      if (!ev.target.closest('[data-acc=exportar]')) return;
      exportarMensualXlsx(mes, turnos, visibles(), pers, persPan);
    };
  }

  // ================================================================== HISTORIAL
  const CAMPOS_VISTOS = ['detalle', 'fecha', 'sucursal', 'nombre', 'entrada', 'salida', 'colacion', 'pago', 'locomocion', 'obs', 'estado', 'monto', 'quincena', 'comprobante', 'motivo', 'dotacion', 'activo', 'banco', 'cuenta', 'rut', 'permisos', 'admin'];
  function detalleHist(h) {
    const o = h.antes || {}, n = h.despues || {};
    const fmt = (k, x) => x == null ? '' : typeof x === 'object' ? JSON.stringify(x) : (['pago', 'locomocion', 'monto'].indexOf(k) >= 0 ? L.peso(x) : String(x));
    if (h.antes && h.despues) return CAMPOS_VISTOS.filter((k) => JSON.stringify(o[k]) !== JSON.stringify(n[k]) && (k in n)).map((k) => k + ': ' + fmt(k, o[k]) + ' → ' + fmt(k, n[k])).join(' · ');
    const x = h.despues || h.antes || {};
    return CAMPOS_VISTOS.filter((k) => k in x && x[k] !== '' && x[k] != null && ['nombre', 'sucursal', 'fecha'].indexOf(k) < 0).map((k) => k + ': ' + fmt(k, x[k])).join(' · ');
  }
  async function vistaHistorial(v, texto, dias) {
    const d = Number(dias || S.histDias || 90); S.histDias = d;
    const lista = await DB.historial({ desde: L.sumarDias(hoy(), -d) + 'T00:00:00', limite: 2000 });
    const t = L.normNombre(texto || '');
    const vis = lista.filter((h) => !t || L.normNombre([h.usuario, h.accion, h.sucursal, h.persona, h.ref_id].join(' ')).includes(t)).slice(0, 400);
    const tipo = (a) => /ELIMIN|ANULADO|INASIST|CANCEL/.test(a) ? 'mal' : /MODIF/.test(a) ? 'aviso' : 'ok';
    v.innerHTML = cabecera('Historial de cambios', 'Todo ingreso, cambio, eliminación y pago queda anotado automáticamente y no se puede borrar.') +
      '<section class="zona"><div class="caja"><div class="botones"><label class="campo"><span class="sr">Período</span><select id="h-dias">' + [30, 90, 365].map((n) => '<option value="' + n + '"' + (n === d ? ' selected' : '') + '>Últimos ' + n + ' días</option>').join('') + '</select></label>' + (S.perfil.admin ? '<button class="btn" id="h-rev" type="button">Revisar datos</button>' : '') + '</div><label class="campo"><span class="sr">Buscar</span><input type="search" id="h-txt" placeholder="Buscar por persona, usuario, acción o sucursal" value="' + esc(texto || '') + '"></label>' +
      '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Cuándo</th><th>Usuario</th><th>Acción</th><th>Sucursal</th><th>Persona</th><th>Detalle</th></tr></thead><tbody>' +
      vis.map((h) => { const d = new Date(h.cuando); return '<tr><td class="gris" data-t="Cuándo" style="white-space:nowrap">' + d.toLocaleDateString('es-CL') + ' ' + d.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' }) + '</td><td data-t="Usuario">' + esc(h.usuario) + '</td><td data-t="Acción">' + est(h.accion, tipo(h.accion)) + '</td><td data-t="Sucursal">' + esc(h.sucursal) + '</td><td class="fuerte" data-t="Persona">' + esc(h.persona) + (h.fecha_reg ? '<div class="nota">' + L.fechaTxt(h.fecha_reg) + '</div>' : '') + '</td><td data-t="Detalle" style="font-size:13px;max-width:460px">' + esc(detalleHist(h)) + '</td></tr>'; }).join('') +
      '</tbody></table>' + (vis.length ? '' : '<div class="vacio">Sin movimientos.</div>') + '</div></div></section>';
    $('#h-dias', v).onchange = (e) => vistaHistorial(v, $('#h-txt', v).value, Number(e.target.value));
    if ($('#h-rev', v)) $('#h-rev', v).onclick = () => revisarDatos();
    let tt; $('#h-txt', v).oninput = (e) => { clearTimeout(tt); tt = setTimeout(() => vistaHistorial(v, e.target.value).then(() => { const i = $('#h-txt', v); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }), 300); };
  }

  const fechaCorta = (s) => { const [y, m, d] = String(s).split('-'); return d + '-' + m + '-' + y; };
  // ================================================================== TABLERO (inicio)
  async function vistaTablero(v) {
    const h = hoy(), mes = h.slice(0, 7), dAct = Number(h.slice(8, 10));
    const [ay, am] = mes.split('-').map(Number), ultDia = (y, m) => new Date(y, m, 0).getDate(), pad2 = (n) => String(n).padStart(2, '0');
    const pAy = am === 1 ? ay - 1 : ay, pAm = am === 1 ? 12 : am - 1, pMes = pAy + '-' + pad2(pAm);
    const dPrev = Math.min(dAct, ultDia(pAy, pAm));
    const nAy = am === 12 ? ay + 1 : ay, nAm = am === 12 ? 1 : am + 1;
    const enQ1 = dAct <= 15;
    const sigD = enQ1 ? mes + '-16' : nAy + '-' + pad2(nAm) + '-01';
    const sigH = enQ1 ? mes + '-' + pad2(ultDia(ay, am)) : nAy + '-' + pad2(nAm) + '-15';
    // lo planificado desde hoy hasta el fin de la próxima quincena (incluye lo que queda de la quincena en curso)
    const finActual = enQ1 ? mes + '-15' : mes + '-' + pad2(ultDia(ay, am));
    const [tAct, tPrev, planes] = await Promise.all([
      DB.turnos({ desde: mes + '-01', hasta: h }), DB.turnos({ desde: pMes + '-01', hasta: pMes + '-' + pad2(dPrev) }),
      DB.plan({ desde: h, hasta: sigH }).catch(() => []) ]);
    // solo lo pendiente: planificado y aún no cumplido (cuando pasa el día o se confirma, sale del recuadro)
    const pendPlan = planes.filter((p) => p.estado === 'PLANIFICADO' && p.fecha >= h);
    const pendActual = pendPlan.filter((p) => p.fecha <= finActual);
    const pendSig = pendPlan.filter((p) => p.fecha > finActual);
    const sumPend = (lista) => lista.reduce((a, p) => a + Number(p.total), 0);
    const gasto = (lista, s) => lista.filter((t) => !s || t.sucursal === s).reduce((a, t) => a + Number(t.total), 0);
    // part-time del mes: turnos y pagos, de mayor a menor
    // panaderos: sus pagos van aparte (igual que en Reportes)
    const armarPers = (lista) => { const m = new Map(); lista.forEach((t) => { const k = L.normNombre(t.nombre); const x = m.get(k) || { nombre: t.nombre, turnos: 0, horas: 0, total: 0, sucs: new Set() }; x.turnos++; x.horas += Number(t.horas); x.total += Number(t.total); x.sucs.add(t.sucursal); m.set(k, x); }); return [...m.values()].sort((a, b) => (b.turnos - a.turnos) || (b.total - a.total)); };
    const ranking = armarPers(tAct.filter((t) => t.funcion !== 'PANADERIA')).slice(0, 30);
    const rankingPan = armarPers(tAct.filter((t) => t.funcion === 'PANADERIA'));
    const filaRank = (x) => '<tr><td class="fuerte" data-t="Persona">' + esc(x.nombre) + '</td><td class="gris" data-t="Sucursales">' + esc([...x.sucs].join(', ')) + '</td><td class="num" data-t="Turnos">' + x.turnos + '</td><td class="num" data-t="Horas">' + L.horasTxt(x.horas) + '</td><td class="num fuerte" data-t="Pagos del mes">' + pesoV(x.total) + '</td></tr>';
    const tablaRank = (lista) => '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Persona</th><th>Sucursales</th><th class="num">Turnos</th><th class="num">Horas</th><th class="num">Pagos del mes</th></tr></thead><tbody>' + lista.map(filaRank).join('') + '</tbody></table></div>';
    const panPanaderia = rankingPan.length ? '<section class="caja" style="margin-top:14px"><h2>Panadería · pagos aparte</h2>' + tablaRank(rankingPan) + '</section>' : '';

    // gráficos: gasto por local (este mes contra el anterior) y gasto de los últimos 6 meses
    const meses6 = [];
    const iniSeis = (() => { let y = ay, m = am - 5; while (m <= 0) { m += 12; y--; } return y + '-' + pad2(m) + '-01'; })();
    const seis = await DB.turnos({ desde: iniSeis, hasta: h }).catch(() => []);
    for (let i = 5; i >= 0; i--) { let y = ay, m = am - i; while (m <= 0) { m += 12; y--; } const k = y + '-' + pad2(m); meses6.push([k, L.MESES[m - 1].slice(0, 3), seis.filter((t) => t.fecha.slice(0, 7) === k).reduce((a, t) => a + Number(t.total), 0)]); }
    const maxM = Math.max(1, ...meses6.map((m) => m[2]));
    const columnas = '<div class="columnas">' + meses6.map((m) => '<div class="col"><b>' + pesoV(m[2]) + '</b><i style="height:' + (m[2] / maxM * 70).toFixed(1) + '%' + (m[0] === mes ? ';opacity:.6' : '') + '"></i><span>' + m[1] + (m[0] === mes ? ' (hasta hoy)' : '') + '</span></div>').join('') + '</div>';

    const sumAct = gasto(tAct), sumPrev = gasto(tPrev), sumPlan = planes.filter((p) => p.estado !== 'CANCELADO').reduce((a, p) => a + Number(p.total), 0);
    // separación part-time / panadería (mismo período) y mes anterior completo (todos los días)
    const subTotal = (lista, pan) => lista.filter((t) => (t.funcion === 'PANADERIA') === pan).reduce((a, t) => a + Number(t.total), 0);
    const parAct = subTotal(tAct, false), parPrev = subTotal(tPrev, false), panAct = subTotal(tAct, true), panPrev = subTotal(tPrev, true);
    const varTxt = (a, b) => b ? pctFlecha((a - b) / b * 100) + ' vs mismo período' : 'sin base de comparación';
    const turnosFull = seis.filter((t) => String(t.fecha).slice(0, 7) === pMes);
    const sumPrevFull = turnosFull.reduce((a, t) => a + Number(t.total), 0);
    const filas = visibles().map((s) => { const a = gasto(tAct, s), b = gasto(tPrev, s); return { s, a, b, sem: semaforo(a, b) }; });
    const maxL = Math.max(1, ...filas.map((x) => Math.max(x.a, x.b)));
    const barrasLocal = '<div class="barras">' + filas.map((x) => '<div class="barra-fila"><span class="fuerte">' + esc(x.s) + '</span><div><div class="barra"><i style="width:' + (x.b / maxL * 100).toFixed(1) + '%;background:#9FB3CA"></i></div><div class="barra" style="margin-top:4px"><i style="width:' + (x.a / maxL * 100).toFixed(1) + '%"></i></div></div><span class="num">' + pesoV(x.a) + '</span></div>').join('') + '</div><p class="nota" style="margin-top:8px">Gris: mes anterior · Azul: este mes</p>';
    const rojos = filas.filter((x) => x.sem.cls === 'mal').length;
    // presupuesto contra lo real: gastado hasta hoy y proyección al cierre del mes
    const presMes = await DB.presupuestos(mes).catch(() => []);
    const diasMes = ultDia(ay, am);
    const filasPres = visibles().map((s2) => {
      const pr = (presMes.find((x) => x.sucursal === s2) || {}).monto || 0;
      const g = gasto(tAct, s2);
      const proy = dAct >= 5 ? g / dAct * diasMes : null;
      const pct = pr ? g / pr * 100 : null;
      const pctProy = pr && proy !== null ? proy / pr * 100 : null;
      const estado = pct === null ? '<span class="gris">Sin presupuesto</span>' : pct > 100 ? '<span class="mal">● Superado</span>' : pct >= 90 ? '<span class="aviso">● Cerca del límite</span>' : '<span class="ok">● Dentro</span>';
      const proyTxt = proy === null ? '<span class="gris">desde el día 5</span>' : pctProy === null ? pesoV(proy) : (pctProy > 100 ? '<span class="mal">' : '<span class="ok">') + pesoV(proy) + ' (' + pctProy.toFixed(0) + '%)</span>';
      const barra = pct === null ? '' : '<div style="height:8px;border-radius:6px;background:var(--linea);overflow:hidden;margin-top:4px"><i style="display:block;height:100%;width:' + Math.min(pct, 100).toFixed(1) + '%;background:' + (pct > 100 ? '#B42318' : pct >= 90 ? '#D99A00' : '#1F7A4A') + '"></i></div>';
      return '<tr><td class="fuerte" data-t="Local">' + esc(s2) + '</td><td class="num" data-t="Presupuesto">' + pesoV(pr) + '</td><td class="num" data-t="Gastado">' + pesoV(g) + '</td><td class="num" data-t="% usado">' + (pct === null ? '—' : pct.toFixed(0) + '%') + barra + '</td><td class="num" data-t="Proyección al cierre">' + proyTxt + '</td><td data-t="Estado">' + estado + '</td></tr>';
    }).join('');
    // tendencia de 3 meses por local: últimos tres meses completos y mes actual hasta hoy
    const mesK = (n) => { let y = ay, m = am - n; while (m <= 0) { m += 12; y--; } return y + '-' + pad2(m); };
    const k3 = [mesK(3), mesK(2), mesK(1)];
    const etiq = k3.map((k) => L.MESES[Number(k.slice(5)) - 1]);
    const gastoMesT = (k, s2) => seis.filter((t) => String(t.fecha).slice(0, 7) === k && (!s2 || t.sucursal === s2)).reduce((a, t) => a + Number(t.total), 0);
    const filasTend = visibles().map((s2) => {
      const v3 = k3.map((k) => gastoMesT(k, s2));
      const act = gasto(tAct, s2);
      const pct = v3[0] ? (v3[2] - v3[0]) / v3[0] * 100 : null;
      return '<tr><td class="fuerte" data-t="Local">' + esc(s2) + '</td>' + v3.map((v, i) => '<td class="num" data-t="' + esc(etiq[i]) + '">' + pesoV(v) + '</td>').join('') +
        '<td class="num" data-t="Mes actual (hasta hoy)">' + pesoV(act) + '</td><td data-t="Tendencia">' + (pct === null ? '<span class="gris">Sin base</span>' : pctFlecha(pct)) + '</td></tr>';
    }).join('');
    const tendTablero = '<section class="caja" style="margin-top:14px"><h2>Tendencia de los últimos 3 meses</h2><p class="nota" style="margin:0 0 8px">Meses completos. La flecha compara el último mes completo con el de hace tres meses: rojo si sube, verde si baja.</p>' +
      '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Local</th>' + etiq.map((e) => '<th class="num">' + esc(e) + '</th>').join('') + '<th class="num">Mes actual (hasta hoy)</th><th>Tendencia</th></tr></thead><tbody>' + filasTend + '</tbody></table></div></section>';
    const presTablero = '<section class="caja" style="margin-top:14px"><h2>Presupuesto contra lo real</h2><p class="nota" style="margin:0 0 8px">Gastado hasta hoy y proyección al cierre del mes, calculada desde el día 5 con el ritmo de gasto de este mes.</p>' +
      '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Local</th><th class="num">Presupuesto</th><th class="num">Gastado</th><th class="num">% usado</th><th class="num">Proyección al cierre</th><th>Estado</th></tr></thead><tbody>' + filasPres + '</tbody></table></div></section>';
    // costo promedio por turno: gasto / cantidad de turnos, este mes hasta hoy contra el mismo período del mes anterior
    const cantT = (lista, s2) => lista.filter((t) => !s2 || t.sucursal === s2).length;
    const promT = (lista, s2) => { const n = cantT(lista, s2); return n ? gasto(lista, s2) / n : null; };
    const filaCosto = (s2, etiqueta) => {
      const pa = promT(tAct, s2), pp = promT(tPrev, s2);
      const varTxt = pa === null || pp === null ? '<span class="gris">Sin base</span>' : pctFlecha((pa - pp) / pp * 100);
      return '<tr><td class="fuerte" data-t="Local">' + esc(etiqueta || s2) + '</td><td class="num" data-t="Turnos este mes">' + cantT(tAct, s2) + '</td><td class="num" data-t="Costo este mes">' + pesoV(gasto(tAct, s2)) + '</td><td class="num fuerte" data-t="Promedio por turno">' + (pa === null ? '—' : pesoV(pa)) + '</td><td class="num" data-t="Promedio mes anterior">' + (pp === null ? '—' : pesoV(pp)) + '</td><td data-t="Variación">' + varTxt + '</td></tr>';
    };
    const costoTablero = '<section class="caja" style="margin-top:14px"><h2>Costo promedio por turno</h2><p class="nota" style="margin:0 0 8px">Gasto dividido por la cantidad de turnos. Este mes va hasta hoy y se compara con el mismo período del mes anterior.</p>' +
      '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Local</th><th class="num">Turnos este mes</th><th class="num">Costo este mes</th><th class="num">Promedio por turno</th><th class="num">Promedio mes anterior</th><th>Variación</th></tr></thead><tbody>' +
      visibles().map((s2) => filaCosto(s2)).join('') + (visibles().length > 1 ? filaCosto(null, 'TOTAL') : '') +
      '</tbody></table></div></section>';
    // cumplimiento de la planificación: asistió / planificados hasta hoy (sin cancelados)
    const planMes = await DB.plan({ desde: mes + '-01', hasta: h }).catch(() => []);
    const cumpl = (s2) => {
      const ps = planMes.filter((p) => (!s2 || p.sucursal === s2) && p.estado !== 'CANCELADO');
      const asis = ps.filter((p) => p.estado === 'ASISTIÓ').length, no = ps.filter((p) => p.estado === 'NO ASISTIÓ').length, pend = ps.filter((p) => p.estado === 'PLANIFICADO').length;
      return { n: ps.length, asis, no, pend, pct: ps.length ? asis / ps.length * 100 : null };
    };
    const filaCumpl = (s2, etiqueta) => {
      const c = cumpl(s2);
      const pctTxt = c.pct === null ? '<span class="gris">Sin planificación</span>' : '<span class="' + (c.pct >= 90 ? 'ok' : c.pct >= 75 ? 'aviso' : 'mal') + ' fuerte">' + c.pct.toFixed(0) + '%</span>';
      return '<tr><td class="fuerte" data-t="Local">' + esc(etiqueta || s2) + '</td><td class="num" data-t="Planificados">' + c.n + '</td><td class="num" data-t="Asistió">' + c.asis + '</td><td class="num" data-t="No asistió">' + c.no + '</td><td class="num" data-t="Por confirmar">' + c.pend + '</td><td class="num" data-t="Cumplimiento">' + pctTxt + '</td></tr>';
    };
    const cumplTablero = '<section class="caja" style="margin-top:14px"><h2>Cumplimiento de la planificación</h2><p class="nota" style="margin:0 0 8px">Turnos planificados de este mes hasta hoy. Verde: 90% o más · Amarillo: 75% a 89% · Rojo: menos de 75%. Los “por confirmar” cuentan como no cumplidos hasta que se confirme su asistencia.</p>' +
      '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Local</th><th class="num">Planificados</th><th class="num">Asistió</th><th class="num">No asistió</th><th class="num">Por confirmar</th><th class="num">Cumplimiento</th></tr></thead><tbody>' +
      visibles().map((s2) => filaCumpl(s2)).join('') + (visibles().length > 1 ? filaCumpl(null, 'TOTAL') : '') +
      '</tbody></table></div></section>';
    v.innerHTML = cabecera('Tablero', 'Indicadores del mes: gasto por local comparado con el mismo período del mes anterior.') +
      '<section class="tarjetas">' +
      tarjeta('Gasto de este mes', pesoV(sumAct), tAct.length + ' turnos · ' + (sumPrev ? pctFlecha((sumAct - sumPrev) / sumPrev * 100) + ' vs mes anterior' : 'sin base de comparación')) +
      tarjeta('Mismo período mes anterior', pesoV(sumPrev), 'del 1 al ' + dPrev + ' de ' + L.MESES[pAm - 1]) +
      '<div class="tarjeta" style="background:#F1F5F9;border-color:#CBD5E1;box-shadow:none"><span>Mes anterior completo</span><span class="cifra">' + pesoV(sumPrevFull) + '</span><small>' + esc('del 1 al ' + ultDia(pAy, pAm) + ' de ' + L.MESES[pAm - 1] + ' · ' + turnosFull.length + ' turnos') + '</small></div>' +
      tarjeta('Part-time este mes', pesoV(parAct), varTxt(parAct, parPrev) + ' (' + pesoV(parPrev) + ')') +
      tarjeta('Panadería este mes', pesoV(panAct), varTxt(panAct, panPrev) + ' (' + pesoV(panPrev) + ')') +
      tarjeta('Planificado por cumplir', pesoV(sumPend(pendPlan)), pendActual.length + ' en esta quincena (' + pesoV(sumPend(pendActual)) + ') · ' + pendSig.length + ' en la próxima (' + pesoV(sumPend(pendSig)) + ')', true) +
      tarjeta('Locales en rojo', String(rojos), rojos ? 'más de 15% sobre el mes anterior' : 'ninguno', false) +
      '</section>' +
      '<section class="caja" style="margin-top:14px"><h2>Gasto por local</h2>' +
      '<p class="nota" style="margin:0 0 8px">' + LEYENDA_SEMAFORO + '</p>' +
      '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Local</th><th class="num">Mes anterior</th><th class="num">Este mes</th><th class="num">Variación</th><th>Semáforo</th></tr></thead><tbody>' +
      filasSemaforo(filas) +
      '</tbody></table></div></section>' +
      tendTablero + costoTablero + cumplTablero + presTablero + '<section class="caja" style="margin-top:14px"><h2>Gasto por local: este mes contra el anterior</h2>' + barrasLocal + '</section>' +
      '<section class="caja" style="margin-top:14px"><h2>Gasto de los últimos 6 meses</h2>' + columnas + '</section>' +
      '<section class="caja" style="margin-top:14px"><h2>Part-time del mes: turnos y pagos</h2>' +
      (ranking.length ? '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Persona</th><th>Sucursales</th><th class="num">Turnos</th><th class="num">Horas</th><th class="num">Pagos del mes</th></tr></thead><tbody>' +
      ranking.map((x) => '<tr><td class="fuerte" data-t="Persona">' + esc(x.nombre) + '</td><td class="gris" data-t="Sucursales">' + esc([...x.sucs].join(', ')) + '</td><td class="num" data-t="Turnos">' + x.turnos + '</td><td class="num" data-t="Horas">' + L.horasTxt(x.horas) + '</td><td class="num fuerte" data-t="Pagos del mes">' + pesoV(x.total) + '</td></tr>').join('') +
      '</tbody></table></div>' : '<p class="nota" style="margin:0">No hay turnos registrados este mes.</p>') + '</section>' + panPanaderia;
  }

  // revisión para la administración: registros que conviene mirar (último año)
  async function revisarDatos() {
    const desde = L.sumarDias(hoy(), -365);
    const [ts, ps] = await Promise.all([DB.turnos({ desde }), DB.personas().catch(() => [])]);
    const conocidos = new Set();
    ps.forEach((p) => { conocidos.add(L.normNombre(p.nombre)); String(p.variantes || '').split('|').forEach((x) => { if (x.trim()) conocidos.add(L.normNombre(x)); }); });
    const vistos = new Set(), avisos = [];
    for (const t of ts) {
      const k = t.fecha + '|' + t.sucursal + '|' + L.normNombre(t.nombre);
      const motivos = [];
      if (vistos.has(k)) motivos.push('Repetido el mismo día y sucursal');
      vistos.add(k);
      if (Number(t.pago) + Number(t.locomocion) === 0) motivos.push('Sin pago ni locomoción');
      if (L.calcHoras(t.entrada, t.salida, t.colacion) > 14) motivos.push('Más de 14 horas');
      if (!conocidos.has(L.normNombre(t.nombre))) motivos.push('Persona que no está en la base');
      motivos.forEach((m) => avisos.push([t.fecha, t.sucursal, t.nombre, m]));
    }
    const filas = avisos.slice(0, 200).map((a) => '<tr><td>' + esc(fechaCorta(a[0])) + '</td><td>' + esc(a[1]) + '</td><td>' + esc(a[2]) + '</td><td>' + esc(a[3]) + '</td></tr>').join('');
    const html = avisos.length
      ? '<p class="nota" style="margin:0 0 8px">' + avisos.length + ' aviso(s) en el último año. Solo se muestra; no se cambia nada.</p><div class="tabla-caja"><table><thead><tr><th>Fecha</th><th>Sucursal</th><th>Persona</th><th>Motivo</th></tr></thead><tbody>' + filas + '</tbody></table></div>'
      : '<p style="margin:0">No hay registros para revisar en el último año.</p>';
    await dialogo('Revisar datos', html, { boton: 'Cerrar', sinCancelar: true });
  }

  // ================================================================== USUARIOS Y ROLES
  function casillasPermisos(marcados, habilitado) {
    return L.GRUPOS_PERMISOS.map(([g, ps]) => '<fieldset style="border:0;padding:0;margin:0 0 6px"><legend class="nota" style="font-weight:700;padding:6px 0 2px">' + esc(g) + '</legend>' +
      ps.map(([k, t]) => '<label class="check"><input type="checkbox" data-multi="1" name="perm_' + k + '" data-perm="' + k + '"' + (marcados.indexOf(k) >= 0 ? ' checked' : '') + (habilitado(k) ? '' : ' disabled') + '> ' + esc(t) + '</label>').join('') + '</fieldset>').join('');
  }
  const permisosMarcados = (d) => L.conDependencias(L.PERMISOS.map(([k]) => k).filter((k) => d['perm_' + k] === 'on'));
  async function vistaUsuarios(v, pestana) {
    pestana = pestana || 'usuarios';
    const [lista, roles] = await Promise.all([DB.perfiles(), DB.roles()]);
    const nombreRol = (id) => id === 'admin' ? 'Administrador' : ((roles.find((r) => r.id === id) || {}).nombre || id);
    const mios = S.perfil.admin ? L.PERMISOS.map(([k]) => k) : (S.perfil.permisos || []);
    let cuerpo;
    if (pestana === 'usuarios') {
      cuerpo = '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Usuario</th><th>Nombre</th><th>Rol</th><th>Sucursal</th><th class="num">Permisos</th><th>Estado</th><th></th></tr></thead><tbody>' +
        lista.map((p) => '<tr><td class="fuerte" data-t="Usuario">' + esc(p.usuario) + '</td><td data-t="Nombre">' + esc(p.nombre) + '</td><td data-t="Rol">' + (p.admin ? est('Administrador', 'info') : esc(nombreRol(p.rol))) + '</td><td data-t="Sucursal">' + esc(p.sucursal || 'Oficina') + '</td>' +
          '<td class="num" data-t="Permisos">' + (p.admin ? 'todos' : (p.permisos || []).length) + '</td><td data-t="Estado">' + (p.activo ? est('Activo', 'ok') : est('Desactivado', 'neu')) + '</td>' +
          '<td data-t="">' + (S.perfil.admin || !p.admin ? '<button class="btn chico" data-acc="editar" data-id="' + p.id + '">Editar</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>' +
        (S.perfil.admin ? '<div class="botones"><button class="btn ama" data-acc="nuevo">Nuevo usuario</button></div>' : '');
    } else {
      cuerpo = '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Rol</th><th class="num">Permisos</th><th class="num">Usuarios</th><th></th></tr></thead><tbody>' +
        '<tr><td class="fuerte" data-t="Rol">Administrador</td><td class="num" data-t="Permisos">todos</td><td class="num" data-t="Usuarios">' + lista.filter((p) => p.admin).length + '</td><td class="gris" data-t="">fijo</td></tr>' +
        roles.map((r) => '<tr><td class="fuerte" data-t="Rol">' + esc(r.nombre) + (r.sistema ? ' <span class="nota">(base)</span>' : '') + '</td><td class="num" data-t="Permisos">' + r.permisos.length + '</td><td class="num" data-t="Usuarios">' + lista.filter((p) => p.rol === r.id).length + '</td>' +
          '<td data-t=""><div class="botones"><button class="btn chico" data-acc="rol" data-id="' + esc(r.id) + '">Editar</button>' + (!r.sistema ? '<button class="btn chico peligro" data-acc="borrarrol" data-id="' + esc(r.id) + '">Borrar</button>' : '') + '</div></td></tr>').join('') +
        '</tbody></table></div><div class="botones"><button class="btn ama" data-acc="rol" data-id="">Nuevo rol</button></div>' +
        '<p class="nota">Un rol es una plantilla de permisos. Cambiarlo NO cambia a los usuarios que ya lo tienen: al editar un usuario y elegir el rol se cargan sus permisos.</p>';
    }
    v.innerHTML = cabecera('Usuarios y permisos', S.perfil.admin ? 'Roles y permisos iguales a los del programa de escritorio.' : 'Puedes dar a otros solo los permisos que tú tienes.') +
      '<section class="zona"><div class="caja">' + (S.perfil.admin ? '<div class="pestanas" role="tablist"><button type="button" role="tab" data-acc="pest" data-p="usuarios" aria-selected="' + (pestana === 'usuarios') + '">Usuarios</button><button type="button" role="tab" data-acc="pest" data-p="roles" aria-selected="' + (pestana === 'roles') + '">Roles</button></div>' : '') +
      cuerpo + '</div></section>';
    v.onclick = async (ev) => {
      const b = ev.target.closest('[data-acc]'); if (!b) return;
      if (b.dataset.acc === 'pest') return vistaUsuarios(v, b.dataset.p);
      if (b.dataset.acc === 'nuevo') {
        const opcionesRol = [['admin', 'Administrador (todo)']].concat(roles.map((r) => [r.id, r.nombre]));
        const r = await dialogo('Nuevo usuario', '<div class="campos2"><label class="campo">Usuario (para entrar)<input name="usuario" required autocomplete="off" placeholder="ej. andes2"></label>' +
          '<label class="campo">Nombre<input name="nombre" required></label></div>' +
          '<label class="campo">Clave inicial (mínimo 8 caracteres)<input name="clave" type="password" required minlength="8" autocomplete="new-password"></label>' +
          '<div class="campos2"><label class="campo">Rol<select name="rol">' + opciones(opcionesRol, 'sucursal') + '</select></label>' +
          '<label class="campo">Sucursal<select name="sucursal">' + opciones([['', 'Oficina (ninguna)']].concat(L.SUCURSALES.map((s) => [s, s])), '') + '</select></label></div>' +
          '<p class="nota" style="margin:0 0 6px">La cuenta queda con correo <b>usuario@' + esc((window.CONFIG_PARTTIME || {}).dominio || 'parttime.duckmarket.cl') + '</b>. Cambia la clave después desde la web, si quieres.</p>' +
          '<div id="perms" style="max-height:36vh;overflow:auto;border-top:1px solid var(--linea);padding-top:4px">' + casillasPermisos([], (k) => mios.indexOf(k) >= 0) + '</div>', {
          boton: 'Crear usuario',
          alAbrir: (f) => {
            const pintar = () => { const adm = f.rol.value === 'admin'; f.querySelectorAll('[data-perm]').forEach((c) => { c.disabled = adm || mios.indexOf(c.dataset.perm) < 0; }); $('#perms', f).style.opacity = adm ? '.45' : '1'; };
            f.rol.addEventListener('change', () => {
              const rr = roles.find((x) => x.id === f.rol.value);
              if (rr) f.querySelectorAll('[data-perm]').forEach((c) => { c.checked = rr.permisos.indexOf(c.dataset.perm) >= 0 && mios.indexOf(c.dataset.perm) >= 0; });
              pintar();
            });
            pintar();
          },
          validar: (d, f) => {
            f.querySelectorAll('[data-perm]:disabled').forEach((c) => { if (c.checked) d['perm_' + c.dataset.perm] = 'on'; });
            if (d.rol !== 'admin' && !d.sucursal) return 'Elige la sucursal del usuario.';
            return DB.crearUsuario({ usuario: d.usuario, nombre: d.nombre, clave: d.clave, rol: d.rol, sucursal: d.sucursal || null, permisos: permisosMarcados(d) }).then(() => null);
          }
        });
        if (r) { mensaje('Usuario creado. Ya puede entrar con su usuario y clave.'); vistaUsuarios(v, 'usuarios'); }
      }
      if (b.dataset.acc === 'editar') {
        const p = lista.find((x) => x.id === b.dataset.id);
        const opcionesRol = (S.perfil.admin ? [['admin', 'Administrador (todo)']] : []).concat(roles.map((r) => [r.id, r.nombre]));
        const vacActual = window.VAC ? await window.VAC.accesoDe(p.id).catch(() => null) : null;
        const puedeVac = !!(S.vacAcceso && S.vacAcceso.rol === 'administracion');
        const r = await dialogo('Usuario ' + p.usuario, '<label class="campo">Nombre<input name="nombre" value="' + esc(p.nombre) + '"></label><div class="campos2"><label class="campo">Rol<select name="rol">' + opciones(opcionesRol, p.rol) + '</select></label>' +
          '<label class="campo">Sucursal<select name="sucursal">' + opciones([['', 'Oficina (ninguna)']].concat(L.SUCURSALES.map((s) => [s, s])), p.sucursal || '') + '</select></label></div>' +
          '<div class="campos2"><label class="campo">Acceso a Vacaciones<select name="vac"' + (puedeVac ? '' : ' disabled') + '>' + opciones([['', 'Sin acceso'], ['encargado', 'Encargado de local'], ['administracion', 'Administración'], ['gerencia', 'Gerencia']], vacActual ? vacActual.rol : '') + '</select></label>' +
          '<label class="campo">Local (si es encargado)<select name="vloc"' + (puedeVac ? '' : ' disabled') + '>' + opciones([['', 'Ninguno']].concat(['ANDES', 'ENCINAS', 'SAN MARTIN'].map((s) => [s, s])), vacActual && vacActual.local ? vacActual.local : '') + '</select></label></div>' +
          (puedeVac ? '' : '<p class="nota">Solo administración de Vacaciones puede cambiar estos accesos.</p>') +
          '<div id="perms" style="max-height:42vh;overflow:auto;border-top:1px solid var(--linea);padding-top:4px">' + casillasPermisos(p.permisos || [], (k) => mios.indexOf(k) >= 0) + '</div>' +
          '<label class="check"><input type="checkbox" name="activo"' + (p.activo ? ' checked' : '') + '> Activo (puede entrar)</label>', {
          boton: 'Guardar',
          alAbrir: (f) => {
            const pintar = () => { const adm = f.rol.value === 'admin'; f.querySelectorAll('[data-perm]').forEach((c) => { c.disabled = adm || mios.indexOf(c.dataset.perm) < 0; }); $('#perms', f).style.opacity = adm ? '.45' : '1'; };
            f.rol.addEventListener('change', () => {
              const rr = roles.find((x) => x.id === f.rol.value);
              if (rr) f.querySelectorAll('[data-perm]').forEach((c) => { c.checked = rr.permisos.indexOf(c.dataset.perm) >= 0 && mios.indexOf(c.dataset.perm) >= 0; });
              pintar();
            });
            pintar();
          },
          validar: (d, f) => {
            f.querySelectorAll('[data-perm]:disabled').forEach((c) => { if (c.checked) d['perm_' + c.dataset.perm] = 'on'; });
            if (p.id === S.perfil.id && (d.rol !== S.perfil.rol || !d.activo)) return 'No puedes cambiar tu propio rol ni desactivarte.';
            if (puedeVac && d.vac === 'encargado' && !d.vloc) return 'Elige el local del encargado de Vacaciones.';
            const guardar = DB.guardarPerfil({ id: p.id, nombre: d.nombre, sucursal: d.sucursal || null, rol: d.rol, activo: d.activo, permisos: permisosMarcados(d) });
            return guardar.then(() => (puedeVac && window.VAC ? window.VAC.guardarAcceso(p.id, d.vac || '', d.vloc || '') : null)).then(() => null);
          }
        });
        if (r) { mensaje('Usuario guardado. Si cambiaste el acceso a Vacaciones, la persona debe volver a entrar para verlo.'); vistaUsuarios(v, 'usuarios'); }
      }
      if (b.dataset.acc === 'rol') {
        const rol = roles.find((x) => x.id === b.dataset.id) || { id: '', nombre: '', permisos: [], sistema: false };
        const r = await dialogo(rol.id ? 'Rol ' + rol.nombre : 'Nuevo rol', '<label class="campo">Nombre del rol<input name="nombre" required value="' + esc(rol.nombre) + '"' + (rol.sistema ? ' readonly' : '') + '></label>' +
          '<div style="max-height:50vh;overflow:auto">' + casillasPermisos(rol.permisos, () => true) + '</div>', {
          boton: 'Guardar',
          validar: (d) => {
            const id = rol.id || L.normNombre(d.nombre).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            if (!id || id === 'admin') return 'Elige otro nombre.';
            if (!rol.id && roles.some((x) => x.id === id)) return 'Ya existe un rol con ese nombre.';
            return DB.guardarRol({ id, nombre: d.nombre.trim(), permisos: permisosMarcados(d), sistema: rol.sistema }).then(() => null);
          }
        });
        if (r) { mensaje('Rol guardado.'); vistaUsuarios(v, 'roles'); }
      }
      if (b.dataset.acc === 'borrarrol') {
        const rol = roles.find((x) => x.id === b.dataset.id), n = lista.filter((p) => p.rol === rol.id).length;
        if (n) return mensaje('El rol ' + rol.nombre + ' lo usan ' + n + ' usuarios: cámbialos de rol antes de borrarlo.', true);
        if (!(await confirmar('Borrar rol', '¿Borrar el rol ' + rol.nombre + '?', 'Borrar', true))) return;
        try { await DB.eliminarRol(rol.id); vistaUsuarios(v, 'roles'); } catch (e) { falla(e); }
      }
    };
  }

  // ================================================================== BUSCAR PERSONA
  async function vistaBuscar(v, filtro) {
    const [aY, aM] = hoy().split('-');
    filtro = filtro || { nombre: '', desde: aY + '-' + aM + '-01', hasta: aY + '-' + aM + '-' + String(new Date(Number(aY), Number(aM), 0).getDate()).padStart(2, '0') };
    let res = '';
    if (filtro.nombre.trim()) {
      // nombre exacto de la base, o el único que calza con lo escrito (ej. "diego araya")
      const unico = L.sugerirPersonas(S.personas, filtro.nombre, 2);
      if (!L.buscarPersona(S.personas, filtro.nombre) && unico.length === 1) filtro.nombre = unico[0].nombre;
      const n = L.normNombre(nombreOficial(filtro.nombre).nombre);
      const [ts, ps] = await Promise.all([DB.turnos({ desde: filtro.desde, hasta: filtro.hasta }), tiene('Planificar') || tiene('ReportesPlan') || tiene('DiasPlan') ? DB.plan({ desde: filtro.desde, hasta: filtro.hasta }) : Promise.resolve([])]);
      const mios = ts.filter((t) => L.normNombre(t.nombre) === n);
      const ligados = new Set(ps.map((p) => p.turno_id).filter(Boolean));
      const planes = ps.filter((p) => L.normNombre(p.nombre) === n && p.estado !== 'ASISTIÓ' && p.estado !== 'CANCELADO');
      const filas = mios.map((t) => ({ f: t.fecha + t.entrada, html: '<tr><td data-t="Fecha">' + esc(L.diaSemana(t.fecha).slice(0, 3)) + ' ' + L.fechaTxt(t.fecha) + '</td><td data-t="Sucursal">' + esc(t.sucursal) + '</td><td data-t="Horario">' + t.entrada + ' – ' + t.salida + '</td><td class="num" data-t="Horas">' + L.horasTxt(t.horas) + '</td><td class="num fuerte" data-t="Total">' + pesoV(t.total) + '</td><td data-t="Estado">' + est(ligados.has(t.id) ? 'Planificado · asistió' : 'Registrado', 'ok') + '</td></tr>' }))
        .concat(planes.map((p) => ({ f: p.fecha + p.entrada, html: '<tr><td data-t="Fecha">' + esc(L.diaSemana(p.fecha).slice(0, 3)) + ' ' + L.fechaTxt(p.fecha) + '</td><td data-t="Sucursal">' + esc(p.sucursal) + '</td><td data-t="Horario">' + p.entrada + ' – ' + p.salida + '</td><td class="num" data-t="Horas">' + L.horasTxt(p.horas) + '</td><td class="num gris" data-t="Total">' + pesoV(p.total) + '</td><td data-t="Estado">' + (p.estado === 'NO ASISTIÓ' ? est('No asistió', 'mal') : est(p.fecha > hoy() ? 'Planificado' : 'Por confirmar', 'info')) + '</td></tr>' })))
        .sort((a, b) => a.f.localeCompare(b.f));
      res = '<div class="caja"><div class="caja-tit"><h2>' + esc(nombreOficial(filtro.nombre).nombre) + '</h2><span class="nota">' + mios.length + ' turnos · ' + L.horasTxt(mios.reduce((s, t) => s + Number(t.horas), 0)) + ' h · ' + pesoV(mios.reduce((s, t) => s + Number(t.total), 0)) + '</span></div>' +
        (filas.length ? '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Fecha</th><th>Sucursal</th><th>Horario</th><th class="num">Horas</th><th class="num">Total</th><th>Estado</th></tr></thead><tbody>' + filas.map((x) => x.html).join('') + '</tbody></table></div>' : '<div class="vacio">Sin turnos ni planificaciones en esas fechas' + (visibles().length < 3 ? ' (en las sucursales que puedes ver)' : '') + '.</div>') + '</div>';
    }
    v.innerHTML = cabecera('Buscar persona', 'Todos los turnos y planificaciones de una persona en un rango de fechas.') +
      '<section class="zona"><form class="caja" id="f-bus" autocomplete="off"><div class="campos-auto"><label class="campo" style="grid-column:span 2">Persona<input name="nombre" required value="' + esc(filtro.nombre) + '" placeholder="Nombre o RUT"></label>' +
      '<label class="campo">Desde<input type="date" name="desde" value="' + esc(filtro.desde) + '"></label><label class="campo">Hasta<input type="date" name="hasta" value="' + esc(filtro.hasta) + '"></label><button class="btn pri" type="submit">Buscar</button></div><div class="sugerencias oculto" id="sug"></div></form></section>' +
      '<section class="zona">' + res + '</section>';
    const f = $('#f-bus', v);
    const buscar = () => vistaBuscar(v, { nombre: f.nombre.value, desde: f.desde.value, hasta: f.hasta.value });
    campoPersona(f.nombre, $('#sug', v), buscar);
    f.addEventListener('submit', (ev) => { ev.preventDefault(); buscar(); });
    if (!filtro.nombre) f.nombre.focus();
  }

  // ================================================================== CALIDAD DE DATOS (solo administración)
  const distancia = (a, b) => { const m = a.length, n = b.length; const d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; };
  const parecidos = (a, b) => { const x = L.normNombre(a), y = L.normNombre(b); return x !== y && 1 - distancia(x, y) / Math.max(x.length, y.length) >= 0.8; };
  async function vistaCalidad(v) {
    if (!S.perfil.admin) { v.innerHTML = cabecera('Calidad de datos', '') + '<p class="nota">Solo la administración ve esta pantalla.</p>'; return; }
    const [personas, turnos] = await Promise.all([DB.personas(), DB.turnos({ desde: '2026-01-01', hasta: hoy() })]);
    const activos = personas.filter((p) => p.activo !== false);
    const sinRut = activos.filter((p) => !String(p.rut || '').trim());
    const pares = [];
    activos.forEach((a, i) => activos.slice(i + 1).forEach((b) => { if (parecidos(a.nombre, b.nombre)) pares.push([a.nombre, b.nombre]); }));
    const ceros = turnos.filter((t) => Number(t.pago) === 0);
    const sinFun = {};
    turnos.filter((t) => !t.funcion).forEach((t) => { const k = L.normNombre(t.nombre); const x = sinFun[k] || (sinFun[k] = { nombre: t.nombre, turnos: [] }); x.turnos.push(t); });
    const grupos = Object.values(sinFun).sort((a, b) => b.turnos.length - a.turnos.length);
    const lista = (items, f) => items.length ? '<ul style="margin:6px 0 0;padding-left:18px">' + items.map(f).join('') + '</ul>' : '<p class="nota" style="margin:6px 0 0">Nada que revisar.</p>';
    v.innerHTML = cabecera('Calidad de datos', 'Revisa lo que conviene corregir: personas sin RUT, nombres parecidos, pagos en cero y turnos sin función.') +
      '<section class="caja" style="margin-top:14px"><h2>Personas sin RUT (' + sinRut.length + ')</h2>' +
      lista(sinRut, (p) => '<li>' + esc(p.nombre) + '</li>') + '</section>' +
      '<section class="caja" style="margin-top:14px"><h2>Nombres parecidos (' + pares.length + ')</h2><p class="nota" style="margin:0">Revísalos: pueden ser la misma persona escrita distinto.</p>' +
      lista(pares.slice(0, 60), (x) => '<li>' + esc(x[0]) + ' · ' + esc(x[1]) + '</li>') + '</section>' +
      '<section class="caja" style="margin-top:14px"><h2>Turnos con pago en cero desde 2026 (' + ceros.length + ')</h2>' +
      lista(ceros.slice(0, 60), (t) => '<li>' + L.fechaTxt(t.fecha) + ' · ' + esc(t.sucursal) + ' · ' + esc(t.nombre) + '</li>') + '</section>' +
      '<section class="caja" style="margin-top:14px"><h2>Turnos sin función desde 2026</h2><p class="nota" style="margin:0 0 8px">Elige la función de cada persona y se aplica a todos sus turnos que no la tienen.</p>' +
      (grupos.length ? '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Persona</th><th class="num">Turnos sin función</th><th>Función</th><th><span class="sr">Acción</span></th></tr></thead><tbody>' +
        grupos.slice(0, 80).map((g, i) => '<tr><td class="fuerte" data-t="Persona">' + esc(g.nombre) + '</td><td class="num" data-t="Turnos">' + g.turnos.length + '</td><td data-t="Función"><select data-fun="' + i + '"><option value="">Elegir…</option>' + L.FUNCIONES.map((f) => '<option value="' + f[0] + '">' + esc(f[1]) + '</option>').join('') + '</select></td><td data-t="Acción"><button class="btn chico" data-acc="aplicar-fun" data-i="' + i + '">Aplicar</button></td></tr>').join('') +
        '</tbody></table></div>' : '<p class="nota" style="margin:0">Todos los turnos desde 2026 tienen función.</p>') + '</section>';
    v.onclick = async (ev) => {
      const b = ev.target.closest('[data-acc=aplicar-fun]'); if (!b) return;
      const g = grupos[Number(b.dataset.i)];
      const sel = v.querySelector('select[data-fun="' + b.dataset.i + '"]');
      const fun = sel ? sel.value : '';
      if (!fun) return mensaje('Elige primero la función de ' + g.nombre + '.', true);
      const nombreFun = (L.FUNCIONES.find((f) => f[0] === fun) || [])[1];
      if (!(await confirmar('Asignar función', 'Asignar ' + nombreFun + ' a ' + g.turnos.length + ' turno(s) de ' + g.nombre + ' que no tienen función?', 'Asignar'))) return;
      try {
        for (const t of g.turnos) await DB.guardarTurno(Object.assign({}, t, { funcion: fun }));
        mensaje('Función asignada a ' + g.turnos.length + ' turno(s) de ' + g.nombre + '.');
        vistaCalidad(v);
      } catch (e) { falla(e); }
    };
  }

  // ================================================================== PAGOS DE MI LOCAL (solo lectura)
  async function vistaPagosLocal(v) {
    const quincenas = L.ultimasQuincenas(12);
    const q = quincenas.find((x) => x.clave === S.pagoLocalQ) || quincenas[0];
    const sucs = visibles();
    const suc = (S.pagoLocalSuc && sucs.indexOf(S.pagoLocalSuc) >= 0) ? S.pagoLocalSuc : sucs[0];
    S.pagoLocalQ = q.clave; S.pagoLocalSuc = suc;
    const filas = suc ? await DB.pagosLocal(q.clave, suc).catch((e) => { falla(e); return []; }) : [];
    const pend = filas.filter((x) => x.estado === 'PENDIENTE').length;
    const totalL = filas.reduce((a, x) => a + Number(x.monto_local), 0);
    const selQ = '<label class="campo"><span class="sr">Quincena</span><select id="pl-q">' + quincenas.map((x) => '<option value="' + x.clave + '"' + (x.clave === q.clave ? ' selected' : '') + '>' + esc(L.quincenaTxt(x)) + '</option>').join('') + '</select></label>';
    const selS = sucs.length > 1 ? '<label class="campo"><span class="sr">Sucursal</span><select id="pl-s">' + opciones(sucs, suc) + '</select></label>' : '';
    v.innerHTML = cabecera('Pagos de mi local', 'Solo lectura: estado y monto de los part-time de su sucursal en la quincena. No muestra pagos de otros locales.') +
      '<section class="zona"><div class="caja"><div class="botones">' + selQ + selS + '</div>' +
      '<div class="tarjetas">' + tarjeta('Part-time', String(filas.length), suc || '') + tarjeta('Monto del local', pesoV(totalL), 'turnos de esta quincena') + tarjeta('Pendientes', String(pend), pend ? 'sin pago completo' : 'todos pagados') + '</div>' +
      '<div class="tabla-caja"><table class="tarjetas-movil"><thead><tr><th>Persona</th><th class="num">Turnos</th><th class="num">Monto del local</th><th>Estado</th></tr></thead><tbody>' +
      filas.map((x) => '<tr><td class="fuerte" data-t="Persona">' + esc(x.nombre) + '</td><td class="num" data-t="Turnos">' + x.turnos + '</td><td class="num" data-t="Monto del local">' + pesoV(x.monto_local) + '</td><td data-t="Estado">' + (x.estado === 'PAGADO' ? est('Pagado', 'ok') : x.estado === 'PAGADO (LIQUIDACIÓN)' ? est('Pagado por liquidación', 'ok') : x.estado === 'POR LIQUIDACIÓN' ? est('Por liquidación', 'info') : est('Pendiente', 'aviso')) + '</td></tr>').join('') +
      '</tbody></table>' + (filas.length ? '' : '<div class="vacio">No hay turnos de esta sucursal en la quincena.</div>') + '</div></div></section>';
    $('#pl-q', v).onchange = (e) => { S.pagoLocalQ = e.target.value; vistaPagosLocal(v); };
    if ($('#pl-s', v)) $('#pl-s', v).onchange = (e) => { S.pagoLocalSuc = e.target.value; vistaPagosLocal(v); };
  }

  const VISTAS = { tablero: (v) => vistaTablero(v), registro: (v) => vistaRegistro(v), planificador: vistaPlanificador, dias: vistaDias, pagos: (v) => vistaPagos(v), 'reem-pagos': (v) => window.REEMP.vista(v, { sb: DB.cliente ? DB.cliente() : null, esc, cabecera, peso: L.peso, puedeAbonar: VACDIR(), falla, mensaje }), pagoslocal: (v) => vistaPagosLocal(v), conciliacion: vistaConciliacion,
    personas: (v) => vistaPersonas(v, '', null), reportes: (v) => vistaReportes(v), historial: (v) => vistaHistorial(v, ''), usuarios: (v) => vistaUsuarios(v), calidad: (v) => vistaCalidad(v),
    buscar: (v) => vistaBuscar(v),
    'vac-resumen': (v) => window.VAC.vista(v, 'resumen'), 'vac-calendario': (v) => window.VAC.vista(v, 'local'),
    'vac-general': (v) => window.VAC.vista(v, 'general'), 'vac-solicitud': (v) => window.VAC.vista(v, 'solicitud'),
    'vac-aprobacion': (v) => window.VAC.vista(v, 'aprobacion'), 'vac-reportes': (v) => window.VAC.vista(v, 'reportes'), 'vac-reemplazos': (v) => window.VAC.vista(v, 'reemplazos'),
    'vac-comprobantes': (v) => window.VAC.vista(v, 'comprobantes'), 'vac-publicar': (v) => window.VAC.vistaPublicar(v), respaldo: (v) => vistaRespaldo(v) };

  // ================================================================== respaldo de datos (solo administración)
  // Descarga un archivo JSON con las tablas de Part-Time y de vacaciones. Contiene RUT y datos personales: guardarlo en un lugar privado.
  const TABLAS_RESPALDO = ['personas', 'turnos', 'abonos', 'plan', 'dias', 'feriados', 'roles', 'perfiles', 'historial',
    'vac_personal', 'vac_personal_rut', 'vac_puestos', 'vac_restricciones', 'vac_feriados', 'vac_accesos', 'vac_solicitudes', 'vac_bitacora', 'vac_config'];
  async function exportarRespaldo(progreso) {
    const sb = DB.cliente ? DB.cliente() : null;
    if (!sb) throw new Error('El respaldo solo funciona con la base conectada (no en modo de prueba).');
    const out = { generado: new Date().toISOString(), tablas: {} };
    for (const t of TABLAS_RESPALDO) {
      if (progreso) progreso('Respaldando ' + t + '…');
      if (t === 'personas') { try { out.tablas[t] = await DB.personas(); } catch (e) { out.tablas[t] = { error: e.message }; } continue; }
      let filas = [], i = 0;
      for (;;) {
        const r = await sb.from(t).select('*').range(i, i + 999);
        if (r.error) { out.tablas[t] = { error: r.error.message }; break; }
        filas = filas.concat(r.data);
        if (r.data.length < 1000) { out.tablas[t] = filas; break; }
        i += 1000;
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
    a.download = 'respaldo_partime_' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    return out;
  }
  function vistaRespaldo(v) {
    v.innerHTML = cabecera('Respaldo de datos', 'Descarga una copia de Part-Time y de vacaciones. Guárdala en un lugar privado.') +
      '<section class="zona"><div class="caja"><p>La copia incluye personas, RUT, turnos, pagos y solicitudes de vacaciones.</p>' +
      '<div class="botones"><button class="btn ama" id="b-respaldo" type="button">Descargar respaldo ahora</button></div></div></section>';
    $('#b-respaldo').onclick = async () => {
      const b = $('#b-respaldo'); b.disabled = true;
      try { await exportarRespaldo((txt) => { b.textContent = txt; }); mensaje('Respaldo descargado.'); }
      catch (e) { falla(e); }
      finally { b.disabled = false; b.textContent = 'Descargar respaldo ahora'; }
    };
  }
  const VACDIR = () => !!S.vacAcceso && (S.vacAcceso.rol === 'administracion' || S.vacAcceso.rol === 'gerencia');

  // ================================================================== versión y aviso de actualización
  // Compara la versión que tiene abierta este navegador con version.json del servidor (sin caché).
  // Si cambió, muestra una franja "Hay una versión nueva" con botón para recargar. Revisa cada 10 minutos
  // y al volver a la página (celular que estaba en segundo plano).
  async function revisarVersion() {
    try {
      const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      const nueva = (await r.json()).version;
      if (!nueva || nueva === VERSION) return;
      window.__versionNueva = nueva;
      pintarAvisoVersion();
    } catch (e) { /* sin conexión: se vuelve a intentar */ }
  }
  // la franja se vuelve a pintar cada vez que cambia la pantalla (montar/pantallaEntrada reemplazan el body)
  function pintarAvisoVersion() {
    const nueva = window.__versionNueva;
    if (!nueva || $('#aviso-version')) return;
    const franja = document.createElement('div');
    franja.id = 'aviso-version';
    franja.innerHTML = '<span>Hay una versión nueva de la aplicación (v' + esc(nueva) + ').</span><button type="button" id="b-actualizar">Actualizar</button>';
    document.body.appendChild(franja);
    $('#b-actualizar').onclick = () => { location.href = location.pathname + '?v=' + encodeURIComponent(nueva); };
  }
  function vigilarVersion() {
    revisarVersion();
    setInterval(revisarVersion, 10 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') revisarVersion(); });
  }

  // ================================================================== arranque
  window.addEventListener('DOMContentLoaded', async () => {
    vigilarVersion();
    try { S.perfil = await DB.sesion(); } catch (e) { S.perfil = null; }
    if (S.perfil) montar(); else pantallaEntrada();
  });
})();
