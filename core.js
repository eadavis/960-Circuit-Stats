/*
 * core.js: pure logic for Chess960 Stats.
 * Runs in the browser (window.C960) and in Node (require) so it can be tested.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.C960 = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // The league never plays 518 (the normal chess starting position), so it is not counted as a position.
  var EXCLUDED_POSITIONS = [518];
  var TOTAL_POSITIONS = 960 - EXCLUDED_POSITIONS.length;
  /* ---------- Ordering of seasons and groups ---------- */

  var NATURAL = { numeric: true, sensitivity: 'base' };

  // Seasons ascend by the first number in their name (Season 2 before Season 10), then by name.
  function seasonNumber(name) {
    var m = /\d+(?:\.\d+)?/.exec(String(name));
    return m ? parseFloat(m[0]) : null;
  }
  function compareSeasons(a, b) {
    var x = seasonNumber(a), y = seasonNumber(b);
    if (x !== null && y !== null && x !== y) return x - y;
    if (x !== null && y === null) return -1;
    if (x === null && y !== null) return 1;
    return String(a).localeCompare(String(b), undefined, NATURAL);
  }

  // Groups: M first, then CM, then everything else alphabetically ("Group M" counts as M).
  function groupRank(name) {
    var n = String(name).trim().toLowerCase().replace(/^group\s+/, '');
    return n === 'm' ? 0 : n === 'cm' ? 1 : 2;
  }
  function compareGroups(a, b) {
    var x = groupRank(a), y = groupRank(b);
    if (x !== y) return x - y;
    return String(a).localeCompare(String(b), undefined, NATURAL);
  }

  function isTracked(pos) { return pos !== null && EXCLUDED_POSITIONS.indexOf(pos) < 0; }

  /* ---------- Chess960 position numbers (Scharnagl) ---------- */

  // Knight placements among the 5 squares left after bishops and queen.
  var KNIGHTS = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [3, 4]];

  // Position number 0-959 -> back rank, e.g. 518 -> "RNBQKBNR".
  function backRankFromNumber(n) {
    if (!Number.isInteger(n) || n < 0 || n > 959) return null;
    var r = new Array(8).fill(null);
    r[1 + 2 * (n % 4)] = 'B'; n = Math.floor(n / 4);   // light-squared bishop
    r[2 * (n % 4)] = 'B'; n = Math.floor(n / 4);       // dark-squared bishop
    var q = n % 6; n = Math.floor(n / 6);
    var free = [], i;
    for (i = 0; i < 8; i++) if (r[i] === null) free.push(i);
    r[free[q]] = 'Q';
    free = [];
    for (i = 0; i < 8; i++) if (r[i] === null) free.push(i);
    r[free[KNIGHTS[n][0]]] = 'N';
    r[free[KNIGHTS[n][1]]] = 'N';
    var last = 'RKR', k = 0;
    for (i = 0; i < 8; i++) if (r[i] === null) r[i] = last[k++];
    return r.join('');
  }

  // Back rank string (white pieces, a-h) -> position number, or null if not a legal 960 setup.
  function numberFromBackRank(rank) {
    if (typeof rank !== 'string' || rank.length !== 8) return null;
    var counts = {}, i;
    for (i = 0; i < 8; i++) counts[rank[i]] = (counts[rank[i]] || 0) + 1;
    if (counts.K !== 1 || counts.Q !== 1 || counts.R !== 2 || counts.B !== 2 || counts.N !== 2) return null;
    var rooks = [], king = rank.indexOf('K');
    for (i = 0; i < 8; i++) if (rank[i] === 'R') rooks.push(i);
    if (!(rooks[0] < king && king < rooks[1])) return null;
    var bishops = [];
    for (i = 0; i < 8; i++) if (rank[i] === 'B') bishops.push(i);
    var light = bishops.filter(function (x) { return x % 2 === 1; });
    var dark = bishops.filter(function (x) { return x % 2 === 0; });
    if (light.length !== 1 || dark.length !== 1) return null;
    var n1 = (light[0] - 1) / 2, n2 = dark[0] / 2;
    var rest = [];
    for (i = 0; i < 8; i++) if (rank[i] !== 'B') rest.push(i);
    var qi = rest.indexOf(rank.indexOf('Q'));
    rest = rest.filter(function (x) { return rank[x] !== 'Q'; });
    var kn = [];
    for (i = 0; i < rest.length; i++) if (rank[rest[i]] === 'N') kn.push(i);
    var n4 = -1;
    for (i = 0; i < KNIGHTS.length; i++) if (KNIGHTS[i][0] === kn[0] && KNIGHTS[i][1] === kn[1]) n4 = i;
    if (n4 < 0) return null;
    return n1 + 4 * n2 + 16 * qi + 96 * n4;
  }

  function startFen(n) {
    var r = backRankFromNumber(n);
    return r ? r.toLowerCase() + '/pppppppp/8/8/8/8/PPPPPPPP/' + r + ' w KQkq - 0 1' : null;
  }

  // Lichess "initialFen" -> {number, backRank}, or null when it is not a Chess960 start position.
  function positionFromFen(fen) {
    if (typeof fen !== 'string') return null;
    var ranks = fen.trim().split(/\s+/)[0].split('/');
    if (ranks.length !== 8) return null;
    if (ranks[1] !== 'pppppppp' || ranks[6] !== 'PPPPPPPP') return null;
    for (var i = 2; i <= 5; i++) if (ranks[i] !== '8') return null;
    var white = ranks[7];
    if (ranks[0] !== white.toLowerCase()) return null;
    var number = numberFromBackRank(white);
    return number === null ? null : { number: number, backRank: white };
  }

  /* ---------- Finding Lichess links in spreadsheets ---------- */

  var LINK_RE = /lichess\.org\/(?:embed\/)?(?:game\/(?:export\/)?)?([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?![A-Za-z0-9])/gi;
  var NOT_GAMES = ['analysis', 'training', 'practice', 'streamer', 'settings', 'insights', 'coaches'];

  function extractGameIds(text) {
    var ids = [], seen = {}, m;
    LINK_RE.lastIndex = 0;
    while ((m = LINK_RE.exec(String(text))) !== null) {
      var id = m[1];
      if (/^[a-z]{8}$/.test(id) && NOT_GAMES.indexOf(id) >= 0) continue;
      if (!seen[id]) { seen[id] = true; ids.push(id); }
    }
    return ids;
  }

  // wb is a SheetJS workbook. Each tab with Lichess links becomes a group.
  function extractFromWorkbook(wb) {
    var out = [];
    (wb.SheetNames || []).forEach(function (name) {
      var ws = wb.Sheets[name];
      if (!ws) return;
      var texts = [];
      Object.keys(ws).forEach(function (addr) {
        if (addr[0] === '!') return;
        var c = ws[addr];
        if (!c) return;
        if (c.l && c.l.Target) texts.push(c.l.Target);
        if (c.f) texts.push(String(c.f));
        if (c.v != null) texts.push(String(c.v));
        if (c.w != null) texts.push(String(c.w));
      });
      var ids = extractGameIds(texts.join('\n'));
      if (ids.length) out.push({ group: name, ids: ids });
    });
    return out;
  }

  function seasonFromFilename(name) {
    return String(name).replace(/\.[A-Za-z0-9]+$/, '').replace(/[_]+/g, ' ').trim() || 'Season';
  }

  /* ---------- Lichess games ---------- */

  function parseGamesText(text) {
    var t = String(text).trim();
    if (!t) return [];
    if (t[0] === '[') {
      try { return JSON.parse(t); } catch (e) { /* fall through to line parsing */ }
    }
    var out = [];
    t.split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line || line[0] !== '{') return;
      try { out.push(JSON.parse(line)); } catch (e) { /* skip bad line */ }
    });
    return out;
  }

  var EXPORT_URL = 'https://lichess.org/api/games/export/_ids?moves=true&tags=false&opening=false&clocks=false&evals=false&pgnInJson=false';

  async function fetchGames(ids, opts) {
    opts = opts || {};
    var fetchImpl = opts.fetchImpl || fetch;
    var sleep = opts.sleep || function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    var size = opts.chunkSize || 300;
    var out = [];
    for (var i = 0; i < ids.length; i += size) {
      var chunk = ids.slice(i, i + size), attempt = 0;
      for (;;) {
        var res = await fetchImpl(EXPORT_URL, {
          method: 'POST',
          headers: { 'Accept': 'application/x-ndjson', 'Content-Type': 'text/plain' },
          body: chunk.join(',')
        });
        if (res.status === 429 && attempt < 5) {
          attempt++;
          if (opts.onWait) opts.onWait(60);
          await sleep(opts.retryMs != null ? opts.retryMs : 65000);
          continue;
        }
        if (!res.ok) throw new Error('Lichess answered with status ' + res.status);
        out = out.concat(parseGamesText(await res.text()));
        break;
      }
      if (opts.onProgress) opts.onProgress(Math.min(i + size, ids.length), ids.length);
      if (i + size < ids.length) await sleep(opts.pauseMs != null ? opts.pauseMs : 1500);
    }
    var got = {};
    out.forEach(function (g) { got[g.id] = true; });
    return { games: out, missing: ids.filter(function (id) { return !got[id]; }) };
  }

  function playerOf(side) {
    if (side && side.user) return { name: side.user.name, key: String(side.user.id || side.user.name).toLowerCase() };
    if (side && side.aiLevel != null) return { name: 'Stockfish level ' + side.aiLevel, key: 'ai' + side.aiLevel };
    return { name: 'Anonymous', key: 'anonymous' };
  }

  // First castling move for each side, read from Lichess's move list. Result is
  // {w: [ply, 'O-O'|'O-O-O'] | null, b: ...}, or null when the move list is not available.
  // Ply 1 is White's first move, ply 2 is Black's first move. 0-0 and 0-0-0 spellings are accepted too.
  function castlesFromMoves(moves) {
    if (typeof moves !== 'string' || !moves.trim()) return null;
    var out = { w: null, b: null };
    moves.trim().split(/\s+/).forEach(function (tok, i) {
      var t = tok.replace(/[+#!?]+$/, '').replace(/0/g, 'O');
      if (t !== 'O-O' && t !== 'O-O-O') return;
      var side = i % 2 === 0 ? 'w' : 'b';
      if (!out[side]) out[side] = [i + 1, t];
    });
    return out;
  }

  // The "longest castle" for a starting position: rooks on the a and h files and the king next to one
  // of them (b or g), castling toward the other rook. Returns 'O-O' (king on b), 'O-O-O' (king on g) or null.
  function longCastleDir(backRank) {
    if (typeof backRank !== 'string' || backRank.length !== 8) return null;
    if (backRank[0] !== 'R' || backRank[7] !== 'R') return null;
    if (backRank[1] === 'K') return 'O-O';
    if (backRank[6] === 'K') return 'O-O-O';
    return null;
  }

  // Trim a raw Lichess game down to what we use and keep in the cache.
  function slimGame(raw) {
    var plies = 0;
    if (typeof raw.moves === 'string' && raw.moves.trim()) plies = raw.moves.trim().split(/\s+/).length;
    else if (typeof raw.plies === 'number') plies = raw.plies;
    return {
      id: raw.id,
      createdAt: raw.createdAt || null,
      variant: raw.variant || 'standard',
      speed: raw.speed || '',
      status: raw.status || '',
      winner: raw.winner || null,
      white: playerOf(raw.players && raw.players.white),
      black: playerOf(raw.players && raw.players.black),
      initialFen: raw.initialFen || null,
      plies: plies,
      castle: castlesFromMoves(raw.moves),
      sample: !!raw.sample
    };
  }

  function resultOf(s) {
    if (s.winner === 'white') return '1-0';
    if (s.winner === 'black') return '0-1';
    if (s.status === 'draw' || s.status === 'stalemate') return '1/2-1/2';
    if (s.status === 'aborted' || s.status === 'noStart') return 'aborted';
    return '*';
  }

  function buildGame(s, ctx) {
    var p = positionFromFen(s.initialFen);
    return {
      id: s.id, season: ctx.season, group: ctx.group,
      white: s.white.name, whiteKey: s.white.key,
      black: s.black.name, blackKey: s.black.key,
      result: resultOf(s), status: s.status,
      plies: s.plies, moves: Math.ceil(s.plies / 2),
      pos: p ? p.number : null, backRank: p ? p.backRank : null,
      castleKnown: !!s.castle,
      cw: s.castle && s.castle.w ? { ply: s.castle.w[0], dir: s.castle.w[1] } : null,
      cb: s.castle && s.castle.b ? { ply: s.castle.b[0], dir: s.castle.b[1] } : null,
      longDir: p ? longCastleDir(p.backRank) : null,
      variant: s.variant, speed: s.speed, createdAt: s.createdAt, sample: s.sample
    };
  }

  /* ---------- Statistics ---------- */

  function completed(games) {
    return games.filter(function (g) { return g.result === '1-0' || g.result === '0-1' || g.result === '1/2-1/2'; });
  }

  function groupBy(items, fn) {
    var m = new Map();
    items.forEach(function (x) {
      var k = fn(x);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(x);
    });
    return m;
  }

  function aggregate(all) {
    var gs = completed(all);
    var a = {
      games: gs.length, whiteWins: 0, blackWins: 0, draws: 0,
      terminations: {}, players: new Set(), positions: new Map(), unknownPos: 0, totalMoves: 0
    };
    gs.forEach(function (g) {
      if (g.result === '1-0') a.whiteWins++;
      else if (g.result === '0-1') a.blackWins++;
      else a.draws++;
      a.terminations[g.status] = (a.terminations[g.status] || 0) + 1;
      a.players.add(g.whiteKey); a.players.add(g.blackKey);
      a.totalMoves += g.moves;
      if (!isTracked(g.pos)) a.unknownPos++;
      else a.positions.set(g.pos, (a.positions.get(g.pos) || 0) + 1);
    });
    a.avgMoves = a.games ? a.totalMoves / a.games : 0;
    a.whiteWinRate = a.games ? a.whiteWins / a.games : 0;
    a.uniquePositions = a.positions.size;
    a.repeatedPositions = 0;
    a.positions.forEach(function (c) { if (c > 1) a.repeatedPositions++; });
    return a;
  }

  // Castling statistics over finished games that have a move list.
  // Every list holds games, so the page can link to them; `notes` says which castling took place.
  function castleStats(all) {
    var done = completed(all), known = done.filter(function (g) { return g.castleKnown; });
    var r = {
      known: known.length, unknown: done.length - known.length,
      eligible: known.filter(function (g) { return g.longDir; }).length,
      move1: { wO: [], wOO: [], bO: [], bOO: [], either: [], both: [] },
      long: { wO: [], wOO: [], bO: [], bOO: [], either: [], both: [] }
    };
    known.forEach(function (g) {
      var w1 = g.cw && g.cw.ply === 1 ? g.cw.dir : null, b1 = g.cb && g.cb.ply === 2 ? g.cb.dir : null;
      if (w1) r.move1[w1 === 'O-O' ? 'wO' : 'wOO'].push(g);
      if (b1) r.move1[b1 === 'O-O' ? 'bO' : 'bOO'].push(g);
      if (w1 || b1) r.move1.either.push(g);
      if (w1 && b1) r.move1.both.push(g);
      var wl = !!(g.longDir && g.cw && g.cw.dir === g.longDir), bl = !!(g.longDir && g.cb && g.cb.dir === g.longDir);
      if (wl) r.long[g.longDir === 'O-O' ? 'wO' : 'wOO'].push(g);
      if (bl) r.long[g.longDir === 'O-O' ? 'bO' : 'bOO'].push(g);
      if (wl || bl) r.long.either.push(g);
      if (wl && bl) r.long.both.push(g);
    });
    return r;
  }

  function recordFor(all, key) {
    var r = { games: 0, w: 0, d: 0, l: 0, score: 0, pct: 0 };
    completed(all).forEach(function (g) {
      var white = g.whiteKey === key, black = g.blackKey === key;
      if (!white && !black) return;
      r.games++;
      if (g.result === '1/2-1/2') r.d++;
      else if ((g.result === '1-0') === white) r.w++;
      else r.l++;
    });
    r.score = r.w + 0.5 * r.d;
    r.pct = r.games ? r.score / r.games : 0;
    return r;
  }

  function playerStats(all) {
    var map = new Map();
    function get(key, name) {
      if (!map.has(key)) map.set(key, {
        key: key, name: name, games: 0, w: 0, d: 0, l: 0,
        whiteG: 0, whiteW: 0, blackG: 0, blackW: 0,
        positions: new Set(), totalMoves: 0, opp: new Map()
      });
      return map.get(key);
    }
    completed(all).forEach(function (g) {
      [[g.whiteKey, g.white, g.blackKey, g.black, true], [g.blackKey, g.black, g.whiteKey, g.white, false]].forEach(function (t) {
        var p = get(t[0], t[1]);
        var pts = g.result === '1/2-1/2' ? 0.5 : ((g.result === '1-0') === t[4] ? 1 : 0);
        p.games++;
        if (pts === 1) p.w++; else if (pts === 0.5) p.d++; else p.l++;
        if (t[4]) { p.whiteG++; if (pts === 1) p.whiteW++; } else { p.blackG++; if (pts === 1) p.blackW++; }
        if (isTracked(g.pos)) p.positions.add(g.pos);
        p.totalMoves += g.moves;
        var o = p.opp.get(t[2]);
        if (!o) { o = { key: t[2], name: t[3], games: 0, w: 0, d: 0, l: 0 }; p.opp.set(t[2], o); }
        o.games++;
        if (pts === 1) o.w++; else if (pts === 0.5) o.d++; else o.l++;
      });
    });
    return Array.from(map.values()).map(function (p) {
      p.score = p.w + 0.5 * p.d;
      p.pct = p.games ? p.score / p.games : 0;
      p.whiteWinRate = p.whiteG ? p.whiteW / p.whiteG : null;
      p.blackWinRate = p.blackG ? p.blackW / p.blackG : null;
      p.avgMoves = p.games ? p.totalMoves / p.games : 0;
      p.positionCount = p.positions.size;
      p.opponents = Array.from(p.opp.values());
      return p;
    });
  }

  function positionStats(all) {
    var byPos = new Map();
    completed(all).forEach(function (g) {
      if (!isTracked(g.pos)) return;
      var s = byPos.get(g.pos);
      if (!s) {
        s = { pos: g.pos, backRank: g.backRank, count: 0, w: 0, d: 0, b: 0, seasons: new Set(), games: [] };
        byPos.set(g.pos, s);
      }
      s.count++;
      if (g.result === '1-0') s.w++; else if (g.result === '0-1') s.b++; else s.d++;
      s.seasons.add(g.season);
      s.games.push(g);
    });
    var repeated = 0, max = null;
    byPos.forEach(function (s) {
      if (s.count > 1) repeated++;
      if (!max || s.count > max.count) max = s;
    });
    return { byPos: byPos, played: byPos.size, unplayed: TOTAL_POSITIONS - byPos.size, repeated: repeated, max: max };
  }

  /* ---------- Saved dataset (data.json committed to the repo) ---------- */

  function buildDataset(files, slim) {
    var games = {};
    files.forEach(function (f) { f.sheets.forEach(function (s) { s.ids.forEach(function (id) { if (slim[id]) games[id] = slim[id]; }); }); });
    return {
      version: 1, generated: new Date().toISOString(),
      files: files.map(function (f) {
        return { name: f.name, season: f.season, sheets: f.sheets.map(function (s) { return { group: s.group, ids: s.ids }; }) };
      }),
      games: games
    };
  }

  function parseDataset(d) {
    if (!d || d.version !== 1 || !Array.isArray(d.files) || !d.games || typeof d.games !== 'object') throw new Error('data.json is not in the expected format');
    return d;
  }

  // A newly uploaded season replaces the saved one with the same name; other seasons stay.
  function mergeFiles(existing, incoming) {
    var names = {};
    incoming.forEach(function (f) { names[f.season] = true; });
    return existing.filter(function (f) { return !names[f.season]; }).concat(incoming);
  }

  /* ---------- Sample data for trying the page without Lichess ---------- */

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generateSample(seed) {
    var rng = mulberry32(seed || 960);
    var names = ['rook_rick', 'knightfall', 'bishop_bea', 'queenside', 'castlenet', 'pawnstorm',
      'fianchetto', 'zugzwang', 'gambit_gus', 'endgame_eli', 'tempo_tina', 'prophylax'];
    var chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    var used = {}, popular = [];
    for (var i = 0; i < 20; i++) popular.push(Math.floor(rng() * 960));
    function newId() {
      for (;;) {
        var id = '';
        for (var k = 0; k < 8; k++) id += chars[Math.floor(rng() * chars.length)];
        if (!used[id]) { used[id] = true; return id; }
      }
    }
    var longPositions = [];
    for (var lp = 0; lp < 960; lp++) if (longCastleDir(backRankFromNumber(lp))) longPositions.push(lp);
    // A made-up move list: filler moves with each side's castling placed where it happens.
    function sampleMoves(plies, pos) {
      var list = [], dir = longCastleDir(backRankFromNumber(pos));
      for (var q = 0; q < plies; q++) list.push(q % 2 ? 'Nc6' : 'Nf3');
      ['w', 'b'].forEach(function (side) {
        if (rng() > 0.85) return;
        var m = rng() < 0.03 ? 1 : 4 + Math.floor(rng() * 14);
        var ply = side === 'w' ? 2 * m - 1 : 2 * m;
        var d = dir && rng() < 0.45 ? dir : (rng() < 0.5 ? 'O-O' : 'O-O-O');
        if (ply <= plies) list[ply - 1] = d + (rng() < 0.2 ? '+' : '');
      });
      return list.join(' ');
    }
    var files = [], raw = [], t0 = Date.UTC(2026, 0, 10);
    var GROUP_NAMES = [['A', 'M'], ['B', 'CM'], ['CM', 'A']];
    for (var s = 0; s < 3; s++) {
      var file = { name: 'Season ' + (s + 1) + ' (sample).xlsx', season: 'Season ' + (s + 1) + ' (sample)', sheets: [] };
      for (var g = 0; g < 2; g++) {
        var ids = [], players = [];
        for (var k2 = 0; k2 < 6; k2++) players.push((g * 6 + s * 2 + k2) % 12);
        for (var a = 0; a < 6; a++) {
          for (var b = a + 1; b < 6; b++) {
            var pos = rng() < 0.12 ? popular[Math.floor(rng() * popular.length)] : Math.floor(rng() * 960);
            if (rng() < 0.12) pos = longPositions[Math.floor(rng() * longPositions.length)];
            if (EXCLUDED_POSITIONS.indexOf(pos) >= 0) pos += 1;
            for (var side = 0; side < 2; side++) {
              var wi = players[side ? b : a], bi = players[side ? a : b];
              var sw = ((wi * 7) % 12) / 12, sb = ((bi * 7) % 12) / 12;
              var pw = Math.min(0.9, Math.max(0.1, 0.55 + (sw - sb) * 0.5));
              var r = rng(), game = {
                id: newId(), variant: 'chess960', speed: 'rapid', sample: true,
                createdAt: t0 + (s * 90 + g * 3 + a * 7 + b + side) * 86400000 / 2,
                initialFen: startFen(pos),
                plies: 30 + Math.floor(rng() * 110),
                players: {
                  white: { user: { name: names[wi], id: names[wi] } },
                  black: { user: { name: names[bi], id: names[bi] } }
                }
              };
              game.moves = sampleMoves(game.plies, pos);
              if (r < 0.18) game.status = rng() < 0.8 ? 'draw' : 'stalemate';
              else {
                game.winner = rng() < pw ? 'white' : 'black';
                var t = rng();
                game.status = t < 0.5 ? 'resign' : (t < 0.8 ? 'mate' : 'outoftime');
              }
              raw.push(game);
              ids.push(game.id);
            }
          }
        }
        file.sheets.push({ group: GROUP_NAMES[s][g], ids: ids });
      }
      files.push(file);
    }
    files.reverse(); // deliberately out of order, so the page has to sort them
    return { files: files, games: raw };
  }

  return {
    backRankFromNumber: backRankFromNumber, numberFromBackRank: numberFromBackRank, startFen: startFen,
    positionFromFen: positionFromFen, extractGameIds: extractGameIds, extractFromWorkbook: extractFromWorkbook,
    seasonFromFilename: seasonFromFilename, parseGamesText: parseGamesText, fetchGames: fetchGames,
    castlesFromMoves: castlesFromMoves, longCastleDir: longCastleDir, castleStats: castleStats,
    slimGame: slimGame, buildGame: buildGame, completed: completed, groupBy: groupBy,
    aggregate: aggregate, recordFor: recordFor, playerStats: playerStats, positionStats: positionStats,
    compareSeasons: compareSeasons, compareGroups: compareGroups,
    EXCLUDED_POSITIONS: EXCLUDED_POSITIONS, TOTAL_POSITIONS: TOTAL_POSITIONS, isTracked: isTracked,
    generateSample: generateSample, buildDataset: buildDataset, parseDataset: parseDataset, mergeFiles: mergeFiles
  };
});
