# Proyecto Gestión Salas · Reposición

Ubicación: `Duck_Market/Mermas/Reposicion/` (al lado de `App/`, `Registros/` y `Maestra/`, que no se tocan).
La pantalla tiene dos secciones: **Mermas** (informativa, enlaza a `../App/RegistroMermas.exe`, que es un programa de Windows) y **Reposición** (esta app).

## Control de Reposición y Chequeo en Local

App web (HTML + JS + CSS, sin dependencias) para que los reponedores sepan qué llegó en cada factura,
qué ya repusieron en sala, qué quedó en bodega y quién cerró cada reposición.

## Cómo abrirla

- **Mac:** doble clic en `Abrir Control de Reposicion.command`.
- **Windows:** doble clic en `Abrir Control de Reposicion.bat`.
- O abrir `index.html` directamente en Chrome, Edge o Safari.

Al abrir por primera vez carga **datos de prueba** (facturas de hoy, ayer y antier, con avances, bodega y un
cierre con diferencia). Para volver a ellos: Datos → *Restaurar datos de prueba* (solo Administrador).

## Usuarios, perfiles y locales

**Cada reponedor y encargado tiene un local** (ANDES, SAN MARTIN o LAS ENCINAS). Solo ve las facturas, bodega y
monitoreo de su local. Administrador y gerencia ven todos los locales. Un usuario sin local válido no ve nada.
La misma factura (fecha + proveedor + N° + local) se puede cargar en dos locales; cada uno tiene su propio registro.

Carga de datos por local:
- Administrador: en Datos elige el local (o usa la columna `local` del CSV). Los XML exigen elegir local.
- Encargado: solo puede cargar facturas de su local; una fila de otro local se rechaza.
- CSV: nueva columna `local` (también acepta `centro` o `sucursal`).


Cada persona entra con **su usuario y clave**. Así queda registrado quién repone (campo *reponedor*, quien hizo el trabajo)
y quién cargó el registro (campo *registrado por*, el usuario que entró). Un reponedor solo puede registrarse a sí mismo.

| Perfil | Ve | Puede |
|---|---|---|
| Reponedor | Por factura, Desde bodega, Monitoreo (solo lo suyo) | Reponer, guardar avance, marcar completada |
| Encargado | Todo menos Usuarios, conector y XML | Igual que reponedor + cargar facturas CSV, reabrir |
| Gerencia | Solo Monitoreo | Ver indicadores, filtros, discrepancias |
| Administrador | Todo | Usuarios, carga de **XML**, conector Helpcom, respaldo, datos de prueba |

- Administrador → Datos → **Usuarios**: crear (nombre, usuario, rol, clave inicial), activar/desactivar, cambiar clave.
  Debe quedar siempre al menos un administrador activo.
- Cualquier usuario → **Mi clave** (botón arriba): cambia su propia clave.
- Monitoreo muestra **todos** los reponedores activos; los que no tienen movimiento en el período aparecen como *sin actividad*.
- Primera vez en un equipo sin usuarios: la app pide crear el administrador.
- Datos de prueba (si se restauran): `admin / admin123` (todos los locales), `marcela.vega` (encargada ANDES), `gerencia` (todos), `camila.rojas` y `javier.soto` (ANDES), `pablo.munoz` (SAN MARTIN); clave `prueba123`.
  **Cambie las claves antes de usar la app en el local.**

**Límite importante:** los usuarios y las claves viven en el navegador de cada equipo. Sirven para identificar quién
hace el trabajo dentro de un mismo equipo, pero **no son seguridad real** y cada celular tendría sus propios usuarios.
Para usarla en la oficina con varios equipos, los usuarios deben ir a una base compartida con autenticación (p. ej. Supabase).

## Escanear códigos con la cámara

En **Por factura** (dentro de una factura) y en **Desde bodega** hay un botón 📷 junto al buscador.
Al leer el código, la app filtra el producto. Si el código no está en esa factura, avisa para revisar bodega.

- Chrome o Edge (Android y PC) usan el lector del navegador (`BarcodeDetector`).
- **Safari (iPhone/iPad)** usa la biblioteca **ZXing 0.23.0** incluida en `js/vendor/` (licencia Apache-2.0, ver `ORIGEN.txt`).
  Así no depende de internet ni de un navegador específico.
- Si no hay cámara o no se da permiso, se escribe el código a mano en la misma ventana.
- La cámara funciona en https o en localhost. Probado en el navegador: la ruta de ZXing arranca sin errores, la cámara
  se apaga al cerrar y el ingreso manual filtra. **No está probada la lectura de un código real**: hay que probarla con un
  producto en el celular (iPhone y Android) antes de usarla en el local.

## Flujos

1. **Por factura:** elegir día (◀ ▶ o fecha) o "Todas las fechas"; filtrar por proveedor, estado o N° de factura.
   Dentro de la factura: buscar producto, subir la cantidad repuesta (− / + / *Todo*), elegir reponedor,
   *Guardar avance*. No deja reponer más de lo pendiente. *Marcar reposición completada* registra reponedor,
   fecha y hora; si queda algo pendiente, pide la observación (diferencia o producto dejado en bodega).
2. **Desde bodega:** productos con unidades pendientes de cualquier factura (incluye lo que quedó de días
   anteriores), con el stock referencial de Helpcom. Al reponer se descuenta primero de la factura más antigua.
3. **Monitoreo:** indicadores (facturas, llegadas, repuestas, pendientes, bodega de días anteriores, % cumplimiento),
   tablas por reponedor y por factura, y lista de discrepancias y observaciones. Filtros: fecha (con botones
   Hoy/Ayer/7/30 días), proveedor, N° de factura, origen (factura/bodega), reponedor y estado del cierre.
4. **Datos** (Encargado/Administrador): importar archivo de Helpcom, pegar texto, agregar un producto a una
   factura, ver el historial de importaciones y, para el Administrador, configurar el conector.

### Reglas de validación
- La cantidad repuesta nunca supera lo pendiente (lo llegado menos lo ya repuesto).
- Una factura cerrada no admite más avances desde factura (se debe reabrir); sí se puede reponer desde bodega.
- Cerrar con pendientes exige observación.
- Ninguna factura se carga dos veces: se identifica por fecha + proveedor + N° de factura.

## Estructura

```
Reposicion/
├─ index.html                 pantalla principal (carga los scripts)
├─ css/estilos.css            estilo (mismo de pedidos_app: azul #1f3a5f, letra grande, mobile first)
├─ js/almacen.js              capa de datos y reglas (persistencia, avances, cierres, métricas)
├─ js/helpcom.js              conector Helpcom: normalización, importación, endpoint, reintentos, diaria
├─ js/seed.js                 datos de prueba
├─ js/app.js                  interfaz (roles, flujos, monitoreo, datos)
├─ datos_ejemplo/helpcom_ejemplo.csv   archivo de ejemplo para probar la importación
├─ logo_pato.png
└─ Abrir Control de Reposicion.command / .bat
```

Los datos se guardan en el **navegador del equipo** (localStorage, clave `control_reposicion_v1`).
Datos → *Exportar respaldo (JSON)* genera una copia (incluye los usuarios con su clave cifrada).

## Conectar Centauro Helpcom (datos reales)

La app no se conecta todavía a Helpcom: el conector está separado (`js/helpcom.js`) y acepta tres fuentes que
terminan en la misma normalización. Lo que falta confirmar es **cómo exporta Helpcom** (formato y ruta/endpoint).

### Opción A · Archivo exportado (lo más simple, hoy)
1. Exportar desde Helpcom un listado de facturas recibidas por día con las columnas:
   `fecha; proveedor; factura; sku; descripcion; unidad; cantidad` (y `stock_bodega` si se puede).
   Los nombres de columna se reconocen aunque sean distintos (`Código`, `Folio`, `Cantidad recibida`, etc.,
   ver `ALIAS` en `helpcom.js`). Separador `;` o `,`. Fechas `AAAA-MM-DD` o `DD-MM-AAAA`.
2. En la app: Datos → *Elegir archivo de Helpcom*, o pegar el texto. Cada factura nueva se carga; las ya
   cargadas se omiten y se informa cuántas.
3. Plantilla: Datos → *Descargar plantilla CSV*.

### Opción A2 · XML de facturas (solo Administrador)
1. Bajar los XML de Centaurus Helpcom (mismo método que se usa para los XML en el programa de proveedores).
2. En la app, con el usuario Administrador: Datos → *Cargar XML de facturas* → elegir uno o varios archivos.
3. Se toman facturas 33, 34 y 39. Las notas de crédito (61) y guías (52) se omiten.
   Fecha de la factura = **fecha de emisión** del XML (supuesto; si se quiere la de llegada, se cambia en `helpcom.js`).
   Stock de bodega no viene en el XML: sigue viniendo del CSV o del endpoint.
4. Repetir durante el día es seguro: una factura ya cargada se omite y el aviso lo dice.
5. Ejemplo para probar: `datos_ejemplo/dte_ejemplo_33_5501.xml`.

### Opción B · Endpoint intermedio (automático, sincronización diaria)
Un servicio pequeño (script local o servidor en la red del local) que lee Helpcom y devuelve JSON:

```json
{
  "lineas": [
    { "fecha": "2026-12-12", "proveedor": "COLUN", "factura": "4490", "sku": "100301",
      "descripcion": "Leche entera 1 L", "unidad": "UN", "cantidad": 36 }
  ],
  "stock": [ { "sku": "100301", "cantidad": 30 } ]
}
```

En Datos → Conector Helpcom: modo *Endpoint*, dirección (puede llevar `{fecha}` o se agrega `?fecha=AAAA-MM-DD`),
token opcional, *Probar conexión*. Al abrir la app, si hoy no se ha sincronizado, lo hace sola.
- Reintenta hasta 3 veces los errores transitorios (sin red, 429, 5xx).
- Un error de autenticación no se reintenta y queda con su motivo en el historial.
- Si el navegador bloquea la conexión por CORS, el servicio debe permitir el origen de la app
  (cabecera `Access-Control-Allow-Origin`).

### Opción C · Conexión directa (futuro)
Agregar en `helpcom.js` una función que devuelva `{ filas, stock }` y registrarla como nuevo modo en
`guardarConfig`. El resto (normalización, dedupe, historial) no cambia.

### Importante antes de usarla en el local
- Los datos viven en cada navegador. Para que **varios reponedores vean lo mismo en distintos celulares**
  hace falta una base compartida (p. ej. Supabase, como el resto de los sistemas de Duck Market) o un
  servicio en la red. La capa `Almacen` está separada para hacer ese cambio sin tocar las pantallas.
- Sin contraseña real: para uso en el local, debe pasar por una cuenta (Supabase Auth o similar).

## Qué probar (móvil y escritorio)

Móvil (≈ 375 px, p. ej. herramientas de desarrollador → iPhone/Android):
1. Entrar como **Reponedor** → aparece el menú inferior (Por factura · Desde bodega · Monitoreo).
2. Abrir una factura "En proceso" (ej. CCU 552377). Subir con **+** y con **Todo**; intentar pasar del pendiente:
   debe quedar en el máximo y aparecer el aviso en rojo.
3. *Guardar avance* → las cifras y la barra se actualizan. Sin observación, *Marcar completada* con pendientes
   debe pedir la observación.
4. Desde bodega: abrir un producto, poner más de lo disponible (debe rechazar) y registrar.
5. Monitoreo: botones Hoy/Ayer/7/30 días; las tablas se desplazan a los lados.
6. Entrar como **Administrador** → Datos: pegar el CSV de `datos_ejemplo/helpcom_ejemplo.csv`. Debe decir
   "2 facturas nuevas, 1 ya procesada, 1 fila con error" (la factura 4478 ya existía; la fila de 6700 no tiene cantidad).
   Volver a importar: todo "ya procesado".

Escritorio (≥ 900 px):
1. Aparece el menú lateral izquierdo; las listas de facturas y bodega van en dos columnas.
2. Monitoreo: indicadores en una fila de 6; tablas completas; filtros en 4 columnas.
3. Gerencia: solo ve Monitoreo, sin botones de guardar ni de importar.
4. Recargar la página: la sesión y los avances se mantienen.

## Verificación hecha

Probado en el navegador integrado de Claude con la app servida localmente, a 375 px y 1280 px:
entrada por rol; listado por día; validación de tope (no deja pasar lo pendiente); guardado de avance;
cierre bloqueado sin observación; cierre con diferencia y estado; reposición desde bodega con validación;
importación con deduplicación y filas con error; historial; permisos de Gerencia y Reponedor; persistencia al recargar.
No probado todavía: Windows real, Safari en iPhone real, y conexión a Helpcom (no hay acceso confirmado).

## Decisiones y supuestos a confirmar con el usuario

- **Cumplimiento:** por factura = unidades repuestas ÷ llegadas. Por reponedor = cierres completos ÷ cierres
  (sin diferencia). Son definiciones simples; se pueden cambiar en `Almacen.metricas`.
- **Stock de bodega:** "En bodega" = lo pendiente de las facturas (lo que el reponedor debe llevar). El
  "Stock Helpcom" es el dato referencial del archivo/endpoint, no se descuenta solo.
- **Cantidades enteras:** productos por kilo se cargan como unidades o kilos enteros (no fracciones).
- **Cerrar factura:** no bloquea reponer desde bodega lo que quedó; sí bloquea avances desde factura hasta reabrir.

- **Ayuda Centaurus (pendiente):** el botón "Bajar y subir facturas" no enciende la ayuda local porque macOS bloquea el acceso a la carpeta de OneDrive (permiso de Python.app aplicado, error persiste). Pausado por decisión del usuario; no mover archivos ni cambiar permisos sin confirmar.
