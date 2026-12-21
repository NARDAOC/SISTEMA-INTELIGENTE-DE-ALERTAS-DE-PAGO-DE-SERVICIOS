/* Datos SIMULADOS para la demostración.
 * La orden CJ-0444-2026 y sus 2 recibos usan los valores de los documentos reales de ejemplo;
 * el resto de órdenes, proveedores y montos son ficticios y reproducibles (semilla fija). */
(function (S) {
  const U = S.U;
  const FLOW = ['RECIBIDO', 'CONFORMIDAD', 'EN_FIRMA', 'FIRMADA', 'RECEPCION', 'CONTABILIDAD', 'TESORERIA', 'PAGADO'];
  const OFFSET = { RECIBIDO: 1, CONFORMIDAD: 1, EN_FIRMA: 2, FIRMADA: 4, RECEPCION: 5, CONTABILIDAD: 6, TESORERIA: 8, PAGADO: 10 };
  const WHO = { RECIBIDO: 'GFLO (Logística)', CONFORMIDAD: 'Sistema', EN_FIRMA: 'GFLO (Logística)', FIRMADA: 'Firmantes', RECEPCION: 'GFLO (Logística)', CONTABILIDAD: 'Recepción', TESORERIA: 'Contabilidad', PAGADO: 'Tesorería' };
  const NOTE = {
    RECIBIDO: 'Recibo descargado del portal del proveedor y cargado al sistema',
    CONFORMIDAD: 'Conformidad generada automáticamente (saldo suficiente, orden vigente)',
    EN_FIRMA: 'Conformidad enviada a firma',
    FIRMADA: 'Conformidad firmada devuelta por correo',
    RECEPCION: 'Enviados los 3 documentos a Recepción (recibo, conformidad firmada, orden)',
    CONTABILIDAD: 'Recepción verificó sin observaciones y derivó a Contabilidad',
    TESORERIA: 'Registrado en SIGAF y derivado a Tesorería',
    PAGADO: 'Pago efectuado',
  };

  function history(r, upto, uit) {
    const out = []; const last = FLOW.indexOf(upto);
    for (let i = 0; i <= last; i++) {
      const e = FLOW[i]; let f = U.addDays(r.fechaEmision, OFFSET[e]);
      if (e === 'PAGADO' && f >= r.fechaVencimiento) f = U.addDays(r.fechaVencimiento, -1);
      let nota = NOTE[e];
      if (e === 'EN_FIRMA') nota += r.monto > uit ? ' (Ejecutivo de Logística y Gerente de Administración, > 1 UIT)' : ' (Ejecutivo de Logística, ≤ 1 UIT)';
      out.push({ etapa: e, fecha: f, nota, usuario: WHO[e] });
    }
    return out;
  }

  function finalize(r, etapa, uit) {
    r.etapa = etapa;
    r.historial = history(r, etapa, uit);
    const idx = FLOW.indexOf(etapa);
    if (idx >= FLOW.indexOf('CONFORMIDAD')) r.conformidad = { fecha: U.addDays(r.fechaEmision, OFFSET.CONFORMIDAD) };
    const req = r.monto > uit;
    if (idx >= FLOW.indexOf('EN_FIRMA')) {
      const signed = idx >= FLOW.indexOf('FIRMADA') ? U.addDays(r.fechaEmision, OFFSET.FIRMADA) : null;
      r.firmas = { ejecutivo: signed, gerente: req ? signed : 'NA' };
    }
    if (idx >= FLOW.indexOf('TESORERIA')) r.sigaf = { registro: 'SIGAF-' + r.fechaEmision.slice(0, 4) + '-' + String(10000 + Math.floor(Math.abs(hash(r.numero)) % 89999)), fecha: U.addDays(r.fechaEmision, OFFSET.TESORERIA) };
    if (etapa === 'PAGADO') r.pago = { fecha: r.historial[r.historial.length - 1].fecha };
    return r;
  }
  function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

  function genSeries(o, cfg, rand) {
    const out = [];
    for (let i = 0; i < cfg.count; i++) {
      const periodo = U.addMonths(cfg.start, i);
      const emision = U.dateInPeriod(periodo, cfg.emitDay + Math.round((rand() - 0.5) * 2));
      const monto = U.round2(cfg.amount(periodo, i, rand));
      const r = {
        id: `r-${o.id}-${periodo}`, ordenId: o.id, numero: `${cfg.prefix}${String(cfg.seq + i * cfg.step).padStart(cfg.digits || 7, '0')}`,
        periodo, fechaEmision: emision, fechaVencimiento: U.addDays(emision, cfg.vencOffset), monto,
        consumo: cfg.consumo ? Math.round(cfg.consumo(monto)) : null, unidadConsumo: o.unidad, archivo: null,
      };
      out.push(r);
    }
    return out;
  }

  S.seed = function (uit) {
    const rand = U.rng(20261218);
    const noise = (k) => 1 + (rand() - 0.5) * 2 * k;
    const ordenes = []; let recibos = [];
    const mk = (o) => {
      const x = Object.assign({ estado: 'VIGENTE', archivo: null, notas: '' }, o, { adicionales: [], ampliaciones: [] });
      ordenes.push(x); return x;
    };

    /* ---------- 1. Electro Ucayali — Pucallpa (valores reales de los documentos) ---------- */
    const o1 = mk({
      id: 'o-cj-0444-2026', numero: 'CJ-0444-2026', pbs: '38055', proveedor: 'EMP. CONCESIONARIA DE ELECT DE UCAYALI SA', ruc: '20232236273',
      servicio: 'Servicio de Energía Eléctrica para la Oficina Descentralizada de Pucallpa', suministro: '1018776', tipo: 'Energía eléctrica', unidad: 'kWh',
      sede: 'Oficina Descentralizada de Pucallpa', montoContratado: 13200, cantidad: 12, unitario: 1100, fecha: '2026-10-23', inicio: '2026-10-26', termino: '2027-10-25',
      formaPago: '10 días de presentado el Comprobante de Pago', portal: 'https://www.electroucayali.com.pe', diaFacturacion: 7,
    });
    recibos.push(finalize({
      id: 'r-s122-1378234', ordenId: o1.id, numero: 'S122-1378234', periodo: '2026-11', fechaEmision: '2026-11-07', fechaVencimiento: '2026-11-22',
      monto: 902.5, consumo: 1110, unidadConsumo: 'kWh', archivo: null,
    }, 'PAGADO', uit));
    const r1 = {
      id: 'r-s122-1395881', ordenId: o1.id, numero: 'S122-1395881', periodo: '2026-12', fechaEmision: '2026-12-07', fechaVencimiento: '2026-12-22',
      monto: 879.8, consumo: 1083, unidadConsumo: 'kWh', archivo: null,
      proxFacturacion: { mes: '2027-01', fechaLectura: '2026-12-31', fechaFacturacion: '2027-01-08', fechaPago: '2027-01-23' },
    };
    finalize(r1, 'EN_FIRMA', uit);
    r1.historial[r1.historial.length - 1].fecha = '2026-12-14';
    recibos.push(r1);

    /* ---------- 2. Luz del Sur — Sede Central (saldo insuficiente) ---------- */
    const seasonLuz = [1.10, 1.14, 1.15, 1.08, 0.98, 0.93, 0.92, 0.92, 0.94, 0.97, 1.0, 1.05];
    const luzAmt = (p, i, rd) => { const t = U.monthsBetween('2024-01', p); return 7050 * (1 + 0.004 * t) * seasonLuz[+p.slice(5) - 1] * (1 + (rd() - 0.5) * 0.06); };
    const o2p = mk({
      id: 'o-cj-0061-2025', numero: 'CJ-0061-2025', pbs: '35210', proveedor: 'LUZ DEL SUR S.A.A.', ruc: '20331898008', servicio: 'Servicio de Energía Eléctrica para la Sede Central - San Isidro',
      suministro: '0421853', tipo: 'Energía eléctrica', unidad: 'kWh', sede: 'Sede Central - San Isidro', montoContratado: 98000, cantidad: 12, unitario: 8166.67,
      fecha: '2025-01-20', inicio: '2025-01-28', termino: '2026-01-27', estado: 'CERRADA', portal: 'https://www.luzdelsur.com.pe', diaFacturacion: 4,
    });
    const o2pp = mk({ ...o2p, id: 'o-cj-0022-2024', numero: 'CJ-0022-2024', pbs: '33480', montoContratado: 96000, unitario: 8000, fecha: '2024-01-18', inicio: '2024-01-28', termino: '2025-01-27' });
    recibos = recibos.concat(genSeries(o2pp, { start: '2024-02', count: 12, emitDay: 4, vencOffset: 15, prefix: 'S001-', seq: 4120511, step: 9113, amount: luzAmt, consumo: (m) => m / 0.71 }, rand).map((r) => finalize(r, 'PAGADO', uit)));
    recibos = recibos.concat(genSeries(o2p, { start: '2025-02', count: 12, emitDay: 4, vencOffset: 15, prefix: 'S001-', seq: 4229880, step: 9113, amount: luzAmt, consumo: (m) => m / 0.71 }, rand).map((r) => finalize(r, 'PAGADO', uit)));
    const o2 = mk({ ...o2p, id: 'o-cj-0098-2026', numero: 'CJ-0098-2026', pbs: '36944', estado: 'VIGENTE', fecha: '2026-01-21', inicio: '2026-01-28', termino: '2027-01-27', montoContratado: 0 });
    const luz26 = genSeries(o2, { start: '2026-02', count: 11, emitDay: 4, vencOffset: 15, prefix: 'S001-', seq: 4339170, step: 9113, amount: luzAmt, consumo: (m) => m / 0.71 }, rand);
    const sumPrev = U.sum(luz26.slice(0, 10).map((r) => r.monto));
    o2.montoContratado = U.ceilTo(sumPrev + 4850, 100); o2.unitario = U.round2(o2.montoContratado / 12);
    luz26.slice(0, 10).forEach((r) => recibos.push(finalize(r, 'PAGADO', uit)));
    const rLuzDic = luz26[10]; rLuzDic.fechaEmision = '2026-12-04'; rLuzDic.fechaVencimiento = '2026-12-19';
    rLuzDic.etapa = 'BLOQUEADO';
    rLuzDic.historial = [
      { etapa: 'RECIBIDO', fecha: '2026-12-05', nota: NOTE.RECIBIDO, usuario: 'GFLO (Logística)' },
      { etapa: 'BLOQUEADO', fecha: '2026-12-05', nota: 'El saldo disponible no cubre el monto del recibo. Requiere monto adicional (PBS).', usuario: 'Sistema' },
    ];
    recibos.push(rLuzDic);

    /* ---------- 3. Sedapal — Sede Central (orden por vencer) ---------- */
    const seasonAgua = [1.16, 1.22, 1.17, 1.05, 0.95, 0.9, 0.88, 0.88, 0.92, 0.97, 1.03, 1.1];
    const aguaAmt = (p, i, rd) => { const t = U.monthsBetween('2024-01', p); return 1310 * (1 + 0.003 * t) * seasonAgua[+p.slice(5) - 1] * (1 + (rd() - 0.5) * 0.08); };
    const o3p = mk({
      id: 'o-cj-0040-2025', numero: 'CJ-0040-2025', pbs: '35102', proveedor: 'SERVICIO DE AGUA POTABLE Y ALCANTARILLADO DE LIMA - SEDAPAL', ruc: '20100152356',
      servicio: 'Servicio de Agua Potable y Alcantarillado para la Sede Central', suministro: '2948813', tipo: 'Agua y desagüe', unidad: 'm³', sede: 'Sede Central - San Isidro',
      montoContratado: 18000, cantidad: 12, unitario: 1500, fecha: '2025-01-08', inicio: '2025-01-15', termino: '2026-01-14', estado: 'CERRADA', portal: 'https://www.sedapal.com.pe', diaFacturacion: 5,
    });
    const o3pp = mk({ ...o3p, id: 'o-cj-0015-2024', numero: 'CJ-0015-2024', pbs: '33390', montoContratado: 17400, unitario: 1450, fecha: '2024-01-09', inicio: '2024-01-15', termino: '2025-01-14' });
    recibos = recibos.concat(genSeries(o3pp, { start: '2024-01', count: 12, emitDay: 5, vencOffset: 23, prefix: '0071-', seq: 5521347, step: 6127, amount: aguaAmt, consumo: (m) => m / 7.4 }, rand).map((r) => finalize(r, 'PAGADO', uit)));
    recibos = recibos.concat(genSeries(o3p, { start: '2025-01', count: 12, emitDay: 5, vencOffset: 23, prefix: '0071-', seq: 5594871, step: 6127, amount: aguaAmt, consumo: (m) => m / 7.4 }, rand).map((r) => finalize(r, 'PAGADO', uit)));
    const o3 = mk({ ...o3p, id: 'o-cj-0201-2026', numero: 'CJ-0201-2026', pbs: '37010', estado: 'VIGENTE', fecha: '2026-01-09', inicio: '2026-01-15', termino: '2027-01-14', montoContratado: 19200, unitario: 1600 });
    const agua26 = genSeries(o3, { start: '2026-01', count: 12, emitDay: 5, vencOffset: 23, prefix: '0071-', seq: 5668395, step: 6127, amount: aguaAmt, consumo: (m) => m / 7.4 }, rand);
    agua26.slice(0, 11).forEach((r) => recibos.push(finalize(r, 'PAGADO', uit)));
    const rAguaDic = agua26[11]; rAguaDic.fechaEmision = '2026-12-05'; rAguaDic.fechaVencimiento = '2026-12-28';
    finalize(rAguaDic, 'CONTABILIDAD', uit); rAguaDic.historial[rAguaDic.historial.length - 1].fecha = '2026-12-16';
    recibos.push(rAguaDic);

    /* ---------- 4. Telefónica — telefonía e internet (> 1 UIT, observado) ---------- */
    const telAmt = (p, i, rd) => (p >= '2026-07' ? 5960 : p >= '2025-07' ? 5880 : 5720) * (1 + (rd() - 0.5) * 0.03);
    const o4p = mk({
      id: 'o-cj-0188-2025', numero: 'CJ-0188-2025', pbs: '35633', proveedor: 'TELEFONICA DEL PERU S.A.A.', ruc: '20100017491',
      servicio: 'Servicio de Telefonía Fija, Internet y Transmisión de Datos para la Sede Central', suministro: '7700145821', tipo: 'Telecomunicaciones', unidad: 'servicio', sede: 'Sede Central - San Isidro',
      montoContratado: 70800, cantidad: 12, unitario: 5900, fecha: '2025-03-20', inicio: '2025-04-01', termino: '2026-03-31', estado: 'CERRADA', portal: 'https://www.movistar.com.pe', diaFacturacion: 1,
    });
    recibos = recibos.concat(genSeries(o4p, { start: '2025-04', count: 12, emitDay: 2, vencOffset: 19, prefix: 'F750-', seq: 2210457, step: 3311, amount: telAmt }, rand).map((r) => finalize(r, 'PAGADO', uit)));
    const o4 = mk({ ...o4p, id: 'o-cj-0315-2026', numero: 'CJ-0315-2026', pbs: '37402', estado: 'VIGENTE', fecha: '2026-03-18', inicio: '2026-04-01', termino: '2027-03-31', montoContratado: 74400, unitario: 6200 });
    const tel26 = genSeries(o4, { start: '2026-04', count: 9, emitDay: 2, vencOffset: 19, prefix: 'F750-', seq: 2250189, step: 3311, amount: telAmt }, rand);
    tel26.slice(0, 8).forEach((r) => recibos.push(finalize(r, 'PAGADO', uit)));
    const rTelDic = tel26[8]; rTelDic.fechaEmision = '2026-12-01'; rTelDic.fechaVencimiento = '2026-12-20';
    finalize(rTelDic, 'RECEPCION', uit);
    rTelDic.etapa = 'OBSERVADO';
    rTelDic.observacion = 'El periodo indicado en la conformidad no coincide con el recibo y falta el archivo XML del comprobante.';
    rTelDic.historial.push({ etapa: 'OBSERVADO', fecha: '2026-12-11', nota: 'Observación de Recepción: ' + rTelDic.observacion, usuario: 'Recepción' });
    recibos.push(rTelDic);

    /* ---------- 5. Claro — Internet dedicado Talara (recibo nuevo por descargar) ---------- */
    const o5 = mk({
      id: 'o-cj-0262-2026', numero: 'CJ-0262-2026', pbs: '37215', proveedor: 'AMERICA MOVIL PERU S.A.C.', ruc: '20467534026',
      servicio: 'Servicio de Internet Dedicado para la Oficina de Talara', suministro: '1.27719004', tipo: 'Telecomunicaciones', unidad: 'servicio', sede: 'Oficina Talara',
      montoContratado: 22680, cantidad: 12, unitario: 1890, fecha: '2026-05-22', inicio: '2026-06-01', termino: '2027-05-31', portal: 'https://www.claro.com.pe', diaFacturacion: 15,
    });
    const cla = genSeries(o5, { start: '2026-06', count: 6, emitDay: 15, vencOffset: 36, prefix: 'B011-', seq: 884512, step: 1203, amount: () => 1890 }, rand);
    cla.slice(0, 5).forEach((r) => recibos.push(finalize(r, 'PAGADO', uit)));
    const rClaNov = cla[5]; rClaNov.fechaEmision = '2026-11-15'; rClaNov.fechaVencimiento = '2026-12-21';
    finalize(rClaNov, 'TESORERIA', uit); rClaNov.historial[rClaNov.historial.length - 1].fecha = '2026-12-10';
    recibos.push(rClaNov);

    return { ordenes, recibos };
  };
  S.FLOW = FLOW;
})(window.SIA);
