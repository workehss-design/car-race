// ซิ่งหลบรถ - เซิร์ฟเวอร์เกม + ตารางคะแนน realtime
// รัน:  node server.js        (ต้องมี Node.js 16 ขึ้นไป ไม่ต้อง npm install)
// เปลี่ยนพอร์ต:  PORT=8080 node server.js   (Windows: set PORT=8080 && node server.js)
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || '1234'; // รหัสสำหรับปุ่มล้างคะแนนบนหน้าจอใหญ่
const DATA = path.join(__dirname, 'scores.json');
const PUB = path.join(__dirname, 'public');

let players = {}; // id -> {name,best,cur,playing,games,last}
try { players = JSON.parse(fs.readFileSync(DATA, 'utf8')); } catch (e) {}

let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFile(DATA, JSON.stringify(players), () => {}), 1000);
}

const clients = new Set();
let pending = false;
function state() {
  const now = Date.now();
  return Object.entries(players).map(([id, p]) => ({
    id, name: p.name, best: p.best, cur: p.cur, games: p.games,
    playing: p.playing && now - p.last < 4000
  }));
}
function broadcast() {
  if (pending) return;
  pending = true;
  setTimeout(() => {
    pending = false;
    const msg = 'data: ' + JSON.stringify(state()) + '\n\n';
    for (const res of clients) res.write(msg);
  }, 300);
}
// เช็คคนที่หลุดไปแล้ว ให้สถานะ "กำลังเล่น" หายไป
setInterval(broadcast, 3000);
// กันไม่ให้ proxy ตัดการเชื่อมต่อ
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 20000);

function body(req) {
  return new Promise(r => {
    let b = '';
    req.on('data', c => { b += c; if (b.length > 2000) req.destroy(); });
    req.on('end', () => { try { r(JSON.parse(b)); } catch (e) { r(null); } });
  });
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

http.createServer(async (req, res) => {
  if (req.url === '/healthz') { res.writeHead(200); return res.end('ok'); }
  const url = req.url.split('?')[0];

  if (url === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.write('data: ' + JSON.stringify(state()) + '\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (url === '/api/score' && req.method === 'POST') {
    const d = await body(req);
    if (!d || typeof d.id !== 'string' || d.id.length > 20) { res.writeHead(400); return res.end(); }
    const name = String(d.name || 'ผู้เล่น').trim().slice(0, 16) || 'ผู้เล่น';
    const score = Math.max(0, Math.min(1e6, Math.floor(+d.score || 0)));
    const p = players[d.id] || (players[d.id] = { name, best: 0, cur: 0, games: 0, playing: false, last: 0 });
    p.name = name;
    if (d.playing && !p.playing) p.games++;
    p.playing = !!d.playing;
    p.cur = score;
    p.last = Date.now();
    if (score > p.best) p.best = score;
    save(); broadcast();
    res.writeHead(204); return res.end();
  }

  if (url === '/api/reset' && req.method === 'POST') {
    const d = await body(req);
    if (!d || d.key !== ADMIN_KEY) { res.writeHead(403); return res.end('wrong key'); }
    players = {}; save(); broadcast();
    res.writeHead(204); return res.end();
  }

  if (url === '/api/info') {
    const ips = Object.values(os.networkInterfaces()).flat()
      .filter(i => i && i.family === 'IPv4' && !i.internal).map(i => `http://${i.address}:${PORT}/`);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ urls: ips }));
  }

  const file = url === '/' ? 'index.html' : url === '/board' ? 'board.html' : null;
  if (!file) { res.writeHead(404); return res.end('not found'); }
  fs.readFile(path.join(PUB, file), (err, buf) => {
    if (err) { res.writeHead(500); return res.end('error'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'text/plain', 'Cache-Control': 'no-cache' });
    res.end(buf);
  });
}).listen(PORT, () => {
  console.log('\n  ซิ่งหลบรถ พร้อมแล้ว!');
  console.log('  หน้าจอใหญ่ (QR + คะแนน):');
  for (const i of Object.values(os.networkInterfaces()).flat())
    if (i && i.family === 'IPv4' && !i.internal) console.log(`    http://${i.address}:${PORT}/board`);
  console.log(`  รหัสล้างคะแนน: ${ADMIN_KEY}\n`);
});
