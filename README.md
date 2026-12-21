# Sistema Inteligente de Alertas de Pago de Servicios — PERUPETRO S.A.

Seguimiento del pago de servicios (luz, agua, telefonía, internet) desde que sale el recibo hasta que Tesorería lo paga:
alertas de vencimiento, generación automática de la conformidad, control de saldo de la orden de servicio y predicción del gasto de los próximos meses.

## Cómo abrirlo

Doble clic en **`index.html`** (Edge o Chrome). No requiere instalación.
Arranca con **datos simulados** (5 órdenes, historial desde 2024) para la demostración, incluida la orden real de ejemplo CJ-0444-2026 con los recibos de Nov-26 y Dic-26.
Para volver a los datos simulados: *Configuración → Restaurar datos simulados*.

> Lectura automática de PDFs y conexión a Supabase usan librerías por CDN (requieren internet). Sin internet, los recibos se registran a mano.

## Qué hace

| Necesidad | Dónde |
|---|---|
| Avisos de vencimiento del recibo **N días antes** (configurable, por defecto 5) | Panel de alertas · Configuración |
| Aviso de que **ya salió el nuevo recibo** para descargarlo (usa la "Próxima facturación" del recibo o el día habitual de emisión) | Panel → Próximos recibos a descargar |
| **Subir el recibo PDF**: lee N° de recibo, suministro, mes facturado, emisión, vencimiento, monto, consumo y próxima facturación | Botón *Subir recibo* |
| **Conformidad automática** con todos los recibos de la orden (pagados/pendientes), monto contratado, facturado, saldo y avance; lista para imprimir/guardar en PDF | Trámite → Expediente · Conformidades |
| Si el **saldo no cubre** o la **orden venció**: el recibo queda en *Requiere gestión* y el sistema propone monto adicional (PBS), ampliación o nueva orden | Trámite · Orden |
| **Firmas**: ≤ 1 UIT Ejecutivo de Logística; > 1 UIT también Gerente de Administración (UIT configurable) | Automático |
| **Seguimiento por etapa**: Conformidad → En firma → Firmada → Recepción (u Observado) → Contabilidad/SIGAF → Tesorería → Pagado. Hasta Recepción se identifica con N° de orden; desde Contabilidad con N° de recibo | Seguimiento (tablero) |
| Aviso de trámites **estancados** y de **observaciones** de Recepción | Panel de alertas |
| Aviso de **orden por vencer** (ampliación / PBS anual) y de **saldo que no alcanzará** | Panel de alertas |
| **Predicciones** de 1 a 24 meses (tendencia + estacionalidad sobre el historial del suministro), con rango probable, y recomendación: monto para el mes, hasta fin de orden, ampliación o PBS por 12 meses | Predicciones · Orden |
| Expediente con los **3 documentos** (recibo, conformidad, orden) y correo prellenado para firma/Recepción | Trámite |
| Recordatorios en **Outlook** aunque el sistema esté cerrado (.ics) y notificaciones de Windows con la página abierta | Calendario · Configuración |

## Logo

Se usa `assets/logo.png` si existe; si no, el logo provisional `assets/logo.svg`. Copia el logo oficial como **`assets/logo.png`**.

## Supabase (opcional, para compartir datos)

1. Crea un proyecto en Supabase.
2. En *SQL Editor* ejecuta [supabase/schema.sql](supabase/schema.sql) (tablas, vista, bucket `sia-documentos`).
3. En el sistema: *Configuración → Supabase*, pega la *Project URL* y la clave *anon* → **Conectar**. Si la base está vacía se suben los datos actuales.

> Las políticas del script son **solo para demostración** (acceso con la clave anon). Para producción: activar Supabase Auth y restringir a usuarios autenticados.

## Estructura

```
index.html          Página principal
css/styles.css      Estilos (incluye el formato de impresión de la conformidad)
js/util.js          Fechas, montos, utilidades
js/logic.js         Reglas: saldo, etapas, firmas, predicción, recomendaciones, alertas, .ics
js/data.js          Datos simulados
js/store.js         Guardado local (localStorage + IndexedDB para PDFs) y Supabase
js/pdfparse.js      Lectura de recibos y órdenes en PDF (pdf.js)
js/app.js           Interfaz
supabase/schema.sql Esquema para Supabase
```

## Limitaciones

- La lectura automática está ajustada al formato de Electro Ucayali y a la orden de servicio de PERUPETRO; para otros proveedores revisa/completa los campos (se marcan en verde los leídos).
- Sin Supabase, los datos quedan en el navegador del equipo donde se usa.
- No se conecta a SIGAF: el registro SIGAF y el pago se marcan a mano en el trámite.
