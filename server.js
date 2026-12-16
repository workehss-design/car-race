// DUCK TAP RACE. Start it with:  node server.js   (Node.js 18 or newer)
// Race rules. Runs inside the server, and inside the demo page with robot players.
// LUCKY DRAW 2: 10 finalists, 7 games. Players choose, luck decides. Whoever goes out gets that prize; the last one wins 1st prize.
// Everyone else guesses once, before the first game, who wins 1st prize.
// Hidden things (bad stars, heavy ropes, bad tooth, pop number, weak glass, right key) are fixed before anyone chooses.
const FGAMEOF = n => n >= 9 ? 'stars' : n >= 7 ? 'rope' : { 6: 'teeth', 5: 'balloon', 4: 'bridge', 3: 'wheel', 2: 'chest' }[n];
const HITLEN = 4400; // how long the big elimination moment lasts
class Final {
  constructor(g) { this.g = g; this.ids = []; this.bonusPrize = ''; this.clear(); }
  clear() { this.s = ''; this.alive = []; this.outs = []; this.lastOut = []; this.d = {}; this.x = {}; this.t0 = 0; this.bonus = null; this.champ = 0; this.rounds = 0; this.end = 0; }
  get on() { return this.g.phase === 'fin'; }
  get place() { return this.alive.length; }
  get game() { return FGAMEOF(this.place); }
  now() { return Date.now(); }
  R(n) { return this.g.constructor.rnd(n); }
  P(id) { return this.g.players.get(id); }
  off(i) { const p = this.P(i); return !p || !p.on; }
  mix(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = this.R(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; }
  setIds(a) { if (this.on || !Array.isArray(a)) return; this.ids = [...new Set(a)].filter(i => this.g.players.has(i)).slice(0, 10); this.g.save(); this.g.tell(); }
  random() { // fills the empty places, from people whose phone is connected if there are enough
    if (this.on) return; const all = [...this.g.players.values()].filter(p => !this.ids.includes(p.id)), need = 10 - this.ids.length, on = all.filter(p => p.on), L = (on.length >= need ? on : all).map(p => p.id);
    while (this.ids.length < 10 && L.length) this.ids.push(L.splice(this.R(L.length), 1)[0]); this.g.save(); this.g.tell();
  }
  set(s) { this.s = s; this.t0 = this.now(); this.g.save(); this.g.tell(); }
  begin() { this.ids = this.ids.filter(i => this.g.players.has(i)); if (this.ids.length < 3) return; this.clear(); this.alive = [...this.ids]; for (const p of this.g.players.values()) p.guess = 0; this.g.phase = 'fin'; this.end = this.now() + 60000; this.set('guess'); }
  votes() { let n = 0; for (const p of this.g.players.values()) if (p.guess) n++; return n; }
  tally() { const c = Object.fromEntries(this.ids.map(i => [i, 0])); for (const p of this.g.players.values()) if (p.guess in c) c[p.guess]++; return c; }
  next() { // the MC's button
    const s = this.s;
    if (s === 'guess') this.set('closed'); else if (s === 'closed') this.set('intro'); else if (s === 'intro') this.play(); else if (s === 'play') this.push();
    else if (s === 'out') this.set('intro');
    else if (s === 'champ') { if (this.now() - this.t0 > 5000) this.openBonus(); }
    else if (s === 'bonus') this.bonusLeft().length ? this.drawBonus() : this.set('sum');
    else if (s === 'bdraw' && this.x.shown) { const p = this.P(this.bonus.win); this.blog = [{ name: p.name, dept: p.dept || '', num: p.num, at: new Date().toISOString() }]; this.bonus.given = true; this.set('sum'); }
  }
  play() {
    const A = this.alive, n = A.length, G = this.game, t = this.now(); this.d = {}; this.x = { turn: t }; const d = this.d, x = this.x;
    if (G === 'stars') { x.bad = this.mix(A.map((_, i) => i)).slice(0, n === 10 ? 2 : 1); x.until = t + 20000; d.pick = {}; d.open = []; }
    if (G === 'rope') { x.bad = this.mix(A.map((_, i) => i)).slice(0, n === 8 ? 2 : 1); x.until = t + 25000; d.pick = {}; d.pull = []; d.stage = 'pick'; }
    if (G === 'teeth') { x.bad = this.R(n); x.until = t + 15000; d.pick = {}; d.down = []; }
    if (G === 'balloon') { x.pop = 7 + this.R(12); d.order = this.mix(A); d.n = 0; d.air = 0; d.add = 0; d.left = 0; }
    if (G === 'bridge') { d.step = 0; d.sel = {}; d.hist = []; d.go = 0; this.weak(); }
    if (G === 'wheel') { x.deck = this.mix([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]); d.order = this.mix(A); d.n = 0; d.val = {}; d.st = {}; }
    if (G === 'chest') { x.gold = this.R(6); d.order = this.mix(A); d.n = 0; d.down = []; } // 6 keys, taken in turn: 3 chances each
    this.set('play');
  }
  weak() { this.x.wp = this.alive[this.R(this.alive.length)]; this.x.ws = this.R(2); this.x.turn = this.now() + (this.d.step ? 900 : 0); } // one weak glass among all the glass on this step
  lose(ids, wait) { const t = this.now() - this.t0; this.d.losers = ids; this.d.hit = t + wait; this.x.len = t + wait + HITLEN; this.g.tell(); }
  turn() { return this.d.order[this.d.n % this.d.order.length]; }
  push() { // anyone slow, or without a phone, is moved along so the show never gets stuck
    const G = this.game, d = this.d; if (d.losers || d.crack) return;
    if (G === 'stars' || G === 'rope' || G === 'teeth') { this.x.until = 0; if (d.stage === 'pull') this.drop(); }
    if (G === 'balloon' || G === 'wheel' || G === 'chest') this.auto(); if (G === 'bridge' && !d.go) this.walk(true);
  }
  auto() { const G = this.game, id = this.turn(); if (G === 'chest') { const f = [0, 1, 2, 3, 4, 5].filter(i => !this.d.down.includes(i)); this.key(id, f[this.R(f.length)]); } if (G === 'balloon') this.pump(id, 1 + this.R(3)); if (G === 'wheel') this.stopWheel(id); }
  drop() { const d = this.d; if (d.stage !== 'pull') return; d.stage = 'drop'; d.bad = this.x.bad; this.lose(this.alive.filter(i => d.bad.includes(d.pick[i])), 1700); }
  key(id, v) { const d = this.d, now = this.now(); if (d.busy || d.crack || this.turn() !== id || now < this.x.turn || !Number.isInteger(v) || v < 0 || v > 5 || d.down.includes(v)) return; d.last = v; d.who = id; d.pt = now - this.t0; d.busy = true; this.x.show = now + 2400; this.g.tell(); }
  pump(id, v) { const d = this.d, now = this.now(); if (d.losers || d.left || this.turn() !== id || now < this.x.turn || ![1, 2, 3].includes(v)) return; d.add = d.left = v; this.x.beat = now + 700; this.g.tell(); }
  walk(all) { const d = this.d, now = this.now(); if (d.go || d.losers || now < this.x.turn) return; const L = this.alive.filter(i => !(i in d.sel)); if (L.length && !all) return; L.forEach(i => d.sel[i] = this.R(2)); d.go = now - this.t0; this.x.show = now + 3200; this.g.tell(); }
  stopWheel(id) { const d = this.d, now = this.now(); if (d.losers || this.turn() !== id || now < this.x.turn || id in d.val) return; d.val[id] = this.x.deck.pop(); d.st[id] = now - this.t0; d.n++; this.x.turn = now + 4600; if (d.n === d.order.length) { const lo = d.order.reduce((a, b) => d.val[a] < d.val[b] ? a : b); return this.lose([lo], 5400); } this.g.tell(); }
  input(id, a, v) {
    const p = this.P(id), d = this.d; if (!p || !this.on) return;
    if (a === 'guess') { if (this.s !== 'guess' || this.ids.includes(id) || !this.ids.includes(v)) return; const was = p.guess; p.guess = v; this.g.toPhone(id, this.phone(p)); if (!was) this.x.vn = true; return; }
    if (a === 'here') { if (this.s === 'bdraw' && this.x.shown && this.bonus.win === id && !this.bonus.here) { this.bonus.here = true; this.g.tell(); } return; }
    if (this.s !== 'play' || !this.alive.includes(id) || d.losers) return; const G = this.game, int = Number.isInteger(v) && v >= 0;
    if ((G === 'stars' || G === 'teeth') && a === 'pick' && int && v < this.alive.length && !(id in d.pick) && !Object.values(d.pick).includes(v)) { d.pick[id] = v; this.g.tell(); }
    if (G === 'rope' && a === 'pick' && int && d.stage === 'pick' && v < this.alive.length && !(id in d.pick) && !Object.values(d.pick).includes(v)) { d.pick[id] = v; this.g.tell(); }
    if (G === 'rope' && a === 'pull' && d.stage === 'pull' && this.now() > this.x.turn && !d.pull.includes(id)) { d.pull.push(id); if (this.alive.every(i => d.pull.includes(i))) this.drop(); else this.g.tell(); }
    if (G === 'chest' && a === 'key') this.key(id, v);
    if (G === 'balloon' && a === 'pump') this.pump(id, v);
    if (G === 'bridge' && a === 'side' && (v === 0 || v === 1) && !d.go && !(id in d.sel) && this.now() >= this.x.turn) { d.sel[id] = v; if (this.alive.every(i => i in d.sel)) this.walk(); else this.g.tell(); }
    if (G === 'wheel' && a === 'stop') this.stopWheel(id);
  }
  leave() { }
  beat(now) {
    const G = this.game, d = this.d, x = this.x, t = now - this.t0, A = this.alive, n = A.length;
    if (x.vn && this.g.beats % 4 === 0) { x.vn = false; this.g.toHost({ t: 'votes', n: this.votes() }); }
    if (this.s === 'guess' && now >= this.end) return this.set('closed');
    if (this.s === 'bdraw' && !x.shown && t > 7200) { x.shown = true; this.g.tell(); }
    if (this.s !== 'play') return;
    if (G === 'chest' && d.crack) { if (t >= x.len) { d.losers = [A.find(i => i !== d.win)]; this.finish(); } return; }
    if (d.losers) { if (t >= x.len) this.finish(); return; }
    if (G === 'stars' || G === 'rope' || G === 'teeth') {
      const left = A.filter(i => !(i in d.pick));
      if (left.length) { if (now > x.until || (t > 5000 && left.every(i => this.off(i)))) { const cap = A.map((_, i) => i); for (const v of Object.values(d.pick)) cap.splice(cap.indexOf(v), 1); const f = this.mix(cap); left.forEach((i, k) => d.pick[i] = f[k]); this.g.tell(); } return; }
      if (G === 'stars') { // safe stars open first; the last three wait a moment, then all open together
        if (!x.go) { x.go = now + 1500; x.seq = this.mix(A.map((_, i) => i).filter(i => !x.bad.includes(i))); d.all = true; return this.g.tell(); }
        if (now < x.go) return; d.open.push(x.seq.shift());
        if (x.seq.length) { x.go = now + (x.seq.length > 1 ? 800 : 4600); return this.g.tell(); }
        d.bad = x.bad; return this.lose(A.filter(i => x.bad.includes(d.pick[i])), 900);
      }
      if (G === 'teeth') { // the crocodile tests every chosen tooth: 2 to 4 safe ones, then the bad one
        if (!x.go) { x.go = now + 1500; x.seq = [...this.mix(A.map((_, i) => i).filter(i => i !== x.bad)).slice(0, 2 + this.R(3)), x.bad]; d.all = true; return this.g.tell(); }
        if (now < x.go) return;
        if (!x.press) { x.press = true; d.last = x.seq.shift(); d.pt = t; x.go = now + 1500; return this.g.tell(); }
        x.press = false; if (d.last === x.bad) { d.bad = x.bad; return this.lose(A.filter(i => d.pick[i] === x.bad), 100); } d.down.push(d.last); x.go = now + 600; return this.g.tell();
      }
      if (d.stage === 'pick') { d.stage = 'pull'; d.at = t; x.turn = now + 3600; return this.g.tell(); } // 3-2-1
      const w = now - x.turn; if (w > 5000 || (w > 900 && A.every(i => d.pull.includes(i) || this.off(i)))) this.drop(); return;
    }
    if (G === 'balloon' && d.left && now >= x.beat) { d.air++; d.left--; d.pt = t; x.beat = now + 800; if (d.air >= x.pop) { d.pop = this.turn(); return this.lose([d.pop], 0); } if (!d.left) { d.n++; d.add = 0; x.turn = now + 1300; } return this.g.tell(); }
    if (G === 'chest' && d.busy) { if (now >= x.show) { d.busy = false; if (d.last === x.gold) { d.win = d.who; d.crack = t; x.len = t + 2600; } else { d.down.push(d.last); d.n++; d.no = t; x.turn = now + 1000; } this.g.tell(); } return; }
    if ((G === 'balloon' || G === 'wheel' || G === 'chest') && !d.left) { const w = now - x.turn; if (w > 12000 || (w > 1800 && this.off(this.turn()))) this.auto(); return; }
    if (G === 'bridge') {
      if (d.go) { if (now >= x.show) { if (d.sel[x.wp] === x.ws) { d.fall = x.wp; return this.lose([x.wp], 0); } d.hist.push(d.sel); d.sel = {}; d.go = 0; d.step++; d.ok = t; this.weak(); this.g.tell(); } return; }
      const L = A.filter(i => !(i in d.sel)), w = now - x.turn; if (w > 10000 || (w > 1800 && L.every(i => this.off(i)))) this.walk(true); return;
    }
  }
  finish() {
    const L = this.mix(this.d.losers), fin = this.place === 2; this.lastOut = []; this.rounds++;
    for (const id of L) { const o = { id, place: this.alive.length }; this.alive = this.alive.filter(i => i !== id); this.outs.push(o); this.lastOut.push(o); }
    if (fin) this.champ = this.alive[0];
    if (fin) { this.outs.push({ id: this.champ, place: 1 }); this.record(); this.set('champ'); } else this.set('out');
  }
  record() { const w = new Date().toISOString(); this.log = this.outs.map(o => { const p = this.P(o.id); return { place: o.place, prize: this.g.prizes[o.place - 1], name: p.name, dept: p.dept || '', num: p.num, at: w }; }); }
  // One bonus winner, drawn from everyone who guessed the 1st prize winner
  openBonus() { this.blog = []; this.bonus = { right: [...this.g.players.values()].filter(p => p.guess === this.champ).map(p => p.id), win: 0, skip: [], here: false, given: false }; this.set('bonus'); }
  bonusLeft() { return (this.bonus.right || []).filter(i => this.P(i) && !this.bonus.skip.includes(i)); }
  drawBonus() { const L = this.bonusLeft(); this.bonus.win = L[this.R(L.length)]; this.bonus.here = false; this.x = {}; this.set('bdraw'); }
  again() { if (this.s !== 'bdraw' || !this.x.shown) return; this.bonus.skip.push(this.bonus.win); this.bonus.win = 0; this.bonusLeft().length ? this.drawBonus() : this.set('bonus'); }
  stop() { this.clear(); this.g.phase = 'lobby'; this.g.save(); this.g.tell(); }
  info(id) { const p = this.P(id); return p ? { id, name: p.name, dept: p.dept || '', num: p.num, look: p.look } : { id, name: '?', num: 0, look: 0 }; }
  places() { const n = this.place; return n === 10 || n === 8 ? [n, n - 1] : n === 2 ? [2, 1] : [n]; }
  host() {
    const o = { s: this.s, ids: this.ids, all: this.ids.map(i => this.info(i)), alive: this.alive, outs: this.outs, bonusPrize: this.bonusPrize, hasLog: !!(this.log && this.log.length) };
    if (!this.on) return o; const out = this.s === 'out' || this.s === 'champ';
    Object.assign(o, { place: this.place, places: this.places(), game: this.game, round: this.rounds + (out ? 0 : 1), d: this.d, el: this.now() - this.t0, votes: this.votes(), champ: this.champ, lastOut: this.lastOut, endIn: this.end - this.now() }); if (this.s !== 'guess') o.tally = this.tally();
    if (this.bonus) { const w = this.bonus.win; o.bonus = { right: (this.bonus.right || []).map(i => this.info(i)), left: this.bonusLeft().length, win: w, winner: w ? this.info(w) : null, shown: !!this.x.shown || this.bonus.given, here: this.bonus.here, given: this.bonus.given }; }
    return o;
  }
  phone(p) {
    const me = this.ids.includes(p.id), s = this.s, mine = this.outs.find(o => o.id === p.id), d = this.d, inn = this.alive.includes(p.id), G = this.game;
    const m = { t: 'phase', phase: 'fin', s, me, in: inn, place: this.place, places: this.places(), game: G, round: this.rounds, mine: mine ? mine.place : 0, myPrize: mine ? this.g.prizes[mine.place - 1] || '' : '', guess: p.guess || 0, gname: p.guess ? this.info(p.guess).name : '', gplace: (p.guess && this.outs.find(o => o.id === p.guess) || {}).place || 0, left: this.alive.length, endIn: this.end - this.now() };
    if (s === 'guess' && !me) m.list = this.ids.map(i => { const q = this.info(i); return [i, q.name, q.look, q.dept]; });
    if (s === 'out') m.outs = this.lastOut.map(o => [this.info(o.id).name, o.place]); if (this.champ) m.champ = this.info(this.champ).name;
    if (s === 'play' && inn) m.g = G === 'stars' || G === 'teeth' ? { pick: d.pick[p.id] ?? -1, taken: d.all ? [] : Object.values(d.pick), n: this.alive.length, all: !!d.all, ok: G === 'stars' ? d.open.includes(d.pick[p.id]) : d.down.includes(d.pick[p.id]), now: G === 'teeth' && d.pick[p.id] === d.last, bad: d.losers ? d.losers.includes(p.id) : false } : G === 'rope' ? { stage: d.stage, pick: d.pick[p.id] ?? -1, taken: Object.values(d.pick), n: this.alive.length, pulled: d.pull.includes(p.id), wait: Math.max(0, this.x.turn - this.now()) }
      : G === 'balloon' ? { turn: !d.losers && !d.left && this.turn() === p.id, busy: !!d.left, air: d.air, wait: Math.max(0, this.x.turn - this.now()), end: !!d.losers }
      : G === 'bridge' ? { sel: d.sel[p.id] ?? -1, step: d.step, go: !!d.go, wait: Math.max(0, this.x.turn - this.now()), end: !!d.losers } : G === 'wheel' ? { turn: !d.losers && this.turn() === p.id && !(p.id in d.val), val: d.val[p.id] || 0, wait: Math.max(0, this.x.turn - this.now()), end: !!d.losers } : { turn: !d.busy && !d.crack && this.turn() === p.id, busy: !!d.busy, mine: d.who === p.id, down: d.down, crack: !!d.crack, win: d.win === p.id, wait: Math.max(0, this.x.turn - this.now()) };
    if (this.bonus && (s === 'bonus' || s === 'bdraw' || s === 'sum')) { const b = this.bonus, shown = !!this.x.shown || b.given, R_ = b.right || []; m.bonus = { right: R_.includes(p.id), n: R_.length, skip: b.skip.includes(p.id), win: shown && b.win === p.id, shown, name: shown && b.win ? this.info(b.win).name : '', here: b.here, given: b.given, prize: this.bonusPrize }; }
    return m;
  }
  dump() { const keep = ['guess', 'closed', 'out', 'champ', 'bonus', 'bdraw', 'sum'].includes(this.s); return { ids: this.ids, bonusPrize: this.bonusPrize, log: this.log, blog: this.blog, live: this.on ? { s: keep ? this.s : 'intro', alive: this.alive, outs: this.outs, lastOut: this.lastOut, champ: this.champ, bonus: this.bonus, rounds: this.rounds } : null }; }
  restore(d) { if (!d) return; this.ids = d.ids || []; this.bonusPrize = d.bonusPrize || ''; this.log = d.log; this.blog = d.blog; if (d.live) { Object.assign(this, d.live); this.t0 = this.now() - 60000; this.end = this.now() + 60000; this.g.phase = 'fin'; if (this.s === 'bdraw') this.x.shown = true; } }
}

class Game {
  constructor(toPhone, toHost) {
    this.toPhone = toPhone; this.toHost = toHost;
    this.players = new Map(); this.next = 1; this.phase = 'lobby'; this.race = 0;
    this.racers = new Set(); this.rows = []; this.final = false; this.dur = 20000; this.go = 0;
    this.dirty = true; this.ver = 0; this.unbind = () => {}; this.mode = 'tap'; this.roster = false; this.listAll = true; this.wins = []; this.lot = null; this.save = () => {};
    this.fin = new Final(this);
    this.prizes = Array.from({ length: 10 }, () => ''); // prizes[0] is 1st prize
    this.tick = setInterval(() => this.beat(), 100); this.beats = 0;
  }
  static MAX_RATE = 20; // taps per second; anything faster is an auto-clicker
  static MAX_PLAYERS = 1000;
  static MAX_PRIZES = 100;
  clean(s, max = 20) { return String(s || '').replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim().slice(0, max); }
  // ---- staff list: one line per person, 'name' or 'name, department' (a paste from Excel works) ----
  loadRoster(text) {
    if (this.phase !== 'lobby') return { ok: false, why: 'กลับหน้ารอก่อน' };
    const seen = new Set(), rows = [], rep = [];
    for (const line of String(text).split(/\r?\n/)) {
      const c = line.split(/\t|,/).map(x => this.clean(x, 40)), name = c[0], dept = c[1] || ''; if (!name || (!rows.length && /^(name|ชื่อ|ชื่อ-สกุล|ชื่อ-นามสกุล)$/i.test(name))) continue;
      const k = (name + '|' + dept).toLowerCase(); if (seen.has(k)) { rep.push(name); continue; } seen.add(k); rows.push([name, dept]);
    }
    if (rows.length > Game.MAX_PLAYERS) return { ok: false, why: `รายชื่อมากเกินไป (${rows.length}) สูงสุด ${Game.MAX_PLAYERS} ชื่อ` };
    for (const p of this.players.values()) if (p.on) this.toPhone(p.id, { t: 'again' });
    this.players.clear(); this.next = 1; this.wins = []; this.fin.ids = []; this.fin.log = this.fin.blog = null; this.roster = rows.length > 0;
    for (const [n, d] of rows) this.add(n, d);
    this.dirty = true; this.save(); this.tell(); return { ok: true, n: rows.length, rep };
  }
  add(name, dept) { const num = this.next++, p = { id: num, num, name, dept, token: null, look: (num * 12347 + this.seed()) % 27000, n: 0, last: 0, on: false, gone: '' }; this.players.set(num, p); return p; }
  find(q) { q = this.clean(q).toLowerCase(); if (!this.roster || q.length < 2) return []; return [...this.players.values()].filter(p => p.name.toLowerCase().includes(q)).slice(0, 8).map(p => ({ id: p.id, name: p.name, dept: p.dept, taken: !!p.token })); }
  claim(id) { const p = this.players.get(id); if (!this.roster || !p || p.token) return null; p.token = Game.token(); this.save(); return p; }
  setPrizes(a) { if (!Array.isArray(a) || a.length < 1 || a.length > Game.MAX_PRIZES) return false; if (a.length < this.prizes.length && this.wins.some(w => w.ok && w.place > a.length)) return false; this.prizes = a.map(x => this.clean(x, 60)); this.save(); this.tell(); return true; }
  // ---- prize draw ----
  static rnd(n) { const a = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; }
  eligible() { return [...this.players.values()].filter(p => !p.gone && (this.listAll || p.on)); }
  nextPrize() { for (let k = this.prizes.length; k >= 1; k--) if (!this.wins.some(w => w.place === k && w.ok)) return k; return 0; }
  idle() { return this.phase === 'lobby' || this.phase === 'picked' || this.phase === 'end' || (this.phase === 'won' && this.lot.status !== 'call'); }
  draw(quick) {
    const place = this.nextPrize(), L = this.eligible(); if (!place || L.length < 2) return false;
    // The whole result is decided here, by an even random shuffle. The show only plays it back.
    const o = L.map(p => p.id); for (let i = o.length - 1; i > 0; i--) { const j = Game.rnd(i + 1);[o[i], o[j]] = [o[j], o[i]]; }
    const N = o.length, big = place <= 3 && !quick, S = big
      ? [[4, N * .6], [7.5, N * .35], [11, 50], [15, 32], [19, 20], [23, 10], [27, 9], [30.5, 8], [34, 7], [37.5, 6], [41, 5], [44.5, 4], [48, 3]]
      : [[3, N * .4], [6, 40], [9, 12], [12, 5], [15, 3]];
    let cur = N, prev = ''; const plan = [];
    for (const [at, to0] of S) { const to = Math.max(Math.min(3, N - 1), Math.round(to0)); if (to >= cur) continue; const one = cur - to === 1, K = (one ? ['croc', 'balloon', 'whirl', 'wave'] : ['whirl', 'croc', 'wave']).filter(k => k !== prev); prev = K[Game.rnd(K.length)]; plan.push({ at: at * 1000, kind: prev, out: o.slice(to, cur), left: to }); cur = to; }
    const last = plan.length ? plan[plan.length - 1].at : 0, w = this.players.get(o[0]);
    this.lot = { place, prize: this.prizes[place - 1], big, N, plan, finals: o.slice(0, cur), dark: last + (big ? 10500 : 5500), reveal: last + (big ? 14500 : 8200), winner: w.id, name: w.name, dept: w.dept || '', num: w.num, look: w.look, status: '', here: false, step: 0, left: N, outs: new Map() };
    this.entries = new Set(o); this.phase = 'prize'; this.go = Date.now() + (big ? 6500 : 4000); this.tell(); return true;
  }
  swim() { // Opening of Lucky Draw 2: the prize draw race from Lucky Draw 1, stopped when 10 are left
    const L = this.eligible(); if (this.mode !== 'fin' || !this.idle() || L.length < 11) return; const o = L.map(p => p.id); for (let i = o.length - 1; i > 0; i--) { const j = Game.rnd(i + 1);[o[i], o[j]] = [o[j], o[i]]; }
    const N = o.length, plan = []; let cur = N, prev = ''; for (const [at, to0] of [[4, N * .6], [7.5, N * .35], [11, 70], [14.5, 40], [18, 20], [27, 10]]) { const to = Math.max(10, Math.round(to0)); if (to >= cur) continue; const K = ['whirl', 'croc', 'wave'].filter(k => k !== prev); prev = K[Game.rnd(K.length)]; plan.push({ at: at * 1000, kind: prev, out: o.slice(to, cur), left: to }); cur = to; }
    this.lot = { qual: true, place: 0, prize: '', big: true, N, plan, finals: o.slice(0, 10), dark: 1e9, reveal: plan.at(-1).at + 5200, winner: 0, name: '', status: '', step: 0, left: N, outs: new Map() }; this.entries = new Set(o); this.phase = 'prize'; this.go = Date.now() + 5000; this.tell();
  }
  picked(ids) { this.fin.ids = ids.slice(0, 10); this.phase = 'picked'; this.save(); this.tell(); }
  resolve(ok) {
    const l = this.lot; if (this.phase !== 'won' || l.status !== 'call') return;
    const p = this.players.get(l.winner); if (p) p.gone = ok ? 'won' : 'absent';
    this.wins.push({ place: l.place, prize: l.prize, id: l.winner, name: l.name, dept: l.dept, num: l.num, look: l.look, ok, at: new Date().toISOString() });
    l.status = ok ? 'claimed' : 'absent'; this.dirty = true; this.save();
    if (ok || !this.draw(true)) this.tell();
  }
  here(id) { if (this.phase === 'won' && this.lot.status === 'call' && id === this.lot.winner && !this.lot.here) { this.lot.here = true; this.tell(); } }
  cheer(id) { const p = this.players.get(id), now = Date.now(); if (p && (this.phase === 'draw' || this.phase === 'fin') && now - (p.ch || 0) > 200) { p.ch = now; this.cheers = (this.cheers || 0) + 1; } }
  putBack(id) { const p = this.players.get(id); if (p && p.gone && this.idle()) { if (p.gone === 'won') return; p.gone = ''; this.dirty = true; this.save(); } }
  clearWins() { if (!this.idle()) return; this.wins = []; for (const p of this.players.values()) p.gone = ''; this.dirty = true; this.save(); this.phase = 'lobby'; this.tell(); }
  setMode(m) { if (!this.idle() || (m !== 'tap' && m !== 'lot' && m !== 'fin')) return; this.mode = m; this.save(); this.phase = 'lobby'; this.final = false; this.racers.clear(); this.tell(); }
  dump() { return { mode: this.mode, roster: this.roster, next: this.next, seed: this.seed(), prizes: this.prizes, wins: this.wins, fin: this.fin.dump(), hist: this.hist || [], players: [...this.players.values()].map(({ id, num, name, dept, token, look, gone, guess, score, bot, rate }) => ({ id, num, name, dept, token, look, gone, guess, score, bot, rate })), bots: this.bots || 0 }; }
  restore(d) { this.roster = !!d.roster; this.next = d.next; this._s = d.seed; this.prizes = d.prizes; this.wins = d.wins; for (const p of d.players) this.players.set(p.id, { ...p, n: 0, last: 0, on: !!p.bot }); this.bots = d.bots || 0; this.mode = d.mode === 'lot' || d.mode === 'fin' ? d.mode : 'tap'; this.hist = d.hist || []; this.dirty = true; this.fin.restore(d.fin); }
  join(name, token) {
    let p = token && [...this.players.values()].find(q => q.token === token);
    name = this.clean(name);
    if (!p) {
      if (this.roster || !name || this.players.size >= Game.MAX_PLAYERS) return null;
      p = this.add(name, ''); p.token = Game.token(); this.save();
    } else if (name && !this.roster) p.name = name;
    p.on = true; this.dirty = true;
    if (this.phase === 'count' && !this.final && !this.racers.has(p.id)) { p.n = 0; p.last = 0; this.racers.add(p.id); }
    return p;
  }
  // ---- bots: fake players for rehearsal. They join, tap, cheer and guess like a person. ----
  addBots(n) {
    if (!this.idle()) return; n = Math.max(1, Math.min(300, +n || 0)); const names = ['ไข่ต้ม','ก้อนเมฆ','เจ้าตูบ','ส้มโอ','ชาเย็น','ข้าวปั้น','มะม่วง','ถั่วงอก','ปลาทู','ขนมครก','ลูกชิ้น','แตงโม','กะทิ','ข้าวเหนียว','บัวลอย','ทองหยิบ','ฝอยทอง','มะพร้าว','น้ำแข็ง','ขนุน'];
    for (let i = 0; i < n && this.players.size < Game.MAX_PLAYERS; i++) { this.bots = (this.bots || 0) + 1; const p = this.add('บอท ' + names[(this.bots - 1) % names.length] + ' ' + this.bots, 'บอท'); p.bot = true; p.token = 'bot' + Game.token(); p.on = true; p.rate = 4 + Math.random() * 7; }
    this.dirty = true; this.save(); this.tell();
  }
  removeBots() {
    if (!this.idle()) return; for (const p of [...this.players.values()]) if (p.bot) { this.players.delete(p.id); this.racers.delete(p.id); }
    this.wins = this.wins.filter(w => this.players.has(w.id)); this.rows = this.rows.filter(r => this.players.has(r.id)); this.dirty = true; this.save(); this.tell();
  }
  // ---- after the event: everyone out, winners and race results cleared. Staff list and prizes stay. ----
  resetPlayers() {
    if (!this.idle()) return false;
    for (const p of [...this.players.values()]) { if (this.roster && !p.bot) { p.token = null; p.on = false; p.gone = ''; p.guess = 0; } else this.players.delete(p.id); }
    if (!this.roster) this.next = 1;
    this.wins = []; this.rows = []; this.racers.clear(); this.hist = []; this.final = false; this.phase = 'lobby'; this.bots = 0;
    this.dirty = true; this.save(); this.tell(); return true;
  }
  botBeat(now) {
    const B = [...this.players.values()].filter(p => p.bot); if (!B.length) return;
    if (this.phase === 'race' || this.phase === 'finish') {
      const t = Math.min(this.dur, now - this.go);
      for (const p of B) if (this.racers.has(p.id) && t > 300) { const n = Math.floor((t - 300) / 1000 * p.rate * (0.93 + 0.07 * Math.sin(now / 900 + p.id))); if (n > p.n) { p.n = n; p.last = t; } }
    }
    if (this.phase === 'lobby' && Math.random() < 0.3) this.hop(B[Math.floor(Math.random() * B.length)].id);
    if ((this.phase === 'draw' || this.phase === 'fin') && Math.random() < 0.5) this.cheer(B[Math.floor(Math.random() * B.length)].id);
    if (this.phase === 'fin' && this.fin.s === 'guess' && this.fin.ids?.length) for (const p of B) if (!p.guess && !this.fin.ids.includes(p.id) && Math.random() < 0.08) this.fin.input(p.id, 'guess', this.fin.ids[Math.floor(Math.random() * this.fin.ids.length)]);
  }
  static token() { let s = ''; for (let i = 0; i < 4; i++) s += Math.random().toString(36).slice(2, 10); return s; }
  seed() { return this._s ??= Math.floor(Math.random() * 27000); }
  hop(id) { const p = this.players.get(id), now = Date.now(); if (p && this.phase === 'lobby' && now - (p.hop || 0) > 350) { p.hop = now; (this.hops ??= []).push(id); } }
  hello(p) {
    this.toPhone(p.id, { t: 'me', id: p.id, num: p.num, name: p.name, look: p.look, token: p.token });
    this.toPhone(p.id, this.phoneState(p));
  }
  leave(id) { const p = this.players.get(id); if (p && !p.bot) { p.on = false; this.dirty = true; if (this.phase === 'fin') this.fin.leave(id); } }
  kick(id) { // on a staff list the first removal only frees the name, so another phone can take it
    const q = this.players.get(id); if (!q || this.phase === 'prize' || this.phase === 'draw' || this.phase === 'won' || this.phase === 'fin') return;
    if (this.roster && q.token) { this.toPhone(id, { t: 'kicked' }); this.unbind(id); q.token = null; q.on = false; this.racers.delete(id); this.dirty = true; this.save(); return; }
    this.toPhone(id, { t: 'kicked' }); this.unbind(id); this.players.delete(id); this.racers.delete(id); this.dirty = true; this.save();
  }
  phoneState(p) {
    if (this.phase === 'fin') return this.fin.phone(p);
    if (this.phase === 'picked') return { t: 'phase', phase: 'picked', race: 'K', in: this.fin.ids.includes(p.id) };
    if (this.phase === 'prize' || this.phase === 'draw' || this.phase === 'won') { const l = this.lot, o = l.outs.get(p.id); return { t: 'phase', phase: this.phase, race: 'L' + l.place + '-' + this.wins.length, place: l.place, qual: !!l.qual, prize: l.prize, in: this.entries.has(p.id), gone: p.gone, left: l.left, out: o || null, startIn: this.go - Date.now(), ...(this.phase === 'won' ? { win: l.winner === p.id, name: l.name, status: l.status, here: l.here } : {}) }; }
    const now = Date.now(), r = this.rows.find(x => x.id === p.id);
    return { t: 'phase', phase: this.phase, race: this.race, final: this.final, dur: this.dur, in: this.racers.has(p.id), mode: this.mode,
      startIn: this.go - now, n: p.n, last: p.last, rank: r ? r.rank : 0, of: this.rows.length };
  }
  hostState() {
    return { t: 'phase', phase: this.phase, race: this.race, final: this.final, dur: this.dur, startIn: this.go - Date.now(), rows: this.rows, ver: this.ver, mode: this.mode, prizes: this.prizes, wins: this.wins, next: this.nextPrize(), nbots: [...this.players.values()].filter(p => p.bot).length, nplayers: this.players.size, elig: this.eligible().length, roster: this.roster, listAll: this.listAll, fin: this.mode === 'fin' ? this.fin.host() : null,
      lot: this.phase === 'prize' || this.phase === 'draw' || this.phase === 'won' ? { ...this.lot, outs: undefined } : null };
  }
  list() { return { t: 'players', list: [...this.players.values()].map(p => [p.id, p.num, p.name, p.look, p.on ? 1 : 0, p.gone || '', p.token ? 1 : 0, p.bot ? 1 : 0]) }; }
  tell() { this.ver++; this.toHost(this.hostState()); for (const p of this.players.values()) if (p.on) this.toPhone(p.id, this.phoneState(p)); }
  start(sec, final) {
    if (this.mode !== 'tap' || (this.phase !== 'lobby' && this.phase !== 'end')) return;
    let ids = [...this.players.values()].filter(p => p.on).map(p => p.id);
    if (final) { const top = this.rows.slice(0, 10).map(r => r.id); ids = ids.filter(i => top.includes(i)); }
    if (!ids.length) return;
    this.dur = Math.min(60, Math.max(5, +sec || 20)) * 1000; this.final = !!final; this.race++;
    this.racers = new Set(ids); this.rows = [];
    for (const i of ids) { const p = this.players.get(i); p.n = 0; p.last = 0; }
    this.phase = 'count'; this.go = Date.now() + 4000; this.tell();
  }
  taps(id, race, n, last) {
    const p = this.players.get(id);
    if (!p || race !== this.race || !this.racers.has(id) || (this.phase !== 'race' && this.phase !== 'finish')) return;
    if (!Number.isInteger(n) || n <= p.n) return;
    const t = Math.min(this.dur, Date.now() - this.go + 400);
    const cap = Math.ceil(Math.max(0, t) * Game.MAX_RATE / 1000);
    if (n > cap + 10) p.bad = race; // no human taps this fast: out of this race
    if (p.bad === race) { p.n = 0; return; }
    const v = Math.min(n, cap);
    if (v > p.n) { p.n = v; p.last = Math.min(this.dur, Math.max(0, +last || 0)); }
  }
  ranked() {
    // Most taps wins. Same number of taps: whoever got there first.
    return [...this.racers].map(i => this.players.get(i)).filter(Boolean)
      .sort((a, b) => b.n - a.n || a.last - b.last || a.num - b.num)
      .map((p, i) => ({ id: p.id, num: p.num, name: p.name, look: p.look, n: p.n, rank: i + 1 }));
  }
  lobby() { if (this.idle()) { this.phase = 'lobby'; this.final = false; this.racers.clear(); this.tell(); } }
  beat() {
    const now = Date.now(); this.beats++;
    if (this.dirty && this.beats % 3 === 0) { this.dirty = false; this.toHost(this.list()); }
    if (this.hops?.length) this.toHost({ t: 'hop', ids: this.hops.splice(0) });
    if (this.cheers && this.beats % 3 === 0) { this.toHost({ t: 'cheer', n: this.cheers }); this.cheers = 0; }
    this.botBeat(now);
    if (this.phase === 'fin') this.fin.beat(now);
    if (this.phase === 'prize' && now >= this.go) { this.phase = 'draw'; this.tell(); }
    if (this.phase === 'draw') {
      const l = this.lot, t = now - this.go, s = l.plan[l.step];
      if (s && t >= s.at + 900) { // phones hear it just after the big screen shows it
        l.step++; l.left = s.left; s.out.forEach((id, i) => l.outs.set(id, { kind: s.kind, rank: s.left + i + 1 }));
        for (const p of this.players.values()) if (p.on) this.toPhone(p.id, { t: 'lot', left: l.left, out: l.outs.get(p.id) || null });
      }
      if (l.qual) { if (t >= l.reveal) return this.picked(l.finals); }
      else if (t >= l.reveal) { this.phase = 'won'; l.status = 'call'; l.left = 1; this.tell(); }
    }
    if (this.phase === 'count' && now >= this.go) { this.phase = 'race'; this.toHost(this.hostState()); }
    if (this.phase === 'race' && now >= this.go + this.dur) { this.phase = 'finish'; this.toHost(this.hostState()); }
    if (this.phase === 'finish' && now >= this.go + this.dur + 1800) { this.rows = this.ranked(); this.phase = 'end'; (this.hist ??= []).push({ race: this.race, final: this.final, at: new Date().toISOString(), rows: this.rows.map(({ rank, num, name, n }) => ({ rank, num, name, n })) }); if (this.hist.length > 50) this.hist.shift(); this.save(); this.tell(); return; }
    if (this.phase === 'count' || this.phase === 'race' || this.phase === 'finish') {
      if (this.phase !== 'count' || this.beats % 3 === 0) this.toHost({ t: 'pos', p: [...this.racers].map(i => [i, this.players.get(i)?.n || 0]) });
      if (this.phase === 'race' && this.beats % 7 === 0) {
        const r = this.ranked();
        for (const x of r) this.toPhone(x.id, { t: 'rank', rank: x.rank, of: r.length });
      }
    }
  }
}
const PHONE="<!DOCTYPE html><html lang=\"th\"><head><meta charset=\"utf-8\"><title>แข่งเป็ดนิ้วไว มือถือ</title>\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no\">\n<link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Prompt:wght@500;600;700;800&display=swap\" media=\"print\" onload=\"this.media='all'\">\n<style>\n*{box-sizing:border-box;min-width:0;-webkit-tap-highlight-color:transparent}html,body{height:100%;margin:0;overflow:hidden;overscroll-behavior:none}\nbody{background:radial-gradient(80% 45% at 5% 0,rgba(255,201,40,.4),transparent),radial-gradient(80% 45% at 100% 10%,rgba(255,61,113,.26),transparent),radial-gradient(90% 50% at 90% 100%,rgba(91,91,247,.3),transparent),#f7f8fc;color:#11131a;font:500 19px/1.35 Prompt,Loma,Thonburi,sans-serif;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}body.win{background:#00a884;color:#fff}\nsection{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:14px;padding:20px}section.on{display:flex}section.on>*{animation:r .5s cubic-bezier(.2,1.4,.35,1) both}section.on>*:nth-child(2){animation-delay:.06s}section.on>*:nth-child(3){animation-delay:.12s}section.on>*:nth-child(4){animation-delay:.18s}@keyframes r{0%{transform:translateY(40px) scale(.9);opacity:0}}\nh1{font-size:44px;font-weight:800;line-height:1.15;letter-spacing:-.02em;margin:0}p{margin:0}.m{opacity:.72}\ninput{width:100%;max-width:360px;min-height:68px;font:700 26px Prompt,Loma,sans-serif;border:0;border-radius:99px;text-align:center;color:#11131a;background:#fff;box-shadow:0 8px 28px rgba(17,19,26,.12);user-select:text;-webkit-user-select:text}\nbutton{font:700 22px Prompt,Loma,sans-serif;border:0;cursor:pointer;color:inherit}.go{width:100%;max-width:360px;min-height:64px;border-radius:99px;background:#11131a;color:#fff;box-shadow:0 12px 30px rgba(17,19,26,.25);transition:transform .12s}.go:active{transform:scale(.96)}\ncanvas{display:block}.dk{width:min(74vw,42vh);height:min(74vw,42vh);filter:drop-shadow(0 18px 24px rgba(17,19,26,.2))}#mine{background:none;padding:0}#mine.j canvas{animation:j .4s}@keyframes j{40%{transform:translateY(-44px) rotate(-10deg) scale(1.06)}}\n.pill{background:#11131a;color:#fff;border-radius:99px;padding:6px 24px;font-weight:700}\n#count{background:#5b5bf7;color:#fff}#cd{font-size:min(60vw,50vh);font-weight:800;line-height:1}\n#race{padding:0;background:#2fb4ee;color:#fff;transition:background .4s;touch-action:none}#race.h1{background:#ff9a1a}#race.h2{background:#ff3d71}#race.on>*{animation:none}\n#tap{position:absolute;inset:0;width:100%;height:100%;background:none;touch-action:none;overflow:hidden}#hud{position:absolute;left:16px;right:16px;top:16px;display:flex;justify-content:space-between;align-items:center;pointer-events:none;font-weight:800;font-size:24px}#hud span{background:rgba(17,19,26,.28);border-radius:99px;padding:6px 20px;font-variant-numeric:tabular-nums}\n#tb{position:absolute;left:0;top:0;height:8px;width:100%;background:#fff;transform-origin:left;pointer-events:none}#n{position:absolute;left:0;right:0;top:11%;font-size:min(34vw,24vh);font-weight:800;line-height:1.1;letter-spacing:-.04em;pointer-events:none;font-variant-numeric:tabular-nums}\n#rd{position:absolute;left:50%;top:58%;width:min(78vw,46vh);height:min(78vw,46vh);margin:calc(min(78vw,46vh)/-2) 0 0 calc(min(78vw,46vh)/-2);pointer-events:none;transition:transform .09s}#rd.d{transform:scale(1.1,.88) translateY(8%)}#hint{position:absolute;left:0;right:0;bottom:5%;font-size:30px;font-weight:800;pointer-events:none}\n.rp{position:absolute;width:40px;height:40px;margin:-20px;border-radius:50%;border:6px solid #fff;pointer-events:none;animation:rp .5s ease-out both}@keyframes rp{100%{transform:scale(6);opacity:0;border-width:1px}}\n.num{font-size:min(44vw,30vh);font-weight:800;line-height:1;letter-spacing:-.05em}\n#found{width:100%;max-width:360px;display:grid;gap:8px;max-height:44vh;overflow:auto}#found button{background:#fff;border-radius:22px;padding:12px 20px;text-align:left;font-size:20px;box-shadow:0 6px 18px rgba(17,19,26,.1);animation:r .3s both}#found small{display:block;font-weight:500;font-size:15px;opacity:.65}#found button:disabled{opacity:.45}\n#lot{background:#5b5bf7;color:#fff;transition:background .4s}#lot.few{background:#ff7a1a}#lot.last{background:#ff3d71}#lot.out{background:#3c4257}#lot.win{background:#ffc928;color:#11131a}#lt{font-size:46px;font-weight:800;line-height:1.15}#ld{background:none;padding:0}#lot.out #ld canvas{filter:grayscale(.9);transform:rotate(168deg) scale(.8)}#lot.hit #ld canvas{animation:j .45s}#ll{font-size:26px;font-weight:700}#lot .go{background:#11131a;color:#fff}.ht{position:absolute;width:26px;height:26px;border-radius:50%;background:#ff3d71;pointer-events:none;animation:ht .8s ease-out both}@keyframes ht{100%{transform:translateY(-220px) scale(.4);opacity:0}}\n#fin{background:#5b5bf7;color:#fff;transition:background .4s;gap:12px}#fin.gold{background:#ffc928;color:#11131a}#fin.red{background:#ff3d71}#fin.ok2{background:#00a884}#fin.calm{background:none;color:#11131a}#fin.dark{background:#14152a}#fin h1{font-size:40px}#fin .dk{width:min(52vw,28vh);height:min(52vw,28vh)}#fs{font-size:22px;font-weight:600}#fa{width:100%;max-width:420px;display:grid;gap:10px}#fa.b{grid-template-columns:repeat(3,1fr)}#fa.b button{aspect-ratio:1;border-radius:26px;background:#fff;color:#11131a;font-size:38px;font-weight:800;box-shadow:0 8px 22px rgba(17,19,26,.2)}#fa.b button:disabled{opacity:.25}#fa.b button.me{background:#ffc928;opacity:1}\n#fa.v{grid-template-columns:1fr 1fr;gap:8px}#fa.v button{background:#fff;color:#11131a;border-radius:24px;padding:4px 10px 10px;font-size:18px;line-height:1.2;box-shadow:0 6px 18px rgba(17,19,26,.12);overflow:hidden}#fa.v canvas{width:84px;height:84px;margin:0 auto}#fa.v small{display:block;font-size:13px;opacity:.6;font-weight:500}#fa.v button.me{background:#11131a;color:#fff}#fin.vote{justify-content:flex-start;overflow:auto;padding-top:16px}#fin.vote h1{font-size:28px}#fin.vote .dk{display:none}\n#fa.t{grid-template-columns:repeat(4,1fr);gap:8px}#fa.t button{aspect-ratio:1;border-radius:22px;background:#fff;color:#11131a;font-size:28px;font-weight:800}#fa.t button:disabled{opacity:.2}#fa.t button.me{background:#ffc928;opacity:1}#fa.w{grid-template-columns:1fr 1fr}#fa.w button{min-height:19vh;border-radius:34px;background:#fff;color:#11131a;font-size:34px;font-weight:800;box-shadow:0 10px 26px rgba(17,19,26,.25)}#fa.w button:disabled{opacity:.3}#fa.w button.me{background:#ffc928;opacity:1}#fa.w button:nth-child(5){grid-column:1/3}#fa.w.five button{min-height:11vh;font-size:26px}#fa.w small{display:block;font-size:15px;font-weight:600;opacity:.6}#fa.p{grid-template-columns:repeat(3,1fr)}#fa.p button{aspect-ratio:.8;border-radius:30px;background:#ffc928;color:#11131a;font-size:60px;font-weight:800;box-shadow:0 10px 26px rgba(17,19,26,.3)}#fa.p button:disabled{opacity:.3}\n#boomf{position:fixed;inset:0;background:#05050c;z-index:8;display:none;pointer-events:none}#boomf.on{display:block;animation:bmf 5.5s both}@keyframes bmf{0%,34%{background:#05050c;opacity:1}35%{background:#fff;opacity:1}44%{background:#ffc928;opacity:1}62%{opacity:.35}80%{background:#ffc928;opacity:.9}100%{background:#ffc928;opacity:0}}\n#fa.g button{width:min(62vw,32vh);height:min(62vw,32vh);margin:0 auto;border-radius:50%;background:#ffc928;color:#11131a;font-size:34px;font-weight:800;box-shadow:0 14px 34px rgba(17,19,26,.35);touch-action:none;transition:transform .1s}#fa.g button:active,#fa.g button.h{transform:scale(.92)}#fa.g button:disabled{opacity:.3}#fin.act .dk{width:22vh;height:22vh}\n#net{position:fixed;top:10px;left:50%;transform:translateX(-50%);background:#ff3d71;color:#fff;border-radius:99px;padding:8px 20px;display:none;z-index:9;white-space:nowrap}\n@media(max-height:460px){h1{font-size:28px}section{gap:6px;padding:10px}input,.go{min-height:50px;font-size:19px}#n{top:13%;font-size:26vh}#rd{top:66%}#hint{display:none}#hud{top:14px}#hud span{font-size:19px;padding:3px 14px}body{font-size:16px}}\n@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}\n</style></head><body><div id=\"net\">กำลังเชื่อมต่อใหม่…</div>\n<section id=\"join\" class=\"on\"><canvas class=\"dk\" id=\"sample\" width=\"600\" height=\"600\"></canvas><h1>แข่งเป็ดนิ้วไว</h1><input id=\"name\" maxlength=\"20\" autocomplete=\"off\" placeholder=\"ชื่อเล่น / Nickname\"><button class=\"go\" id=\"ok\">รับเป็ดของฉัน!</button><div id=\"found\"></div></section>\n<section id=\"wait\"><button id=\"mine\" aria-label=\"กระโดด\"></button><h1 id=\"who\"></h1><p class=\"pill\" id=\"no\"></p><p class=\"m\" id=\"wm\"></p></section>\n<section id=\"count\"><p style=\"font-size:26px;font-weight:700\">เตรียมนิ้วให้พร้อม!</p><div id=\"cd\">3</div></section>\n<section id=\"race\"><button id=\"tap\" aria-label=\"แตะ\"></button><div id=\"tb\"></div><div id=\"hud\"><span id=\"rank\">แตะเลย!</span><span id=\"left\"></span></div><div id=\"n\">0</div><canvas id=\"rd\" width=\"600\" height=\"600\"></canvas><div id=\"hint\">แตะรัว ๆ ตรงไหนก็ได้!</div></section>\n<section id=\"lot\"><p class=\"pill\" id=\"lp\"></p><div id=\"lt\"></div><button id=\"ld\" aria-label=\"เชียร์\"></button><p id=\"ll\"></p><button class=\"go\" id=\"hr\" hidden>ฉันอยู่นี่!</button></section>\n<div id=\"boomf\"></div><section id=\"fin\"><p class=\"pill\" id=\"fp\"></p><h1 id=\"ft\"></h1><button id=\"fd\" aria-label=\"เชียร์\" style=\"background:none;padding:0\"></button><p id=\"fs\"></p><div id=\"fa\"></div></section>\n<section id=\"sent\"><canvas class=\"dk\" id=\"sd\" width=\"600\" height=\"600\"></canvas><h1 id=\"sh\">หมดเวลา!</h1><p class=\"m\">ลุ้นผลบนจอใหญ่</p></section>\n<section id=\"res\"><p id=\"rl\" style=\"font-weight:700\"></p><div class=\"num\" id=\"rr\"></div><h1 id=\"rn\"></h1><p id=\"rm\"></p></section>\n<script>const INK='#11131a';\nconst mix=(a,b,t)=>{const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),x=p(a),y=p(b);return'#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('')};\nconst DC=['#ffc928','#ff6f91','#6f7bff','#1fc8a5','#ff8a3d','#ffffff','#b07cff','#53b9ff','#a6d93b','#3c4257'];\n// 10 colours x 5 patterns x 12 hats x 3 eyewear x 5 neckwear x 3 moods = 27,000 different ducks\nconst LOOKS=27000;\nfunction duckParts(n){const r=k=>{const v=n%k;n=Math.floor(n/k);return v};return{c:r(10),hat:r(12),neck:r(5),pat:r(5),eye:r(3),mood:r(3)}}\nfunction hatArt(g,H){const F=(d,c)=>{g.fillStyle=c;g.fill(typeof d==='string'?new Path2D(d):d)},E=(x,y,a,b=a,r=0)=>{const p=new Path2D();p.ellipse(x,y,a,b,r,0,7);return p};\n  if(H===1){const p=new Path2D('M-15 3L0 -27L15 3Q0 9 -15 3Z');F(p,'#ff3d71');g.save();g.clip(p);g.strokeStyle='#fff';g.lineWidth=4;for(const k of[-16,-6,4]){g.beginPath();g.moveTo(-20,k+3);g.lineTo(20,k-6);g.stroke()}g.restore();F(E(0,-27,5),'#ffc928')}\n  if(H===2){F('M-18 5L-21 -15L-10 -5L0 -20L10 -5L21 -15L18 5Q0 0 -18 5Z','#ffb700');F(E(0,-4,3.2),'#e0245e');F(E(-11,-1,2.2),'#5b5bf7');F(E(11,-1,2.2),'#5b5bf7')}\n  if(H===3)for(const[x,y,c]of[[-20,7,'#fff'],[-10,0,'#ffc928'],[2,-3,'#ff5f8f'],[13,0,'#ffc928'],[22,7,'#fff']]){for(let i=0;i<5;i++)F(E(x+Math.cos(i*1.257)*4,y+Math.sin(i*1.257)*4,3.6),c);F(E(x,y,2.5),'#ff9d1f')}\n  if(H===4){F('M-21 5Q-21 -19 0 -19Q21 -19 21 5Z','#ffc928');F('M-24 3H30Q32 9 26 9H-22Q-26 8 -24 3Z','#f0a800');F('M-4 -20H4V4H-4Z','#ffdf70')} // safety helmet\n  if(H===5){F('M-34 9Q-10 -8 0 -22Q10 -8 34 9Q0 17 -34 9Z','#dcae5e');g.strokeStyle='#b98a3e';g.lineWidth=1.6;for(const k of[.35,.68]){g.beginPath();g.ellipse(0,-22+31*k,34*k,6*k,0,.15,3);g.stroke()}} // rice farmer hat\n  if(H===6){g.strokeStyle='#22303c';g.lineWidth=5;g.beginPath();g.arc(2,24,29,3.5,5.9);g.stroke();F(E(-8,24,8,11),'#ff3d71');F(E(-8,24,4.5,7),'#ff8fae')}\n  if(H===7){F('M-20 6Q-20 -15 1 -15Q20 -15 20 6Z','#5b5bf7');F('M14 2Q36 1 39 9Q26 11 14 7Z','#3a3ad0');F(E(0,-15,3),'#3a3ad0')}\n  if(H===8)for(let i=0;i<5;i++)F(E(-15+i*8,-5-Math.sin(i*.8)*8,6,12,-.35+i*.14),['#ff3d71','#ff7a1a','#ffc928','#1fc8a5','#5b5bf7'][i]); // mohawk\n  if(H===9){F('M-15 2Q-28 -16 -13 -22Q-8 -33 2 -27Q15 -33 18 -20Q29 -12 16 2Z','#fff');F('M-16 0H17V9Q0 13 -16 9Z','#eef0f7')} // chef\n  if(H===10){F('M-12 3V-26H14V3Z','#22242e');F('M-12 -7H14V0H-12Z','#ff3d71');F(E(1,4,26,5),'#22242e')}\n  if(H===11){F('M0 2Q-4 -12 -12 -18Q-2 -20 2 -10Q6 -24 16 -22Q10 -12 6 2Z','#12a150')} // sprout\n}\n// Face pressed flat against the glass. Box 200 x 200.\nfunction splatArt(g,s,n,t=0){const L=duckParts(n),C=DC[L.c],dark=L.c===9,E=(x,y,a,b,c,r=0)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,a,b,r,0,7);g.fill()};g.save();g.scale(s/200,s/200);g.lineCap='round';\n  const sh=mix(C,'#3a1a5c',L.c===5?.14:.22),lt=mix(C,'#ffffff',dark?.18:.3);E(26,122,30,15,sh,-.7);E(174,122,30,15,sh,.7);for(const k of[-1,1])for(let i=0;i<3;i++)E(100+k*(88+i*5),100+i*13,15,6,sh,k*(-.5+i*.3));E(100,134,66,54,C);E(100,146,46,34,lt);E(100,72,62,50,C);E(100,84,46,30,lt);E(72,190,17,9,'#ff8126',-.3);E(128,190,17,9,'#ff8126',.3);\n  E(74,62,21,24,'#fff');E(126,62,21,24,'#fff');E(79+Math.sin(t*9)*3,65,7,9,INK);E(119+Math.cos(t*8)*3,58,7,9,INK);if(L.eye===1){g.fillStyle='#16161f';g.save();g.translate(100,46);g.rotate(.22);g.beginPath();g.roundRect(-46,-8,42,24,9);g.roundRect(6,-8,42,24,9);g.fill();g.fillRect(-10,-4,22,6);g.restore()}\n  g.fillStyle=L.c===4?'#ffd23f':'#ff8126';g.beginPath();g.ellipse(100,98,38,17,.06,0,7);g.fill();g.strokeStyle='rgba(120,30,0,.5)';g.lineWidth=4;g.beginPath();g.moveTo(66,98);g.quadraticCurveTo(84,106,100,98);g.quadraticCurveTo(118,90,134,99);g.stroke();E(54,90,11,8,'rgba(255,80,110,.45)');E(146,90,11,8,'rgba(255,80,110,.45)');\n  g.save();g.translate(106,28);g.rotate(.28);g.scale(1.55,1.25);hatArt(g,L.hat===6?0:L.hat);g.restore();g.restore()}\n// Faces right. Box 120 x 120; the waterline sits near y = 100.\nfunction drawDuck(g,s,n,o={}){\n  const L=duckParts(n),C=DC[L.c],dark=L.c===9,sh=mix(C,'#3a1a5c',L.c===5?.14:.24);g.save();g.scale(s/120,s/120);g.lineCap=g.lineJoin='round';\n  const F=(d,c)=>{g.fillStyle=c;g.fill(typeof d==='string'?new Path2D(d):d)},E=(x,y,a,b=a,r=0)=>{const p=new Path2D();p.ellipse(x,y,a,b,r,0,7);return p},G=(c,a,b)=>{const q=g.createLinearGradient(0,a,0,b);q.addColorStop(0,mix(c,'#ffffff',dark?.16:.3));q.addColorStop(.5,c);q.addColorStop(1,mix(c,'#3a1a5c',L.c===5?.12:.2));return q};\n  const body=new Path2D('M7 60Q4 50 12 53Q24 63 42 59Q56 55 72 60Q101 64 101 82Q101 106 58 106Q12 106 7 60Z');\n  F(body,G(C,50,108));g.save();g.clip(body);const A=mix(C,dark?'#ffffff':'#ffffff',dark?.3:.55),B=[ '#ffffff','#ffe08a','#ffffff','#fff3b0','#fff0d6','#ff9fb5','#ffe27a','#ffffff','#fff6c2','#ffc928'][L.c];\n  if(L.pat===1)for(const[x,y,r]of[[22,78,6],[36,94,7],[70,74,5],[84,90,7],[60,97,4],[92,74,4],[14,94,4]])F(E(x,y,r),B); // spots\n  if(L.pat===2){g.strokeStyle=B;g.lineWidth=6;for(const x of[10,26,42,78,94]){g.beginPath();g.moveTo(x,50);g.quadraticCurveTo(x+9,80,x-2,110);g.stroke()}} // stripes\n  if(L.pat===3)F('M0 92Q14 84 28 92T56 92T84 92T112 92V112H0Z',B); // two-tone\n  if(L.pat===4)for(const[x,y,r]of[[20,82,7],[84,78,6],[72,96,6],[36,98,5]]){let d='';for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,q=i%2?r*.45:r;d+=(i?'L':'M')+(x+Math.cos(a)*q)+' '+(y+Math.sin(a)*q)}F(d+'Z',B)} // stars\n  g.restore();\n  F('M28 72Q46 60 66 71Q64 90 46 91Q30 90 28 72Z',sh);F('M30 71Q47 61 64 71Q60 84 46 85Q33 84 30 71Z',mix(C,'#ffffff',dark?.2:.22));\n  const head=E(78,40,25,24);F(head,G(C,14,66));F(E(69,27,10,5,-.5),'rgba(255,255,255,.35)');\n  // neckwear\n  if(L.neck===1){F('M57 57Q76 68 97 55L98 63Q76 76 56 65Z','#e0245e');F('M60 64L50 84L62 81L66 67Z','#b81549')}\n  if(L.neck===2){F('M77 66L63 58V75Z','#5b5bf7');F('M77 66L91 58V75Z','#5b5bf7');F(E(77,66,4.5),'#3a3ad0')}\n  if(L.neck===3){g.strokeStyle='#ffb700';g.lineWidth=4.5;g.beginPath();g.arc(77,48,20,.5,2.65);g.stroke();F(E(77,71,7),'#ffc928');F(E(77,71,3.6),'#e89a00')}\n  if(L.neck===4){const p=new Path2D();p.ellipse(54,93,51,13,0,0,7);F(p,'#ffffff');g.save();g.clip(p);for(let i=0;i<5;i++)F(`M${6+i*24} 78h12l-4 32h-12z`,'#ff3d71');g.restore()}\n  // beak\n  const bk=dark?'#ffb01f':L.c===4?'#ffd23f':'#ff8126';F('M96 40Q117 37 117 46Q113 54 95 52Z',bk);if(L.mood===1||o.go){F('M95 50Q108 53 111 50Q110 62 97 59Z',mix(bk,'#a02a00',.3))}\n  F(E(73,51,5.5,4),'rgba(255,90,120,.45)');\n  // eyes\n  if(L.eye===1){F('M72 30H103V36Q102 46 94 46Q87 46 86 37H84Q83 46 77 46Q71 46 71 34Z','#16161f');F('M56 31H74V35H56Z','#16161f');F('M88 34H94L90 42Q88 40 88 34Z','rgba(255,255,255,.4)')}\n  else{if(L.mood===2){g.strokeStyle=dark?'#fff':INK;g.lineWidth=3.6;g.beginPath();g.arc(85,39,6,3.4,6);g.stroke()}else{if(dark)F(E(85,36,8.4,9.4),'#fff');F(E(85,36,6,7.4),INK);F(E(83,33,2.4),'#fff');F(E(87,39,1.2),'rgba(255,255,255,.8)')}\n    if(L.eye===2){g.strokeStyle='#22303c';g.lineWidth=5;g.beginPath();g.moveTo(54,32);g.lineTo(74,33);g.stroke();g.lineWidth=4;g.strokeStyle='#ff7a1a';g.stroke(E(86,36,12,11));F(E(86,36,11,10),'rgba(120,220,255,.35)')}}\n  // hats\n  g.save();g.translate(74,18);g.rotate(-.1);hatArt(g,L.hat);\n  g.restore();\n  if(o.num!=null){const t=String(o.num);g.font=`800 ${t.length>3?17:21}px Prompt,Loma,sans-serif`;g.textAlign='center';g.textBaseline='middle';const w=Math.max(28,g.measureText(t).width+12);g.fillStyle='#fff';g.beginPath();g.roundRect(46-w/2,66,w,25,12.5);g.fill();g.fillStyle=INK;g.fillText(t,46,79.5)}\n  g.restore();\n}\n</script><script>{\nconst $=i=>document.getElementById(i),framed=/*FRAMED*/false;let ws,me,st,go=0,n=0,last=0,sent=0,retry=0,joined=false,raf=0,tt=0,recent=[];\nconst store={get(k){try{return framed?null:localStorage.getItem(k)}catch{return null}},set(k,v){try{if(!framed)v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}}};\nlet roster=false;let token=store.get('duckToken'),nick=store.get('duckName')||'';$('name').value=nick;\nconst paint=(c,look,o)=>{const g=c.getContext('2d');g.clearRect(0,0,600,600);drawDuck(g,600,look,o)},show=i=>{if(!$(i).classList.contains('on'))document.querySelectorAll('section').forEach(s=>s.classList.toggle('on',s.id===i))};\nlet dz=Math.floor(Math.random()*LOOKS);const demoDuck=()=>{if($('join').classList.contains('on')){paint($('sample'),dz);dz=(dz+12347)%LOOKS}};demoDuck();setInterval(demoDuck,900); // a new duck every second, to show how different they are\nlet send=m=>{if(ws&&ws.readyState===1)ws.send(JSON.stringify(m))};\nfunction connect(){const s=ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws');s.onopen=()=>{retry=0;$('net').style.display='none';if(token)send({t:'join',token,name:nick});else if(joined)send({t:'join',name:nick})};s.onclose=()=>{if(s!==ws)return;$('net').style.display='block';setTimeout(connect,Math.min(4000,300*2**retry++)+Math.random()*500)};s.onmessage=e=>on(JSON.parse(e.data))}\nfunction on(m){\n  if(m.t==='me'){me=m;token=m.token;store.set('duckToken',token);const c=document.createElement('canvas');c.width=c.height=600;c.className='dk';paint(c,m.look);$('mine').replaceChildren(c);paint($('rd'),m.look,{go:1});paint($('sd'),m.look);{const d=document.createElement('canvas');d.width=d.height=600;d.className='dk';paint(d,m.look);$('ld').replaceChildren(d);const e=document.createElement('canvas');e.width=e.height=600;e.className='dk';paint(e,m.look);$('fd').replaceChildren(e)}$('who').textContent=m.name;$('no').textContent='เป็ดหมายเลข '+m.num}\n  if(m.t==='hello'){roster=m.roster;$('name').placeholder=roster?'พิมพ์ชื่อของคุณ':'ชื่อเล่น / Nickname';$('ok').hidden=roster;$('found').replaceChildren();if(roster){$('name').value='';$('name').maxLength=40}}\n  if(m.t==='found'&&m.q===$('name').value.trim()){const F=$('found');F.replaceChildren(...m.list.map(p=>{const b=document.createElement('button'),s=document.createElement('small');b.textContent=p.name;s.textContent=p.taken?'มีคนใช้ชื่อนี้แล้ว แจ้งทีมงานได้เลย':p.dept||'แตะเพื่อรับเป็ด';b.append(s);b.disabled=p.taken;b.onclick=()=>{$('name').blur();send({t:'claim',id:p.id})};return b}));if(!m.list.length){const p=document.createElement('p');p.textContent='ไม่พบชื่อนี้ ลองพิมพ์ใหม่ หรือแจ้งทีมงาน';F.append(p)}}\n  if(m.t==='taken')$('name').oninput();\n  if(m.t==='lot'&&st&&st.phase==='draw'){const was=st.out;st.left=m.left;st.out=m.out;lot(!was)}\n  if(m.t==='again'||m.t==='kicked'){token=null;me=null;joined=false;store.set('duckToken',null);cancelAnimationFrame(raf);document.body.className='';show('join')}\n  if(m.t==='rank'&&st)$('rank').textContent='อันดับ '+m.rank;\n  if(m.t==='phase'&&me)phase(m)}\nconst down=new Set();for(const ev of['pointerup','pointercancel'])addEventListener(ev,e=>down.delete(e.pointerId));\n// ---- Lucky Draw 2 ----\nlet fkey='';const buzz=p=>{if(navigator.vibrate)navigator.vibrate(p)},fbtn=(t,f,c)=>{const b=document.createElement('button');b.textContent=t;if(c)b.className=c;if(f)b.onclick=f;return b};\nfunction fin(m){\n  const key=[m.s,m.place,m.guess,JSON.stringify(m.g?{...m.g,wait:0}:m.bonus||'')].join('|');if(key===fkey&&$('fin').classList.contains('on'))return;const ns=fkey.split('|').slice(0,2).join()!==[m.s,m.place].map(String).join();fkey=key;\n  let c='',t='',s='',A=[],ac='';const pz=m.s==='out'?`รางวัลที่ ${m.outs.map(o=>o[1]).join(' และ ')}`:m.left===2?'รอบชิงรางวัลที่ 1':`รางวัลที่ ${m.places.join(' และ ')}`;\n  const F_=(a,v)=>send({t:'f',a,v}),cheer=m.gname?`คุณทาย: ${m.gname}`+(m.champ?'':m.gplace?` (ได้รางวัลที่ ${m.gplace})`:' · ยังอยู่!'):'แตะเป็ดเพื่อเชียร์',lock=(b,ms)=>{if(ms>0){b.disabled=true;setTimeout(()=>{if(b.isConnected)b.disabled=false},ms+60)}return b};\n  if(m.s==='guess'){if(m.me){c='gold';t='คุณคือผู้เข้ารอบ!';s='ขึ้นเวทีเลย เพื่อนกำลังทายว่าใครจะได้ที่ 1'}else{c='calm vote';t='ใครจะได้รางวัลที่ 1?';s=m.guess?`เลือก ${m.gname} แล้ว เปลี่ยนได้จนกว่าจะปิดทาย`:'ทายถูก มีสิทธิ์ลุ้นโบนัส 1 คน';ac='v';A=m.list.map(([i,n,l,d])=>{const b=fbtn('',()=>send({t:'f',a:'guess',v:i}),m.guess===i?'me':''),k=document.createElement('canvas');k.width=k.height=600;paint(k,l);const x=document.createElement('small');x.textContent=d;b.append(k,n,x);return b})}}\n  else if(m.s==='closed'||m.s==='intro'){if(m.in){t=m.s==='closed'?'เตรียมตัว!':`เหลือ ${m.left} คน`;s=m.left===2?'รอบชิง! คุณได้รางวัลที่ 1 หรือ 2 แน่นอน':'อยู่ให้นานที่สุด รางวัลยิ่งใหญ่!'}else if(m.mine){c='gold';t=`คุณได้รางวัลที่ ${m.mine}`;s=m.myPrize}else{c='calm';t='ดูจอใหญ่!';s=cheer}}\n  else if(m.s==='play'){const g=m.g||{};if(!m.in){c=m.mine?'gold':'calm';t=m.mine?`คุณได้รางวัลที่ ${m.mine}`:'ลุ้นกัน!';s=m.mine?m.myPrize||'แตะเป็ดเพื่อเชียร์เพื่อน':cheer}\n    else if(m.game==='stars'||m.game==='teeth'){const S_=m.game==='stars',w=S_?'ดาวดวงที่':'ฟันซี่ที่';c='act'+(g.ok?' ok2':g.bad||g.now?' red':'');t=g.ok?'รอด!!':g.bad?(S_?'ตกรอบ!':'งับ!!'):g.now?'ตาคุณ…':g.pick>=0?`${w} ${g.pick+1}`:S_?'เลือกดาว 1 ดวง!':'เลือกฟัน 1 ซี่!';s=g.ok?'ไปรอบต่อไป':g.all?'ดูจอใหญ่!':g.pick>=0?'รอเพื่อนเลือก…':S_?'มี 2 ดวงที่ตกรอบ':'มีซี่เดียวที่จระเข้จะงับ';ac=g.n>6?'t':'b';A=g.all?[]:Array.from({length:g.n},(_,i)=>{const b=fbtn(i+1,()=>{F_('pick',i);buzz(50)},g.pick===i?'me':'');b.disabled=g.pick>=0||g.taken.includes(i);return b});if(g.ok)buzz([60,40,60]);if(g.bad)buzz(400);if(g.now&&!g.ok&&!g.bad)buzz([80,120,80,120,80,120])}\n    else if(m.game==='rope'){c='act';if(g.stage==='pick'){t=g.pick>=0?`เชือกเส้นที่ ${g.pick+1}`:'เลือกเชือก!';s=g.pick>=0?'รอเพื่อนเลือก…':'บางเส้นมีลูกตุ้ม 1 ตันอยู่ข้างบน';ac='t';A=Array.from({length:g.n},(_,i)=>{const b=fbtn(i+1,()=>F_('pick',i),g.pick===i?'me':'');b.disabled=g.pick>=0||g.taken.includes(i);return b})}else{c='act red';t=g.stage==='drop'?'มองข้างบน!!':g.pulled?'ดึงแล้ว!':'เตรียมดึง…';s=`เชือกเส้นที่ ${g.pick+1}`;ac='g';if(g.stage==='pull'){const b=lock(fbtn('ดึง!',()=>{b.disabled=true;F_('pull',1);buzz(80)}),g.wait);if(g.pulled)b.disabled=true;else setTimeout(()=>{if(b.isConnected){$('ft').textContent='ดึงเลย!!';buzz([80,40,80])}},g.wait);A=[b]}}}\n    else if(m.game==='balloon'){c='act'+(g.turn?' red':'');t=g.end?'แตกแล้ว!!':g.turn?'ตาคุณ! สูบกี่ครั้ง?':g.busy?'ลุ้น…':'รอตาคุณ…';s=`ลมตอนนี้ ${g.air} · สูบมาก เพื่อนยิ่งเสี่ยง`;ac='p';A=[1,2,3].map(v=>{const b=fbtn(v,()=>{F_('pump',v);buzz(60)});if(!g.turn)b.disabled=true;else lock(b,g.wait);return b});if(g.turn)buzz([80,50,80])}\n    else if(m.game==='bridge'){c='act'+(g.go?' dark':'');t=g.end?'เพล้ง!!':g.go?'อย่าขยับ…':g.sel>=0?'รอเพื่อน…':'ซ้ายหรือขวา?';s=g.step?`รอดมาแล้ว ${g.step} แผ่น`:'ทุกก้าวมีกระจกร้าว 1 แผ่น';ac='w';A=['ซ้าย','ขวา'].map((x,v)=>{const b=fbtn(x,()=>{F_('side',v);buzz(60)},g.sel===v?'me':'');if(g.sel>=0||g.go||g.end)b.disabled=true;else lock(b,g.wait);return b});if(g.go)buzz([60,300,60,300,60])}\n    else if(m.game==='wheel'){c='act'+(g.turn?' red':'');t=g.val?`คุณได้ ${g.val}`:g.turn?'กดหยุดวงล้อ!':'รอตาคุณ…';s='เลขน้อยที่สุดต้องออก';ac='g';if(g.val){t='หยุดที่เลข…';s='ดูจอใหญ่!'}const b=fbtn('หยุด!',()=>{b.disabled=true;F_('stop',1);buzz(120)});if(!g.turn)b.disabled=true;else{lock(b,g.wait);buzz([80,50,80])}A=[b]}\n    else{c='act dark'+(g.crack&&g.win?' gold':g.turn?' red':'');t=g.crack?(g.win?'ไขได้แล้ว!!':'หีบเปิดแล้ว…'):g.busy?(g.mine?'กำลังไข…':'ลุ้น…'):g.turn?'ตาคุณ! เลือกกุญแจ':'รอตาคุณ…';s=g.crack?'ดูจอใหญ่!':g.busy?'จะเปิดไหม?':`เหลือ ${6-g.down.length} ดอก มีดอกเดียวที่ไขได้`;ac='b';A=g.crack?[]:Array.from({length:6},(_,i)=>{const b=fbtn(i+1,()=>{F_('key',i);buzz(80)});if(g.down.includes(i)||!g.turn)b.disabled=true;else lock(b,g.wait);return b});if(g.turn)buzz([80,50,80]);if(g.crack&&g.win)buzz([300,80,300,80,900])}}\n  else if(m.s==='out'){const me=m.outs.find(o=>o[1]===m.mine);if(m.in){t='คุณรอด!!';s=`เหลือ ${m.left} คนสุดท้าย`;c='ok2';buzz([60,40,60])}else if(m.mine&&me){c='gold';t=`คุณได้รางวัลที่ ${m.mine}!`;s=m.myPrize||'ยินดีด้วย!';buzz([200,80,200])}else if(m.mine){c='gold';t=`คุณได้รางวัลที่ ${m.mine}`;s=m.myPrize}else{c='calm';t=m.outs.map(o=>o[0]).join(' และ ')+' ตกรอบ';s=cheer}}\n  else{const b=m.bonus;if(m.s==='champ'&&ns){const e=$('boomf');e.className='';e.offsetWidth;e.className='on';setTimeout(()=>buzz([400,80,400]),1900)}\n    if(m.mine===1){c='gold';t='คุณได้รางวัลที่ 1!!';s=m.myPrize||'ยินดีด้วย!'}else if(m.mine){c='gold';t=`คุณได้รางวัลที่ ${m.mine}`;s=m.myPrize}\n    else if(b&&b.win){c='gold';t='คุณได้โบนัส!!';s=(b.prize?b.prize+' · ':'')+(b.given?'ยินดีด้วย!':b.here?'ขึ้นเวทีเลย!':'กดปุ่มให้ทุกคนรู้ แล้วขึ้นเวทีเลย!');if(!b.given&&!b.here){A=[fbtn('ฉันอยู่นี่!',()=>F_('here',1),'go')];buzz([200,80,200,80,500])}}\n    else if(b&&b.skip){c='calm';t='หมดเวลาเรียก';s='ทีมงานจับโบนัสใหม่แล้ว'}\n    else if(b&&b.right){c=b.shown?'calm':'red';t=b.shown?'เฉียดไปนิดเดียว!':m.s==='bdraw'?'ลุ้นโบนัส…':'คุณทายถูก!';s=b.shown?`โบนัสเป็นของ ${b.name}`:`มี ${b.n} คนทายถูก จับแค่ 1 คน`}\n    else{c='calm';t=m.s==='champ'?`${m.champ} ได้รางวัลที่ 1!`:b&&b.shown?`${b.name} ได้โบนัส!`:m.guess?'ทายไม่ถูก!':'ดูจอใหญ่!';s=m.gname?`คุณทาย ${m.gname}`+(m.gplace===1?' ถูกต้อง!':''):`แชมป์คือ ${m.champ}`;if(m.s==='champ'&&m.gplace===1){c='red';t='คุณทายถูก!';s='รอลุ้นโบนัส 1 คน'}}}\n  if((m.s==='intro'||m.s==='play'||m.s==='out')&&pz)$('fp').textContent=pz;else $('fp').textContent=m.s==='guess'?'ทายผล':m.bonus&&m.s!=='sum'?'โบนัสคนทายถูก':'จับรางวัล 2';\n  $('ft').textContent=t;$('fs').textContent=s;$('fa').className=ac;$('fa').replaceChildren(...A);if(ns||!$('fin').classList.contains('on'))show('fin');$('fin').className='on '+c}\nconst WHY={whirl:'โดนน้ำวนดูด!',croc:'โดนจระเข้กิน!',wave:'โดนคลื่นซัด!',balloon:'ลูกโป่งพาลอยไปแล้ว!'};\nfunction lot(hit){const m=st,L=$('lot'),buzz=p=>{if(navigator.vibrate)navigator.vibrate(p)};let c='',t='',l='',here=false;$('lp').textContent=m.qual?'รอบคัดเลือก 10 คน':`รางวัลที่ ${m.place}`+(m.prize?' · '+m.prize:'');\n  if(m.phase==='prize'){t=m.in?'เป็ดของคุณลงแข่งแล้ว!':m.gone==='won'?'คุณได้รางวัลแล้ว!':'ช่วยเชียร์เพื่อน!';l=m.in?'ไม่ต้องแตะ แค่ลุ้น!':'ดูจอใหญ่ได้เลย'}\n  if(m.phase==='draw'){if(!m.in){t='ช่วยเชียร์เพื่อน!';l='แตะเป็ดเพื่อส่งเสียงเชียร์'}else if(m.out){c='out';t=WHY[m.out.kind];l=`ตกรอบอันดับที่ ${m.out.rank} · แตะเป็ดเพื่อเชียร์เพื่อน`;if(hit)buzz([60,60,200])}else{t=m.left<=3?`คุณอยู่ใน ${m.left} ตัวสุดท้าย!`:hit===undefined?'ว่ายไป ว่ายไป!':'คุณยังรอด!';l=`เหลือ ${m.left} ตัว`;c=m.left<=3?'last':m.left<=20?'few':'';if(m.qual&&m.left<=10){t='คุณเข้ารอบ!';c='win'}if(hit)buzz(m.left<=10?[80,50,80]:40)}}\n  if(m.phase==='won'){if(m.win){c='win';if(m.status==='absent'){t='หมดเวลาเรียก';l='ทีมงานจับรางวัลใหม่แล้ว';c='out'}else{t='คุณถูกรางวัล!';l=m.status==='claimed'?'รับรางวัลแล้ว ยินดีด้วย!':m.here?'ขึ้นเวทีเลย!':'กดปุ่มให้ทุกคนรู้ แล้วขึ้นเวทีเลย!';here=m.status==='call'&&!m.here;if(m.status==='call'&&!m.here)buzz([200,80,200,80,500])}}else{t='ผู้โชคดีคือ';l=m.name;c=m.in?'out':''}}\n  $('lt').textContent=t;$('ll').textContent=l;$('hr').hidden=!here;L.className=c;show('lot');L.className='on '+c;if(hit){L.offsetWidth;L.classList.add('hit')}}\nfunction phase(m){\n  if(m.phase!=='fin')fkey='';\n  if(m.phase==='fin'||m.phase==='picked'){st=m;cancelAnimationFrame(raf);clearTimeout(tt);document.body.className='';if(m.phase==='fin')return fin(m);$('fp').textContent='จับรางวัล 2';$('ft').textContent=m.in?'คุณเข้ารอบ 10 คน!':'รอบหน้าเอาใหม่!';$('fs').textContent=m.in?'ขึ้นเวทีเลย คุณได้รางวัลใหญ่แน่นอน!':'ยังมีลุ้นโบนัส รอทายผลบนมือถือ';$('fa').replaceChildren();show('fin');$('fin').className='on '+(m.in?'gold':'calm');if(m.in)buzz([200,80,200,80,400]);return}\n  if(m.phase==='prize'||m.phase==='draw'||m.phase==='won'){st=m;cancelAnimationFrame(raf);clearTimeout(tt);document.body.className='';return lot()}\n  const was=st,same=st&&st.race===m.race;st=m;go=performance.now()+m.startIn;cancelAnimationFrame(raf);clearTimeout(tt);document.body.className='';\n  if(!same){down.clear();recent=[];if(m.in){n=m.n;last=m.last;sent=n}}else if(m.in&&m.n>n)n=m.n;\n  if(m.phase==='lobby'||(!m.in&&m.phase!=='end')){$('wm').textContent=m.phase==='lobby'?(m.mode!=='tap'?'รอลุ้นรางวัล! แตะเป็ดให้กระโดดเล่นได้':'แตะเป็ดให้กระโดดบนจอใหญ่!'):m.final?'รอบชิง 10 ตัวสุดท้าย ช่วยเชียร์เพื่อน!':'กำลังแข่งอยู่ รอรอบหน้านะ';show('wait');return}\n  if(m.phase==='end'){const f=()=>{if(!m.rank){$('wm').textContent=m.final?'จบรอบชิงแล้ว ปรบมือให้แชมป์!':'รอรอบต่อไป';show('wait');return}$('rl').textContent='อันดับของคุณ';$('rr').textContent=m.rank;$('rn').textContent=`แตะ ${m.n} ครั้ง`;$('rm').textContent=m.rank<=3?'ขึ้นเวทีรับรางวัลเลย!':m.rank<=10&&!m.final?'ติด 10 อันดับแรก! เตรียมตัวรอบชิง':`จากทั้งหมด ${m.of} ตัว`;document.body.className=m.rank<=10?'win':'';show('res')};if(was&&was.phase!=='end'&&m.rank){show('sent');tt=setTimeout(f,8600)}else f();return}\n  $('n').textContent=n;$('rank').textContent='แตะเลย!';loop()}\nfunction loop(){const now=performance.now(),t=now-go;if(t<0){show('count');$('cd').textContent=Math.min(3,Math.ceil(-t/1000))}else{show('race');const l=Math.max(0,st.dur-t);$('tb').style.transform=`scaleX(${l/st.dur})`;$('left').textContent=(l/1000).toFixed(1);recent=recent.filter(x=>now-x<1000);$('race').className='on'+(recent.length>=9?' h2':recent.length>=6?' h1':'');if(l<=0){flush(1);setTimeout(()=>flush(1),400);setTimeout(()=>flush(1),1000);show('sent');return}}raf=requestAnimationFrame(loop)}\nfunction flush(f){if(st&&st.in&&(f||n!==sent)){sent=n;send({t:'taps',r:st.race,n,last:Math.round(last)})}}setInterval(()=>flush(),200);\n// Anywhere on the screen counts; two fingers at most\n$('tap').addEventListener('pointerdown',e=>{e.preventDefault();if(down.size>=2)return;down.add(e.pointerId);if(!e.isTrusted||!st||!st.in)return;const now=performance.now(),t=now-go;if(t<0||t>=st.dur)return;n++;last=t;recent.push(now);$('n').textContent=n;const d=$('rd');d.classList.add('d');setTimeout(()=>d.classList.remove('d'),70);const r=document.createElement('i');r.className='rp';r.style.left=e.clientX+'px';r.style.top=e.clientY+'px';$('tap').append(r);setTimeout(()=>r.remove(),500);if(navigator.vibrate)navigator.vibrate(8)});\nfor(const ev of['touchstart','touchmove','gesturestart','contextmenu'])$('race').addEventListener(ev,e=>e.preventDefault(),{passive:false});\n$('mine').onclick=()=>{send({t:'hop'});const a=$('mine');a.classList.remove('j');a.offsetWidth;a.classList.add('j')};\nlet ft;$('name').oninput=()=>{if(!roster)return;clearTimeout(ft);ft=setTimeout(()=>{const q=$('name').value.trim();if(q.length<2)$('found').replaceChildren();else send({t:'find',q})},220)};\n$('hr').onclick=()=>send({t:'here'});$('fd').onclick=e=>$('ld').onclick(e);$('ld').onclick=e=>{if(!st||(st.phase!=='draw'&&st.phase!=='fin')||(st.in&&!st.out))return;send({t:'cheer'});const h=document.createElement('i');h.className='ht';h.style.left=e.clientX-13+'px';h.style.top=e.clientY-13+'px';$(st.phase==='fin'?'fin':'lot').append(h);setTimeout(()=>h.remove(),800)};\n$('ok').onclick=()=>{nick=$('name').value.trim();if(!nick){$('name').focus();return}store.set('duckName',nick);joined=true;$('name').blur();send({t:'join',name:nick})};$('name').onkeydown=e=>{if(e.key==='Enter'&&!roster)$('ok').click()};\nconst wake=()=>navigator.wakeLock?.request('screen').catch(()=>{});document.addEventListener('click',wake,{once:true});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&me)wake()});\nif(framed){send=m=>parent.postMessage({duck:m},'*');addEventListener('message',e=>{if(e.source===parent&&e.data&&e.data.duck)on(e.data.duck)});nick=$('name').value='Alex'}else connect();\n}</script></body></html>\n";
const SCREEN="<!DOCTYPE html>\n<html lang=\"th\"><head><meta charset=\"utf-8\"><title>แข่งเป็ดนิ้วไว</title>\n<meta name=\"claude:search\" content=\"Duck tap race, a Thai party game for a big screen. Everyone joins by QR code, gets a one-of-a-kind duck with its own colours, hat and accessories, and taps their phone as fast as they can. Ducks race down a river with a live top 10, then a podium and a top 10 final. Bright, modern app-style design with original music. Similar to a duck race draw or tapping contest.\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<link rel=\"stylesheet\" href=\"https://fonts.googleapis.com/css2?family=Prompt:wght@500;600;700;800&display=swap\">\n<style>\n:root{color-scheme:light;--ink:#11131a;--mute:#646a7a;--line:#e8eaf1;--sun:#ffc928;--sh:0 1px 2px rgba(17,19,26,.05),0 14px 44px rgba(17,19,26,.1);--sp:cubic-bezier(.2,1.5,.35,1)}\n*{box-sizing:border-box;min-width:0}[hidden]{display:none!important}html,body{height:100%;margin:0}h1,h2,p{margin:0}\nbody{background:#f7f8fc;color:var(--ink);font:500 16px/1.3 Prompt,Loma,\"Noto Sans Thai\",sans-serif;overflow:hidden}\n#show{position:absolute;inset:0;overflow:hidden}#bg,#fxc{position:absolute;inset:0;width:100%;height:100%}#fxc{pointer-events:none;z-index:7}\n#stage{position:absolute;left:50%;top:50%;width:1600px;height:900px;transform-origin:0 0}#stage>section{position:absolute;inset:0}\ncanvas.a{display:block}\n/* lobby */\n#lobby{display:grid;grid-template-columns:500px minmax(0,1fr);gap:36px;padding:44px}\n#join{background:#fff;border-radius:44px;box-shadow:var(--sh);padding:40px 36px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;text-align:center}\n#join h1{font-size:72px;font-weight:800;line-height:1.1;letter-spacing:-.02em}#join p{font-size:28px;color:var(--mute)}#qr{width:400px;height:400px;border-radius:24px}#url{font-size:24px;font-weight:600;overflow-wrap:anywhere}\n#cnt{display:inline-flex;align-items:center;gap:14px;background:var(--ink);color:#fff;border-radius:99px;padding:8px 34px;font-size:30px;font-weight:600}#cnt b{font-size:56px;font-weight:800;line-height:1.1}\n#grid{display:grid;grid-template:repeat(4,minmax(0,1fr))/repeat(5,minmax(0,1fr));gap:6px;padding-bottom:64px}\n#grid div{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;font-size:28px;font-weight:700;line-height:1.2}#grid span{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 4px}#grid canvas{width:132px;height:132px;animation:bob 2.6s ease-in-out infinite;filter:drop-shadow(0 8px 12px rgba(17,19,26,.16))}\n@keyframes bob{50%{transform:translateY(-9px)}}.in{animation:in .6s var(--sp) both}@keyframes in{0%{transform:scale(0) translateY(60px)}}.out{animation:ou .25s ease-in both}@keyframes ou{100%{transform:scale(.2);opacity:0}}.hop canvas{animation:hop .55s!important}@keyframes hop{35%{transform:translateY(-58%) rotate(14deg) scale(1.2)}}\n#pages{position:absolute;right:44px;left:580px;bottom:52px;display:flex;gap:8px}#pages i{height:8px;width:8px;border-radius:9px;background:#cfd3df;transition:width .4s,background .4s}#pages i.on{width:38px;background:var(--ink)}\n#new{position:absolute;left:580px;right:44px;top:300px;display:grid;place-items:center;pointer-events:none;z-index:3}#new div{display:flex;align-items:center;gap:28px;background:#fff;border-radius:99px;padding:14px 60px 14px 16px;font-size:72px;font-weight:800;box-shadow:0 30px 90px rgba(17,19,26,.28);animation:wel 1.5s both;white-space:nowrap;max-width:100%}#new canvas{width:170px;height:170px;flex:none}@keyframes wel{0%{transform:scale(0) rotate(-14deg)}20%{transform:scale(1.1) rotate(2deg)}30%,78%{transform:none;opacity:1}100%{transform:translateY(-140px) scale(.6);opacity:0}}\n/* winners */\n#eh{position:absolute;left:0;right:0;top:24px;text-align:center;font-size:88px;font-weight:800;letter-spacing:-.02em;padding:0 30px;line-height:1.2}#pods{position:absolute;left:50px;bottom:0;width:1010px;height:750px;display:flex;align-items:flex-end;gap:18px}#pods>div{flex:1;text-align:center;font-size:30px;font-weight:600;color:var(--mute)}#pods .h{visibility:hidden}#pods canvas{width:230px;height:230px;margin:0 auto 6px}#pods .go{animation:up .7s var(--sp)}@keyframes up{0%{transform:translateY(700px)}}#pods .go canvas{animation:bn .6s infinite}#pods strong{display:block;font-size:50px;font-weight:800;color:var(--ink);line-height:1.15;overflow-wrap:anywhere}#pods u{display:grid;place-items:center;text-decoration:none;font-size:120px;font-weight:800;color:#fff;border-radius:40px 40px 0 0;margin-top:12px}\n#rest{position:absolute;right:44px;top:170px;width:460px}#rest div{display:flex;align-items:center;gap:14px;background:#fff;border-radius:24px;box-shadow:0 6px 18px rgba(17,19,26,.07);margin-bottom:12px;padding:7px 22px 7px 14px;font-size:30px;font-weight:700;animation:ti .5s var(--sp) both}#rest u{text-decoration:none;color:var(--mute);width:38px}#rest canvas{width:66px;height:66px}#rest span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n/* colour sweep between screens */\n#wipe{position:absolute;inset:0;pointer-events:none;z-index:5;overflow:hidden}#wipe i{position:absolute;top:-30%;bottom:-30%;left:-40%;width:180%;transform:translateX(-130%) skewX(-14deg)}#wipe.go i{animation:wp .95s cubic-bezier(.65,0,.3,1) both}@keyframes wp{100%{transform:translateX(130%) skewX(-14deg)}}\n/* controls */\n#ctl{position:absolute;right:20px;bottom:18px;display:flex;gap:8px;align-items:center;z-index:8;transition:opacity .35s,transform .35s}.idle #ctl{opacity:0;transform:translateY(24px)}.idle{cursor:none}\nbutton{font:600 16px Prompt,Loma,sans-serif;border:0;cursor:pointer;color:var(--ink)}:focus-visible{outline:3px solid #5b5bf7;outline-offset:3px}\n#next{height:56px;padding:0 28px;border-radius:99px;background:var(--ink);color:#fff;font-size:18px;display:flex;align-items:center;gap:10px;box-shadow:0 10px 30px rgba(17,19,26,.3);transition:transform .15s}#next:hover{transform:translateY(-2px)}#next:active{transform:scale(.96)}#next:disabled{opacity:.35}\n.ic{width:56px;height:56px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 6px 22px rgba(17,19,26,.16);transition:transform .15s}.ic:hover{transform:translateY(-2px)}.ic:active{transform:scale(.92)}svg.i{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}#snd.off{background:#ff3d71;color:#fff;width:auto;border-radius:99px;padding:0 24px;display:flex;gap:10px;align-items:center;animation:pu 1.1s infinite}#snd:not(.off) span{display:none}#snd.mute{color:#a3a8b8}\n#menu{position:absolute;right:20px;bottom:86px;background:#fff;border-radius:24px;box-shadow:0 20px 70px rgba(17,19,26,.25);padding:8px;z-index:9;display:grid;min-width:230px}#menu button{background:none;text-align:left;height:48px;padding:0 18px;border-radius:16px}#menu button:hover{background:#f1f3f8}\n#plist{position:absolute;inset:0;z-index:10;background:#fff;overflow:auto;padding:24px}#plist h2{font-size:22px;margin-bottom:12px}#plist button{margin:4px;min-height:44px;padding:0 18px;border-radius:99px;background:#f1f3f8}\ndialog{border:0;border-radius:28px;color:var(--ink);background:#fff;padding:24px;max-width:min(440px,94vw);box-shadow:0 30px 100px rgba(17,19,26,.4)}dialog::backdrop{background:rgba(17,19,26,.45)}dialog label{display:flex;gap:10px;align-items:center;margin:8px 0}dialog input[type=text]{flex:1;font:500 16px Prompt,Loma,sans-serif;min-height:48px;padding:4px 16px;border:1.5px solid #cfd3df;border-radius:14px;background:#fff;color:var(--ink)}dialog input[type=radio]{width:24px;height:24px;accent-color:#5b5bf7}dialog button{height:48px;padding:0 24px;border-radius:99px;background:#f1f3f8}dialog .main{background:var(--ink);color:#fff}\n#off{position:absolute;top:12px;left:50%;transform:translateX(-50%);background:#ff3d71;color:#fff;border-radius:99px;padding:8px 22px;z-index:11}\n/* upright screens */\n.tall #lobby{grid-template:auto minmax(0,1fr)/minmax(0,1fr);gap:20px;padding:28px}.tall #join{display:grid;grid-template-columns:270px 1fr;gap:8px 28px;padding:26px;text-align:left;justify-items:start;align-items:center}.tall #qr{grid-row:1/5;width:270px;height:270px}.tall #join h1{font-size:66px}.tall #join p{font-size:27px}.tall #url{font-size:22px}.tall #cnt{font-size:24px;padding:4px 26px}.tall #cnt b{font-size:44px}.tall #grid{grid-template:repeat(5,minmax(0,1fr))/repeat(4,minmax(0,1fr));padding-bottom:30px}.tall #grid canvas{width:138px;height:138px}.tall #grid div{font-size:31px}.tall #pages{left:28px;right:28px;bottom:16px;justify-content:center}.tall #new{left:20px;right:20px;top:46%}\n.tall #eh{font-size:76px}.tall #pods{left:24px;right:24px;width:auto;top:150px;bottom:auto;height:720px}.tall #pods u{border-radius:36px}.tall #pods canvas{width:200px;height:200px}.tall #rest{left:28px;right:28px;width:auto;top:890px;display:grid;grid-template-columns:1fr 1fr;gap:12px}.tall #rest div{margin:0;font-size:26px;padding:6px 14px}.tall #rest b{font-size:24px}\n@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}#wipe{display:none!important}}\n@keyframes pu{50%{transform:scale(1.08)}}@keyframes bn{40%{transform:translateY(-16px) rotate(5deg)}}\n#cv{position:absolute;inset:0;width:100%;height:100%}#grid canvas{width:150px;height:150px}#new canvas{width:190px;height:190px}#pods canvas{width:270px;height:270px;margin-bottom:-14px}#rest canvas{width:72px;height:72px}\n/* race */\n#clock{position:absolute;left:44px;top:30px;display:flex;align-items:center;gap:22px;font-size:34px;font-weight:700}#clock b{font-size:92px;font-weight:800;line-height:1;min-width:250px;text-align:center;background:#fff;border-radius:34px;padding:14px 26px;box-shadow:var(--sh);font-variant-numeric:tabular-nums}#clock.hot b{background:#ff3d71;color:#fff;animation:pu .5s infinite}\n#toast{position:absolute;left:400px;right:500px;top:38px;display:grid;place-items:center}#toast div{display:flex;align-items:center;gap:14px;background:var(--ink);color:#fff;border-radius:99px;padding:8px 36px 8px 16px;font-size:38px;font-weight:700;white-space:nowrap;max-width:100%;animation:in .5s var(--sp) both}#toast canvas{width:88px;height:88px;flex:none}#toast span{overflow:hidden;text-overflow:ellipsis}\n#side{position:absolute;right:30px;top:30px;bottom:30px;width:430px;background:rgba(255,255,255,.93);border-radius:44px;box-shadow:var(--sh);padding:24px 20px}#side h2{font-size:38px;font-weight:800;padding:0 12px}#top{position:absolute;left:18px;right:18px;top:92px;bottom:18px;list-style:none;margin:0;padding:0}#top li{position:absolute;left:0;right:0;height:66px;display:flex;align-items:center;gap:8px;border-radius:22px;padding:0 16px 0 8px;font-size:30px;font-weight:700;transition:top .4s cubic-bezier(.4,0,.2,1.2),background .3s,color .3s}#top b{width:38px;text-align:center;color:var(--mute);font-weight:800}#top canvas{width:64px;height:64px;flex:none}#top span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#top em{font-style:normal;font-weight:800;font-variant-numeric:tabular-nums}#top .one{background:var(--ink);color:#fff}#top .one b{color:var(--sun)}\n#num{position:absolute;inset:0;display:grid;place-items:center;font-size:520px;font-weight:800;line-height:1;color:#fff;z-index:4;pointer-events:none}#num::before{content:\"\";position:absolute;inset:-100vmax;background:var(--c);z-index:-1;animation:fa .3s both}@keyframes fa{0%{opacity:0}}#num span{animation:sl 1s cubic-bezier(.2,1.6,.35,1) both}@keyframes sl{0%{transform:scale(3);opacity:0}35%,80%{transform:none;opacity:1}100%{transform:scale(.8);opacity:.6}}#num.go::before{animation:fo .8s .1s both}#num.go span{animation:go .9s both}@keyframes fo{100%{opacity:0}}@keyframes go{0%{transform:scale(.4)}40%{transform:scale(1.1);opacity:1}100%{transform:scale(2.4);opacity:0}}#num.go{font-size:420px}\n.tall #side{left:28px;right:28px;width:auto;top:auto;bottom:24px;height:470px}.tall #top li{height:68px}.tall #top li:nth-child(n+6){display:none}.tall #toast{left:28px;right:28px;top:190px}.tall #num{font-size:420px}\n.mini #side{display:none}.mini #clock{left:24px;top:20px}.mini #clock b{font-size:64px;min-width:180px;padding:8px 18px;border-radius:26px}.mini #toast{left:230px;right:20px;top:24px}.mini #toast div{font-size:32px;padding:4px 26px 4px 10px}.mini #toast canvas{width:66px;height:66px}.mini #num{font-size:300px}\n/* prize draw */\n#prize{display:grid;place-content:center;justify-items:center;text-align:center;gap:6px;padding:30px}#prize canvas{width:360px;height:360px;animation:sh .5s infinite}@keyframes sh{25%{transform:rotate(-5deg) translateY(-8px)}75%{transform:rotate(5deg)}}#prize h1{font-size:150px;font-weight:800;line-height:1.15;letter-spacing:-.03em;animation:in .7s .2s var(--sp) both}#prize p{font-size:76px;font-weight:700;line-height:1.2;max-width:1400px;overflow-wrap:anywhere;animation:in .7s .7s var(--sp) both}#prize small{font-size:38px;color:var(--mute);font-weight:600;animation:in .7s 1.2s var(--sp) both}\n#hud #lf{position:absolute;left:44px;top:30px;background:#fff;border-radius:34px;box-shadow:var(--sh);padding:12px 34px;font-size:36px;font-weight:700;display:flex;align-items:center;gap:18px}#lf b{font-size:92px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}#lf.p{animation:pu .4s}#hud #pz{position:absolute;right:44px;top:30px;max-width:460px;background:#fff;border-radius:34px;box-shadow:var(--sh);padding:14px 30px;font-size:30px;font-weight:700;line-height:1.25;text-align:right}#pz small{display:block;color:var(--mute);font-size:24px}\n#hud #tl{position:absolute;left:430px;right:530px;top:38px;display:grid;place-items:center}#tl div{background:var(--ink);color:#fff;border-radius:99px;padding:14px 44px;font-size:48px;font-weight:800;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;animation:in .45s var(--sp) both}#tl .w{background:#ff3d71}\n#dark{position:absolute;inset:-100vmax;background:#0b0c12;display:grid;place-items:center;color:#fff;font-size:100px;font-weight:800;z-index:4;animation:fa .5s both}#dark span{animation:hb 1s infinite}@keyframes hb{0%,100%{transform:scale(1)}12%{transform:scale(1.12)}26%{transform:scale(1)}38%{transform:scale(1.08)}}\n#won{display:grid;place-content:center;justify-items:center;text-align:center;gap:4px;padding:20px 40px 60px}#won canvas{width:400px;height:400px;animation:bn .6s infinite;margin-bottom:-6px}#won h1{font-size:132px;font-weight:800;line-height:1.18;letter-spacing:-.03em;max-width:1500px;overflow-wrap:anywhere;animation:in .7s var(--sp) both}#won p{font-size:44px;font-weight:600;color:var(--mute)}#won .wp{font-size:46px;font-weight:700;color:var(--ink);background:var(--sun);border-radius:99px;padding:8px 44px;margin:6px 0 10px;max-width:1400px}#ws{font-size:46px;font-weight:800;background:var(--ink);color:#fff;border-radius:99px;padding:12px 48px}#ws.ok{background:#00a884}\n#wins h1{position:absolute;left:44px;top:30px;font-size:72px;font-weight:800;letter-spacing:-.02em}#wl{position:absolute;left:44px;right:44px;top:150px;bottom:80px;display:grid;grid-template:repeat(5,1fr)/1fr 1fr;grid-auto-flow:column;gap:14px 20px}#wl div{background:#fff;border-radius:30px;box-shadow:0 6px 18px rgba(17,19,26,.07);display:flex;align-items:center;gap:16px;padding:0 24px 0 14px;font-size:34px;font-weight:700;animation:ti .5s var(--sp) both}#wl u{text-decoration:none;flex:none;width:68px;height:68px;border-radius:22px;display:grid;place-items:center;background:#f1f3f8;font-size:34px;font-weight:800}#wl .b u{background:var(--sun)}#wl canvas{width:92px;height:92px;flex:none}#wl span{flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}#wl.many{gap:8px 12px}#wl.many div{font-size:clamp(14px,1.6vw,24px);border-radius:18px;gap:8px;padding:0 10px 0 6px}#wl.many u{width:clamp(28px,2.6vw,44px);height:clamp(28px,2.6vw,44px);font-size:clamp(14px,1.4vw,22px);border-radius:12px}#wl.many canvas{width:clamp(30px,3vw,56px);height:clamp(30px,3vw,56px)}#wl.many small{display:none}#wl small{display:block;font-size:24px;color:var(--mute);font-weight:600;overflow:hidden;text-overflow:ellipsis}\n#md{display:flex;background:#fff;border-radius:99px;padding:4px;box-shadow:0 6px 22px rgba(17,19,26,.16)}#md button{height:48px;padding:0 18px;border-radius:99px;background:none}#md .on{background:#5b5bf7;color:#fff}#no{height:56px;padding:0 26px;border-radius:99px;background:#fff;box-shadow:0 10px 30px rgba(17,19,26,.2);font-size:17px}\ndialog textarea{width:100%;height:150px;font:500 16px Prompt,Loma,sans-serif;border:1.5px solid #cfd3df;border-radius:14px;padding:12px;background:#fff;color:var(--ink);resize:vertical}dialog{max-height:92vh;overflow:auto;width:min(560px,94vw);max-width:none}dialog h2{margin:0 0 4px;font-size:22px}dialog p{margin:8px 0}#pf label{margin:6px 0}#pf b{width:34px;text-align:right}.msg{font-weight:600;color:#00795f}.msg.bad{color:#c81448}\n.tall #prize h1{font-size:120px}.tall #prize p{font-size:66px}.tall #lf b{font-size:76px}.tall #hud #tl{left:28px;right:28px;top:190px}.tall #won h1{font-size:100px}.tall #won p{font-size:38px}.tall #dark{font-size:76px}.tall #ws{font-size:38px}.tall #wl{grid-template:none;grid-auto-flow:row;grid-auto-rows:1fr;left:28px;right:28px;gap:12px;bottom:28px}.tall #hud #pz{right:28px;max-width:440px}.tall #hud #lf{left:28px}\n.mini #lf{left:20px!important;top:18px!important;font-size:24px!important;padding:6px 20px!important;gap:10px!important}.mini #lf b{font-size:54px}.mini #pz{display:none}.mini #hud #tl{left:230px;right:16px;top:22px}.mini #tl div{font-size:34px;padding:10px 26px}.mini #prize canvas{width:200px;height:200px}.mini #prize h1{font-size:84px}.mini #prize p{font-size:44px}.mini #prize small{font-size:26px}.mini #dark{font-size:62px}\n/* lucky draw 2 */\n#fin{z-index:2}#fcard{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:14px;padding:30px 40px 84px}#fcard h1{font-size:104px;font-weight:800;line-height:1.18;letter-spacing:-.03em;max-width:1500px;overflow-wrap:anywhere;animation:in .6s .1s var(--sp) both}#fcard .sub{font-size:42px;font-weight:600;color:var(--mute);max-width:1400px;animation:in .6s .3s var(--sp) both}#fcard .wp{font-size:46px;font-weight:700;background:var(--sun);border-radius:99px;padding:8px 46px;max-width:1450px;animation:in .6s .2s var(--sp) both}#fcard .one{font-size:64px;font-weight:800;background:var(--ink);color:var(--sun);border-radius:99px;padding:6px 60px;animation:in .6s var(--sp) both}#fcard .gift{width:240px;height:240px;animation:sh .5s infinite}#fcard>canvas.a{width:340px;height:340px;flex:none;animation:bn .6s infinite;margin:-10px 0}\n#fgrid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px 18px;width:1380px;max-width:100%}#fgrid div{animation:in .6s var(--sp) both;font-size:34px;display:flex;flex-direction:column;align-items:center}#fgrid canvas{width:176px;height:176px}#fgrid b{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.fv{font-size:38px;font-weight:700;background:#fff;border-radius:99px;box-shadow:var(--sh);padding:8px 14px 8px 40px;display:flex;align-items:center;gap:14px}.fv b{font-size:54px;line-height:1.1}.fv i{font-style:normal;background:var(--ink);color:#fff;border-radius:99px;min-width:84px;padding:4px 16px}\n#fbars{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:repeat(5,1fr);grid-auto-flow:column;gap:14px 40px;width:1480px;max-width:100%}#fbars div{display:flex;align-items:center;gap:14px;font-size:34px;animation:in .5s var(--sp) both}#fbars canvas{width:96px;height:96px;flex:none}#fbars strong{width:300px;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#fbars span{flex:1;height:40px;background:rgba(17,19,26,.08);border-radius:20px;overflow:hidden}#fbars i{display:block;height:100%;width:0;background:#5b5bf7;border-radius:20px;transition:width 1s cubic-bezier(.2,.8,.2,1)}#fbars b{width:64px;text-align:right;font-size:42px}#fbars div:first-child i{background:#ff3d71}\n#falive{display:flex;flex-wrap:wrap;justify-content:center;gap:4px}#falive canvas{width:118px;height:118px;animation:bob 2.2s infinite}\n#fslots{display:flex;gap:10px;margin-top:8px}#fslots div{width:112px;height:112px;border-radius:28px;background:rgba(255,255,255,.55);position:relative;display:grid;place-items:center}#fslots .f{background:#fff;box-shadow:0 6px 18px rgba(17,19,26,.1)}#fslots canvas{width:100px;height:100px}#fslots b{position:absolute;left:-6px;top:-8px;min-width:38px;height:38px;border-radius:19px;background:var(--ink);color:#fff;font-size:22px;display:grid;place-items:center}#fslots i{width:40px;height:6px;border-radius:3px;background:rgba(17,19,26,.15)}\n#fright{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 12px;max-width:1500px}#fright div{display:flex;align-items:center;gap:6px;background:#fff;border-radius:99px;padding:2px 22px 2px 8px;font-size:26px;font-weight:700;animation:in .4s var(--sp) both}#fright canvas{width:56px;height:56px}#fright span{max-width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#ws2{font-size:44px;font-weight:800;min-height:80px}#ws2.on,#ws2.ok{background:var(--ink);color:#fff;border-radius:99px;padding:10px 46px}#ws2.ok{background:#00a884}#fcard h1.hit{animation:pu .4s 4}\n#wl2{display:grid;grid-template:repeat(5,1fr)/1fr 1fr;grid-auto-flow:column;gap:12px 20px;width:1500px;max-width:100%;text-align:left}#wl2 div{background:#fff;border-radius:28px;box-shadow:0 6px 18px rgba(17,19,26,.07);display:flex;align-items:center;gap:14px;padding:4px 22px 4px 14px;font-size:32px;font-weight:700;animation:in .5s var(--sp) both}#wl2 u{text-decoration:none;flex:none;width:60px;height:60px;border-radius:20px;display:grid;place-items:center;background:#f1f3f8;font-weight:800}#wl2 .b u{background:var(--sun)}#wl2 canvas{width:84px;height:84px;flex:none}#wl2 span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#wl2 small{display:block;font-size:22px;color:var(--mute);font-weight:600}#fin[data-s=sum] #fcard{gap:18px}#fin[data-s=sum] h1,#fin[data-s=closed] h1{font-size:80px}\n#fl,#fp{position:absolute;top:30px;background:#fff;border-radius:34px;box-shadow:var(--sh);font-weight:700}#fl{left:44px;padding:12px 34px;font-size:36px;display:flex;align-items:center;gap:18px}#fl b{font-size:92px;font-weight:800;line-height:1}#fp{right:44px;max-width:440px;padding:14px 30px;font-size:32px;line-height:1.25;text-align:right}#fp small{display:block;color:var(--mute);font-size:24px}#ftoast{position:absolute;left:400px;right:500px;top:40px;display:grid;place-items:center}#ftoast div{background:var(--ink);color:#fff;border-radius:99px;padding:14px 40px;font-size:44px;font-weight:800;white-space:nowrap;animation:in .4s var(--sp) both}#ftoast .w{background:#ff3d71}\n#fids{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}#fids button,#fres button{height:auto;min-height:44px;padding:6px 16px;background:#f1f3f8;border-radius:99px}#fids button{background:#11131a;color:#fff}#fres{display:flex;flex-wrap:wrap;gap:6px;max-height:150px;overflow:auto}\n.tall #fcard h1{font-size:88px}.tall #fgrid{grid-template-columns:repeat(3,1fr)}.tall #fgrid canvas{width:190px;height:190px}.tall #fbars,.tall #wl2{grid-template:none;grid-auto-flow:row}.tall #fslots{flex-wrap:wrap;justify-content:center;width:640px}.tall #ftoast{left:20px;right:20px;top:186px}.tall #fl{left:28px}.tall #fp{right:28px;max-width:400px}.tall #fcard{padding:24px 28px}.tall #fcard .sub{font-size:38px}\n.mini #fl{left:18px;top:14px;padding:4px 18px;font-size:24px;gap:10px;border-radius:24px}.mini #fl b{font-size:54px}.mini #fp{display:none}.mini #ftoast{left:215px;right:12px;top:18px}.mini #ftoast div{font-size:30px;padding:10px 22px}.mini #fcard{gap:6px;padding:14px}.mini #fcard h1{font-size:60px}.mini #fcard .sub{font-size:28px}.mini #fcard .wp{font-size:30px;padding:4px 28px}.mini #fgrid canvas{width:100px;height:100px}.mini #fgrid div{font-size:22px}.mini #fv{font-size:24px}.mini #fcard .gift{width:130px;height:130px}.mini #falive canvas{width:66px;height:66px}.mini .fv{font-size:24px}.mini .fv b{font-size:34px}\n#fout{display:flex;justify-content:center;gap:50px}#fout>div{display:flex;flex-direction:column;align-items:center;gap:10px;animation:in .6s var(--sp) both;max-width:760px}#fout canvas{width:270px;height:270px;margin-top:16px;animation:bn .6s infinite}#fout:not(.two)>div{max-width:none}#fout.two canvas{width:250px;height:250px}#fout.two h1{font-size:68px}#fout.two .wp{font-size:34px;padding:8px 30px}#fout.two .sub{font-size:32px}.tall #fout.two{gap:16px}.tall #fout.two h1{font-size:48px}.tall #fout.two canvas{width:210px;height:210px}.tall #fout.two .wp{font-size:25px;padding:8px 18px}.mini #fout canvas{width:150px;height:150px}.mini #fout.two h1{font-size:34px}\n#fin[data-s=champ] h1,#fin[data-s=champ] .sub{color:#fff}#fin[data-s=champ] .one{background:var(--sun);color:var(--ink)}\n/*DEMOCSS*/\n</style></head><body>\n<div id=\"show\"><canvas id=\"bg\"></canvas><canvas id=\"cv\"></canvas><div id=\"stage\">\n<section id=\"lobby\"><div id=\"join\"><h1>แข่งเป็ดนิ้วไว</h1><canvas id=\"qr\"></canvas><p id=\"jp\">สแกน รับเป็ดของคุณ แล้วลุย!</p><div id=\"url\"></div><div id=\"cnt\"><b id=\"cn\">0</b> ตัวพร้อมแข่ง</div></div><div id=\"grid\"></div><div id=\"pages\"></div><div id=\"new\"></div></section>\n<section id=\"race\" hidden><div id=\"clock\"><b></b></div><div id=\"toast\"></div><div id=\"side\"><h2 id=\"lt\">10 อันดับแรก</h2><ol id=\"top\"></ol></div></section>\n<div id=\"num\" hidden></div>\n<section id=\"prize\" hidden></section><section id=\"hud\" hidden><div id=\"lf\">เหลือ <b></b> ตัว</div><div id=\"tl\"></div><div id=\"pz\"></div></section><div id=\"dark\" hidden><span>ผู้โชคดีคือ…</span></div>\n<section id=\"fin\" hidden><div id=\"fcard\"></div><div id=\"fhud\" hidden><div id=\"fl\">เหลือ <b></b> คน</div><div id=\"ftoast\"></div><div id=\"fp\"></div></div></section>\n<section id=\"won\" hidden></section><section id=\"wins\" hidden><h1>ผู้โชคดีทั้งหมด</h1><div id=\"wl\"></div></section>\n<section id=\"end\" hidden><h1 id=\"eh\"></h1><div id=\"pods\"></div><div id=\"rest\"></div></section>\n</div><div id=\"wipe\"><i style=\"background:#ffc928\"></i><i style=\"background:#ff3d71;animation-delay:.07s\"></i><i style=\"background:#5b5bf7;animation-delay:.14s\"></i></div><canvas id=\"fxc\"></canvas>\n<div id=\"plist\" hidden></div><div id=\"off\" hidden>หลุดการเชื่อมต่อ กำลังต่อใหม่…</div></div>\n<div id=\"menu\" hidden><button id=\"fset\">ผู้เข้ารอบและโบนัส</button><button id=\"people_\">รายชื่อและรางวัล</button><button id=\"wb\">ดูผู้ได้รางวัล</button><button id=\"wcsv\">ไฟล์ผู้ได้รางวัล</button><button id=\"clr\">ล้างผู้ได้รางวัล (หลังซ้อม)</button><button id=\"sec\">เวลาแข่ง: 20 วินาที</button><button id=\"again\">แข่งอีกรอบ (ทุกคน)</button><button id=\"back\">กลับหน้ารอ</button><button id=\"who\">ผู้เล่น</button><button id=\"bot20\">เพิ่มบอท 20 ตัว</button><button id=\"bot100\">เพิ่มบอท 100 ตัว</button><button id=\"nobot\">ลบบอททั้งหมด</button><button id=\"rst\" style=\"color:#c81448\">รีเซ็ตผู้เล่นทั้งหมด</button><button id=\"csv\">ไฟล์ผลแข่ง</button><button id=\"full\">เต็มจอ</button></div>\n<div id=\"ctl\"><div id=\"md\"><button id=\"mt\">แตะแข่ง</button><button id=\"ml\">จับรางวัล</button><button id=\"mf\">จับรางวัล 2</button></div><button id=\"snd\" class=\"ic off\" aria-label=\"เพลง\"><svg class=\"i\" viewBox=\"0 0 24 24\"><path d=\"M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13\"/></svg><span>เปิดเพลง</span></button><button id=\"more\" class=\"ic\" aria-label=\"เพิ่มเติม\"><svg class=\"i\" viewBox=\"0 0 24 24\"><path d=\"M5 12h.01M12 12h.01M19 12h.01\" stroke-width=\"3.4\"/></svg></button><button id=\"no\" hidden>ไม่อยู่: จับใหม่</button><button id=\"next\" aria-label=\"ถัดไป\"><span id=\"nx\">เริ่มแข่ง</span><svg class=\"i\" viewBox=\"0 0 24 24\"><path d=\"M5 12h14M13 6l6 6-6 6\"/></svg></button></div>\n<dialog id=\"dlg\"><h2>รายชื่อพนักงาน</h2><p>บรรทัดละ 1 คน คัดลอกจาก Excel ได้เลย: คอลัมน์แรกชื่อ คอลัมน์สองฝ่าย (ไม่ใส่ฝ่ายก็ได้) 1 บรรทัด = 1 สิทธิ์</p><label for=\"ta\" hidden>รายชื่อพนักงาน</label><textarea id=\"ta\" aria-label=\"รายชื่อพนักงาน\" placeholder=\"สมชาย ใจดี, บัญชี\"></textarea><p><button class=\"main\" id=\"sr\">บันทึกรายชื่อ</button></p><p class=\"msg\" id=\"rm\"></p><label><input type=\"checkbox\" id=\"la\" checked style=\"width:24px;height:24px\"> คนที่ไม่มีมือถือก็มีสิทธิ์ลุ้นด้วย</label><h2 style=\"margin-top:18px\">รางวัล</h2><p>จำนวนรางวัล <input id=\"pcount\" type=\"number\" min=\"1\" max=\"100\" style=\"width:90px;height:40px;font-size:20px;text-align:center\"> รางวัล (กดบันทึกรางวัลเพื่อใช้) — จับจากรางวัลสุดท้ายไล่ถึงที่ 1 รางวัลที่ 3, 2 และ 1 มีโชว์ยาวพิเศษ</p><div id=\"pf\"></div><p><button class=\"main\" id=\"sp\">บันทึกรางวัล</button> <button id=\"dx\">ปิด</button></p><p class=\"msg\" id=\"pm\"></p></dialog>\n<dialog id=\"fdlg\"><h2>ผู้เข้ารอบ 10 คน</h2><p>ระบบคัดให้อัตโนมัติ แก้เองได้ที่นี่: กดชื่อเพื่อเอาออก ค้นหาเพื่อเพิ่ม</p><div id=\"fids\"></div><p class=\"msg\" id=\"fn\"></p><label><input type=\"text\" id=\"fq\" placeholder=\"ค้นหาชื่อเพื่อเพิ่ม\" aria-label=\"ค้นหาชื่อ\"></label><div id=\"fres\"></div><p><button id=\"fr\">สุ่มเติมที่ว่าง</button></p><h2 style=\"margin-top:14px\">โบนัสสำหรับคนทายที่ 1 ถูก</h2><p>สุ่ม 1 คนจากทุกคนที่ทายถูก</p><label><input type=\"text\" id=\"fb\" maxlength=\"60\" placeholder=\"ของรางวัลโบนัส\" aria-label=\"ของรางวัลโบนัส\"></label><p><button class=\"main\" id=\"fx_\">เสร็จ</button></p></dialog>\n<script>const INK='#11131a';\nconst mix=(a,b,t)=>{const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),x=p(a),y=p(b);return'#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('')};\nconst DC=['#ffc928','#ff6f91','#6f7bff','#1fc8a5','#ff8a3d','#ffffff','#b07cff','#53b9ff','#a6d93b','#3c4257'];\n// 10 colours x 5 patterns x 12 hats x 3 eyewear x 5 neckwear x 3 moods = 27,000 different ducks\nconst LOOKS=27000;\nfunction duckParts(n){const r=k=>{const v=n%k;n=Math.floor(n/k);return v};return{c:r(10),hat:r(12),neck:r(5),pat:r(5),eye:r(3),mood:r(3)}}\nfunction hatArt(g,H){const F=(d,c)=>{g.fillStyle=c;g.fill(typeof d==='string'?new Path2D(d):d)},E=(x,y,a,b=a,r=0)=>{const p=new Path2D();p.ellipse(x,y,a,b,r,0,7);return p};\n  if(H===1){const p=new Path2D('M-15 3L0 -27L15 3Q0 9 -15 3Z');F(p,'#ff3d71');g.save();g.clip(p);g.strokeStyle='#fff';g.lineWidth=4;for(const k of[-16,-6,4]){g.beginPath();g.moveTo(-20,k+3);g.lineTo(20,k-6);g.stroke()}g.restore();F(E(0,-27,5),'#ffc928')}\n  if(H===2){F('M-18 5L-21 -15L-10 -5L0 -20L10 -5L21 -15L18 5Q0 0 -18 5Z','#ffb700');F(E(0,-4,3.2),'#e0245e');F(E(-11,-1,2.2),'#5b5bf7');F(E(11,-1,2.2),'#5b5bf7')}\n  if(H===3)for(const[x,y,c]of[[-20,7,'#fff'],[-10,0,'#ffc928'],[2,-3,'#ff5f8f'],[13,0,'#ffc928'],[22,7,'#fff']]){for(let i=0;i<5;i++)F(E(x+Math.cos(i*1.257)*4,y+Math.sin(i*1.257)*4,3.6),c);F(E(x,y,2.5),'#ff9d1f')}\n  if(H===4){F('M-21 5Q-21 -19 0 -19Q21 -19 21 5Z','#ffc928');F('M-24 3H30Q32 9 26 9H-22Q-26 8 -24 3Z','#f0a800');F('M-4 -20H4V4H-4Z','#ffdf70')} // safety helmet\n  if(H===5){F('M-34 9Q-10 -8 0 -22Q10 -8 34 9Q0 17 -34 9Z','#dcae5e');g.strokeStyle='#b98a3e';g.lineWidth=1.6;for(const k of[.35,.68]){g.beginPath();g.ellipse(0,-22+31*k,34*k,6*k,0,.15,3);g.stroke()}} // rice farmer hat\n  if(H===6){g.strokeStyle='#22303c';g.lineWidth=5;g.beginPath();g.arc(2,24,29,3.5,5.9);g.stroke();F(E(-8,24,8,11),'#ff3d71');F(E(-8,24,4.5,7),'#ff8fae')}\n  if(H===7){F('M-20 6Q-20 -15 1 -15Q20 -15 20 6Z','#5b5bf7');F('M14 2Q36 1 39 9Q26 11 14 7Z','#3a3ad0');F(E(0,-15,3),'#3a3ad0')}\n  if(H===8)for(let i=0;i<5;i++)F(E(-15+i*8,-5-Math.sin(i*.8)*8,6,12,-.35+i*.14),['#ff3d71','#ff7a1a','#ffc928','#1fc8a5','#5b5bf7'][i]); // mohawk\n  if(H===9){F('M-15 2Q-28 -16 -13 -22Q-8 -33 2 -27Q15 -33 18 -20Q29 -12 16 2Z','#fff');F('M-16 0H17V9Q0 13 -16 9Z','#eef0f7')} // chef\n  if(H===10){F('M-12 3V-26H14V3Z','#22242e');F('M-12 -7H14V0H-12Z','#ff3d71');F(E(1,4,26,5),'#22242e')}\n  if(H===11){F('M0 2Q-4 -12 -12 -18Q-2 -20 2 -10Q6 -24 16 -22Q10 -12 6 2Z','#12a150')} // sprout\n}\n// Face pressed flat against the glass. Box 200 x 200.\nfunction splatArt(g,s,n,t=0){const L=duckParts(n),C=DC[L.c],dark=L.c===9,E=(x,y,a,b,c,r=0)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,a,b,r,0,7);g.fill()};g.save();g.scale(s/200,s/200);g.lineCap='round';\n  const sh=mix(C,'#3a1a5c',L.c===5?.14:.22),lt=mix(C,'#ffffff',dark?.18:.3);E(26,122,30,15,sh,-.7);E(174,122,30,15,sh,.7);for(const k of[-1,1])for(let i=0;i<3;i++)E(100+k*(88+i*5),100+i*13,15,6,sh,k*(-.5+i*.3));E(100,134,66,54,C);E(100,146,46,34,lt);E(100,72,62,50,C);E(100,84,46,30,lt);E(72,190,17,9,'#ff8126',-.3);E(128,190,17,9,'#ff8126',.3);\n  E(74,62,21,24,'#fff');E(126,62,21,24,'#fff');E(79+Math.sin(t*9)*3,65,7,9,INK);E(119+Math.cos(t*8)*3,58,7,9,INK);if(L.eye===1){g.fillStyle='#16161f';g.save();g.translate(100,46);g.rotate(.22);g.beginPath();g.roundRect(-46,-8,42,24,9);g.roundRect(6,-8,42,24,9);g.fill();g.fillRect(-10,-4,22,6);g.restore()}\n  g.fillStyle=L.c===4?'#ffd23f':'#ff8126';g.beginPath();g.ellipse(100,98,38,17,.06,0,7);g.fill();g.strokeStyle='rgba(120,30,0,.5)';g.lineWidth=4;g.beginPath();g.moveTo(66,98);g.quadraticCurveTo(84,106,100,98);g.quadraticCurveTo(118,90,134,99);g.stroke();E(54,90,11,8,'rgba(255,80,110,.45)');E(146,90,11,8,'rgba(255,80,110,.45)');\n  g.save();g.translate(106,28);g.rotate(.28);g.scale(1.55,1.25);hatArt(g,L.hat===6?0:L.hat);g.restore();g.restore()}\n// Faces right. Box 120 x 120; the waterline sits near y = 100.\nfunction drawDuck(g,s,n,o={}){\n  const L=duckParts(n),C=DC[L.c],dark=L.c===9,sh=mix(C,'#3a1a5c',L.c===5?.14:.24);g.save();g.scale(s/120,s/120);g.lineCap=g.lineJoin='round';\n  const F=(d,c)=>{g.fillStyle=c;g.fill(typeof d==='string'?new Path2D(d):d)},E=(x,y,a,b=a,r=0)=>{const p=new Path2D();p.ellipse(x,y,a,b,r,0,7);return p},G=(c,a,b)=>{const q=g.createLinearGradient(0,a,0,b);q.addColorStop(0,mix(c,'#ffffff',dark?.16:.3));q.addColorStop(.5,c);q.addColorStop(1,mix(c,'#3a1a5c',L.c===5?.12:.2));return q};\n  const body=new Path2D('M7 60Q4 50 12 53Q24 63 42 59Q56 55 72 60Q101 64 101 82Q101 106 58 106Q12 106 7 60Z');\n  F(body,G(C,50,108));g.save();g.clip(body);const A=mix(C,dark?'#ffffff':'#ffffff',dark?.3:.55),B=[ '#ffffff','#ffe08a','#ffffff','#fff3b0','#fff0d6','#ff9fb5','#ffe27a','#ffffff','#fff6c2','#ffc928'][L.c];\n  if(L.pat===1)for(const[x,y,r]of[[22,78,6],[36,94,7],[70,74,5],[84,90,7],[60,97,4],[92,74,4],[14,94,4]])F(E(x,y,r),B); // spots\n  if(L.pat===2){g.strokeStyle=B;g.lineWidth=6;for(const x of[10,26,42,78,94]){g.beginPath();g.moveTo(x,50);g.quadraticCurveTo(x+9,80,x-2,110);g.stroke()}} // stripes\n  if(L.pat===3)F('M0 92Q14 84 28 92T56 92T84 92T112 92V112H0Z',B); // two-tone\n  if(L.pat===4)for(const[x,y,r]of[[20,82,7],[84,78,6],[72,96,6],[36,98,5]]){let d='';for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,q=i%2?r*.45:r;d+=(i?'L':'M')+(x+Math.cos(a)*q)+' '+(y+Math.sin(a)*q)}F(d+'Z',B)} // stars\n  g.restore();\n  F('M28 72Q46 60 66 71Q64 90 46 91Q30 90 28 72Z',sh);F('M30 71Q47 61 64 71Q60 84 46 85Q33 84 30 71Z',mix(C,'#ffffff',dark?.2:.22));\n  const head=E(78,40,25,24);F(head,G(C,14,66));F(E(69,27,10,5,-.5),'rgba(255,255,255,.35)');\n  // neckwear\n  if(L.neck===1){F('M57 57Q76 68 97 55L98 63Q76 76 56 65Z','#e0245e');F('M60 64L50 84L62 81L66 67Z','#b81549')}\n  if(L.neck===2){F('M77 66L63 58V75Z','#5b5bf7');F('M77 66L91 58V75Z','#5b5bf7');F(E(77,66,4.5),'#3a3ad0')}\n  if(L.neck===3){g.strokeStyle='#ffb700';g.lineWidth=4.5;g.beginPath();g.arc(77,48,20,.5,2.65);g.stroke();F(E(77,71,7),'#ffc928');F(E(77,71,3.6),'#e89a00')}\n  if(L.neck===4){const p=new Path2D();p.ellipse(54,93,51,13,0,0,7);F(p,'#ffffff');g.save();g.clip(p);for(let i=0;i<5;i++)F(`M${6+i*24} 78h12l-4 32h-12z`,'#ff3d71');g.restore()}\n  // beak\n  const bk=dark?'#ffb01f':L.c===4?'#ffd23f':'#ff8126';F('M96 40Q117 37 117 46Q113 54 95 52Z',bk);if(L.mood===1||o.go){F('M95 50Q108 53 111 50Q110 62 97 59Z',mix(bk,'#a02a00',.3))}\n  F(E(73,51,5.5,4),'rgba(255,90,120,.45)');\n  // eyes\n  if(L.eye===1){F('M72 30H103V36Q102 46 94 46Q87 46 86 37H84Q83 46 77 46Q71 46 71 34Z','#16161f');F('M56 31H74V35H56Z','#16161f');F('M88 34H94L90 42Q88 40 88 34Z','rgba(255,255,255,.4)')}\n  else{if(L.mood===2){g.strokeStyle=dark?'#fff':INK;g.lineWidth=3.6;g.beginPath();g.arc(85,39,6,3.4,6);g.stroke()}else{if(dark)F(E(85,36,8.4,9.4),'#fff');F(E(85,36,6,7.4),INK);F(E(83,33,2.4),'#fff');F(E(87,39,1.2),'rgba(255,255,255,.8)')}\n    if(L.eye===2){g.strokeStyle='#22303c';g.lineWidth=5;g.beginPath();g.moveTo(54,32);g.lineTo(74,33);g.stroke();g.lineWidth=4;g.strokeStyle='#ff7a1a';g.stroke(E(86,36,12,11));F(E(86,36,11,10),'rgba(120,220,255,.35)')}}\n  // hats\n  g.save();g.translate(74,18);g.rotate(-.1);hatArt(g,L.hat);\n  g.restore();\n  if(o.num!=null){const t=String(o.num);g.font=`800 ${t.length>3?17:21}px Prompt,Loma,sans-serif`;g.textAlign='center';g.textBaseline='middle';const w=Math.max(28,g.measureText(t).width+12);g.fillStyle='#fff';g.beginPath();g.roundRect(46-w/2,66,w,25,12.5);g.fill();g.fillStyle=INK;g.fillText(t,46,79.5)}\n  g.restore();\n}\n</script><script>// ---- art and movement for the prize draw ----\nfunction crocArt(g,s,open){ // faces right, width s\n  g.save();g.scale(s/200,s/200);g.translate(-100,-50);const F=(d,c)=>{g.fillStyle=c;g.fill(new Path2D(d))},E=(x,y,a,b,c)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,a,b,0,0,7);g.fill()};\n  F('M2 60Q20 34 60 40Q96 22 124 38L126 78Q70 92 30 78Q14 74 2 60Z','#1f9d57');for(let i=0;i<6;i++)F(`M${24+i*15} 44l8 -15l8 13z`,'#15793f');F('M30 76Q80 92 126 78L126 66Q80 78 30 68Z','#bfe8a3');\n  g.save();g.translate(118,58);g.rotate(-open*.42);F('M-12 -22Q10 -30 40 -14Q78 -10 80 2H-10Z','#27b566');for(let i=0;i<6;i++)F(`M${20+i*10} 1l5 9l5 -9z`,'#fff');E(8,-24,12,12,'#27b566');E(10,-25,8,8.5,'#fff');E(13,-24,4,5,'#11131a');E(72,-8,2.6,2,'#15793f');g.restore();\n  g.save();g.translate(118,62);g.rotate(open*.3);F('M-12 18Q40 24 78 4V0H-10Z','#1f9d57');F('M0 0H76V4Q40 12 0 8Z','#e0405f');for(let i=0;i<5;i++)F(`M${24+i*10} 2l5 -8l5 8z`,'#fff');g.restore();g.restore()}\nfunction whirlArt(g,x,y,r,t){if(r<2)return;g.save();g.translate(x,y);g.scale(1,.62);const q=g.createRadialGradient(0,0,r*.05,0,0,r);q.addColorStop(0,'#0b2a66');q.addColorStop(.55,'rgba(22,82,180,.85)');q.addColorStop(1,'rgba(60,150,240,0)');g.fillStyle=q;g.beginPath();g.arc(0,0,r,0,7);g.fill();g.strokeStyle='rgba(255,255,255,.75)';g.lineCap='round';for(let a=0;a<3;a++){g.lineWidth=r*.035;g.beginPath();for(let i=0;i<=34;i++){const k=i/34,an=a*2.09+k*7+t*5,R=r*.92*(1-k*.9);g.lineTo(Math.cos(an)*R,Math.sin(an)*R)}g.stroke()}g.restore()}\nfunction giftArt(g,s,c){g.save();g.scale(s/200,s/200);const R=(x,y,w,h,r,f)=>{g.fillStyle=f;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()},F=(d,f)=>{g.fillStyle=f;g.fill(new Path2D(d))};R(30,86,140,104,16,c);R(104,86,66,104,16,'rgba(17,19,26,.1)');R(20,62,160,36,12,mix(c,'#ffffff',.2));R(86,62,28,128,2,'#ffc928');F('M100 62Q60 60 48 40Q44 16 66 18Q92 22 100 62Z','#ffc928');F('M100 62Q140 60 152 40Q156 16 134 18Q108 22 100 62Z','#ffb000');F('M98 58Q74 52 62 38Q62 28 70 30Q86 34 98 58ZM102 58Q126 52 138 38Q138 28 130 30Q114 34 102 58Z','#e08a00');g.beginPath();g.fillStyle='#ffdb70';g.arc(100,61,12,0,7);g.fill();g.restore()}\nconst KIND={whirl:['น้ำวน!','whirl'],croc:['จระเข้มาแล้ว!','croc'],wave:['คลื่นยักษ์!','wave'],balloon:['ลูกโป่งพาลอย!','balloon']};\nconst hash=(n,k)=>{const x=Math.sin(n*127.1+k*311.7)*43758.5;return x-Math.floor(x)};\n// ---- LUCKY DRAW 2: ten finalists, a different game for every prize ----\nconst FG={stars:['สอยดาว','เลือกดาวคนละ 1 ดวง มี 2 ดวงที่ตกรอบ'],rope:['ดึงเชือก','เลือกเชือก 1 เส้น แล้วดึงพร้อมกัน ระวังลูกตุ้ม 1 ตัน'],teeth:['ฟันจระเข้','เลือกฟันคนละ 1 ซี่ มีซี่เดียวที่จระเข้จะงับ'],balloon:['ลูกโป่งมรณะ','เลือกสูบ 1, 2 หรือ 3 ครั้ง ใครทำแตกต้องออก'],bridge:['สะพานแก้ว','ซ้ายหรือขวา? ทุกก้าวมีกระจกร้าว 1 แผ่น'],wheel:['หยุดวงล้อ','กดหยุดวงล้อของตัวเอง ใครได้เลขน้อยที่สุดต้องออก'],chest:['หีบสมบัติ','กุญแจ 6 ดอก ผลัดกันเลือก ใครไขหีบได้ ชนะ!']};\nconst FBG={stars:['#2c2f86','#120f3d'],rope:['#9fe6ff','#2f9bd8'],teeth:['#c9f2a0','#2f9a6a'],balloon:['#ffd0e6','#ff5f8f'],bridge:['#6f6bff','#170f55'],wheel:['#7a3bd0','#1c0b4a'],chest:['#4a2a8f','#150b33']};\n</script><script>// ---- original music, played live by the browser ----\nclass Band{\n  constructor(ctx){this.c=ctx;const k=ctx.createDynamicsCompressor();k.threshold.value=-16;k.ratio.value=5;this.out=ctx.createGain();this.out.gain.value=1;const lim=ctx.createDynamicsCompressor();lim.threshold.value=-5;lim.knee.value=0;lim.ratio.value=20;lim.attack.value=.001;lim.release.value=.12;const end=ctx.createGain();end.gain.value=.82;this.out.connect(k).connect(lim).connect(end).connect(ctx.destination);this.mu=ctx.createGain();this.mu.gain.value=.75;this.mu.connect(this.out);\n    const n=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),d=n.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;this.noise=n;this.mode=null;\n    const ir=ctx.createBuffer(2,ctx.sampleRate*2.2,ctx.sampleRate);for(let c=0;c<2;c++){const b=ir.getChannelData(c);for(let i=0;i<b.length;i++)b[i]=(Math.random()*2-1)*(1-i/b.length)**3.2}const cv=ctx.createConvolver();cv.buffer=ir;const rg=ctx.createGain();rg.gain.value=.5;cv.connect(rg).connect(this.out);this.room=cv;\n    const sh=ctx.createWaveShaper(),cu=new Float32Array(1024);for(let i=0;i<1024;i++){const x=i/512-1;cu[i]=Math.tanh(x*4)}sh.curve=cu;const sg=ctx.createGain();sg.gain.value=.75;sh.connect(sg);sg.connect(this.out);sg.connect(cv);this.grit=sh;this.files={}}\n  // recorded files, when the server has them, replace the built-in sounds\n  async load(url,names){for(const n of names)try{const r=await fetch(url+n+'.mp3');if(r.ok)this.files[n]=await this.c.decodeAudioData(await r.arrayBuffer())}catch{}}\n  file(n,v=1,loop){const b=this.files[n];if(!b)return null;const s=this.c.createBufferSource(),g=this.c.createGain();s.buffer=b;s.loop=!!loop;g.gain.value=v;s.connect(g).connect(this.c.destination);s.start();return{s,g}}\n  sweep(t,d,v,f0,f1,q=1,to){const c=this.c,s=c.createBufferSource(),g=c.createGain(),f=c.createBiquadFilter();s.buffer=this.noise;s.loop=true;f.type='bandpass';f.Q.value=q;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+d);g.gain.setValueAtTime(.0008,t);g.gain.exponentialRampToValueAtTime(v,t+d*.92);g.gain.linearRampToValueAtTime(0,t+d);s.connect(f).connect(g).connect(to||this.out);s.start(t);s.stop(t+d+.05)}\n  boom(lv=1){const c=this.c,t=c.currentTime+.005;if(this.file('boom',.5+lv*.5))return;const o=(f,to,d,v,ty,dst)=>{const s=c.createOscillator(),g=c.createGain();s.type=ty;s.frequency.setValueAtTime(f,t);s.frequency.exponentialRampToValueAtTime(to,t+d*.5);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0008,t+d);s.connect(g).connect(dst);s.start(t);s.stop(t+d+.05)};\n    o(150,30,1.1+lv*1.3,1.5*lv,'sine',this.grit);o(82,24,1.6+lv,1.1*lv,'sine',this.out);o(320,50,.25,.9*lv,'square',this.grit);\n    const n=(d,v,fr,ty,dst)=>{const s=c.createBufferSource(),g=c.createGain(),f=c.createBiquadFilter();s.buffer=this.noise;s.loop=true;f.type=ty;f.frequency.setValueAtTime(fr,t);f.frequency.exponentialRampToValueAtTime(Math.max(60,fr*.08),t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0008,t+d);s.connect(f).connect(g).connect(dst);s.start(t,Math.random()*.5);s.stop(t+d+.05)};n(.9+lv*1.2,1.2*lv,5200,'lowpass',this.grit);n(.08,1,2500,'highpass',this.out);n(2.4,.35*lv,900,'lowpass',this.room)}\n  tone(f,t,d,type,v,o={}){const c=this.c,s=c.createOscillator(),g=c.createGain(),l=c.createBiquadFilter();s.type=type;s.frequency.setValueAtTime(f,t);if(o.to)s.frequency.exponentialRampToValueAtTime(o.to,t+d);if(o.det)s.detune.value=o.det;l.type='lowpass';l.frequency.setValueAtTime(o.lp||9000,t);if(o.lp)l.frequency.exponentialRampToValueAtTime(Math.max(200,o.lp*.25),t+d);g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(v,t+(o.at||.004));g.gain.exponentialRampToValueAtTime(.0008,t+d);s.connect(l).connect(g).connect(o.fx?this.out:this.mu);s.start(t);s.stop(t+d+.02)}\n  hit(t,d,v,hp,fx){const c=this.c,s=c.createBufferSource(),g=c.createGain(),f=c.createBiquadFilter();s.buffer=this.noise;f.type='highpass';f.frequency.value=hp;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0008,t+d);s.connect(f).connect(g).connect(fx?this.out:this.mu);s.start(t,Math.random()*.4);s.stop(t+d+.02)}\n  n(i){const s=[0,3,5,7,10],o=Math.floor(i/5);return 220*2**((s[((i%5)+5)%5]+12*o)/12)} // A minor pentatonic, the mor lam scale\n  step(i,t,m,hot){\n    const s=i%16,bar=Math.floor(i/16)%4,d=60/this.bpm/4;\n    const L={lobby:[5,-9,7,8,9,-9,8,7,5,7,-9,5,4,-9,2,4, 5,-9,7,8,9,10,9,8,7,-9,8,7,5,-9,-9,-9, 9,-9,10,9,8,-9,7,8,9,-9,8,7,5,7,8,-9, 7,5,4,-9,2,4,5,-9,7,-9,5,4,5,-9,-9,-9],\n      think:[5,-9,-9,7,-9,-9,8,-9,7,-9,-9,5,-9,-9,4,-9, 5,-9,-9,7,-9,-9,9,-9,8,-9,-9,7,-9,-9,8,-9, 9,-9,-9,8,-9,-9,7,-9,8,-9,-9,7,-9,-9,5,-9, 4,-9,-9,5,-9,-9,7,-9,5,-9,4,-9,2,-9,4,-9],\n      board:[10,-9,10,9,10,-9,8,-9,9,-9,9,8,9,-9,7,-9, 8,-9,8,7,8,-9,5,-9,7,8,9,-9,10,-9,9,-9, 10,-9,10,9,10,-9,12,-9,10,9,8,-9,9,-9,8,7, 5,7,8,9,10,-9,8,-9,10,-9,10,-9,10,-9,-9,-9]}[m==='party'?'board':m];\n    const B=[[0,0,3,0],[-2,-2,0,-2],[-1,-1,1,-1],[0,3,2,0]][bar],x=L[bar*16+s];\n    if(x>-9){const f=this.n(x);this.tone(f,t,.22,'sawtooth',.13,{lp:4200});this.tone(f,t,.2,'square',.05,{lp:3000,det:9});if(m!=='think'&&s%4===2)this.tone(f,t+d,.1,'sawtooth',.06,{lp:3000})}\n    if(s%4===0)this.tone(this.n(B[s/4]-5)/2,t,.26,'triangle',.5);if(m!=='think'&&s%4===2)this.tone(this.n(B[(s-2)/4]-5),t,.12,'triangle',.28);\n    if(s%4===0)this.tone(150,t,.16,'sine',.75,{to:42});\n    if(s%8===4)this.hit(t,.13,m==='think'?.18:.34,1500);\n    if(s%4===2)this.tone(3350,t,.16,'sine',.09),this.tone(5230,t,.1,'sine',.04);\n    if(m!=='think'||hot)if(s%2)this.hit(t,.035,.12,7000);\n    if(bar===3&&s>11&&m!=='think')this.hit(t,.07,.28,900);\n    if(m==='party'){const u=s%8;if(u===0||u===3||u===6)for(const k of[0,2,3,5])for(const e of[-11,11])this.tone(this.n(B[Math.floor(s/4)]+k),t,.2,'sawtooth',.05,{det:e,lp:5200});if(s%4===0){this.tone(170,t,.22,'sine',.8,{to:38});this.hit(t,.05,.3,6000)}if(s%8===4)this.hit(t,.22,.5,1100);if(i%64===0)this.hit(t,1.2,.4,4000)}\n    if(m!=='think'&&s===0)for(const k of[0,2,3])this.tone(this.n(B[0]+k),t,60/this.bpm*3.6,'square',.022,{at:.08,lp:1800});\n  }\n  play(m,len){this.stop();if(this.files[m]){this.fl=this.file(m,.8,true);return}this.mode=m;this.i=0;this.t0=this.c.currentTime;this.len=len;this.nt=this.t0+.06;this.mu.gain.cancelScheduledValues(0);this.mu.gain.value=.75;\n    const run=()=>{while(this.nt<this.c.currentTime+.25){const p=len?Math.min(1,(this.nt-this.t0)/len):0;this.bpm=m==='lobby'?124:m==='party'?140:m==='board'?(len?138+46*p*p:148):112+64*p*p;this.step(this.i++,this.nt,m,p>.55);this.nt+=60/this.bpm/4}};run();this.iv=setInterval(run,70)}\n  stop(){clearInterval(this.iv);this.iv=0;if(this.mode){const g=this.mu;g.gain.setValueAtTime(0,this.c.currentTime);const old=g;this.mu=this.c.createGain();this.mu.gain.value=.75;this.mu.connect(this.out);setTimeout(()=>old.disconnect(),300);this.mode=null}if(this.fl){try{this.fl.s.stop()}catch{}this.fl=null}}\n  fx(k,a=0){if(['drumroll','cheer','riser','smash'].includes(k==='roll'?'drumroll':k)&&this.file(k==='roll'?'drumroll':k,k==='cheer'?a||.8:.9))return;if(k==='win'&&this.file('winner'))return;const t=this.c.currentTime+.01,F={fx:1},N=(i,at,d,v,ty='square')=>this.tone(this.n(i),t+at,d,ty,v,{fx:1,lp:5000});\n    if(k==='join')N(5+a%6,0,.12,.1),N(8+a%6,.06,.16,.1);\n    if(k==='gong')this.tone(98,t,2.6,'sine',.6,F),this.tone(147,t,2,'triangle',.25,F),this.tone(263,t,1.5,'sine',.15,F),this.hit(t,.3,.2,2000,1);\n    if(k==='tick')this.tone(a?1320:990,t,.07,'square',.16,F);\n    if(k==='right')[5,7,9,10].forEach((x,i)=>N(x,i*.08,.3,.16));\n    if(k==='count')N(5+a,0,.05,.05);\n    if(k==='whoosh')for(let i=0;i<6;i++)this.hit(t+i*.03,.12,.07+.03*i,500+i*600,1);\n    if(k==='pass')N(7+a%5,0,.08,.12),N(10+a%5,.05,.14,.12);\n    if(k==='roll')for(let i=0;i<a*18;i++)this.hit(t+i/18,.07,.06+.28*i/(a*18),700,1);\n    if(k==='crash')this.hit(t,1.5,.5,3000,1),this.tone(130,t,.5,'sine',.7,{to:40,fx:1});\n    if(k==='boom')this.boom(a||1);\n    if(k==='slam'){this.tone(140,t,.6,'sine',2.6,{to:32,fx:1});this.tone(90,t,.4,'triangle',1.2,{to:40,fx:1});this.hit(t,.22,1.7,400,1);this.hit(t,.05,.6,3500,1)}\n    if(k==='smash'){this.hit(t,.18,2.4,600,1);this.hit(t,.5,.8,3800,1);this.tone(190,t,.4,'sine',2.4,{to:40,fx:1});for(let i=0;i<16;i++){const d=i<5?i*.012:.05+Math.random()*.5;this.tone(2400+Math.random()*5200,t+d,.1+Math.random()*.25,'sine',.13,{fx:1});if(i<9)this.hit(t+d,.06,.25,5000,1)}}\n    if(k==='squeak')for(let i=0;i<7;i++)this.tone(820+Math.random()*260-i*38,t+i*.15,.13,'triangle',.16,{to:1250-i*70,fx:1,at:.03});\n    if(k==='riser'){const d=a||3;this.sweep(t,d,.5,220,7000,1.4);this.sweep(t,d,.3,120,2600,3,this.room);for(const e of[-9,9]){const s=this.c.createOscillator(),g=this.c.createGain();s.type='sawtooth';s.detune.value=e;s.frequency.setValueAtTime(70,t);s.frequency.exponentialRampToValueAtTime(560,t+d);g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(.14,t+d*.95);g.gain.linearRampToValueAtTime(0,t+d);s.connect(g).connect(this.out);s.start(t);s.stop(t+d+.02)}for(let x=0,g=.4;x<d;x+=g,g=Math.max(.07,g*.9))this.tone(95,t+x,.1,'sine',.35+.4*x/d,{to:45,fx:1})}\n    if(k==='cheer'){const d=2.2+(a||.8)*2,v=.62*(a||.8);this.sweep(t,.5,v,500,1100,.6);for(const f of[620,1050,1700,2500]){const s=this.c.createBufferSource(),b=this.c.createBiquadFilter(),g=this.c.createGain(),l=this.c.createOscillator(),lg=this.c.createGain();s.buffer=this.noise;s.loop=true;s.playbackRate.value=.6+f/4000;b.type='bandpass';b.frequency.value=f;b.Q.value=1.6;g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(v,t+.35);g.gain.setValueAtTime(v,t+d*.5);g.gain.linearRampToValueAtTime(0,t+d);l.frequency.value=4+f/500;lg.gain.value=v*.35;l.connect(lg).connect(g.gain);s.connect(b).connect(g);g.connect(this.out);g.connect(this.room);s.start(t);s.stop(t+d);l.start(t);l.stop(t+d)}for(let i=0;i<9;i++){const x=t+.2+Math.random()*d*.6,f=700+Math.random()*700;this.tone(f,x,.5,'triangle',.05*(a||.8),{to:f*1.7,fx:1,at:.1})}}\n    if(k==='heart'){this.tone(62,t,.2,'sine',.95,{to:38,fx:1});this.tone(55,t+.2,.24,'sine',.7,{to:34,fx:1})}\n    if(k==='splash'){this.hit(t,.5,.35,900,1);this.hit(t+.08,.7,.2,2500,1)}\n    if(k==='chomp'){this.hit(t,.09,.6,300,1);this.tone(180,t,.12,'square',.3,{to:60,fx:1});this.hit(t+.22,.09,.5,300,1)}\n    if(k==='boost')this.tone(180,t,.7,'sawtooth',.14,{to:1100,fx:1,lp:4000});\n    if(k==='float')this.tone(400,t,.9,'sine',.2,{to:1300,fx:1});\n    if(k==='warn')[0,.16,.32].forEach(x=>this.tone(620,t+x,.11,'square',.16,{fx:1,lp:3000}));\n    if(k==='win'){[5,5,5,8,7,8,10].forEach((x,i)=>{const at=[0,.14,.28,.42,.7,.84,.98][i];N(x,at,i>5?1.4:.3,.2,'sawtooth');N(x-5,at,i>5?1.4:.3,.14);N(x+2,at,i>5?1.4:.25,.08)});}\n  }\n}\n</script><script>/*DEMO*/</script>\n<script>{\nconst $=i=>document.getElementById(i),mk=(t,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;return e},num=n=>n.toLocaleString('en-US'),key=new URLSearchParams(location.search).get('key')||'',demo=typeof startDemo==='function',still=matchMedia('(prefers-reduced-motion:reduce)').matches;\nconst duck=(p,px,o)=>{const c=document.createElement('canvas');c.className='a';c.width=c.height=px;drawDuck(c.getContext('2d'),px,p.look,o);return c};\nlet st={phase:'lobby',dur:20000,rows:[],wins:[],prizes:[],mode:'tap'},P=new Map(),pos=new Map(),go=0,send=()=>{},ac,band,muted=false,W=1,H=1,D=1,SH=900,tall=false,mini=false,conf=[],spl=[],tmr=[],lastSec=99,cd=9,lead=0,leadAt=0,joinQ=[],joinAt=0,sec=20;\nconst later=(f,ms)=>tmr.push(setTimeout(f,ms)),fx=(k,a)=>{if(band&&!muted)band.fx(k,a)},music=(m,l)=>{if(band&&!muted)band.play(m,l)};\nconst bg=$('bg').getContext('2d'),g=$('cv').getContext('2d'),fc=$('fxc').getContext('2d'),sprites=new Map(),shown=new Map();\nfunction size(){const r=$('show').getBoundingClientRect();if(r.width<2)return;W=r.width;H=r.height;D=Math.min(1.5,devicePixelRatio||1);if(W<700)D=Math.min(2,devicePixelRatio||1);$('bg').width=Math.ceil(W/8);$('bg').height=Math.ceil(H/8);for(const i of['cv','fxc']){$(i).width=W*D;$(i).height=H*D}sprites.clear();tall=H>W*1.1;mini=!tall&&W<760;document.body.classList.toggle('tall',tall);document.body.classList.toggle('mini',mini);const w=tall?900:mini?800:1600;SH=tall?Math.max(1280,Math.min(1950,900*H/W)):mini?800*H/W:900;const k=Math.min(W/w,H/SH);$('stage').style.width=w+'px';$('stage').style.height=SH+'px';$('stage').style.transform=`scale(${k}) translate(-50%,-50%)`;if(st.phase==='lobby')page();place()}\nconst BL=[['255,201,40',.12,.2,.5],['255,61,113',.9,.12,.46],['91,91,247',.85,.95,.6],['0,200,160',.1,.95,.5]];\nfunction back(now){const b=bg,w=b.canvas.width,h=b.canvas.height,t=still?0:now/1000;b.fillStyle='#f7f8fc';b.fillRect(0,0,w,h);BL.forEach(([c,x,y,r],i)=>{const a=(x+Math.sin(t*.35+i*2)*.1)*w,d=(y+Math.cos(t*.3+i*1.7)*.1)*h,R=r*Math.max(w,h),q=b.createRadialGradient(a,d,0,a,d,R);q.addColorStop(0,`rgba(${c},.36)`);q.addColorStop(1,`rgba(${c},0)`);b.fillStyle=q;b.fillRect(0,0,w,h)});\n  fc.setTransform(D,0,0,D,0,0);fc.clearRect(0,0,W,H);for(const c of conf){c.x+=c.vx;c.y+=c.vy;c.vy+=c.g;c.vx*=.99;c.l--;c.a+=.2;fc.save();fc.globalAlpha=Math.min(1,c.l/25);fc.translate(c.x,c.y);fc.rotate(c.a);fc.fillStyle=c.c;fc.beginPath();fc.roundRect(-c.s,-c.s/2,c.s*2,c.s,c.s*.4);fc.fill();fc.restore()}conf=conf.filter(c=>c.l>0&&c.y<H+30);if(st.phase==='fin'){hitFx(now);champFx(now)}shakeTick()}\nconst CC=['#ffc928','#ff3d71','#5b5bf7','#00c8a0','#ff7a1a'],boom=(x,y,n=80)=>{if(still)return;for(let i=0;i<n;i++){const a=Math.random()*6.3,v=3+Math.random()*10;conf.push({x:x*W,y:y*H,vx:Math.cos(a)*v,vy:Math.sin(a)*v-4,g:.16,l:70+Math.random()*50,a,s:4+Math.random()*5,c:CC[i%5]})}},rain=()=>{if(!still)for(let i=0;i<180;i++)conf.push({x:Math.random()*W,y:-Math.random()*H*.6,vx:Math.random()*2-1,vy:1+Math.random()*2,g:.04,l:230,a:i,s:6,c:CC[i%5]})},wipe=()=>{const w=$('wipe');w.className='';w.offsetWidth;w.className='go'};\n// ---- the river ----\nfunction sprite(p,s){s=Math.round(s);const k=p.id+'|'+s;let c=sprites.get(k);if(!c){if(sprites.size>1600)sprites.clear();c=document.createElement('canvas');c.width=c.height=Math.ceil(s*D);drawDuck(c.getContext('2d'),s*D,p.look,{num:p.num,go:1});sprites.set(k,c)}return c}\nfunction river(now){\n  g.setTransform(D,0,0,D,0,0);g.clearRect(0,0,W,H);if(st.phase==='fin'){if(F_&&F_.s==='play'){g.save();finScene(now);g.restore()}else if(F_&&F_.s==='champ')champBg(now);return}const L=st.phase==='draw'?lotS:null;if(!L&&!(st.phase==='count'||st.phase==='race'||st.phase==='finish'||st.phase==='end'&&$('end').hidden))return;\n  const t=performance.now()-go,T=now/1000,k=W/(tall?900:mini?800:1600),top=mini?H*.24:tall?H*.17:H*.19,bot=tall&&!L?H-510*k:H,right=L||tall||mini?W:W-470*k,fx_=L?W*.88:right-(mini?46:90)*k*(tall?.9:1)-20*k,c=Math.max(6,16*k);\n  const wave=(y,a,f,o,fill)=>{g.fillStyle=fill;g.beginPath();g.moveTo(0,H);for(let x=0;x<=W+12;x+=12)g.lineTo(x,y+Math.sin(x*f/W*12+T*1.6+o)*a);g.lineTo(W,H);g.fill()};\n  wave(top-10*k,7*k,1,0,'#b9efff');const q=g.createLinearGradient(0,top,0,H);q.addColorStop(0,'#6fdcf5');q.addColorStop(.45,'#36b8ee');q.addColorStop(1,'#3b7df2');wave(top+6*k,7*k,1.3,2,q);\n  g.lineCap='round';g.lineWidth=Math.max(2,5*k);for(let i=0;i<38;i++){const y=top+((i*.618)%1)*(H-top)*.96+24*k,l=(50+(i%5)*26)*k,x=W-((i*197.3*k+(still?0:now*(.05+(i%4)*.025)*(L?L.slow?.5:2.6:st.phase==='race'?2.4:1)*k))%(W+l*2))+l*.5;g.strokeStyle=`rgba(255,255,255,${.16+(i%3)*.08})`;g.beginPath();g.moveTo(x-l,y);g.quadraticCurveTo(x-l/2,y-5*k,x,y);g.stroke()}\n  if(!L||L.fin){for(let y=0;top+8*k+y*c<bot;y++)for(let x=0;x<3;x++){g.fillStyle=(x+y)%2?'#11131a':'#fff';g.fillRect(fx_+x*c,top+8*k+y*c,c+.5,Math.min(c+.5,bot-top-8*k-y*c))}\n  const pf=Math.max(12,30*k);g.font=`800 ${pf}px Prompt,Loma,sans-serif`;g.textAlign='center';g.textBaseline='middle';const fw=g.measureText('เส้นชัย').width+pf*1.3,fX=Math.min(W-fw/2-6,fx_+c*1.5);g.fillStyle='#11131a';g.beginPath();g.roundRect(fX-fw/2,top-pf*1.2,fw,pf*1.8,pf);g.fill();g.fillStyle='#ffc928';g.fillText('เส้นชัย',fX,top-pf*.26)}if(L)return lotDucks(now,t,k,top,H,fx_);\n  const ids=[...pos.keys()].filter(i=>P.has(i)),N=ids.length;if(!N)return;const few=N<=12,hh=bot-top,s=few?Math.min(fx_*.17,hh/Math.max(4,N)*1.7):Math.max(mini?24:30,Math.min(130*k,Math.sqrt(fx_*hh/N)*1.45)),y0=top+s*.12,y1=bot-s*.96,mx=Math.max(1,...pos.values()),run=fx_-s*.9,tf=Math.min(1,Math.max(0,t/st.dur)),fin=st.phase==='finish'||st.phase==='end';\n  const rank=[...ids].sort((a,b)=>pos.get(b)-pos.get(a)||a-b),big=new Map(few?[]:rank.slice(0,tf>.08?5:0).map((id,i)=>[id,i?1.35:1.7]));\n  // Distance mixes taps with rank, so the pack stretches out and overtaking is easy to see. Order is always by taps.\n  const pl=new Map(rank.map((id,i)=>[id,N<2?1:1-i/(N-1)])),far=id=>{const r=pos.get(id)/mx;return r?few?.45*(.5+.5*pl.get(id))+.55*r**2:.65*(.25+.75*pl.get(id))+.35*r**2:0};\n  const it=ids.map((id,i)=>{const p=P.get(id),f=few?(i+.5)/N:(p.num*.6180339)%1,goal=far(id)*(fin?1.03:tf);let v=shown.get(id);if(!v)shown.set(id,v={x:0,s:1});const d=goal-v.x;v.x+=d*.09;v.s+=((big.get(id)||1)-v.s)*.08;const z=s*v.s;return{p,id,z,v:d,n:pos.get(id),x:8*k+v.x*run-(z-s)*.6+(v.x>.985?Math.min(1,(v.x-.985)*28)*s*1.1:0),y:y0+(y1-y0)*f-(z-s)*.8+(still?0:Math.sin(now/260+p.num)*s*.05),r:still?0:Math.sin(now/200+p.num*2)*.06}}).sort((a,b)=>a.y+a.z-b.y-b.z);\n  for(const d of it){g.fillStyle='rgba(10,50,120,.2)';g.beginPath();g.ellipse(d.x+d.z*.48,d.y+d.z*.88,d.z*.45,d.z*.09,0,0,7);g.fill();if(st.phase==='race'){g.strokeStyle='rgba(255,255,255,.6)';g.lineWidth=Math.max(1,d.z*.035);g.beginPath();g.moveTo(d.x-d.z*.3,d.y+d.z*.8);g.lineTo(d.x+d.z*.04,d.y+d.z*.84);g.moveTo(d.x-d.z*.2,d.y+d.z*.92);g.lineTo(d.x+d.z*.1,d.y+d.z*.91);g.stroke();if(!still&&big.has(d.id)&&Math.random()<.35)spl.push({x:d.x+d.z*.1,y:d.y+d.z*.85,vx:-1-Math.random()*3*k,vy:-1.5-Math.random()*3*k,l:24,r:d.z*.03+Math.random()*d.z*.03})}\n    g.save();g.translate(d.x+d.z/2,d.y+d.z*.7);g.rotate(d.r);g.drawImage(sprite(d.p,d.z>s*1.2?s*(d.z>s*1.5?1.7:1.35):s),-d.z/2,-d.z*.7,d.z,d.z);g.restore()}\n  g.fillStyle='rgba(255,255,255,.85)';for(const p of spl){p.x+=p.vx;p.y+=p.vy;p.vy+=.25;p.l--;g.beginPath();g.arc(p.x,p.y,p.r,0,7);g.fill()}spl=spl.filter(p=>p.l>0).slice(-160);\n  if(few||tf>.08){const L=(few?it:it.filter(d=>big.has(d.id))).sort((a,b)=>a.y-b.y),fs=Math.max(12,(few?30:28)*k);g.font=`700 ${fs}px Prompt,Loma,sans-serif`;g.textAlign='left';let py=-99;for(const d of L){const one=d.id===rank[0],w=g.measureText(d.p.name).width+fs*1.2;let x=few?d.x-w-4:d.x+d.z*.5-w/2,y=few?d.y+d.z*.62:d.y-fs*.1;if(x<4)x=few?d.x+d.z+4:4;x=Math.min(x,right-w-4);if(!few){y=Math.max(y,py+fs*1.8);py=y}g.fillStyle=one?'#ffc928':'#fff';g.beginPath();g.roundRect(x,y-fs*.85,w,fs*1.7,fs);g.fill();g.fillStyle='#11131a';g.fillText(d.p.name,x+fs*.6,y+fs*.04)}}\n}\n// ---- prize draw: the server has already picked the order; this plays the show ----\nlet lotS=null,hearts=[];\nfunction lotBuild(l){const ids=[...l.finals,...l.plan.flatMap(s=>s.out)],E=new Map();for(const id of ids)E.set(id,{id,x:hash(id,1)*.8-.9,y:.5,s:0,b:0,o:null});lotS={l,E,step:0,warn:0,left:l.N,slow:false,fin:false,nb:l.big?12800:99999,dark:false};hearts=[]}\nconst say=(t,w)=>{const d=mk('div',t,w?'w':''),b=$(st.phase==='fin'?'ftoast':'tl');b.replaceChildren(d);d.style.width='max-content';let z=parseFloat(getComputedStyle(d).fontSize);for(let i=0;i<30&&z>12&&d.offsetWidth>b.clientWidth;i++){z*=.94;d.style.fontSize=z+'px'}};\nfunction lotDucks(now,t,k,top,H,fx_){\n  const S=lotS,l=S.l,hh=H-top,steps=l.plan,last=steps.length?steps[steps.length-1].at:0;\n  while(S.warn<steps.length&&t>=steps[S.warn].at-1300){const p=steps[S.warn++];say(KIND[p.kind][0],1);fx('warn')}\n  while(S.step<steps.length&&t>=steps[S.step].at){const p=steps[S.step++];for(const id of p.out){const e=S.E.get(id);if(e)e.o={t:p.at+hash(id,7)*(p.out.length>1?700:0),kind:p.kind,x:e.x,y:e.y,s:S.step-1}}S.left=p.left;if(l.qual&&p.left===20)later(()=>{say('20 ตัวสุดท้าย! หาชื่อตัวเองเลย',1);fx('cheer',.5)},2200);const b=$('lf');b.children[0].textContent=p.left;b.className='';b.offsetWidth;b.className='p';fx({croc:'chomp',balloon:'float'}[p.kind]||'splash');\n    later(()=>say(p.out.length>1?`ตกรอบ ${p.out.length} ตัว`:(P.get(p.out[0])?.name||'')+' ตกรอบ!'),900);if(p.left<=10&&p.left>3)later(()=>fx('heart'),1500);if(p.left<=3)later(()=>{say(`${p.left} ตัวสุดท้าย!`,1);if(band)band.stop()},2100)}\n  if(t>S.nb&&t<last-2500){S.nb+=3900;const A=[...S.E.values()].filter(e=>!e.o).sort((a,b)=>a.x-b.x).slice(0,S.left>20?5:1);for(const e of A)e.b=1;fx('boost')}\n  const fin=!l.qual&&S.step>=steps.length&&t>last+1800;if(l.qual&&t>last+1900&&!S.ok){S.ok=1;say('10 ตัวเข้ารอบ!',1);fx('win');boom(.5,.5,120)}if(fin&&!S.fin)S.hb=now;S.fin=fin;S.slow=fin;if(fin&&now-(S.hb||0)>(S.dark?700:900)){S.hb=now;fx('heart')}\n  const A=[...S.E.values()].filter(e=>!e.o).sort((a,b)=>(a.id*.6180339)%1-(b.id*.6180339)%1),N=A.length,Q=l.qual&&N<=20,qc=tall?3:5,qr=Math.ceil(N/qc),s=Q?Math.min(W/qc*.52,hh/qr*.6):N>12?Math.max(mini?24:30,Math.min(200*k,Math.sqrt(W*hh/N)*1.3)):fin?Math.min(W*.2,hh*.4):Math.min(W*.17,hh/Math.max(4.4,N)*(mini?1.9:2.1)),T=t/1000,u=fin?Math.min(1,(t-last-1800)/(l.dark-last-1800)):0;\n  A.forEach((e,i)=>{const h=hash(e.id,1),q=hash(e.id,2),r=hash(e.id,3);let x=N>12?.47+.4*((h-.5)*1.1+.55*Math.sin(T*(.35+q*.5)+r*6.3)):.46+(i%3-1)*.25+.11*Math.sin(T*(.5+q*.5)+r*6.3);if(fin)x=.16+.6*u+(1-u*.75)*.1*Math.sin(T*(1.1+q*.5)+r*6.3)*Math.min(1,u*5);if(e.b>0){x+=.42*e.b;e.b=Math.max(0,e.b-.006)}x=Math.max(.03,Math.min(fin?.8:.93,x));if(Q)x=(i%qc+.5)/qc+(e.b>0?.05*e.b:0)+.016*Math.sin(T*1.3+r*6.3);const y=Q?(Math.floor(i/qc)+.5)/qr:(i+.5)/N,ez=t<0?.02:still?1:fin?.035:e.b>.5?.07:.03;e.x+=(x-e.x)*ez;e.y+=(y-e.y)*.05;e.s+=(s-e.s)*.06});\n  const lb=Q?50*k:N<=12?60*k+s*.12:0,X=e=>e.x*W,Y=e=>top+s*.35+e.y*(hh-s*.6-lb);\n  // things in the water\n  const hz=steps.map((p,i)=>({p,i,d:t-p.at})).filter(z=>z.d>-1300&&z.d<2100),pos_={};\n  for(const z of hz){const one=z.p.out.length===1,v=S.E.get(z.p.out[0]),cx=one?(v.o?v.o.x:v.x):.3+hash(z.i+l.place,5)*.4,cy=one?(v.o?v.o.y:v.y):.35+hash(z.i+l.place,6)*.3,a=Math.min(1,(z.d+1300)/900)*Math.min(1,(2100-z.d)/500);pos_[z.i]={cx:cx*W,cy:top+s*.35+cy*(hh-s*.6-lb),a,d:z.d};if(z.p.kind==='whirl')whirlArt(g,cx*W,pos_[z.i].cy,(one?s*1.1:Math.min(W,hh)*.42)*a,now/1000);if(z.p.kind==='croc'){const w=one?s*2.6:Math.min(W*.42,hh*.85),kx=(z.d+1300)/3400;pos_[z.i].mx=-w+(one?Math.min(1,(z.d+1300)/1300)*(cx*W+w*.45)+Math.max(0,z.d-500)/1600*W*1.2:kx*(W+w*2.2));pos_[z.i].w=w}if(z.p.kind==='wave')pos_[z.i].wx=W*1.15-(z.d+1300)/3000*W*1.5}\n  const D_=[];for(const e of S.E.values()){if(!e.o){D_.push({e,x:X(e),y:Y(e),s:e.s,r:still?0:Math.sin(now/(fin?320:210)+e.id)*.07});continue}\n    const o=e.o,d=t-o.t,z=pos_[o.s];if(d>1500||!z)continue;const q=Math.max(0,d)/1500,x0=o.x*W,y0=top+s*.35+o.y*(hh-s*.6-lb);let x=x0,y=y0,z_=e.s,ro=0;\n    if(o.kind==='whirl'){const R=1-q,an=q*9;x=z.cx+((x0-z.cx)*Math.cos(an)-(y0-z.cy)*Math.sin(an)*1.4)*R;y=z.cy+((y0-z.cy)*Math.cos(an)+(x0-z.cx)*Math.sin(an)*.6)*R;z_*=1-q*.95;ro=an}\n    if(o.kind==='croc'){const m=z.mx+z.w*.42,K=q*q;x=x0+(m-x0)*K;y=y0+(z.cy-y0)*K-Math.sin(q*3.1)*s*.5;z_*=1-K;ro=q*5}\n    if(o.kind==='wave'){const K=q*q;x=x0-K*W*1.2;y=y0-Math.sin(q*3.1)*s*.9;ro=-q*7}\n    if(o.kind==='balloon'){y=y0-q*q*(y0+s*2);ro=Math.sin(q*9)*.2}\n    D_.push({e,x,y,s:z_,r:ro,o,q})}\n  D_.sort((a,b)=>a.y-b.y);\n  for(const d of D_){const z=d.s;if(z<2)continue;const p=P.get(d.e.id)||(d.e.id===l.winner?{id:l.winner,num:l.num,look:l.look,name:l.name}:null);if(!p)continue;if(!d.o){g.fillStyle='rgba(10,50,120,.2)';g.beginPath();g.ellipse(d.x,d.y+z*.38,z*.45,z*.09,0,0,7);g.fill();if(d.e.b>.25){for(let i=0;i<3;i++){g.fillStyle=['#ffc928','#ff7a1a','#ff3d71'][i];g.globalAlpha=d.e.b;g.beginPath();g.ellipse(d.x-z*(.55+i*.16),d.y+z*.2,z*(.26-i*.05)*(1+Math.sin(now/40+i)*.2),z*(.14-i*.03),0,0,7);g.fill()}g.globalAlpha=1}}\n    if(d.o&&d.o.kind==='balloon'){g.strokeStyle='#11131a';g.lineWidth=Math.max(1,z*.015);g.beginPath();g.moveTo(d.x,d.y-z*.2);g.lineTo(d.x,d.y-z*.8);g.stroke();g.fillStyle='#ff3d71';g.beginPath();g.ellipse(d.x,d.y-z*1.1,z*.28,z*.34,0,0,7);g.fill();g.fillStyle='rgba(255,255,255,.4)';g.beginPath();g.ellipse(d.x-z*.09,d.y-z*1.2,z*.06,z*.1,.4,0,7);g.fill()}\n    g.save();g.translate(d.x,d.y);g.rotate(d.r);const ss=Math.max(24,Math.ceil(Math.max(z,1)/24)*24);g.drawImage(sprite(p,d.o?Math.max(24,Math.ceil(d.e.s/24)*24):ss),-z/2,-z*.62,z,z);g.restore()}\n  for(const z of hz){const q=pos_[z.i];if(z.p.kind==='croc'){g.save();g.translate(q.mx,q.cy+(still?0:Math.sin(now/160)*4));crocArt(g,q.w,Math.abs(Math.sin(z.d/150))*(z.d>-200&&z.d<1500?1:.35));g.restore()}\n    if(z.p.kind==='wave'){const x=q.wx,w=Math.max(90*k,W*.12);const G=g.createLinearGradient(x-w,0,x+w*1.6,0);G.addColorStop(0,'#ffffff');G.addColorStop(.25,'#a8ecff');G.addColorStop(1,'rgba(40,130,240,0)');g.fillStyle=G;g.beginPath();g.moveTo(x+w*1.8,H);for(let i=0;i<=16;i++){const y=H-(H-top+50*k)*i/16;g.lineTo(x-w*.5+Math.sin(i*1.1+now/140)*w*.22-Math.sin(i/16*3.1)*w*.5,y)}g.lineTo(x+w*1.8,top-50*k);g.fill()}}\n  if((N<=12||Q)&&t>0){const fs=Q?Math.max(mini?11:13,(tall?25:N>10?27:34)*k):Math.max(13,(fin?44:32)*k);g.font=`800 ${fs}px Prompt,Loma,sans-serif`;g.textAlign='center';g.textBaseline='middle';for(const d of D_){if(d.o&&(d.q>.5||steps[d.o.s].out.length>(l.qual&&steps[d.o.s].left===10?10:1)))continue;const p=P.get(d.e.id);if(!p)continue;let n=p.name;g.font=`800 ${fs}px Prompt,Loma,sans-serif`;const mw=Q?W/qc-fs*2.3:W*.34;if(Q)for(let z=fs;z>fs*.66&&g.measureText(n).width>mw;){z*=.95;g.font=`800 ${z}px Prompt,Loma,sans-serif`}while(n.length>4&&g.measureText(n).width>mw)n=n.slice(0,-1);if(n!==p.name)n+='…';const w=g.measureText(n).width+fs*1.2,x=Math.max(w/2+4,Math.min(W-w/2-4,d.x-(fin?0:d.s*.1))),y=d.y+d.s*.5;g.fillStyle=d.o?'#ff3d71':'#fff';g.beginPath();g.roundRect(x-w/2,y-fs*.8,w,fs*1.6,fs);g.fill();g.fillStyle=d.o?'#fff':'#11131a';g.fillText(n,x,y+fs*.04)}}\n  for(const h of hearts){h.y-=h.v;h.x+=Math.sin(now/200+h.p)*.8;h.l--;g.globalAlpha=Math.min(1,h.l/30);g.fillStyle=h.c;const z=h.s;g.beginPath();g.moveTo(h.x,h.y+z*.9);g.bezierCurveTo(h.x-z*1.6,h.y-z*.2,h.x-z*.7,h.y-z*1.3,h.x,h.y-z*.35);g.bezierCurveTo(h.x+z*.7,h.y-z*1.3,h.x+z*1.6,h.y-z*.2,h.x,h.y+z*.9);g.fill()}g.globalAlpha=1;hearts=hearts.filter(h=>h.l>0).slice(-90);\n  if(t>=l.dark&&!S.dark){S.dark=true;$('dark').hidden=false;$('tl').replaceChildren();fx('roll',(l.reveal-l.dark)/1000-.2)}\n}\nconst pname=(n,x)=>x?`รางวัลที่ ${n} · ${x}`:`รางวัลที่ ${n}`;\nfunction prizeScreen(l){if(l.qual){const r=mk('div');r.id='falive';l.finals.length&&[...P.values()].slice(0,8).forEach(p=>r.append(duck(p,150)));return $('prize').replaceChildren(r,mk('h1',`${l.N} → 10`),mk('p','ใครจะได้ขึ้นเวที?'),mk('small','รอบคัดเลือก · ไม่ต้องแตะ แค่ลุ้น'))}const c=mk('canvas');c.width=c.height=720;giftArt(c.getContext('2d'),720,l.place===1?'#ff3d71':l.place<=3?'#5b5bf7':'#00a884');$('prize').replaceChildren(c,mk('h1',`รางวัลที่ ${l.place}`),...(l.prize?[mk('p',l.prize)]:[]),mk('small',`เป็ด ${num(l.N)} ตัว · 1 ผู้โชคดี`))}\nlet callAt=0;\nfunction wonScreen(l,fresh){if(fresh){callAt=performance.now()+20000;$('won').replaceChildren(duck(l,800),mk('h1',l.name),...(l.dept?[mk('p',l.dept)]:[]),mk('div',pname(l.place,l.prize),'wp'),Object.assign(mk('div'),{id:'ws'}));fx('crash');fx('win');rain();boom(.5,.4,160);later(()=>{boom(.2,.4,90);boom(.8,.4,90)},700)}callText(l)}\nfunction callText(l){const e=$('ws');if(!e)return;const s=Math.max(0,Math.ceil((callAt-performance.now())/1000)),t=l.status==='claimed'?'รับรางวัลแล้ว ยินดีด้วย!':l.status==='absent'?'ไม่อยู่ในห้อง':l.here?'อยู่ในห้องแล้ว เชิญขึ้นเวที!':s?`อยู่ในห้องไหม? ขึ้นมาเลย! ${s}`:'ไม่อยู่ในห้องหรือเปล่า?';if(e.textContent!==t)e.textContent=t;e.className=l.status==='claimed'||l.here?'ok':''}\nfunction winners(){const W_=st.wins.filter(w=>w.ok);{const n=st.prizes.length,c=n<=10?2:n<=24?3:n<=48?4:5,w=$('wl');w.classList.toggle('many',n>10);w.style.gridTemplate=n>10?`repeat(${Math.ceil(n/c)},1fr)/repeat(${c},1fr)`:''}$('wl').replaceChildren(...Array.from({length:st.prizes.length},(_,i)=>{const w=W_.find(x=>x.place===i+1),d=mk('div',null,i<3?'b':''),sp=mk('span',w?w.name:'ยังไม่ได้จับ');if(!w)d.style.opacity=.45;sp.append(mk('small',[w&&w.dept,st.prizes[i]].filter(Boolean).join(' · ')));d.style.animationDelay=i*.06+'s';d.append(mk('u',i+1),...(w?[duck(w,184)]:[]),sp);return d}))}\nlet F_=null,fT=0,fk='',fx1=new Set(),shards=[];\nconst fl=(id)=>F_.all.find(a=>a.id===id)||{id,look:0,name:''},once=(k,f)=>{if(!fx1.has(k)){fx1.add(k);f()}},ease=x=>x<0?0:x>1?1:x*x*(3-2*x),cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));\nconst big=new Map();function bigDuck(look){let c=big.get(look);if(!c){c=document.createElement('canvas');c.width=c.height=480;drawDuck(c.getContext('2d'),480,look,{go:1});big.set(look,c)}return c}\nfunction finScene(now){ // everything is drawn on a 1600-wide page (900 on upright screens)\n  const k=W/(tall?900:mini?800:1600),w=W/k,h=H/k,t_=performance.now()-fT,hit=F_.d.hit??1e9,t=t_<hit?t_:t_<hit+450?hit:t_-450,G=F_.game,d=F_.d,A=F_.alive,n=A.length,T=now/1000,top=tall?270:mini?100:170,L=F_.ids;\n  F_.xy??={};g.setTransform(D*k,0,0,D*k,0,0);if(t_>=hit&&t_<hit+450){const p=F_.xy[d.losers[0]];if(p&&d.losers.length===1){const z=1+.75*ease((t_-hit)/170);g.translate(p[0],p[1]);g.scale(z,z);g.translate(-p[0],-p[1])}}const bgc=FBG[G],q=g.createLinearGradient(0,0,0,h);q.addColorStop(0,bgc[0]);q.addColorStop(1,bgc[1]);g.fillStyle=q;g.fillRect(0,0,w,h);\n  const water=G==='rope',S=(m)=>Math.min(m,w*.2);\n  if(water){g.lineCap='round';g.lineWidth=5;for(let i=0;i<30;i++){const y=top+((i*.618)%1)*(h-top),l=60+(i%5)*26,x=w-((i*197.3+now*(.05+(i%4)*.02)*(G==='race'?3:1))%(w+l*2))+l;g.strokeStyle=`rgba(255,255,255,${.14+(i%3)*.08})`;g.beginPath();g.moveTo(x-l,y);g.quadraticCurveTo(x-l/2,y-6,x,y);g.stroke()}}\n  else if(G==='balloon'||G==='wheel'||G==='chest'){g.save();g.translate(w/2,h*.55);g.rotate(T*.05);g.fillStyle=G==='chest'?'rgba(255,200,60,.07)':'rgba(255,255,255,.16)';for(let i=0;i<14;i++){g.beginPath();g.moveTo(0,0);g.arc(0,0,w,i*Math.PI/7,i*Math.PI/7+.22);g.fill()}g.restore()}\n  const sh=(x,y,s)=>{g.fillStyle='rgba(10,20,60,.2)';g.beginPath();g.ellipse(x,y+s*.38,s*.42,s*.08,0,0,7);g.fill()};\n  const gone=id=>d.losers&&d.losers.includes(id)&&t_>=hit+450,duckAt=(id,x,y,s,o={})=>{if(s<3||gone(id))return;F_.xy[id]=[x,y,s];if(!o.ns)sh(x,y,s);g.save();g.globalAlpha=o.a??1;g.translate(x,y);g.rotate((o.r||0)+(still?0:Math.sin(now/260+id)*.04));g.scale(o.f?-1:1,o.sq||1);g.drawImage(bigDuck(fl(id).look),-s/2,-s*.62,s,s);g.restore()};\n  const name=(id,x,y,o={})=>{if(gone(id))return;const fs=o.fs||(tall||mini?30:32);g.font=`800 ${fs}px Prompt,Loma,sans-serif`;g.textAlign='center';g.textBaseline='middle';let t_=fl(id).name;const mw=o.mw||300;for(let z=fs;z>fs*.66&&g.measureText(t_).width>mw;){z*=.95;g.font=`800 ${z}px Prompt,Loma,sans-serif`}while(t_.length>4&&g.measureText(t_).width>mw)t_=t_.slice(0,-1);if(t_!==fl(id).name)t_+='…';const ww=g.measureText(t_).width+fs*1.1;x=cl(x,ww/2+6,w-ww/2-6);g.fillStyle=o.bg||'#fff';g.beginPath();g.roundRect(x-ww/2,y-fs*.8,ww,fs*1.6,fs);g.fill();g.fillStyle=o.c||'#11131a';g.fillText(t_,x,y+fs*.05)};\n  const text=(s_,x,y,fs,c='#fff')=>{g.font=`800 ${fs}px Prompt,Loma,sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillStyle=c;g.fillText(s_,x,y)};\n  const lose=d.loser,hh=h-top;\n\n  const scared=id=>Math.sin(now/24+id)*5,LX=tall?2:n>5?Math.ceil(n/2):n;\n  if(G==='stars'){const C=tall?4:5,rows=Math.ceil(n/C),cw=w/C,rh=Math.min((hh-(tall?150:125))/rows,tall?330:300),R=Math.min(rh*.27,cw*.26),s=Math.min(rh*.44,cw*.5),y0=top+6,two=d.all&&d.open.length===n-3&&!d.bad;\n    g.fillStyle='#6b3f1d';g.fillRect(w/2-46,h*.5,92,h);for(const[x,y,a,b,c]of[[.5,.72,.56,.2,'#176b45'],[.22,.5,.34,.24,'#1d7d50'],[.78,.5,.34,.24,'#1d7d50'],[.5,.34,.5,.26,'#23915d']]){g.fillStyle=c;g.beginPath();g.ellipse(w*x,top+hh*y,w*a,hh*b,0,0,7);g.fill()}\n    for(let i=0;i<=24;i++){const x=w*i/24,yy=top-34+Math.abs(Math.sin(i*.52))*26;g.fillStyle=CC[i%5];g.globalAlpha=.55+.45*Math.sin(T*3+i*2);g.beginPath();g.arc(x,yy,8,0,7);g.fill()}g.globalAlpha=1;\n    for(let i=0;i<n;i++){const row=Math.floor(i/C),inr=Math.min(C,n-row*C),x=w/2+(i%C-(inr-1)/2)*cw,op=d.open.includes(i),bad=d.bad&&d.bad.includes(i),id=A.find(q=>d.pick[q]===i);if((op||bad)&&F_.o?.[i]==null)(F_.o??={})[i]=t_;const z=cl((t_-(F_.o?.[i]??1e9))/380),sw=two&&!op?scared(i)*.8:Math.sin(T*1.4+i)*3,y=y0+row*rh+R*1.05,fx_=Math.abs(Math.cos(z*Math.PI)),back=z>.5;\n      if(op)once('so'+i,()=>{fx('join',i);if(!d.bad)fx('slam')});\n      g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=3;g.beginPath();g.moveTo(x,y-R*1.3);g.lineTo(x+sw,y-R*.8);g.stroke();g.save();g.translate(x+sw,y);g.rotate(Math.sin(T+i)*.05);g.scale(Math.max(.05,fx_)*(op&&back?1.04:1),1);g.lineJoin='round';g.fillStyle=g.strokeStyle=back?bad?'#ff3d71':'#00c8a0':'#ffc928';g.lineWidth=R*.3;g.beginPath();for(let q=0;q<10;q++){const a=q*.6283-1.57,m=(q%2?.48:.88)*R;g.lineTo(Math.cos(a)*m,Math.sin(a)*m)}g.closePath();g.fill();g.stroke();text(back?bad?'ตกรอบ':'รอด!':String(i+1),0,R*.07,back?bad?R*.33:R*.42:R*.66,back?'#fff':'#11131a');g.restore();\n      if(id){duckAt(id,x+(two&&!op?scared(id)*.7:0),y+R*.95+s*.42-(op&&t_-(F_.o[i]||0)<900?Math.abs(Math.sin(now/130))*16:0),s);name(id,x,y+R*.95+s*.42+s*.5,{mw:cw-40,fs:tall?24:27,bg:bad?'#ff3d71':op?'#d6f7ec':'#fff',c:bad?'#fff':'#11131a'})}}\n    const W_=A.filter(q=>!(q in d.pick));W_.forEach((q,i)=>{const x=w*(i+.5)/W_.length;duckAt(q,x,h-74,Math.min(74,w/W_.length*.8));name(q,x,h-20,{mw:w/W_.length-30,fs:21})});\n    if(!d.all)once('sp',()=>say('เลือกดาวในมือถือ! คนละ 1 ดวง',1));else once('sa',()=>{say('ครบแล้ว สอยดาว!');fx('roll',1.4)});if(two)once('s2',()=>{if(band)band.stop();say('เหลือ 3 ดวง ตกรอบ 2 ดวง!',1);fx('riser',4.4)});if(d.bad)once('sb',()=>say('ตกรอบ!!',1))}\n  if(G==='rope'){const s=Math.min(w/n*.74,hh*.26,170),ry=top+hh*.4,fall=d.stage==='drop'?(t-(hit-1700))/1700:0,cd=d.stage==='pull'?3-Math.floor((t-d.at)/1000):9;g.fillStyle='#2b7ad8';for(let i=0;i<=w/90;i++){g.fillStyle='#fff';g.beginPath();g.arc(i*90,top-12,62,0,7);g.fill()}\n    for(let i=0;i<n;i++){const x=w*(i+.5)/n,id=A.find(q=>d.pick[q]===i),pl=id&&d.pull.includes(id)||d.stage==='drop',bad=d.bad&&d.bad.includes(i),y=ry+(pl?34:0)+(d.stage==='pull'?scared(i)*.3:0);g.strokeStyle='#c9813a';g.lineWidth=9;g.lineCap='round';g.beginPath();g.moveTo(x,top+20);g.quadraticCurveTo(x+Math.sin(T*1.6+i)*(id?0:12),(top+y)/2,x,y);g.stroke();g.fillStyle=['#ff3d71','#ffc928','#5b5bf7','#00c8a0'][i%4];g.beginPath();g.arc(x,y,Math.min(30,w/n*.2),0,7);g.fill();text(String(i+1),x,y+1,Math.min(32,w/n*.22),i%4===1?'#11131a':'#fff');\n      if(id){const dy=top+hh*.6;duckAt(id,x+(d.stage==='drop'&&fall<.95?scared(id):0),dy,s);name(id,x,dy+s*.66+(i%2&&!tall?38:0),{mw:w/n*(tall?1.2:1.5),fs:tall?22:26})}\n      if(bad&&fall>.35){const z=cl((fall-.35)/.65),yy=top+(top+hh*.6-s*.95-top)*z*z,sz=s*.95;if(t_<hit+450||1){g.save();g.translate(x,yy);g.fillStyle='#2b2f3d';g.beginPath();g.moveTo(-sz*.34,-sz*.45);g.lineTo(sz*.34,-sz*.45);g.lineTo(sz*.5,sz*.4);g.lineTo(-sz*.5,sz*.4);g.fill();g.strokeStyle='#2b2f3d';g.lineWidth=sz*.1;g.beginPath();g.arc(0,-sz*.52,sz*.14,0,7);g.stroke();text('1 ตัน',0,sz*.04,sz*.27);g.restore()}}else if(d.bad&&!bad&&fall>.5&&id){g.fillStyle=CC[i%5];for(let q=0;q<7;q++){g.beginPath();g.arc(x+Math.cos(q*.9)*60*fall,ry+60+Math.sin(q*.9)*40*fall+fall*40,7,0,7);g.fill()}}}\n    const W_=A.filter(q=>!(q in d.pick));W_.forEach((q,i)=>{const x=w*(i+.5)/W_.length;duckAt(q,x,h-74,Math.min(82,w/W_.length*.8));name(q,x,h-20,{mw:w/W_.length-30,fs:21})});\n    if(d.stage==='pick')once('rp',()=>say('เลือกเชือก 1 เส้นในมือถือ!',1));if(d.stage==='pull'){if(cd>0&&cd<4){once('r'+cd,()=>{fx('slam');});text(String(cd),w/2,top+hh*.45,320)}else once('rg',()=>{say('ดึง!!',1);fx('gong')})}if(d.stage==='drop')once('rd',()=>{if(band)band.stop();say(`มีลูกตุ้ม ${d.bad.length} ลูก…`,1);fx('riser',1.6)})}\n  if(G==='teeth'){const cx=w/2,R=Math.min(w*.42,hh*.56,500),cy=top+hh*.37,sn=d.bad!=null?ease((t-(hit-60))/90):0,press=d.pt!=null?t_-d.pt:9e9,wob=press<1400&&d.last!=null?scared(1):0,up=R*(.52-.5*sn),own=i=>A.find(q=>d.pick[q]===i),cur=d.last!=null&&press<1500?own(d.last):0;\n    g.save();g.translate(cx+wob,cy);g.fillStyle='#16793f';g.beginPath();g.ellipse(0,R*.34,R*1.02,R*.52,0,0,7);g.fill();g.fillStyle='#b3203f';g.beginPath();g.ellipse(0,R*.22,R*.86,R*.46,0,0,7);g.fill();g.fillStyle='#ff6f8b';g.beginPath();g.ellipse(0,R*.4,R*.46,R*.22,0,0,7);g.fill();\n    for(let i=0;i<n;i++){const z=(i-(n-1)/2)/(n/2),x=z*R*.8,y=R*(.64-z*z*.26),dn=d.down.includes(i)||d.bad===i||d.last===i,tw=R*.22,th=dn?R*.08:R*.28,id=own(i);g.fillStyle=d.last===i&&press<1400?'#ffc928':d.down.includes(i)?'#b9f5df':'#fff';g.beginPath();g.roundRect(x-tw/2,y-th,tw,th+R*.04,R*.05);g.fill();if(!dn)text(String(i+1),x,y-th*(id?.3:.45),R*(id?.1:.14),'#11131a');if(id&&!gone(id)){const c=bigDuck(fl(id).look),q=R*.21;g.drawImage(c,x-q/2,y-th-q*.86,q,q)}}\n    g.save();g.translate(0,-up);g.fillStyle='#27b566';g.beginPath();g.moveTo(-R*1.02,R*.28);g.quadraticCurveTo(-R*1.05,-R*.28,-R*.5,-R*.34);g.quadraticCurveTo(0,-R*.44,R*.5,-R*.34);g.quadraticCurveTo(R*1.05,-R*.28,R*1.02,R*.28);g.quadraticCurveTo(0,R*.5,-R*1.02,R*.28);g.fill();g.fillStyle='#fff';for(let i=0;i<9;i++){const x=(i-4)*R*.2,y=R*(.36-Math.abs(i-4)*.016);g.beginPath();g.moveTo(x-R*.06,y);g.lineTo(x+R*.06,y);g.lineTo(x,y+R*.12);g.fill()}for(const q of[-1,1]){g.fillStyle='#27b566';g.beginPath();g.arc(q*R*.42,-R*.36,R*.2,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(q*R*.42,-R*.38,R*.145,0,7);g.fill();g.fillStyle='#11131a';g.beginPath();g.ellipse(q*R*.42+Math.sin(T*1.3)*R*.04,-R*.36,R*.05,R*.09,0,0,7);g.fill();g.fillStyle='#16793f';g.beginPath();g.ellipse(q*R*.12,-R*.1,R*.04,R*.03,0,0,7);g.fill()}g.restore();g.restore();\n    const s=Math.min(w/n*.7,hh*.2,140);A.forEach((id,i)=>{const x=w*(i+.5)/n,y=h-s*.5-64,on=id===cur,ok=d.down.includes(d.pick[id]);if(on&&!gone(id)){g.fillStyle='rgba(255,255,255,.45)';g.beginPath();g.arc(x,y,s*.68+Math.sin(now/110)*5,0,7);g.fill()}duckAt(id,x+(on?scared(id):0),y,s*(on?1.15:.92));name(id,x,h-32,{mw:w/n-(tall||mini?14:44),fs:26,bg:on?'#11131a':ok||!d.all&&id in d.pick?'#8cffdc':'#fff',c:on?'#fff':'#11131a'})});\n    if(!d.all)once('tp',()=>say('เลือกฟันคนละ 1 ซี่!',1));else once('ta',()=>{say('ครบแล้ว จระเข้เริ่มงับ…');fx('roll',1.4)});if(F_.lp!==d.last&&d.last!=null){F_.lp=d.last;fx('riser',1.3);say(`ซี่ที่ ${d.last+1} ของ ${fl(own(d.last)).name}…`,1);F_.ck=1}if(F_.ck&&d.down.includes(d.last)){F_.ck=0;fx('join',d.down.length);fx('cheer',.3);say('รอด!')}}\n  if(G==='balloon'){const cx=w/2,cy=top+hh*.37,m=d.air,R=Math.min(hh*.15,w*.13)*(1+m*.095),s=Math.min(hh*.25,w*(tall?.26:.14)),o=d.order,turn=d.pop||o[d.n%n];if(F_.pn!==m){F_.pn=m;F_.pz=now;if(m){fx('slam');fx('count',m%10);}}const bump=Math.max(0,1-(now-(F_.pz||0))/350)*.1,tense=Math.sin(now/26)*Math.min(11,m*.7);\n    if(t_<hit+450){g.strokeStyle='#fff';g.lineWidth=5;g.beginPath();g.moveTo(cx,cy+R*1.18);g.quadraticCurveTo(cx+30,cy+R*1.18+50,cx,h*.97);g.stroke();g.save();g.translate(cx+tense,cy);g.scale(1+bump,1+bump);const q=g.createRadialGradient(-R*.35,-R*.45,R*.1,0,0,R*1.25),hot=cl(m/18);q.addColorStop(0,mix('#ff9db8','#ffe27a',hot));q.addColorStop(.5,mix('#ff2f63','#ff3b00',hot));q.addColorStop(1,'#a80a35');g.fillStyle=q;g.beginPath();g.ellipse(0,0,R,R*1.14,0,0,7);g.fill();g.beginPath();g.moveTo(-14,R*1.2+8);g.lineTo(14,R*1.2+8);g.lineTo(0,R*1.1);g.fill();g.fillStyle='rgba(255,255,255,.5)';g.beginPath();g.ellipse(-R*.4,-R*.55,R*.13,R*.24,.6,0,7);g.fill();text(String(m),0,0,R*.85);g.restore()}\n    o.forEach((id,i)=>{const x=tall?w*((i%3)+.5+(i>2?.5:0))/3:w*(i+.5)/n,y=tall?h-(i>2?170:450):h-s*.62-50,on=id===turn;if(on&&!gone(id)){g.fillStyle='rgba(255,255,255,.45)';g.beginPath();g.arc(x,y,s*.66+Math.sin(now/120)*6,0,7);g.fill()}duckAt(id,x+(m>6?scared(id)*.5:0),y+(on&&d.left?-Math.abs(Math.sin(now/110))*22:0),s*(on?1.12:.92));name(id,x,y+s*.6,{mw:w/(tall?3:n)-40,bg:on?'#11131a':'#fff',c:on?'#fff':'#11131a'});if(on&&d.add&&!d.pop)text('+'+d.add,x,y-s*.85,74)});\n    if(F_.tn!==d.n&&!d.add&&!d.losers){F_.tn=d.n;say('ตา '+fl(turn).name+' สูบกี่ครั้ง?')}if(d.add&&F_.ad!==d.n){F_.ad=d.n;say(`${fl(turn).name} สูบ ${d.add} ครั้ง!`,1)}if(m>=8)once('bh',()=>{if(band)band.stop()});if(m>=8&&!d.losers&&F_.hb!==Math.floor(now/750)){F_.hb=Math.floor(now/750);fx('heart')}}\n  if(G==='bridge'){const cw=w/n,gw=Math.min(cw*.4,190),gh=Math.min(hh*.13,96),base=top+hh*.84,rg=hh*.35,go=d.go?t-d.go:0,mv=d.step&&!d.go&&d.ok!=null?ease((t-d.ok)/700):1,s=Math.min(gw*.95,hh*.24,165),sy=r=>base-(r-(d.step-1+mv))*rg;for(let i=0;i<46;i++){g.fillStyle=`rgba(255,255,255,${.15+(i%4)*.1})`;g.beginPath();g.arc((i*197)%w,(i*131)%h,1.5+i%3,0,7);g.fill()}\n    const plate=(x,y,c,brk,cr)=>{if(brk)return;g.save();g.translate(x,y);g.fillStyle='rgba(0,0,40,.25)';g.beginPath();g.roundRect(-gw/2,gh*.42,gw,gh*.3,12);g.fill();g.fillStyle=c;g.beginPath();g.moveTo(-gw*.4,-gh*.4);g.lineTo(gw*.4,-gh*.4);g.lineTo(gw*.5,gh*.4);g.lineTo(-gw*.5,gh*.4);g.fill();g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=4;g.stroke();g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=6;g.beginPath();g.moveTo(-gw*.2,gh*.2);g.lineTo(-gw*.02,-gh*.22);g.stroke();if(cr){g.strokeStyle='#fff';g.lineWidth=2.5;for(let q=0;q<7*cr;q++){g.beginPath();g.moveTo(0,0);g.lineTo(Math.cos(q*.95)*gw*.4,Math.sin(q*.95)*gh*.35);g.stroke()}}g.restore()};\n    A.forEach((id,i)=>{const cx=cw*(i+.5),X=v=>cx+(v?1:-1)*gw*.56;for(let r=d.step+1;r>=Math.max(0,d.step-1);r--){const y=sy(r+1)+0;for(const v of[0,1]){const done=r<d.step&&d.hist[r],sel=r===d.step&&d.sel[id]===v,on=done&&d.hist[r][id]===v,cr=r===d.step&&d.go&&sel?cl((go-900)/2200):0;plate(X(v),y,on?'rgba(120,255,210,.6)':sel&&d.go?'rgba(255,228,120,.75)':'rgba(190,225,255,.34)',d.fall===id&&sel&&t_>=hit+450,cr);if(r===d.step&&!d.go)text(v?'ขวา':'ซ้าย',X(v),y,28)}}\n      const pv=d.step?d.hist[d.step-1][id]:null,x0=pv==null?cx:X(pv),y0=sy(d.step)-s*.28,z=d.go?ease(go/700):0,x1=d.go?X(d.sel[id]):x0,y1=sy(d.step+1)-s*.28,x=x0+(x1-x0)*z,y=y0+(y1-y0)*z-Math.sin(z*3.14)*70;duckAt(id,x+(go>900?scared(id)*.7:0),y,s,{ns:1});const rd=id in d.sel;name(id,d.go?x:cx,(d.go?y:y0)+s*.58+(d.go?0:8),{mw:cw-16,fs:29,bg:rd&&!d.go?'#8cffdc':'#fff'})});\n    if(!d.go&&F_.st!==d.step&&!d.losers){F_.st=d.step;if(d.step){fx('cheer',.35);fx('join',d.step)}later(()=>say(d.step?'รอดทุกคน! แผ่นต่อไป ซ้ายหรือขวา?':'ซ้ายหรือขวา? มีแผ่นร้าว 1 แผ่น'),d.step?500:0)}if(d.go)once('bg'+d.step,()=>{fx('slam');fx('riser',3);say('มีเสียงร้าว…',1);if(band)band.stop()})}\n  if(G==='wheel'){const R=Math.min(w/n*.36,hh*.33),cy=top+hh*.42,CW=['#ff3d71','#ffc928','#5b5bf7','#00c8a0'],turn=d.order[d.n%n],vs=Object.keys(d.val).map(Number),done=i=>i in d.val&&t>d.st[i]+3700,low=vs.filter(done).sort((a,b)=>d.val[a]-d.val[b])[0];\n    d.order.forEach((id,i)=>{const x=w*(i+.5)/n,on=!d.losers&&id===turn&&!(id in d.val),v=d.val[id],u=v?cl((t-d.st[id])/3700):0,sp=T*9+i,end=v?-((v-.5)/12)*6.283-1.5708:0;let a=sp;if(v){const a0=F_['w'+id]??(F_['w'+id]=(now-Math.max(0,t-d.st[id]))/1000*9+i),tot=end-a0,ad=((tot%6.283)+6.283)%6.283+6.283*4;a=a0+ad*(1-(1-u)**3)}else if(!on)a=i;\n      if(on){g.fillStyle='rgba(255,255,255,.18)';g.beginPath();g.arc(x,cy,R*1.18+Math.sin(now/110)*6,0,7);g.fill()}g.save();g.translate(x,cy);g.fillStyle='#fff';g.beginPath();g.arc(0,0,R*1.07,0,7);g.fill();g.rotate(a);for(let q=0;q<12;q++){g.fillStyle=CW[q%4];g.beginPath();g.moveTo(0,0);g.arc(0,0,R,q/12*6.283,(q+1)/12*6.283);g.fill();g.save();g.rotate((q+.5)/12*6.283);g.translate(R*.77,0);g.rotate(1.5708);text(String(q+1),0,0,R*.19,q%4===1?'#11131a':'#fff');g.restore()}g.restore();g.fillStyle='#fff';g.beginPath();g.arc(x,cy,R*.36,0,7);g.fill();if(done(id)){text(String(v),x,cy+2,R*.46,id===low?'#e0245e':'#11131a')}g.fillStyle='#11131a';g.beginPath();g.moveTo(x-R*.11,cy-R*1.2);g.lineTo(x+R*.11,cy-R*1.2);g.lineTo(x,cy-R*.94);g.fill();\n      const s=Math.min(hh*.3,w/n*.5),y=h-s*.5-74,red=done(id)&&id===low&&vs.filter(done).length>1;duckAt(id,x+(red||v&&!done(id)?scared(id):0),y,s);name(id,x,h-36,{mw:w/n-40,fs:34,bg:red?'#ff3d71':on?'#ffc928':'#fff',c:red?'#fff':'#11131a'});\n      if(v&&!done(id)){const q=Math.floor(u*u*0+(1-(1-u)**3)*60);if(F_['t'+id]!==q){F_['t'+id]=q;fx('tick')}}if(done(id))once('wd'+id,()=>{fx('slam');say(`${fl(id).name} ได้ ${v}!`,v<5);if(v>8)fx('cheer',.4)})});\n    if(F_.tn!==d.n&&!d.losers&&(d.n===0||done(d.order[d.n-1]))){F_.tn=d.n;say('ตา '+fl(turn).name+' กดหยุดวงล้อ!')}if(d.losers&&t>hit-1500)once('wl',()=>{if(band)band.stop();say(`น้อยที่สุดคือ ${d.val[d.losers[0]]}…`,1);fx('riser',1.4)})}\n  if(G==='chest'){const turn=d.crack?d.win:d.busy?d.who:d.order[d.n%2],el=d.pt!=null?t-d.pt:9e9,ck=d.crack?t-d.crack:-1,cs=Math.min(hh*.62,w*(tall?.62:.34)),cx=w/2,cy=tall?top+hh*.42:h-cs*.48-30,ks=Math.min(w*.1,tall?130:118),ky=top+(tall?90:66),lift=d.crack?cl(ck/2600):0,jig=d.busy?scared(1)*cl(el/2400)*.8:d.crack?scared(1)*(.6+lift*1.4):0;\n    if(d.crack){const q=g.createRadialGradient(cx,cy,10,cx,cy,w*.6);q.addColorStop(0,`rgba(255,214,90,${.35+lift*.65})`);q.addColorStop(1,'rgba(255,214,90,0)');g.fillStyle=q;g.fillRect(0,0,w,h)}\n    chestArt(g,cx+jig,cy,cs,lift*.35,lift);\n    for(let i=0;i<6;i++){const x=cx+(i-2.5)*w*(tall?.15:.105),used=d.down.includes(i),act=d.last===i&&(d.busy||d.crack||el<3000&&used),f=act?ease(el/700):0,bk=used&&act&&d.no!=null?ease((t-d.no)/500):0,z=f*(1-bk),tw=d.busy&&el>700?Math.sin(now/45)*.22:0;g.save();g.translate(x+(cx+jig-x)*z,ky+(cy+cs*.1-ky)*z);g.rotate(z*1.5708+tw);g.globalAlpha=used&&!d.busy||used&&!act?.28:1;keyArt(g,ks*(1-z*.25),used?'#9aa0b8':'#ffc928');if(z<.2)text(String(i+1),0,-ks*.3,ks*.3,'#11131a');g.restore()}\n    const s=Math.min(hh*(tall?.22:.46),w*.24);d.order.forEach((id,i)=>{const x=w*(i?(tall?.75:.85):(tall?.25:.15)),y=tall?h-260:h-s*.5-110,on=id===turn;if(on){g.fillStyle='rgba(255,255,255,.2)';g.beginPath();g.arc(x,y,s*.62+Math.sin(now/120)*8,0,7);g.fill()}duckAt(id,x+(on&&(d.busy||d.crack)?scared(id)*.7:0),y,s*(on?1.08:.9),{f:!!i});name(id,x,y+s*.62,{mw:w*(tall?.42:.24),fs:38,bg:on?'#ffc928':'#fff'})});\n    if(!d.busy&&!d.crack&&F_.tn!==d.n){F_.tn=d.n;const x=d.n;later(()=>{if(F_.d.n===x&&!F_.d.busy&&!F_.d.crack)say(x===5?'เหลือดอกสุดท้าย!!':'ตา '+fl(turn).name+' เลือกกุญแจ!',x>3)},x?900:0)}\n    if(d.busy&&F_.bz!==d.n){F_.bz=d.n;if(band)band.stop();fx('gong');fx('riser',2.2);say(`กุญแจดอกที่ ${d.last+1}…`,1)}\n    if(d.down.length&&F_.dn!==d.down.length){F_.dn=d.down.length;fx('tick',1);fx('slam');say('แกร๊ก… ไขไม่ออก!');if(band)later(()=>{if(F_&&F_.s==='play'&&!F_.d.busy)music('think',40)},900)}\n    if(d.crack)once('kc',()=>{$('ftoast').replaceChildren();fx('riser',2.6)})}\n}\nfunction chestArt(g,x,y,s,open,glow){g.save();g.translate(x,y);g.scale(s/200,s/200);const R=(a,b,w,h,r,c)=>{g.fillStyle=c;g.beginPath();g.roundRect(a,b,w,h,r);g.fill()};g.fillStyle='rgba(5,5,30,.35)';g.beginPath();g.ellipse(0,88,104,12,0,0,7);g.fill();\n  if(open>.01){const G=g.createLinearGradient(0,0,0,-70-glow*150);G.addColorStop(0,`rgba(255,226,120,${Math.min(1,.5+glow)})`);G.addColorStop(1,'rgba(255,226,120,0)');g.fillStyle=G;g.beginPath();g.moveTo(-84,0);g.lineTo(84,0);g.lineTo(84+glow*70,-60-glow*150);g.lineTo(-84-glow*70,-60-glow*150);g.fill();if(open>.6){for(let i=0;i<13;i++){g.fillStyle=i%2?'#ffc928':'#ffdb70';g.beginPath();g.arc(-72+i*12,-2-Math.sin(i/12*3.1)*16,11,0,7);g.fill()}}}\n  R(-92,0,184,86,14,'#9a5524');R(-92,0,184,86,14,'rgba(0,0,0,.06)');for(const q of[26,54]){g.fillStyle='rgba(60,25,5,.25)';g.fillRect(-92,q,184,4)}for(const q of[-92,-9,74])R(q,0,18,86,4,'#ffb700');\n  g.save();g.translate(0,-open*46);g.scale(1,1-open*.45);g.fillStyle='#b5672c';g.beginPath();g.moveTo(-96,4);g.lineTo(-96,-26);g.quadraticCurveTo(-92,-74,-48,-76);g.lineTo(48,-76);g.quadraticCurveTo(92,-74,96,-26);g.lineTo(96,4);g.fill();g.save();g.clip();for(const q of[-96,-9,78])R(q,-80,18,90,4,'#ffc928');R(-100,-8,200,14,2,'#ffc928');g.restore();g.restore();\n  R(-23,-12,46,50,12,'#ffdb70');R(-23,-12,46,50,12,'rgba(224,138,0,.25)');g.fillStyle='#2a1230';g.beginPath();g.arc(0,8,8,0,7);g.fill();g.beginPath();g.moveTo(-4,10);g.lineTo(4,10);g.lineTo(7,28);g.lineTo(-7,28);g.fill();g.restore()}\nfunction keyArt(g,s,c){g.save();g.scale(s/100,s/100);g.lineCap='round';g.fillStyle=c;g.beginPath();g.roundRect(-7,-12,14,62,6);g.roundRect(0,26,24,10,4);g.roundRect(0,42,19,10,4);g.fill();g.beginPath();g.arc(0,-30,29,0,7);g.fill();g.fillStyle='rgba(255,255,255,.55)';g.beginPath();g.arc(0,-30,19,0,7);g.fill();g.restore()}\n// ---- the big moments ----\nlet sk_=0;const shake=a=>{if(!still)sk_=Math.max(sk_,a)};\nconst cracks=Array.from({length:3},(_,k)=>{const L=[];for(let i=0;i<17;i++){const a=i/17*6.283+(hash(i,k+40)-.5)*.25,p=[[0,0]];let r=0;const m=.35+hash(i,k+50)*.65;while(r<m){r+=.05+hash(i*9+p.length,k)*.12;const b=a+(hash(i*5+p.length,k+3)-.5)*.26;p.push([Math.cos(b)*r,Math.sin(b)*r])}L.push(p)}return L});\nfunction crackArt(c,x,y,R,k,z){c.save();c.translate(x,y);c.lineCap=c.lineJoin='round';for(const[o,st,lw]of[[3,'rgba(0,10,40,.35)',6],[0,'rgba(255,255,255,.95)',3.4]]){c.strokeStyle=st;c.lineWidth=lw*R/520;for(const p of cracks[k%3]){c.beginPath();p.forEach(([a,b],i)=>{const q=Math.min(1,z*1.4);c.lineTo(a*R*q+o,b*R*q+o)});c.stroke()}c.lineWidth=lw*.6*R/520;for(const r of[.14,.27,.43]){c.beginPath();cracks[k%3].forEach((p,i)=>{const a=i/17*6.283,q=r*(1+(hash(i,k+70)-.5)*.35)*R*Math.min(1,z*1.4);c.lineTo(Math.cos(a)*q+o,Math.sin(a)*q+o)});c.closePath();c.stroke()}}c.fillStyle='rgba(255,255,255,.28)';c.beginPath();c.arc(0,0,R*.12*z,0,7);c.fill();c.restore()}\nfunction stampText(c,s_,x,y,fs,z,bg,fg,rot=-.1,mw=1e9){const q=z<1?2.6-1.6*ease(z):1;c.save();c.translate(x,y);c.rotate(rot);c.scale(q,q);c.globalAlpha=Math.min(1,z*2.5);c.font=`800 ${fs}px Prompt,Loma,sans-serif`;let W_=c.measureText(s_).width;if(W_>mw){fs*=mw/W_;c.font=`800 ${fs}px Prompt,Loma,sans-serif`;W_=mw}c.textAlign='center';c.textBaseline='middle';if(bg){c.fillStyle=bg;c.beginPath();c.roundRect(-W_/2-fs*.4,-fs*.74,W_+fs*.8,fs*1.48,fs*.3);c.fill()}c.fillStyle=fg;c.fillText(s_,0,fs*.03);c.restore()}\n// Elimination. 0 freeze, 0.45 s BOOM, then prizes 10-5: the duck hits the glass and slides down; prizes 4-3: a heavy, serious fall.\nfunction hitFx(now){\n  if(!F_||F_.s!=='play'||F_.d.hit==null)return;const e=performance.now()-fT-F_.d.hit;if(e<0||e>4600)return;const c=fc,L=F_.d.losers,two=L.length>1,fun=F_.place>4,lv=cl(.16+(10-F_.place)*.075,0,1),m=Math.min(W,H),k=m/900;\n  once('h0',()=>{if(band)band.stop();$('ftoast').replaceChildren()});\n  if(e>450)once('h1',()=>{fx('boom',lv);if(!fun)shake(20);const g0=F_.xy[L[0]]||[800,450];const q=W/(tall?900:mini?800:1600);for(const id of L){const p=F_.xy[id]||g0;boom(p[0]*q/W,p[1]*q/H,Math.round(60+lv*90))}});\n  if(e<450){c.fillStyle=`rgba(0,0,10,${.45*ease(e/200)})`;c.fillRect(0,0,W,H);return}\n  const dk=e<4000?1:1-(e-4000)/400;c.fillStyle=`rgba(8,8,20,${(fun?.5:.8)*Math.max(0,dk)})`;c.fillRect(0,0,W,H);\n  const q=(e-450)/900;if(q<1)for(let i=0;i<2;i++){c.strokeStyle=`rgba(255,255,255,${.8*(1-q)})`;c.lineWidth=(34-i*14)*k*(1-q)+1;c.beginPath();c.arc(W/2,H*.45,Math.max(W,H)*(q*(.9-i*.25)),0,7);c.stroke()}\n  if(fun)L.forEach((id,i)=>{const t=e-450-i*430,X=two?W*(i?.71:.29):W/2,Y=H*(two?.42:.42),S=Math.min(m*(two?.56:.78),W*(two?.46:.8)),p=F_.xy[id]||[0,0],r=W/(tall?900:mini?800:1600);if(t<0)return;\n    if(t<340){const z=(t/340)**2,s=40*k+(S*1.1-40*k)*z;c.save();c.translate(p[0]*r+(X-p[0]*r)*z,p[1]*r+(Y-p[1]*r)*z-Math.sin(z*3.14)*80*k);c.rotate(z*9);c.drawImage(bigDuck(fl(id).look),-s/2,-s/2,s,s);c.restore();return}\n    once('pak'+i,()=>{fx('slam');});const u=t-340,sl=u>1000?((u-1000)/1300)**1.7:0,sq=u<170?1+.28*Math.cos(u/170*1.57):1;if(u>1000)once('sq'+i,()=>fx('squeak'));if(u<260){c.strokeStyle=`rgba(255,255,255,${1-u/260})`;c.lineWidth=10*k;c.beginPath();c.arc(X,Y,S*(.45+u/600),0,7);c.stroke()}if(sl<1.15){c.save();c.translate(X-S/2*sq,Y-S*.5*(2-sq)+sl*H*.85);c.scale(sq,2-sq);splatArt(c,S,fl(id).look,now/1000);c.restore();if(sl>0&&sl<1.15){c.fillStyle='rgba(255,255,255,.16)';c.fillRect(X-S*.2,Y+S*.1,S*.4,sl*H*.85)}}});\n  else{const id=L[0],t=e-450,z=cl(t/3100),S=m*.62;if(t<3400){const G=c.createRadialGradient(W/2,H*.42,10,W/2,H*.42,m*.75);G.addColorStop(0,`rgba(255,61,113,${.55*(1-z)})`);G.addColorStop(1,'rgba(255,61,113,0)');c.fillStyle=G;c.fillRect(0,0,W,H);c.save();c.globalAlpha=1-Math.max(0,z-.7)/.3;c.translate(W/2,H*.36+z*z*H*.35);c.rotate(z*1.1);const s=S*(1.15-z*.5);c.drawImage(bigDuck(fl(id).look),-s/2,-s/2,s,s);c.restore()}}\n  if(e<560){c.fillStyle=`rgba(255,255,255,${.95*(1-(e-450)/110*.2)})`;c.fillRect(0,0,W,H)}else if(e<900){c.fillStyle=`rgba(255,255,255,${.76*(1-(e-560)/340)})`;c.fillRect(0,0,W,H)}\n  const T0=fun?(two?1750:1350):1300;if(e>T0&&e<4250){once('st',()=>{fx('slam');later(()=>fx('cheer',.35+lv*.6),250)});const y=H*(tall?.76:.83);L.forEach((id,i)=>stampText(c,fl(id).name,two?W*(i?.71:.29):W/2,y-(two?118:158)*k,(two?62:92)*k,(e-T0)/150,'#fff','#11131a',-.04,W*(two?.4:.8)));if(e>T0+260){once('st2',()=>{fx('slam');});stampText(c,'ตกรอบ!',W/2,y+(two?24:26)*k,(two?104:128)*k,(e-T0-260)/150,'#ff3d71','#fff')}}\n}\n// 1st prize: blackout, explosion, the name word by word, then the party\nconst COINS=[];\nfunction champBg(now){const t=performance.now()-fT;g.setTransform(D,0,0,D,0,0);if(t<1900){g.fillStyle='#05050c';g.fillRect(0,0,W,H);return}const u=(t-1900)/1000,q=g.createRadialGradient(W/2,H*.45,0,W/2,H*.45,Math.max(W,H)*.75);q.addColorStop(0,'#7a3bd0');q.addColorStop(.45,'#3a1378');q.addColorStop(1,'#12042e');g.fillStyle=q;g.fillRect(0,0,W,H);g.save();g.translate(W/2,H*.45);for(const[n,sp,al]of[[12,.22,.3],[9,-.15,.16]]){g.save();g.rotate(u*sp);g.fillStyle=`rgba(255,204,60,${al*Math.min(1,u*2)})`;for(let i=0;i<n;i++){g.beginPath();g.moveTo(0,0);g.arc(0,0,Math.hypot(W,H),i/n*6.283,i/n*6.283+.2);g.fill()}g.restore()}g.restore()}\nfunction champFx(now){if(!F_||F_.s!=='champ')return;const c=fc,t=performance.now()-fT,m=Math.min(W,H),k=m/900,p=fl(F_.champ),ws=p.name.split(' ').filter(Boolean).slice(0,3),old=F_.late;\n  if(t<1900){if(!old){const b=Math.floor(t/620);if(F_.cb!==b){F_.cb=b;fx('heart')}}const z=Math.abs(Math.sin(t/620*3.14));c.fillStyle=`rgba(255,61,113,${.16*z})`;c.beginPath();c.arc(W/2,H/2,m*.16*(1+z*.3),0,7);c.fill();return}\n  const u=t-1900;if(u<600)once('cx',()=>{if(old)return;fx('boom',1);fx('smash');fx('cheer',1);shake(60);boom(.5,.45,260)});\n  for(let i=0;i<4;i++){const q=(u-i*130)/1100;if(q>0&&q<1){c.strokeStyle=`rgba(${i%2?'255,255,255':'255,201,40'},${1-q})`;c.lineWidth=(60*(1-q)+2)*k;c.beginPath();c.arc(W/2,H*.45,Math.max(W,H)*.85*q,0,7);c.stroke()}}\n  const E=450+ws.length*700+600;if(u<2600&&!old){c.save();c.globalAlpha=cl((2600-u)/700);crackArt(c,W/2,H*.45,Math.max(W,H)*.62,0,cl(u/130));c.restore()}if(u<E){const z=m*.36;chestArt(c,W/2,H-z*.36,z,1,cl(u/500));if(!still&&!old&&COINS.length<120)for(let i=0;i<3;i++)COINS.push({x:W/2+(Math.random()-.5)*z*.6,y:H-z*.4,v:-(13+Math.random()*13)*k,vx:(Math.random()-.5)*17*k,g:.42*k,p:Math.random()*6,s:(13+Math.random()*13)*k})}\n  const coins=()=>{for(const o of COINS){o.y+=o.v;o.x+=o.vx||0;o.v+=o.g||.05*k;const sx=Math.cos(now/110+o.p);c.save();c.translate(o.x,o.y);c.scale(Math.max(.12,Math.abs(sx)),1);c.fillStyle='#d98c00';c.beginPath();c.arc(0,0,o.s,0,7);c.fill();c.fillStyle='#ffc928';c.beginPath();c.arc(0,0,o.s*.84,0,7);c.fill();c.fillStyle='#fff3b8';c.beginPath();c.arc(-o.s*.25,-o.s*.25,o.s*.2,0,7);c.fill();c.restore()}for(let i=COINS.length;i--;)if(COINS[i].y>H+40)COINS.splice(i,1);};if(u<E)coins();\n  ws.forEach((w_,i)=>{const a=u-450-i*700;if(a>0&&(a<700||(i===ws.length-1&&a<1300))){once('cw'+i,()=>{if(!old){fx('slam');fx('boom',.35);}});stampText(c,w_,W/2,H*.38,330*k,a/170,null,'#fff',i%2?.04:-.04,W*.9)}});\n  if(u>E)once('cc',()=>{$('fcard').style.visibility='visible';$('fcard').style.animation='in .6s cubic-bezier(.2,1.5,.35,1) both';if(!old){fx('boom',.8);}music('party');for(let i=0;i<9;i++)later(()=>{boom(.12+Math.random()*.76,.12+Math.random()*.4,110);fx('boom',.22)},400+i*1100)});\n  if(u>E-500&&u<E+15000&&!still&&COINS.length<170)for(let i=0;i<3;i++)COINS.push({x:(Math.random()<.5?Math.random()*.2:.8+Math.random()*.2)*W,y:-30,v:(3+Math.random()*4)*k,p:Math.random()*6,s:(16+Math.random()*16)*k});\n  if(u>=E)coins();\n  if(u<420){c.fillStyle=`rgba(255,255,255,${u<120?1:1-(u-120)/300})`;c.fillRect(0,0,W,H)}}\nfunction shakeTick(){const e=$('show');if(sk_>.6){const a=sk_*Math.min(1,Math.min(W,H)/900+.25);e.style.translate=`${(Math.random()-.5)*a}px ${(Math.random()-.5)*a}px`;e.style.rotate=(Math.random()-.5)*a*.03+'deg';e.style.scale=1+a*.0011;sk_*=.9}else if(sk_){sk_=0;e.style.translate=e.style.rotate=e.style.scale=''}}\n// ---- cards between the games ----\nconst slots=()=>{const b=mk('div');b.id='fslots';for(let i=F_.ids.length;i>=1;i--){const o=F_.outs.find(x=>x.place===i),e=mk('div',null,o?'f':'');e.append(o?duck(fl(o.id),120):mk('i'),mk('b',i));b.append(e)}return b};\nconst HZ=q=>parseFloat(q.zoom)||1;\nconst shrink=(e,max,min=.55)=>{const z0=parseFloat(getComputedStyle(e).fontSize);let z=z0;while(z>z0*min&&!max(e)){z*=.95;e.style.fontSize=z+'px'}return max(e)},inBox=e=>{if(e.scrollWidth>e.clientWidth)return false;const q=document.createRange();q.selectNodeContents(e);return q.getBoundingClientRect().width<=e.getBoundingClientRect().width+.05};\nconst fitAll=()=>{const C=$('fcard');if(C.hidden)return;const cs=getComputedStyle(C),aw=C.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight),ah=C.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom);for(const e of C.querySelectorAll('#fgrid b,#fbars strong,#wl2 span,#fright span'))shrink(e,inBox,.6);\n  for(const e of C.querySelectorAll('.wp,h1,.sub')){if(e.closest('#fgrid'))continue;const lim=e.closest('#fout.two')?Math.min(760,aw/2-20):Math.min(aw,parseFloat(getComputedStyle(e).maxWidth)||aw);e.style.whiteSpace='nowrap';e.style.maxWidth='none';if(!shrink(e,x=>x.offsetWidth<=lim,.6)){e.style.whiteSpace='';e.style.maxWidth=lim+'px'}}\n  const gap=parseFloat(cs.rowGap)||0,K=[...C.children],H_=()=>K.reduce((a,e)=>{const q=getComputedStyle(e);return a+e.offsetHeight*HZ(q)+parseFloat(q.marginTop)+parseFloat(q.marginBottom)},gap*(K.length-1));let z=1;while(z>.6&&H_()>ah){z*=.96;K.forEach(e=>e.style.zoom=z)}};\nconst card=(...x)=>{$('fcard').replaceChildren(...x);fitAll()},cls=(e,c)=>{e.className=c;return e};\nfunction finOn(m){\n  const f=m.fin,key_=f.s+'|'+f.place+'|'+(f.bonus?f.bonus.win:''),fresh=fk!==key_;F_=Object.assign(fresh?{}:F_,f);fT=performance.now()-f.el;F_.pa=performance.now();$('fin').dataset.s=f.s;$('fin').dataset.hit=f.s==='play'&&f.d.hit!=null?Math.round(fT+f.d.hit):'';$('fin').dataset.g=f.s==='play'?f.game:'';const play=f.s==='play';$('fcard').hidden=play;$('fhud').hidden=!play;\n  $('fl').children[0].textContent=f.alive.length;{const P_=f.places||[f.place];$('fp').replaceChildren(mk('small',f.place===2?'รอบชิง':`รางวัลที่ ${P_.join(' และ ')}`),P_.map(p=>st.prizes[p-1]).filter(Boolean).slice(f.place===2?1:0).join(' + '));$('fp').style.fontSize='';if(play)shrink($('fp'),e=>e.offsetHeight<=(tall||mini?150:122),.6)}\n  if(!fresh){if(f.s==='bdraw')bdraw(false);return}fk=key_;fx1=new Set();$('ftoast').replaceChildren();const s=f.s;\n  const PN=f.places||[f.place],pz=p=>st.prizes[p-1]?`รางวัลที่ ${p} · ${st.prizes[p-1]}`:`รางวัลที่ ${p}`;$('fcard').style.visibility='';$('fcard').style.animation='';\n  if(s==='guess'){music('lobby');wipe();const G=mk('div');G.id='fgrid';f.all.forEach((p,i)=>{const e=mk('div');e.style.animationDelay=i*.07+'s';e.append(duck(p,300),mk('b',p.name));G.append(e)});const c=cls(mk('div'),'fv');c.append(mk('b',f.votes,''),' คนทายแล้ว ',mk('i',''));card(mk('h1','ใครจะได้รางวัลที่ 1?'),cls(mk('p',`ทายในมือถือ ทายถูกมีสิทธิ์ลุ้นโบนัส${f.bonusPrize?' '+f.bonusPrize:''}!`),'sub'),G,c)}\n  if(s==='closed'){fx('gong');const mx=Math.max(1,...Object.values(f.tally)),G=mk('div');G.id='fbars';[...f.all].sort((a,b)=>f.tally[b.id]-f.tally[a.id]).forEach((p,i)=>{const e=mk('div'),b=mk('i');e.style.animationDelay=i*.06+'s';later(()=>b.style.width=f.tally[p.id]/mx*100+'%',200);const r=mk('span');r.append(b);e.append(duck(p,130),mk('strong',p.name),r,mk('b',f.tally[p.id]));G.append(e)});card(mk('h1','ขวัญใจมหาชน'),G)}\n  if(s==='intro'){if(band)band.stop();wipe();fx('gong');later(()=>fx('roll',1.4),500);later(()=>music(f.place<=4?'think':'lobby',f.place<=4?90:0),1900);const c=mk('canvas');c.width=c.height=520;giftArt(c.getContext('2d'),520,f.place<=2?'#ffb700':f.place<=4?'#ff3d71':f.place<=6?'#5b5bf7':'#00a884');const r=mk('div');r.id='falive';f.alive.forEach(i=>r.append(duck(fl(i),150)));card(cls(c,'gift'),cls(mk('p',f.place===2?'รอบชิง '+pz(1):PN.map(pz).join('  +  ')),'wp'),mk('h1',FG[f.game][0]),cls(mk('p',FG[f.game][1]),'sub'),r)}\n  if(play){wipe();fx('whoosh');music(f.game==='stars'||f.game==='rope'?'lobby':'think',f.place<=4?70:50)}\n  if(s==='out'){const L=f.lastOut;if(band)band.stop();wipe();fx('win');boom(.5,.4,130);const r=mk('div');r.id='fout';L.forEach((o,i)=>{const p=fl(o.id),e=mk('div');e.style.animationDelay=i*.35+'s';e.append(duck(p,700),mk('h1',p.name),...(p.dept?[cls(mk('p',p.dept),'sub')]:[]),cls(mk('p',pz(o.place)),'wp'));r.append(e)});r.className=L.length>1?'two':'';card(r,slots());later(()=>music('lobby'),3000)}\n  if(s==='champ'){const p=fl(f.champ),r=f.outs.find(x=>x.place===2);F_.late=f.el>4000;if(band)band.stop();COINS.length=0;card(cls(mk('p','รางวัลที่ 1'),'one'),duck(p,820),mk('h1',p.name),...(p.dept?[cls(mk('p',p.dept),'sub')]:[]),...(st.prizes[0]?[cls(mk('p',st.prizes[0]),'wp')]:[]),...(r?[cls(mk('p',`รางวัลที่ 2: ${fl(r.id).name}${st.prizes[1]?' · '+st.prizes[1]:''}`),'sub')]:[]));$('fcard').style.visibility='hidden'}\n  if(s==='bonus'){wipe();fx('gong');const b=f.bonus,n=b.right.length,G=mk('div');G.id='fright';b.right.slice(0,tall?35:60).forEach((p,i)=>{const e=mk('div');e.style.animationDelay=.4+i*.03+'s';e.append(duck(p,120),mk('span',p.name));G.append(e)});if(n>(tall?35:60))G.append(mk('div',`และอีก ${n-(tall?35:60)} คน`));card(mk('h1',n?`ทายถูก ${num(n)} คน!`:'ไม่มีใครทายถูก!'),cls(mk('p',n?b.left?`1 คนในนี้จะได้โบนัส${f.bonusPrize?' '+f.bonusPrize:''}`:'ไม่มีคนเหลือให้จับแล้ว':`แชมป์คือ ${fl(f.champ).name} ไม่มีใครคาดคิด`),'sub'),G)}\n  if(s==='bdraw')bdraw(true);\n  if(s==='sum'){wipe();fx('win');rain();const G=mk('div');G.id='wl2';for(let i=1;i<=f.ids.length;i++){const o=f.outs.find(x=>x.place===i),p=fl(o.id),e=mk('div',null,i<4?'b':''),q=mk('span',p.name);q.append(mk('small',[p.dept,st.prizes[i-1]].filter(Boolean).join(' · ')));e.style.animationDelay=i*.06+'s';e.append(mk('u',i),duck(p,170),q);G.append(e)}const b=f.bonus,w=b&&b.given?b.winner:null;card(mk('h1','ผู้โชคดีทั้งหมด'),G,...(w?[cls(mk('p',`โบนัสทายถูก${f.bonusPrize?' '+f.bonusPrize:''}: ${w.name}`),'wp')]:[]));music('lobby')}\n}\nfunction bdraw(fresh){const b=F_.bonus,w=b.winner,R_=b.right.length?b.right:[w];if(!w)return;\n  if(fresh){if(band)band.stop();const a=duck(w,760),n=mk('h1',''),s=cls(mk('p','โบนัสคนทายถูก'+(F_.bonusPrize?' · '+F_.bonusPrize:'')),'wp'),x=mk('div');x.id='ws2';card(s,a,n,x);if(F_.el>7000){n.textContent=w.name;bdraw(false);return}fx('riser',6.5);let i=Math.floor(Math.random()*R_.length),dl=60;const go=()=>{const t=performance.now()-fT;const p=t>6600?w:R_[i++%R_.length],g2=a.getContext('2d');g2.clearRect(0,0,760,760);drawDuck(g2,760,p.look);n.textContent=p.name;if(t>6600){fx('boom',.8);fx('win');fx('cheer',.9);rain();boom(.5,.4,220);n.className='hit';return}fx('tick');dl=60+(t/6600)**3*620;later(go,dl)};go()}\n  const x=$('ws2');if(x&&b.shown){x.textContent=b.here?'อยู่ในห้องแล้ว เชิญขึ้นเวที!':'อยู่ในห้องไหม? ขึ้นมาเลย!';x.className=b.here?'ok':'on'}}\nfunction finTick(){if(F_&&st.phase==='fin'&&F_.s==='guess'){const e=document.querySelector('.fv i');if(e){const s=Math.max(0,Math.ceil((F_.endIn-(performance.now()-F_.pa))/1000));if(e.textContent!==String(s)){e.textContent=s;if(s<=5&&s>0)fx('tick',s<3)}}}}\n\n// ---- lobby: 20 ducks at a time ----\nlet pg=0,pgAt=0,board_=false;const known=new Set(),on_=()=>[...P.values()].filter(p=>p.on),cell=(p,i)=>{const d=mk('div',null,'in');d.style.animationDelay=i*.035+'s';const c=duck(p,300);c.style.animationDelay=-(p.id%10)*.26+'s';d.append(c,mk('span',p.name));d.p=p.id;return d};\nfunction page(){const L=on_(),n=Math.ceil(L.length/20)||1;pg%=n;$('grid').replaceChildren(...L.slice(pg*20,pg*20+20).map(cell));$('pages').replaceChildren(...(n>1?Array.from({length:n},(_,i)=>mk('i',null,i===pg?'on':'')):[]))}\nfunction crowd(){const L=on_();$('cn').textContent=L.length;for(const p of L)if(!known.has(p.id)){known.add(p.id);if(st.phase==='lobby')joinQ.push(p)}\n  if(st.phase==='lobby'){const G=$('grid'),ids=new Set(L.map(p=>p.id));for(const d of[...G.children])if(!ids.has(d.p))d.remove();const have=new Set([...G.children].map(d=>d.p));for(const p of L){if(G.children.length>=20)break;if(!have.has(p.id)&&L.length<=20)G.append(cell(p,0))}if(L.length<=20)$('pages').replaceChildren();else if(!$('pages').children.length)page()}ui()}\nfunction lobbyTick(now){if(st.phase!=='lobby')return;\n  if(joinQ.length&&now>joinAt){if(joinQ.length>12)joinQ.splice(0,joinQ.length-6);const p=joinQ.shift(),d=mk('div');d.append(duck(p,380),mk('span',p.name));$('new').replaceChildren(d);fx('join',p.id);joinAt=now+(joinQ.length>3?480:1100)}\n  if(on_().length>20&&now>pgAt){if(pgAt&&$('grid').children.length){for(const[i,d]of[...$('grid').children].entries()){d.className='out';d.style.animationDelay=i*.012+'s'}setTimeout(()=>{if(st.phase==='lobby'){pg++;page()}},480)}pgAt=now+3600}}\nfunction hop(id){const G=$('grid');let d=[...G.children].find(x=>x.p===id);if(!d&&P.has(id)&&G.children.length){const o=G.children[Math.floor(Math.random()*G.children.length)];d=cell(P.get(id),0);o.replaceWith(d)}else if(d){d.className='';d.style.animationDelay='0s';d.offsetWidth;d.className='hop'}}\n// ---- race panels ----\nconst li=new Map();let top_=[],boardAt=0;\nfunction place(){const n=tall?5:10,step=tall?72:73;top_.forEach((r,i)=>{const e=li.get(r.id);if(e){e.style.top=i*step+'px';e.style.display=i<n?'flex':'none';e.className=i?'':'one';e.firstChild.textContent=i+1;e.lastChild.textContent=r.n}})}\nfunction live(){const L=[...pos].filter(([i])=>P.has(i)).map(([id,n])=>({...P.get(id),n})).sort((a,b)=>b.n-a.n||a.id-b.id);const now=performance.now(),t=now-go;if(now-boardAt<650&&st.phase==='race'){const N=new Map(L.map(r=>[r.id,r.n]));top_.forEach(r=>{r.n=N.get(r.id)??r.n;const e=li.get(r.id);if(e)e.lastChild.textContent=r.n});return}boardAt=now;top_=L.slice(0,10);const keep=new Set(top_.map(r=>r.id));for(const[k,e]of li)if(!keep.has(k)){e.remove();li.delete(k)}for(const r of top_)if(!li.has(r.id)){const e=mk('li');e.append(mk('b'),duck(r,128),mk('span',r.name),mk('em'));li.set(r.id,e);$('top').append(e)}place();\n  const a=L[0];if(a&&a.n>0&&st.phase==='race'&&t>2500&&a.id!==lead&&now-leadAt>1500){lead=a.id;leadAt=now;const d=mk('div');d.append(duck(a,176),mk('span',a.name+' ขึ้นนำ!'));$('toast').replaceChildren(d);fx('pass',3)}}\nfunction finale(rows){\n  if(band)band.stop();$('eh').textContent=st.final?'ใครคือแชมป์นิ้วไว?':'ใครเข้าเส้นชัยคนแรก?';const box=$('pods'),e={};box.replaceChildren();$('rest').replaceChildren();\n  for(const i of[1,0,2]){const r=rows[i],d=mk('div',null,'h');if(r){d.append(duck(r,540),mk('strong',r.name),mk('span','แตะ '+num(r.n)+' ครั้ง'));const u=mk('u',i+1);u.style.cssText=`height:${[320,220,150][i]}px;background:${['#ffc928','#5b5bf7','#ff7a1a'][i]}`;if(!i)u.style.color='#11131a';d.append(u)}box.append(d);e[i]=d}\n  const pop=i=>{if(!rows[i])return;e[i].className='go';fx('crash');boom([.35,.15,.55][i],.4,110)};fx('roll',1.4);later(()=>pop(2),1500);later(()=>fx('roll',1.6),2900);later(()=>pop(1),4600);later(()=>fx('roll',2),6000);later(()=>{pop(0);$('eh').textContent=(st.final?'แชมป์นิ้วไวคือ ':'ที่ 1 คือ ')+rows[0].name+'!';fx('win');rain();rows.slice(3,10).forEach((r,i)=>{const d=mk('div');d.style.animationDelay=i*.1+'s';d.append(mk('u',r.rank),duck(r,144),mk('span',r.name),mk('b',num(r.n)));$('rest').append(d)})},8100);later(()=>{music('lobby');rain()},10800)}\nconst p_=m=>m.phase,refreshPicked=m=>{const G=$('fgrid');if(G)G.replaceChildren(...m.fin.all.map(q=>{const e=mk('div');e.append(duck(q,300),mk('b',q.name));return e}))};\n// ---- messages ----\nfunction on(m){\n  if(m.t==='info'){$('url').textContent=m.url.replace(/^https?:\\/\\//,'');const c=$('qr'),n=m.qr.length,k=10,q=2;c.width=c.height=(n+q*2)*k;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.width);x.fillStyle='#11131a';m.qr.forEach((r,y)=>[...r].forEach((v,i)=>{if(v==='1')x.fillRect((i+q)*k,(y+q)*k,k,k)}))}\n  if(m.t==='players'){P=new Map(m.list.map(([id,num,name,look,on,gone,tk])=>[id,{id,num,name,look,on,gone,tk}]));crowd();if(!$('plist').hidden)people()}\n  if(m.t==='hop'&&st.phase==='lobby')m.ids.slice(0,6).forEach(hop);\n  if(m.t==='votes'){const b=document.querySelector('.fv b');if(b)b.textContent=m.n;fx('count',m.n%9)}\n  if(m.t==='cheer'&&st.phase==='draw'&&!still)for(let i=0;i<Math.min(8,m.n);i++)hearts.push({x:Math.random()*W,y:H+10,v:1.5+Math.random()*2.5,p:Math.random()*6,l:110+Math.random()*60,s:(7+Math.random()*9)*Math.max(.6,W/1600),c:CC[i%5]});\n  if(m.t==='pos'){pos=new Map(m.p);live()}\n  if(m.t==='phase'){const was=st.phase,fresh=m.phase!=='fin'&&st.race!==m.race||was!==m.phase||(m.phase==='prize'&&st.ver!==m.ver),pl=board_;st=m;go=performance.now()+m.startIn;if(m.phase==='fin'&&!fresh){const w_=F_&&F_.s;finOn(m);ui();if(m.fin.s!=='play'||w_!=='play')wakeUi();return}if(m.phase==='won'&&!fresh){wonScreen(m.lot);ui();wakeUi();return}if(!fresh){ui();fdraw();if(p_(m)==='picked')refreshPicked(m);if(!$('wins').hidden)winners();return}board_=false;$('wins').hidden=true;const p=m.phase;tmr.forEach(clearTimeout);tmr=[];$('num').hidden=true;\n    if(p==='count'){shown.clear();pos=new Map();lead=0;cd=9;lastSec=99;conf=[];$('toast').replaceChildren();$('lt').textContent=m.final?'รอบชิงชนะเลิศ':'10 อันดับแรก';if(band)band.stop()}\n    if(p==='race')music('board',m.dur/1000);\n    $('fin').hidden=p!=='fin'&&p!=='picked';if(p!=='fin')fk='';if(p==='fin')finOn(m);\n    if(p==='picked'){if(band)band.stop();wipe();fx('win');rain();$('fin').dataset.s='picked';$('fhud').hidden=true;$('fcard').hidden=false;const G=mk('div');G.id='fgrid';m.fin.all.forEach((q,i)=>{const e=mk('div');e.style.animationDelay=.3+i*.16+'s';later(()=>fx('join',i),300+i*160);e.append(duck(q,300),mk('b',q.name));G.append(e)});$('fcard').replaceChildren(mk('h1','10 คนเข้ารอบ!'),Object.assign(mk('p','ขึ้นเวทีเลย ทุกคนได้รางวัลใหญ่แน่นอน'),{className:'sub'}),G);fitAll();later(()=>music('lobby'),2600)}\n    $('prize').hidden=p!=='prize';$('hud').hidden=p!=='draw';$('won').hidden=p!=='won';$('dark').hidden=true;\n    if(p==='prize'){if(band)band.stop();conf=[];wipe();fx('whoosh');lotBuild(m.lot);prizeScreen(m.lot);fx('roll',m.startIn/1000-.6);$('tl').replaceChildren();$('lf').children[0].textContent=m.lot.N;$('pz').replaceChildren(mk('small',m.lot.qual?'รอบคัดเลือก':`รางวัลที่ ${m.lot.place}`),m.lot.qual?'เอา 10 ตัว':m.lot.prize||'');$('pz').hidden=!m.lot.prize&&false}\n    if(p==='draw'){if(!lotS||lotS.l.winner!==m.lot.winner||lotS.l.place!==m.lot.place){lotBuild(m.lot);lotS.step=lotS.warn=0;$('lf').children[0].textContent=m.lot.N}wipe();fx('gong');music('think',(m.lot.plan.length?m.lot.plan[m.lot.plan.length-1].at:10000)/1000+2)}\n    if(p==='won'){if(band)band.stop();lotS=null;wonScreen(m.lot,true);later(()=>music('lobby'),4200)}\n    $('lobby').hidden=p!=='lobby';$('race').hidden=!(p==='count'||p==='race'||p==='finish');$('end').hidden=true;\n    if(p==='end'){pos=new Map(m.rows.map(r=>[r.id,r.n]));const show=()=>{$('race').hidden=true;$('end').hidden=false;finale(m.rows)};if(was==='finish'||was==='race'){wipe();fx('whoosh');later(show,420)}else show()}\n    if(p==='lobby'){conf=[];pos=new Map();music('lobby');page()}ui();wakeUi()}}\nfunction frame(now){requestAnimationFrame(frame);back(now);river(now);lobbyTick(now);if(st.phase==='won')callText(st.lot);finTick();const t=performance.now()-go;\n  if(st.phase==='count'||st.phase==='race'&&t<900){const n=t<0?Math.min(3,Math.ceil(-t/1000)):0;if(n!==cd&&(n<3||-t<=3000)){cd=n;const e=$('num');e.hidden=false;e.className=n?'':'go';e.style.setProperty('--c',['#00a884','#ff3d71','#ff7a1a','#5b5bf7'][n]);e.replaceChildren(mk('span',n||'ไป!'));fx(n?'tick':'gong',0)}}else if(!$('num').hidden)$('num').hidden=true;\n  if(st.phase==='race'||st.phase==='finish'||st.phase==='count'){const l=t<0?st.dur:Math.max(0,st.dur-t),s=Math.ceil(l/1000);$('clock').firstChild.textContent=(l/1000).toFixed(1);$('clock').className=l<5000?'hot':'';if(s!==lastSec){if(s<=5&&s>0&&t>0)fx('tick',s<=2);if(!s&&st.phase!=='count')fx('crash');lastSec=s}}}\n// ---- host controls: they hide while the show runs; move the mouse to bring them back ----\nfunction uiOld(){const p=st.phase,lot=st.mode==='lot',call=p==='won'&&st.lot.status==='call',idle=p==='lobby'||p==='end'||p==='won'&&!call,fin=p==='end'&&!st.final&&st.rows.length>1,done=lot&&!st.next;\n  $('nx').textContent=!idle&&!call?(lot?'กำลังจับ…':'กำลังแข่ง…'):call?'อยู่: มอบรางวัล':lot?(done?'ดูผู้ได้รางวัล':`จับรางวัลที่ ${st.next}`):p==='lobby'?'เริ่มแข่ง':fin?'รอบชิง 10 คน':'แข่งอีกรอบ';$('next').disabled=call||done?false:!idle||(lot?!(st.elig>1):!on_().length);$('no').hidden=!call;\n  $('md').hidden=!idle;$('nobot').hidden=!st.nbots;$('nobot').textContent='ลบบอททั้งหมด ('+(st.nbots||0)+' ตัว)';$('rst').hidden=!idle;$('bot20').hidden=$('bot100').hidden=!idle;$('mt').className=lot?'':'on';$('ml').className=lot?'on':'';$('again').hidden=!fin;$('back').hidden=!idle||p==='lobby'&&$('wins').hidden;$('csv').hidden=demo||p!=='end';$('sec').hidden=lot;$('sec').disabled=!idle;$('people_').hidden=p!=='lobby';$('wb').hidden=!lot||!idle;$('wcsv').hidden=demo||!(st.wins&&st.wins.length);$('clr').hidden=!idle||!(st.wins&&st.wins.length);\n  if(st.mode!=='fin')if(!demo||lot)$('jp').textContent=lot?(done?'จับครบทุกรางวัลแล้ว!':`ต่อไป: ${pname(st.next,st.prizes[st.next-1])}`):demo?'ตัวอย่าง: คุณแข่งกับหุ่นยนต์ 299 ตัว':st.roster?'สแกน แล้วหาชื่อของคุณ!':'สแกน รับเป็ดของคุณ แล้วลุย!'}\n// Buttons for Lucky Draw 2\nconst FP=f=>f.d.losers||f.d.crack||f.d.busy||f.d.all||f.d.stage==='drop'||f.d.go||f.d.left;\nfunction ui(){uiOld();const fin=st.mode==='fin',p=st.phase,f=st.fin,nx=$('nx'),nb=$('next'),no=$('no');$('mt').className=st.mode==='tap'?'on':'';$('mf').className=fin?'on':'';$('fset').hidden=!fin||!(p==='lobby'||p==='picked');no.textContent='ไม่อยู่: จับใหม่';$('wcsv').hidden=demo||!((st.wins&&st.wins.length)||f&&f.hasLog);if(!fin)return;\n  const ready=f.ids.length>=3;for(const i of['wb','clr','again','csv'])$(i).hidden=true;$('sec').hidden=true;no.hidden=true;nb.disabled=false;$('md').hidden=!(p==='lobby'||p==='picked');$('back').hidden=p==='lobby'||['count','race','finish','prize','draw'].includes(p);\n  if(p==='lobby'){nx.textContent=ready?'เปิดให้ทาย':'คัดจากทุกคนเหลือ 10'.replace('300',st.elig);nb.disabled=!ready&&st.elig<11;no.hidden=!ready;no.textContent='แข่งรอบชิง 10 คน';$('jp').textContent=ready?`พร้อมแล้ว ${f.ids.length} คนสุดท้าย!`:'แข่งหา 10 คนขึ้นเวที ชิงรางวัลใหญ่!'}\n  else if(p==='picked')nx.textContent='เปิดให้ทาย';\n  else if(p==='fin'){nx.textContent={guess:'ปิดการทาย',closed:'เริ่มเกมแรก',intro:'Play',play:FP(f)?'กำลังเล่น…':'ข้ามการรอ',out:'เกมถัดไป',champ:'ใครทายถูก?',bonus:f.bonus&&f.bonus.left?'จับผู้โชคดีโบนัส 1 คน':'แสดงทุกคน',bdraw:f.bonus&&f.bonus.shown?'อยู่: มอบโบนัส':'กำลังจับ…',sum:'Finished'}[f.s];nb.disabled=f.s==='sum'||f.s==='play'&&!!FP(f)||f.s==='bdraw'&&!f.bonus.shown;no.hidden=!(f.s==='bdraw'&&f.bonus.shown)}\n  else{nx.textContent=p==='prize'||p==='draw'?'กำลังจับ…':'กำลังแข่ง…';nb.disabled=true}}\nlet idle;function wakeUi(){document.body.classList.remove('idle');clearTimeout(idle);idle=setTimeout(()=>{if(st.phase!=='lobby'&&st.phase!=='picked'&&!(st.phase==='fin'&&(st.fin.s==='bdraw'))&&!(st.phase==='won'&&st.lot.status==='call')&&$('menu').hidden&&$('plist').hidden)document.body.classList.add('idle')},2600)}\nfor(const e of['pointermove','pointerdown','keydown'])addEventListener(e,wakeUi);\nfunction people(){const b=$('plist'),x=mk('button','ปิด');x.style.background='#11131a';x.style.color='#fff';x.onclick=()=>b.hidden=true;const G={won:' · ได้รางวัลแล้ว',absent:' · ไม่อยู่ในงาน กดเพื่อใส่กลับ'};b.replaceChildren(mk('h2',st.roster?'กดชื่อ 2 ครั้ง = ปลดชื่อให้มือถือเครื่องอื่นใช้ กดอีก 2 ครั้ง = ลบคนนั้นออก':'ผู้เล่น กดชื่อ 2 ครั้งเพื่อลบ'),x,...[...P.values()].map(p=>{const x=mk('button',`#${p.num} ${p.name}`+(p.gone?G[p.gone]:p.on?'':p.tk?' (มือถือหลุด)':st.roster?' (ไม่มีมือถือ)':' (offline)'));if(p.on)x.style.fontWeight=800;if(p.gone==='absent')x.style.background='#ffe1e9';if(p.gone==='won')x.style.background='#fff0c2';x.onclick=()=>{if(p.gone==='absent')return send({t:'back',id:p.id});if(x.dataset.s)send({t:'kick',id:p.id});else{x.dataset.s=1;x.style.background='#ff3d71';x.style.color='#fff'}};return x}))}\nfunction sound(){if(!band){try{ac=new AudioContext();band=new Band(ac);if(!demo)fetch('/sounds.json').then(r=>r.json()).then(L=>band.load('/sounds/',L)).catch(()=>{})}catch{return}}ac.resume();if(st.phase==='lobby')music('lobby');if(st.phase==='draw')music('think',30);if(st.phase==='race')music('board',Math.max(1,(st.dur-performance.now()+go)/1000));$('snd').className='ic'}\n$('snd').onclick=()=>{if(!band)return sound();muted=!muted;$('snd').className='ic'+(muted?' mute':'');if(muted)band.stop();else if(st.phase==='lobby')music('lobby')};\nconst showWins=()=>{$('menu').hidden=true;board_=true;winners();for(const i of['lobby','won','end'])$(i).hidden=true;$('wins').hidden=false;wipe();rain();ui()};\n$('next').onclick=()=>{if(!band)sound();if(st.mode==='fin'){if(st.phase==='fin')return send({t:'fnext',s:st.fin.s,place:finPlace()});if(st.phase==='lobby'&&st.fin.ids.length<3)return send({t:'swim',ver:st.ver});return send({t:'fgo',ver:st.ver})}if(st.mode==='lot'){if(st.phase==='won'&&st.lot.status==='call')return send({t:'resolve',ok:true,ver:st.ver});if(!st.next)return showWins();return send({t:'draw',ver:st.ver})}send({t:'start',sec,final:st.phase==='end'&&!st.final&&st.rows.length>1})};\n$('more').onclick=e=>{e.stopPropagation();$('menu').hidden=!$('menu').hidden};addEventListener('click',e=>{if(!e.target.closest('#menu'))$('menu').hidden=true});\n$('sec').onclick=()=>{const a=[10,15,20,30];sec=a[(a.indexOf(sec)+1)%4];$('sec').textContent=`เวลาแข่ง: ${sec} วินาที`};$('again').onclick=()=>{$('menu').hidden=true;send({t:'start',sec})};$('back').onclick=()=>{$('menu').hidden=true;if(!$('wins').hidden){$('wins').hidden=true;if(st.phase==='lobby'){$('lobby').hidden=false;page();ui();return}}if(st.phase==='fin'&&st.fin.s!=='sum'){if(Date.now()-(finPlace.sure||0)>3000){finPlace.sure=Date.now();$('menu').hidden=false;$('back').textContent='กดอีกครั้ง: หยุดโชว์';setTimeout(()=>$('back').textContent='กลับหน้ารอ',3000);return}}$('back').textContent='กลับหน้ารอ';send({t:st.phase==='fin'?'fstop':'lobby'})};\nconst finPlace=()=>st.fin.alive.length;$('no').onclick=()=>{if(!band)sound();if(st.mode==='fin'){if(st.phase==='fin')return send({t:'fagain'});return send({t:'swim',ver:st.ver})}send({t:'resolve',ok:false,ver:st.ver})};$('mf').onclick=()=>{if(st.mode!=='fin')send({t:'mode',m:'fin'})};$('mt').onclick=()=>{if(st.mode!=='tap')send({t:'mode',m:'tap'})};$('ml').onclick=()=>{if(st.mode!=='lot')send({t:'mode',m:'lot'})};$('wb').onclick=showWins;$('wcsv').onclick=()=>location.href='/winners.csv?key='+encodeURIComponent(key);\nlet sure=0;$('clr').onclick=()=>{if(Date.now()-sure>3000){sure=Date.now();$('clr').textContent='กดอีกครั้ง: ลบผู้ได้รางวัลทั้งหมด';setTimeout(()=>$('clr').textContent='ล้างผู้ได้รางวัล (หลังซ้อม)',3000);return}$('menu').hidden=true;$('clr').textContent='ล้างผู้ได้รางวัล (หลังซ้อม)';send({t:'clear'})};\nfunction pbuild(n,vals){n=Math.max(1,Math.min(100,Math.round(+n)||1));const old={};for(const e of $('pf').querySelectorAll('input'))old[e.id]=e.value;$('pf').replaceChildren();for(let i=n;i>=1;i--){const l=mk('label'),x=mk('input');x.type='text';x.id='z'+i;x.maxLength=60;x.placeholder=i<=3?'รางวัลใหญ่':'ชื่อของรางวัล';x.setAttribute('aria-label','รางวัลที่ '+i);x.value=vals?vals[i-1]||'':old['z'+i]||'';l.append(mk('b',i),x);$('pf').append(l)}$('pcount').value=n}pbuild(10);$('pcount').oninput=()=>{if(+$('pcount').value>=1)pbuild($('pcount').value)};\nfunction fdraw(){const F=st.fin;if(!F||!$('fdlg').open)return;$('fids').replaceChildren(...F.all.map(p=>{const b=mk('button',p.name+' ×');b.onclick=()=>send({t:'fids',ids:F.ids.filter(i=>i!==p.id)});return b}));note('fn',`${F.ids.length} of 10 chosen`,F.ids.length<10);const q=$('fq').value.trim().toLowerCase();$('fres').replaceChildren(...(q?[...P.values()].filter(p=>!F.ids.includes(p.id)&&(p.name.toLowerCase().includes(q)||String(p.num)===q)).slice(0,12).map(p=>{const b=mk('button',p.name+(p.on?'':' (ไม่มีมือถือ)'));b.onclick=()=>{$('fq').value='';send({t:'fids',ids:[...F.ids,p.id]})};return b}):[]))}\n$('fset').onclick=()=>{$('menu').hidden=true;$('fb').value=st.fin.bonusPrize||'';$('fdlg').showModal();fdraw()};$('fq').oninput=fdraw;$('fr').onclick=()=>send({t:'frand'});$('fx_').onclick=()=>{send({t:'fbonus',prize:$('fb').value});$('fdlg').close()};\nconst post=async m=>demo?send({t:'set',m}):(await fetch('/set?key='+encodeURIComponent(key),{method:'POST',body:JSON.stringify(m)})).json(),note=(i,t,bad)=>{$(i).textContent=t;$(i).className='msg'+(bad?' bad':'')};\n$('people_').onclick=()=>{$('menu').hidden=true;pbuild(st.prizes.length,st.prizes);$('la').checked=st.listAll;note('rm',st.roster?`ตอนนี้มี ${P.size} ชื่อ การบันทึกรายชื่อใหม่จะแทนที่ของเดิมและล้างผู้ได้รางวัลทั้งหมด`:'ยังไม่มีรายชื่อพนักงาน');note('pm','');$('dlg').showModal()};$('dx').onclick=()=>$('dlg').close();\n$('sr').onclick=async()=>{if(!$('ta').value.trim())return note('rm','วางรายชื่อก่อน',1);try{const r=await post({roster:$('ta').value});note('rm',r.ok?`บันทึกแล้ว ${r.n} ชื่อ`+(r.rep.length?` ตัดชื่อซ้ำ ${r.rep.length} ชื่อ: ${r.rep.slice(0,6).join(', ')}`:''):r.why,!r.ok);if(r.ok)$('ta').value=''}catch{note('rm','บันทึกไม่สำเร็จ ตรวจสอบอินเทอร์เน็ต',1)}};\n$('sp').onclick=async()=>{try{const r=await post({prizes:Array.from({length:$('pf').querySelectorAll('input').length},(_,i)=>$('z'+(i+1)).value)});note('pm',r.ok?`บันทึกแล้ว ${$('pf').querySelectorAll('input').length} รางวัล`:'บันทึกไม่สำเร็จ (ลดจำนวนรางวัลต่ำกว่ารางวัลที่จับไปแล้วไม่ได้)',!r.ok)}catch{note('pm','บันทึกไม่สำเร็จ ตรวจสอบอินเทอร์เน็ต',1)}};$('la').onchange=()=>send({t:'all',on:$('la').checked});\n$('who').onclick=()=>{$('menu').hidden=true;$('plist').hidden=false;people()};$('bot20').onclick=()=>{$('menu').hidden=true;send({t:'bots',n:20})};$('bot100').onclick=()=>{$('menu').hidden=true;send({t:'bots',n:100})};$('nobot').onclick=()=>{$('menu').hidden=true;send({t:'nobots'})};let sure2=0;$('rst').onclick=()=>{if(Date.now()-sure2>3000){sure2=Date.now();$('rst').textContent='กดอีกครั้ง: ลบผู้เล่น ผู้ได้รางวัล และผลแข่งทั้งหมด';setTimeout(()=>$('rst').textContent='รีเซ็ตผู้เล่นทั้งหมด',3000);return}$('menu').hidden=true;$('rst').textContent='รีเซ็ตผู้เล่นทั้งหมด';send({t:'reset'})};$('csv').onclick=()=>location.href='/results.csv?key='+encodeURIComponent(key);\n$('full').onclick=()=>{$('menu').hidden=true;try{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()?.catch(()=>{})}catch{}};\naddEventListener('keydown',e=>{if(e.code==='Space'&&!e.repeat&&!/INPUT|BUTTON|TEXTAREA|DIALOG/.test(document.activeElement.tagName)&&!$('dlg').open&&!$('fdlg').open&&!$('next').disabled){e.preventDefault();$('next').click()}});\nnew ResizeObserver(()=>size()).observe($('show'));size();requestAnimationFrame(frame);\nif(demo)send=startDemo(on,$);else{const c=()=>{const w=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws?key='+encodeURIComponent(key));send=m=>w.readyState===1&&w.send(JSON.stringify(m));w.onopen=()=>$('off').hidden=true;w.onclose=()=>{$('off').hidden=false;setTimeout(c,1000)};w.onmessage=e=>on(JSON.parse(e.data))};c()}\n}</script></body></html>\n";
// QR code maker: QRCode for JavaScript, Copyright (c) 2009 Kazuhiko Arase, MIT license, http://www.d-project.com/
const QRCode=(()=>{const m={'./QR8bitByte':(module,exports,require)=>{var QRMode = require('./QRMode');

function QR8bitByte(data) {
	this.mode = QRMode.MODE_8BIT_BYTE;
	this.data = data;
}

QR8bitByte.prototype = {

	getLength : function() {
		return this.data.length;
	},
	
	write : function(buffer) {
		for (var i = 0; i < this.data.length; i++) {
			// not JIS ...
			buffer.put(this.data.charCodeAt(i), 8);
		}
	}
};

module.exports = QR8bitByte;

},
'./QRBitBuffer':(module,exports,require)=>{function QRBitBuffer() {
	this.buffer = [];
	this.length = 0;
}

QRBitBuffer.prototype = {

	get : function(index) {
		var bufIndex = Math.floor(index / 8);
		return ( (this.buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
	},
	
	put : function(num, length) {
		for (var i = 0; i < length; i++) {
			this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
		}
	},
	
	getLengthInBits : function() {
		return this.length;
	},
	
	putBit : function(bit) {
	
		var bufIndex = Math.floor(this.length / 8);
		if (this.buffer.length <= bufIndex) {
			this.buffer.push(0);
		}
	
		if (bit) {
			this.buffer[bufIndex] |= (0x80 >>> (this.length % 8) );
		}
	
		this.length++;
	}
};

module.exports = QRBitBuffer;

},
'./QRErrorCorrectLevel':(module,exports,require)=>{module.exports = {
	L : 1,
	M : 0,
	Q : 3,
	H : 2
};


},
'./QRMaskPattern':(module,exports,require)=>{module.exports = {
	PATTERN000 : 0,
	PATTERN001 : 1,
	PATTERN010 : 2,
	PATTERN011 : 3,
	PATTERN100 : 4,
	PATTERN101 : 5,
	PATTERN110 : 6,
	PATTERN111 : 7
};

},
'./QRMath':(module,exports,require)=>{var QRMath = {

	glog : function(n) {
	
		if (n < 1) {
			throw new Error("glog(" + n + ")");
		}
		
		return QRMath.LOG_TABLE[n];
	},
	
	gexp : function(n) {
	
		while (n < 0) {
			n += 255;
		}
	
		while (n >= 256) {
			n -= 255;
		}
	
		return QRMath.EXP_TABLE[n];
	},
	
	EXP_TABLE : new Array(256),
	
	LOG_TABLE : new Array(256)

};
	
for (var i = 0; i < 8; i++) {
	QRMath.EXP_TABLE[i] = 1 << i;
}
for (var i = 8; i < 256; i++) {
	QRMath.EXP_TABLE[i] = QRMath.EXP_TABLE[i - 4]
		^ QRMath.EXP_TABLE[i - 5]
		^ QRMath.EXP_TABLE[i - 6]
		^ QRMath.EXP_TABLE[i - 8];
}
for (var i = 0; i < 255; i++) {
	QRMath.LOG_TABLE[QRMath.EXP_TABLE[i] ] = i;
}

module.exports = QRMath;

},
'./QRMode':(module,exports,require)=>{module.exports = {
    MODE_NUMBER :       1 << 0,
    MODE_ALPHA_NUM :    1 << 1,
    MODE_8BIT_BYTE :    1 << 2,
    MODE_KANJI :        1 << 3
};

},
'./QRPolynomial':(module,exports,require)=>{var QRMath = require('./QRMath');

function QRPolynomial(num, shift) {
	if (num.length === undefined) {
		throw new Error(num.length + "/" + shift);
	}

	var offset = 0;

	while (offset < num.length && num[offset] === 0) {
		offset++;
	}

	this.num = new Array(num.length - offset + shift);
	for (var i = 0; i < num.length - offset; i++) {
		this.num[i] = num[i + offset];
	}
}

QRPolynomial.prototype = {

	get : function(index) {
		return this.num[index];
	},
	
	getLength : function() {
		return this.num.length;
	},
	
	multiply : function(e) {
	
		var num = new Array(this.getLength() + e.getLength() - 1);
	
		for (var i = 0; i < this.getLength(); i++) {
			for (var j = 0; j < e.getLength(); j++) {
				num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i) ) + QRMath.glog(e.get(j) ) );
			}
		}
	
		return new QRPolynomial(num, 0);
	},
	
	mod : function(e) {
	
		if (this.getLength() - e.getLength() < 0) {
			return this;
		}
	
		var ratio = QRMath.glog(this.get(0) ) - QRMath.glog(e.get(0) );
	
		var num = new Array(this.getLength() );
		
		for (var i = 0; i < this.getLength(); i++) {
			num[i] = this.get(i);
		}
		
		for (var x = 0; x < e.getLength(); x++) {
			num[x] ^= QRMath.gexp(QRMath.glog(e.get(x) ) + ratio);
		}
	
		// recursive call
		return new QRPolynomial(num, 0).mod(e);
	}
};

module.exports = QRPolynomial;

},
'./QRRSBlock':(module,exports,require)=>{var QRErrorCorrectLevel = require('./QRErrorCorrectLevel');

function QRRSBlock(totalCount, dataCount) {
	this.totalCount = totalCount;
	this.dataCount  = dataCount;
}

QRRSBlock.RS_BLOCK_TABLE = [

	// L
	// M
	// Q
	// H

	// 1
	[1, 26, 19],
	[1, 26, 16],
	[1, 26, 13],
	[1, 26, 9],
	
	// 2
	[1, 44, 34],
	[1, 44, 28],
	[1, 44, 22],
	[1, 44, 16],

	// 3
	[1, 70, 55],
	[1, 70, 44],
	[2, 35, 17],
	[2, 35, 13],

	// 4		
	[1, 100, 80],
	[2, 50, 32],
	[2, 50, 24],
	[4, 25, 9],
	
	// 5
	[1, 134, 108],
	[2, 67, 43],
	[2, 33, 15, 2, 34, 16],
	[2, 33, 11, 2, 34, 12],
	
	// 6
	[2, 86, 68],
	[4, 43, 27],
	[4, 43, 19],
	[4, 43, 15],
	
	// 7		
	[2, 98, 78],
	[4, 49, 31],
	[2, 32, 14, 4, 33, 15],
	[4, 39, 13, 1, 40, 14],
	
	// 8
	[2, 121, 97],
	[2, 60, 38, 2, 61, 39],
	[4, 40, 18, 2, 41, 19],
	[4, 40, 14, 2, 41, 15],
	
	// 9
	[2, 146, 116],
	[3, 58, 36, 2, 59, 37],
	[4, 36, 16, 4, 37, 17],
	[4, 36, 12, 4, 37, 13],
	
	// 10		
	[2, 86, 68, 2, 87, 69],
	[4, 69, 43, 1, 70, 44],
	[6, 43, 19, 2, 44, 20],
	[6, 43, 15, 2, 44, 16],

	// 11
	[4, 101, 81],
	[1, 80, 50, 4, 81, 51],
	[4, 50, 22, 4, 51, 23],
	[3, 36, 12, 8, 37, 13],

	// 12
	[2, 116, 92, 2, 117, 93],
	[6, 58, 36, 2, 59, 37],
	[4, 46, 20, 6, 47, 21],
	[7, 42, 14, 4, 43, 15],

	// 13
	[4, 133, 107],
	[8, 59, 37, 1, 60, 38],
	[8, 44, 20, 4, 45, 21],
	[12, 33, 11, 4, 34, 12],

	// 14
	[3, 145, 115, 1, 146, 116],
	[4, 64, 40, 5, 65, 41],
	[11, 36, 16, 5, 37, 17],
	[11, 36, 12, 5, 37, 13],

	// 15
	[5, 109, 87, 1, 110, 88],
	[5, 65, 41, 5, 66, 42],
	[5, 54, 24, 7, 55, 25],
	[11, 36, 12],

	// 16
	[5, 122, 98, 1, 123, 99],
	[7, 73, 45, 3, 74, 46],
	[15, 43, 19, 2, 44, 20],
	[3, 45, 15, 13, 46, 16],

	// 17
	[1, 135, 107, 5, 136, 108],
	[10, 74, 46, 1, 75, 47],
	[1, 50, 22, 15, 51, 23],
	[2, 42, 14, 17, 43, 15],

	// 18
	[5, 150, 120, 1, 151, 121],
	[9, 69, 43, 4, 70, 44],
	[17, 50, 22, 1, 51, 23],
	[2, 42, 14, 19, 43, 15],

	// 19
	[3, 141, 113, 4, 142, 114],
	[3, 70, 44, 11, 71, 45],
	[17, 47, 21, 4, 48, 22],
	[9, 39, 13, 16, 40, 14],

	// 20
	[3, 135, 107, 5, 136, 108],
	[3, 67, 41, 13, 68, 42],
	[15, 54, 24, 5, 55, 25],
	[15, 43, 15, 10, 44, 16],

	// 21
	[4, 144, 116, 4, 145, 117],
	[17, 68, 42],
	[17, 50, 22, 6, 51, 23],
	[19, 46, 16, 6, 47, 17],

	// 22
	[2, 139, 111, 7, 140, 112],
	[17, 74, 46],
	[7, 54, 24, 16, 55, 25],
	[34, 37, 13],

	// 23
	[4, 151, 121, 5, 152, 122],
	[4, 75, 47, 14, 76, 48],
	[11, 54, 24, 14, 55, 25],
	[16, 45, 15, 14, 46, 16],

	// 24
	[6, 147, 117, 4, 148, 118],
	[6, 73, 45, 14, 74, 46],
	[11, 54, 24, 16, 55, 25],
	[30, 46, 16, 2, 47, 17],

	// 25
	[8, 132, 106, 4, 133, 107],
	[8, 75, 47, 13, 76, 48],
	[7, 54, 24, 22, 55, 25],
	[22, 45, 15, 13, 46, 16],

	// 26
	[10, 142, 114, 2, 143, 115],
	[19, 74, 46, 4, 75, 47],
	[28, 50, 22, 6, 51, 23],
	[33, 46, 16, 4, 47, 17],

	// 27
	[8, 152, 122, 4, 153, 123],
	[22, 73, 45, 3, 74, 46],
	[8, 53, 23, 26, 54, 24],
	[12, 45, 15, 28, 46, 16],

	// 28
	[3, 147, 117, 10, 148, 118],
	[3, 73, 45, 23, 74, 46],
	[4, 54, 24, 31, 55, 25],
	[11, 45, 15, 31, 46, 16],

	// 29
	[7, 146, 116, 7, 147, 117],
	[21, 73, 45, 7, 74, 46],
	[1, 53, 23, 37, 54, 24],
	[19, 45, 15, 26, 46, 16],

	// 30
	[5, 145, 115, 10, 146, 116],
	[19, 75, 47, 10, 76, 48],
	[15, 54, 24, 25, 55, 25],
	[23, 45, 15, 25, 46, 16],

	// 31
	[13, 145, 115, 3, 146, 116],
	[2, 74, 46, 29, 75, 47],
	[42, 54, 24, 1, 55, 25],
	[23, 45, 15, 28, 46, 16],

	// 32
	[17, 145, 115],
	[10, 74, 46, 23, 75, 47],
	[10, 54, 24, 35, 55, 25],
	[19, 45, 15, 35, 46, 16],

	// 33
	[17, 145, 115, 1, 146, 116],
	[14, 74, 46, 21, 75, 47],
	[29, 54, 24, 19, 55, 25],
	[11, 45, 15, 46, 46, 16],

	// 34
	[13, 145, 115, 6, 146, 116],
	[14, 74, 46, 23, 75, 47],
	[44, 54, 24, 7, 55, 25],
	[59, 46, 16, 1, 47, 17],

	// 35
	[12, 151, 121, 7, 152, 122],
	[12, 75, 47, 26, 76, 48],
	[39, 54, 24, 14, 55, 25],
	[22, 45, 15, 41, 46, 16],

	// 36
	[6, 151, 121, 14, 152, 122],
	[6, 75, 47, 34, 76, 48],
	[46, 54, 24, 10, 55, 25],
	[2, 45, 15, 64, 46, 16],

	// 37
	[17, 152, 122, 4, 153, 123],
	[29, 74, 46, 14, 75, 47],
	[49, 54, 24, 10, 55, 25],
	[24, 45, 15, 46, 46, 16],

	// 38
	[4, 152, 122, 18, 153, 123],
	[13, 74, 46, 32, 75, 47],
	[48, 54, 24, 14, 55, 25],
	[42, 45, 15, 32, 46, 16],

	// 39
	[20, 147, 117, 4, 148, 118],
	[40, 75, 47, 7, 76, 48],
	[43, 54, 24, 22, 55, 25],
	[10, 45, 15, 67, 46, 16],

	// 40
	[19, 148, 118, 6, 149, 119],
	[18, 75, 47, 31, 76, 48],
	[34, 54, 24, 34, 55, 25],
	[20, 45, 15, 61, 46, 16]
];

QRRSBlock.getRSBlocks = function(typeNumber, errorCorrectLevel) {
	
	var rsBlock = QRRSBlock.getRsBlockTable(typeNumber, errorCorrectLevel);
	
	if (rsBlock === undefined) {
		throw new Error("bad rs block @ typeNumber:" + typeNumber + "/errorCorrectLevel:" + errorCorrectLevel);
	}

	var length = rsBlock.length / 3;
	
	var list = [];
	
	for (var i = 0; i < length; i++) {

		var count = rsBlock[i * 3 + 0];
		var totalCount = rsBlock[i * 3 + 1];
		var dataCount  = rsBlock[i * 3 + 2];

		for (var j = 0; j < count; j++) {
			list.push(new QRRSBlock(totalCount, dataCount) );	
		}
	}
	
	return list;
};

QRRSBlock.getRsBlockTable = function(typeNumber, errorCorrectLevel) {

	switch(errorCorrectLevel) {
	case QRErrorCorrectLevel.L :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
	case QRErrorCorrectLevel.M :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
	case QRErrorCorrectLevel.Q :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
	case QRErrorCorrectLevel.H :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
	default :
		return undefined;
	}
};

module.exports = QRRSBlock;

},
'./QRUtil':(module,exports,require)=>{var QRMode = require('./QRMode');
var QRPolynomial = require('./QRPolynomial');
var QRMath = require('./QRMath');
var QRMaskPattern = require('./QRMaskPattern');

var QRUtil = {

    PATTERN_POSITION_TABLE : [
        [],
        [6, 18],
        [6, 22],
        [6, 26],
        [6, 30],
        [6, 34],
        [6, 22, 38],
        [6, 24, 42],
        [6, 26, 46],
        [6, 28, 50],
        [6, 30, 54],        
        [6, 32, 58],
        [6, 34, 62],
        [6, 26, 46, 66],
        [6, 26, 48, 70],
        [6, 26, 50, 74],
        [6, 30, 54, 78],
        [6, 30, 56, 82],
        [6, 30, 58, 86],
        [6, 34, 62, 90],
        [6, 28, 50, 72, 94],
        [6, 26, 50, 74, 98],
        [6, 30, 54, 78, 102],
        [6, 28, 54, 80, 106],
        [6, 32, 58, 84, 110],
        [6, 30, 58, 86, 114],
        [6, 34, 62, 90, 118],
        [6, 26, 50, 74, 98, 122],
        [6, 30, 54, 78, 102, 126],
        [6, 26, 52, 78, 104, 130],
        [6, 30, 56, 82, 108, 134],
        [6, 34, 60, 86, 112, 138],
        [6, 30, 58, 86, 114, 142],
        [6, 34, 62, 90, 118, 146],
        [6, 30, 54, 78, 102, 126, 150],
        [6, 24, 50, 76, 102, 128, 154],
        [6, 28, 54, 80, 106, 132, 158],
        [6, 32, 58, 84, 110, 136, 162],
        [6, 26, 54, 82, 110, 138, 166],
        [6, 30, 58, 86, 114, 142, 170]
    ],

    G15 : (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0),
    G18 : (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0),
    G15_MASK : (1 << 14) | (1 << 12) | (1 << 10)    | (1 << 4) | (1 << 1),

    getBCHTypeInfo : function(data) {
        var d = data << 10;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) >= 0) {
            d ^= (QRUtil.G15 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) ) );    
        }
        return ( (data << 10) | d) ^ QRUtil.G15_MASK;
    },

    getBCHTypeNumber : function(data) {
        var d = data << 12;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) >= 0) {
            d ^= (QRUtil.G18 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) ) );    
        }
        return (data << 12) | d;
    },

    getBCHDigit : function(data) {

        var digit = 0;

        while (data !== 0) {
            digit++;
            data >>>= 1;
        }

        return digit;
    },

    getPatternPosition : function(typeNumber) {
        return QRUtil.PATTERN_POSITION_TABLE[typeNumber - 1];
    },

    getMask : function(maskPattern, i, j) {
        
        switch (maskPattern) {
            
        case QRMaskPattern.PATTERN000 : return (i + j) % 2 === 0;
        case QRMaskPattern.PATTERN001 : return i % 2 === 0;
        case QRMaskPattern.PATTERN010 : return j % 3 === 0;
        case QRMaskPattern.PATTERN011 : return (i + j) % 3 === 0;
        case QRMaskPattern.PATTERN100 : return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 === 0;
        case QRMaskPattern.PATTERN101 : return (i * j) % 2 + (i * j) % 3 === 0;
        case QRMaskPattern.PATTERN110 : return ( (i * j) % 2 + (i * j) % 3) % 2 === 0;
        case QRMaskPattern.PATTERN111 : return ( (i * j) % 3 + (i + j) % 2) % 2 === 0;

        default :
            throw new Error("bad maskPattern:" + maskPattern);
        }
    },

    getErrorCorrectPolynomial : function(errorCorrectLength) {

        var a = new QRPolynomial([1], 0);

        for (var i = 0; i < errorCorrectLength; i++) {
            a = a.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0) );
        }

        return a;
    },

    getLengthInBits : function(mode, type) {

        if (1 <= type && type < 10) {

            // 1 - 9

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 10;
            case QRMode.MODE_ALPHA_NUM  : return 9;
            case QRMode.MODE_8BIT_BYTE  : return 8;
            case QRMode.MODE_KANJI      : return 8;
            default :
                throw new Error("mode:" + mode);
            }

        } else if (type < 27) {

            // 10 - 26

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 12;
            case QRMode.MODE_ALPHA_NUM  : return 11;
            case QRMode.MODE_8BIT_BYTE  : return 16;
            case QRMode.MODE_KANJI      : return 10;
            default :
                throw new Error("mode:" + mode);
            }

        } else if (type < 41) {

            // 27 - 40

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 14;
            case QRMode.MODE_ALPHA_NUM  : return 13;
            case QRMode.MODE_8BIT_BYTE  : return 16;
            case QRMode.MODE_KANJI      : return 12;
            default :
                throw new Error("mode:" + mode);
            }

        } else {
            throw new Error("type:" + type);
        }
    },

    getLostPoint : function(qrCode) {
        
        var moduleCount = qrCode.getModuleCount();
        var lostPoint = 0;
        var row = 0; 
        var col = 0;

        
        // LEVEL1
        
        for (row = 0; row < moduleCount; row++) {

            for (col = 0; col < moduleCount; col++) {

                var sameCount = 0;
                var dark = qrCode.isDark(row, col);

                for (var r = -1; r <= 1; r++) {

                    if (row + r < 0 || moduleCount <= row + r) {
                        continue;
                    }

                    for (var c = -1; c <= 1; c++) {

                        if (col + c < 0 || moduleCount <= col + c) {
                            continue;
                        }

                        if (r === 0 && c === 0) {
                            continue;
                        }

                        if (dark === qrCode.isDark(row + r, col + c) ) {
                            sameCount++;
                        }
                    }
                }

                if (sameCount > 5) {
                    lostPoint += (3 + sameCount - 5);
                }
            }
        }

        // LEVEL2

        for (row = 0; row < moduleCount - 1; row++) {
            for (col = 0; col < moduleCount - 1; col++) {
                var count = 0;
                if (qrCode.isDark(row,     col    ) ) count++;
                if (qrCode.isDark(row + 1, col    ) ) count++;
                if (qrCode.isDark(row,     col + 1) ) count++;
                if (qrCode.isDark(row + 1, col + 1) ) count++;
                if (count === 0 || count === 4) {
                    lostPoint += 3;
                }
            }
        }

        // LEVEL3

        for (row = 0; row < moduleCount; row++) {
            for (col = 0; col < moduleCount - 6; col++) {
                if (qrCode.isDark(row, col) && 
                        !qrCode.isDark(row, col + 1) && 
                         qrCode.isDark(row, col + 2) && 
                         qrCode.isDark(row, col + 3) && 
                         qrCode.isDark(row, col + 4) && 
                        !qrCode.isDark(row, col + 5) && 
                         qrCode.isDark(row, col + 6) ) {
                    lostPoint += 40;
                }
            }
        }

        for (col = 0; col < moduleCount; col++) {
            for (row = 0; row < moduleCount - 6; row++) {
                if (qrCode.isDark(row, col) &&
                        !qrCode.isDark(row + 1, col) &&
                         qrCode.isDark(row + 2, col) &&
                         qrCode.isDark(row + 3, col) &&
                         qrCode.isDark(row + 4, col) &&
                        !qrCode.isDark(row + 5, col) &&
                         qrCode.isDark(row + 6, col) ) {
                    lostPoint += 40;
                }
            }
        }

        // LEVEL4
        
        var darkCount = 0;

        for (col = 0; col < moduleCount; col++) {
            for (row = 0; row < moduleCount; row++) {
                if (qrCode.isDark(row, col) ) {
                    darkCount++;
                }
            }
        }
        
        var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
        lostPoint += ratio * 10;

        return lostPoint;       
    }

};

module.exports = QRUtil;

},
'./index':(module,exports,require)=>{//---------------------------------------------------------------------
// QRCode for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//   http://www.opensource.org/licenses/mit-license.php
//
// The word "QR Code" is registered trademark of 
// DENSO WAVE INCORPORATED
//   http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------
// Modified to work in node for this project (and some refactoring)
//---------------------------------------------------------------------

var QR8bitByte = require('./QR8bitByte');
var QRUtil = require('./QRUtil');
var QRPolynomial = require('./QRPolynomial');
var QRRSBlock = require('./QRRSBlock');
var QRBitBuffer = require('./QRBitBuffer');

function QRCode(typeNumber, errorCorrectLevel) {
	this.typeNumber = typeNumber;
	this.errorCorrectLevel = errorCorrectLevel;
	this.modules = null;
	this.moduleCount = 0;
	this.dataCache = null;
	this.dataList = [];
}

QRCode.prototype = {
	
	addData : function(data) {
		var newData = new QR8bitByte(data);
		this.dataList.push(newData);
		this.dataCache = null;
	},
	
	isDark : function(row, col) {
		if (row < 0 || this.moduleCount <= row || col < 0 || this.moduleCount <= col) {
			throw new Error(row + "," + col);
		}
		return this.modules[row][col];
	},

	getModuleCount : function() {
		return this.moduleCount;
	},
	
	make : function() {
		// Calculate automatically typeNumber if provided is < 1
		if (this.typeNumber < 1 ){
			var typeNumber = 1;
			for (typeNumber = 1; typeNumber < 40; typeNumber++) {
				var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, this.errorCorrectLevel);

				var buffer = new QRBitBuffer();
				var totalDataCount = 0;
				for (var i = 0; i < rsBlocks.length; i++) {
					totalDataCount += rsBlocks[i].dataCount;
				}

				for (var x = 0; x < this.dataList.length; x++) {
					var data = this.dataList[x];
					buffer.put(data.mode, 4);
					buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber) );
					data.write(buffer);
				}
				if (buffer.getLengthInBits() <= totalDataCount * 8)
					break;
			}
			this.typeNumber = typeNumber;
		}
		this.makeImpl(false, this.getBestMaskPattern() );
	},
	
	makeImpl : function(test, maskPattern) {
		
		this.moduleCount = this.typeNumber * 4 + 17;
		this.modules = new Array(this.moduleCount);
		
		for (var row = 0; row < this.moduleCount; row++) {
			
			this.modules[row] = new Array(this.moduleCount);
			
			for (var col = 0; col < this.moduleCount; col++) {
				this.modules[row][col] = null;//(col + row) % 3;
			}
		}
	
		this.setupPositionProbePattern(0, 0);
		this.setupPositionProbePattern(this.moduleCount - 7, 0);
		this.setupPositionProbePattern(0, this.moduleCount - 7);
		this.setupPositionAdjustPattern();
		this.setupTimingPattern();
		this.setupTypeInfo(test, maskPattern);
		
		if (this.typeNumber >= 7) {
			this.setupTypeNumber(test);
		}
	
		if (this.dataCache === null) {
			this.dataCache = QRCode.createData(this.typeNumber, this.errorCorrectLevel, this.dataList);
		}
	
		this.mapData(this.dataCache, maskPattern);
	},

	setupPositionProbePattern : function(row, col)  {
		
		for (var r = -1; r <= 7; r++) {
			
			if (row + r <= -1 || this.moduleCount <= row + r) continue;
			
			for (var c = -1; c <= 7; c++) {
				
				if (col + c <= -1 || this.moduleCount <= col + c) continue;
				
				if ( (0 <= r && r <= 6 && (c === 0 || c === 6) ) || 
                     (0 <= c && c <= 6 && (r === 0 || r === 6) ) || 
                     (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
					this.modules[row + r][col + c] = true;
				} else {
					this.modules[row + r][col + c] = false;
				}
			}		
		}		
	},
	
	getBestMaskPattern : function() {
	
		var minLostPoint = 0;
		var pattern = 0;
	
		for (var i = 0; i < 8; i++) {
			
			this.makeImpl(true, i);
	
			var lostPoint = QRUtil.getLostPoint(this);
	
			if (i === 0 || minLostPoint >  lostPoint) {
				minLostPoint = lostPoint;
				pattern = i;
			}
		}
	
		return pattern;
	},
	
	createMovieClip : function(target_mc, instance_name, depth) {
	
		var qr_mc = target_mc.createEmptyMovieClip(instance_name, depth);
		var cs = 1;
	
		this.make();

		for (var row = 0; row < this.modules.length; row++) {
			
			var y = row * cs;
			
			for (var col = 0; col < this.modules[row].length; col++) {
	
				var x = col * cs;
				var dark = this.modules[row][col];
			
				if (dark) {
					qr_mc.beginFill(0, 100);
					qr_mc.moveTo(x, y);
					qr_mc.lineTo(x + cs, y);
					qr_mc.lineTo(x + cs, y + cs);
					qr_mc.lineTo(x, y + cs);
					qr_mc.endFill();
				}
			}
		}
		
		return qr_mc;
	},

	setupTimingPattern : function() {
		
		for (var r = 8; r < this.moduleCount - 8; r++) {
			if (this.modules[r][6] !== null) {
				continue;
			}
			this.modules[r][6] = (r % 2 === 0);
		}
	
		for (var c = 8; c < this.moduleCount - 8; c++) {
			if (this.modules[6][c] !== null) {
				continue;
			}
			this.modules[6][c] = (c % 2 === 0);
		}
	},
	
	setupPositionAdjustPattern : function() {
	
		var pos = QRUtil.getPatternPosition(this.typeNumber);
		
		for (var i = 0; i < pos.length; i++) {
		
			for (var j = 0; j < pos.length; j++) {
			
				var row = pos[i];
				var col = pos[j];
				
				if (this.modules[row][col] !== null) {
					continue;
				}
				
				for (var r = -2; r <= 2; r++) {
				
					for (var c = -2; c <= 2; c++) {
					
						if (Math.abs(r) === 2 || 
                            Math.abs(c) === 2 ||
                            (r === 0 && c === 0) ) {
							this.modules[row + r][col + c] = true;
						} else {
							this.modules[row + r][col + c] = false;
						}
					}
				}
			}
		}
	},
	
	setupTypeNumber : function(test) {
	
		var bits = QRUtil.getBCHTypeNumber(this.typeNumber);
        var mod;
	
		for (var i = 0; i < 18; i++) {
			mod = (!test && ( (bits >> i) & 1) === 1);
			this.modules[Math.floor(i / 3)][i % 3 + this.moduleCount - 8 - 3] = mod;
		}
	
		for (var x = 0; x < 18; x++) {
			mod = (!test && ( (bits >> x) & 1) === 1);
			this.modules[x % 3 + this.moduleCount - 8 - 3][Math.floor(x / 3)] = mod;
		}
	},
	
	setupTypeInfo : function(test, maskPattern) {
	
		var data = (this.errorCorrectLevel << 3) | maskPattern;
		var bits = QRUtil.getBCHTypeInfo(data);
        var mod;
	
		// vertical		
		for (var v = 0; v < 15; v++) {
	
			mod = (!test && ( (bits >> v) & 1) === 1);
	
			if (v < 6) {
				this.modules[v][8] = mod;
			} else if (v < 8) {
				this.modules[v + 1][8] = mod;
			} else {
				this.modules[this.moduleCount - 15 + v][8] = mod;
			}
		}
	
		// horizontal
		for (var h = 0; h < 15; h++) {
	
			mod = (!test && ( (bits >> h) & 1) === 1);
			
			if (h < 8) {
				this.modules[8][this.moduleCount - h - 1] = mod;
			} else if (h < 9) {
				this.modules[8][15 - h - 1 + 1] = mod;
			} else {
				this.modules[8][15 - h - 1] = mod;
			}
		}
	
		// fixed module
		this.modules[this.moduleCount - 8][8] = (!test);
	
	},
	
	mapData : function(data, maskPattern) {
		
		var inc = -1;
		var row = this.moduleCount - 1;
		var bitIndex = 7;
		var byteIndex = 0;
		
		for (var col = this.moduleCount - 1; col > 0; col -= 2) {
	
			if (col === 6) col--;
	
			while (true) {
	
				for (var c = 0; c < 2; c++) {
					
					if (this.modules[row][col - c] === null) {
						
						var dark = false;
	
						if (byteIndex < data.length) {
							dark = ( ( (data[byteIndex] >>> bitIndex) & 1) === 1);
						}
	
						var mask = QRUtil.getMask(maskPattern, row, col - c);
	
						if (mask) {
							dark = !dark;
						}
						
						this.modules[row][col - c] = dark;
						bitIndex--;
	
						if (bitIndex === -1) {
							byteIndex++;
							bitIndex = 7;
						}
					}
				}
								
				row += inc;
	
				if (row < 0 || this.moduleCount <= row) {
					row -= inc;
					inc = -inc;
					break;
				}
			}
		}
		
	}

};

QRCode.PAD0 = 0xEC;
QRCode.PAD1 = 0x11;

QRCode.createData = function(typeNumber, errorCorrectLevel, dataList) {
	
	var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectLevel);
	
	var buffer = new QRBitBuffer();
	
	for (var i = 0; i < dataList.length; i++) {
		var data = dataList[i];
		buffer.put(data.mode, 4);
		buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber) );
		data.write(buffer);
	}

	// calc num max data.
	var totalDataCount = 0;
	for (var x = 0; x < rsBlocks.length; x++) {
		totalDataCount += rsBlocks[x].dataCount;
	}

	if (buffer.getLengthInBits() > totalDataCount * 8) {
		throw new Error("code length overflow. (" + 
            buffer.getLengthInBits() + 
            ">" +  
            totalDataCount * 8 + 
            ")");
	}

	// end code
	if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
		buffer.put(0, 4);
	}

	// padding
	while (buffer.getLengthInBits() % 8 !== 0) {
		buffer.putBit(false);
	}

	// padding
	while (true) {
		
		if (buffer.getLengthInBits() >= totalDataCount * 8) {
			break;
		}
		buffer.put(QRCode.PAD0, 8);
		
		if (buffer.getLengthInBits() >= totalDataCount * 8) {
			break;
		}
		buffer.put(QRCode.PAD1, 8);
	}

	return QRCode.createBytes(buffer, rsBlocks);
};

QRCode.createBytes = function(buffer, rsBlocks) {

	var offset = 0;
	
	var maxDcCount = 0;
	var maxEcCount = 0;
	
	var dcdata = new Array(rsBlocks.length);
	var ecdata = new Array(rsBlocks.length);
	
	for (var r = 0; r < rsBlocks.length; r++) {

		var dcCount = rsBlocks[r].dataCount;
		var ecCount = rsBlocks[r].totalCount - dcCount;

		maxDcCount = Math.max(maxDcCount, dcCount);
		maxEcCount = Math.max(maxEcCount, ecCount);
		
		dcdata[r] = new Array(dcCount);
		
		for (var i = 0; i < dcdata[r].length; i++) {
			dcdata[r][i] = 0xff & buffer.buffer[i + offset];
		}
		offset += dcCount;
		
		var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
		var rawPoly = new QRPolynomial(dcdata[r], rsPoly.getLength() - 1);

		var modPoly = rawPoly.mod(rsPoly);
		ecdata[r] = new Array(rsPoly.getLength() - 1);
		for (var x = 0; x < ecdata[r].length; x++) {
            var modIndex = x + modPoly.getLength() - ecdata[r].length;
			ecdata[r][x] = (modIndex >= 0)? modPoly.get(modIndex) : 0;
		}

	}
	
	var totalCodeCount = 0;
	for (var y = 0; y < rsBlocks.length; y++) {
		totalCodeCount += rsBlocks[y].totalCount;
	}

	var data = new Array(totalCodeCount);
	var index = 0;

	for (var z = 0; z < maxDcCount; z++) {
		for (var s = 0; s < rsBlocks.length; s++) {
			if (z < dcdata[s].length) {
				data[index++] = dcdata[s][z];
			}
		}
	}

	for (var xx = 0; xx < maxEcCount; xx++) {
		for (var t = 0; t < rsBlocks.length; t++) {
			if (xx < ecdata[t].length) {
				data[index++] = ecdata[t][xx];
			}
		}
	}

	return data;

};

module.exports = QRCode;

}},c={};const r=n=>{if(!c[n]){const x={exports:{}};c[n]=x;m[n](x,x.exports,r)}return c[n].exports};return r("./index")})();
// ---------- Web server: pages, phone connections, results file. No extra packages needed. ----------
const http = require('http'), crypto = require('crypto'), os = require('os');
const PORT = process.env.PORT || 3000;
const KEY = process.env.HOST_KEY || process.env.ADMIN_KEY || crypto.randomBytes(4).toString('hex'); // ADMIN_KEY: same secret word as the old car race service
Game.rnd = n => crypto.randomInt(n);
Game.token = () => crypto.randomBytes(16).toString('hex');
const phones = new Map(), hosts = new Set();
const game = new Game((id, m) => phones.get(id)?.send(m), m => { const s = JSON.stringify(m); for (const h of hosts) h.raw(s); });
game.unbind = id => { const c = phones.get(id); if (c) { phones.delete(id); c.id = 0; c.send({ t: 'hello', roster: game.roster }); } };

// Staff list, prizes and winners are written to disk, so a restart does not lose them.
const fs = require('fs'), FILE = require('path').join(__dirname, 'saved-data.json');
const SND = require('path').join(__dirname, 'sounds');
let fromDisk = false; try { game.restore(JSON.parse(fs.readFileSync(FILE, 'utf8'))); fromDisk = true; console.log('  Loaded saved names, prizes and winners.'); } catch {}
// Free hosts (Render Free) wipe the disk on restart. The big screen keeps a copy in its browser and sends it back.
const BOOT = crypto.randomBytes(6).toString('hex');
const isEmpty = () => game.players.size === 0 && !game.wins.length && !game.prizes.some(Boolean);
let hold = !fromDisk; // after a cold start, wait a moment for the big screen before letting phones in
function release() { if (!hold) return; hold = false; for (const c of all) if (c.held) { const m = c.held; c.held = null; c.onmsg(m); } }
setTimeout(release, 30000);
let saving; game.save = () => { clearTimeout(saving); saving = setTimeout(() => { try { fs.writeFileSync(FILE + '.tmp', JSON.stringify(game.dump())); fs.renameSync(FILE + '.tmp', FILE); } catch (e) { console.error('Could not save:', e.message); } }, 150); };

const lan = () => { for (const l of Object.values(os.networkInterfaces())) for (const a of l) if (a.family === 'IPv4' && !a.internal) return a.address; return 'localhost'; };
const okKey = k => { const a = Buffer.from(String(k || '')), b = Buffer.from(KEY); return a.length === b.length && crypto.timingSafeEqual(a, b); };
function joinUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  const h = req.headers.host || '';
  if (/^(localhost|127\.)/.test(h)) return `http://${lan()}:${PORT}`;
  return `${(req.headers['x-forwarded-proto'] || 'http').split(',')[0]}://${h}`;
}
function qr(text) {
  const q = new QRCode(-1, 0); q.addData(text); q.make();
  const n = q.getModuleCount(), rows = [];
  for (let r = 0; r < n; r++) { let s = ''; for (let c = 0; c < n; c++) s += q.isDark(r, c) ? 1 : 0; rows.push(s); }
  return rows;
}

const BACKUP_JS = "<script>(()=>{const K=new URLSearchParams(location.search).get('key')||'',Q='?key='+encodeURIComponent(K),LS='duckBackup';let boot='';\nconst get=()=>{try{return JSON.parse(localStorage.getItem(LS))}catch{return null}},put=d=>{try{localStorage.setItem(LS,JSON.stringify(d))}catch{}};\nconst note=t=>{const d=document.createElement('div');d.textContent=t;d.style.cssText='position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:99;background:#00a884;color:#fff;font:700 22px Prompt,sans-serif;padding:12px 28px;border-radius:99px;box-shadow:0 10px 30px rgba(0,0,0,.25)';document.body.append(d);setTimeout(()=>d.remove(),6000)};\nasync function tick(){try{const r=await fetch('/backup'+Q,{cache:'no-store'});if(!r.ok)return;const j=await r.json();\n if(j.boot!==boot){boot=j.boot;const b=get();const x=await(await fetch('/restore'+Q,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b&&b.data?b:{})})).json();if(x.restored){note('\u0e01\u0e39\u0e49\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e23\u0e32\u0e22\u0e0a\u0e37\u0e48\u0e2d/\u0e23\u0e32\u0e07\u0e27\u0e31\u0e25/\u0e1c\u0e39\u0e49\u0e44\u0e14\u0e49\u0e23\u0e32\u0e07\u0e27\u0e31\u0e25\u0e01\u0e25\u0e31\u0e1a\u0e21\u0e32\u0e41\u0e25\u0e49\u0e27 \u2713');return}}\n if(!j.empty&&j.data)put({boot:j.boot,at:j.at,data:j.data})}catch{}}\ntick();setInterval(tick,15000);})();</script>";
const SCREEN_PLUS = SCREEN.replace(/<\/body>(?![\s\S]*<\/body>)/, () => BACKUP_JS + '</body>');
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  const page = h => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(h); };
  if (u.pathname === '/') return page(PHONE);
  // Recorded sounds: put mp3 files in a folder called 'sounds' next to server.js. Missing ones use the built-in sound.
  if (u.pathname === '/sounds.json') { let L = []; try { L = fs.readdirSync(SND).filter(f => /^[a-z]+\.mp3$/.test(f)).map(f => f.slice(0, -4)); } catch {} res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify(L)); }
  const sm = /^\/sounds\/([a-z]+\.mp3)$/.exec(u.pathname); if (sm) return fs.readFile(SND + '/' + sm[1], (e, b) => { res.writeHead(e ? 404 : 200, { 'content-type': 'audio/mpeg' }); res.end(e ? '' : b); });
  if (u.pathname === '/health') return res.end('ok');
  if (u.pathname === '/backup' || u.pathname === '/restore') {
    if (!okKey(u.searchParams.get('key'))) { res.writeHead(403); return res.end('{}'); }
    const out = o => { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
    if (u.pathname === '/backup') return out({ boot: BOOT, empty: isEmpty(), at: Date.now(), data: isEmpty() ? null : game.dump() });
    let b = '', big = false; req.setEncoding('utf8'); req.on('data', d => { if (b.length < 4e6) b += d; else big = true; });
    req.on('end', () => { let done = false; try { const m = JSON.parse(b || '{}'); const d = m && m.data;
      if (!big && d && m.boot !== BOOT && Array.isArray(d.players) && d.players.length && isEmpty() && game.phase === 'lobby') {
        game.restore(d); game.save(); done = true; console.log('  Restored', d.players.length, 'players from the big screen backup.');
        for (const c of all) if (!hosts.has(c)) { c.id = 0; c.send({ t: 'hello', roster: game.roster }); }
        game.tell(); for (const h of hosts) h.send(game.list());
      } } catch {}
      release(); out({ ok: true, restored: done, boot: BOOT }); });
    return;
  }
  if (u.pathname === '/screen' || u.pathname === '/results.csv' || u.pathname === '/winners.csv' || u.pathname === '/set') {
    if (!okKey(u.searchParams.get('key'))) { res.writeHead(403, { 'content-type': 'text/plain' }); return res.end('Wrong or missing key. Open the full screen link, including ?key=...'); }
    if (u.pathname === '/screen') return page(SCREEN_PLUS);
    if (u.pathname === '/set') {
      let b = '', big = false; req.setEncoding('utf8');
      req.on('data', d => { if (b.length < 4e5) b += d; else big = true; });
      req.on('end', () => { let r = { ok: false, why: 'อ่านข้อมูลไม่ได้' }; if (req.method === 'POST' && !big) try { const m = JSON.parse(b); if (typeof m.roster === 'string') { r = game.loadRoster(m.roster); if (r.ok) for (const c of all) if (!hosts.has(c)) { c.id = 0; c.send({ t: 'hello', roster: game.roster }); } } else if (m.prizes) r = { ok: game.setPrizes(m.prizes) }; } catch {} res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(r)); });
      return;
    }
    const when = t => new Date(t).toLocaleString('sv-SE', { timeZone: 'Asia/Bangkok' });
    const safe = s => '"' + String(s).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""') + '"';
    const W = u.pathname === '/winners.csv';
    res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${W ? 'prize-winners' : 'duck-race-results'}.csv"` });
    if (W) return res.end(String.fromCharCode(0xfeff) + 'Prize number,Prize,Name,Department,Duck number,Result,Time\r\n' + game.wins.map(w => [w.place, safe(w.prize), safe(w.name), safe(w.dept), w.num, w.ok ? 'Received' : 'Not in the room', when(w.at)].join(',')).concat((game.fin.log || []).map(w => [w.place, safe(w.prize), safe(w.name), safe(w.dept), w.num, 'Lucky Draw 2', when(w.at)].join(',')), (game.fin.blog || []).map(w => ['Bonus', safe(game.fin.bonusPrize), safe(w.name), safe(w.dept), w.num, 'Guessed 1st prize correctly', when(w.at)].join(','))).join('\r\n'));
    return res.end('﻿Race,Time,Final,Rank,Duck number,Name,Taps\r\n' + (game.hist || []).flatMap(h => h.rows.map(r => [h.race, when(h.at), h.final ? 'Top 10' : '', r.rank, r.num, safe(r.name), r.n].join(','))).join('\r\n'));
  }
  res.writeHead(404); res.end('Not found');
});

class Conn {
  constructor(sock) {
    this.s = sock; this.buf = Buffer.alloc(0); this.alive = true; this.id = 0; this.onmsg = () => {}; this.onclose = () => {};
    sock.setNoDelay(true); sock.setTimeout(0);
    sock.on('data', d => this.data(d)); sock.on('error', () => sock.destroy()); sock.on('close', () => this.onclose());
  }
  frame(op, data) {
    if (this.s.destroyed || this.s.writableLength > 1e6) return;
    const n = data.length;
    const h = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x80 | op; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })();
    this.s.write(Buffer.concat([h, data]));
  }
  raw(s) { this.frame(1, Buffer.from(s)); }
  send(m) { this.raw(JSON.stringify(m)); }
  data(d) {
    this.alive = true; this.buf = Buffer.concat([this.buf, d]);
    while (this.buf.length >= 2) {
      const op = this.buf[0] & 15, fin = this.buf[0] & 128, masked = this.buf[1] & 128; let n = this.buf[1] & 127, o = 2;
      if (n === 126) { if (this.buf.length < 4) return; n = this.buf.readUInt16BE(2); o = 4; }
      if (n === 127 || n > 2048 || !masked || !fin) return this.s.destroy();
      if (this.buf.length < o + 4 + n) return;
      const k = this.buf.subarray(o, o + 4), p = Buffer.from(this.buf.subarray(o + 4, o + 4 + n));
      for (let i = 0; i < n; i++) p[i] ^= k[i & 3];
      this.buf = this.buf.subarray(o + 4 + n);
      if (op === 8) { this.frame(8, Buffer.alloc(0)); return this.s.end(); }
      if (op === 9) this.frame(10, p);
      if (op === 1) { let m; try { m = JSON.parse(p.toString()); } catch { continue; } if (m && typeof m === 'object') this.onmsg(m); }
    }
  }
}

const all = new Set();
server.on('upgrade', (req, sock) => {
  const u = new URL(req.url, 'http://x'), k = req.headers['sec-websocket-key'];
  if (u.pathname !== '/ws' || !k) return sock.destroy();
  const isHost = u.searchParams.has('key');
  if (isHost && !okKey(u.searchParams.get('key'))) return sock.destroy();
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' +
    crypto.createHash('sha1').update(k + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  const c = new Conn(sock); all.add(c);
  if (isHost) {
    hosts.add(c); const url = joinUrl(req);
    c.send({ t: 'info', url, qr: qr(url) }); c.send(game.list()); c.send(game.hostState());
    c.onmsg = m => {
      if (m.t === 'start') game.start(m.sec, m.final);
      if (m.t === 'lobby') game.lobby();
      if (m.t === 'kick') game.kick(m.id);
      if (m.t === 'bots') game.addBots(m.n);
      if (m.t === 'nobots') game.removeBots();
      if (m.t === 'reset') { const live = [...phones.values()]; if (game.resetPlayers()) { phones.clear(); for (const c of live) { c.id = 0; c.send({ t: 'kicked' }); c.send({ t: 'hello', roster: game.roster }); } } }
      if (m.t === 'mode') game.setMode(m.m);
      if (m.t === 'draw' && m.ver === game.ver && game.mode === 'lot' && game.idle()) game.draw(false);
      if (m.t === 'resolve' && m.ver === game.ver) game.resolve(!!m.ok);
      if (m.t === 'back') game.putBack(m.id);
      if (m.t === 'all') { game.listAll = !!m.on; game.tell(); }
      if (m.t === 'clear') game.clearWins();
      const F = game.fin;
      if (m.t === 'fids') F.setIds(m.ids);
      if (m.t === 'frand') F.random();
      if (m.t === 'fbonus') { F.bonusPrize = game.clean(m.prize, 60); game.save(); game.tell(); }
      if (m.t === 'fgo' && m.ver === game.ver && game.mode === 'fin' && (game.phase === 'lobby' || game.phase === 'picked')) F.begin();
      if (m.t === 'swim' && m.ver === game.ver) game.swim();
      if (m.t === 'fnext' && F.on && m.s === F.s && m.place === F.place) F.next();
      if (m.t === 'fagain' && F.on) F.again();
      if (m.t === 'fstop' && F.on) F.stop();
    };
    c.onclose = () => { hosts.delete(c); all.delete(c); };
  } else {
    c.send({ t: 'hello', roster: game.roster });
    c.onmsg = m => {
      if (m.t === 'find' && !c.id) return c.send({ t: 'found', q: m.q, list: game.find(m.q) });
      if ((m.t === 'join' || m.t === 'claim') && !c.id && hold) { c.held = m; return; }
      if ((m.t === 'join' || m.t === 'claim') && !c.id) {
        const q = m.t === 'claim' ? game.claim(m.id) : null;
        if (m.t === 'claim' && !q) return c.send({ t: 'taken' });
        const p = game.join(q ? '' : m.name, q ? q.token : typeof m.token === 'string' ? m.token : '');
        if (!p) return c.send({ t: 'again' });
        const old = phones.get(p.id); c.id = p.id; phones.set(p.id, c);
        if (old && old !== c) old.s.destroy();
        game.hello(p);
      }
      if (c.id && phones.get(c.id) === c) { if (m.t === 'hop') game.hop(c.id); if (m.t === 'here') game.here(c.id); if (m.t === 'cheer') game.cheer(c.id); if (m.t === 'f') game.fin.input(c.id, m.a, m.v); }
      if (m.t === 'taps' && c.id && phones.get(c.id) === c) game.taps(c.id, m.r, m.n, m.last);
    };
    c.onclose = () => { all.delete(c); if (c.id && phones.get(c.id) === c) { phones.delete(c.id); game.leave(c.id); } };
  }
});
setInterval(() => { for (const c of all) { if (!c.alive) { c.s.destroy(); continue; } c.alive = false; c.frame(9, Buffer.alloc(0)); } }, 20000);

server.listen(PORT, () => {
  console.log('\n  DUCK TAP RACE is running\n');
  console.log(`  Big screen : http://localhost:${PORT}/screen?key=${KEY}`);
  console.log(`  Phones     : http://${lan()}:${PORT}   (the QR code on the big screen opens this)\n`);
});
