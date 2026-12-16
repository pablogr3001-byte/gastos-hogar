// Configuración de Metro (el servidor que corre `npx expo start`).
//
// Además de lo normal, agrega un pequeño servicio `/api/gastos-db` para que la versión web
// guarde la base de datos en este computador. Así Safari, Chrome y el iPhone (misma red wifi)
// ven exactamente los mismos datos. El archivo queda en `data/gastos.db` (fuera de git) y se
// guarda una copia por día en `data/respaldos/`.
const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'gastos.db');
const VERSION_FILE = path.join(DATA_DIR, 'gastos.version');
const BACKUP_DIR = path.join(DATA_DIR, 'respaldos');
const ROUTE = '/api/gastos-db';

function currentVersion() {
  try {
    return Number(fs.readFileSync(VERSION_FILE, 'utf8')) || 0;
  } catch {
    return 0;
  }
}

function backupToday() {
  if (!fs.existsSync(DB_FILE)) return;
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const target = path.join(BACKUP_DIR, `gastos-${stamp}.db`);
  if (fs.existsSync(target)) return;
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  fs.copyFileSync(DB_FILE, target);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

async function handleDb(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const version = currentVersion();

  if (req.method === 'GET' && url.pathname === `${ROUTE}/version`) {
    return send(res, 200, JSON.stringify({ version }), { 'Content-Type': 'application/json' });
  }
  if (req.method === 'GET' && url.pathname === ROUTE) {
    if (!fs.existsSync(DB_FILE)) return send(res, 204, '', { 'X-Db-Version': '0' });
    return send(res, 200, fs.readFileSync(DB_FILE), {
      'Content-Type': 'application/octet-stream',
      'X-Db-Version': String(version),
    });
  }
  if (req.method === 'PUT' && url.pathname === ROUTE) {
    const body = await readBody(req);
    // Un archivo SQLite siempre empieza con este texto; así no se guarda basura por error.
    if (body.length < 100 || body.subarray(0, 15).toString('latin1') !== 'SQLite format 3') {
      return send(res, 400, 'Archivo inválido');
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    backupToday();
    const next = version + 1;
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, body);
    fs.renameSync(tmp, DB_FILE);
    fs.writeFileSync(VERSION_FILE, String(next));
    return send(res, 200, JSON.stringify({ version: next }), { 'Content-Type': 'application/json' });
  }
  return send(res, 405, 'Método no permitido');
}

config.server = config.server || {};
const previousEnhance = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, server) => {
  const base = previousEnhance ? previousEnhance(middleware, server) : middleware;
  return (req, res, next) => {
    if (req.url && req.url.startsWith(ROUTE)) {
      handleDb(req, res).catch((e) => send(res, 500, String(e)));
      return;
    }
    return base(req, res, next);
  };
};

module.exports = config;
