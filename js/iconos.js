/* Iconos de línea (SVG). Uso: S.ic('sobre') */
(function (S) {
  const P = {
    campana: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
    carpeta: '<path d="M3 6h6l2 2.5h10V19H3z"/>',
    abierta: '<path d="M3 19V6h6l2 2.5h8V11"/><path d="M3 19l3-8h16l-3 8z"/>',
    ruta: '<circle cx="5.5" cy="18" r="2"/><circle cx="18.5" cy="6" r="2"/><path d="M7.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7.5"/>',
    recibo: '<path d="M5 3h14v18l-2.3-1.6L14.3 21 12 19.4 9.7 21l-2.4-1.6L5 21z"/><path d="M8.5 8h7M8.5 11.5h7M8.5 15h4"/>',
    documento: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 15.5h6"/>',
    grafico: '<path d="M4 4v16h16"/><path d="M7.5 15l4-4.5 3 2.5 5-6.5"/>',
    conforme: '<path d="M6 3h8l4 4v5"/><path d="M14 3v4h4M6 3v18h5M9 11h5M9 14.5h3"/><path d="M13.5 18l2.3 2.3 4.7-4.8"/>',
    ajustes: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h9M17 17h3"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="17" r="2"/>',
    calendario: '<path d="M4 5.5h16V20H4zM4 10h16M8 3v4M16 3v4"/>',
    subir: '<path d="M12 16V4M7.5 8.5L12 4l4.5 4.5M4 15v5h16v-5"/>',
    sobre: '<path d="M3 6h18v13H3z"/><path d="M3.5 6.5L12 13l8.5-6.5"/>',
    foco: '<path d="M9 17.5h6M10 20.5h4"/><path d="M9 17.5c0-2.5-3-4-3-8a6 6 0 0 1 12 0c0 4-3 5.5-3 8"/>',
    gota: '<path d="M12 3c3.5 4.8 6 7.8 6 11.2A6 6 0 0 1 6 14.2C6 10.8 8.5 7.8 12 3z"/>',
    senal: '<path d="M4 10a11.5 11.5 0 0 1 16 0M7 13.5a7 7 0 0 1 10 0"/><circle cx="12" cy="17.5" r="1.3"/>',
    llama: '<path d="M12 3c.5 4 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.5 1.5-4 2.5-5 .3 1.5 1 2.3 1.8 2.5C10.5 8.5 10.5 5.5 12 3z"/>',
    alerta: '<path d="M12 4l9 16H3z"/><path d="M12 10v5M12 17.3v.4"/>',
    reloj: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.3l3.5 2"/>',
    bloqueo: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
    duda: '<circle cx="12" cy="12" r="8.5"/><path d="M9.5 10a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 16.6v.4"/>',
    monto: '<path d="M3 6.5h18v11H3z"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9.5v5M18 9.5v5"/>',
    bandeja: '<path d="M4 14l2.5-9h11L20 14v5H4z"/><path d="M4 14h5l1 2h4l1-2h5M12 7v5M10 10.2l2 2 2-2"/>',
    listo: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.8 2.8L16 9.5"/>',
    vacio: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="3 3"/>',
    mas: '<path d="M12 5v14M5 12h14"/>',
    der: '<path d="M9 5l7 7-7 7"/>',
    abajo: '<path d="M5 9l7 7 7-7"/>',
  };
  S.ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n] || P.documento}</svg>`;
})(window.SIA);
