/* ================= سيرفر اللعبة: ملفات ثابتة + تعدد لاعبين ================= */
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8787;
const root = path.resolve(__dirname, '..');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.ico': 'image/x-icon',
};

const clients = new Map(); /* id -> { ws, state } */
let nextId = 1;

function broadcast(obj, except) {
  const raw = JSON.stringify(obj);
  for (const [id, c] of clients) {
    if (id !== except && c.ws.readyState === 1) {
      c.ws.send(raw);
    }
  }
}

function snapshot() {
  const players = [];
  for (const [id, c] of clients) {
    players.push({ id, ...(c.state || {}) });
  }
  return players;
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);

  /* حالة السيرفر (للقائمة في الموقع) */
  if (urlPath === '/status') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify({ ok: true, players: clients.size }));
    return;
  }

  const rel = urlPath === '/' ? '/index.html' : urlPath;
  const file = path.join(root, rel);
  if (!file.startsWith(root)) {
    res.writeHead(403);
    res.end();
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws) => {
  const id = nextId++;
  clients.set(id, { ws, state: null });
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.send(JSON.stringify({ type: 'welcome', id }));
  ws.send(JSON.stringify({ type: 'snapshot', players: snapshot().filter((p) => p.id !== id && p.kind) }));
  broadcast({ type: 'join', id }, id);

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    if (msg.type === 'hello') {
      const c = clients.get(id);
      if (c) c.name = String(msg.name || '').slice(0, 24);
    } else if (msg.type === 'state') {
      const c = clients.get(id);
      if (!c) return;
      c.state = {
        x: +msg.data.x || 0,
        y: +msg.data.y || 0,
        z: +msg.data.z || 0,
        rot: +msg.data.rot || 0,
        kind: msg.data.kind === 'inuyasha' ? 'inuyasha' : msg.data.kind === 'boy' ? 'boy' : 'girl',
        aura: !!msg.data.aura,
        name: c.name || `لاعب ${id}`,
      };
      broadcast({ type: 'state', data: { id, ...c.state } }, id);
    } else if (msg.type === 'chat') {
      const c = clients.get(id);
      const text = String(msg.text || '').slice(0, 120).trim();
      if (!text) return;
      broadcast({ type: 'chat', id, name: c.name || `لاعب ${id}`, text }, id);
    }
  });

  ws.on('close', () => {
    clients.delete(id);
    broadcast({ type: 'leave', id });
  });
});

/* نبض حياة: يطرد الاتصالات الميتة حتى ما تبقاش أشباح */
const heartbeat = setInterval(() => {
  for (const [id, c] of clients) {
    if (c.ws.isAlive === false) {
      c.ws.terminate();
      clients.delete(id);
      broadcast({ type: 'leave', id });
      continue;
    }
    c.ws.isAlive = false;
    c.ws.ping();
  }
}, 30000);
wss.on('close', () => clearInterval(heartbeat));

server.listen(PORT, () => {
  const lan = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) lan.push(net.address);
    }
  }
  console.log(`\n🎮 سيرفر اللعبة شغال: http://localhost:${PORT}`);
  for (const ip of lan) console.log(`   من الهاتف/الجهاز الآخر: http://${ip}:${PORT}`);
  console.log('   اللاعبون يدخلون من نفس الرابط أو عبر الشبكة المحلية/الأنترنت\n');
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n⚠️ المنفذ ${PORT} مستعمل من طرف عملية أخرى.`);
    console.error('   أوقف السيرفر القديم أو استعمل PORT=8788 node server.js\n');
  } else {
    console.error('\n⚠️ خطأ في السيرفر:', err.message, '\n');
  }
  process.exitCode = 1;
});
