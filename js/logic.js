/* Reglas del negocio: saldo, etapas del proceso, predicción, recomendaciones y alertas. */
(function (S) {
  const U = S.U;
  const st = () => S.state;
  const cfg = () => S.state.config;

  const ETAPAS = {
    RECIBIDO: { label: 'Recibo cargado', area: 'Logística' },
    BLOQUEADO: { label: 'Requiere gestión', area: 'Logística', bad: true },
    CONFORMIDAD: { label: 'Conformidad elaborada', area: 'Logística' },
    EN_FIRMA: { label: 'En firma', area: 'Ejecutivo / Gerencia' },
    FIRMADA: { label: 'Conformidad firmada', area: 'Logística' },
    RECEPCION: { label: 'En Recepción', area: 'Recepción' },
    OBSERVADO: { label: 'Observado', area: 'Logística', bad: true },
    CONTABILIDAD: { label: 'Contabilidad (SIGAF)', area: 'Contabilidad' },
    TESORERIA: { label: 'En Tesorería', area: 'Tesorería' },
    PAGADO: { label: 'Pagado', area: '—' },
  };
  const STEPS = ['RECIBIDO', 'CONFORMIDAD', 'EN_FIRMA', 'FIRMADA', 'RECEPCION', 'CONTABILIDAD', 'TESORERIA', 'PAGADO'];
  const STEP_OF = (e) => (e === 'BLOQUEADO' ? 'CONFORMIDAD' : e === 'OBSERVADO' ? 'RECEPCION' : e);

  const L = {
    ETAPAS, STEPS, STEP_OF,
    today() { return cfg().fechaReferencia || U.fmtISO(new Date()); },
    orden(id) { return st().ordenes.find((o) => o.id === id); },
    recibo(id) { return st().recibos.find((r) => r.id === id); },
    // Un recibo se carga normalmente a su orden; por excepción puede cubrirse con otra orden o con varias (r.cargos).
    cargos(r) { return r.cargos && r.cargos.length ? r.cargos : [{ ordenId: r.ordenId, monto: r.monto }]; },
    cargoEn(r, oid) { return U.round2(U.sum(L.cargos(r).filter((c) => c.ordenId === oid).map((c) => c.monto))); },
    ordenesDe(r) { return L.cargos(r).map((c) => L.orden(c.ordenId)).filter(Boolean); },
    numerosOrden(r) { return L.ordenesDe(r).map((o) => o.numero).join(' + '); },
    suministroDe(r) { return r.suministro || L.orden(r.ordenId)?.suministro; },
    // Recibos con cargo a la orden (los que afectan su saldo)
    recibosOrden(oid) { return st().recibos.filter((r) => L.cargos(r).some((c) => c.ordenId === oid)).sort((a, b) => a.periodo.localeCompare(b.periodo) || a.numero.localeCompare(b.numero)); },
    terminoActual(o) { return [o.termino, ...(o.ampliaciones || []).map((a) => a.nuevaFechaTermino)].sort().pop(); },
    contratado(o) { return o.montoContratado + U.sum((o.adicionales || []).map((a) => +a.monto)) + U.sum((o.ampliaciones || []).map((a) => +(a.monto || 0))); },
    cuenta(r) { return r.etapa !== 'BLOQUEADO'; },
    facturado(o, { excluir, hastaPeriodo } = {}) {
      return U.round2(U.sum(L.recibosOrden(o.id).filter((r) => L.cuenta(r) && r.id !== excluir && (!hastaPeriodo || r.periodo <= hastaPeriodo)).map((r) => L.cargoEn(r, o.id))));
    },
    saldo(o) { return U.round2(L.contratado(o) - L.facturado(o)); },
    bloqueadoMonto(o) { return U.round2(U.sum(L.recibosOrden(o.id).filter((r) => r.etapa === 'BLOQUEADO').map((r) => L.cargoEn(r, o.id)))); },
    estadoOrden(o) {
      if (o.estado === 'CERRADA') return { id: 'CERRADA', label: 'Cerrada', cls: 'b-gray' };
      const d = U.diffDays(L.today(), L.terminoActual(o));
      if (d < 0) return { id: 'VENCIDA', label: 'Vencida', cls: 'b-crit' };
      if (d <= cfg().diasAvisoOrden) return { id: 'POR_VENCER', label: `Vence en ${d} d`, cls: d <= 30 ? 'b-crit' : 'b-high' };
      return { id: 'VIGENTE', label: 'Vigente', cls: 'b-ok' };
    },
    requiereGerente(monto) { return monto > cfg().uit; },
    identificador(r) {
      // Hasta Recepción el trámite se identifica por N° de orden; desde Contabilidad, por N° de recibo.
      return ['CONTABILIDAD', 'TESORERIA', 'PAGADO'].includes(r.etapa) ? { tipo: 'Recibo', valor: r.numero } : { tipo: 'Orden', valor: L.numerosOrden(r) || '—' };
    },

    /* ---------- Evaluación de cobertura (saldo / vigencia) ---------- */
    evaluar(r) {
      const motivos = []; let saldoAntes = 0; const cargos = L.cargos(r);
      cargos.forEach((c) => {
        const o = L.orden(c.ordenId); if (!o) return;
        const en = cargos.length > 1 || c.ordenId !== r.ordenId ? ` de ${o.numero}` : '';
        const saldo = U.round2(L.contratado(o) - L.facturado(o, { excluir: r.id })); saldoAntes += saldo;
        if (saldo + 0.001 < c.monto) motivos.push({ tipo: 'SALDO', texto: `El saldo disponible${en} (${U.money(saldo)}) no cubre ${en ? 'el cargo' : 'el recibo'} (${U.money(c.monto)}). Faltan ${U.money(c.monto - saldo)}.` });
        // Cuenta la fecha hasta la que se consumió (el recibo puede emitirse días después del término de la orden).
        const term = L.terminoActual(o); const hasta = r.consumoHasta || r.fechaEmision;
        if (o.estado === 'CERRADA' || hasta > term) motivos.push({ tipo: 'VENCIDA', texto: `La orden ${o.numero} venció el ${U.fmtDate(term)} y el recibo ${r.consumoHasta ? 'cubre consumo hasta el' : 'es del'} ${U.fmtDate(hasta)}.` });
      });
      return { ok: !motivos.length, motivos, saldoAntes: U.round2(saldoAntes) };
    },
    // Pago excepcional: cubre el recibo con el saldo de otra orden ('RESTO' = primero su orden y la diferencia con la otra).
    cubrirConOtra(r, destinoId, modo, nota) {
      const o = L.orden(r.ordenId); const dest = L.orden(destinoId);
      const propio = modo === 'RESTO' ? Math.max(0, Math.min(r.monto, U.round2(L.contratado(o) - L.facturado(o, { excluir: r.id })))) : 0;
      const antes = r.cargos;
      r.cargos = [...(propio > 0 ? [{ ordenId: o.id, monto: propio }] : []), { ordenId: dest.id, monto: U.round2(r.monto - propio) }];
      const ev = L.evaluar(r);
      if (!ev.ok) { if (antes) r.cargos = antes; else delete r.cargos; return ev; }
      r.cargoNota = `Excepción: ${propio > 0 ? `${U.money(propio)} con ${o.numero} y ` : ''}${U.money(r.monto - propio)} con el saldo de ${dest.numero}.` + (nota ? ' ' + nota : '');
      L.aplicarEvaluacion(r, r.cargoNota + ' Conformidad generada.');
      return ev;
    },
    push(r, etapa, nota, usuario) {
      r.historial = r.historial || [];
      r.historial.push({ etapa, fecha: L.today(), nota, usuario: usuario || cfg().usuario });
      r.etapa = etapa;
    },
    procesarNuevo(r) {
      L.push(r, 'RECIBIDO', 'Recibo cargado al sistema' + (r.archivo ? ` (${r.archivo.nombre})` : ''));
      return L.aplicarEvaluacion(r);
    },
    aplicarEvaluacion(r, notaOk) {
      const ev = L.evaluar(r);
      if (ev.ok) {
        r.conformidad = { fecha: L.today() };
        delete r.motivos;
        L.push(r, 'CONFORMIDAD', notaOk || `Conformidad generada automáticamente. Saldo antes: ${U.money(ev.saldoAntes)} → después: ${U.money(ev.saldoAntes - r.monto)}`, 'Sistema');
      } else {
        r.motivos = ev.motivos;
        L.push(r, 'BLOQUEADO', ev.motivos.map((m) => m.texto).join(' '), 'Sistema');
      }
      return ev;
    },
    reevaluarBloqueados(oid) {
      const res = [];
      L.recibosOrden(oid).filter((r) => r.etapa === 'BLOQUEADO').forEach((r) => {
        const ev = L.evaluar(r);
        if (ev.ok) { L.aplicarEvaluacion(r, 'Gestión registrada: saldo/vigencia OK. Conformidad generada automáticamente.'); res.push(r); }
        else r.motivos = ev.motivos;
      });
      return res;
    },

    /* ---------- Transiciones del flujo ---------- */
    acciones(r) {
      const g = L.requiereGerente(r.monto);
      switch (r.etapa) {
        case 'CONFORMIDAD': return [{ id: 'enviarFirma', label: g ? 'Enviar a firma (Ejecutivo + Gerente)' : 'Enviar a firma (Ejecutivo)', primary: true }];
        case 'EN_FIRMA': {
          const a = [];
          if (!r.firmas?.ejecutivo) a.push({ id: 'firmaEjecutivo', label: 'Registrar firma del Ejecutivo de Logística', primary: true });
          if (r.firmas?.gerente === null) a.push({ id: 'firmaGerente', label: 'Registrar firma de la Gerente de Administración', primary: !!r.firmas?.ejecutivo });
          return a;
        }
        case 'FIRMADA': return [{ id: 'enviarRecepcion', label: 'Enviar los 3 documentos a Recepción', primary: true }];
        case 'RECEPCION': return [{ id: 'recepcionConforme', label: 'Recepción conforme → Contabilidad', primary: true }, { id: 'observar', label: 'Registrar observación', danger: true }];
        case 'OBSERVADO': return [{ id: 'subsanar', label: 'Observación subsanada → reenviar a Recepción', primary: true }];
        case 'CONTABILIDAD': return [{ id: 'registrarSigaf', label: 'Registrado en SIGAF → Tesorería', primary: true }];
        case 'TESORERIA': return [{ id: 'pagar', label: 'Marcar como pagado', primary: true }];
        case 'BLOQUEADO': return [{ id: 'gestionAdicional', label: 'Registrar monto adicional (PBS)', primary: true }, { id: 'gestionOtra', label: 'Cubrir con saldo de otra orden' }, { id: 'gestionAmpliacion', label: 'Registrar ampliación' }, { id: 'gestionNueva', label: 'Asignar a nueva orden' }, { id: 'reevaluar', label: 'Re-evaluar' }];
        default: return [];
      }
    },
    transicion(r, accion, data = {}) {
      const today = L.today(); const nota = data.nota ? ' — ' + data.nota : '';
      if (!['deshacer', 'reevaluar'].includes(accion)) delete r.porConfirmar;
      switch (accion) {
        case 'fijarEtapa': {
          const f = data.fecha || today; const g = L.requiereGerente(r.monto); const i = STEPS.indexOf(data.etapa);
          if (i >= STEPS.indexOf('EN_FIRMA')) { const s = i >= STEPS.indexOf('FIRMADA') ? r.firmas?.ejecutivo || f : null; r.firmas = { ejecutivo: s, gerente: g ? s : 'NA' }; } else delete r.firmas;
          if (data.etapa === 'PAGADO') r.pago = { fecha: f, operacion: '' }; else delete r.pago;
          L.push(r, data.etapa, 'Etapa actualizada' + nota); r.historial[r.historial.length - 1].fecha = f; break;
        }
        case 'enviarFirma':
          r.firmas = { ejecutivo: null, gerente: L.requiereGerente(r.monto) ? null : 'NA' };
          L.push(r, 'EN_FIRMA', (L.requiereGerente(r.monto) ? 'Enviada a firma del Ejecutivo de Logística y de la Gerente de Administración (monto > 1 UIT)' : 'Enviada a firma del Ejecutivo de Logística (monto ≤ 1 UIT)') + nota);
          break;
        case 'firmaEjecutivo': case 'firmaGerente': {
          const k = accion === 'firmaEjecutivo' ? 'ejecutivo' : 'gerente';
          r.firmas[k] = today;
          const quien = k === 'ejecutivo' ? 'Ejecutivo de Logística' : 'Gerente de Administración';
          if (r.firmas.ejecutivo && r.firmas.gerente) L.push(r, 'FIRMADA', `Firmado por ${quien}. Conformidad firmada recibida por correo` + nota);
          else r.historial.push({ etapa: 'EN_FIRMA', fecha: today, nota: `Firmado por ${quien}; falta la otra firma`, usuario: cfg().usuario });
          break;
        }
        case 'enviarRecepcion': L.push(r, 'RECEPCION', 'Enviados recibo, conformidad firmada y orden de servicio a Recepción' + nota); break;
        case 'recepcionConforme': L.push(r, 'CONTABILIDAD', 'Recepción verificó sin observaciones; derivado a Contabilidad' + nota, 'Recepción'); break;
        case 'observar':
          if (!data.nota) return 'Describe la observación.';
          r.observacion = data.nota; L.push(r, 'OBSERVADO', 'Observación de Recepción: ' + data.nota, 'Recepción'); break;
        case 'subsanar': L.push(r, 'RECEPCION', 'Observación subsanada y reenviado a Recepción' + nota); delete r.observacion; break;
        case 'registrarSigaf':
          r.sigaf = { registro: data.registro || '(sin N°)', fecha: today };
          L.push(r, 'TESORERIA', `Registrado en SIGAF N° ${r.sigaf.registro}; derivado a Tesorería. Desde aquí se identifica con el recibo ${r.numero}`, 'Contabilidad'); break;
        case 'pagar':
          r.pago = { fecha: data.fecha || today, operacion: data.operacion || '' };
          L.push(r, 'PAGADO', 'Pago efectuado' + (r.pago.operacion ? ` (op. ${r.pago.operacion})` : ''), 'Tesorería');
          r.historial[r.historial.length - 1].fecha = r.pago.fecha; break;
        case 'reevaluar': {
          const ev = L.evaluar(r);
          if (ev.ok) L.aplicarEvaluacion(r, 'Re-evaluado: saldo/vigencia OK. Conformidad generada.');
          else { r.motivos = ev.motivos; return 'Sigue sin cubrirse: ' + ev.motivos.map((m) => m.texto).join(' '); }
          break;
        }
        case 'deshacer': {
          const h = r.historial || [];
          if (h.length < 2) return 'No hay pasos para deshacer.';
          const last = h.pop();
          r.etapa = h[h.length - 1].etapa;
          if (last.etapa === 'PAGADO') delete r.pago;
          if (last.etapa === 'TESORERIA') delete r.sigaf;
          if (last.etapa === 'FIRMADA' || (last.etapa === 'EN_FIRMA' && r.etapa === 'EN_FIRMA')) { if (r.firmas) { if (r.firmas.gerente && r.firmas.gerente !== 'NA') r.firmas.gerente = null; else r.firmas.ejecutivo = null; } }
          if (last.etapa === 'EN_FIRMA' && r.etapa !== 'EN_FIRMA') delete r.firmas;
          break;
        }
        default: return 'Acción desconocida';
      }
      return null;
    },

    /* ---------- Historial y predicción ---------- */
    serie(suministro) {
      const m = new Map();
      st().recibos.forEach((r) => { if (L.suministroDe(r) === suministro) m.set(r.periodo, (m.get(r.periodo) || 0) + r.monto); });
      return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([periodo, monto]) => ({ periodo, monto: U.round2(monto) }));
    },
    diaEmision(o) {
      const ds = L.serieRecibos(o.suministro).slice(-6).map((r) => +r.fechaEmision.slice(8));
      return ds.length ? Math.round(U.median(ds)) : (o.diaFacturacion || 10);
    },
    serieRecibos(suministro) {
      return st().recibos.filter((r) => L.suministroDe(r) === suministro).sort((a, b) => a.periodo.localeCompare(b.periodo));
    },
    forecast(serie, h, fallback, startPeriodo) {
      const vals = serie.map((x) => x.monto); const n = vals.length;
      const start = startPeriodo || (n ? U.addMonths(serie[n - 1].periodo, 1) : U.periodoOf(L.today()));
      const pts = []; let method, mape = null, sigma;
      if (n < 6) {
        const w = n / 6;
        const base = n ? (fallback ? w * U.mean(vals.slice(-3)) + (1 - w) * fallback : U.mean(vals)) : fallback || 0;
        sigma = Math.max(n > 1 ? U.std(vals) : 0, base * 0.1);
        method = n ? `Promedio de ${n} recibo(s) combinado con el monto mensual de la orden (pocos datos: baja precisión)` : 'Monto mensual de la orden (sin historial)';
        for (let k = 1; k <= h; k++) { const sd = 1.28 * sigma * (1 + 0.05 * k); pts.push({ periodo: U.addMonths(start, k - 1), v: base, lo: Math.max(0, base - sd), hi: base + sd }); }
        return { method, points: pts, mape, sigma, n };
      }
      // Se prueban varios métodos y se usa el que mejor habría acertado los últimos meses (consumos y tarifas cambian de golpe).
      const N = Math.min(n, 36); const ys = vals.slice(-N); const pers = serie.slice(-N).map((x) => x.periodo);
      const nombres = { ESTACIONAL: 'Tendencia amortiguada + estacionalidad mensual', TENDENCIA: 'Tendencia amortiguada', RECIENTE: 'Promedio de los últimos 3 recibos', ULTIMO: 'Nivel del último recibo' };
      const candidatos = (len) => ['RECIENTE', 'ULTIMO', 'TENDENCIA', ...(len >= 24 ? ['ESTACIONAL'] : [])];
      const err = {}; const desde = Math.max(4, N - 8);
      for (let i = desde; i < N; i++) candidatos(i).forEach((k) => { (err[k] = err[k] || []).push({ e: L.proyectar(k, ys.slice(0, i), pers.slice(0, i), [pers[i]])[0] - ys[i], y: ys[i] }); });
      const total = N - desde; const puntaje = (k) => U.mean(err[k].map((x) => Math.abs(x.e)));
      const mejor = Object.keys(err).filter((k) => err[k].length === total || err[k].length >= 6).sort((x, y) => puntaje(x) - puntaje(y))[0];
      sigma = Math.max(Math.sqrt(U.mean(err[mejor].map((x) => x.e ** 2))), 0.01 * U.mean(ys));
      mape = U.mean(err[mejor].map((x) => Math.abs(x.e) / x.y));
      const perF = Array.from({ length: h }, (_, k) => U.addMonths(start, k));
      L.proyectar(mejor, ys, pers, perF).forEach((v, k) => { const sd = 1.28 * sigma * Math.sqrt(1 + (k + 1) / 18); pts.push({ periodo: perF[k], v, lo: Math.max(0, v - sd), hi: v + sd }); });
      return { method: `${nombres[mejor]} (${N} meses de historial; el más acertado en los últimos ${err[mejor].length})`, points: pts, mape, sigma, n, seasonal: mejor === 'ESTACIONAL' };
    },
    proyectar(modelo, ys, pers, perF) {
      if (modelo === 'ULTIMO') return perF.map(() => ys[ys.length - 1]);
      if (modelo === 'RECIENTE') return perF.map(() => U.mean(ys.slice(-3)));
      const mon = (p) => +p.slice(5) - 1; const s = Array(12).fill(1);
      if (modelo === 'ESTACIONAL') {
        const { a, b } = U.linreg(ys); const acc = Array.from({ length: 12 }, () => []);
        ys.forEach((y, i) => acc[mon(pers[i])].push(y / (a + b * i)));
        acc.forEach((arr, m) => { s[m] = arr.length ? U.mean(arr) : 1; });
        const avg = U.mean(s); for (let m = 0; m < 12; m++) s[m] /= avg;
      }
      const dd = ys.map((y, i) => y / s[mon(pers[i])]).slice(-18); let { a, b } = U.linreg(dd);
      const lim = 0.02 * U.mean(dd); b = Math.max(-lim, Math.min(lim, b));
      const level = a + b * (dd.length - 1); let damp = 0;
      return perF.map((p, k) => { damp += Math.pow(0.92, k + 1); return Math.max(0, (level + b * damp) * s[mon(p)]); });
    },
    // Días entre el fin del consumo y la emisión del recibo (último recibo que lo indica)
    desfase(o) { const r = L.serieRecibos(o.suministro).filter((x) => x.consumoHasta).pop(); return r ? Math.max(0, U.diffDays(r.consumoHasta, r.fechaEmision)) : 0; },
    mesesRestantes(o) {
      const rs = st().recibos.filter((r) => r.ordenId === o.id && L.suministroDe(r) === o.suministro).sort((a, b) => a.periodo.localeCompare(b.periodo)); const day = L.diaEmision(o); const term = U.addDays(L.terminoActual(o), L.desfase(o));
      let last = rs.length ? rs[rs.length - 1].periodo : U.addMonths(U.periodoOf(o.inicio), -1);
      if (!rs.length && U.dateInPeriod(U.periodoOf(o.inicio), day) < o.inicio) last = U.periodoOf(o.inicio);
      let k = 0; while (k < 48 && U.dateInPeriod(U.addMonths(last, k + 1), day) <= term) k++;
      return { meses: k, desde: U.addMonths(last, 1) };
    },
    /* ---------- Cuenta cargo (combinación contable SIGAF: 01.CC.cuenta.proyecto) ---------- */
    // Si la orden no la tiene registrada, se sugiere por sede y tipo de servicio (según los Excel de control y el reporte SIGAF).
    cuentaCargo(o) {
      if (o.cuentaCargo) return { valor: o.cuentaCargo, sugerida: false };
      const s = (o.sede || '') + ' ' + (o.servicio || '');
      const cc = /talara|trujillo|chiclayo/i.test(s) ? '183' : /iquitos/i.test(s) ? '184' : /pucallpa/i.test(s) ? '185' : /sede central|lima|san isidro/i.test(s) ? '151' : '';
      const cta = { 'Energía eléctrica': '983610', 'Agua y desagüe': '983620' }[o.tipo]; // agua: solo confirmada para Talara (183); en Sede Central aún no se ha visto en SIGAF
      if (o.tipo === 'Agua y desagüe' && cc !== '183') return { valor: '', sugerida: false };
      return cc && cta ? { valor: `01.${cc}.${cta}.00000`, sugerida: true } : { valor: '', sugerida: false };
    },
    recomendacion(o) {
      const c = cfg(); const m = c.margen / 100; const today = L.today();
      const { meses: mr, desde } = L.mesesRestantes(o);
      const serie = L.serie(o.suministro);
      const fc = L.forecast(serie.filter((x) => x.periodo < desde), mr + 12, o.unitario, desde);
      const sal = L.saldo(o); const bloq = L.bloqueadoMonto(o); const term = L.terminoActual(o);
      const diasTermino = U.diffDays(today, term);
      const needRest = U.sum(fc.points.slice(0, mr).map((p) => p.v));
      const deficitResto = bloq + needRest * (1 + m) - sal;
      const prox = fc.points[0];
      const deficitProx = bloq + (mr > 0 ? prox.v * (1 + m) : 0) - sal;
      let rem = sal - bloq, cub = 0;
      for (const p of fc.points) { if (rem >= p.v) { rem -= p.v; cub++; } else { cub += Math.max(0, rem) / p.v; break; } }
      const anualPts = fc.points.slice(mr, mr + 12);
      const opciones = {};
      if (deficitProx > 0) opciones.MES = {
        titulo: 'Monto adicional solo para lo inmediato', monto: U.ceilTo(deficitProx, 100),
        detalle: (bloq ? `Cubre el/los recibo(s) bloqueado(s) (${U.money(bloq)})` : '') + (mr > 0 ? `${bloq ? ' y ' : 'Cubre '}el recibo estimado de ${U.perLabel(prox.periodo)} (${U.money(prox.v)} + ${c.margen}% de margen)` : '') + '. Es rápido, pero tendrás que volver a pedir el próximo mes.',
      };
      if (deficitResto > 0 && mr > 1) opciones.RESTO = {
        titulo: `Monto adicional hasta el fin de la orden (${mr} recibos)`, monto: U.ceilTo(deficitResto, 100),
        detalle: `Cubre ${bloq ? 'lo bloqueado y ' : ''}los ${mr} recibos estimados hasta el ${U.fmtDate(term)} (${U.money(needRest)} + ${c.margen}% de margen) menos el saldo actual. Un solo trámite.`,
      };
      if (diasTermino <= c.diasAvisoOrden) {
        const ext = fc.points.slice(mr, mr + c.mesesAmpliacion);
        opciones.AMPLIACION = {
          titulo: `Ampliación de plazo (+${c.mesesAmpliacion} meses) con documento`, monto: U.ceilTo(Math.max(0, deficitResto) + U.sum(ext.map((p) => p.v)) * (1 + m), 100),
          detalle: `Extiende la orden hasta el ${U.fmtDate(U.addMonthsDate(term, c.mesesAmpliacion))} mientras se tramita la nueva orden. Incluye los ${c.mesesAmpliacion} recibos estimados.`,
        };
      }
      if (anualPts.length) opciones.ANUAL = {
        titulo: `PBS por 12 meses (nueva orden ${U.perLabel(anualPts[0].periodo)} – ${U.perLabel(anualPts[anualPts.length - 1].periodo)})`,
        monto: U.ceilTo(U.sum(anualPts.map((p) => p.v)) * (1 + m), 100),
        detalle: `Suma de los 12 meses estimados (${U.money(U.sum(anualPts.map((p) => p.v)))}) + ${c.margen}% de margen. Equivale a ~${U.money(U.sum(anualPts.map((p) => p.v)) * (1 + m) / 12)} mensuales. Más trámite, pero cubre todo el año.`,
      };
      // Presupuesto: lo que cae en el año en curso va con PBS; lo que cae en años siguientes necesita además CDP.
      const anio = +today.slice(0, 4);
      const porAnio = (pts, conSaldo) => {
        let rem = conSaldo ? sal : 0; const res = {};
        const items = [...(conSaldo && bloq ? [{ y: anio, v: bloq }] : []), ...pts.map((p) => ({ y: +p.periodo.slice(0, 4), v: p.v * (1 + m) }))];
        for (const it of items) { const usa = Math.min(rem, it.v); rem -= usa; if (it.v - usa > 0) res[it.y] = (res[it.y] || 0) + it.v - usa; }
        return res;
      };
      const tramos = { MES: porAnio(mr > 0 ? [prox] : [], true), RESTO: porAnio(fc.points.slice(0, mr), true), AMPLIACION: porAnio(fc.points.slice(0, mr + c.mesesAmpliacion), true), ANUAL: porAnio(anualPts, false) };
      Object.entries(opciones).forEach(([k, op]) => {
        const t = tramos[k] || {}; const fut = Object.keys(t).map(Number).filter((y) => y > anio).sort();
        op.anios = t; op.cdp = fut.length > 0; op.aniosCdp = fut;
        op.tramite = !Object.keys(t).length ? '' : !op.cdp ? 'Solo PBS' : (t[anio] ? `PBS + CDP (${fut.join(', ')})` : `PBS con CDP ${fut.join(', ')}`);
      });
      // Las alertas/recomendaciones se basan en la predicción sin margen; el margen solo se suma al monto a pedir.
      const faltaResto = bloq + needRest - sal; const faltaProx = bloq + (mr > 0 ? prox.v : 0) - sal;
      const recs = [];
      if (faltaResto > 0) recs.push(mr <= 2 || diasTermino <= 90 ? 'MES' : 'RESTO');
      if (o.estado !== 'CERRADA' && diasTermino <= 30) recs.push('AMPLIACION');
      if (o.estado !== 'CERRADA' && diasTermino <= 90) recs.push('ANUAL');
      const recsOk = recs.filter((r) => opciones[r]);
      const nivel = (bloq > 0 || faltaProx > 0 || diasTermino <= 30) ? 'crit' : recsOk.length ? 'high' : 'ok';
      let resumen;
      if (!recsOk.length) resumen = `El saldo (${U.money(sal)}) cubre aproximadamente ${cub.toFixed(1)} mes(es) y quedan ${mr} recibo(s) hasta el fin de la orden. No se requiere gestión por ahora.`;
      else {
        const parts = [];
        if (bloq > 0) parts.push(`hay ${U.money(bloq)} en recibos bloqueados`);
        if (faltaProx > 0 && !bloq) parts.push(`el saldo no alcanza para el próximo recibo`);
        else if (faltaResto > 0) parts.push(`faltarán ~${U.money(faltaResto)} para terminar la orden`);
        if (diasTermino <= 90) parts.push(`la orden vence en ${diasTermino} días`);
        resumen = 'Atención: ' + parts.join(', ') + '.';
      }
      return { fc, sal, bloq, mr, cub, diasTermino, term, opciones, anio, recs: recsOk, needRest, deficitResto, deficitProx, faltaResto, faltaProx, nivel, resumen, desde };
    },

    /* ---------- Próximo recibo esperado ---------- */
    proximoRecibo(o) {
      if (o.estado === 'CERRADA') return null;
      const rs = L.serieRecibos(o.suministro); const last = rs[rs.length - 1];
      let p;
      if (last) p = U.addMonths(last.periodo, 1);
      else { p = U.periodoOf(o.inicio); if (U.dateInPeriod(p, L.diaEmision(o)) < o.inicio) p = U.addMonths(p, 1); }
      let fecha, fuente;
      if (last?.proxFacturacion?.mes === p) { fecha = last.proxFacturacion.fechaFacturacion; fuente = 'indicada en el último recibo'; }
      else { const d = L.diaEmision(o); fecha = U.dateInPeriod(p, d); fuente = `estimada según historial (suele emitirse el día ${d})`; }
      return { periodo: p, fecha, fuente, fueraDeOrden: U.addDays(fecha, -L.desfase(o)) > L.terminoActual(o) };
    },

    /* ---------- Alertas ---------- */
    alertas() {
      const c = cfg(); const today = L.today(); const out = [];
      const add = (a) => out.push(a);
      st().recibos.filter((r) => r.etapa !== 'PAGADO').forEach((r) => {
        const o = L.orden(r.ordenId); const d = U.diffDays(today, r.fechaVencimiento);
        const where = `${ETAPAS[r.etapa].label} · ${ETAPAS[r.etapa].area}`;
        if (d < 0) add({ key: `venc-${r.id}`, nivel: 'crit', icon: 'alerta', titulo: `Recibo ${r.numero} VENCIDO hace ${-d} día(s)`, detalle: `${o.proveedor} · ${U.money(r.monto)} · etapa actual: ${where}`, fecha: r.fechaVencimiento, recibo: r.id });
        else if (d <= c.diasAvisoVencimiento) add({ key: `venc-${r.id}`, nivel: d <= 1 ? 'crit' : 'high', icon: 'reloj', titulo: d === 0 ? `Recibo ${r.numero} vence HOY` : `Recibo ${r.numero} vence en ${d} día(s)`, detalle: `${o.proveedor} · ${U.money(r.monto)} · vence ${U.fmtDate(r.fechaVencimiento)} · etapa actual: ${where}`, fecha: r.fechaVencimiento, recibo: r.id });
        if (r.etapa === 'BLOQUEADO') add({ key: `bloq-${r.id}`, nivel: 'crit', icon: 'bloqueo', titulo: `No se puede hacer la conformidad del recibo ${r.numero}`, detalle: (r.motivos || L.evaluar(r).motivos).map((m) => m.texto).join(' ') + ' Gestiona monto adicional (PBS), ampliación o nueva orden.', fecha: r.fechaVencimiento, recibo: r.id });
        if (r.etapa === 'OBSERVADO') add({ key: `obs-${r.id}`, nivel: 'high', icon: 'alerta', titulo: `Recepción observó el trámite de la orden ${o.numero}`, detalle: r.observacion || '', fecha: r.historial.at(-1).fecha, recibo: r.id });
        const lastH = (r.historial || []).at(-1);
        if (r.porConfirmar) add({ key: `conf-${r.id}`, nivel: 'med', icon: 'duda', titulo: `Confirma la etapa del recibo ${r.numero}`, detalle: `${o.proveedor} · ${U.money(r.monto)}. Se importó como "${ETAPAS[r.etapa].label}"; indica si ya se firmó, se envió o se pagó.`, fecha: r.fechaVencimiento, recibo: r.id });
        else if (lastH && !['BLOQUEADO', 'OBSERVADO'].includes(r.etapa)) {
          const dd = U.diffDays(lastH.fecha, today);
          if (dd > c.diasEstancado) add({ key: `est-${r.id}`, nivel: 'med', icon: 'reloj', titulo: `${L.identificador(r).tipo} ${L.identificador(r).valor} lleva ${dd} días en "${ETAPAS[r.etapa].label}"`, detalle: `Área responsable: ${ETAPAS[r.etapa].area}. Haz seguimiento.` + (r.etapa === 'EN_FIRMA' ? (L.requiereGerente(r.monto) ? ' Requiere firma del Ejecutivo y de la Gerente (> 1 UIT).' : ' Requiere firma del Ejecutivo (≤ 1 UIT).') : ''), fecha: lastH.fecha, recibo: r.id });
        }
      });
      st().ordenes.filter((o) => o.estado !== 'CERRADA').forEach((o) => {
        const term = L.terminoActual(o); const d = U.diffDays(today, term);
        const rec = L.recomendacion(o);
        if (d < 0) add({ key: `ovenc-${o.id}`, nivel: 'crit', icon: 'documento', titulo: `Orden ${o.numero} VENCIDA desde ${U.fmtDate(term)}`, detalle: `${o.proveedor}. Gestiona la ampliación con documento o elabora una nueva orden.${rec.opciones.ANUAL?.cdp ? ` El PBS de la nueva orden va con CDP por los meses de ${rec.opciones.ANUAL.aniosCdp.join(', ')}.` : ''}`, fecha: term, orden: o.id });
        else if (d <= c.diasAvisoOrden) add({ key: `ovenc-${o.id}`, nivel: d <= 30 ? 'crit' : 'high', icon: 'calendario', titulo: `Orden ${o.numero} vence en ${d} días (${U.fmtDate(term)})`, detalle: `${o.servicio}. Inicia la ampliación con documento o el PBS para una nueva orden por 12 meses.${rec.opciones.ANUAL?.cdp ? ` Como la nueva orden cubre meses de ${rec.opciones.ANUAL.aniosCdp.join(', ')}, el PBS debe ir con CDP.` : ''}`, fecha: term, orden: o.id });
        if (rec.bloq === 0 && rec.mr > 0 && rec.faltaProx > 0) add({ key: `sal-${o.id}`, nivel: 'crit', icon: 'monto', titulo: `El saldo de ${o.numero} no cubrirá el próximo recibo`, detalle: `Saldo ${U.money(rec.sal)} vs. recibo estimado ${U.money(rec.fc.points[0].v)} (${U.perLabel(rec.fc.points[0].periodo)}). Prepara el PBS de monto adicional.${rec.opciones.MES?.cdp ? ' Ese recibo es del próximo año: el PBS va con CDP.' : ''}`, fecha: today, orden: o.id });
        else if (rec.bloq === 0 && rec.mr > 0 && rec.cub < Math.min(c.mesesCoberturaMin, rec.mr)) add({ key: `sal-${o.id}`, nivel: 'high', icon: 'monto', titulo: `Saldo de ${o.numero} alcanza solo para ~${rec.cub.toFixed(1)} mes(es)`, detalle: `Saldo ${U.money(rec.sal)}; quedan ${rec.mr} recibo(s) en la orden. Revisa la recomendación de monto adicional.`, fecha: today, orden: o.id });
        const nx = L.proximoRecibo(o);
        if (nx && !nx.fueraDeOrden) {
          const dd = U.diffDays(today, nx.fecha);
          if (dd <= 0) add({ key: `nuevo-${o.id}-${nx.periodo}`, nivel: dd < -5 ? 'high' : 'med', icon: 'bandeja', titulo: `Ya debería estar disponible el recibo de ${U.perLabel(nx.periodo)} — ${o.proveedor}`, detalle: `Fecha de facturación ${nx.fuente}: ${U.fmtDate(nx.fecha)}${dd < 0 ? ` (hace ${-dd} día(s))` : ' (hoy)'}. Descárgalo del portal y súbelo para generar la conformidad.`, fecha: nx.fecha, orden: o.id, portal: o.portal, subir: true });
          else if (dd <= c.diasAvisoNuevoRecibo) add({ key: `nuevo-${o.id}-${nx.periodo}`, nivel: 'info', icon: 'calendario', titulo: `El recibo de ${U.perLabel(nx.periodo)} saldrá en ${dd} día(s) — ${o.proveedor}`, detalle: `Fecha ${nx.fuente}: ${U.fmtDate(nx.fecha)}.`, fecha: nx.fecha, orden: o.id, portal: o.portal });
        }
      });
      const w = { crit: 0, high: 1, med: 2, info: 3 };
      return out.sort((a, b) => w[a.nivel] - w[b.nivel] || a.fecha.localeCompare(b.fecha));
    },

    /* ---------- Conformidad ---------- */
    conformidad(r, oid) {
      const o = L.orden(oid || L.cargos(r)[0].ordenId); const monto = L.cargoEn(r, o.id); const fc = r.conformidad?.fecha || L.today();
      const list = L.recibosOrden(o.id).filter((x) => L.cuenta(x) && x.periodo <= r.periodo);
      const fin = (x) => x.consumoHasta || '';
      const cols = list.map((x, i) => ({ n: i + 1, periodo: x.periodo, numero: x.numero, monto: L.cargoEn(x, o.id), hasta: fin(x), estado: x.id !== r.id && x.pago && (!x.pago.fecha || x.pago.fecha <= fc) ? 'PAGADO' : 'PENDIENTE', id: x.id }));
      const facturado = U.round2(U.sum(cols.map((x) => x.monto)));
      const contratado = L.contratado(o);
      const c = cfg();
      const firmantes = [c.firmantes.ejecutivo];
      if (L.requiereGerente(r.monto)) firmantes.push(c.firmantes.gerente);
      return { o, r, monto, cols, idx: cols.findIndex((x) => x.id === r.id) + 1, facturado, contratado, saldo: U.round2(contratado - facturado), avance: facturado / contratado, firmantes, fecha: fc };
    },

    /* ---------- Calendario (.ics) ---------- */
    ics() {
      const c = cfg(); const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PERUPETRO//Alertas de Pago de Servicios//ES', 'CALSCALE:GREGORIAN'];
      const ev = (uid, date, summary, desc, alarmDays) => {
        const d = date.replace(/-/g, ''); const nd = U.addDays(date, 1).replace(/-/g, '');
        lines.push('BEGIN:VEVENT', `UID:${uid}@sia-perupetro`, `DTSTAMP:${U.fmtISO(new Date()).replace(/-/g, '')}T000000Z`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${nd}`,
          `SUMMARY:${summary.replace(/[,;]/g, ' ')}`, `DESCRIPTION:${desc.replace(/[,;\n]/g, ' ')}`,
          'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${summary.replace(/[,;]/g, ' ')}`, `TRIGGER:-P${alarmDays}D`, 'END:VALARM', 'END:VEVENT');
      };
      st().recibos.filter((r) => r.etapa !== 'PAGADO').forEach((r) => { const o = L.orden(r.ordenId); ev('venc-' + r.id, r.fechaVencimiento, `Vence recibo ${r.numero} (${L.numerosOrden(r)})`, `${o.proveedor} - S/ ${r.monto} - etapa ${ETAPAS[r.etapa].label}`, c.diasAvisoVencimiento); });
      st().ordenes.filter((o) => o.estado !== 'CERRADA').forEach((o) => {
        ev('orden-' + o.id, L.terminoActual(o), `Vence orden ${o.numero}`, `${o.servicio} - gestionar ampliación o nueva orden`, Math.min(c.diasAvisoOrden, 60));
        const nx = L.proximoRecibo(o); if (nx && !nx.fueraDeOrden) ev(`nuevo-${o.id}-${nx.periodo}`, nx.fecha, `Descargar recibo ${U.perLabel(nx.periodo)} - ${o.proveedor}`, `Subirlo al sistema para generar la conformidad (${o.numero})`, Math.max(c.diasAvisoNuevoRecibo, 0));
      });
      lines.push('END:VCALENDAR');
      return lines.join('\r\n');
    },
  };
  S.L = L;
})(window.SIA);
