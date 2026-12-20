#!/usr/bin/env node
// Abre la app en el Mac con una dirección que no cambia aunque el Mac se cambie de red.
//
//   npm run mac        → usa el nombre del Mac en la red (p. ej. MacBook-Pro-de-Pablo.local).
//                         Ese nombre lo resuelve el iPhone solo, en cualquier wifi o hotspot,
//                         así que el código QR y el enlace guardado en Expo Go sirven siempre.
//   npm run mac:ip     → usa la IP actual del Mac. Si el Mac cambia de red, reinicia Expo solo
//                         con la IP nueva para que el código QR quede al día.
//
// En los dos casos revisa la red cada pocos segundos y, si la IP cambia, muestra las
// direcciones nuevas en la terminal.
const { spawn, execFileSync } = require('child_process');
const net = require('net');
const os = require('os');
const path = require('path');

// 8082 y no el 8081 de siempre, porque en el Mac de Pablo el 8081 lo usa otra app (Tareas HGC).
// Así el enlace queda fijo: exp://<nombre-del-mac>.local:8082
const DEFAULT_PORT = Number(process.env.PORT) || 8082;
let PORT = DEFAULT_PORT;
const CHECK_EVERY_MS = 5000;
const useIp = process.argv.includes('--ip');
const extraArgs = process.argv.slice(2).filter((a) => a !== '--ip');

/** Nombre del Mac en la red local (Bonjour). En el iPhone se escribe con ".local" al final. */
function localHostName() {
  if (process.platform === 'darwin') {
    try {
      const name = execFileSync('scutil', ['--get', 'LocalHostName'], { encoding: 'utf8' }).trim();
      if (name) return `${name}.local`;
    } catch {}
  }
  const name = os.hostname().replace(/\.local$/i, '');
  return `${name}.local`;
}

// Interfaces que no sirven para que el teléfono llegue al Mac (VPN, AirDrop, máquinas virtuales…).
const SKIP = /^(lo|utun|awdl|llw|bridge|vmnet|vboxnet|docker|veth|gif|stf|anpi|ap\d)/i;

/** IP del Mac en la red donde está conectado ahora (wifi, cable o hotspot del iPhone). */
function currentIp() {
  const candidates = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    if (SKIP.test(name)) continue;
    for (const a of addrs || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal || a.address.startsWith('169.254.')) continue;
      candidates.push({ name, address: a.address });
    }
  }
  // en0 suele ser el wifi del Mac; lo preferimos si tiene IP.
  candidates.sort((x, y) => rank(x.name) - rank(y.name));
  return candidates[0]?.address ?? null;
}

function rank(name) {
  if (name === 'en0') return 0;
  if (/^en\d/.test(name)) return 1;
  if (/^(eth|wlan|wl)/.test(name)) return 2;
  return 3;
}

function banner(ip) {
  const host = localHostName();
  const lines = [
    '',
    '──────────────────────────────────────────────────────────────',
    ' Gastos del Hogar: conecta el iPhone a la misma red que el Mac',
    '',
    ` Siempre (no cambia):  exp://${host}:${PORT}`,
    `                       http://${host}:${PORT}   (Safari)`,
  ];
  if (ip) {
    lines.push(
      '',
      ` Con la IP de ahora:   exp://${ip}:${PORT}`,
      `                       http://${ip}:${PORT}   (Safari)`,
    );
  } else {
    lines.push('', ' El Mac no está conectado a ninguna red en este momento.');
  }
  lines.push('──────────────────────────────────────────────────────────────', '');
  console.log(lines.join('\n'));
}

let child = null;
let restarting = false;
let stopping = false;

function startExpo(ip) {
  const hostname = useIp && ip ? ip : localHostName();
  const env = { ...process.env, REACT_NATIVE_PACKAGER_HOSTNAME: hostname };
  const bin = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  child = spawn(bin, ['expo', 'start', '--lan', '--port', String(PORT), ...extraArgs], {
    cwd: path.join(__dirname, '..'),
    env,
    stdio: 'inherit',
  });
  child.on('exit', (code) => {
    child = null;
    if (restarting || stopping) return;
    process.exit(code ?? 0);
  });
}

function restartExpo(ip) {
  if (!child) return startExpo(ip);
  restarting = true;
  child.once('exit', () => {
    restarting = false;
    startExpo(ip);
  });
  child.kill('SIGINT');
}

function stop() {
  stopping = true;
  if (child) child.kill('SIGINT');
  setTimeout(() => process.exit(0), 300);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

/** true si nadie más está usando ese puerto en el Mac. */
function portIsFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => srv.close(() => resolve(true)));
    srv.listen(port);
  });
}

let lastIp = null;

async function main() {
  while (!(await portIsFree(PORT))) PORT += 1;
  if (PORT !== DEFAULT_PORT) {
    console.log(`\n» El puerto ${DEFAULT_PORT} lo está usando otra app; esta vez se usa el ${PORT}.`);
    console.log('  Ojo: el enlace cambia mientras esa otra app siga abierta.');
  }
  lastIp = currentIp();
  banner(lastIp);
  startExpo(lastIp);
}
main();

setInterval(() => {
  const ip = currentIp();
  if (ip === lastIp) return;
  lastIp = ip;
  console.log(`\n» El Mac cambió de red${ip ? ` (IP nueva: ${ip})` : ''}.`);
  banner(ip);
  if (useIp && ip) {
    console.log('» Reiniciando Expo con la IP nueva para actualizar el código QR…\n');
    restartExpo(ip);
  }
}, CHECK_EVERY_MS);
