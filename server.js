// ซิ่งหลบรถ - โหมดแข่งพร้อมกัน
// รัน:  node server.js   (Node.js 18+, ไม่ต้อง npm install)
// ตั้งค่า:  PORT (ค่าเริ่มต้น 3000), ADMIN_KEY (รหัสผู้จัด ค่าเริ่มต้น 1234)
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || '1234';
const DATA = path.join(__dirname, 'scores.json');
const PUB = path.join(__dirname, 'public');
const COUNTDOWN = 5000;   // นับถอยหลัง 5 วินาที
const GRACE = 2500;       // รอคะแนนสุดท้ายหลังหมดเวลา

// ---------- สถานะเกม ----------
let game = { phase: 'lobby', round: 0, seed: 1, duration: 60, startAt: 0, endAt: 0 };
let names = {};          // id -> ชื่อ
let scores = {};         // id -> {score, crashes} ของรอบปัจจุบัน
let lastResults = [];    // ผลรอบล่าสุด
let history = [];        // [{round, at, duration, results:[{name,score,crashes}]}]

try {
  const d = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  history = d.history || []; names = d.names || {};
  game.round = history.length ? history[history.length - 1].round : 0;
} catch (e) {}

function save() {
  fs.writeFile(DATA, JSON.stringify({ history, names }), () => {});
}

// ---------- ผู้ที่ออนไลน์ (SSE) ----------
const conns = new Map(); // res -> {id, role}
function online() {
  const ids = new Set();
  for (const c of conns.values()) if (c.role === 'player' && c.id && names[c.id]) ids.add(c.id);
  return [...ids];
}

function totals() {
  const t = {};
  for (const h of history) for (const r of h.results) {
    const k = r.name;
    t[k] = t[k] || { name: k, total: 0, rounds: 0, best: 0, wins: 0 };
    t[k].total += r.score; t[k].rounds++; t[k].best = Math.max(t[k].best, r.score);
    if (r.rank === 1) t[k].wins++;
  }
  return Object.values(t).sort((a, b) => b.total - a.total);
}

function snapshot() {
  const on = online();
  return {
    ...game, now: Date.now(),
    players: on.map(id => names[id]),
    racing: Object.keys(scores).length,
    ids: game.phase === 'countdown' || game.phase === 'racing' ? Object.keys(scores) : [],
    results: game.phase === 'results' ? lastResults : null,
    rounds: history.length
  };
}

let pending = false;
function broadcast() {
  if (pending) return;
  pending = true;
  setTimeout(() => {
    pending = false;
    const msg = 'data: ' + JSON.stringify(snapshot()) + '\n\n';
    for (const res of conns.keys()) res.write(msg);
  }, 150);
}
setInterval(() => { for (const res of conns.keys()) res.write(': ping\n\n'); }, 20000);

// ---------- จังหวะการแข่ง ----------
let timers = [];
function clearTimers() { timers.forEach(clearTimeout); timers = []; }

function startRace(duration) {
  clearTimers();
  game.round++;
  game.seed = Math.floor(Math.random() * 1e9);
  game.duration = duration;
  game.startAt = Date.now() + COUNTDOWN;
  game.endAt = game.startAt + duration * 1000;
  game.phase = 'countdown';
  scores = {};
  for (const id of online()) scores[id] = { score: 0, crashes: 0 };
  timers.push(setTimeout(() => { game.phase = 'racing'; broadcast(); }, COUNTDOWN));
  timers.push(setTimeout(finishRace, COUNTDOWN + duration * 1000 + GRACE));
  broadcast();
}

function finishRace() {
  clearTimers();
  const list = Object.entries(scores)
    .map(([id, s]) => ({ id, name: names[id] || 'ผู้เล่น', score: s.score, crashes: s.crashes }))
    .sort((a, b) => b.score - a.score || a.crashes - b.crashes);
  let rank = 0, prev = null;
  list.forEach((r, i) => { if (prev === null || r.score !== prev) rank = i + 1; prev = r.score; r.rank = rank; });
  lastResults = list;
  if (list.length) history.push({ round: game.round, at: new Date().toISOString(), duration: game.duration, results: list });
  game.phase = 'results';
  save(); broadcast();
}

// ---------- HTTP ----------
function body(req) {
  return new Promise(r => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > 4000) req.destroy(); });
    req.on('end', () => { try { r(JSON.parse(b)); } catch (e) { r(null); } });
  });
}
function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}
const csvCell = v => { const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const p = u.pathname;

  if (p === '/healthz') { res.writeHead(200); return res.end('ok'); }

  if (p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    conns.set(res, { id: String(u.searchParams.get('id') || '').slice(0, 20), role: u.searchParams.get('role') === 'player' ? 'player' : 'board' });
    res.write('data: ' + JSON.stringify(snapshot()) + '\n\n');
    broadcast();
    req.on('close', () => { conns.delete(res); broadcast(); });
    return;
  }

  if (p === '/api/join' && req.method === 'POST') {
    const d = await body(req);
    if (!d || typeof d.id !== 'string' || d.id.length > 20) return json(res, 400, {});
    names[d.id] = String(d.name || '').trim().slice(0, 16) || 'ผู้เล่น';
    broadcast();
    return json(res, 200, { ok: true });
  }

  if (p === '/api/score' && req.method === 'POST') {
    const d = await body(req);
    if (!d || !scores[d.id] || d.round !== game.round) return json(res, 200, { ok: false });
    if (Date.now() > game.endAt + GRACE) return json(res, 200, { ok: false });
    const s = scores[d.id];
    s.score = Math.max(0, Math.min(1e6, Math.floor(+d.score || 0)));
    s.crashes = Math.max(0, Math.min(1e4, Math.floor(+d.crashes || 0)));
    return json(res, 200, { ok: true });
  }

  if (p === '/api/admin' && req.method === 'POST') {
    const d = await body(req);
    if (!d || d.key !== ADMIN_KEY) return json(res, 403, { error: 'รหัสผู้จัดไม่ถูกต้อง' });
    if (d.action === 'start') {
      if (game.phase === 'countdown' || game.phase === 'racing') return json(res, 409, { error: 'กำลังแข่งอยู่' });
      if (!online().length) return json(res, 409, { error: 'ยังไม่มีผู้เล่นเข้าห้อง' });
      startRace(Math.max(15, Math.min(600, Math.floor(+d.duration || 60))));
    } else if (d.action === 'stop') {
      if (game.phase === 'countdown' || game.phase === 'racing') { game.endAt = Math.min(game.endAt, Date.now()); finishRace(); }
    } else if (d.action === 'lobby') {
      clearTimers(); game.phase = 'lobby'; broadcast();
    } else if (d.action === 'clear') {
      clearTimers(); history = []; lastResults = []; game.round = 0; game.phase = 'lobby'; save(); broadcast();
    } else if (d.action === 'check') {
      return json(res, 200, { ok: true });
    }
    return json(res, 200, { ok: true });
  }

  if (p === '/api/history') return json(res, 200, { history, totals: totals() });

  if (p === '/api/history.csv') {
    const rows = [['รอบ', 'เวลา', 'วินาที', 'อันดับ', 'ชื่อ', 'คะแนน', 'ชน']];
    for (const h of history) for (const r of h.results)
      rows.push([h.round, new Date(h.at).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' }), h.duration, r.rank, r.name, r.score, r.crashes]);
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="car-race-scores.csv"' });
    return res.end('﻿' + rows.map(r => r.map(csvCell).join(',')).join('\r\n'));
  }

  if (p === '/api/info') {
    const ips = Object.values(os.networkInterfaces()).flat()
      .filter(i => i && i.family === 'IPv4' && !i.internal).map(i => `http://${i.address}:${PORT}/`);
    return json(res, 200, { urls: ips });
  }

  const file = p === '/' ? 'index.html' : p === '/board' ? 'board.html' : null;
  if (!file) { res.writeHead(404); return res.end('not found'); }
  fs.readFile(path.join(PUB, file), (err, buf) => {
    if (err) { res.writeHead(500); return res.end('error'); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}).listen(PORT, () => {
  console.log('\n  ซิ่งหลบรถ (โหมดแข่งพร้อมกัน) พร้อมแล้ว!');
  for (const i of Object.values(os.networkInterfaces()).flat())
    if (i && i.family === 'IPv4' && !i.internal) console.log(`  หน้าจอใหญ่: http://${i.address}:${PORT}/board`);
  console.log(`  รหัสผู้จัด: ${ADMIN_KEY}\n`);
});
