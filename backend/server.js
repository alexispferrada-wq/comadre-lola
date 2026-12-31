require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const M = require('./mail-plantilla');
const express    = require('express');
const cors       = require('cors');
const { Pool }   = require('pg');
const nodemailer = require('nodemailer');
const path       = require('path');
const jwt        = require('jsonwebtoken');
const helmet     = require('helmet');
const rateLimit  = require('express-rate-limit');

const app  = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3001;

/* ── WhatsApp (Evolution API) — aviso al cliente cuando Maite confirma una
   reserva desde el panel. Mismo patrón que sendWhatsApp() en bot/server.js,
   duplicado acá porque son procesos Node separados sin código compartido. ── */
const EVO_URL = process.env.EVO_URL || 'http://evolution-api:8080';
const EVO_KEY = process.env.EVOLUTION_API_KEY || '';
const EVO_INSTANCE = process.env.EVOLUTION_INSTANCE || 'lacomdrelola';
async function sendWhatsAppLola(phone, text) {
  if (process.env.EVO_ENABLED !== 'true' || !phone || !EVO_KEY) return false;
  // Número de pruebas del proyecto: no existe en WhatsApp (Evolution da 400).
  if (String(phone) === (process.env.TEST_PHONE || '10000000000')) { console.log('sendWhatsAppLola: [test] envío omitido'); return true; }
  try {
    const r = await fetch(`${EVO_URL}/message/sendText/${EVO_INSTANCE}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: EVO_KEY },
      body: JSON.stringify({ number: phone, text }),
    });
    console.log('sendWhatsAppLola:', phone, r.status);
    return r.ok;
  } catch (e) { console.error('sendWhatsAppLola:', e.message); return false; }
}
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_cambiar';
if (JWT_SECRET === 'dev_secret_cambiar' && process.env.NODE_ENV === 'production') {
  console.error('⛔ JWT_SECRET no configurado para producción. Deteniéndose.');
  process.exit(1);
}

/* ── CORS (debe ir PRIMERO para que OPTIONS preflight funcione) ── */
const allowedOrigins = [
  process.env.FRONTEND_URL,
  'https://lacomadrelola.cl',
  'https://www.lacomadrelola.cl',
  'https://api.lacomadrelola.cl', // /admin y /garzon se sirven desde este mismo dominio
  'http://lacomadrelola.cl',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3001',
  'http://localhost:5500',
  'http://127.0.0.1:5500',
  'null',
];
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(new Error('CORS no permitido: ' + origin));
  },
  credentials: true,
}));
app.use(express.json({ limit: '20mb' }));

/* ── SECURITY HEADERS ── */
app.use(helmet({ contentSecurityPolicy: false }));

/* ── RATE LIMITING ── */
const generalLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 200, standardHeaders: true, legacyHeaders: false });
const authLimiter    = rateLimit({ windowMs: 15 * 60 * 1000, max: 20,  standardHeaders: true, legacyHeaders: false, message: { error: 'Demasiados intentos. Intenta en 15 minutos.' } });
const uploadLimiter  = rateLimit({ windowMs: 60 * 1000,      max: 30,  standardHeaders: true, legacyHeaders: false });
const clubLimiter    = rateLimit({ windowMs: 15 * 60 * 1000, max: 15,  standardHeaders: true, legacyHeaders: false, message: { ok: false, error: 'Demasiados intentos, espera unos minutos.' } });

// Solo aplicar límite general en producción para evitar bloqueos durante el desarrollo local
if (process.env.NODE_ENV === 'production') {
  app.use(generalLimiter);
}

/* ── STATIC FILES ── */
const staticDir = process.env.STATIC_DIR || path.join(__dirname, '..', 'public');
console.log('📁 Estaticos desde:', staticDir);
// El código del servidor no se publica: server.js y package*.json viven en la misma carpeta que las páginas
app.get(['/server.js', '/mail-plantilla.js', '/package.json', '/package-lock.json'], (_req, res) => res.status(404).end());
// Buscadores: robots y mapa del sitio
app.get('/robots.txt', (_req, res) => res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /login\nDisallow: /garzon\nDisallow: /api/\nSitemap: https://lacomadrelola.cl/sitemap.xml\n'));
app.get('/sitemap.xml', (_req, res) => res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://lacomadrelola.cl/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n  <url><loc>https://lacomadrelola.cl/carta</loc><changefreq>monthly</changefreq><priority>0.8</priority></url>\n  <url><loc>https://lacomadrelola.cl/club</loc><changefreq>monthly</changefreq><priority>0.8</priority></url>\n</urlset>\n'));
app.use(express.static(staticDir, {
  setHeaders(res, filePath) {
    const norm = filePath.replace(/\\/g, '/');
    if (norm.endsWith('.html') || norm.endsWith('/js/api.js')) {
      res.setHeader('Cache-Control', 'no-cache');
    } else if (norm.includes('/assets/') || norm.includes('/js/')) {
      res.setHeader('Cache-Control', 'public, max-age=604800');
    }
  },
}));

/* ── ALMACENAMIENTO LOCAL + IMGPROXY ── */
const IMG_PUBLIC_BASE = process.env.IMG_BASE_URL || 'https://img.lacomadrelola.cl';

function sanitizeFolderPart(value, fallback) {
  return String(value || fallback)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || fallback;
}

/* ── POSTGRESQL (Neon) ── */
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function initDB() {
  try {
    const client = await pool.connect();
    console.log('✅ PostgreSQL (Neon) conectado');

    await client.query(`
      CREATE TABLE IF NOT EXISTS reservations (
        id SERIAL PRIMARY KEY,
        nombre VARCHAR(255) NOT NULL,
        email VARCHAR(255),
        telefono VARCHAR(50),
        fecha VARCHAR(50) NOT NULL,
        hora VARCHAR(20) NOT NULL,
        personas INTEGER NOT NULL,
        mensaje TEXT,
        estado VARCHAR(20) DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'confirmada', 'cancelada')),
        origen VARCHAR(20) DEFAULT 'web',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      -- 2026-09-22: el email era NOT NULL, pero las reservas que llegan por el
      -- bot de WhatsApp casi nunca traen correo -- el telefono es el dato real.
      ALTER TABLE reservations ALTER COLUMN email DROP NOT NULL;
      ALTER TABLE reservations ADD COLUMN IF NOT EXISTS origen VARCHAR(20) DEFAULT 'web';

      CREATE TABLE IF NOT EXISTS newsletter (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS site_content (
        id SERIAL PRIMARY KEY,
        key VARCHAR(100) NOT NULL UNIQUE,
        data JSONB NOT NULL DEFAULT '{}',
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS orders (
        id SERIAL PRIMARY KEY,
        mesa VARCHAR(50) NOT NULL,
        cliente VARCHAR(255),
        items JSONB NOT NULL DEFAULT '[]',
        total INTEGER NOT NULL DEFAULT 0,
        nota TEXT,
        estado VARCHAR(30) DEFAULT 'recibido',
        garzon VARCHAR(100),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS club_members (
        id SERIAL PRIMARY KEY,
        nombre VARCHAR(120) DEFAULT '',
        whatsapp VARCHAR(30) NOT NULL UNIQUE,
        cumpleanos VARCHAR(10) DEFAULT '',
        origen VARCHAR(30) DEFAULT 'web',
        nota TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    console.log('✅ Tablas verificadas e inicializadas en PostgreSQL');
    client.release();
  } catch (err) {
    console.error('❌ PostgreSQL init error:', err.message);
  }
}
initDB();

/* ── MAILER (Soporte Gmail para 3+ correos receptores) ── */
let transporter = null;
if (process.env.EMAIL_USER && !process.env.EMAIL_USER.startsWith('PENDIENTE')) {
  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
  });
  console.log('📧 Mailer Gmail activo:', process.env.EMAIL_USER);
} else {
  console.log(process.env.RESEND_API_KEY ? '📧 Correo: salen por Resend (sin cuenta SMTP del negocio)' : '⚠️  Email no configurado (falta EMAIL_USER / EMAIL_PASS)');
}

function getAdminEmails() {
  const raw = process.env.ADMIN_EMAIL || 'artemisa.photo@gmail.com';
  const emails = raw.split(',').map(e => e.trim()).filter(Boolean);
  return emails.length ? emails : ['artemisa.photo@gmail.com'];
}

// Sin cuenta SMTP del negocio, los correos salen por Resend (RESEND_API_KEY + LOLA_MAIL_FROM). Las respuestas de los clientes llegan a ADMIN_EMAIL.
async function sendViaResend(opts) {
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.LOLA_MAIL_FROM || 'La Comadre Lola <reservas@redisa.cl>', to: String(opts.to).split(',').map((x) => x.trim()).filter(Boolean), reply_to: opts.replyTo || getAdminEmails()[0], subject: opts.subject, html: opts.html, text: opts.text }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw new Error(`Resend respondió ${r.status}: ${(await r.text()).slice(0, 160)}`);
    console.log('📧 Correo enviado por Resend:', opts.subject, '->', opts.to);
    return { ok: true };
  } catch (err) {
    console.error('❌ Email error (Resend):', err.message);
    return { ok: false, error: err.message };
  }
}

async function sendMail(opts) {
  if (!transporter) return process.env.RESEND_API_KEY ? sendViaResend(opts) : false;
  try {
    const info = await transporter.sendMail(opts);
    console.log('📧 Correo enviado con éxito:', opts.subject, '->', opts.to);
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    console.error('❌ Email error:', err.message);
    return { ok: false, error: err.message };
  }
}

/* ── AUTH MIDDLEWARE ── */
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token  = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ ok: false, error: 'No autenticado' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ ok: false, error: 'Token invalido o expirado' });
  }
}

/* ══════════════════════════════════════════
   RUTAS PAGINAS LIMPIAS
══════════════════════════════════════════ */
app.get('/login',  (_req, res) => res.sendFile('login.html',      { root: staticDir }));
app.get('/admin',  (_req, res) => res.sendFile('admin.html',      { root: staticDir }));
app.get('/editor', (_req, res) => res.redirect('/admin?tab=cms'));
app.get('/garzon', (_req, res) => res.sendFile('garzon.html',     { root: staticDir }));
app.get('/carta',  (_req, res) => res.sendFile('carta.html',      { root: staticDir }));
app.get('/club',   (_req, res) => res.sendFile('club.html',       { root: staticDir }));
app.get('/guia',   (_req, res) => res.redirect('/admin'));
app.get('/manual', (_req, res) => res.redirect('/admin'));

/* ══════════════════════════════════════════
   API AUTH
══════════════════════════════════════════ */

/* POST /api/auth/login */
app.post('/api/auth/login', authLimiter, (req, res) => {
  const { usuario, password } = req.body;
  if (
    usuario  === (process.env.ADMIN_USER || 'admin') &&
    process.env.ADMIN_PASS && password === process.env.ADMIN_PASS
  ) {
    const token = jwt.sign({ usuario, role: 'admin' }, JWT_SECRET, { expiresIn: '8h' });
    return res.json({ ok: true, token, usuario });
  }
  res.status(401).json({ ok: false, error: 'Usuario o contrasena incorrectos' });
});

/* GET /api/auth/me */
app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ ok: true, user: req.user });
});

/* ══════════════════════════════════════════
   API ADMIN (protegidas)
══════════════════════════════════════════ */

/* GET /api/admin/stats */
app.get('/api/admin/stats', requireAuth, async (_req, res) => {
  try {
    const [totalRes, pendRes, nlRes, totalOrd, pendOrd, clubRes] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM reservations'),
      pool.query("SELECT COUNT(*) FROM reservations WHERE estado = 'pendiente'"),
      pool.query('SELECT COUNT(*) FROM newsletter'),
      pool.query('SELECT COUNT(*) FROM orders'),
      pool.query("SELECT COUNT(*) FROM orders WHERE estado = 'recibido' OR estado = 'en_cocina'"),
      pool.query('SELECT COUNT(*) FROM club_members'),
    ]);
    res.json({
      ok: true,
      totalReservas: parseInt(totalRes.rows[0].count),
      pendientes: parseInt(pendRes.rows[0].count),
      newsletter: parseInt(nlRes.rows[0].count),
      totalOrders: parseInt(totalOrd.rows[0].count),
      ordersPendientes: parseInt(pendOrd.rows[0].count),
      clubMembers: parseInt(clubRes.rows[0].count),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* GET /api/admin/reservations */
app.get('/api/admin/reservations', requireAuth, async (req, res) => {
  try {
    const page  = parseInt(req.query.page  || '1');
    const limit = parseInt(req.query.limit || '20');
    const offset = (page - 1) * limit;

    const [docsRes, countRes] = await Promise.all([
      pool.query(
        'SELECT * FROM reservations ORDER BY created_at DESC LIMIT $1 OFFSET $2',
        [limit, offset]
      ),
      pool.query('SELECT COUNT(*) FROM reservations'),
    ]);

    const total = parseInt(countRes.rows[0].count);

    const data = docsRes.rows.map(row => ({
      _id: row.id,
      nombre: row.nombre,
      email: row.email,
      telefono: row.telefono,
      fecha: row.fecha,
      hora: row.hora,
      personas: row.personas,
      mensaje: row.mensaje,
      estado: row.estado,
      createdAt: row.created_at,
    }));

    res.json({ ok: true, data, total, page, pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* PATCH /api/admin/reservations/:id */
app.patch('/api/admin/reservations/:id', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      'UPDATE reservations SET estado = $1 WHERE id = $2 RETURNING *',
      [req.body.estado, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Reserva no encontrada' });
    }
    const row = result.rows[0];
    let mailRes = null;
    if (row.estado === 'confirmada' || row.estado === 'cancelada') {
      if (row.email) {
        mailRes = await sendMail({
          from: `"La Comadre Lola" <${process.env.EMAIL_USER}>`,
          to: row.email,
          replyTo: getAdminEmails()[0],
          subject: row.estado === 'confirmada'
            ? 'Reserva confirmada — La Comadre Lola'
            : 'Actualización de tu reserva — La Comadre Lola',
          html: M.correoEstadoReserva(row, row.estado),
        });
      }
      if (row.telefono) {
        const msg = row.estado === 'confirmada'
          ? `¡Hola ${row.nombre}! Tu reserva para el *${row.fecha} a las ${row.hora} hrs* (${row.personas} personas) quedó *confirmada* ✅ Te esperamos en Manuel Antonio Matta 1269, Quilicura.`
          : `Hola ${row.nombre}, tu reserva para el ${row.fecha} a las ${row.hora} hrs lamentablemente no la podemos confirmar. Escríbenos por acá si quieres coordinar otra fecha/horario.`;
        await sendWhatsAppLola(row.telefono, msg);
      }
    }
    res.json({
      ok: true,
      emailSent: Boolean(mailRes && mailRes.ok),
      data: {
        _id: row.id,
        nombre: row.nombre,
        email: row.email,
        telefono: row.telefono,
        fecha: row.fecha,
        hora: row.hora,
        personas: row.personas,
        mensaje: row.mensaje,
        estado: row.estado,
        createdAt: row.created_at,
      },
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* DELETE /api/admin/reservations/:id */
app.delete('/api/admin/reservations/:id', requireAuth, async (req, res) => {
  try {
    await pool.query('DELETE FROM reservations WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* ══════════════════════════════════════════
   API PEDIDOS / COMANDAS ADMIN
══════════════════════════════════════════ */

/* GET /api/admin/orders */
app.get('/api/admin/orders', requireAuth, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit || '50');
    const estado = req.query.estado;
    let query = 'SELECT * FROM orders';
    const params = [];
    if (estado && estado !== 'todos') {
      query += ' WHERE estado = $1';
      params.push(estado);
      query += ' ORDER BY created_at DESC LIMIT $' + (params.length + 1);
      params.push(limit);
    } else {
      query += ' ORDER BY created_at DESC LIMIT $1';
      params.push(limit);
    }

    const result = await pool.query(query, params);
    const data = result.rows.map(row => ({
      _id: row.id,
      mesa: row.mesa,
      cliente: row.cliente,
      items: typeof row.items === 'string' ? JSON.parse(row.items) : row.items,
      total: row.total,
      nota: row.nota,
      estado: row.estado,
      garzon: row.garzon,
      createdAt: row.created_at,
    }));
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* PATCH /api/admin/orders/:id */
app.patch('/api/admin/orders/:id', requireAuth, async (req, res) => {
  try {
    const { estado } = req.body;
    const result = await pool.query(
      'UPDATE orders SET estado = $1 WHERE id = $2 RETURNING *',
      [estado, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ ok: false, error: 'Pedido no encontrado' });
    }
    const row = result.rows[0];
    res.json({
      ok: true,
      data: {
        _id: row.id,
        mesa: row.mesa,
        cliente: row.cliente,
        items: typeof row.items === 'string' ? JSON.parse(row.items) : row.items,
        total: row.total,
        nota: row.nota,
        estado: row.estado,
        garzon: row.garzon,
        createdAt: row.created_at,
      },
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* DELETE /api/admin/orders/:id */
app.delete('/api/admin/orders/:id', requireAuth, async (req, res) => {
  try {
    await pool.query('DELETE FROM orders WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* POST /api/admin/test-email */
app.post('/api/admin/test-email', requireAuth, async (_req, res) => {
  try {
    const adminEmails = getAdminEmails();
    if (!adminEmails.length) {
      return res.status(400).json({ ok: false, error: 'No hay correos administradores configurados (ADMIN_EMAIL o EMAIL_USER vacío).' });
    }
    if (!transporter && !process.env.RESEND_API_KEY) {
      return res.status(400).json({ ok: false, error: 'Servicio de email no configurado. Verifica EMAIL_USER y EMAIL_PASS, o RESEND_API_KEY.' });
    }

    const testDestinations = adminEmails.join(', ');
    const result = await sendMail({
      from: `"La Comadre Lola" <${process.env.EMAIL_USER}>`,
      to: testDestinations,
      subject: 'Prueba de correo — La Comadre Lola',
      html: M.correoPrueba(testDestinations, process.env.EMAIL_USER || process.env.LOLA_MAIL_FROM || 'La Comadre Lola'),
    });

    if (result && result.ok) {
      res.json({ ok: true, message: `Correo de prueba enviado correctamente a: ${testDestinations}` });
    } else {
      res.status(500).json({ ok: false, error: result ? result.error : 'Error al enviar correo' });
    }
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* GET /api/admin/newsletter */
app.get('/api/admin/newsletter', requireAuth, async (_req, res) => {
  try {
    const result = await pool.query('SELECT * FROM newsletter ORDER BY created_at DESC');
    const data = result.rows.map(row => ({
      _id: row.id,
      email: row.email,
      createdAt: row.created_at,
    }));
    res.json({ ok: true, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* POST /api/admin/upload-image */
app.post('/api/admin/upload-image', requireAuth, uploadLimiter, async (req, res) => {
  // Almacenamiento local + imgproxy (reemplaza a Cloudinary). El volumen
  // lola_uploads se monta en /app/assets/uploads (backend) y /uploads (imgproxy).
  const IMG_BASE_URL = process.env.IMG_BASE_URL || 'https://img.lacomadrelola.cl';
  try {
    const { dataUrl, imageUrl, target } = req.body || {};
    const source = dataUrl || imageUrl;

    if (!source || typeof source !== 'string') {
      return res.status(400).json({ ok: false, error: 'Imagen requerida' });
    }

    // Guardar la imagen en el volumen compartido
    let buffer = null;
    if (dataUrl) {
      const matches = dataUrl.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
      if (!matches || matches.length !== 3) {
        return res.status(400).json({ ok: false, error: 'Formato de base64 inválido' });
      }
      buffer = Buffer.from(matches[2], 'base64');
    } else {
      // Descargar desde URL externa
      const resp = await fetch(imageUrl);
      if (!resp.ok) return res.status(400).json({ ok: false, error: 'No se pudo descargar la imagen' });
      buffer = Buffer.from(await resp.arrayBuffer());
    }

    const uploadsDir = path.join(staticDir, 'assets', 'uploads');
    const fs = require('fs');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const ext = (dataUrl && dataUrl.match(/^data:([A-Za-z-+\/]+);base64,/)?.[1].split('/')[1]) || 'png';
    const safeExt = ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext) ? ext : 'png';
    const fileName = `upload_${Date.now()}_${Math.floor(Math.random() * 1000)}.${safeExt}`;
    fs.writeFileSync(path.join(uploadsDir, fileName), buffer);

    // URL original via imgproxy (sirve el archivo tal cual desde el volumen local)
    const originalUrl = `${IMG_BASE_URL}/plain/local:///${fileName}`;
    // URL optimizada (imagen lista para usar en el sitio)
    const optimizedUrl = `${IMG_BASE_URL}/quality:80/plain/local:///${fileName}@webp`;

    console.log(`💾 Imagen guardada localmente: ${fileName} (${buffer.length} bytes)`);
    return res.json({
      ok: true,
      url: optimizedUrl,
      original: originalUrl,
      fileName,
      width: null,
      height: null,
      bytes: buffer.length,
      format: safeExt,
    });
  } catch (err) {
    console.error('Upload error:', err.message);
    return res.status(500).json({ ok: false, error: 'Error al guardar la imagen', detail: err.message });
  }
});

/* DELETE /api/admin/newsletter/:id */
app.delete('/api/admin/newsletter/:id', requireAuth, async (req, res) => {
  try {
    await pool.query('DELETE FROM newsletter WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* ══════════════════════════════════════════
   API CONTENIDO CMS
══════════════════════════════════════════ */

/* PUT /api/admin/content — Publicar contenido en vivo */
app.put('/api/admin/content', requireAuth, async (req, res) => {
  try {
    const { data } = req.body;
    if (!data || typeof data !== 'object') {
      return res.status(400).json({ ok: false, error: 'Datos inválidos' });
    }
    await pool.query(
      `INSERT INTO site_content (key, data, updated_at)
       VALUES ('live', $1, NOW())
       ON CONFLICT (key) DO UPDATE SET data = $1, updated_at = NOW()`,
      [JSON.stringify(data)]
    );
    res.json({ ok: true, message: 'Contenido publicado en vivo' });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* GET /api/content — Contenido público (lo consume el index.html) */
app.get('/api/content', async (_req, res) => {
  try {
    const result = await pool.query("SELECT data, updated_at FROM site_content WHERE key = 'live'");
    if (result.rows.length === 0) {
      return res.json({ ok: true, data: null });
    }
    res.set('Cache-Control', 'public, max-age=30');
    res.json({ ok: true, data: result.rows[0].data, updatedAt: result.rows[0].updated_at });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* POST /api/bot/update-content — Actualización quirúrgica desde el bot de WhatsApp.
   Protegido con LOLA_BOT_KEY (server-to-server). El bot (con aprobación de la
   JEFA) puede cambiar eventos, horario o precios en site_content. */
app.post('/api/bot/update-content', async (req, res) => {
  const botKey = process.env.LOLA_BOT_KEY || '';
  const sentKey = String(req.headers['x-bot-key'] || '');
  if (!botKey || sentKey !== botKey) {
    return res.status(401).json({ ok: false, error: 'Clave del bot inválida' });
  }
  try {
    const { section, action, payload } = req.body || {};
    if (!section || !payload) {
      return res.status(400).json({ ok: false, error: 'section y payload requeridos' });
    }
    // Leer contenido actual
    const cur = await pool.query("SELECT data FROM site_content WHERE key = 'live'");
    const data = cur.rows[0]?.data || {};

    if (section === 'eventos') {
      // payload: { match: {name}, update: {...} } → modifica un evento por nombre
      //          { match: {name}, remove: true } → lo quita
      if (!Array.isArray(data.eventos)) data.eventos = [];
      const idx = data.eventos.findIndex(e => e.name === (payload.match && payload.match.name));
      if (payload.remove) {
        if (idx !== -1) data.eventos.splice(idx, 1);
        else return res.status(404).json({ ok: false, error: 'Evento no encontrado' });
      } else if (idx !== -1) {
        data.eventos[idx] = { ...data.eventos[idx], ...payload.update };
      } else if (payload.add) {
        data.eventos.push({ ...payload.update, ...payload.add });
      } else {
        return res.status(404).json({ ok: false, error: 'Evento no encontrado' });
      }
    } else if (section === 'footer') {
      // payload: { update: { hours, phone, address } } → horario/contacto
      if (!data.footer) data.footer = {};
      data.footer = { ...data.footer, ...payload.update };
    } else if (section === 'precios' || section === 'carta') {
      // payload: { update: { ...precios } } → se guardan en data.precios (para consumo futuro)
      data.precios = { ...(data.precios || {}), ...payload.update };
    } else if (section === 'hero') {
      if (!data.hero) data.hero = {};
      data.hero = { ...data.hero, ...payload.update };
    } else {
      return res.status(400).json({ ok: false, error: 'Sección no soportada: ' + section });
    }

    await pool.query("UPDATE site_content SET data = $1, updated_at = NOW() WHERE key = 'live'", [JSON.stringify(data)]);
    res.json({ ok: true, message: 'Contenido actualizado por el bot', section });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* ══════════════════════════════════════════
   API PUBLICA
══════════════════════════════════════════ */

app.get('/health', (_req, res) => res.json({ status: 'ok', ts: new Date() }));
app.get('/api/health', (_req, res) => res.json({ ok: true, status: 'ok', ts: new Date() }));

/* POST /api/reservations */
app.post('/api/reservations', async (req, res) => {
  try {
    const { nombre, email, telefono, fecha, hora, personas, mensaje, origen } = req.body;
    // 2026-09-22: email ya NO es obligatorio -- las reservas que llegan por
    // el bot de WhatsApp casi nunca lo traen, el telefono es el contacto
    // real. Se exige nombre/fecha/hora/personas y AL MENOS un contacto
    // (email o telefono) para poder avisar al cliente de algo.
    if (!nombre || !fecha || !hora || !personas || (!email && !telefono))
      return res.status(400).json({ ok: false, error: 'Faltan campos obligatorios (nombre, fecha, hora, personas, y email o teléfono)' });

    const result = await pool.query(
      `INSERT INTO reservations (nombre, email, telefono, fecha, hora, personas, mensaje, origen)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [nombre, email || null, telefono || null, fecha, hora, personas, mensaje, origen || 'web']
    );

    const reserva = { nombre, email, telefono, fecha, hora, personas, mensaje, origen };
    const adminRecipients = getAdminEmails();
    let adminMailRes = null;
    if (adminRecipients.length > 0) {
      adminMailRes = await sendMail({
        from: `"La Comadre Lola Reservas" <${process.env.EMAIL_USER}>`,
        to: adminRecipients.join(', '),
        replyTo: email || undefined,
        subject: `Nueva reserva de ${nombre} (${personas} pers.) — La Comadre Lola`,
        html: M.correoAdministradora(reserva, `${process.env.FRONTEND_URL || 'https://lacomadrelola.cl'}/admin`),
      });
    }

    let clientMailRes = null;
    if (email) {
      clientMailRes = await sendMail({
        from: `"La Comadre Lola" <${process.env.EMAIL_USER}>`,
        to: email,
        replyTo: adminRecipients[0],
        subject: 'Tu reserva en La Comadre Lola (Quilicura)',
        html: M.correoCliente(reserva),
      });
    }

    res.json({
      ok: true,
      id: result.rows[0].id,
      adminEmailSent: Boolean(adminMailRes && adminMailRes.ok),
      clientEmailSent: Boolean(clientMailRes && clientMailRes.ok),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, error: 'Error interno' });
  }
});

/* GET /api/orders — Listar comandas (solo con sesión del panel; antes era público) */
app.get('/api/orders', requireAuth, async (_req, res) => {
  try {
    const result = await pool.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 100');
    res.json({ ok: true, orders: result.rows });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* POST /api/orders — Registrar pedido de comanda (desde garzón o cliente) */
app.post('/api/orders', async (req, res) => {
  try {
    const { mesa, cliente, items, total, nota, garzon } = req.body;
    if (!mesa || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, error: 'Faltan datos de la mesa o items del pedido' });
    }

    const totalCalculado = parseInt(total) || items.reduce((acc, it) => acc + ((it.precio || 0) * (it.cant || 1)), 0);

    const result = await pool.query(
      `INSERT INTO orders (mesa, cliente, items, total, nota, estado, garzon)
       VALUES ($1, $2, $3, $4, $5, 'recibido', $6)
       RETURNING id, created_at`,
      [mesa, cliente || 'Cliente', JSON.stringify(items), totalCalculado, nota || '', garzon || 'Garzón Express']
    );

    const orderId = result.rows[0].id;
    console.log(`🛎️ Nueva comanda recibida — ID #${orderId}, Mesa ${mesa}, Total: $${totalCalculado}`);

    res.json({
      ok: true,
      id: orderId,
      mesa,
      total: totalCalculado,
      createdAt: result.rows[0].created_at,
      message: 'Comanda registrada con éxito',
    });
  } catch (err) {
    console.error('Error al registrar pedido:', err);
    res.status(500).json({ ok: false, error: 'Error interno al guardar pedido' });
  }
});

/* ── CLUB DE LA COMADRE (WhatsApp, sin correo ni costo mensual) ── */
function normalizeChileWhatsApp(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 9 && digits.startsWith('9')) return '+56' + digits;
  if (digits.length === 10 && digits.startsWith('09')) return '+56' + digits.slice(1);
  if (digits.length === 11 && digits.startsWith('569')) return '+' + digits;
  if (digits.length >= 8 && digits.length <= 15) return '+' + digits;
  return null;
}

/* POST /api/club/join — público, SOLO guarda en PostgreSQL (sin Resend ni correo) */
app.post('/api/club/join', clubLimiter, async (req, res) => {
  try {
    const { whatsapp, nombre = '', cumpleanos = '', origen = 'web' } = req.body || {};
    const waNorm = normalizeChileWhatsApp(whatsapp);
    if (!waNorm) {
      return res.status(400).json({ ok: false, error: 'Ingresa un número de WhatsApp válido (ej: +56 9 1234 5678).' });
    }
    const cleanNombre = String(nombre || '').trim().slice(0, 120);
    const cleanCumple = String(cumpleanos || '').trim().slice(0, 10);
    const allowedOrigen = new Set(['web', 'carta', 'club', 'qr']);
    const cleanOrigen = allowedOrigen.has(origen) ? origen : 'web';

    const result = await pool.query(
      `INSERT INTO club_members (nombre, whatsapp, cumpleanos, origen)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (whatsapp) DO UPDATE SET
         nombre = CASE WHEN EXCLUDED.nombre <> '' THEN EXCLUDED.nombre ELSE club_members.nombre END,
         cumpleanos = CASE WHEN EXCLUDED.cumpleanos <> '' THEN EXCLUDED.cumpleanos ELSE club_members.cumpleanos END
       RETURNING id, nombre, whatsapp, cumpleanos, origen, created_at, (xmax = 0) AS is_new`,
      [cleanNombre, waNorm, cleanCumple, cleanOrigen]
    );
    const row = result.rows[0];
    res.json({
      ok: true,
      isNew: row.is_new,
      member: { id: row.id, nombre: row.nombre, whatsapp: row.whatsapp },
      msg: row.is_new
        ? '¡Listo! Ya eres parte del Club de la Comadre.'
        : '¡Ya estabas inscrito/a en el Club! Actualizamos tus datos.'
    });
  } catch (err) {
    console.error('Error en /api/club/join:', err.message);
    res.status(500).json({ ok: false, error: 'No se pudo registrar tu WhatsApp. Intenta de nuevo.' });
  }
});

/* GET /api/admin/club — listado completo para rescate en /admin */
app.get('/api/admin/club', requireAuth, async (_req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, nombre, whatsapp, cumpleanos, origen, nota, created_at FROM club_members ORDER BY created_at DESC LIMIT 2000'
    );
    const data = result.rows.map(r => ({
      _id: r.id,
      nombre: r.nombre || '',
      whatsapp: r.whatsapp,
      cumpleanos: r.cumpleanos || '',
      origen: r.origen || 'web',
      nota: r.nota || '',
      createdAt: r.created_at,
    }));
    res.json({ ok: true, total: data.length, data });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* POST /api/admin/club — alta manual desde /admin */
app.post('/api/admin/club', requireAuth, async (req, res) => {
  try {
    const { whatsapp, nombre = '', cumpleanos = '' } = req.body || {};
    const waNorm = normalizeChileWhatsApp(whatsapp);
    if (!waNorm) {
      return res.status(400).json({ ok: false, error: 'Ingresa un número de WhatsApp válido (ej: +56 9 1234 5678).' });
    }
    const cleanNombre = String(nombre || '').trim().slice(0, 120);
    const cleanCumple = String(cumpleanos || '').trim().slice(0, 10);
    const result = await pool.query(
      `INSERT INTO club_members (nombre, whatsapp, cumpleanos, origen)
       VALUES ($1, $2, $3, 'admin')
       ON CONFLICT (whatsapp) DO UPDATE SET
         nombre = CASE WHEN EXCLUDED.nombre <> '' THEN EXCLUDED.nombre ELSE club_members.nombre END,
         cumpleanos = CASE WHEN EXCLUDED.cumpleanos <> '' THEN EXCLUDED.cumpleanos ELSE club_members.cumpleanos END
       RETURNING id, nombre, whatsapp, cumpleanos, origen, created_at, (xmax = 0) AS is_new`,
      [cleanNombre, waNorm, cleanCumple]
    );
    const r = result.rows[0];
    res.json({
      ok: true,
      isNew: r.is_new,
      data: {
        _id: r.id,
        nombre: r.nombre || '',
        whatsapp: r.whatsapp,
        cumpleanos: r.cumpleanos || '',
        origen: r.origen || 'admin',
        createdAt: r.created_at,
      }
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* DELETE /api/admin/club/:id — eliminar socio */
app.delete('/api/admin/club/:id', requireAuth, async (req, res) => {
  try {
    await pool.query('DELETE FROM club_members WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

/* POST /api/newsletter */
app.post('/api/newsletter', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ ok: false, error: 'Email requerido' });
    await pool.query(
      'INSERT INTO newsletter (email) VALUES ($1) ON CONFLICT (email) DO NOTHING',
      [email]
    );
    res.json({ ok: true, msg: '¡Te has suscrito con éxito!' });
  } catch (err) {
    res.status(500).json({ ok: false, error: 'Error interno' });
  }
});

/* ── START ── */
app.listen(PORT, () => {
  console.log(`🚀 Servidor La Comadre Lola en http://localhost:${PORT}`);
  console.log(`   / (Sitio)  /login  /admin  /editor  /garzon`);
});