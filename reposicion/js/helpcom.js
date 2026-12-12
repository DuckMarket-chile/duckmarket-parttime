/* Conector con Centauro Helpcom (adaptador desacoplado).
 *
 * Tres formas de traer datos, todas terminan en la misma normalización:
 *   1) Archivo exportado de Helpcom (CSV o JSON), elegido o pegado a mano.
 *   2) Endpoint intermedio (script local o servicio que devuelve JSON).
 *   3) (futuro) conexión directa: agregar una función que devuelva {filas, stock}.
 *
 * Reglas: la misma factura (fecha + proveedor + N°) no se carga dos veces;
 * los errores son claros; el endpoint reintenta errores transitorios (red, 5xx, 429).
 *
 * Formato esperado de cada fila (los nombres de columna se reconocen aunque
 * vengan con otro nombre; ver ALIAS):
 *   fecha; proveedor; factura; sku; descripcion; unidad; cantidad; stock_bodega (opcional)
 * JSON: array de filas, o { "lineas": [...], "stock": [{ "sku": "...", "cantidad": 10 }] }
 */
const Helpcom = (() => {
  class ErrorConector extends Error {
    constructor(msg, reintentable = false) { super(msg); this.name = 'ErrorConector'; this.reintentable = reintentable; this.intentos = 1; }
  }

  // Nombres de columna aceptados (ya sin acentos, en minúsculas, con guion bajo).
  const ALIAS = {
    fecha: ['fecha', 'fecha_factura', 'fecha_llegada', 'fecha_recepcion', 'fecha_documento', 'date'],
    proveedor: ['proveedor', 'nombre_proveedor', 'razon_social', 'proveedor_nombre'],
    factura: ['factura', 'n_factura', 'nro_factura', 'numero_factura', 'num_factura', 'folio', 'documento'],
    sku: ['sku', 'codigo', 'cod', 'codigo_producto', 'codigo_interno', 'cod_producto', 'codigo_barra'],
    descripcion: ['descripcion', 'producto', 'nombre', 'nombre_producto', 'detalle'],
    unidad: ['unidad', 'um', 'unidad_medida', 'u_medida'],
    cantidad: ['cantidad', 'cantidad_llegada', 'cant', 'cantidad_recibida', 'qty', 'unidades'],
    stock: ['stock_bodega', 'stock', 'stock_referencial'],
    local: ['local', 'centro', 'sucursal', 'ubicacion'],
  };

  const sinAcentos = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const claveCol = (s) => sinAcentos(s).toLowerCase().trim().replace(/[\s\-.\/]+/g, '_').replace(/[^a-z0-9_]/g, '');

  function fechaNorm(v) {
    const s = String(v || '').trim();
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^(\d{2})[-\/](\d{2})[-\/](\d{4})$/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    return null;
  }

  function separador(linea) {
    const c = { ';': 0, ',': 0, '\t': 0 };
    let q = false;
    for (const ch of linea) { if (ch === '"') q = !q; else if (!q && c[ch] !== undefined) c[ch]++; }
    return Object.keys(c).sort((a, b) => c[b] - c[a])[0];
  }

  function parseCsv(texto) {
    const lineas = texto.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '');
    if (!lineas.length) return [];
    const sep = separador(lineas[0]);
    const partir = (l) => {
      const out = []; let cur = '', q = false;
      for (let i = 0; i < l.length; i++) {
        const c = l[i];
        if (q) {
          if (c === '"') { if (l[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c;
        } else if (c === '"') q = true;
        else if (c === sep) { out.push(cur); cur = ''; }
        else cur += c;
      }
      out.push(cur);
      return out.map((s) => s.trim());
    };
    const cab = partir(lineas[0]).map(claveCol);
    return lineas.slice(1).map((l) => {
      const v = partir(l); const o = {};
      cab.forEach((c, i) => { o[c] = v[i] ?? ''; });
      return o;
    });
  }

  function canon(fila) {
    const o = {};
    for (const [campo, alias] of Object.entries(ALIAS)) {
      for (const a of alias) {
        const v = fila[a];
        if (v !== undefined && v !== null && String(v).trim() !== '') { o[campo] = v; break; }
      }
    }
    return o;
  }

  // opt.localFijo: todas las filas van a ese local (y una fila de otro local es error).
  // opt.localDefecto: local para filas sin columna local (si no hay, es error).
  function normalizar(filas, stockArr, opt = {}) {
    const errores = [];
    const grupos = new Map();
    const stock = {};
    let omitidas = 0;
    filas.forEach((f, i) => {
      const r = canon(f);
      if (!Object.keys(r).length) return;
      const fila = i + 2; // encabezado + base 1
      const fecha = fechaNorm(r.fecha);
      const cantTxt = String(r.cantidad ?? '').trim().replace(',', '.');
      const cant = Number(cantTxt);
      if (!fecha || !r.proveedor || !r.factura || !r.sku) {
        errores.push(`Fila ${fila}: faltan fecha, proveedor, factura o código.`);
        return;
      }
      if (cantTxt === '' || !Number.isInteger(cant) || cant < 0) {
        errores.push(`Fila ${fila}: cantidad no válida ("${r.cantidad ?? ''}").`);
        return;
      }
      if (cant === 0) { omitidas++; return; }
      const sku = String(r.sku).trim();
      const localFila = String(r.local || '').trim().toUpperCase();
      let local = opt.localFijo || localFila || opt.localDefecto || '';
      if (opt.localFijo && localFila && localFila !== opt.localFijo) {
        errores.push(`Fila ${fila}: es del local ${localFila}; usted solo puede cargar ${opt.localFijo}.`);
        return;
      }
      if (!local) { errores.push(`Fila ${fila}: falta el local (columna "local" o elegirlo en Datos).`); return; }
      const k = `${fecha}|${String(r.proveedor).trim().toUpperCase()}|${String(r.factura).trim()}|${local}`;
      if (!grupos.has(k)) grupos.set(k, new Map());
      const g = grupos.get(k);
      if (g.has(sku)) g.get(sku).llegada += cant;
      else g.set(sku, {
        fecha, proveedor: String(r.proveedor).trim().toUpperCase(), factura: String(r.factura).trim(),
        sku, descripcion: String(r.descripcion || sku).trim(), unidad: String(r.unidad || 'UN').trim().toUpperCase(), llegada: cant, local,
      });
      if (r.stock !== undefined && String(r.stock).trim() !== '' && !Number.isNaN(Number(String(r.stock).replace(',', '.')))) {
        stock[sku] = { cantidad: Number(String(r.stock).replace(',', '.')), fecha: Util.hoy() };
      }
    });
    for (const s of stockArr || []) {
      const sku = String(s.sku ?? '').trim();
      const cant = Number(s.cantidad);
      if (sku && Number.isFinite(cant)) stock[sku] = { cantidad: cant, fecha: s.fecha || Util.hoy() };
    }
    const lineas = [];
    for (const g of grupos.values()) for (const l of g.values()) lineas.push(l);
    return { lineas, stock, omitidas, errores };
  }

  // Lee texto de archivo (CSV o JSON) y lo deja como filas.
  function parsearTexto(texto) {
    const t = String(texto || '').trim();
    if (!t) throw new ErrorConector('El archivo está vacío.');
    if (t[0] === '{' || t[0] === '[') {
      let j;
      try { j = JSON.parse(t); }
      catch (e) { throw new ErrorConector('El JSON no se puede leer: ' + e.message); }
      const limpiar = (arr) => (arr || []).map((f) => {
        const o = {};
        for (const k of Object.keys(f || {})) o[claveCol(k)] = f[k];
        return o;
      });
      if (Array.isArray(j)) return { filas: limpiar(j), stock: [] };
      return { filas: limpiar(j.lineas || j.filas || []), stock: j.stock || [] };
    }
    return { filas: parseCsv(t), stock: [] };
  }

  async function desdeEndpoint(url, fecha, token) {
    if (!/^https?:\/\//i.test(url || '')) throw new ErrorConector('Falta la dirección del endpoint (debe empezar con https:// o http://).');
    const u = url.includes('{fecha}') ? url.replace('{fecha}', fecha) : url + (url.includes('?') ? '&' : '?') + 'fecha=' + encodeURIComponent(fecha);
    const headers = { Accept: 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    let r;
    try { r = await fetch(u, { headers, cache: 'no-store' }); }
    catch (e) { throw new ErrorConector('No hubo respuesta del endpoint de Helpcom (sin conexión, o el navegador bloqueó la conexión por CORS).', true); }
    if (r.status === 429 || r.status >= 500) throw new ErrorConector(`El endpoint respondió ${r.status}. Se reintentará.`, true);
    if (r.status === 401 || r.status === 403) throw new ErrorConector(`El endpoint rechazó la conexión (${r.status}). Revise el token.`);
    if (!r.ok) throw new ErrorConector(`El endpoint respondió ${r.status}. Revise la dirección.`);
    return parsearTexto(await r.text());
  }

  // Reintenta solo errores transitorios. Esperas en ms entre intentos.
  async function conReintentos(fn, esperas = [1500, 4000]) {
    let intentos = 0;
    for (;;) {
      intentos++;
      try { return { valor: await fn(), intentos }; }
      catch (e) {
        const puede = e instanceof ErrorConector && e.reintentable && intentos <= esperas.length;
        if (!puede) { if (e instanceof ErrorConector) e.intentos = intentos; throw e; }
        await new Promise((r) => setTimeout(r, esperas[intentos - 1]));
      }
    }
  }

  // Aplica filas al almacén y deja el registro en la bitácora de sincronización.
  function aplicar(parsed, meta, opt) {
    const n = normalizar(parsed.filas, parsed.stock, opt);
    if (!n.lineas.length) {
      const msg = n.errores.length ? n.errores.slice(0, 3).join(' ') : 'No hay líneas con cantidad mayor a cero para importar.';
      throw new ErrorConector(msg);
    }
    const r = Almacen.importarLineas(n.lineas, n.stock);
    const mensaje = `${r.facNuevas} factura(s) nueva(s), ${r.facYa} ya procesada(s), ${n.errores.length} fila(s) con error.`
      + (n.errores.length ? ' Primer error: ' + n.errores[0] : '');
    const entrada = { ...meta, estado: 'ok', intentos: meta.intentos || 1, nuevas: r.facNuevas, ya: r.facYa, lineas: r.lineasNuevas, errores: n.errores.length, mensaje };
    Almacen.registrarSync(entrada);
    return { ...r, errores: n.errores, mensaje };
  }

  function registrarError(meta, e) {
    Almacen.registrarSync({ ...meta, estado: 'error', intentos: (e && e.intentos) || 1, mensaje: (e && e.message) || 'Error desconocido.' });
  }

  // 1) Archivo (CSV/JSON) elegido o pegado.
  function importarTexto(texto, nombre, opt) {
    const meta = { origen: 'archivo', nombre: nombre || 'texto pegado' };
    try { return aplicar(parsearTexto(texto), meta, opt); }
    catch (e) { registrarError(meta, e); throw e; }
  }

  // 2) Endpoint intermedio, con reintentos.
  async function sincronizarEndpoint(fecha, opt) {
    const c = Almacen.config;
    const meta = { origen: 'endpoint', nombre: c.endpoint || '(sin endpoint)', fecha };
    try {
      if (!c.endpoint) throw new ErrorConector('No hay endpoint configurado (Datos → Conector Helpcom).');
      const { valor, intentos } = await conReintentos(() => desdeEndpoint(c.endpoint, fecha, c.token));
      return aplicar(valor, { ...meta, intentos }, opt);
    } catch (e) {
      registrarError(meta, e);
      throw e;
    }
  }

  // Sincronización diaria: si el conector es endpoint y hoy no se sincronizó, lo hace al abrir la app.
  async function sincronizacionDiaria() {
    const c = Almacen.config;
    if (c.conector !== 'endpoint' || !c.endpoint) return null;
    const hoy = Util.hoy();
    if (Almacen.sincronizaciones.some((s) => s.estado === 'ok' && s.origen === 'endpoint' && s.dia === hoy)) return null;
    try { return await sincronizarEndpoint(hoy); }
    catch (_) { return null; } // ya queda en el registro con el motivo
  }

  // Prueba de conexión (no importa datos).
  async function probarEndpoint(url, token) {
    const { valor, intentos } = await conReintentos(() => desdeEndpoint(url, Util.hoy(), token));
    return { filas: valor.filas.length, stock: valor.stock.length, intentos };
  }

  function plantillaCsv() {
    return 'fecha;proveedor;factura;sku;descripcion;unidad;cantidad;stock_bodega;local\n'
      + `${Util.hoy()};COLUN;4478;100301;Leche entera 1 L;UN;60;30;ANDES\n`;
  }

  // ---- 4) XML de facturas (DTE del SII, como los que baja Centaurus) ----
  // Tipos que entran a reposición: 33 factura, 34 exenta, 39 boleta. Notas de crédito y guías se omiten.
  const TIPOS_XML = ['33', '34', '39'];
  const textoDe = (nodo, nombre) => { const e = nodo.getElementsByTagNameNS('*', nombre)[0]; return e ? e.textContent.trim() : ''; };

  // Devuelve filas con las mismas columnas que el CSV (fecha = fecha de emisión).
  function parsearXml(texto, nombreArchivo) {
    const doc = new DOMParser().parseFromString(texto, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new ErrorConector(`${nombreArchivo}: el XML no se puede leer.`);
    const docs = Array.from(doc.getElementsByTagNameNS('*', 'Documento'));
    if (!docs.length) throw new ErrorConector(`${nombreArchivo}: no es un documento tributario (DTE).`);
    const filas = [];
    const omitidos = [];
    for (const d of docs) {
      const tipo = textoDe(d, 'TipoDTE');
      const folio = textoDe(d, 'Folio');
      if (!TIPOS_XML.includes(tipo)) { omitidos.push(`${tipo || '?'} N° ${folio}`); continue; }
      const emisor = d.getElementsByTagNameNS('*', 'Emisor')[0] || d;
      const proveedor = textoDe(emisor, 'RznSoc') || textoDe(emisor, 'RznSocEmisor');
      const fecha = textoDe(d, 'FchEmis');
      for (const det of Array.from(d.getElementsByTagNameNS('*', 'Detalle'))) {
        const qty = textoDe(det, 'QtyItem');
        if (qty === '') continue; // líneas de texto o descuentos sin cantidad
        const nro = textoDe(det, 'NroLinDet');
        const codigo = Array.from(det.getElementsByTagNameNS('*', 'CdgItem')).map((c) => textoDe(c, 'VlrCodigo')).find((v) => v) || '';
        filas.push({
          fecha, proveedor, factura: folio,
          sku: codigo || `SIN-COD-${folio}-${nro}`,
          descripcion: textoDe(det, 'NmbItem'),
          unidad: textoDe(det, 'UnmdItem') || 'UN',
          cantidad: qty,
        });
      }
    }
    return { filas, stock: [], omitidos };
  }

  // Varios archivos a la vez. Cada archivo se registra por separado; los duplicados se omiten.
  // El XML no trae local: opt.local es obligatorio (lo elige el administrador o es el local del encargado).
  function importarXml(archivos, opt) {
    const resultados = [];
    for (const a of archivos) {
      const meta = { origen: 'xml', nombre: a.nombre };
      try {
        if (!opt || !opt.local) throw new ErrorConector('Elija el local al que corresponden estas facturas.');
        const parsed = parsearXml(a.texto, a.nombre);
        const r = aplicar(parsed, meta, { localFijo: opt.local });
        resultados.push({ nombre: a.nombre, ok: true, mensaje: r.mensaje, omitidos: parsed.omitidos });
      } catch (e) {
        registrarError(meta, e);
        resultados.push({ nombre: a.nombre, ok: false, mensaje: e.message });
      }
    }
    return resultados;
  }

  return { importarXml, parsearXml, importarTexto, sincronizarEndpoint, sincronizacionDiaria, probarEndpoint, plantillaCsv, normalizar, parsearTexto, ErrorConector };
})();
