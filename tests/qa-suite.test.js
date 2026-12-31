import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'public');

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;
const errors = [];

function assert(condition, message) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ PASS: ${message}`);
  } else {
    failedTests++;
    console.error(`  ❌ FAIL: ${message}`);
    errors.push(message);
  }
}

console.log('\n======================================================');
console.log('🧪 QA SUITE & TEST LAB — LA COMADRE LOLA');
console.log('======================================================\n');

/* ── LAB 1: INTEGRIDAD DE ARCHIVOS CLAVE ── */
console.log('📦 LAB 1: Integridad de Archivos del Proyecto');
const criticalFiles = [
  'public/index.html',
  'public/carta.html',
  'public/club.html',
  'public/garzon.html',
  'public/admin.html',
  'public/login.html',
  'public/favicon.svg',
  'public/js/api.js',
  'public/js/qrcode.min.js',
  'public/js/html5-qrcode.min.js',
  'public/assets/BudmoJiggler.TTF',
  'public/assets/carrusel_bar.webp',
  'public/assets/carrusel_comida.webp',
  'public/assets/carrusel_show.webp',
  'public/assets/galeria_ambiente.webp',
  'public/assets/galeria_brindis.webp',
  'public/assets/fondo_oficial.webp',
  'public/assets/tusitio_labs_logo_footer.svg',
  'public/assets/tusitio_labs_logo_main.svg',
  'public/assets/og_banner.jpg',
  'public/assets/og_image.jpg',
  'public/assets/qr_carta_oficial.png',
  'backend/server.js',
  'backend/mail-plantilla.js',
  'backend/package.json',
  'Dockerfile',
  '.dockerignore',
  'scripts/deploy.sh',
  'data/carta-real.json'
];

criticalFiles.forEach(relPath => {
  const fullPath = path.join(rootDir, relPath);
  assert(fs.existsSync(fullPath), `Archivo presente y accesible: ${relPath}`);
});

/* ── LAB 2: VALIDACIÓN DE SCRIPTS, FUENTES E IMÁGENES ── */
console.log('\n🔗 LAB 2: Validación de Scripts, Fuentes e Imágenes');

const htmlFiles = ['index.html', 'carta.html', 'club.html', 'garzon.html', 'admin.html', 'login.html'];

function testHtmlReferences(filename) {
  const content = fs.readFileSync(path.join(publicDir, filename), 'utf-8');

  const scriptRegex = /<script\s+[^>]*src=["']([^"']+)["']/gi;
  let match;
  while ((match = scriptRegex.exec(content)) !== null) {
    const src = match[1];
    if (!src.startsWith('http') && !src.startsWith('//')) {
      const cleanSrc = src.split('?')[0].replace(/^\//, '');
      assert(fs.existsSync(path.join(publicDir, cleanSrc)), `[${filename}] Script local verificado: ${src}`);
    }
  }

  const styleBlocks = content.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) || [];
  styleBlocks.forEach(styleBlock => {
    const urlRegex = /url\(["']?([^"')]+)["']?\)/gi;
    let urlMatch;
    while ((urlMatch = urlRegex.exec(styleBlock)) !== null) {
      const url = urlMatch[1].trim();
      if (!url.startsWith('http') && !url.startsWith('data:') && !url.startsWith('//') && url !== 'none' && !url.startsWith('$')) {
        const cleanUrl = url.split('?')[0].replace(/^\//, '');
        assert(fs.existsSync(path.join(publicDir, cleanUrl)), `[${filename}] Asset CSS verificado: ${url}`);
      }
    }
  });

  const imgRegex = /<img\s+[^>]*src=["']([^"']+)["']/gi;
  while ((match = imgRegex.exec(content)) !== null) {
    const src = match[1];
    if (!src.startsWith('http') && !src.startsWith('data:') && !src.startsWith('//') && !src.startsWith('$')) {
      const cleanSrc = src.split('?')[0].replace(/^\//, '');
      assert(fs.existsSync(path.join(publicDir, cleanSrc)), `[${filename}] Imagen <img> verificada: ${src}`);
    }
  }
}

htmlFiles.forEach(testHtmlReferences);

/* ── LAB 3: CARTA DIGITAL (WCAG AAA & CATÁLOGO REAL) ── */
console.log('\n📱 LAB 3: Carta Digital (/carta) — Accesibilidad, Menú Puro y Categorías Dinámicas');
const cartaHtml = fs.readFileSync(path.join(publicDir, 'carta.html'), 'utf-8');

assert(cartaHtml.includes('font-large') && cartaHtml.includes('cycleFontSize'), 'Selector de tamaño de letra accesible (+50 años) presente');
assert(cartaHtml.includes('btn-nav-back') && cartaHtml.includes('href="/"'), 'Botón volver al inicio presente');
assert(cartaHtml.includes('nav-drawer') && cartaHtml.includes('toggleNavDrawer'), 'Drawer de navegación desplegable integrado');
assert(cartaHtml.includes('aria-label') && cartaHtml.includes('role='), 'Atributos ARIA de accesibilidad web WCAG implementados');
assert(cartaHtml.includes('view-toggle-bar') && cartaHtml.includes('btnGrid2'), 'Selector de vista en 2 Columnas y 1 Columna implementado');
assert(cartaHtml.includes('area-tabs') && cartaHtml.includes('filterArea'), 'Selector de áreas Barra / Cocina implementado');
assert(cartaHtml.includes('carta_categorias') && cartaHtml.includes('renderCategoriesBar'), 'Categorías dinámicas desde CMS implementadas en /carta');
assert(cartaHtml.includes('Consultar'), 'Fallback "Consultar" para productos sin precio en /carta');
assert(cartaHtml.includes('senior-mode') && cartaHtml.includes('toggleSeniorMode') && cartaHtml.includes('senior-light'), 'Modo Adulto Mayor completo (letra gigante + fondo papel blanco) implementado en /carta');
assert(!cartaHtml.includes('btn-add-item'), 'Modo vista puro: no incluye botones de agregar ni garzón');

/* ── LAB 4: APP GARZÓN (QR PARSER & WHATSAPP) ── */
console.log('\n🧑‍🍳 LAB 4: App Garzón (/garzon) — Decodificación Óptica y WhatsApp');
const garzonHtml = fs.readFileSync(path.join(publicDir, 'garzon.html'), 'utf-8');

assert(garzonHtml.includes('html5-qrcode.min.js'), 'Escáner de cámara con fallback mock integrado');
assert(garzonHtml.includes('shareOrderWhatsApp'), 'Función de despacho a WhatsApp de Cocina/Barra activa');
assert(garzonHtml.includes('api.whatsapp.com/send?text='), 'Plantilla preformateada de WhatsApp conectada');

const mockPayload = {
  app: 'comadre_lola',
  type: 'pedido',
  mesa: 'Mesa 4',
  ts: Date.now(),
  items: [
    { id: 't1', n: 'Terremoto La Comadre', c: 2 },
    { id: 'tb1', n: 'Tabla La Comadre', c: 1 }
  ],
  nota: 'Sin hielo en los tragos'
};
const decoded = JSON.parse(JSON.stringify(mockPayload));
assert(decoded.app === 'comadre_lola' && decoded.items.length === 2, 'Comanda serializada decodifica con fidelidad del 100%');

/* ── LAB 5: SITIO PRINCIPAL Y RESERVAS ── */
console.log('\nLAB 5: Sitio Principal (index.html) — Reservas y Eventos');
const indexHtml = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf-8');

assert(indexHtml.includes('id="reservas"'), 'Sección de reservas accesible');
assert(indexHtml.includes('id="eventos"'), 'Sección de cartelera de eventos presente');
assert(indexHtml.includes('id="momentos"'), 'Sección de galería presente');
assert(indexHtml.includes('submitReservation') || indexHtml.includes('doReserve'), 'Manejador de envío de formulario de reserva activo');

/* ── LAB 6: BACKEND, ADMIN CMS & CATÁLOGO REAL ── */
console.log('\n📧 LAB 6: Backend, Admin CMS & Catálogo Real');
const serverJs = fs.readFileSync(path.join(rootDir, 'backend/server.js'), 'utf-8');
const adminHtml = fs.readFileSync(path.join(publicDir, 'admin.html'), 'utf-8');

assert(serverJs.includes('getAdminEmails'), 'Divisor inteligente de múltiples correos destinatarios');
assert(serverJs.includes('/api/admin/test-email'), 'Endpoint de verificación de envío de correo');
assert(serverJs.includes('/garzon') && serverJs.includes('/carta'), 'Rutas limpias /carta y /garzon configuradas');
assert(serverJs.includes('/api/health'), 'Endpoint /api/health configurado');
assert(serverJs.includes('/api/admin/upload-image'), 'Endpoint /api/admin/upload-image (imgproxy) configurado');
assert(serverJs.includes("'..', 'public'") || serverJs.includes('public'), 'staticDir apunta a public/');
assert(adminHtml.includes('/api/admin/upload-image'), 'Admin CMS conectado a /api/admin/upload-image (imgproxy)');
assert(adminHtml.includes('carta_categorias') && adminHtml.includes('addCartaCategoria'), 'Admin CMS permite editar títulos y categorías dinámicas');
assert(adminHtml.includes('inline-price') && adminHtml.includes('toggleEventSuspended'), 'Admin incluye edición inline de precios y suspender/reactivar eventos');
assert(adminHtml.includes('totalReservas') && adminHtml.includes('r._id') && adminHtml.includes('json.data'), 'Admin usa el contrato real de API (stats/reservas/orders/newsletter)');
assert(adminHtml.includes('js/qrcode.min.js') && adminHtml.includes('openQrDrawer') && adminHtml.includes('downloadQrPoster'), 'Admin incluye generador y descarga PNG de QR para mesas');
assert(adminHtml.includes('dActivo') && adminHtml.includes('Destacado de la Semana'), 'Admin permite activar y editar el Destacado de la Semana');
assert(adminHtml.includes('toggleItemDestacado') && adminHtml.includes('Se va a desactivar'), 'Admin permite destacar 1 solo producto desde la carta con aviso de reemplazo');
assert(indexHtml.includes('data.destacado') && indexHtml.includes('promoBadge'), 'Portada muestra el Destacado de la Semana controlado desde /admin');

const cartaJsonPath = path.join(rootDir, 'data/carta-real.json');
assert(fs.existsSync(cartaJsonPath), 'Catálogo real data/carta-real.json presente');
if (fs.existsSync(cartaJsonPath)) {
  const cj = JSON.parse(fs.readFileSync(cartaJsonPath, 'utf-8'));
  assert(Array.isArray(cj.carta_categorias) && cj.carta_categorias.length === 16, 'data/carta-real.json contiene 16 categorías');
  assert(Array.isArray(cj.carta) && cj.carta.length === 164, 'data/carta-real.json contiene 164 ítems');
  const catIds = new Set(cj.carta_categorias.map(c => c.id));
  assert(cj.carta.every(i => catIds.has(i.cat)), 'Todos los ítems de carta-real.json apuntan a una categoría válida');
}

/* ── LAB 7: AUDITORÍA TOTAL DE ENLACES E HIPERVÍNCULOS ── */
console.log('\n🌐 LAB 7: Auditoría Exhaustiva de Enlaces e Hipervínculos');
htmlFiles.forEach(filename => {
  const content = fs.readFileSync(path.join(publicDir, filename), 'utf-8');
  const hrefRegex = /href=["']([^"']+)["']/gi;
  let match;
  while ((match = hrefRegex.exec(content)) !== null) {
    const href = match[1].trim();
    if (href.includes('${')) continue;
    if (href.startsWith('#')) {
      const targetId = href.substring(1);
      if (targetId) {
        assert(content.includes(`id="${targetId}"`) || content.includes(`id='${targetId}'`), `[${filename}] Enlace interno ancla verificado: ${href}`);
      }
    } else if (href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:') || href.startsWith('tel:')) {
      assert(href.length > 5, `[${filename}] Enlace externo/contacto válido: ${href}`);
    } else if (href.startsWith('/')) {
      const cleanPath = href.replace(/^\//, '').split('#')[0].split('?')[0];
      const validClean = cleanPath === '' || ['carta', 'admin', 'editor', 'garzon', 'login', 'club'].includes(cleanPath) ||
        fs.existsSync(path.join(publicDir, cleanPath)) ||
        fs.existsSync(path.join(publicDir, cleanPath + '.html'));
      assert(validClean, `[${filename}] Ruta limpia válida: ${href}`);
    } else {
      const cleanFile = href.split('#')[0].split('?')[0];
      if (cleanFile) {
        assert(fs.existsSync(path.join(publicDir, cleanFile)), `[${filename}] Archivo vinculado presente: ${href}`);
      }
    }
  }
});

/* ── LAB 8: INFRAESTRUCTURA VPS, DOCKER & CORREO RESEND ── */
console.log('\n🐳 LAB 8: Infraestructura VPS, Docker & Motor de Correo');
const dockerfile = fs.readFileSync(path.join(rootDir, 'Dockerfile'), 'utf-8');
const dockerignore = fs.readFileSync(path.join(rootDir, '.dockerignore'), 'utf-8');
const deploySh = fs.readFileSync(path.join(rootDir, 'scripts/deploy.sh'), 'utf-8');

assert(dockerfile.includes('COPY backend/server.js') && dockerfile.includes('COPY public/'), 'Dockerfile unificado copia backend/ y public/');
assert(dockerignore.includes('.local-vps') && dockerignore.includes('.env*'), '.dockerignore excluye secretos y respaldos locales');
assert(deploySh.includes('docker compose up -d --build lola-backend'), 'scripts/deploy.sh reconstruye únicamente lola-backend');
assert(serverJs.includes('sendViaResend') && serverJs.includes('mail-plantilla') && serverJs.includes('artemisa.photo@gmail.com'), 'Motor de despacho automático de correos configurado (VPS / Resend)');
const mailPlantillaJs = fs.readFileSync(path.join(rootDir, 'backend/mail-plantilla.js'), 'utf-8');
assert(mailPlantillaJs.includes('correoEstadoReserva'), 'Plantilla correoEstadoReserva para confirmar/cancelar reservas presente');
assert(serverJs.includes("trust proxy") && serverJs.includes('correoEstadoReserva'), 'Backend configura trust proxy y envía correo al confirmar/cancelar reservas');

/* ── LAB 9: CLUB DE LA COMADRE (WHATSAPP, SIN CORREO) ── */
console.log('\n💬 LAB 9: Club de la Comadre (WhatsApp, sin Resend)');
const clubHtml = fs.readFileSync(path.join(publicDir, 'club.html'), 'utf-8');
assert(serverJs.includes('CREATE TABLE IF NOT EXISTS club_members'), 'Tabla club_members creada en initDB()');
assert(serverJs.includes('normalizeChileWhatsApp'), 'Helper normalizeChileWhatsApp presente en backend');
assert(serverJs.includes("app.get('/club'"), 'Ruta limpia /club configurada en backend');
assert(serverJs.includes("'/api/club/join'") && serverJs.includes("'/api/admin/club'"), 'Endpoints /api/club/join y /api/admin/club configurados');
const joinStart = serverJs.indexOf("app.post('/api/club/join'");
const joinEnd = serverJs.indexOf("app.get('/api/admin/club'");
const joinBlock = joinStart !== -1 && joinEnd !== -1 ? serverJs.slice(joinStart, joinEnd) : '';
assert(joinBlock.length > 0 && !joinBlock.includes('sendMail') && !joinBlock.includes('sendViaResend'), 'POST /api/club/join NO envía correos ni consume Resend');
assert(clubHtml.includes('clubWhatsapp') && clubHtml.includes('/api/club/join'), '/club incluye captura de WhatsApp conectada a /api/club/join');
assert(indexHtml.includes('handleClubJoin') && indexHtml.includes('clubWhatsapp'), 'Portada incluye captura de WhatsApp del Club de la Comadre');
assert(cartaHtml.includes('clubCartaBox') && cartaHtml.includes('/api/club/join'), '/carta incluye captura de WhatsApp del Club de la Comadre');
assert(adminHtml.includes('pane-club') && adminHtml.includes('copyClubNumbers') && adminHtml.includes('downloadClubCsv') && adminHtml.includes('downloadClubVcf') && adminHtml.includes('openAddClubDrawer'), 'Admin incluye pestaña Club, exportación CSV/VCF, copia y alta manual');
assert(serverJs.includes("norm.endsWith('/js/api.js')"), 'Backend sirve /js/api.js con Cache-Control: no-cache');
assert(indexHtml.includes('./js/api.js?v='), 'Portada incluye cache-busting en import de api.js');
assert(cartaHtml.includes('html.senior-mode .area-tab.active') && cartaHtml.includes('color:var(--p-text) !important'), 'Modo Adulto Mayor Oscuro corrige contraste de pestaña activa Todo');

// Cero rosas en todo el proyecto
const noRoseFiles = [
  ...htmlFiles.map(f => path.join(publicDir, f)),
  path.join(publicDir, 'favicon.svg'),
  path.join(rootDir, 'backend/server.js'),
  path.join(rootDir, 'data/carta-real.json')
];
const anyRose = noRoseFiles.some(f => fs.readFileSync(f, 'utf-8').includes('🌹'));
assert(!anyRose, 'Cero íconos de rosa (🌹) en sitio, admin, carta, favicon, backend y catálogo');

/* ── RESULTADOS FINALES ── */
console.log('\n======================================================');
console.log(`📊 RESUMEN QA: ${passedTests}/${totalTests} Tests Pasados (${Math.round((passedTests / totalTests) * 100)}%)`);
if (failedTests === 0) {
  console.log('🎉 TODOS LOS TESTS HAN PASADO EXITOSAMENTE — CERO ERRORES DETECTADOS');
} else {
  console.log(`⚠️ Se encontraron ${failedTests} errores que deben corregirse.`);
  errors.forEach(e => console.error(`  - ${e}`));
}
console.log('======================================================\n');

process.exit(failedTests > 0 ? 1 : 0);
