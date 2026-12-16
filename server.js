import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 10000);
const MAX_PLAYERS = 5;
const ROOM_RE = /^[A-Z0-9-]{3,20}$/;
const rooms = new Map();
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.ico':'image/x-icon' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (url.pathname === '/health') { res.writeHead(200, {'content-type':'text/plain'}); res.end('OK'); return; }
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end('Bad request'); return; }
  if (pathname === '/') pathname = '/index.html';
  const filePath = path.resolve(PUBLIC_DIR, `.${pathname}`);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
  try {
    const body = await readFile(filePath);
    res.writeHead(200, {'content-type': mime[path.extname(filePath).toLowerCase()] || 'application/octet-stream', 'cache-control': path.extname(filePath) === '.html' ? 'no-cache' : 'public, max-age=3600'});
    res.end(body);
  } catch { res.writeHead(404, {'content-type':'text/plain; charset=utf-8'}); res.end('Not found'); }
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const match = url.pathname.match(/^\/room\/([A-Z0-9-]{3,20})$/i);
  if (!match || !ROOM_RE.test(match[1].toUpperCase())) { socket.write('HTTP/1.1 404 Not Found\r\n\r\n'); socket.destroy(); return; }
  req.roomCode = match[1].toUpperCase();
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, req));
});

wss.on('connection', (ws, req) => {
  const roomCode = req.roomCode;
  let room = rooms.get(roomCode);
  if (!room) { room = new Map(); rooms.set(roomCode, room); }
  if (room.size >= MAX_PLAYERS) {
    ws.send(JSON.stringify({ type:'full', message:'Oda dolu. En fazla 5 oyuncu katılabilir.' }));
    ws.close(1008, 'Room full');
    return;
  }
  const id = crypto.randomUUID().slice(0, 8);
  const player = { id, x:0, z:4, yaw:0, className:'Piyade', hp:100, vehicle:null, lastUpdate:0, lastMoveAt:Date.now() };
  room.set(id, { ws, player });
  ws.send(JSON.stringify({ type:'welcome', id, players:[...room.values()].map(entry => entry.player) }));
  broadcast(room, { type:'playerJoined', player }, id);

  ws.on('message', raw => {
    let msg; try { msg = JSON.parse(raw.toString()); } catch { return; }
    const entry = room.get(id); if (!entry) return;
    if (msg.type === 'state') {
      const now = Date.now();
      if (now - entry.player.lastUpdate < 35) return;
      entry.player.lastUpdate = now;
      const x = clamp(Number(msg.x) || 0, -145, 145), z = clamp(Number(msg.z) || 0, -145, 145);
      const elapsed = Math.max(.035, Math.min(.5, (now - entry.player.lastMoveAt) / 1000));
      const dx = x - entry.player.x, dz = z - entry.player.z, distance = Math.hypot(dx, dz), maxDistance = 18 * elapsed + 1.25;
      if (distance > maxDistance) { const scale = maxDistance / distance; entry.player.x += dx * scale; entry.player.z += dz * scale; }
      else { entry.player.x = x; entry.player.z = z; }
      entry.player.lastMoveAt = now;
      entry.player.yaw = clamp(Number(msg.yaw) || 0, -Math.PI * 4, Math.PI * 4);
      if (typeof msg.className === 'string') entry.player.className = msg.className.slice(0, 24);
      if (typeof msg.hp === 'number') entry.player.hp = clamp(msg.hp, 0, 100);
      entry.player.vehicle = ['none','truck'].includes(msg.vehicle) ? msg.vehicle : null;
      broadcast(room, { type:'state', player:entry.player }, id);
    } else if (msg.type === 'event' && ['objective','emote'].includes(msg.name)) {
      broadcast(room, { type:'event', from:id, name:msg.name });
    }
  });

  const cleanup = () => {
    if (!room.has(id)) return;
    room.delete(id);
    broadcast(room, { type:'playerLeft', id });
    if (room.size === 0) rooms.delete(roomCode);
  };
  ws.on('close', cleanup);
  ws.on('error', cleanup);
});

function broadcast(room, data, exceptId = null) {
  const packet = JSON.stringify(data);
  for (const [id, entry] of room) if (id !== exceptId && entry.ws.readyState === 1) entry.ws.send(packet);
}
function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

server.listen(PORT, '0.0.0.0', () => console.log(`Operation: Lost Valley listening on ${PORT}`));
