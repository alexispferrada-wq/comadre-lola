'use strict';
// Diseño único para todos los correos de La Comadre Lola (aviso a la administradora, confirmación al cliente, prueba),
// con los colores y el carácter de lacomadrelola.cl: fondo negro, turquesa y magenta, títulos en mayúsculas.
// Todo texto que viene de un formulario pasa por esc(): nadie puede meter HTML en un correo.
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const C = { fondo: '#000000', tarjeta: '#0c0c10', borde: '#26262e', turquesa: '#00fadd', magenta: '#e10e89', texto: '#ffffff', suave: '#a9b0bd' };
const TIT = "'Arial Black','Helvetica Neue',Arial,sans-serif";
const CUERPO = "Inter,'Helvetica Neue',Arial,sans-serif";

// filas: [[etiqueta, valor], ...] · boton: { texto, url } · aviso: texto corto al pie de la tarjeta · prueba: true agrega el cartel de PRUEBA
function plantilla({ asunto, titulo, intro, filas = [], boton = null, aviso = '', pie = '', prueba = false }) {
  const tabla = filas.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 4px;border-top:1px solid ${C.borde};">${filas.map(([k, v]) => `<tr><td style="padding:12px 0;border-bottom:1px solid ${C.borde};font:700 11px/1.3 ${CUERPO};letter-spacing:.12em;text-transform:uppercase;color:${C.turquesa};width:36%;vertical-align:top;">${esc(k)}</td><td style="padding:12px 0;border-bottom:1px solid ${C.borde};font:16px/1.5 ${CUERPO};color:${C.texto};vertical-align:top;">${esc(v)}</td></tr>`).join('')}</table>` : '';
  const btn = boton ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px auto 6px;"><tr><td style="background:${C.magenta};border-radius:4px;box-shadow:5px 5px 0 ${C.turquesa};"><a href="${esc(boton.url)}" style="display:inline-block;padding:15px 32px;font:800 15px ${CUERPO};color:#ffffff;text-decoration:none;letter-spacing:.06em;text-transform:uppercase;">${esc(boton.texto)}</a></td></tr></table>` : '';
  const cartel = prueba ? `<tr><td align="center" style="background:${C.turquesa};padding:11px 16px;font:800 13px ${CUERPO};letter-spacing:.1em;color:#000000;text-transform:uppercase;">Esto es una prueba · no es una reserva real</td></tr>` : '';
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>${esc(asunto)}</title></head>
<body style="margin:0;padding:0;background:${C.fondo};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.fondo};"><tr><td align="center" style="padding:28px 14px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${C.tarjeta};border:1px solid ${C.borde};border-radius:8px;overflow:hidden;">
    ${cartel}
    <tr><td align="center" style="padding:32px 28px 20px;border-bottom:4px solid ${C.magenta};">
      <div style="font:700 11px ${CUERPO};letter-spacing:.3em;color:${C.turquesa};text-transform:uppercase;">Restaurant · Bar · Eventos</div>
      <div style="font:900 32px/1.05 ${TIT};color:${C.texto};margin-top:10px;text-transform:uppercase;letter-spacing:.02em;">La Comadre <span style="color:${C.magenta};">Lola</span></div>
      <div style="font:12px ${CUERPO};color:${C.suave};margin-top:8px;">Quilicura</div>
    </td></tr>
    <tr><td style="padding:30px 30px 28px;">
      <h1 style="margin:0 0 12px;font:900 22px/1.25 ${TIT};color:${C.texto};text-transform:uppercase;">${esc(titulo)}</h1>
      <p style="margin:0;font:16px/1.65 ${CUERPO};color:${C.texto};">${intro}</p>
      ${tabla}${btn}
      ${aviso ? `<p style="margin:24px 0 0;font:14px/1.6 ${CUERPO};color:${C.suave};">${aviso}</p>` : ''}
    </td></tr>
    <tr><td align="center" style="padding:18px 28px 24px;border-top:1px solid ${C.borde};font:12px/1.7 ${CUERPO};color:${C.suave};">
      Manuel Antonio Matta 1269, Quilicura · A pasos del Metro Lo Cruzat (Línea 3)<br>
      <a href="https://instagram.com/lacomadrelola__" style="color:${C.turquesa};text-decoration:none;">@lacomadrelola__</a> · <a href="https://wa.me/56934619145" style="color:${C.turquesa};text-decoration:none;">WhatsApp +56 9 3461 9145</a>${pie ? `<br>${pie}` : ''}
    </td></tr>
  </table>
</td></tr></table></body></html>`;
}

// ── Los tres correos ───────────────────────────────────────────────────────────────────────────
const fechaHora = (r) => `${r.fecha} a las ${r.hora} hrs`;

function correoCliente(r, prueba = false) {
  return plantilla({
    prueba,
    asunto: 'Tu reserva en La Comadre Lola',
    titulo: `¡Gracias, ${r.nombre}! Recibimos tu reserva`,
    intro: 'Ya tenemos tu solicitud. Un integrante del equipo la revisará y te confirmará por WhatsApp o por correo.',
    filas: [['Fecha y hora', fechaHora(r)], ['Personas', r.personas], ...(r.mensaje ? [['Tu mensaje', r.mensaje]] : [])],
    aviso: 'Si necesitas cambiar o cancelar tu reserva, escríbenos por WhatsApp o a nuestro Instagram. Te esperamos.',
  });
}

function correoAdministradora(r, urlPanel, prueba = false) {
  return plantilla({
    prueba,
    asunto: 'Nueva reserva',
    titulo: 'Tienes una nueva reserva',
    intro: `${esc(r.nombre)} pidió una mesa${r.origen === 'whatsapp' ? ' por WhatsApp' : ' desde la página web'}. Revísala y confírmala desde el panel.`,
    filas: [['Nombre', r.nombre], ['Fecha y hora', fechaHora(r)], ['Personas', r.personas], ['Teléfono', r.telefono || 'No indicado'], ['Correo', r.email || 'No indicado'], ['Mensaje', r.mensaje || 'Sin mensaje']],
    boton: { texto: 'Abrir el panel', url: urlPanel },
    aviso: 'Si respondes a este correo, tu respuesta le llega a la persona que reservó (si dejó su correo).',
  });
}

function correoEstadoReserva(r, estado) {
  const confirmada = estado === 'confirmada';
  if (confirmada) {
    return plantilla({
      asunto: 'Reserva confirmada — La Comadre Lola',
      titulo: `¡Tu reserva está confirmada, ${r.nombre}!`,
      intro: `Te esperamos el <strong>${esc(fechaHora(r))}</strong> en <strong>Manuel Antonio Matta 1269, Quilicura</strong> (a pasos del Metro Lo Cruzat, Línea 3).`,
      filas: [['Nombre', r.nombre], ['Fecha y hora', fechaHora(r)], ['Personas', r.personas]],
      aviso: 'Si necesitas cambiar la hora o cancelar, escríbenos por WhatsApp al +56 9 3461 9145.',
    });
  }
  return plantilla({
    asunto: 'Actualización de tu reserva — La Comadre Lola',
    titulo: `Actualización sobre tu reserva, ${r.nombre}`,
    intro: `Lamentablemente no pudimos confirmar tu solicitud para el <strong>${esc(fechaHora(r))}</strong>. Escríbenos por WhatsApp y coordinamos otra fecha u horario.`,
    filas: [['Nombre', r.nombre], ['Fecha y hora', fechaHora(r)], ['Personas', r.personas]],
    aviso: 'Contacto directo por WhatsApp: +56 9 3461 9145.',
  });
}

function correoPrueba(destinos, remitente) {
  return plantilla({
    prueba: true,
    asunto: 'Prueba de correo',
    titulo: 'Los correos funcionan',
    intro: 'Este es un correo de prueba enviado desde el sitio de La Comadre Lola. Si lo estás leyendo, las reservas y avisos ya pueden salir.',
    filas: [['Enviado a', destinos], ['Remitente', remitente], ['Fecha', new Date().toLocaleString('es-CL', { timeZone: 'America/Santiago' })]],
  });
}

module.exports = { esc, plantilla, correoCliente, correoAdministradora, correoEstadoReserva, correoPrueba };
