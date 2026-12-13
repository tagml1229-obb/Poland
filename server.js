// 폴란드 침공을 막아라 — 멀티플레이 서버 (Render 배포용)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const Engine = require('./public/engine.js');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/healthz') { res.writeHead(200); res.end('ok'); return; }
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUBLIC, p));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ───────────── 방 관리 ─────────────
const rooms = new Map(); // code -> room
const ROOM_TTL = 1000 * 60 * 60 * 6; // 6시간 무활동 시 삭제

function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c;
  do { c = Array.from({ length: 5 }, () => A[crypto.randomInt(A.length)]).join(''); } while (rooms.has(c));
  return c;
}

function makeRoom() {
  const code = newCode();
  const room = { code, state: Engine.createGame(crypto.randomInt(2 ** 31)), players: { uk: null, us: null }, sockets: new Set(), touched: Date.now() };
  rooms.set(code, room);
  return room;
}

function send(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }

function broadcast(room) {
  room.touched = Date.now();
  const presence = { uk: !!(room.players.uk && room.players.uk.online), us: !!(room.players.us && room.players.us.online) };
  room.sockets.forEach((ws) => {
    send(ws, { t: 'state', code: room.code, role: ws.role, presence, view: Engine.view(room.state, ws.role) });
  });
}

function attach(ws, room, role, token) {
  ws.room = room; ws.role = role;
  room.sockets.add(ws);
  room.players[role] = { token, online: true };
  send(ws, { t: 'joined', code: room.code, role, token });
  broadcast(room);
}

const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (msg.t === 'create') {
      const role = msg.role === 'us' ? 'us' : 'uk';
      const room = makeRoom();
      attach(ws, room, role, crypto.randomUUID());
    } else if (msg.t === 'join') {
      const room = rooms.get(String(msg.code || '').toUpperCase().trim());
      if (!room) return send(ws, { t: 'error', error: '방을 찾을 수 없습니다.' });
      // 재접속
      for (const r of ['uk', 'us']) {
        const p = room.players[r];
        if (p && msg.token && p.token === msg.token) {
          room.sockets.forEach((s) => { if (s.role === r && s !== ws) { s.role = null; s.close(); room.sockets.delete(s); } });
          return attach(ws, room, r, p.token);
        }
      }
      let role = msg.role;
      if (role !== 'uk' && role !== 'us') role = !room.players.uk ? 'uk' : !room.players.us ? 'us' : null;
      if (!role) return send(ws, { t: 'error', error: '방이 가득 찼습니다.' });
      if (room.players[role]) {
        const other = role === 'uk' ? 'us' : 'uk';
        if (room.players[other]) return send(ws, { t: 'error', error: '방이 가득 찼습니다.' });
        role = other;
      }
      attach(ws, room, role, crypto.randomUUID());
    } else if (msg.t === 'act') {
      const room = ws.room;
      if (!room || !ws.role) return;
      const res = Engine.act(room.state, ws.role, msg.action || {});
      if (!res.ok) return send(ws, { t: 'error', error: res.error });
      broadcast(room);
    } else if (msg.t === 'restart') {
      const room = ws.room;
      if (!room || !ws.role) return;
      room.state = Engine.createGame(crypto.randomInt(2 ** 31));
      broadcast(room);
    }
  });
  ws.on('close', () => {
    const room = ws.room;
    if (!room) return;
    room.sockets.delete(ws);
    if (ws.role && room.players[ws.role]) {
      const stillOn = [...room.sockets].some((s) => s.role === ws.role);
      room.players[ws.role].online = stillOn;
    }
    broadcast(room);
  });
});

// 연결 유지 & 오래된 방 정리
setInterval(() => {
  wss.clients.forEach((ws) => {
    if (!ws.isAlive) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  });
  const now = Date.now();
  rooms.forEach((room, code) => { if (room.sockets.size === 0 && now - room.touched > ROOM_TTL) rooms.delete(code); });
}, 30000);

server.listen(PORT, () => console.log(`listening on :${PORT}`));
