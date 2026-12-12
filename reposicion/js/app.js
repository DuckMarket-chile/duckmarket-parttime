/* Interfaz: login con usuario y clave, flujo "Por factura", "Desde bodega", Monitoreo y Datos. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = Util.esc;
  const n = Util.n;
  const SESION_KEY = 'control_reposicion_sesion';

  const ROLES = {
    reponedor: { nombre: 'Reponedor', vistas: ['factura', 'bodega', 'monitoreo'] },
    encargado: { nombre: 'Encargado', vistas: ['factura', 'bodega', 'monitoreo', 'datos'] },
    gerencia: { nombre: 'Gerencia', vistas: ['monitoreo'] },
    admin: { nombre: 'Administrador', vistas: ['factura', 'bodega', 'monitoreo', 'datos'] },
  };
  const VISTAS = {
    factura: { t: 'Por factura', i: '▤' },
    bodega: { t: 'Desde bodega', i: '▦' },
    monitoreo: { t: 'Monitoreo', i: '▥' },
    datos: { t: 'Datos', i: '⚙' },
  };

  const ui = {
    seccion: 'inicio', accesos: null, sesion: null, vista: 'factura',
    key: null, fecha: Util.hoy(), todasFechas: false, fProv: 'todos', fEstado: 'todos', fTexto: '',
    buscar: '', borrador: {}, rep: '',
    sku: null, bBuscar: '',
    mon: null, msgDatos: null,
  };

  function monDefecto() {
    const hoy = Util.hoy();
    return { desde: hoy, hasta: hoy, proveedor: 'todos', factura: '', origen: 'todos', reponedor: ui.sesion && ui.sesion.rol === 'reponedor' ? ui.sesion.nombre : 'todos', cierre: 'todas' };
  }

  // ---------- utilidades de UI ----------
  function toast(texto, tipo = 'ok') {
    const t = document.createElement('div');
    t.className = 'toast ' + tipo;
    t.textContent = texto;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), tipo === 'error' ? 6000 : 3500);
  }
  const badge = (txt) => {
    const clase = {
      'Sin reponer': 'rojo', Pendiente: 'rojo', 'En proceso': 'ambar', Parcial: 'ambar',
      'Cerrada con diferencia': 'ambar', Completa: 'verde', Cerrada: 'azul',
    }[txt] || 'gris';
    return `<span class="badge ${clase}">${esc(txt)}</span>`;
  };
  const opciones = (lista, actual) => lista.map((o) => `<option value="${esc(o.v)}" ${String(o.v) === String(actual) ? 'selected' : ''}>${esc(o.t)}</option>`).join('');
  // Quién hizo el trabajo: un reponedor solo puede registrarse a sí mismo.
  function repSelect(id) {
    if (ui.sesion.rol === 'reponedor') return `<select id="${id}" disabled><option value="${esc(ui.sesion.nombre)}">${esc(ui.sesion.nombre)}</option></select>`;
    const reps = Almacen.reponedoresActivos().map((r) => ({ v: r.nombre, t: r.nombre }));
    return `<select id="${id}">${opciones(reps, ui.rep)}</select>`;
  }

  // ---------- sesión ----------
  // Fija qué facturas ve la sesión: su local (encargado y reponedor) o todos (administrador y gerencia).
  function fijarSesion(s) {
    ui.sesion = s;
    Almacen.fijarAmbito(s ? s.local : null);
  }
  // Al entrar se cargan desde el servidor los datos que este usuario puede ver (su local, o todos).
  async function entrar(u) {
    try { Almacen.activarNube(await window.Nube.cargarDatos()); }
    catch (err) { toast(err.message, 'error'); return; }
    fijarSesion({ id: u.id, login: u.login, nombre: u.nombre, rol: u.rol, local: u.local });
    ui.vista = ROLES[u.rol].vistas[0];
    ui.rep = u.rol === 'reponedor' ? u.nombre : (ui.rep || '');
    ui.mon = monDefecto();
    ui.seccion = 'reposicion';
    render();
    Helpcom.sincronizacionDiaria().then((r) => { if (r) { toast('Sincronización diaria: ' + r.mensaje); render(); } });
  }
  // ---------- Bajar facturas de Centaurus (ayuda local en este Mac) ----------
  const AYUDA = 'http://127.0.0.1:8765';
  function pintarCentaurus(e) {
    const el = document.getElementById('c-estado');
    if (!el) return;
    const p = e.porcentaje == null ? 0 : e.porcentaje;
    const barra = p < 0
      ? `<style>@keyframes rayas{from{background-position:0 0}to{background-position:40px 0}}</style><div style="height:14px;border-radius:7px;background:repeating-linear-gradient(45deg,#173a5e 0 10px,#5b86ad 10px 20px);background-size:40px 40px;animation:rayas 1s linear infinite;margin:8px 0" title="Trabajando…"></div>`
      : `<div style="height:14px;background:#e5e9f0;border-radius:7px;margin:8px 0"><div style="height:14px;width:${p}%;background:#173a5e;border-radius:7px;transition:width .4s"></div></div><div style="font-size:13px;color:#555">${p}%</div>`;
    const lineas = (e.log || []).slice(-40).map((l) => esc(l)).join('<br>');
    el.innerHTML = `<p><b>${esc(e.etapa || '')}</b></p>${barra}${e.resumen ? `<p>${esc(e.resumen)}</p>` : ''}<div style="font-family:monospace;font-size:13px;max-height:220px;overflow:auto;background:#f6f8fb;padding:8px;border-radius:6px">${lineas}</div>`;
  }
  function vigilarCentaurus() {
    clearInterval(ui.vigilaCentaurus);
    ui.vigilaCentaurus = setInterval(async () => {
      try {
        const e = await (await fetch(AYUDA + '/estado')).json();
        pintarCentaurus(e);
        if (e.estado !== 'trabajando') {
          clearInterval(ui.vigilaCentaurus);
          if (e.estado === 'listo') {
            toast('Facturas de Centaurus subidas.');
            window.dispatchEvent(new Event('nube-recargar'));
          } else if (e.estado === 'error') toast(e.resumen, 'error');
        }
      } catch (err) {
        clearInterval(ui.vigilaCentaurus);
        pintarCentaurus({ etapa: 'Se perdió la conexión con la ayuda local de Centaurus.', log: [] });
      }
    }, 1500);
  }
  // La ayuda se enciende sola al pulsar el botón (enlace centaurus://, app "Ayuda Centaurus").
  async function ayudaActiva() {
    try { await fetch(AYUDA + '/estado', { cache: 'no-store' }); return true; } catch (err) { return false; }
  }
  async function despertarAyuda() {
    const f = document.createElement('iframe');
    f.style.display = 'none';
    f.src = 'centaurus://iniciar';
    document.body.appendChild(f);
    setTimeout(() => f.remove(), 4000);
    for (let i = 0; i < 25; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      if (await ayudaActiva()) return true;
    }
    return false;
  }
  async function centaurusIniciar() {
    const desde = $('#c-desde').value, hasta = $('#c-hasta').value;
    if (!desde || !hasta || desde > hasta) return toast('Revise las fechas: Desde debe ser anterior o igual a Hasta.', 'error');
    if ((new Date(hasta) - new Date(desde)) / 86400000 + 1 > 31) return toast('El rango no puede pasar de 31 días.', 'error');
    const token = window.Nube ? await window.Nube.tokenActual() : null;
    if (!token) return toast('Su sesión venció. Vuelva a entrar.', 'error');
    if (!(await ayudaActiva())) {
      pintarCentaurus({ etapa: 'Abriendo la ayuda de Centaurus…', log: [] });
      if (!(await despertarAyuda())) {
        return toast('No se pudo abrir la ayuda de Centaurus. Revise que la app "Ayuda Centaurus" esté en la carpeta extractor y tenga permiso de acceso a archivos.', 'error');
      }
    }
    try {
      const r = await fetch(AYUDA + '/iniciar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ desde, hasta, token }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return toast(j.error || 'No se pudo iniciar la descarga.', 'error');
    } catch (err) {
      return toast('No se pudo conectar con la ayuda de Centaurus en este Mac.', 'error');
    }
    pintarCentaurus({ etapa: 'Iniciando…', log: [] });
    vigilarCentaurus();
  }

  async function salir() {
    if (window.Nube) await window.Nube.salir();
    Almacen.desactivarNube();
    fijarSesion(null);
    ui.accesos = null; ui.seccion = 'inicio';
    render();
  }
  const textoLocal = (l) => (l === 'TODOS' ? 'Todos los locales' : (l || '—'));

  // ---------- render principal ----------
  // Cabecera común: título del proyecto y las dos secciones (Mermas / Reposición).
  function cabeceraProyecto(subtitulo) {
    const a = ui.accesos;
    const acciones = a ? `<div class="acciones-cab"><button class="ghost" data-accion="salir">Salir</button></div>` : '';
    const botones = [];
    if (a && ui.seccion !== 'inicio') botones.push(`<button data-accion="seccion" data-s="inicio">Inicio</button>`);
    if (a && a.mermas) botones.push(`<button class="${ui.seccion === 'mermas' ? 'activo' : ''}" data-accion="ir-mermas">Mermas</button>`);
    if (a && a.reposicion) botones.push(`<button class="${ui.seccion === 'reposicion' ? 'activo' : ''}" data-accion="ir-reposicion">Reposición</button>`);
    return `
      <header class="top">
        <div class="marca"><img src="logo_pato.png" alt=""><div><b>Proyecto Gestión Salas</b><small>${subtitulo}</small></div></div>
        ${acciones}
      </header>
      ${botones.length ? `<nav class="secciones" aria-label="Secciones">${botones.join('')}</nav>` : ''}`;
  }

  // Pantalla de inicio: solo las tarjetas de los programas que esta cuenta puede usar.
  function vistaInicio() {
    const a = ui.accesos;
    const tarjetas = [];
    if (a.mermas) tarjetas.push(`<button class="tarjeta-programa" data-accion="ir-mermas"><b>Mermas</b><span>Registro de mermas y consumos por sucursal.</span></button>`);
    if (a.reposicion) tarjetas.push(`<button class="tarjeta-programa" data-accion="ir-reposicion"><b>Reposición</b><span>Reposición de productos por factura y desde bodega.</span></button>`);
    return `<div class="login"><h2 class="titulo">¿Qué programa usa?</h2>${tarjetas.join('') || '<p class="aviso">Su cuenta no tiene acceso a ningún programa.</p>'}</div>`;
  }

  function vistaMermas() {
    return `
      <div class="login">
        <h2 class="titulo">Mermas y consumos</h2>
        <section class="panel">
          <p>Registro de mermas y consumos internos por sucursal, valorizado a costo. Entre con su usuario de Mermas.</p>
          <a class="boton-enlace" href="../mermas/index.html">Abrir Mermas</a>
          <p class="sub">Versión de Windows (solo en el PC de la sucursal o de oficina): <a href="../App/RegistroMermas.exe">RegistroMermas.exe</a>.</p>
        </section>
      </div>`;
  }

  function render() {
    const app = $('#app');
    if (ui.seccion === 'mermas') { app.innerHTML = cabeceraProyecto('Mermas') + vistaMermas(); return; }
    if (ui.seccion === 'inicio') {
      app.innerHTML = ui.accesos
        ? cabeceraProyecto('Inicio · ' + esc(ui.accesos.nombre)) + vistaInicio()
        : cabeceraProyecto('Entrar') + vistaLogin();
      return;
    }
    if (!ui.sesion) {
      app.innerHTML = cabeceraProyecto('Reposición · entrar') + vistaLogin();
      return;
    }
    const permitidas = ROLES[ui.sesion.rol].vistas;
    if (!permitidas.includes(ui.vista) && ui.vista !== 'clave') ui.vista = permitidas[0];
    if (!ui.mon) ui.mon = monDefecto();
    const nav = permitidas.map((v) => `<button class="nav-item ${ui.vista === v ? 'activo' : ''}" data-accion="vista" data-v="${v}"><span class="ic">${VISTAS[v].i}</span><span>${VISTAS[v].t}</span></button>`).join('');
    app.innerHTML = `
      ${cabeceraProyecto('Reposición · ' + esc(ui.sesion.nombre) + ' · ' + ROLES[ui.sesion.rol].nombre + ' · ' + esc(textoLocal(ui.sesion.local)))}
      <div class="cuerpo">
        <nav class="menu">${nav}</nav>
        <main>${avisoSync()}${contenido()}</main>
      </div>
      <nav class="barra-abajo">${nav}</nav>`;
  }

  function avisoSync() {
    const c = Almacen.config;
    if (!['admin', 'encargado'].includes(ui.sesion.rol)) return '';
    if (Almacen.hoyImportado()) return '';
    const txt = c.conector === 'endpoint' ? 'Hoy todavía no se sincronizó con Helpcom.' : 'Hoy todavía no se importaron facturas de Helpcom.';
    return `<div class="aviso-sync">${txt} <button data-accion="vista" data-v="datos">Ir a Datos</button></div>`;
  }

  function contenido() {
    switch (ui.vista) {
      case 'factura': return vistaFactura();
      case 'bodega': return vistaBodega();
      case 'monitoreo': return vistaMonitoreo();
      case 'datos': return vistaDatos();
      case 'clave': return vistaClave();
    }
    return '';
  }

  // ---------- login ----------
  function vistaLogin() {
    return `
      <div class="login">
        <img src="logo_pato.png" alt="">
        <h1>Reposición en Local</h1>
        <p class="sub">Entre con su usuario y clave</p>
        <div class="panel">
          <label>Usuario</label>
          <input id="l-usuario" autocapitalize="none" autocomplete="username" autofocus>
          <label>Clave</label>
          <input id="l-clave" type="password" autocomplete="current-password">
          <button class="principal grande" data-accion="entrar">Entrar</button>
        </div>
        <p class="aviso">Cada persona entra con su propio usuario, para saber quién repone. Los usuarios los crea el administrador en Supabase.</p>
      </div>`;
  }

  function vistaPrimerAdmin() {
    return `
      <div class="login">
        <h1>Crear el administrador</h1>
        <p class="sub">Todavía no hay usuarios en este equipo. Cree el primero (administrador).</p>
        <div class="panel">
          <label>Nombre</label><input id="a-nombre" placeholder="Ej.: Gerencia de Operaciones">
          <label>Usuario</label><input id="a-usuario" autocapitalize="none" placeholder="Ej.: admin">
          <label>Clave (mínimo 6 caracteres)</label><input id="a-clave" type="password">
          <label>Repetir clave</label><input id="a-clave2" type="password">
          <div id="a-msg"></div>
          <button class="principal grande" data-accion="crear-admin">Crear y entrar</button>
        </div>
      </div>`;
  }

  // ---------- Mi clave ----------
  function vistaClave() {
    return `
      <h2 class="titulo">Mi clave</h2>
      <section class="panel">
        <p class="sub">Usuario: <b>${esc(ui.sesion.login)}</b></p>
        <label>Clave actual</label><input id="k-actual" type="password">
        <label>Clave nueva (mínimo 6 caracteres)</label><input id="k-nueva" type="password">
        <label>Repetir clave nueva</label><input id="k-nueva2" type="password">
        <div id="k-msg"></div>
        <button class="principal grande" data-accion="cambiar-mi-clave">Cambiar mi clave</button>
      </section>`;
  }

  // ---------- Por factura ----------
  function vistaFactura() {
    if (ui.key) return detalleFactura(ui.key);
    const res = Almacen.resumenes();
    const facs = Almacen.facturas();
    const provs = [...new Set(facs.map((f) => f.proveedor))].sort();
    const dia = facs.filter((f) => ui.todasFechas || f.fecha === ui.fecha);
    const dias = [...new Set(facs.map((f) => f.fecha))].length;
    const totalDia = dia.reduce((a, f) => { const r = res.get(f.key); a.llegada += r.llegada; a.rep += r.repuesto; a.pend += r.pendiente; return a; }, { llegada: 0, rep: 0, pend: 0 });
    return `
      <h2 class="titulo">Reponer desde factura</h2>
      <section class="filtros">
        <div class="fila-dia">
          <button data-accion="dia" data-d="-1" aria-label="Día anterior">◀</button>
          <input type="date" id="f-fecha" value="${ui.fecha}" data-cambio="fecha" ${ui.todasFechas ? 'disabled' : ''}>
          <button data-accion="dia" data-d="1" aria-label="Día siguiente">▶</button>
          <button class="${ui.todasFechas ? 'principal' : ''}" data-accion="todas-fechas">Todas las fechas</button>
        </div>
        <div class="grilla-filtros">
          <select data-cambio="fProv"><option value="todos">Todos los proveedores</option>${opciones(provs.map((p) => ({ v: p, t: p })), ui.fProv)}</select>
          <select data-cambio="fEstado">${opciones([
            { v: 'todos', t: 'Todos los estados' }, { v: 'Sin cerrar', t: 'Sin cerrar' }, { v: 'Sin reponer', t: 'Sin reponer' },
            { v: 'En proceso', t: 'En proceso' }, { v: 'Completa', t: 'Completa (sin cerrar)' }, { v: 'Cerrada', t: 'Cerrada' },
            { v: 'Cerrada con diferencia', t: 'Cerrada con diferencia' }], ui.fEstado)}</select>
          <input type="search" data-cambio="fTexto" placeholder="Buscar N° de factura" value="${esc(ui.fTexto)}">
        </div>
      </section>
      <div class="resumen-dia">
        <span><b>${dia.length}</b> factura(s)</span>
        <span>Llegó <b>${n(totalDia.llegada)}</b></span>
        <span>Repuesto <b class="verde">${n(totalDia.rep)}</b></span>
        <span>Pendiente <b class="rojo">${n(totalDia.pend)}</b></span>
      </div>
      <div class="lista-facturas">
        ${listaFacturas(dia, res)}
      </div>
      <p class="sub">Hay ${dias} día(s) con facturas cargadas.</p>`;
  }

  function listaFacturas(dia, res) {
    const q = ui.fTexto.trim().toLowerCase();
    const lista = dia.filter((f) => {
      const r = res.get(f.key);
      if (ui.fProv !== 'todos' && f.proveedor !== ui.fProv) return false;
      if (q && !(f.factura.toLowerCase().includes(q) || f.proveedor.toLowerCase().includes(q))) return false;
      if (ui.fEstado === 'Sin cerrar' && r.cierre) return false;
      if (!['todos', 'Sin cerrar'].includes(ui.fEstado) && r.estado !== ui.fEstado) return false;
      return true;
    });
    if (!lista.length) return '<p class="vacio">No hay facturas con esos filtros. Cambie la fecha o cargue facturas en Datos.</p>';
    return lista.map((f) => {
      const r = res.get(f.key);
      return `<button class="tarjeta" data-accion="abrir-factura" data-key="${esc(f.key)}">
        <div class="fila-sup"><div><div class="nom">${esc(f.proveedor)}</div><div class="sub">Factura N° ${esc(f.factura)} · ${Util.fmt(f.fecha)} · ${r.lineas} producto(s)</div></div>${badge(r.estado)}</div>
        <div class="barra"><span style="width:${r.pct}%"></span></div>
        <div class="cifras"><span>Llegó <b>${n(r.llegada)}</b></span><span>Repuesto <b>${n(r.repuesto)}</b></span><span class="${r.pendiente ? 'rojo' : ''}">Pendiente <b>${n(r.pendiente)}</b></span></div>
      </button>`;
    }).join('');
  }

  function detalleFactura(key) {
    const f = Almacen.factura(key);
    if (!f) { ui.key = null; return vistaFactura(); }
    const m = Almacen.mapaRep();
    const r = Almacen.resumen(f, m);
    const cerrada = !!r.cierre;
    const puedeReabrir = ['admin', 'encargado'].includes(ui.sesion.rol);
    return `
      <button class="volver" data-accion="volver-factura">← Volver a facturas</button>
      <section class="cab-doc">
        <div class="fila-sup"><div><h2>${esc(f.proveedor)}</h2><div class="sub">Factura N° ${esc(f.factura)} · llegó el ${Util.fmt(f.fecha)}</div></div>${badge(r.estado)}</div>
        <div class="cifras-grandes">
          <div><small>Llegó</small><b>${n(r.llegada)}</b></div>
          <div><small>Repuesto</small><b class="verde">${n(r.repuesto)}</b></div>
          <div><small>Pendiente</small><b class="rojo">${n(r.pendiente)}</b></div>
        </div>
        <div class="barra"><span style="width:${r.pct}%"></span></div>
        ${cerrada ? `<div class="aviso-cerrada">Cerrada por <b>${esc(r.cierre.reponedor)}</b> el ${Util.fmt(r.cierre.fecha)} a las ${esc(r.cierre.hora)}${r.cierre.registradoPor ? ' (registró ' + esc(r.cierre.registradoPor) + ')' : ''}.
          ${r.cierre.observacion ? 'Obs.: ' + esc(r.cierre.observacion) : ''}
          ${puedeReabrir ? '<button data-accion="reabrir">Reabrir factura</button>' : ''}</div>` : ''}
      </section>
      <div class="fila-buscar"><input type="search" id="buscar-linea" class="buscar" placeholder="Buscar producto por nombre o código" value="${esc(ui.buscar)}"><button class="escanear" data-accion="escanear" data-ctx="factura" aria-label="Escanear código">📷</button></div>
      <div id="lista-lineas">${listaLineas(f, m, cerrada)}</div>
      <section class="panel accion">
        <label>Reponedor (quién hizo el trabajo)</label>
        ${repSelect('rep-sel')}
        <label>Observación (diferencias o producto dejado en bodega)</label>
        <textarea id="obs" rows="2" placeholder="Ej.: quedan 6 en bodega, sala sin espacio"></textarea>
        <div id="msg-factura"></div>
        <div class="botones">
          <button class="principal grande" data-accion="guardar-avance" ${cerrada ? 'disabled' : ''}>Guardar avance</button>
          <button class="verde grande" data-accion="cerrar-factura" ${cerrada ? 'disabled' : ''}>✔ Marcar reposición completada</button>
        </div>
      </section>`;
  }

  function listaLineas(f, m, cerrada) {
    const q = ui.buscar.trim().toLowerCase();
    const ls = Almacen.detalleLineas(f, m).filter((l) => !q || (l.descripcion + ' ' + l.sku).toLowerCase().includes(q));
    if (!ls.length) return '<p class="vacio">Ningún producto coincide con la búsqueda.</p>';
    return ls.map((l) => {
      const hecho = l.pendiente === 0;
      const v = ui.borrador[l.id] || 0;
      const soloBodega = !Almacen.desdeFacturaPermitido(l);
      const bloq = hecho || cerrada || soloBodega;
      const aviso = hecho ? '✔ Completo' : (cerrada ? 'Factura cerrada: reábrala para seguir.' : 'Ya tuvo movimientos: el saldo se repone desde Bodega.');
      const atraso = l.pendiente > 0 && l.fecha < Util.hoy() ? `<div class="sub rojo">Atrasado ${Almacen.diasAtraso(l.fecha)} día(s): llegó el ${Util.fmt(l.fecha)}</div>` : '';
      return `<article class="linea ${hecho ? 'hecho' : ''}" data-linea="${esc(l.id)}">
        <div class="fila-sup"><div><div class="nom">${esc(l.descripcion)}</div><div class="sub">Código ${esc(l.sku)} · ${esc(l.unidad)}</div></div>${badge(l.estado)}</div>
        <div class="cifras"><span>Llegó <b>${n(l.llegada)}</b></span><span>Repuesto <b>${n(l.repuesto)}</b></span><span class="${hecho ? '' : 'rojo'}">Pendiente <b>${n(l.pendiente)}</b></span></div>
        ${atraso}
        ${bloq ? `<div class="sub">${aviso}</div>` : `
        <div class="stepper">
          <button data-accion="paso" data-id="${esc(l.id)}" data-d="-1" aria-label="Quitar uno">−</button>
          <input type="number" inputmode="numeric" min="0" max="${l.pendiente}" value="${v}" data-borrador="${esc(l.id)}" data-max="${l.pendiente}" aria-label="Cantidad repuesta ahora">
          <button data-accion="paso" data-id="${esc(l.id)}" data-d="1" aria-label="Sumar uno">+</button>
          <button class="todo" data-accion="todo" data-id="${esc(l.id)}">Todo (${n(l.pendiente)})</button>
        </div>
        <div class="alerta" id="err-${esc(l.id)}"></div>`}
      </article>`;
    }).join('');
  }

  function refrescarLista() {
    const f = Almacen.factura(ui.key);
    if (!f) return;
    const r = Almacen.resumen(f);
    $('#lista-lineas').innerHTML = listaLineas(f, Almacen.mapaRep(), !!r.cierre);
  }

  function leerRep() { ui.rep = $('#rep-sel').value; return ui.rep; }

  function guardarAvance() {
    const items = Object.entries(ui.borrador).filter(([, v]) => v > 0).map(([lineaId, cantidad]) => ({ lineaId, cantidad }));
    const res = Almacen.registrarAvances(items, { reponedor: leerRep(), registradoPor: ui.sesion.login, observacion: $('#obs').value });
    if (!res.ok) return mostrarErrores('#msg-factura', res.errores);
    ui.borrador = {};
    toast(`Avance guardado: ${res.n} producto(s).`);
    render();
  }

  function cerrarFactura() {
    // Si hay cantidades escritas, se guardan antes de cerrar.
    const items = Object.entries(ui.borrador).filter(([, v]) => v > 0).map(([lineaId, cantidad]) => ({ lineaId, cantidad }));
    const rep = leerRep();
    const obs = $('#obs').value;
    if (items.length) {
      const av = Almacen.registrarAvances(items, { reponedor: rep, registradoPor: ui.sesion.login, observacion: obs });
      if (!av.ok) return mostrarErrores('#msg-factura', av.errores);
      ui.borrador = {};
    }
    const res = Almacen.cerrarFactura(ui.key, { reponedor: rep, registradoPor: ui.sesion.login, observacion: obs });
    if (!res.ok) { mostrarErrores('#msg-factura', res.errores); if (items.length) render(); return; }
    toast(res.pendientes ? `Cerrada con ${res.pendientes} pendiente(s).` : 'Reposición completada.', res.pendientes ? 'aviso' : 'ok');
    render();
  }

  function mostrarErrores(sel, errores) {
    const el = $(sel);
    if (!el) return;
    el.innerHTML = `<div class="errores">${errores.map((e) => `<div>• ${esc(e)}</div>`).join('')}</div>`;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  // ---------- Desde bodega ----------
  function vistaBodega() {
    if (ui.sku) return detalleBodega(ui.sku);
    const prods = Almacen.bodega();
    const total = prods.reduce((s, p) => s + p.disponible, 0);
    return `
      <h2 class="titulo">Reponer desde bodega</h2>
      <p class="sub">Productos que llegaron en facturas y aún no están en sala. Incluye lo que quedó de días anteriores.</p>
      <div class="resumen-dia"><span><b>${prods.length}</b> producto(s)</span><span>En bodega <b class="rojo">${n(total)}</b> unidades</span></div>
      <div class="fila-buscar"><input type="search" id="buscar-bodega" class="buscar" placeholder="Buscar producto o código" value="${esc(ui.bBuscar)}"><button class="escanear" data-accion="escanear" data-ctx="bodega" aria-label="Escanear código">📷</button></div>
      <div id="lista-bodega">${listaBodega(prods)}</div>`;
  }

  function listaBodega(prods) {
    const q = ui.bBuscar.trim().toLowerCase();
    const ls = prods.filter((p) => !q || (p.descripcion + ' ' + p.sku).toLowerCase().includes(q));
    if (!ls.length) return '<p class="vacio">No hay productos en bodega con esa búsqueda.</p>';
    return ls.map((p) => `
      <button class="tarjeta" data-accion="abrir-sku" data-sku="${esc(p.sku)}">
        <div class="fila-sup"><div><div class="nom">${esc(p.descripcion)}</div><div class="sub">Código ${esc(p.sku)} · ${esc(p.proveedores.join(', '))}</div></div></div>
        <div class="cifras"><span>En bodega <b class="rojo">${n(p.disponible)}</b></span><span>Stock Helpcom <b>${p.stock == null ? 'sin dato' : n(p.stock)}</b></span></div>
        <div class="chips">${p.tramos.map((t) => `<span class="chip">${Util.fmt(t.fecha)}${t.fecha < Util.hoy() ? ` · atrasado ${Almacen.diasAtraso(t.fecha)} d` : ''} · F${esc(t.factura)}: ${n(t.pendiente)}</span>`).join('')}</div>
      </button>`).join('');
  }

  function detalleBodega(sku) {
    const p = Almacen.bodega().find((x) => x.sku === sku);
    if (!p) { ui.sku = null; return vistaBodega(); }
    return `
      <button class="volver" data-accion="volver-bodega">← Volver a bodega</button>
      <section class="cab-doc">
        <h2>${esc(p.descripcion)}</h2>
        <div class="sub">Código ${esc(p.sku)} · ${esc(p.unidad)} · ${esc(p.proveedores.join(', '))}</div>
        <div class="cifras-grandes">
          <div><small>En bodega (facturas)</small><b class="rojo">${n(p.disponible)}</b></div>
          <div><small>Stock referencial Helpcom</small><b>${p.stock == null ? 'sin dato' : n(p.stock)}</b>${p.stockFecha ? `<small>al ${Util.fmt(p.stockFecha)}</small>` : ''}</div>
        </div>
        <p class="sub">Se descuenta primero de la factura más antigua:</p>
        <ul class="tramos">${p.tramos.map((t) => `<li>${Util.fmt(t.fecha)}${t.fecha < Util.hoy() ? ` <span class="rojo">(atrasado ${Almacen.diasAtraso(t.fecha)} día(s))</span>` : ''} · ${esc(t.proveedor)} F${esc(t.factura)}: <b>${n(t.pendiente)}</b></li>`).join('')}</ul>
      </section>
      <section class="panel accion">
        <label>Cantidad repuesta desde bodega (máximo ${n(p.disponible)})</label>
        <div class="stepper">
          <button data-accion="bpaso" data-d="-1" aria-label="Quitar uno">−</button>
          <input type="number" inputmode="numeric" id="b-cant" min="1" max="${p.disponible}" value="">
          <button data-accion="bpaso" data-d="1" aria-label="Sumar uno">+</button>
          <button class="todo" data-accion="btodo" data-max="${p.disponible}">Todo</button>
        </div>
        <div id="b-msg"></div>
        <label>Reponedor (quién hizo el trabajo)</label>
        ${repSelect('b-rep')}
        <label>Observación (opcional)</label>
        <textarea id="b-obs" rows="2" placeholder="Ej.: se repuso pack del pasillo 3"></textarea>
        <button class="principal grande" data-accion="registrar-bodega" data-sku="${esc(p.sku)}">Registrar reposición desde bodega</button>
      </section>`;
  }

  // ---------- Monitoreo ----------
  function vistaMonitoreo() {
    const f = ui.mon;
    const provs = [...new Set(Almacen.facturas().map((x) => x.proveedor))].sort();
    const esRep = ui.sesion.rol === 'reponedor';
    const reps = Almacen.reponedoresActivos();
    const m = Almacen.metricas(f);
    const cumpl = m.cumplimiento == null ? '—' : m.cumplimiento + '%';
    return `
      <h2 class="titulo">Monitoreo</h2>
      <section class="filtros">
        <div class="rapidos">
          <button data-accion="rango" data-r="hoy">Hoy</button>
          <button data-accion="rango" data-r="ayer">Ayer</button>
          <button data-accion="rango" data-r="7">7 días</button>
          <button data-accion="rango" data-r="30">30 días</button>
        </div>
        <div class="grilla-filtros">
          <label>Desde <input type="date" value="${f.desde}" data-mon="desde"></label>
          <label>Hasta <input type="date" value="${f.hasta}" data-mon="hasta"></label>
          <select data-mon="proveedor"><option value="todos">Todos los proveedores</option>${opciones(provs.map((p) => ({ v: p, t: p })), f.proveedor)}</select>
          <input type="search" data-mon="factura" placeholder="N° de factura" value="${esc(f.factura)}">
          <select data-mon="origen">${opciones([{ v: 'todos', t: 'Origen: todos' }, { v: 'factura', t: 'Desde factura' }, { v: 'bodega', t: 'Desde bodega' }], f.origen)}</select>
          <select data-mon="reponedor" ${esRep ? 'disabled' : ''}><option value="todos">Todos los reponedores</option>${opciones(reps.map((r) => ({ v: r.nombre, t: r.nombre })), f.reponedor)}</select>
          <select data-mon="cierre">${opciones([{ v: 'todas', t: 'Todas (cierre)' }, { v: 'cerradas', t: 'Cerradas' }, { v: 'abiertas', t: 'Sin cerrar' }], f.cierre)}</select>
        </div>
        <p class="sub">Las facturas se filtran por fecha, proveedor, N° y cierre. Origen y reponedor filtran las unidades repuestas.</p>
      </section>

      <section class="indicadores">
        <div class="ind"><small>Facturas cargadas</small><b>${n(m.facturas)}</b></div>
        <div class="ind"><small>Unidades llegadas</small><b>${n(m.llegadas)}</b></div>
        <div class="ind"><small>Repuestas en el período</small><b class="verde">${n(m.repuestas)}</b></div>
        <div class="ind"><small>Pendientes de estas facturas</small><b class="rojo">${n(m.pendientes)}</b></div>
        <div class="ind"><small>En bodega de días anteriores</small><b class="ambar">${n(m.bodegaAnterior)}</b></div>
        <div class="ind"><small>% cumplimiento</small><b>${cumpl}</b></div>
      </section>

      <h2>Por reponedor</h2>
      <p class="sub">Incluye a todos los reponedores activos. "Sin actividad" = nada repuesto ni cerrado en el período. % = cierres completos ÷ cierres.</p>
      <div class="tabla-wrap"><table>
        <thead><tr><th>Reponedor</th><th>Unidades</th><th>Avances</th><th>Cierres</th><th>Completos</th><th>%</th></tr></thead>
        <tbody>${m.reponedores.length ? m.reponedores.map((x) => {
          const sin = x.unidades === 0 && x.cierres === 0;
          return `<tr class="${sin ? 'sin-actividad' : ''}"><td>${esc(x.nombre)}${sin ? ' · <span class="badge gris">sin actividad</span>' : ''}</td><td>${n(x.unidades)}</td><td>${n(x.avances)}</td><td>${n(x.cierres)}</td><td>${n(x.completos)}</td><td>${x.pct == null ? '—' : x.pct + '%'}</td></tr>`;
        }).join('') : '<tr><td colspan="6">Sin movimientos en el período.</td></tr>'}</tbody>
      </table></div>

      <h2>Por factura (${n(m.filas.length)})</h2>
      <div class="tabla-wrap"><table>
        <thead><tr><th>Fecha</th><th>Proveedor</th><th>Factura</th><th>Llegó</th><th>Repuesto</th><th>Pendiente</th><th>%</th><th>Estado</th><th>Cerró</th></tr></thead>
        <tbody>${m.filas.length ? m.filas.map((x) => `<tr><td>${Util.fmt(x.fecha)}</td><td>${esc(x.proveedor)}</td><td>${esc(x.factura)}</td><td>${n(x.llegada)}</td><td>${n(x.repuesto)}</td><td class="${x.pendiente ? 'rojo' : ''}">${n(x.pendiente)}</td><td>${x.pct}%</td><td>${badge(x.estado)}</td><td>${x.cierre ? esc(x.cierre.reponedor) : '—'}</td></tr>`).join('') : '<tr><td colspan="9">Sin facturas con esos filtros.</td></tr>'}</tbody>
      </table></div>

      <h2>Discrepancias y observaciones (${n(m.discrepancias.length)})</h2>
      <div class="lista-disc">${m.discrepancias.length ? m.discrepancias.map((d) => `
        <div class="disc"><div class="fila-sup"><b>${esc(d.tipo)}</b><span class="sub">${Util.fmt(d.fecha)} ${esc(d.hora || '')}</span></div>
          <div>${esc(d.factura)} · ${esc(d.producto)}</div>
          <div class="sub">${esc(d.reponedor)}${d.obs ? ' · ' + esc(d.obs) : ''}</div></div>`).join('') : '<p class="vacio">Sin discrepancias en el período.</p>'}</div>`;
  }

  // ---------- Datos ----------
  function vistaDatos() {
    const esAdmin = ui.sesion.rol === 'admin';
    if (esAdmin && ui.perfiles === undefined && window.Nube) cargarPerfiles();
    const c = Almacen.config;
    const hist = Almacen.sincronizaciones.slice(0, 12);
    const msg = ui.msgDatos ? `<div class="aviso-ok">${esc(ui.msgDatos)}</div>` : '';
    const usuarios = Almacen.usuarios();
    const esEnc = ui.sesion.rol === 'encargado';
    const selLocal = esEnc
      ? `<select id="carga-local" disabled><option value="${esc(ui.sesion.local)}">${esc(ui.sesion.local)}</option></select>`
      : `<select id="carga-local">${opciones([{ v: '', t: 'Según la columna "local" del archivo (CSV)' }].concat(Almacen.LOCALES.map((l) => ({ v: l, t: l }))), '')}</select>`;
    return `
      <h2 class="titulo">Datos</h2>
      ${msg}
      ${esAdmin ? `
      <section class="panel">
        <h3>Facturas de Centaurus (solo administrador)</h3>
        <p class="sub">Baja del portal de Centaurus las facturas del rango y las deja para los locales. Requiere la ayuda abierta en este Mac ("Iniciar ayuda Centaurus.command"). Máximo 31 días.</p>
        <div class="grilla-form">
          <label>Desde <input type="date" id="c-desde" value="${Util.hoy().slice(0, 8)}01"></label>
          <label>Hasta <input type="date" id="c-hasta" value="${Util.hoy()}"></label>
        </div>
        <div class="botones"><button class="principal" data-accion="centaurus-bajar">Bajar y subir facturas</button></div>
        <div id="c-estado"></div>
      </section>` : ''}

      ${esAdmin ? `
      <section class="panel">
        <h3>Reponedores y usuarios</h3>
        <p class="sub">Se crean aquí y entran con el mismo usuario y clave que en Mermas. Cada persona entra con su propio usuario, para saber quién repone.</p>
        ${ui.perfiles ? `
        <div class="tabla-wrap"><table>
          <thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Local</th><th>Estado</th><th></th></tr></thead>
          <tbody>${ui.perfiles.map((p) => `<tr><td>${esc(p.nombre)}</td><td>${esc(p.login)}</td><td>${esc(ROLES[p.rol] ? ROLES[p.rol].nombre : p.rol)}</td><td>${esc(textoLocal(p.local))}</td><td>${p.activo ? '<span class="badge verde">Activo</span>' : '<span class="badge gris">Inactivo</span>'}</td><td>${p.login === ui.sesion.login ? '—' : `<button data-accion="perfil-activo" data-login="${esc(p.login)}" data-activar="${!p.activo}">${p.activo ? 'Desactivar' : 'Activar'}</button>`}</td></tr>`).join('')}</tbody>
        </table></div>` : '<p class="sub">Cargando usuarios…</p>'}
        <h3>Crear usuario</h3>
        <div class="grilla-form">
          <label>Nombre <input id="p-nombre"></label>
          <label>Usuario (letras, números, punto o guion) <input id="p-login" autocapitalize="none"></label>
          <label>Rol <select id="p-rol">${opciones([{ v: 'reponedor', t: 'Reponedor' }, { v: 'encargado', t: 'Encargado' }, { v: 'gerencia', t: 'Gerencia' }, { v: 'admin', t: 'Administrador' }], 'reponedor')}</select></label>
          <label>Local <select id="p-local">${opciones(Almacen.LOCALES.map((l) => ({ v: l, t: l })), '')}</select></label>
          <label>Clave inicial (mín. 6) <input id="p-clave" type="password"></label>
        </div>
        <div id="p-msg"></div>
        <button class="principal" data-accion="crear-perfil">Crear usuario</button>
        <h3>Cambiar clave de un usuario</h3>
        <div class="grilla-form">
          <label>Usuario <select id="pc-login">${opciones((ui.perfiles || []).map((p) => ({ v: p.login, t: p.nombre + ' (' + p.login + ')' })), '')}</select></label>
          <label>Nueva clave (mín. 6) <input id="pc-clave" type="password"></label>
        </div>
        <button data-accion="clave-perfil">Cambiar clave</button>
      </section>

      <section class="panel" style="display:none"><!-- usuarios locales: ya no se usan, el login es de Supabase -->
        <h3>Usuarios</h3>
        <p class="sub">Cada persona entra con su usuario, así queda registrado quién repone. Las claves de prueba (admin123, prueba123) deben cambiarse.</p>
        <div class="tabla-wrap"><table>
          <thead><tr><th>Nombre</th><th>Usuario</th><th>Rol</th><th>Local</th><th>Estado</th><th></th></tr></thead>
          <tbody>${usuarios.map((u) => `<tr><td>${esc(u.nombre)}</td><td>${esc(u.login)}</td><td>${esc(ROLES[u.rol] ? ROLES[u.rol].nombre : u.rol)}</td><td>${esc(textoLocal(u.local))}</td><td>${u.activo ? '<span class="badge verde">Activo</span>' : '<span class="badge gris">Inactivo</span>'}</td>
            <td>${u.id === ui.sesion.id ? '—' : `<button data-accion="toggle-usuario" data-id="${esc(u.id)}">${u.activo ? 'Desactivar' : 'Activar'}</button>`}</td></tr>`).join('')}</tbody>
        </table></div>
        <h3>Crear usuario</h3>
        <div class="grilla-form">
          <label>Nombre <input id="u-nombre" placeholder="Ej.: Camila Rojas"></label>
          <label>Usuario (sin tildes) <input id="u-login" placeholder="camila.rojas" autocapitalize="none"></label>
          <label>Rol <select id="u-rol">${opciones([{ v: 'reponedor', t: 'Reponedor' }, { v: 'encargado', t: 'Encargado' }, { v: 'gerencia', t: 'Gerencia' }, { v: 'admin', t: 'Administrador' }], 'reponedor')}</select></label>
          <label>Local (reponedor y encargado) <select id="u-local">${opciones(Almacen.LOCALES.map((l) => ({ v: l, t: l })), 'ANDES')}</select></label>
          <label>Clave inicial (mín. 6) <input id="u-clave" type="password"></label>
        </div>
        <div id="u-msg"></div>
        <button class="principal" data-accion="crear-usuario">Crear usuario</button>
        <h3>Cambiar clave de un usuario</h3>
        <div class="grilla-form">
          <label>Usuario <select id="cu-id">${opciones(usuarios.map((u) => ({ v: u.id, t: u.nombre + ' (' + u.login + ')' })), '')}</select></label>
          <label>Nueva clave (mín. 6) <input id="cu-clave" type="password"></label>
        </div>
        <button data-accion="cambiar-clave-usuario">Cambiar clave</button>
      </section>

      <section class="panel">
        <h3>Conector Helpcom (automático)</h3>
        <label>Forma de traer los datos</label>
        <select id="c-conector">${opciones([{ v: 'archivo', t: 'Archivo exportado (manual)' }, { v: 'endpoint', t: 'Endpoint intermedio (automático)' }], c.conector)}</select>
        <label>Dirección del endpoint (usar {fecha} si la lleva en la ruta)</label>
        <input id="c-endpoint" value="${esc(c.endpoint)}" placeholder="http://localhost:8787/helpcom/facturas">
        <label>Token (opcional)</label>
        <input id="c-token" type="password" value="${esc(c.token)}">
        <div class="botones">
          <button class="principal" data-accion="guardar-conector">Guardar conector</button>
          <button data-accion="probar-endpoint">Probar conexión</button>
        </div>
        <h3>Historial de importaciones</h3>
        <div class="tabla-wrap"><table>
          <thead><tr><th>Cuándo</th><th>Origen</th><th>Estado</th><th>Intentos</th><th>Detalle</th></tr></thead>
          <tbody>${hist.length ? hist.map((s) => `<tr><td>${Util.fmt(s.dia)} ${new Date(s.cuando).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })}</td><td>${esc(s.origen)}</td><td>${s.estado === 'ok' ? '<span class="badge verde">OK</span>' : '<span class="badge rojo">Error</span>'}</td><td>${s.intentos || 1}</td><td>${esc(s.mensaje || '')}</td></tr>`).join('') : '<tr><td colspan="5">Sin importaciones todavía.</td></tr>'}</tbody>
        </table></div>
      </section>

      <section class="panel">
        <h3>Respaldo y datos de prueba</h3>
        <div class="botones">
          <button data-accion="exportar">Exportar respaldo (JSON)</button>
          <button class="peligro" data-accion="restaurar-semilla">Restaurar datos de prueba</button>
        </div>
        <p class="sub">Restaurar reemplaza todos los datos de este equipo por el ejemplo (incluidos los usuarios de prueba).</p>
      </section>` : `<p class="sub">Los usuarios, el conector automático y la carga de XML los administra el Administrador.</p>`}`;
  }

  // ---------- eventos ----------
  function leerNumero(v) { const t = String(v ?? '').trim(); if (t === '') return 0; return Number(t.replace(',', '.')); }

  function ajustarBorrador(id, valor) {
    const inp = document.querySelector(`input[data-borrador="${id}"]`);
    const max = Number(inp ? inp.dataset.max : 0);
    const err = $('#err-' + id);
    let v = Math.max(0, Math.floor(valor));
    if (v > max) { v = max; if (err) err.textContent = `Pendiente: ${max}. No puede reponer más de lo que queda.`; }
    else if (err) err.textContent = '';
    ui.borrador[id] = v;
    if (inp) inp.value = v;
    return v;
  }

  // Opciones de carga según el rol: el encargado queda en su local; el administrador elige (o usa la columna del CSV).
  function cargaOpt() {
    if (ui.sesion.rol === 'encargado') return { localFijo: ui.sesion.local, local: ui.sesion.local };
    const v = $('#carga-local') ? $('#carga-local').value : '';
    return v ? { localFijo: v, local: v } : {};
  }

  // ---------- Lectura de códigos con la cámara ----------
  // Lector: BarcodeDetector del navegador (Chrome/Edge) o, si no existe (Safari/iPhone), la biblioteca ZXing incluida
  // en js/vendor. Si tampoco hay cámara, se escribe el código.
  let escaner = null;
  function abrirEscaner(alCapturar) {
    const usaZxing = typeof ZXing !== 'undefined' && !('BarcodeDetector' in window);
    const lectorDisponible = 'BarcodeDetector' in window || usaZxing;
    // La cámara solo existe en una página segura (https o localhost). Por http (p. ej. IP de la red) no hay cámara.
    const camaraDisponible = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    const hayDetector = lectorDisponible && camaraDisponible;
    const ov = document.createElement('div');
    ov.className = 'escaner';
    ov.innerHTML = `<div class="esc-caja">
      <div class="esc-top"><b>Escanear código</b><button class="ghost" id="esc-cerrar">Cerrar</button></div>
      ${hayDetector ? '<video id="esc-video" playsinline muted></video><p class="sub">Acerque el código de barras a la cámara.</p>'
        : (!camaraDisponible
          ? '<p class="aviso">Esta dirección no permite usar la cámara (el navegador exige https). Escriba el código.</p>'
          : '<p class="aviso">Este navegador no lee códigos con la cámara. Escriba el código.</p>')}
      <label>Código</label><input id="esc-manual" inputmode="numeric" autocomplete="off">
      <div class="botones"><button class="principal grande" id="esc-ok">Usar código</button></div>
      <div id="esc-msg"></div></div>`;
    document.body.appendChild(ov);
    const cerrar = () => {
      if (escaner) {
        if (escaner.lector) { try { escaner.lector.reset(); } catch (_) { /* ya parado */ } }
        escaner.stream.getTracks().forEach((t) => t.stop());
        escaner = null;
      }
      ov.remove();
    };
    let listo = false; // evita capturar dos veces el mismo código mientras se cierra
    const usar = (c) => { c = String(c || '').trim(); if (!c || listo) return; listo = true; cerrar(); alCapturar(c); };
    ov.querySelector('#esc-cerrar').onclick = cerrar;
    ov.querySelector('#esc-ok').onclick = () => usar(ov.querySelector('#esc-manual').value);
    ov.querySelector('#esc-manual').onkeydown = (e) => { if (e.key === 'Enter') usar(e.target.value); };
    if (!hayDetector) return;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then(async (stream) => {
        if (!ov.isConnected) { stream.getTracks().forEach((t) => t.stop()); return; }
        const video = ov.querySelector('#esc-video');
        video.srcObject = stream;
        video.play().catch(() => { /* el lector igual intenta leer cuando haya imagen */ });
        if (usaZxing) {
          const lector = new ZXing.BrowserMultiFormatReader();
          escaner = { stream, lector };
          lector.decodeFromVideoElementContinuously(video, (resultado) => { if (resultado) usar(resultado.getText()); })
            .catch(() => { /* si el video no arranca, el código se escribe a mano */ });
          return;
        }
        const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'] });
        escaner = { stream };
        const leer = async () => {
          if (!escaner) return;
          try {
            const r = await det.detect(video);
            if (r.length) { usar(r[0].rawValue); return; }
          } catch (_) { /* cuadro aún no listo */ }
          setTimeout(leer, 250);
        };
        leer();
      })
      .catch((err) => {
        const motivo = err && err.name === 'NotAllowedError' ? 'permiso denegado' : (err && err.message) || 'no disponible';
        ov.querySelector('#esc-msg').innerHTML = `<div class="errores">No se pudo usar la cámara (${esc(motivo)}). Escriba el código.</div>`;
      });
  }

  function alCodigoFactura(c) {
    const f = Almacen.factura(ui.key);
    const hay = f ? f.lineas.filter((l) => l.sku === c) : [];
    ui.buscar = c;
    render();
    if (!hay.length) toast(`El código ${c} no está en esta factura. Revise la bodega.`, 'aviso');
    else toast(`Encontrado: ${hay[0].descripcion}`);
  }

  function alCodigoBodega(c) {
    ui.bBuscar = c;
    render();
    const hay = Almacen.bodega().filter((p) => p.sku === c);
    toast(hay.length ? `En bodega: ${hay[0].descripcion}` : `El código ${c} no tiene unidades en bodega.`, hay.length ? 'ok' : 'aviso');
  }

  function soloAdmin() {
    if (ui.sesion && ui.sesion.rol === 'admin') return true;
    toast('Esta acción es solo del Administrador.', 'error');
    return false;
  }

  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-accion]');
    if (!el || el.disabled) return;
    const a = el.dataset.accion;
    try {
      switch (a) {
        case 'crear-perfil': {
          const rol = $('#p-rol').value;
          const local = (rol === 'admin' || rol === 'gerencia') ? 'TODOS' : $('#p-local').value;
          await window.Nube.gestionar({ accion: 'crear', nombre: $('#p-nombre').value, login: $('#p-login').value, rol, local, clave: $('#p-clave').value });
          toast('Usuario creado.');
          cargarPerfiles();
          break;
        }
        case 'perfil-activo': {
          await window.Nube.gestionar({ accion: el.dataset.activar === 'true' ? 'activar' : 'desactivar', login: el.dataset.login });
          toast('Estado cambiado.');
          cargarPerfiles();
          break;
        }
        case 'clave-perfil': {
          await window.Nube.gestionar({ accion: 'clave', login: $('#pc-login').value, clave: $('#pc-clave').value });
          toast('Clave cambiada.');
          break;
        }
        case 'entrar': {
          if (!window.Nube) return toast('No hay conexión con el servidor. Recargue la página.', 'error');
          const boton = el;
          boton.disabled = true;
          try {
            ui.accesos = await window.Nube.entrar($('#l-usuario').value, $('#l-clave').value);
            ui.seccion = 'inicio';
            render();
          } finally {
            boton.disabled = false;
          }
          break;
        }
        case 'crear-admin': {
          const login = $('#a-usuario').value.trim();
          if ($('#a-clave').value !== $('#a-clave2').value) return mostrarErrores('#a-msg', ['Las claves no coinciden.']);
          const r = Almacen.crearUsuario({ login, nombre: $('#a-nombre').value, rol: 'admin', clave: $('#a-clave').value });
          if (!r.ok) return mostrarErrores('#a-msg', [r.error]);
          entrar(Almacen.usuarioPorLogin(login));
          break;
        }
        case 'cambiar-mi-clave': {
          if (!Almacen.verificarLogin(ui.sesion.login, $('#k-actual').value)) return mostrarErrores('#k-msg', ['La clave actual no es correcta.']);
          if ($('#k-nueva').value !== $('#k-nueva2').value) return mostrarErrores('#k-msg', ['Las claves nuevas no coinciden.']);
          const r = Almacen.cambiarClave(ui.sesion.id, $('#k-nueva').value);
          if (!r.ok) return mostrarErrores('#k-msg', [r.error]);
          ui.vista = ROLES[ui.sesion.rol].vistas[0];
          toast('Clave cambiada.'); render(); break;
        }
        case 'salir': salir(); break;
        case 'seccion': ui.seccion = el.dataset.s; render(); window.scrollTo(0, 0); break;
        case 'ir-mermas': ui.seccion = 'mermas'; render(); window.scrollTo(0, 0); break;
        case 'ir-reposicion': {
          const rep = ui.accesos && ui.accesos.reposicion;
          if (!rep) { toast('Su cuenta no tiene acceso a Reposición.', 'error'); break; }
          if (ui.sesion && ui.sesion.id === rep.id) { ui.seccion = 'reposicion'; render(); window.scrollTo(0, 0); break; }
          await entrar(rep); window.scrollTo(0, 0); break;
        }
        case 'vista': ui.vista = el.dataset.v; ui.key = null; ui.sku = null; render(); window.scrollTo(0, 0); break;
        case 'dia': { ui.fecha = Util.sumarDias(ui.fecha, Number(el.dataset.d)); render(); break; }
        case 'todas-fechas': ui.todasFechas = !ui.todasFechas; render(); break;
        case 'abrir-factura': ui.key = el.dataset.key; ui.borrador = {}; ui.buscar = ''; render(); window.scrollTo(0, 0); break;
        case 'volver-factura': ui.key = null; ui.borrador = {}; render(); break;
        case 'paso': {
          const inp = document.querySelector(`input[data-borrador="${el.dataset.id}"]`);
          ajustarBorrador(el.dataset.id, leerNumero(inp ? inp.value : 0) + Number(el.dataset.d));
          break;
        }
        case 'todo': {
          const inp = document.querySelector(`input[data-borrador="${el.dataset.id}"]`);
          ajustarBorrador(el.dataset.id, Number(inp.dataset.max));
          break;
        }
        case 'guardar-avance': guardarAvance(); break;
        case 'cerrar-factura': cerrarFactura(); break;
        case 'reabrir': {
          if (!confirm('¿Reabrir esta factura? Se borra el cierre actual y podrá seguir repondiendo.')) return;
          Almacen.reabrirFactura(ui.key); toast('Factura reabierta.'); render(); break;
        }
        case 'abrir-sku': ui.sku = el.dataset.sku; render(); window.scrollTo(0, 0); break;
        case 'escanear': abrirEscaner(el.dataset.ctx === 'bodega' ? alCodigoBodega : alCodigoFactura); break;
        case 'volver-bodega': ui.sku = null; render(); break;
        case 'bpaso': {
          const inp = $('#b-cant'); const max = Number(inp.max);
          const v = Math.max(0, Math.min(max, Math.floor(leerNumero(inp.value) + Number(el.dataset.d))));
          inp.value = v || '';
          break;
        }
        case 'btodo': $('#b-cant').value = el.dataset.max; break;
        case 'registrar-bodega': {
          const cant = Math.floor(leerNumero($('#b-cant').value));
          const rep = $('#b-rep').value;
          ui.rep = rep;
          const r = Almacen.registrarBodega(el.dataset.sku, cant, { reponedor: rep, registradoPor: ui.sesion.login, observacion: $('#b-obs').value });
          if (!r.ok) return mostrarErrores('#b-msg', r.errores);
          toast(`Reposición desde bodega: ${n(r.n)} unidad(es).`);
          ui.sku = null; render(); break;
        }
        case 'rango': {
          const hoy = Util.hoy();
          const r = el.dataset.r;
          ui.mon.hasta = hoy;
          ui.mon.desde = r === 'ayer' ? Util.sumarDias(hoy, -1) : (r === 'hoy' ? hoy : Util.sumarDias(hoy, -(Number(r) - 1)));
          if (r === 'ayer') ui.mon.hasta = ui.mon.desde;
          render(); break;
        }
        case 'centaurus-bajar': centaurusIniciar(); break;
        case 'importar-texto': {
          const r = Helpcom.importarTexto($('#texto-helpcom').value, 'texto pegado', cargaOpt());
          ui.msgDatos = `Importado: ${r.mensaje}`; render(); toast('Importación lista.'); break;
        }
        case 'plantilla': {
          descargar(new Blob(['﻿' + Helpcom.plantillaCsv()], { type: 'text/csv;charset=utf-8' }), 'plantilla_helpcom.csv'); break;
        }
        case 'sync-endpoint': {
          Helpcom.sincronizarEndpoint(Util.hoy(), cargaOpt()).then((r) => { ui.msgDatos = `Sincronizado: ${r.mensaje}`; render(); toast('Sincronización lista.'); })
            .catch((err) => { toast('No se sincronizó: ' + err.message, 'error'); render(); });
          break;
        }
        case 'manual': {
          const l = {
            fecha: $('#m-fecha').value, proveedor: $('#m-prov').value.trim().toUpperCase(), factura: $('#m-fac').value.trim(),
            sku: $('#m-sku').value.trim(), descripcion: $('#m-desc').value.trim() || $('#m-sku').value.trim(),
            unidad: ($('#m-uni').value.trim() || 'UN').toUpperCase(), llegada: Math.floor(leerNumero($('#m-cant').value)),
            local: $('#m-local').value,
          };
          const faltan = [];
          if (!l.local) faltan.push('local');
          if (!l.fecha) faltan.push('fecha'); if (!l.proveedor) faltan.push('proveedor'); if (!l.factura) faltan.push('N° factura');
          if (!l.sku) faltan.push('código'); if (!(l.llegada > 0)) faltan.push('cantidad');
          if (faltan.length) return mostrarErrores('#m-msg', ['Falta: ' + faltan.join(', ') + '.']);
          const r = Almacen.agregarLineaManual(l);
          if (!r.ok) return mostrarErrores('#m-msg', [r.error]);
          ui.msgDatos = `Producto agregado a la factura ${l.factura} (${l.proveedor}).`; render(); break;
        }
        case 'crear-usuario': {
          if (!soloAdmin()) return;
          const r = Almacen.crearUsuario({ nombre: $('#u-nombre').value, login: $('#u-login').value, rol: $('#u-rol').value, local: $('#u-local').value, clave: $('#u-clave').value });
          if (!r.ok) return mostrarErrores('#u-msg', [r.error]);
          ui.msgDatos = 'Usuario creado. Entregue la clave inicial en persona.'; render(); break;
        }
        case 'toggle-usuario': {
          if (!soloAdmin()) return;
          const u = Almacen.usuarios().find((x) => x.id === el.dataset.id);
          const r = Almacen.setActivo(el.dataset.id, !u.activo);
          if (!r.ok) return toast(r.error, 'error');
          ui.msgDatos = `Usuario ${u.activo ? 'desactivado' : 'activado'}: ${u.nombre}.`; render(); break;
        }
        case 'cambiar-clave-usuario': {
          if (!soloAdmin()) return;
          const r = Almacen.cambiarClave($('#cu-id').value, $('#cu-clave').value);
          if (!r.ok) return toast(r.error, 'error');
          ui.msgDatos = 'Clave cambiada.'; render(); break;
        }
        case 'guardar-conector': {
          Almacen.guardarConfig({ conector: $('#c-conector').value, endpoint: $('#c-endpoint').value.trim(), token: $('#c-token').value.trim() });
          ui.msgDatos = 'Conector guardado.'; render(); break;
        }
        case 'probar-endpoint': {
          toast('Probando conexión…', 'aviso');
          Helpcom.probarEndpoint($('#c-endpoint').value.trim(), $('#c-token').value.trim())
            .then((r) => toast(`Conexión correcta: ${r.filas} fila(s), ${r.stock} stock (intentos: ${r.intentos}).`))
            .catch((err) => toast('Conexión fallida: ' + err.message, 'error'));
          break;
        }
        case 'exportar': {
          descargar(new Blob([Almacen.exportarJSON()], { type: 'application/json' }), `respaldo_reposicion_${Util.hoy()}.json`);
          break;
        }
        case 'restaurar-semilla': {
          if (!confirm('¿Reemplazar todos los datos de este equipo por los datos de prueba?')) return;
          Almacen.cargarSemilla(Seed.generar(Util.hoy()));
          ui.key = null; ui.sku = null; fijarSesion(null); localStorage.removeItem(SESION_KEY);
          toast('Datos de prueba restaurados. Entre de nuevo.'); render(); break;
        }
      }
    } catch (err) {
      toast(err.message || 'Error inesperado.', 'error');
    }
  });

  // Carga la lista de usuarios desde Supabase y vuelve a dibujar Datos.
  function cargarPerfiles() {
    ui.perfiles = null;
    window.Nube.listarPerfiles()
      .then((lista) => { ui.perfiles = lista; render(); })
      .catch((err) => { ui.perfiles = []; toast(err.message, 'error'); render(); });
  }

  function descargar(blob, nombre) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nombre; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target && e.target.id === 'l-clave') { const b = document.querySelector('[data-accion="entrar"]'); if (b) b.click(); }
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.borrador) {
      if (t.value === '') { ui.borrador[t.dataset.borrador] = 0; return; }
      ajustarBorrador(t.dataset.borrador, leerNumero(t.value));
      return;
    }
    if (t.id === 'buscar-linea') { ui.buscar = t.value; refrescarLista(); return; }
    if (t.id === 'buscar-bodega') { ui.bBuscar = t.value; const el = $('#lista-bodega'); if (el) el.innerHTML = listaBodega(Almacen.bodega()); }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    const c = t.dataset && t.dataset.cambio;
    if (c === 'fecha') { ui.fecha = t.value || Util.hoy(); render(); return; }
    if (c === 'fProv') { ui.fProv = t.value; render(); return; }
    if (c === 'fEstado') { ui.fEstado = t.value; render(); return; }
    if (c === 'fTexto') { ui.fTexto = t.value; render(); return; }
    if (t.dataset && t.dataset.mon) {
      ui.mon[t.dataset.mon] = t.value;
      if (t.dataset.mon === 'desde' && ui.mon.hasta < t.value) ui.mon.hasta = t.value;
      if (t.dataset.mon === 'hasta' && ui.mon.desde > t.value) ui.mon.desde = t.value;
      render(); return;
    }
    if (t.id === 'archivo-helpcom' && t.files && t.files[0]) {
      const file = t.files[0];
      const lector = new FileReader();
      lector.onload = () => {
        try {
          const r = Helpcom.importarTexto(String(lector.result), file.name, cargaOpt());
          ui.msgDatos = `${file.name}: ${r.mensaje}`;
          toast('Archivo importado.');
        } catch (err) { toast('No se importó: ' + err.message, 'error'); }
        render();
      };
      lector.onerror = () => toast('No se pudo leer el archivo.', 'error');
      lector.readAsText(file, 'utf-8');
      return;
    }
    if (t.id === 'xml-archivos' && t.files && t.files.length) {
      if (!soloAdmin()) { t.value = ''; return; }
      const opt = cargaOpt();
      Promise.all(Array.from(t.files).map((f) => f.text().then((texto) => ({ nombre: f.name, texto })))).then((lista) => {
        const res = Helpcom.importarXml(lista, opt);
        const ok = res.filter((r) => r.ok).length;
        ui.msgDatos = `XML: ${ok} de ${res.length} archivo(s) cargados. ` + res.map((r) => (r.ok ? `✔ ${r.nombre}: ${r.mensaje}` : `✖ ${r.nombre}: ${r.mensaje}`)).join(' ');
        toast(ok === res.length ? 'XML cargados.' : 'Algunos XML no se cargaron; revise el detalle.', ok === res.length ? 'ok' : 'aviso');
        render();
      });
    }
  });

  // ---------- arranque ----------
  function arrancar() {
    Almacen.cargar();
    if (!Almacen.datos.semilla && Almacen.datos.lineas.length === 0 && Almacen.datos.avances.length === 0) {
      Almacen.cargarSemilla(Seed.generar(Util.hoy()));
    }
    render();
    // Si este navegador ya tiene una sesión de Supabase abierta, entra directo.
    const alEntrar = async () => {
      const a = await window.Nube.accesosActuales();
      if (a) { ui.accesos = a; ui.seccion = 'inicio'; render(); }
    };
    if (window.Nube) alEntrar(); else window.addEventListener('nube-lista', alEntrar, { once: true });
    // Si un guardado falla, se avisa y se vuelve a leer lo que hay en el servidor.
    window.addEventListener('nube-error', (e) => toast(e.detail, 'error'));
    window.addEventListener('nube-recargar', async () => {
      try { Almacen.activarNube(await window.Nube.cargarDatos()); render(); }
      catch (err) { toast(err.message, 'error'); }
    });
  }
  arrancar();
})();
