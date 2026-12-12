/* Capa de datos y reglas de negocio. Sin dependencias.
 * Hoy guarda en localStorage. Para pasar a una API/base compartida,
 * se reemplazan solo las funciones de "persistencia" (cargar / guardar).
 */

const Util = {
  pad: (n) => String(n).padStart(2, '0'),
  iso(d) { return `${d.getFullYear()}-${Util.pad(d.getMonth() + 1)}-${Util.pad(d.getDate())}`; },
  hoy() { return Util.iso(new Date()); },
  sumarDias(iso, n) { const [y, m, d] = iso.split('-').map(Number); return Util.iso(new Date(y, m - 1, d + n)); },
  hora() { const d = new Date(); return `${Util.pad(d.getHours())}:${Util.pad(d.getMinutes())}`; },
  fmt(iso) { if (!iso) return '—'; const [y, m, d] = iso.split('-'); return `${d}-${m}-${y}`; },
  n(x) { return (Number(x) || 0).toLocaleString('es-CL'); },
  uid() { return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 7); },
  esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
};

const Almacen = (() => {
  const CLAVE = 'control_reposicion_v1';
  // Locales de Duck Market (mismos nombres que la planilla de proveedores).
  const LOCALES = ['ANDES', 'SAN MARTIN', 'LAS ENCINAS'];
  const LOCAL_SIN = 'SIN LOCAL';   // datos antiguos sin local (solo los ven administrador y gerencia)
  const LOCAL_TODOS = 'TODOS';     // administrador y gerencia ven todos los locales
  let D = null;
  // Con sesión en el servidor (Supabase) los datos vienen de la nube: no se guardan en el navegador.
  let NUBE = false;
  // Ámbito de la sesión: un local, o null = todos. Lo fija la app al entrar.
  let AMBITO = null;
  const lineasVisibles = () => (AMBITO ? D.lineas.filter((l) => l.local === AMBITO) : D.lineas);

  function vacio() {
    return {
      version: 1, semilla: false,
      lineas: [],        // productos llegados por factura (una fila por producto)
      avances: [],       // cada reposición registrada (desde factura o desde bodega)
      cierres: [],       // checks "reposición completada" por factura
      stock: {},         // stock referencial de bodega (dato de Helpcom): { sku: {cantidad, fecha} }
      usuarios: [],      // [{id, login, nombre, rol, activo, sal, hash}]
      sincronizaciones: [],
      config: { conector: 'archivo', endpoint: '', token: '' },
    };
  }

  function guardar() {
    if (NUBE) { if (window.Nube) window.Nube.sincronizar(D); return; }
    try { localStorage.setItem(CLAVE, JSON.stringify(D)); }
    catch (err) { throw new Error('No se pudo guardar en este equipo (memoria del navegador llena). Exporte un respaldo.'); }
  }

  function cargar() {
    let raw = null;
    try { raw = localStorage.getItem(CLAVE); } catch (_) { raw = null; }
    if (!raw) { D = vacio(); return D; }
    try { D = JSON.parse(raw); if (!D.usuarios) D.usuarios = []; migrar(); }
    catch (_) {
      // No sobrescribir datos dañados: se guardan aparte.
      try { localStorage.setItem(CLAVE + '_danado', raw); } catch (_) { /* nada */ }
      D = vacio();
    }
    return D;
  }

  // Datos guardados antes de existir el local: se marcan "SIN LOCAL" y sus cierres se ajustan a la clave nueva.
  function migrar() {
    for (const l of D.lineas) if (!l.local) l.local = LOCAL_SIN;
    for (const c of D.cierres) {
      if (c.facturaKey && c.facturaKey.split('|').length === 3) c.facturaKey += '|' + LOCAL_SIN;
    }
    for (const u of D.usuarios) if (!u.local) u.local = (u.rol === 'admin' || u.rol === 'gerencia') ? LOCAL_TODOS : LOCAL_SIN;
  }

  function reemplazar(nuevo) {
    if (NUBE) throw new Error('Esta función no está disponible con los datos del servidor.');
    D = nuevo; migrar(); guardar();
  }
  // Pasa a usar los datos del servidor (al entrar). Lo cargado ya está en la nube: no se reenvía.
  function activarNube(datos) {
    D = { ...vacio(), ...datos };
    NUBE = true;
    if (window.Nube) window.Nube.marcarEnviados(D);
  }
  function desactivarNube() { NUBE = false; D = vacio(); }
  function restaurarJSON(texto) {
    const obj = JSON.parse(texto);
    if (!obj || !Array.isArray(obj.lineas) || !Array.isArray(obj.avances)) throw new Error('El archivo no es un respaldo válido de esta app.');
    reemplazar({ ...vacio(), ...obj });
  }
  function exportarJSON() { return JSON.stringify(D, null, 2); }

  // La factura se identifica por fecha + proveedor + N° + local (la misma factura puede llegar a dos locales).
  const keyDe = (l) => `${l.fecha}|${l.proveedor}|${l.factura}|${l.local}`;

  function mapaRep() {
    const m = {};
    for (const a of D.avances) m[a.lineaId] = (m[a.lineaId] || 0) + a.cantidad;
    return m;
  }
  const rep = (l, m) => m[l.id] || 0;
  const pend = (l, m) => Math.max(0, l.llegada - rep(l, m));
  const estadoLinea = (r, llegada) => (r === 0 ? 'Pendiente' : (r < llegada ? 'Parcial' : 'Completa'));

  function cierreDe(key) {
    let c = null;
    for (const x of D.cierres) if (x.facturaKey === key) c = x;
    return c;
  }

  function facturas() {
    const mapa = new Map();
    for (const l of lineasVisibles()) {
      const k = keyDe(l);
      if (!mapa.has(k)) mapa.set(k, { key: k, fecha: l.fecha, proveedor: l.proveedor, factura: l.factura, local: l.local, lineas: [] });
      mapa.get(k).lineas.push(l);
    }
    return [...mapa.values()].sort((a, b) => b.fecha.localeCompare(a.fecha) || a.proveedor.localeCompare(b.proveedor) || a.factura.localeCompare(b.factura));
  }
  const factura = (key) => facturas().find((f) => f.key === key) || null;

  function resumen(f, m) {
    m = m || mapaRep();
    let llegada = 0, repuesto = 0, pendiente = 0;
    for (const l of f.lineas) {
      const r = rep(l, m);
      llegada += l.llegada; repuesto += r; pendiente += Math.max(0, l.llegada - r);
    }
    const c = cierreDe(f.key);
    let estado;
    if (c) estado = c.pendientes > 0 ? 'Cerrada con diferencia' : 'Cerrada';
    else if (repuesto === 0) estado = 'Sin reponer';
    else if (pendiente === 0) estado = 'Completa';
    else estado = 'En proceso';
    return { llegada, repuesto, pendiente, lineas: f.lineas.length, cierre: c, estado, pct: llegada ? Math.round(repuesto * 100 / llegada) : 0 };
  }

  function resumenes() {
    const m = mapaRep();
    const out = new Map();
    for (const f of facturas()) out.set(f.key, resumen(f, m));
    return out;
  }

  function detalleLineas(f, m) {
    m = m || mapaRep();
    return f.lineas.map((l) => {
      const r = rep(l, m);
      return { ...l, repuesto: r, pendiente: Math.max(0, l.llegada - r), estado: estadoLinea(r, l.llegada) };
    });
  }

  // ---- Reposición desde factura y desde bodega ----
  // Una factura de hoy se repone desde la factura. Una de días anteriores solo mientras nadie la haya tocado;
  // si ya tuvo algún movimiento, su saldo se repone solo desde Bodega (FIFO, la más antigua primero).
  function facturaConMovimiento(key) {
    const ids = new Set(lineasVisibles().filter((l) => keyDe(l) === key).map((l) => l.id));
    return D.avances.some((a) => ids.has(a.lineaId));
  }
  function desdeFacturaPermitido(l) {
    if (l.fecha === Util.hoy()) return true;
    return l.fecha < Util.hoy() && !facturaConMovimiento(keyDe(l));
  }
  // Días desde que llegó la factura hasta hoy (0 = llegó hoy).
  function diasAtraso(fecha) {
    return Math.round((new Date(Util.hoy()) - new Date(fecha)) / 86400000);
  }

  function validarAvances(items) {
    const m = mapaRep();
    const porId = new Map(lineasVisibles().map((l) => [l.id, l]));
    const cerradas = new Set(D.cierres.map((c) => c.facturaKey));
    const errores = [];
    for (const it of items) {
      const l = porId.get(it.lineaId);
      if (!l) { errores.push('Producto no encontrado en su local.'); continue; }
      const p = pend(l, m);
      if (!Number.isInteger(it.cantidad) || it.cantidad < 0) errores.push(`${l.descripcion}: cantidad no válida.`);
      else if (it.cantidad > p) errores.push(`${l.descripcion}: no puede reponer ${it.cantidad}; solo quedan ${p} pendientes de los ${l.llegada} que llegaron.`);
      if (it.modo === 'factura' && cerradas.has(keyDe(l))) errores.push(`${l.descripcion}: la factura ${l.factura} está cerrada. Reábrala para seguir.`);
      // Facturas de días anteriores con movimiento: su saldo solo se repone desde Bodega.
      if (it.modo === 'factura' && !desdeFacturaPermitido(l)) errores.push(`${l.descripcion}: la factura ${l.factura} del ${Util.fmt(l.fecha)} ya tuvo movimientos. Repóngala desde Bodega.`);
    }
    return errores;
  }

  function registrarAvances(items, datos) {
    if (!datos.reponedor) return { ok: false, errores: ['Indique el reponedor.'] };
    const pos = items.filter((i) => i.cantidad > 0);
    if (!pos.length) return { ok: false, errores: ['No hay cantidades para guardar. Escriba lo que repuso.'] };
    const errores = validarAvances(pos.map((i) => ({ ...i, modo: 'factura' })));
    if (errores.length) return { ok: false, errores };
    const fecha = Util.hoy(), hora = Util.hora();
    for (const it of pos) {
      D.avances.push({ id: Util.uid(), lineaId: it.lineaId, fecha, hora, cantidad: it.cantidad, modo: 'factura', reponedor: datos.reponedor, registradoPor: datos.registradoPor || '', observacion: (datos.observacion || '').trim(), creado: new Date().toISOString() });
    }
    guardar();
    return { ok: true, n: pos.length };
  }

  // Productos con algo pendiente (en bodega), incluye lo que quedó de días anteriores.
  function bodega() {
    const m = mapaRep();
    const mapa = new Map();
    const ordenadas = [...lineasVisibles()].sort((a, b) => a.fecha.localeCompare(b.fecha));
    for (const l of ordenadas) {
      const p = pend(l, m);
      if (p <= 0) continue;
      if (!mapa.has(l.sku)) {
        mapa.set(l.sku, {
          sku: l.sku, descripcion: l.descripcion, unidad: l.unidad, proveedores: new Set(),
          disponible: 0, tramos: [],
          stock: D.stock[l.sku] ? D.stock[l.sku].cantidad : null,
          stockFecha: D.stock[l.sku] ? D.stock[l.sku].fecha : null,
        });
      }
      const x = mapa.get(l.sku);
      x.disponible += p;
      x.proveedores.add(l.proveedor);
      x.tramos.push({ lineaId: l.id, fecha: l.fecha, factura: l.factura, proveedor: l.proveedor, pendiente: p });
    }
    return [...mapa.values()]
      .map((x) => ({ ...x, proveedores: [...x.proveedores] }))
      .sort((a, b) => b.disponible - a.disponible || a.descripcion.localeCompare(b.descripcion));
  }

  // Descuenta primero de la factura más antigua (FIFO).
  function registrarBodega(sku, cantidad, datos) {
    if (!datos.reponedor) return { ok: false, errores: ['Indique el reponedor.'] };
    if (!Number.isInteger(cantidad) || cantidad <= 0) return { ok: false, errores: ['Indique una cantidad mayor a cero.'] };
    const prod = bodega().find((p) => p.sku === sku);
    const disp = prod ? prod.disponible : 0;
    if (cantidad > disp) return { ok: false, errores: [`En bodega hay ${disp} de este producto. No puede reponer ${cantidad}.`] };
    const fecha = Util.hoy(), hora = Util.hora();
    let resto = cantidad;
    for (const t of prod.tramos) {
      if (resto <= 0) break;
      const q = Math.min(resto, t.pendiente);
      D.avances.push({ id: Util.uid(), lineaId: t.lineaId, fecha, hora, cantidad: q, modo: 'bodega', reponedor: datos.reponedor, registradoPor: datos.registradoPor || '', observacion: (datos.observacion || '').trim(), creado: new Date().toISOString() });
      resto -= q;
    }
    guardar();
    return { ok: true, n: cantidad };
  }

  // ---- Check de reposición completada ----
  function cerrarFactura(key, datos) {
    const f = factura(key);
    if (!f) return { ok: false, errores: ['Factura no encontrada.'] };
    if (!datos.reponedor) return { ok: false, errores: ['Indique el reponedor.'] };
    if (cierreDe(key)) return { ok: false, errores: ['Esta factura ya está cerrada.'] };
    const r = resumen(f);
    if (r.pendiente > 0 && !(datos.observacion || '').trim()) {
      return { ok: false, errores: [`Quedan ${r.pendiente} unidades pendientes. Escriba la observación (diferencia o producto dejado en bodega).`] };
    }
    D.cierres.push({
      id: Util.uid(), facturaKey: key, local: f.local, proveedor: f.proveedor, factura: f.factura, fechaFactura: f.fecha,
      fecha: Util.hoy(), hora: Util.hora(), reponedor: datos.reponedor, registradoPor: datos.registradoPor || '',
      observacion: (datos.observacion || '').trim(), pendientes: r.pendiente,
    });
    guardar();
    return { ok: true, pendientes: r.pendiente };
  }

  function reabrirFactura(key) {
    D.cierres = D.cierres.filter((c) => c.facturaKey !== key);
    guardar();
  }

  // ---- Importación (Helpcom) ----
  function importarLineas(lineas, stock) {
    const existentes = new Set(D.lineas.map(keyDe));
    // (la clave incluye el local: una misma factura en otro local sí se carga)
    const grupos = new Map();
    for (const l of lineas) {
      const k = keyDe(l);
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(l);
    }
    const ahora = new Date().toISOString();
    let facNuevas = 0, facYa = 0, lineasNuevas = 0;
    for (const [k, ls] of grupos) {
      // Factura ya procesada: no se vuelve a cargar (evita duplicados).
      if (existentes.has(k)) { facYa++; continue; }
      facNuevas++;
      const porSku = new Map();
      for (const l of ls) {
        if (porSku.has(l.sku)) porSku.get(l.sku).llegada += l.llegada;
        else porSku.set(l.sku, { ...l });
      }
      for (const l of porSku.values()) {
        D.lineas.push({ id: Util.uid(), clave: `${k}|${l.sku}`, ...l, origen: 'helpcom', importado: ahora });
        lineasNuevas++;
      }
    }
    for (const [sku, v] of Object.entries(stock || {})) D.stock[sku] = v;
    guardar();
    return { facNuevas, facYa, lineasNuevas };
  }

  function agregarLineaManual(l) {
    const k = keyDe(l);
    if (D.lineas.some((x) => keyDe(x) === k && x.sku === l.sku)) return { ok: false, error: `La factura ${l.factura} ya tiene el código ${l.sku}.` };
    D.lineas.push({ id: Util.uid(), clave: `${k}|${l.sku}`, ...l, origen: 'manual', importado: new Date().toISOString() });
    guardar();
    return { ok: true };
  }

  function registrarSync(s) {
    D.sincronizaciones.unshift({ id: Util.uid(), cuando: new Date().toISOString(), dia: Util.hoy(), ...s });
    D.sincronizaciones = D.sincronizaciones.slice(0, 60);
    guardar();
  }
  const hoyImportado = () => D.sincronizaciones.some((s) => s.estado === 'ok' && s.dia === Util.hoy() && s.origen === 'archivo')
    || D.sincronizaciones.some((s) => s.estado === 'ok' && s.dia === Util.hoy() && s.origen === 'endpoint');

  // ---- Métricas por período ----
  function metricas(f) {
    const m = mapaRep();
    const txt = (f.factura || '').trim().toLowerCase();
    const todas = facturas().filter((fa) =>
      (!f.proveedor || f.proveedor === 'todos' || fa.proveedor === f.proveedor) &&
      (!txt || fa.factura.toLowerCase().includes(txt)));
    const lineaFac = new Map();
    for (const fa of todas) for (const l of fa.lineas) lineaFac.set(l.id, fa);
    const avances = D.avances.filter((a) =>
      a.fecha >= f.desde && a.fecha <= f.hasta && lineaFac.has(a.lineaId) &&
      (f.origen === 'todos' || a.modo === f.origen) &&
      (f.reponedor === 'todos' || a.reponedor === f.reponedor));
    const tocada = new Set(avances.map((a) => lineaFac.get(a.lineaId).key));

    const vista = todas.filter((fa) => {
      if (fa.fecha < f.desde || fa.fecha > f.hasta) return false;
      const c = cierreDe(fa.key);
      if (f.cierre === 'cerradas' && !c) return false;
      if (f.cierre === 'abiertas' && c) return false;
      if (f.reponedor !== 'todos' && !(tocada.has(fa.key) || (c && c.reponedor === f.reponedor))) return false;
      return true;
    });

    let llegadas = 0, pendientes = 0, repVista = 0;
    const filas = vista.map((fa) => {
      const r = resumen(fa, m);
      llegadas += r.llegada; pendientes += r.pendiente; repVista += r.repuesto;
      return { key: fa.key, fecha: fa.fecha, proveedor: fa.proveedor, factura: fa.factura, ...r };
    }).sort((a, b) => b.fecha.localeCompare(a.fecha) || a.proveedor.localeCompare(b.proveedor));

    const repuestas = avances.reduce((s, a) => s + a.cantidad, 0);
    let bodegaAnterior = 0;
    for (const fa of todas) if (fa.fecha < f.desde) for (const l of fa.lineas) bodegaAnterior += pend(l, m);

    // Por reponedor
    const porRep = new Map();
    const get = (nombre) => { if (!porRep.has(nombre)) porRep.set(nombre, { nombre, unidades: 0, avances: 0, cierres: 0, completos: 0 }); return porRep.get(nombre); };
    for (const a of avances) { const x = get(a.reponedor); x.unidades += a.cantidad; x.avances++; }
    const clavesTodas = new Set(todas.map((x) => x.key));
    for (const c of D.cierres) {
      if (c.fecha < f.desde || c.fecha > f.hasta || !clavesTodas.has(c.facturaKey)) continue;
      if (f.reponedor !== 'todos' && c.reponedor !== f.reponedor) continue;
      const x = get(c.reponedor); x.cierres++; if (c.pendientes === 0) x.completos++;
    }
    for (const u of reponedoresActivos()) {
      if (f.reponedor === 'todos' || f.reponedor === u.nombre) get(u.nombre);
    }
    const reponedores = [...porRep.values()].map((x) => ({ ...x, pct: x.cierres ? Math.round(x.completos * 100 / x.cierres) : null }))
      .sort((a, b) => b.unidades - a.unidades || a.nombre.localeCompare(b.nombre));

    // Discrepancias
    const disc = [];
    for (const c of D.cierres) {
      if (c.fecha < f.desde || c.fecha > f.hasta || !clavesTodas.has(c.facturaKey) || c.pendientes <= 0) continue;
      if (f.reponedor !== 'todos' && c.reponedor !== f.reponedor) continue;
      disc.push({ tipo: 'Cierre con diferencia', fecha: c.fecha, hora: c.hora, factura: `${c.proveedor} · ${c.factura}`, producto: `${c.pendientes} u. pendientes`, reponedor: c.reponedor, obs: c.observacion });
    }
    for (const a of avances) {
      if (!a.observacion) continue;
      const fa = lineaFac.get(a.lineaId);
      const l = fa.lineas.find((x) => x.id === a.lineaId);
      disc.push({ tipo: a.modo === 'bodega' ? 'Desde bodega' : 'Avance con observación', fecha: a.fecha, hora: a.hora, factura: `${fa.proveedor} · ${fa.factura}`, producto: `${l.descripcion} (${a.cantidad} u.)`, reponedor: a.reponedor, obs: a.observacion });
    }
    disc.sort((x, y) => (y.fecha + (y.hora || '')).localeCompare(x.fecha + (x.hora || '')));

    return {
      facturas: vista.length, llegadas, pendientes, repuestas, bodegaAnterior,
      cumplimiento: llegadas ? Math.round(repVista * 100 / llegadas) : null,
      filas, reponedores, discrepancias: disc,
    };
  }

  // ---- Usuarios (login por persona) ----
  const ROLES_VALIDOS = ['reponedor', 'encargado', 'gerencia', 'admin'];
  const publico = (u) => ({ id: u.id, login: u.login, nombre: u.nombre, rol: u.rol, activo: u.activo, local: u.local });
  // Local que corresponde a un rol: administrador y gerencia ven todos; los demás, uno solo.
  const localDeRol = (rol, local) => (rol === 'admin' || rol === 'gerencia' ? LOCAL_TODOS : local);
  function usuarios() { return D.usuarios.slice().sort((x, y) => x.nombre.localeCompare(y.nombre)).map(publico); }
  function usuarioPorLogin(login) {
    const l = String(login || '').trim().toLowerCase();
    return D.usuarios.find((u) => u.login === l) || null;
  }
  function reponedoresActivos() {
    return usuarios().filter((u) => u.rol === 'reponedor' && u.activo && (!AMBITO || u.local === AMBITO));
  }
  function administradoresActivos() { return D.usuarios.filter((u) => u.rol === 'admin' && u.activo).length; }

  function crearUsuario({ login, nombre, rol, clave, local }) {
    login = String(login || '').trim().toLowerCase();
    nombre = String(nombre || '').trim();
    if (!/^[a-z0-9._]{3,20}$/.test(login)) return { ok: false, error: 'El usuario debe tener 3 a 20 letras (sin tildes), números, punto o guion bajo.' };
    if (!nombre) return { ok: false, error: 'Escriba el nombre de la persona.' };
    if (!ROLES_VALIDOS.includes(rol)) return { ok: false, error: 'Rol no válido.' };
    const loc = localDeRol(rol, local);
    if (loc !== LOCAL_TODOS && !LOCALES.includes(loc)) return { ok: false, error: 'Elija el local del usuario.' };
    if (!clave || clave.length < 6) return { ok: false, error: 'La clave debe tener al menos 6 caracteres.' };
    if (usuarioPorLogin(login)) return { ok: false, error: `El usuario "${login}" ya existe.` };
    const c = Seguridad.crearClave(clave);
    D.usuarios.push({ id: Util.uid(), login, nombre, rol, local: loc, activo: true, sal: c.sal, hash: c.hash, creado: new Date().toISOString() });
    guardar();
    return { ok: true };
  }

  function cambiarClave(id, clave) {
    if (!clave || clave.length < 6) return { ok: false, error: 'La clave debe tener al menos 6 caracteres.' };
    const u = D.usuarios.find((x) => x.id === id);
    if (!u) return { ok: false, error: 'Usuario no encontrado.' };
    const c = Seguridad.crearClave(clave);
    u.sal = c.sal; u.hash = c.hash;
    guardar();
    return { ok: true };
  }

  function setActivo(id, activo) {
    const u = D.usuarios.find((x) => x.id === id);
    if (!u) return { ok: false, error: 'Usuario no encontrado.' };
    if (!activo && u.rol === 'admin' && administradoresActivos() <= 1) return { ok: false, error: 'Debe quedar al menos un administrador activo.' };
    u.activo = !!activo;
    guardar();
    return { ok: true };
  }

  function verificarLogin(login, clave) {
    const u = usuarioPorLogin(login);
    if (!u || !u.activo) return null;
    return Seguridad.verificar(clave, u) ? publico(u) : null;
  }

  function guardarConfig(cfg) { D.config = { ...D.config, ...cfg }; guardar(); }

  function cargarSemilla(datos) { reemplazar({ ...datos, semilla: true }); }

  return {
    LOCALES, LOCAL_SIN, LOCAL_TODOS, localDeRol,
    // Sin local o con un local no válido (p. ej. usuario antiguo "SIN LOCAL") no ve ningún dato.
    fijarAmbito(local) {
      if (!local || local === LOCAL_TODOS) AMBITO = null;
      else AMBITO = LOCALES.includes(local) ? local : '(sin local válido)';
    },
    get ambito() { return AMBITO; },
    cargar, guardar, reemplazar, restaurarJSON, exportarJSON, cargarSemilla, activarNube, desactivarNube,
    get datos() { return D; },
    keyDe, mapaRep, facturas, factura, resumen, resumenes, detalleLineas, cierreDe,
    desdeFacturaPermitido, diasAtraso,
    registrarAvances, bodega, registrarBodega, cerrarFactura, reabrirFactura,
    importarLineas, agregarLineaManual, registrarSync, hoyImportado,
    metricas, usuarios, reponedoresActivos, usuarioPorLogin, crearUsuario, cambiarClave, setActivo, verificarLogin, guardarConfig,
    get config() { return D.config; },
    get sincronizaciones() { return D.sincronizaciones; },
    get stock() { return D.stock; },
  };
})();
