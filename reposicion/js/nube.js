/* Conexión de la Reposición con Supabase (mismo proyecto que Mermas).
   - Login: usuario y clave de Supabase Auth; rol y local salen de rep_perfiles.
   - Datos: se cargan al entrar (el servidor filtra por local) y cada cambio nuevo se envía a las tablas rep_*.
   Esta capa no conoce las reglas de negocio: solo lee, inserta y borra filas. */
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm';

const sb = createClient('https://dnaqxvpwubjaltaxkrpa.supabase.co', 'sb_publishable_DEBHKYFt1PwYvoy-OYxbsA_YBCW9nUI');
// Los usuarios de Mermas entran con usuario; por dentro su correo es usuario@mermas.duckmarket.cl.
const DOMINIO = 'mermas.duckmarket.cl';
const LOTE = 500;
const PAGINA = 1000;

// ---------- login ----------
async function perfilActual() {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data, error } = await sb.from('rep_perfiles')
    .select('user_id, login, nombre, rol, local, activo')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error || !data || !data.activo) return null;
  return { id: data.user_id, login: data.login, nombre: data.nombre, rol: data.rol, local: data.local };
}

// Qué programas puede usar esta cuenta: Reposición (rep_perfiles) y Mermas (mer_perfiles).
async function accesosDe(uid, correo) {
  const [rep, mer] = await Promise.all([
    sb.from('rep_perfiles').select('user_id, login, nombre, rol, local, activo').eq('user_id', uid).maybeSingle(),
    sb.from('mer_perfiles').select('activo').eq('user_id', uid).maybeSingle(),
  ]);
  const r = rep.data && rep.data.activo ? rep.data : null;
  const reposicion = r ? { id: r.user_id, login: r.login, nombre: r.nombre, rol: r.rol, local: r.local } : null;
  const mermas = !!(mer.data && mer.data.activo);
  const nombre = reposicion ? reposicion.nombre : String(correo || '').split('@')[0];
  return { reposicion, mermas, nombre };
}

// Accesos de la sesión abierta en este navegador (null si no hay sesión o no tiene ningún programa).
async function accesosActuales() {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const a = await accesosDe(user.id, user.email);
  return a.reposicion || a.mermas ? a : null;
}

async function entrar(usuario, clave) {
  const login = String(usuario || '').trim().toLowerCase();
  if (!login || !clave) throw new Error('Escriba usuario y clave.');
  const { error } = await sb.auth.signInWithPassword({ email: `${login}@${DOMINIO}`, password: clave });
  if (error) throw new Error('Usuario o clave incorrectos.');
  const a = await accesosActuales();
  if (!a) {
    await sb.auth.signOut();
    throw new Error('Esta cuenta no tiene acceso a ningún programa.');
  }
  return a;
}

async function salir() { await sb.auth.signOut(); }

// Token de la sesión actual: lo usa la ayuda local de Centaurus para confirmar que es administrador.
async function tokenActual() {
  const { data: { session } } = await sb.auth.getSession();
  return session ? session.access_token : null;
}

// ---------- usuarios (administrador) ----------
async function listarPerfiles() {
  const { data, error } = await sb.from('rep_perfiles')
    .select('login, nombre, rol, local, activo')
    .order('login');
  if (error) throw new Error('No se pudo leer la lista de usuarios.');
  return data;
}

// Crear, activar/desactivar y cambiar clave: lo hace la función reposicion-usuarios en el servidor.
async function gestionar(body) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error('Su sesión venció. Vuelva a entrar.');
  const res = await fetch('https://dnaqxvpwubjaltaxkrpa.supabase.co/functions/v1/reposicion-usuarios', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: 'sb_publishable_DEBHKYFt1PwYvoy-OYxbsA_YBCW9nUI',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(body),
  });
  const respuesta = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(respuesta.error || 'No se pudo completar la acción.');
  return respuesta;
}

// ---------- lectura de datos ----------
// Lee una tabla completa por páginas (Supabase devuelve como máximo 1.000 filas por consulta).
async function leerTodo(tabla, columnas, orden) {
  const filas = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await sb.from(tabla).select(columnas).order(orden).range(desde, desde + PAGINA - 1);
    if (error) throw new Error(`No se pudo leer ${tabla}.`);
    filas.push(...data);
    if (data.length < PAGINA) break;
  }
  return filas;
}

// Historial de subidas (Centaurus): solo lo ven administrador, encargado y gerencia. Si no hay permiso, queda vacio.
async function leerSincronizaciones() {
  const { data, error } = await sb.from('rep_sincronizaciones')
    .select('id, cuando, origen, nombre, estado, intentos, mensaje')
    .order('cuando', { ascending: false })
    .limit(60);
  if (error || !data) return [];
  return data.map((s) => ({
    id: s.id, cuando: s.cuando, origen: s.origen, nombre: s.nombre || '', estado: s.estado,
    intentos: s.intentos || 1, mensaje: s.mensaje || '',
    dia: new Date(s.cuando).toLocaleDateString('en-CA', { timeZone: 'America/Santiago' }),
  }));
}

async function cargarDatos() {
  const [lineas, avances, cierres, stock, sincs] = await Promise.all([
    leerTodo('rep_lineas', 'id, local, fecha, proveedor, factura, sku, descripcion, unidad, llegada, origen, creado_en', 'id'),
    leerTodo('rep_avances', 'id, linea_id, fecha, hora, cantidad, modo, reponedor, observacion, creado_en', 'id'),
    leerTodo('rep_cierres', 'id, local, fecha_factura, proveedor, factura, fecha, hora, reponedor, observacion, pendientes', 'id'),
    leerTodo('rep_stock', 'sku, cantidad, fecha', 'sku'),
    leerSincronizaciones(),
  ]);
  const datos = {
    lineas: lineas.map((l) => ({
      id: l.id, clave: `${l.fecha}|${l.proveedor}|${l.factura}|${l.local}|${l.sku}`,
      fecha: l.fecha, proveedor: l.proveedor, factura: l.factura, sku: l.sku, descripcion: l.descripcion,
      unidad: l.unidad, llegada: l.llegada, local: l.local, origen: l.origen, importado: l.creado_en,
    })),
    avances: avances.map((a) => ({
      id: a.id, lineaId: a.linea_id, fecha: a.fecha, hora: (a.hora || '').slice(0, 5), cantidad: a.cantidad,
      modo: a.modo, reponedor: a.reponedor, registradoPor: '', observacion: a.observacion || '', creado: a.creado_en,
    })),
    cierres: cierres.map((c) => ({
      id: c.id, facturaKey: `${c.fecha_factura}|${c.proveedor}|${c.factura}|${c.local}`, local: c.local,
      proveedor: c.proveedor, factura: c.factura, fechaFactura: c.fecha_factura, fecha: c.fecha,
      hora: (c.hora || '').slice(0, 5), reponedor: c.reponedor, registradoPor: '', observacion: c.observacion || '',
      pendientes: c.pendientes,
    })),
    stock: Object.fromEntries(stock.map((s) => [s.sku, { cantidad: s.cantidad, fecha: s.fecha }])),
    sincronizaciones: sincs,
  };
  return datos;
}

// ---------- envío de cambios ----------
// Lo ya enviado (o cargado del servidor) se recuerda por id, para enviar solo lo nuevo.
let enviados = null;
let cola = Promise.resolve();

function marcarEnviados(D) {
  enviados = {
    lineas: new Set(D.lineas.map((l) => l.id)),
    avances: new Set(D.avances.map((a) => a.id)),
    cierres: new Map(D.cierres.map((c) => [c.id, c])),
    stock: new Map(Object.entries(D.stock).map(([k, v]) => [k, JSON.stringify(v)])),
  };
}

// Inserta filas en lotes. Las que ya existen se ignoran (upsert con ignoreDuplicates):
// un duplicado no debe hacer fallar el lote completo, porque Supabase lo descarta entero.
async function insertar(tabla, filas, conflicto) {
  for (let i = 0; i < filas.length; i += LOTE) {
    const { error } = await sb.from(tabla).upsert(filas.slice(i, i + LOTE), { onConflict: conflicto, ignoreDuplicates: true });
    if (error) throw new Error(error.message || `No se pudo guardar en ${tabla}.`);
  }
}

// Cierre de factura: si otra persona ya la cerró, no se puede ignorar en silencio.
async function insertarCierres(filas) {
  for (let i = 0; i < filas.length; i += LOTE) {
    const { error } = await sb.from('rep_cierres').insert(filas.slice(i, i + LOTE));
    if (error && error.code === '23505') throw new Error('Una factura ya fue cerrada por otra persona. Se recargan los datos.');
    if (error) throw new Error(error.message || 'No se pudo guardar el cierre.');
  }
}

function avisarError(err) {
  window.dispatchEvent(new CustomEvent('nube-error', { detail: err.message || 'No se pudo guardar en el servidor.' }));
}

async function sincronizarUnaVez(D) {
  if (!enviados) marcarEnviados(D);

  const lineas = D.lineas.filter((l) => !enviados.lineas.has(l.id));
  if (lineas.length) {
    await insertar('rep_lineas', lineas.map((l) => ({
      id: l.id, local: l.local, fecha: l.fecha, proveedor: l.proveedor, factura: l.factura, sku: l.sku,
      descripcion: l.descripcion || '', unidad: l.unidad || 'UN', llegada: l.llegada, origen: l.origen || 'helpcom',
    })), 'local,fecha,proveedor,factura,sku');
    lineas.forEach((l) => enviados.lineas.add(l.id));
  }

  const avances = D.avances.filter((a) => !enviados.avances.has(a.id));
  if (avances.length) {
    await insertar('rep_avances', avances.map((a) => ({
      id: a.id, linea_id: a.lineaId, fecha: a.fecha, hora: a.hora, cantidad: a.cantidad, modo: a.modo,
      reponedor: a.reponedor, observacion: a.observacion || '',
    })), 'id');
    avances.forEach((a) => enviados.avances.add(a.id));
  }

  const nuevosCierres = D.cierres.filter((c) => !enviados.cierres.has(c.id));
  if (nuevosCierres.length) {
    await insertarCierres(nuevosCierres.map((c) => ({
      id: c.id, local: c.local, fecha_factura: c.fechaFactura, proveedor: c.proveedor, factura: c.factura,
      fecha: c.fecha, hora: c.hora, reponedor: c.reponedor, observacion: c.observacion || '', pendientes: c.pendientes,
    })));
    nuevosCierres.forEach((c) => enviados.cierres.set(c.id, c));
  }

  // Facturas reabiertas: se borra su cierre del servidor.
  const vivos = new Set(D.cierres.map((c) => c.id));
  for (const id of [...enviados.cierres.keys()].filter((id) => !vivos.has(id))) {
    const { data, error } = await sb.from('rep_cierres').delete().eq('id', id).select('id');
    if (error) throw new Error('No se pudo reabrir la factura en el servidor.');
    if (!data || !data.length) throw new Error('No tiene permiso para reabrir esta factura.');
    enviados.cierres.delete(id);
  }

  const cambiados = Object.entries(D.stock).filter(([k, v]) => enviados.stock.get(k) !== JSON.stringify(v));
  if (cambiados.length) {
    const { error } = await sb.from('rep_stock').upsert(cambiados.map(([sku, v]) => ({ sku, cantidad: v.cantidad, fecha: v.fecha })), { onConflict: 'sku' });
    if (error) throw new Error('No se pudo guardar el stock en el servidor.');
    cambiados.forEach(([k, v]) => enviados.stock.set(k, JSON.stringify(v)));
  }
}

// Se llama después de cada cambio. Las escrituras van en fila, una a la vez.
function sincronizar(D) {
  cola = cola.then(() => sincronizarUnaVez(D)).catch((err) => {
    avisarError(err);
    // Lo que no se pudo guardar no debe quedar a la vista: se vuelve a leer el servidor.
    window.dispatchEvent(new CustomEvent('nube-recargar'));
  });
  return cola;
}

window.Nube = { entrar, salir, perfilActual, accesosActuales, listarPerfiles, gestionar, cargarDatos, marcarEnviados, sincronizar, tokenActual };
window.dispatchEvent(new Event('nube-lista'));
