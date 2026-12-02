// Part-Time Duck Market · pagos de reemplazos de vacaciones (tabla vac_reemplazo_pagos, ver sql/10_vacaciones_pagos_propuesta.sql).
// Apartado propio: no pasa por la quincena ni por los turnos. Cada reemplazo se paga al terminar.
(function (raiz) {
  'use strict';

  const tabla = async (q) => { const r = await q; if (r.error) throw new Error(r.error.message); return r.data || []; };

  // La tabla no tiene claves foráneas hacia personas ni vac_solicitudes (ver el SQL): se cruza aquí.
  async function cargar(sb) {
    const pagos = await tabla(sb.from('vac_reemplazo_pagos').select('*').order('fecha'));
    const dias = await tabla(sb.from('vac_reemplazos').select('id,solicitud_id,fecha,persona_id,valor_dia,asistio').eq('tipo', 'PARTTIME').order('fecha'));
    const perList = await tabla(sb.from('personas').select('id,nombre').order('nombre'));
    const pids = [...new Set([...pagos, ...dias].map((p) => p.persona_id).filter(Boolean))];
    const sids = [...new Set([...pagos, ...dias].map((p) => p.solicitud_id))];
    const [pers, sols] = await Promise.all([
      pids.length ? tabla(sb.from('personas').select('id,nombre').in('id', pids)) : [],
      sids.length ? tabla(sb.from('vac_solicitudes').select('id,local,personal_id').in('id', sids)) : []
    ]);
    const pidPersonal = [...new Set(sols.map((s) => s.personal_id))];
    const personal = pidPersonal.length ? await tabla(sb.from('vac_personal').select('id,nombre').in('id', pidPersonal)) : [];
    const nombreP = {}; pers.forEach((x) => { nombreP[x.id] = x.nombre; });
    const nombreV = {}; personal.forEach((x) => { nombreV[x.id] = x.nombre; });
    const solMap = {}; sols.forEach((s) => { solMap[s.id] = { local: s.local, sale: nombreV[s.personal_id] || '—' }; });
    return { pagos, dias, perList, reemplazante: (id) => nombreP[id] || '—', solicitud: (id) => solMap[id] || { local: '—', sale: '—' } };
  }

  // agrupa por reemplazante + solicitud (un reemplazo completo)
  function grupos(datos) {
    const mapa = new Map();
    datos.pagos.forEach((p) => {
      const k = p.persona_id + '|' + p.solicitud_id;
      if (!mapa.has(k)) {
        const sol = datos.solicitud(p.solicitud_id);
        mapa.set(k, { k, persona_id: p.persona_id, solicitud_id: p.solicitud_id, nombre: datos.reemplazante(p.persona_id), sale: sol.sale, local: sol.local,
          desde: p.fecha, hasta: p.fecha, dias: 0, pend: 0, aj: 0, ab: 0, lineas: [] });
      }
      const g = mapa.get(k);
      g.lineas.push(p);
      if (p.fecha < g.desde) g.desde = p.fecha;
      if (p.fecha > g.hasta) g.hasta = p.fecha;
      if (p.estado === 'PENDIENTE' || p.estado === 'ABONADO') g.dias += 1;
      if (p.estado === 'PENDIENTE') g.pend += Number(p.monto);
      if (p.estado === 'AJUSTE') g.aj += Number(p.monto);
      if (p.estado === 'ABONADO') g.ab += Number(p.monto);
    });
    // por abonar = pendiente + ajustes que aún no se han pagado
    return [...mapa.values()].map((g) => ({ ...g, porAbonar: g.pend + g.aj }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre) || a.desde.localeCompare(b.desde));
  }

  const f = (d) => { const [y, m, dd] = String(d).slice(0, 10).split('-'); return dd + '-' + m + '-' + y; };

  function vista(v, ctx) {
    const { sb, esc, cabecera, peso, puedeAbonar, falla, mensaje } = ctx;
    const st = (raiz.REEMP_ESTADO = raiz.REEMP_ESTADO || { filtro: 'pend', datos: null });
    if (!sb) {
      v.innerHTML = cabecera('Vacaciones (reemplazos)', 'Esta pantalla necesita la base de datos.') +
        '<section class="zona"><div class="caja"><p>En modo de prueba no hay pagos de reemplazos.</p></div></section>';
      return;
    }

    // días de reemplazo con su asistencia: vino / no vino / cambió por otra persona (lo registra la base)
    const diasHtml = (datos, persona) => {
      const lista = persona ? datos.dias.filter((d) => String(d.persona_id) === persona) : datos.dias;
      if (!lista.length) return '';
      const filas = lista.map((d) => {
        const sol = datos.solicitud(d.solicitud_id);
        const res = d.asistio === true ? 'Vino' : d.asistio === false ? 'No vino' : 'Sin marcar';
        const colores = d.asistio === true ? ['var(--okf)', 'var(--ok)'] : d.asistio === false ? ['var(--malf)', 'var(--mal)'] : ['#eef0f3', 'var(--neu, #3D4A5A)'];
        const badge = '<span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:500;background:' + colores[0] + ';color:' + colores[1] + '">' + res + '</span>';
        const sel = (k) => ((d.asistio === true && k === 'vino') || (d.asistio === false && k === 'no_vino')) ? 'btn ama chico' : 'btn chico';
        const dis = puedeAbonar ? '' : ' disabled';
        const opts = '<option value="">Elegir…</option>' + datos.perList.map((x) => '<option value="' + x.id + '"' + (x.id === d.persona_id ? ' selected' : '') + '>' + esc(x.nombre) + '</option>').join('');
        return '<tr><td data-t="Fecha">' + f(d.fecha) + '</td><td data-t="Reemplaza a">' + esc(sol.sale) + '</td><td data-t="Reemplazante">' + esc(datos.reemplazante(d.persona_id)) +
          '</td><td class="num" data-t="Valor">' + peso(d.valor_dia || 0) + '</td><td data-t="Asistencia">' + badge + '</td><td>' +
          '<button class="' + sel('vino') + '" type="button" data-asis="vino" data-id="' + d.id + '"' + dis + '>Vino</button> ' +
          '<button class="' + sel('no_vino') + '" type="button" data-asis="no_vino" data-id="' + d.id + '"' + dis + '>No vino</button> ' +
          '<select id="cam-' + d.id + '"' + dis + '>' + opts + '</select> ' +
          '<button class="btn chico" type="button" data-asis="cambio" data-id="' + d.id + '"' + dis + '>Cambió por</button></td></tr>';
      }).join('');
      return '<h3 class="vac-sub">Asistencia de los reemplazos</h3>' +
        '<p class="nota">Marca cada día. El botón en amarillo y la etiqueta de la columna Asistencia muestran lo que quedó guardado. "No vino" no se paga. "Cambió por" paga a la persona que vino.</p>' +
        '<div class="tabla-wrap"><table><thead><tr><th>Fecha</th><th>Reemplaza a</th><th>Reemplazante</th><th class="num">Valor</th><th>Asistencia</th><th>Marcar</th></tr></thead><tbody>' + filas + '</tbody></table></div>';
    };

    const pintar = () => {
      const gs = grupos(st.datos);
      const persona = st.persona || '';
      const porPersona = persona ? gs.filter((g) => String(g.persona_id) === persona) : gs;
      const vis = st.filtro === 'pend' ? porPersona.filter((g) => g.porAbonar !== 0) : porPersona;
      const totPend = gs.reduce((s, g) => s + g.porAbonar, 0);
      const totAb = gs.reduce((s, g) => s + g.ab, 0);
      const cabeza = '<tr><th>Reemplazante</th><th>Reemplaza a</th><th>Local</th><th>Período</th><th class="num">Días</th><th class="num">Por abonar</th><th class="num">Abonado</th><th></th></tr>';
      const filas = vis.map((g) => {
        const btn = puedeAbonar && g.porAbonar !== 0 ? '<button class="btn chico" type="button" data-abonar="' + esc(g.k) + '">Marcar abonado</button>' : '';
        return '<tr><td class="fuerte" data-t="Reemplazante">' + esc(g.nombre) + '</td><td data-t="Reemplaza a">' + esc(g.sale) + '</td><td data-t="Local">' + esc(g.local) +
          '</td><td data-t="Período">' + f(g.desde) + ' al ' + f(g.hasta) + '</td><td class="num" data-t="Días">' + g.dias + '</td>' +
          '<td class="num" data-t="Por abonar">' + peso(g.porAbonar) + '</td><td class="num" data-t="Abonado">' + peso(g.ab) + '</td><td>' + btn + '</td></tr>' +
          '<tr class="abonar" id="ab-' + esc(g.k) + '" hidden><td colspan="8"><form class="campos2" data-form="' + esc(g.k) + '">' +
          '<label class="campo">Fecha del abono<input type="date" name="fecha" required></label>' +
          '<label class="campo">Comprobante o transferencia<input name="ref" maxlength="80" placeholder="N° de transferencia o cheque"></label>' +
          '<div class="botones"><button class="btn ama" type="submit">Confirmar abono de ' + peso(g.porAbonar) + '</button><button class="btn" type="button" data-cancelar="' + esc(g.k) + '">Cancelar</button></div>' +
          '</form></td></tr>';
      }).join('');
      v.innerHTML = cabecera('Vacaciones (reemplazos)', 'Pagos a quienes reemplazan a personal de vacaciones. Se abonan al terminar cada reemplazo; no entran en la quincena.') +
        '<section class="zona"><div class="tarjetas">' +
        '<div class="tarjeta"><span>Por abonar</span><span class="cifra">' + peso(totPend) + '</span><small>pendiente y ajustes</small></div>' +
        '<div class="tarjeta"><span>Abonado</span><span class="cifra">' + peso(totAb) + '</span><small>ya pagado</small></div>' +
        '<div class="tarjeta"><span>Reemplazos</span><span class="cifra">' + gs.length + '</span><small>en total</small></div></div>' +
        '<div class="caja"><div class="botones"><label class="campo">Reemplazante<select id="re-persona"><option value="">Todos</option>' + st.datos.perList.filter((x) => st.datos.dias.some((d) => d.persona_id === x.id) || st.datos.pagos.some((p) => p.persona_id === x.id)).map((x) => '<option value="' + x.id + '"' + (String(x.id) === (st.persona || '') ? ' selected' : '') + '>' + esc(x.nombre) + '</option>').join('') + '</select></label><label class="campo">Mostrar<select id="re-filtro"><option value="pend"' + (st.filtro === 'pend' ? ' selected' : '') + '>Solo por abonar</option><option value="todos"' + (st.filtro === 'todos' ? ' selected' : '') + '>Todos</option></select></label>' +
        '<button class="btn" type="button" id="re-recargar">Recargar</button></div>' +
        (vis.length ? '<div class="tabla-wrap"><table><thead>' + cabeza + '</thead><tbody>' + filas + '</tbody></table></div>' : '<p class="nota">No hay reemplazos con pagos pendientes.</p>') +
        (puedeAbonar ? '' : '<p class="nota">Solo administración o gerencia de Vacaciones registran los abonos.</p>') +
        diasHtml(st.datos, persona) + '</div></section>';

      $('#re-filtro').onchange = (e) => { st.filtro = e.target.value; pintar(); };
      $('#re-persona').onchange = (e) => { st.persona = e.target.value; pintar(); };
      $('#re-recargar').onclick = () => recargar();
      v.querySelectorAll('[data-abonar]').forEach((b) => { b.onclick = () => {
        const fila = v.querySelector('#ab-' + CSS.escape(b.dataset.abonar)); if (fila) { fila.hidden = false; fila.querySelector('input[name=fecha]').value = hoyIso(); fila.querySelector('input[name=fecha]').focus(); }
      }; });
      v.querySelectorAll('[data-cancelar]').forEach((b) => { b.onclick = () => { const fila = v.querySelector('#ab-' + CSS.escape(b.dataset.cancelar)); if (fila) fila.hidden = true; }; });
      v.querySelectorAll('[data-asis]').forEach((b) => { b.onclick = async () => {
        const id = Number(b.dataset.id), res = b.dataset.asis;
        let nueva = null;
        if (res === 'cambio') {
          const sel = v.querySelector('#cam-' + id); nueva = sel && sel.value ? Number(sel.value) : null;
          if (!nueva) { mensaje('Elige quién vino ese día.', true); return; }
          const dia = st.datos.dias.find((x) => x.id === id);
          if (dia && dia.persona_id === nueva) { mensaje('Elige una persona distinta a la que estaba asignada.', true); return; }
        }
        b.disabled = true;
        try {
          const r = await sb.rpc('vac_registrar_resultado', { p_reemplazo_id: id, p_resultado: res, p_nueva_persona_id: nueva });
          if (r.error) throw new Error(r.error.message);
          mensaje('Asistencia registrada.');
          await recargar();
        } catch (e) { falla(e); } finally { b.disabled = false; }
      }; });
      v.querySelectorAll('form[data-form]').forEach((form) => { form.onsubmit = async (ev) => {
        ev.preventDefault();
        const g = gs.find((x) => x.k === form.dataset.form); if (!g) return;
        const fecha = form.fecha.value, ref = form.ref.value.trim();
        if (!fecha) { mensaje('Escribe la fecha del abono.', true); return; }
        const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
        try {
          const r = await sb.rpc('vac_marcar_abonado', { p_solicitud_id: g.solicitud_id, p_persona_id: g.persona_id, p_fecha: fecha, p_ref: ref });
          if (r.error) throw new Error(r.error.message);
          mensaje('Abono registrado para ' + g.nombre + ' (' + (r.data || 0) + ' líneas).');
          await recargar();
        } catch (e) { falla(e); } finally { btn.disabled = false; }
      }; });
    };

    const recargar = async () => {
      try { st.datos = await cargar(sb); pintar(); } catch (e) { falla(e); v.innerHTML = cabecera('Vacaciones (reemplazos)', '') + '<section class="zona"><div class="caja"><p class="nota">No se pudieron leer los pagos: ' + esc(e.message) + '</p></div></section>'; }
    };

    // siempre se leen los datos de nuevo al entrar, para ver los cambios hechos en Vacaciones
    if (!st.datos) v.innerHTML = cabecera('Vacaciones (reemplazos)', 'Cargando…');
    recargar();
  }

  const $ = (s) => document.querySelector(s);
  const hoyIso = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  raiz.REEMP = { vista };
})(window);
