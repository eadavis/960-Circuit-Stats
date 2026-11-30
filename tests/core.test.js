const test = require('node:test');
const assert = require('node:assert');
const C = require('../core.js');

test('position numbers round-trip for all 960 setups', () => {
  const seen = new Set();
  for (let n = 0; n < 960; n++) {
    const rank = C.backRankFromNumber(n);
    assert.ok(rank, 'rank for ' + n);
    assert.strictEqual(C.numberFromBackRank(rank), n, rank);
    seen.add(rank);
  }
  assert.strictEqual(seen.size, 960);
});

test('known positions', () => {
  assert.strictEqual(C.backRankFromNumber(518), 'RNBQKBNR');
  assert.strictEqual(C.backRankFromNumber(0), 'BBQNNRKR');
  assert.strictEqual(C.backRankFromNumber(959), 'RKRNNQBB');
  assert.strictEqual(C.numberFromBackRank('RNBQKBNR'), 518);
});

test('illegal back ranks are rejected', () => {
  assert.strictEqual(C.numberFromBackRank('KRRBBNNQ'), null); // king outside rooks
  assert.strictEqual(C.numberFromBackRank('BRBKRNNQ'), null); // same-coloured bishops
  assert.strictEqual(C.numberFromBackRank('RNBQKBN'), null);
});

test('positionFromFen reads Lichess initialFen', () => {
  const fen = 'bbqnnrkr/pppppppp/8/8/8/8/PPPPPPPP/BBQNNRKR w HFhf - 0 1';
  assert.deepStrictEqual(C.positionFromFen(fen), { number: 0, backRank: 'BBQNNRKR' });
  assert.strictEqual(C.positionFromFen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1').number, 518);
  assert.strictEqual(C.positionFromFen('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'), null);
  assert.strictEqual(C.positionFromFen('bbqnnrkr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1'), null);
  assert.strictEqual(C.positionFromFen(undefined), null);
  for (let n = 0; n < 960; n++) assert.strictEqual(C.positionFromFen(C.startFen(n)).number, n);
});

test('extractGameIds handles irregular link shapes', () => {
  const text = [
    'https://lichess.org/AbCd1234',
    'lichess.org/EfGh5678/black',
    'https://lichess.org/Ij12Kl34mnop',
    '=HYPERLINK("https://en.lichess.org/ZZzz9999","game 4")',
    'https://lichess.org/embed/game/Qq11Ww22',
    'https://lichess.org/analysis',
    'https://lichess.org/tournament/abcdefgh',
    'https://lichess.org/AbCd1234'
  ].join('\n');
  assert.deepStrictEqual(C.extractGameIds(text), ['AbCd1234', 'EfGh5678', 'Ij12Kl34', 'ZZzz9999', 'Qq11Ww22']);
});

test('extractFromWorkbook finds links in values, hyperlinks and formulas', () => {
  const wb = {
    SheetNames: ['Group A', 'Standings', 'Group B'],
    Sheets: {
      'Group A': {
        '!ref': 'A1:B2',
        A1: { v: 'Game 1', l: { Target: 'https://lichess.org/AAAAaaaa' } },
        A2: { v: 'https://lichess.org/BBBBbbbb' },
        B1: { f: 'HYPERLINK("https://lichess.org/CCCCcccc","x")', v: 'x' }
      },
      'Standings': { A1: { v: 'Player' }, B1: { v: 12 } },
      'Group B': { A1: { v: 'see lichess.org/DDDDdddd' } }
    }
  };
  assert.deepStrictEqual(C.extractFromWorkbook(wb), [
    { group: 'Group A', ids: ['AAAAaaaa', 'BBBBbbbb', 'CCCCcccc'] },
    { group: 'Group B', ids: ['DDDDdddd'] }
  ]);
});

test('seasonFromFilename', () => {
  assert.strictEqual(C.seasonFromFilename('Season_3 results.xlsx'), 'Season 3 results');
});

const raw = (id, winner, status, fen, moves) => ({
  id, variant: 'chess960', speed: 'rapid', status, winner, initialFen: fen,
  moves, players: { white: { user: { name: 'Alice', id: 'alice' } }, black: { user: { name: 'Bob', id: 'bob' } } }
});

test('buildGame maps results, plies and position', () => {
  const fen = C.startFen(100);
  const g = C.buildGame(C.slimGame(raw('a1', 'white', 'mate', fen, 'e4 e5 Nf3')), { season: 'S1', group: 'A' });
  assert.strictEqual(g.result, '1-0');
  assert.strictEqual(g.plies, 3);
  assert.strictEqual(g.moves, 2);
  assert.strictEqual(g.pos, 100);
  assert.strictEqual(C.buildGame(C.slimGame(raw('a2', null, 'stalemate', fen, '')), { season: 'S1', group: 'A' }).result, '1/2-1/2');
  assert.strictEqual(C.buildGame(C.slimGame(raw('a3', null, 'aborted', fen, '')), { season: 'S1', group: 'A' }).result, 'aborted');
  assert.strictEqual(C.buildGame(C.slimGame(raw('a4', null, 'started', fen, '')), { season: 'S1', group: 'A' }).result, '*');
});

test('stats over a small set of games', () => {
  const mk = (id, winner, status, pos, season) =>
    C.buildGame(C.slimGame(raw(id, winner, status, C.startFen(pos), 'e4 e5 Nf3 Nc6')), { season, group: 'A' });
  const games = [
    mk('1', 'white', 'resign', 5, 'S1'),
    mk('2', 'black', 'mate', 5, 'S1'),
    mk('3', null, 'draw', 7, 'S2'),
    mk('4', null, 'aborted', 9, 'S2'),
    mk('5', null, 'started', 11, 'S2')
  ];
  const a = C.aggregate(games);
  assert.strictEqual(a.games, 3);
  assert.strictEqual(a.whiteWins, 1);
  assert.strictEqual(a.blackWins, 1);
  assert.strictEqual(a.draws, 1);
  assert.strictEqual(a.uniquePositions, 2);
  assert.strictEqual(a.repeatedPositions, 1);
  assert.strictEqual(a.avgMoves, 2);

  const ps = C.playerStats(games);
  const alice = ps.find(p => p.key === 'alice');
  assert.strictEqual(alice.games, 3);
  assert.strictEqual(alice.score, 1.5);
  assert.strictEqual(alice.w, 1); assert.strictEqual(alice.d, 1); assert.strictEqual(alice.l, 1);
  assert.strictEqual(alice.positionCount, 2);
  assert.strictEqual(alice.opponents[0].games, 3);
  assert.deepStrictEqual(C.recordFor(games, 'bob'), { games: 3, w: 1, d: 1, l: 1, score: 1.5, pct: 0.5 });

  const pos = C.positionStats(games);
  assert.strictEqual(pos.played, 2);
  assert.strictEqual(pos.unplayed, 958);
  assert.strictEqual(pos.repeated, 1);
  assert.strictEqual(pos.max.pos, 5);
  assert.strictEqual(pos.byPos.get(5).seasons.size, 1);
});

test('fetchGames chunks ids, retries on 429 and reports missing ids', async () => {
  const calls = [];
  let throttled = false;
  const fetchImpl = async (url, opts) => {
    const ids = opts.body.split(',');
    calls.push(ids.length);
    if (calls.length === 2 && !throttled) { throttled = true; calls.pop(); return { status: 429, ok: false }; }
    const body = ids.filter(id => id !== 'gone0000').map(id => JSON.stringify({ id })).join('\n');
    return { status: 200, ok: true, text: async () => body };
  };
  const ids = Array.from({ length: 5 }, (_, i) => 'id' + String(i).padStart(6, '0')).concat('gone0000');
  const waits = [];
  const res = await C.fetchGames(ids, {
    fetchImpl, chunkSize: 4, sleep: async ms => waits.push(ms), retryMs: 1, pauseMs: 2, onWait: s => waits.push('wait' + s)
  });
  assert.deepStrictEqual(calls, [4, 2]);
  assert.strictEqual(res.games.length, 5);
  assert.deepStrictEqual(res.missing, ['gone0000']);
  assert.ok(waits.includes('wait60'));
});

test('parseGamesText accepts NDJSON and JSON arrays', () => {
  assert.strictEqual(C.parseGamesText('{"id":"a"}\n{"id":"b"}\n').length, 2);
  assert.strictEqual(C.parseGamesText('[{"id":"a"},{"id":"b"},{"id":"c"}]').length, 3);
  assert.strictEqual(C.parseGamesText('').length, 0);
});

test('sample data runs through the full pipeline', () => {
  const s = C.generateSample(1);
  assert.strictEqual(s.files.length, 3);
  const slim = {};
  s.games.forEach(g => { slim[g.id] = C.slimGame(g); });
  const games = [];
  s.files.forEach(f => f.sheets.forEach(sh => sh.ids.forEach(id => games.push(C.buildGame(slim[id], { season: f.season, group: sh.group })))));
  assert.strictEqual(games.length, 180);
  assert.ok(games.every(g => g.pos !== null && g.result !== '*'));
  const a = C.aggregate(games);
  assert.ok(a.draws > 0 && a.whiteWins > 0 && a.blackWins > 0);
  assert.ok(a.repeatedPositions > 0);
  assert.deepStrictEqual(C.generateSample(1).games[0], s.games[0]);
});

test('dataset round trip and season merge', () => {
  const s = C.generateSample(2);
  const slim = {};
  s.games.forEach(g => { slim[g.id] = C.slimGame(g); });
  slim.extra000 = C.slimGame({ id: 'extra000' }); // not referenced by any sheet
  const ds = C.parseDataset(JSON.parse(JSON.stringify(C.buildDataset(s.files, slim))));
  assert.strictEqual(Object.keys(ds.games).length, 180);
  assert.ok(!ds.games.extra000);
  assert.strictEqual(ds.files.length, 3);
  assert.throws(() => C.parseDataset({ version: 2 }));
  const incoming = [{ name: 'Season 2 (sample).xlsx', season: 'Season 2 (sample)', sheets: [{ group: 'New', ids: ['x'] }] }];
  const merged = C.mergeFiles(ds.files, incoming);
  assert.strictEqual(merged.length, 3);
  assert.strictEqual(merged.filter(f => f.season === 'Season 2 (sample)')[0].sheets[0].group, 'New');
});
