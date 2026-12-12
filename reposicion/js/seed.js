/* Datos de prueba (seed). Las fechas son relativas a hoy para que la app se vea
 * con datos recientes al abrirla. Se cargan solo si no hay datos o con
 * "Restaurar datos de prueba" (Datos, solo Administrador).
 */
const Seed = (() => {
  // [código, descripción, unidad, proveedor]
  const PRODUCTOS = [
    ['100101', 'Coca-Cola 2 L', 'UN', 'COCA COLA SA'],
    ['100102', 'Coca-Cola Zero 1,5 L', 'UN', 'COCA COLA SA'],
    ['100201', 'Agua mineral con gas 1,5 L', 'UN', 'CCU'],
    ['100202', 'Cerveza lata 350 cc (pack 6)', 'PACK', 'CCU'],
    ['100301', 'Leche entera 1 L', 'UN', 'COLUN'],
    ['100302', 'Yogurt natural 1 kg', 'UN', 'COLUN'],
    ['100303', 'Queso gouda en trozo', 'KG', 'COLUN'],
    ['100401', 'Harina sin polvos 1 kg', 'UN', 'MOLINERA'],
    ['100402', 'Azúcar refinada 1 kg', 'UN', 'MOLINERA'],
    ['100501', 'Mermelada damasco 250 g', 'UN', 'AGROLAC'],
    ['100502', 'Aceite vegetal 1 L', 'UN', 'AGROLAC'],
    ['100601', 'Galletas de agua 200 g', 'UN', 'SABROSUR'],
    ['100602', 'Galletas chocolate 150 g', 'UN', 'SABROSUR'],
    ['100701', 'Chicles menta 14 u', 'UN', 'DULCE MENTA'],
    ['100702', 'Caramelos surtidos 1 kg', 'KG', 'DULCE MENTA'],
    ['100801', 'Papel higiénico 4 rollos', 'PACK', 'PROVEEDOR DE PRUEBA'],
  ];

  // [días desde hoy, proveedor, N° factura, [[código, cantidad llegada], ...]]
  const FACTURAS = [
    [-2, 'COLUN', '4411', [['100301', 48], ['100302', 24], ['100303', 10]], 'ANDES'],
    [-2, 'MOLINERA', '7720', [['100401', 30], ['100402', 30]], 'ANDES'],
    [-2, 'COCA COLA SA', '880012', [['100101', 36], ['100102', 24]], 'SAN MARTIN'],
    [-1, 'CCU', '552310', [['100201', 60], ['100202', 20]], 'ANDES'],
    [-1, 'AGROLAC', '3190', [['100501', 24], ['100502', 18]], 'ANDES'],
    [-1, 'SABROSUR', '6642', [['100601', 40], ['100602', 30]], 'ANDES'],
    [-1, 'DULCE MENTA', '1088', [['100701', 50], ['100702', 12]], 'SAN MARTIN'],
    [0, 'COLUN', '4478', [['100301', 60], ['100302', 30]], 'ANDES'],
    [0, 'COCA COLA SA', '880190', [['100101', 48], ['100102', 24]], 'SAN MARTIN'],
    [0, 'CCU', '552377', [['100201', 72], ['100202', 12]], 'ANDES'],
    [0, 'PROVEEDOR DE PRUEBA', '201', [['100801', 40]], 'SAN MARTIN'],
    [0, 'MOLINERA', '7755', [['100401', 20], ['100402', 20]], 'ANDES'],
  ];

  // [días, N° factura, código, cantidad, reponedor, hora, observación, origen]
  const AVANCES = [
    [-2, '4411', '100301', 48, 'Camila Rojas', '09:40', '', 'factura'],
    [-2, '4411', '100302', 18, 'Camila Rojas', '10:05', 'Quedan 6 en bodega: sala sin espacio', 'factura'],
    [-2, '4411', '100303', 10, 'Javier Soto', '11:20', '', 'factura'],
    [-2, '7720', '100401', 30, 'Javier Soto', '09:15', '', 'factura'],
    [-2, '7720', '100402', 30, 'Javier Soto', '09:30', '', 'factura'],
    [-2, '880012', '100101', 36, 'Pablo Muñoz', '10:30', '', 'factura'],
    [-2, '880012', '100102', 10, 'Pablo Muñoz', '10:40', 'Quedan 14 en bodega (sala llena)', 'factura'],
    [-1, '552310', '100201', 60, 'Camila Rojas', '09:50', '', 'factura'],
    [-1, '552310', '100202', 8, 'Camila Rojas', '12:00', '', 'factura'],
    [-1, '552310', '100202', 4, 'Javier Soto', '17:30', 'Desde bodega (pack de la factura antigua)', 'bodega'],
    [-1, '3190', '100501', 24, 'Javier Soto', '11:00', '', 'factura'],
    [-1, '3190', '100502', 18, 'Javier Soto', '11:15', '', 'factura'],
    [-1, '6642', '100601', 20, 'Javier Soto', '10:10', 'Quedan 20 galletas en bodega', 'factura'],
    [-1, '6642', '100602', 30, 'Javier Soto', '10:20', '', 'factura'],
    [0, '4478', '100301', 30, 'Camila Rojas', '09:05', '', 'factura'],
    [0, '880190', '100101', 48, 'Pablo Muñoz', '09:35', '', 'factura'],
    [0, '880190', '100102', 12, 'Pablo Muñoz', '09:50', '', 'factura'],
    [0, '552377', '100201', 40, 'Camila Rojas', '10:00', '', 'factura'],
    [0, '201', '100801', 15, 'Pablo Muñoz', '11:30', 'Quedan 25 en bodega: pasillo 4 en arreglo', 'factura'],
    [0, '552377', '100201', 20, 'Camila Rojas', '13:00', 'Desde bodega', 'bodega'],
  ];

  // Cierres: [días, N° factura, reponedor, hora, observación]
  const CIERRES = [
    [-2, '4411', 'Camila Rojas', '18:10', 'Quedan 6 en bodega: sala sin espacio'],
    [-2, '7720', 'Javier Soto', '12:30', ''],
    [-1, '3190', 'Javier Soto', '14:00', ''],
  ];

  // Stock referencial de bodega (dato que vendría de Helpcom)
  const STOCK = {
    '100101': 120, '100102': 40, '100201': 55, '100202': 9, '100301': 30, '100302': 12,
    '100303': 4, '100401': 22, '100402': 18, '100501': 26, '100502': 14, '100601': 8,
    '100602': 30, '100701': 60, '100702': 3, '100801': 12,
  };

  // Usuarios de prueba. Claves de prueba: cámbielas antes de usar la app en el local.
  const USUARIOS = [
    { login: 'admin', nombre: 'Administrador', rol: 'admin', local: 'TODOS', clave: 'CAMBIAR-'.concat(Math.random().toString(36).slice(2,10)) },
    { login: 'marcela.vega', nombre: 'Marcela Vega', rol: 'encargado', local: 'ANDES', clave: 'CAMBIAR-'.concat(Math.random().toString(36).slice(2,10)) },
    { login: 'gerencia', nombre: 'Gerencia', rol: 'gerencia', local: 'TODOS', clave: 'CAMBIAR-'.concat(Math.random().toString(36).slice(2,10)) },
    { login: 'camila.rojas', nombre: 'Camila Rojas', rol: 'reponedor', local: 'ANDES', clave: 'CAMBIAR-'.concat(Math.random().toString(36).slice(2,10)) },
    { login: 'javier.soto', nombre: 'Javier Soto', rol: 'reponedor', local: 'ANDES', clave: 'CAMBIAR-'.concat(Math.random().toString(36).slice(2,10)) },
    { login: 'pablo.munoz', nombre: 'Pablo Muñoz', rol: 'reponedor', local: 'SAN MARTIN', clave: 'CAMBIAR-'.concat(Math.random().toString(36).slice(2,10)) },
  ];

  // En la dirección publicada (GitHub Pages) no se crean usuarios de prueba con claves conocidas:
  // la primera vez se crea el administrador en ese navegador.
  const PUBLICADA = /github\.io$/.test(location.hostname);

  function generar(hoy) {
    const prod = Object.fromEntries(PRODUCTOS.map((p) => [p[0], p]));
    const usuarios = (PUBLICADA ? [] : USUARIOS).map((u) => {
      const c = Seguridad.crearClave(u.clave);
      return { id: Util.uid(), login: u.login, nombre: u.nombre, rol: u.rol, local: u.local, activo: true, sal: c.sal, hash: c.hash, creado: new Date().toISOString() };
    });
    const loginDe = (nombre) => (usuarios.find((u) => u.nombre === nombre) || { login: nombre }).login;
    const lineas = [];
    let n = 0;
    for (const [off, prov, num, items, local] of FACTURAS) {
      const fecha = Util.sumarDias(hoy, off);
      for (const [sku, cant] of items) {
        const p = prod[sku];
        n++;
        lineas.push({
          id: 'L' + n, clave: `${fecha}|${prov}|${num}|${local}|${sku}`, fecha, proveedor: prov, factura: num,
          sku, descripcion: p[1], unidad: p[2], llegada: cant, local, origen: 'helpcom',
          importado: new Date().toISOString(),
        });
      }
    }
    const linea = (off, num, sku) => lineas.find((l) => l.fecha === Util.sumarDias(hoy, off) && l.factura === num && l.sku === sku);

    const avances = [];
    AVANCES.forEach(([off, num, sku, cant, rep, hora, obs, modo], i) => {
      const l = linea(off, num, sku);
      if (!l) return;
      avances.push({ id: 'A' + (i + 1), lineaId: l.id, fecha: Util.sumarDias(hoy, off), hora, cantidad: cant, modo, reponedor: rep, registradoPor: loginDe(rep), observacion: obs, creado: new Date().toISOString() });
    });

    const cierres = [];
    for (const [off, num, rep, hora, obs] of CIERRES) {
      const fecha = Util.sumarDias(hoy, off);
      const fac = FACTURAS.find((f) => f[1] && f[2] === num);
      const ls = lineas.filter((l) => l.fecha === fecha && l.factura === num);
      const pendientes = ls.reduce((s, l) => {
        const r = avances.filter((a) => a.lineaId === l.id).reduce((t, a) => t + a.cantidad, 0);
        return s + Math.max(0, l.llegada - r);
      }, 0);
      cierres.push({ id: 'C' + (cierres.length + 1), facturaKey: `${fecha}|${fac[1]}|${num}|${fac[4]}`, proveedor: fac[1], factura: num, fechaFactura: fecha, fecha: hoy, hora, reponedor: rep, registradoPor: loginDe(rep), observacion: obs, pendientes });
    }

    const stock = {};
    for (const [sku, cantidad] of Object.entries(STOCK)) stock[sku] = { cantidad, fecha: hoy };

    const sincronizaciones = [
      { id: 'S1', cuando: new Date(Date.now() - 86400000).toISOString(), dia: Util.sumarDias(hoy, -1), origen: 'archivo', nombre: 'helpcom_ejemplo.csv', estado: 'ok', intentos: 1, nuevas: 3, ya: 0, lineas: 21, mensaje: '3 facturas nuevas, 0 ya procesadas.' },
      { id: 'S2', cuando: new Date(Date.now() - 3600000).toISOString(), dia: hoy, origen: 'endpoint', nombre: 'Endpoint de prueba', estado: 'error', intentos: 3, mensaje: 'El endpoint respondió 503. Se reintentó 3 veces y no respondió. Revise el servicio intermedio.' },
    ];

    return {
      version: 1, semilla: true, lineas, avances, cierres, stock, usuarios, sincronizaciones,
      config: { conector: 'archivo', endpoint: '', token: '' },
    };
  }

  return { generar };
})();
