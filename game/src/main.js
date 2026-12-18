// Lanterns of the Ninth Tide — an original open-hand card duel.
//
// The twist: the harbour lanterns light BOTH hands. You always see the Warden's cards and she
// always sees yours, so there is no bluffing and no luck-of-the-hidden-card — only reading the
// table better than she does. Spend Tide to play creatures and spells, trade attacks, break
// through her Guards, and bring her life to zero before she does the same to you.
//
// Everything is original and self-contained: DOM/CSS cards, procedural WebAudio, no assets,
// no network. Screenshot scenes live behind ?shot=title|table|win|loss and stage real states.

const app = document.getElementById('app');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

// ---------------------------------------------------------------- card pool
// Suits: Ember (fire), Tide (water), Thorn (wild), Star (sky). Keywords:
// Guard = enemies must attack this first. Swift = may attack the turn it is played.
// Leech = heals its hero for the damage it deals. Spark N = deals N to the enemy hero on play.
// Mend N = heals its hero N on play. Draw = draw a card on play.
const SUITS = {
  ember: { glyph: '◆', color: '#d95f2a', art: ['#ffd9a0', '#c94f2e'] },
  tide:  { glyph: '●', color: '#2b9fd8', art: ['#bdeaff', '#1c6f9e'] },
  thorn: { glyph: '♣', color: '#3f9e4d', art: ['#d8f3c0', '#2e7d46'] },
  star:  { glyph: '★', color: '#8a6fe8', art: ['#e6ddff', '#5b4bb3'] },
};
const POOL = [
  // id, name, suit, cost, atk, hp, icon, keywords, text
  ['crab',    'Lantern Crab',     'tide',  1, 2, 2, '🦀', [],              'A harbour light, with claws.'],
  ['gull',    'Storm Gull',       'star',  1, 2, 1, '🕊️', ['swift'],       'Swift. Screams first.'],
  ['sprout',  'Reed Sprout',      'thorn', 1, 1, 3, '🌱', ['mend1'],       'Mend 1. Grows in the shallows.'],
  ['imp',     'Cinder Imp',       'ember', 2, 3, 2, '🔥', ['spark1'],      'Spark 1. Mostly sparks.'],
  ['turtle',  'Breakwater Turtle','tide',  2, 1, 5, '🐢', ['guard'],       'Guard. A wall that swims.'],
  ['fox',     'Dusk Fox',         'thorn', 2, 3, 3, '🦊', [],              'Counts your lanterns.'],
  ['eel',     'Glass Eel',        'tide',  3, 4, 3, '🐍', ['leech'],       'Leech. Bites mend the keeper.'],
  ['owl',     'Chart Owl',        'star',  3, 2, 4, '🦉', ['draw'],        'Draw a card. Reads maps twice.'],
  ['boar',    'Bramble Boar',     'thorn', 3, 4, 4, '🐗', [],              'Charges through reed beds.'],
  ['salam',   'Ember Salamander', 'ember', 3, 5, 2, '🦎', ['swift'],       'Swift. Hot to the touch.'],
  ['heron',   'Ninth Heron',      'star',  4, 4, 5, '🦩', ['mend2'],       'Mend 2. First to return.'],
  ['shark',   'Reef Shark',       'tide',  4, 5, 4, '🦈', [],              'The tide brings it. Sorry.'],
  ['stag',    'Thorn Stag',       'thorn', 4, 3, 7, '🦌', ['guard'],       'Guard. Antlers like a gate.'],
  ['phoenix', 'Ash Phoenix',      'ember', 5, 6, 4, '🦅', ['spark2'],      'Spark 2. Lights the way.'],
  ['whale',   'Lantern Whale',    'tide',  6, 6, 8, '🐋', ['guard'],       'Guard. A lighthouse at sea.'],
  ['dragon',  'Tide Dragon',      'star',  7, 8, 7, '🐉', ['leech'],       'Leech. The tide, with teeth.'],
  ['kraken',  'Old Kraken',       'tide',  8, 9, 9, '🦑', [],              'Remembers the first puddle.'],
  ['moth',    'Moon Moth',        'star',  2, 2, 3, '🦋', ['draw'],        'Draw a card. Honest light only.'],
  ['badger',  'Coal Badger',      'ember', 4, 5, 5, '🦡', [],              'Digs cinders, finds supper.'],
  ['frog',    'Bell Frog',        'thorn', 2, 2, 4, '🐸', ['guard'],       'Guard. Rings at danger.'],
];
const SPELLS = [
  ['bolt',  'Harbour Bolt',  'ember', 2, '⚡', 'bolt3',   'Deal 3 to a creature or hero.'],
  ['wave',  'Ninth Wave',    'tide',  4, '🌊', 'wave',    'Deal 2 to all enemy creatures.'],
  ['feast', 'Lantern Feast', 'thorn', 3, '🍲', 'feast',   'Heal 6. Draw a card.'],
  ['gust',  'Chart Gust',    'star',  1, '💨', 'gust',    'Draw 2 cards.'],
  ['forge', 'Ember Forge',   'ember', 2, '🔨', 'forge',   'A friendly creature gets +3/+3.'],
  ['frost', 'Stillwater',    'tide',  3, '🧊', 'frost',   'Deal 4 to a creature.'],
];
const byId = {};
for (const [id, name, suit, cost, atk, hp, icon, kw, text] of POOL)
  byId[id] = { id, name, suit, cost, atk, hp, icon, kw, text, kind: 'creature' };
for (const [id, name, suit, cost, icon, effect, text] of SPELLS)
  byId[id] = { id, name, suit, cost, icon, effect, text, kind: 'spell', kw: [] };

// Deck recipe: 30 cards, cheap early, a few finishers. Both duelists draw from the same recipe.
const RECIPE = ['crab','crab','gull','gull','sprout','imp','imp','turtle','turtle','fox','fox',
  'eel','owl','owl','boar','salam','moth','frog','heron','shark','stag','badger','phoenix',
  'whale','dragon','kraken','bolt','wave','feast','gust','forge','frost'];

// ---------------------------------------------------------------- sound (procedural)
let audioCtx = null, muted = false;
function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slide = 0) {
  if (muted) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime + when;
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(audioCtx.destination); osc.start(t); osc.stop(t + dur + 0.02);
  } catch (e) { /* sound is decoration; never break the game for it */ }
}
const sfx = {
  play:  () => { tone(520, .12, 'triangle', .10); tone(780, .14, 'triangle', .08, .06); },
  spell: () => { tone(880, .2, 'sine', .10, 0, 500); tone(1320, .22, 'sine', .06, .08); },
  hit:   () => tone(160, .16, 'square', .10, 0, -90),
  hurt:  () => tone(110, .22, 'sawtooth', .09, 0, -50),
  draw:  () => tone(660, .07, 'triangle', .05),
  turn:  () => { tone(440, .12, 'sine', .08); tone(660, .16, 'sine', .08, .1); },
  win:   () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .34, 'triangle', .12, i * .14)),
  loss:  () => [392, 330, 262, 196].forEach((f, i) => tone(f, .4, 'triangle', .11, i * .18)),
  deny:  () => tone(200, .12, 'square', .06),
};

// ---------------------------------------------------------------- state
let uid = 1;
function makeCard(id) {
  const d = byId[id];
  return { uid: uid++, id, name: d.name, suit: d.suit, cost: d.cost, kind: d.kind, icon: d.icon,
    text: d.text, kw: [...d.kw], effect: d.effect || null,
    atk: d.atk || 0, hp: d.hp || 0, maxHp: d.hp || 0, ready: false, justPlayed: false };
}
function shuffled(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const G = {
  screen: 'title',           // title | table | over
  difficulty: 'calm',        // calm | storm
  help: false,
  turn: 'you', round: 1, busy: false,
  selectedHand: null,        // uid of a hand card awaiting a target (spell) or ready to play
  selectedBoard: null,       // uid of your creature chosen to attack
  log: [], stats: null, winner: null, lastDrawn: new Set(),
  you: null, foe: null,
};
function newSide(name, role, face, life) {
  return { name, role, face, life, maxLife: life, tide: 0, tideMax: 0,
    deck: [], hand: [], board: [], fatigue: 0 };
}
function freshStats() { return { dealt: 0, taken: 0, played: 0, slain: 0, rounds: 1 }; }

function startGame(seed) {
  const rng = mulberry(seed ?? (Date.now() % 2147483647));
  const storm = G.difficulty === 'storm';
  G.you = newSide('You, the Keeper', 'Lantern Keeper', '🏮', 24);
  G.foe = newSide('Warden Sella', storm ? 'Warden of the Storm Tide' : 'Warden of the Ninth Tide', '🌙', storm ? 28 : 24);
  for (const side of [G.you, G.foe]) side.deck = shuffled(RECIPE, rng).map(makeCard);
  for (let i = 0; i < 4; i++) { drawCard(G.you, true); drawCard(G.foe, true); }
  if (storm) drawCard(G.foe, true);
  G.turn = 'you'; G.round = 1; G.busy = false; G.winner = null;
  G.selectedHand = null; G.selectedBoard = null;
  G.stats = freshStats();
  G.log = [];
  log('sys', 'The lanterns are lit. Both hands lie open on the table.');
  log('sys', storm ? 'Storm Tide: Sella starts stronger. Read her hand well.' : 'Calm Tide: an even duel. Read her hand well.');
  G.screen = 'table';
  beginTurn('you', true);
  render();
}
function drawCard(side, silent) {
  if (side.hand.length >= 7) { if (!silent) log(side === G.you ? 'you' : 'foe', `${side.name}'s hand is full — the drawn card drifts away.`); side.deck.pop(); return null; }
  if (side.deck.length === 0) {
    side.fatigue += 1;
    damageHero(side, side.fatigue, 'the empty tide');
    if (!silent) log('sys', `${side.name} reaches into an empty deck — fatigue ${side.fatigue}.`);
    return null;
  }
  const card = side.deck.pop();
  side.hand.push(card);
  if (side === G.you) G.lastDrawn.add(card.uid);
  return card;
}
function log(who, text) { G.log.unshift({ who, text }); G.log = G.log.slice(0, 9); }
function announce(text) { statusEl.textContent = text; }

// ---------------------------------------------------------------- rules
const other = (side) => (side === G.you ? G.foe : G.you);
const sideOf = (key) => (key === 'you' ? G.you : G.foe);
const guardsOf = (side) => side.board.filter((c) => c.kw.includes('guard'));

function beginTurn(key, first = false) {
  const side = sideOf(key);
  G.turn = key;
  if (key === 'you' && !first) { G.round += 1; G.stats.rounds = G.round; }
  side.tideMax = Math.min(8, side.tideMax + 1);
  side.tide = side.tideMax;
  for (const c of side.board) { c.ready = true; c.justPlayed = false; }
  if (!first) { drawCard(side); sfx.draw(); }
  G.selectedHand = null; G.selectedBoard = null;
  log('sys', key === 'you' ? `Round ${G.round} — your tide rises to ${side.tideMax}.` : `Sella's tide rises to ${side.tideMax}.`);
  announce(key === 'you' ? `Your turn, round ${G.round}. Tide ${side.tide} of ${side.tideMax}.` : "Warden Sella's turn.");
}

function damageHero(side, amount, source) {
  if (amount <= 0 || G.winner) return;
  side.life -= amount;
  if (side === G.foe) G.stats.dealt += amount; else G.stats.taken += amount;
  floatOver(side === G.you ? 'hero-you' : 'hero-foe', `-${amount}`, false);
  if (side.life <= 0) endGame(side === G.foe ? 'you' : 'foe');
}
function healHero(side, amount) {
  const before = side.life;
  side.life = Math.min(side.maxLife, side.life + amount);
  if (side.life > before) floatOver(side === G.you ? 'hero-you' : 'hero-foe', `+${side.life - before}`, true);
}
function damageCreature(owner, card, amount) {
  card.hp -= amount;
  floatOver('card-' + card.uid, `-${amount}`, false);
  if (card.hp <= 0) {
    owner.board = owner.board.filter((c) => c.uid !== card.uid);
    if (owner === G.foe) G.stats.slain += 1;
    log(owner === G.you ? 'foe' : 'you', `${card.name} is swept off the table.`);
  }
}

function playCard(side, card, target) {
  // target: {type:'creature', owner, card} | {type:'hero', side} | null
  side.tide -= card.cost;
  side.hand = side.hand.filter((c) => c.uid !== card.uid);
  if (side === G.you) G.stats.played += 1;
  const who = side === G.you ? 'you' : 'foe';
  if (card.kind === 'creature') {
    card.justPlayed = true;
    card.ready = card.kw.includes('swift');
    side.board.push(card);
    log(who, `${side === G.you ? 'You play' : 'Sella plays'} ${card.name} (${card.atk}/${card.hp}).`);
    sfx.play();
    for (const kw of card.kw) {
      if (kw.startsWith('spark')) { const n = +kw.slice(5); log(who, `${card.name} sparks ${other(side).name} for ${n}.`); damageHero(other(side), n, card.name); }
      if (kw.startsWith('mend')) healHero(side, +kw.slice(4));
      if (kw === 'draw') drawCard(side);
    }
  } else {
    log(who, `${side === G.you ? 'You cast' : 'Sella casts'} ${card.name}.`);
    sfx.spell();
    castSpell(side, card, target);
  }
  checkEnd();
}
function castSpell(side, card, target) {
  const foe = other(side);
  switch (card.effect) {
    case 'bolt3':
      if (target && target.type === 'hero') damageHero(target.side, 3, card.name);
      else if (target) damageCreature(target.owner, target.card, 3);
      break;
    case 'frost':
      if (target && target.type === 'creature') damageCreature(target.owner, target.card, 4);
      break;
    case 'wave':
      for (const c of [...foe.board]) damageCreature(foe, c, 2);
      break;
    case 'feast': healHero(side, 6); drawCard(side); break;
    case 'gust': drawCard(side); drawCard(side); break;
    case 'forge':
      if (target && target.type === 'creature') { target.card.atk += 3; target.card.hp += 3; target.card.maxHp += 3;
        floatOver('card-' + target.card.uid, '+3/+3', true); }
      break;
  }
}
// Which targets does a hand card need? 'none' | 'any' (creature or hero) | 'creature' | 'friendly'
function targetNeed(card) {
  if (card.kind === 'creature') return 'none';
  if (card.effect === 'bolt3') return 'any';
  if (card.effect === 'frost') return 'creature';
  if (card.effect === 'forge') return 'friendly';
  return 'none';
}
function canPlay(side, card) {
  if (card.cost > side.tide) return false;
  if (card.kind === 'creature' && side.board.length >= 5) return false;
  const need = targetNeed(card);
  if (need === 'creature' && G.you.board.length + G.foe.board.length === 0) return false;
  if (need === 'friendly' && side.board.length === 0) return false;
  return true;
}

function attack(attackerSide, attacker, target) {
  // target: {type:'creature', owner, card} | {type:'hero', side}
  attacker.ready = false;
  const who = attackerSide === G.you ? 'you' : 'foe';
  sfx.hit();
  if (target.type === 'hero') {
    log(who, `${attacker.name} strikes ${target.side.name} for ${attacker.atk}.`);
    damageHero(target.side, attacker.atk, attacker.name);
    if (attacker.kw.includes('leech')) healHero(attackerSide, attacker.atk);
  } else {
    const defender = target.card;
    log(who, `${attacker.name} (${attacker.atk}/${attacker.hp}) attacks ${defender.name} (${defender.atk}/${defender.hp}).`);
    const dealt = attacker.atk;
    damageCreature(target.owner, defender, dealt);
    if (attacker.kw.includes('leech') && dealt > 0) healHero(attackerSide, dealt);
    damageCreature(attackerSide, attacker, defender.atk);
  }
  checkEnd();
}
function legalAttackTargets(attackerSide) {
  const foe = other(attackerSide);
  const guards = guardsOf(foe);
  if (guards.length) return guards.map((c) => ({ type: 'creature', owner: foe, card: c }));
  return [...foe.board.map((c) => ({ type: 'creature', owner: foe, card: c })),
          { type: 'hero', side: foe }];
}
function checkEnd() {
  if (G.winner) return;
  if (G.foe.life <= 0) endGame('you');
  else if (G.you.life <= 0) endGame('foe');
}
function endGame(winner) {
  if (G.winner) return;
  G.winner = winner; G.screen = 'over'; G.busy = false;
  if (winner === 'you') { sfx.win(); log('sys', 'Sella bows. The ninth tide is yours.'); }
  else { sfx.loss(); log('sys', 'The lanterns dim. Sella keeps the tide.'); }
  announce(winner === 'you' ? 'Victory. You win the duel.' : 'Defeat. Warden Sella wins.');
  render();
}
function stars() {
  if (G.winner !== 'you') return 0;
  let s = 1;
  if (G.you.life >= 10) s += 1;
  if (G.round <= 9) s += 1;
  return s;
}

// ---------------------------------------------------------------- the Warden (AI)
// She reads your open hand too: she holds removal for your biggest threat, trades up when she
// can, hides behind Guards, and goes for the throat when lethal is on the table.
function aiTakeTurn(done) {
  const me = G.foe, foe = G.you;
  const steps = [];
  // 1) Cast spells with judgement, then play creatures (biggest affordable first, keep a curve).
  let guard = 0;
  while (guard++ < 12 && !G.winner) {
    const playable = me.hand.filter((c) => canPlay(me, c));
    if (!playable.length) break;
    const move = aiChoosePlay(me, foe, playable);
    if (!move) break;
    const cardUid = move.card.uid;
    const tUid = move.target && move.target.type === 'creature' ? move.target.card.uid : null;
    const tHero = move.target && move.target.type === 'hero';
    steps.push(() => {
      const card = me.hand.find((c) => c.uid === cardUid);
      if (!card || G.winner) return;
      let target = null;
      if (tHero) target = { type: 'hero', side: foe };
      else if (tUid !== null) {
        const mine = me.board.find((c) => c.uid === tUid);
        const theirs = foe.board.find((c) => c.uid === tUid);
        if (mine) target = { type: 'creature', owner: me, card: mine };
        else if (theirs) target = { type: 'creature', owner: foe, card: theirs };
        else return;
      }
      playCard(me, card, target); render();
    });
    // apply virtually so the next choice sees the new board/tide — replayed for real in steps.
    applyVirtual(me, move);
  }
  // 2) Attacks, decided on the virtual board, then replayed step by step.
  guard = 0;
  while (guard++ < 8 && !G.winner) {
    const ready = me.board.filter((c) => c.ready && c.atk > 0);
    if (!ready.length) break;
    const atk = aiChooseAttack(me, foe, ready);
    if (!atk) break;
    const aUid = atk.attacker.uid;
    const tUid = atk.target.type === 'creature' ? atk.target.card.uid : null;
    steps.push(() => {
      const a = me.board.find((c) => c.uid === aUid);
      if (!a || G.winner) return;
      const t = tUid === null ? { type: 'hero', side: foe }
        : (() => { const c = foe.board.find((x) => x.uid === tUid); return c ? { type: 'creature', owner: foe, card: c } : null; })();
      if (t) { attack(me, a, t); render(); }
    });
    applyVirtualAttack(me, foe, atk);
  }
  // Undo the virtual state by rebuilding from the pre-turn snapshot, then replay with pauses.
  restoreSnapshot();
  let i = 0;
  const next = () => {
    if (G.winner) { done(); return; }
    if (i >= steps.length) { done(); return; }
    steps[i++]();
    setTimeout(next, SHOT ? 0 : 620);
  };
  setTimeout(next, SHOT ? 0 : 520);
}
// Virtual planning: snapshot, mutate freely, restore, replay the chosen moves for real.
let snapshot = null;
function takeSnapshot() {
  const pack = (s) => ({ life: s.life, tide: s.tide, tideMax: s.tideMax, fatigue: s.fatigue,
    hand: s.hand.map((c) => c.uid), board: s.board.map((c) => ({ uid: c.uid, atk: c.atk, hp: c.hp, ready: c.ready })),
    deck: s.deck.map((c) => c.uid) });
  snapshot = { you: pack(G.you), foe: pack(G.foe), stats: { ...G.stats }, log: [...G.log], winner: G.winner, screen: G.screen };
  snapshot.cards = new Map();
  for (const s of [G.you, G.foe]) for (const c of [...s.hand, ...s.board, ...s.deck])
    snapshot.cards.set(c.uid, { ...c, kw: [...c.kw] });
}
function restoreSnapshot() {
  if (!snapshot) return;
  const unpack = (s, p) => {
    s.life = p.life; s.tide = p.tide; s.tideMax = p.tideMax; s.fatigue = p.fatigue;
    const get = (u) => { const c = snapshot.cards.get(u); return { ...c, kw: [...c.kw] }; };
    s.hand = p.hand.map(get); s.deck = p.deck.map(get);
    s.board = p.board.map((b) => { const c = get(b.uid); c.atk = b.atk; c.hp = b.hp; c.ready = b.ready; return c; });
  };
  unpack(G.you, snapshot.you); unpack(G.foe, snapshot.foe);
  G.stats = { ...snapshot.stats }; G.winner = snapshot.winner; G.screen = snapshot.screen;
  G.log = snapshot.log;
  snapshot = null;
}
function applyVirtual(me, move) { playCard(me, move.card, move.target); }
function applyVirtualAttack(me, foe, atk) { attack(me, atk.attacker, atk.target); }

function aiChoosePlay(me, foe, playable) {
  const storm = G.difficulty === 'storm';
  // Removal: bolt/frost the scariest enemy creature when it is worth it; bolt face for lethal.
  for (const card of playable) {
    if (card.effect === 'bolt3' && foe.life <= 3) return { card, target: { type: 'hero', side: foe } };
    if (card.effect === 'bolt3' || card.effect === 'frost') {
      const dmg = card.effect === 'bolt3' ? 3 : 4;
      const threat = [...foe.board].sort((a, b) => (b.atk + b.hp) - (a.atk + a.hp))[0];
      if (threat && threat.hp <= dmg && threat.atk >= 3)
        return { card, target: { type: 'creature', owner: foe, card: threat } };
      if (card.effect === 'frost') continue; // hold frost for a worthy target
    }
    if (card.effect === 'wave' && foe.board.length >= 2 &&
        foe.board.filter((c) => c.hp <= 2).length >= 2) return { card, target: null };
    if (card.effect === 'feast' && me.life <= me.maxLife - 5) return { card, target: null };
    if (card.effect === 'gust' && me.hand.length <= 5) return { card, target: null };
    if (card.effect === 'forge') {
      const best = [...me.board].sort((a, b) => b.hp - a.hp)[0];
      if (best && (best.kw.includes('guard') || best.kw.includes('leech')))
        return { card, target: { type: 'creature', owner: me, card: best } };
    }
  }
  // Creatures: prefer using the tide fully; Guard first when behind, Swift when it threatens lethal.
  const creatures = playable.filter((c) => c.kind === 'creature');
  if (!creatures.length) {
    // A spell with no good moment: cast feast/gust anyway rather than waste the tide.
    const spare = playable.find((c) => c.effect === 'feast' || c.effect === 'gust');
    return spare ? { card: spare, target: null } : null;
  }
  const behind = foe.board.reduce((s, c) => s + c.atk, 0) > me.board.reduce((s, c) => s + c.atk, 0) + 2;
  const score = (c) => c.cost * 2 + c.atk + c.hp * 0.7
    + (behind && c.kw.includes('guard') ? 5 : 0)
    + (c.kw.includes('swift') && foe.life <= c.atk + me.board.filter((x) => x.ready).reduce((s, x) => s + x.atk, 0) ? 6 : 0)
    + (storm ? c.atk * 0.3 : 0);
  creatures.sort((a, b) => score(b) - score(a));
  // Don't flood the board into an open-hand Ninth Wave the player is visibly holding.
  const waveSeen = foe.hand.some((c) => c.effect === 'wave');
  if (waveSeen && me.board.length >= 3 && creatures[0].hp <= 2 && me.tide > creatures[0].cost) return null;
  return { card: creatures[0], target: null };
}
function aiChooseAttack(me, foe, ready) {
  const targets = legalAttackTargets(me);
  const face = targets.find((t) => t.type === 'hero');
  const totalReady = ready.reduce((s, c) => s + c.atk, 0);
  // Lethal: everything goes face (Guards already filtered out of `targets`).
  if (face && totalReady >= foe.life) return { attacker: ready[0], target: face };
  // Favourable trades: kill something bigger than the attacker, or kill for free.
  let best = null;
  for (const a of ready) for (const t of targets) {
    if (t.type !== 'creature') continue;
    const d = t.card;
    let value = -Infinity;
    if (a.atk >= d.hp && d.atk < a.hp) value = 10 + d.atk + d.hp;          // free kill
    else if (a.atk >= d.hp && d.atk >= a.hp && d.atk + d.hp > a.atk + a.hp + 1) value = 6 + d.atk; // trade up
    else if (d.kw.includes('guard')) value = 3 + Math.min(a.atk, d.hp);    // chip the Guard
    if (value > (best ? best.value : -Infinity)) best = { attacker: a, target: t, value };
  }
  if (best && best.value >= 6) return best;
  if (face) {
    // Race when ahead on board or the foe is low; otherwise clear the scariest creature.
    const myPower = me.board.reduce((s, c) => s + c.atk, 0);
    const foePower = foe.board.reduce((s, c) => s + c.atk, 0);
    if (foe.life <= 14 || myPower >= foePower - 2) return { attacker: ready[0], target: face };
    const threat = [...foe.board].sort((a, b) => b.atk - a.atk)[0];
    if (threat) {
      const a = ready.find((c) => c.atk >= threat.hp) || ready[0];
      return { attacker: a, target: { type: 'creature', owner: foe, card: threat } };
    }
    return { attacker: ready[0], target: face };
  }
  return best; // only Guards to hit
}

// ---------------------------------------------------------------- rendering
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
function floatOver(id, text, heal) {
  if (snapshot || SHOT) return; // AI planning mutates a virtual board; don't float its numbers
  const el = document.getElementById(id);
  if (!el) return;
  const r = el.getBoundingClientRect();
  const f = document.createElement('div');
  f.className = 'floater' + (heal ? ' heal' : '');
  f.textContent = text;
  f.style.left = (r.left + r.width / 2 - 20) + 'px';
  f.style.top = (r.top + 6) + 'px';
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 1100);
}
function cardHTML(card, opts = {}) {
  const suit = SUITS[card.suit];
  const classes = ['card'];
  if (opts.small) classes.push('small');
  if (opts.board) classes.push('board-card');
  if (card.kind === 'spell') classes.push('spell');
  if (opts.playable) classes.push('playable');
  if (opts.unaffordable) classes.push('unaffordable');
  if (opts.selected) classes.push('selected');
  if (opts.ready) classes.push('ready');
  if (opts.targetable) classes.push('targetable');
  if (opts.tired) classes.push('tired');
  if (G.lastDrawn.has(card.uid)) classes.push('deal');
  const badge = card.kw.includes('guard') ? '<div class="badge">GUARD</div>'
    : card.kw.includes('swift') && opts.board ? '<div class="badge swift">SWIFT</div>' : '';
  const stats = card.kind === 'creature'
    ? `<div class="stats"><div class="atk" title="Attack">${card.atk}</div>
         <div class="kind">${SUITS[card.suit].glyph}</div>
         <div class="hp${card.hp < card.maxHp ? ' hurt' : ''}" title="Health">${card.hp}</div></div>`
    : `<div class="stats"><div class="kind">✦ spell · ${card.suit} ✦</div></div>`;
  const kwText = ''; // keyword wording already leads each card's text
  return `<div class="${classes.join(' ')}" id="card-${card.uid}" data-uid="${card.uid}" data-zone="${opts.zone || ''}"
      style="--suit:${suit.color};--art1:${suit.art[0]};--art2:${suit.art[1]}${opts.tilt ? `;--tilt:${opts.tilt}deg` : ''}"
      role="button" aria-label="${esc(card.name)}, cost ${card.cost}${card.kind === 'creature' ? `, attack ${card.atk}, health ${card.hp}` : ''}. ${esc(card.text)}">
    <div class="cost"><span>${card.cost}</span></div>
    <div class="suit">${suit.glyph}</div>${badge}
    <div class="cname">${esc(card.name)}</div>
    <div class="art">${card.icon}</div>
    <div class="text">${kwText} ${esc(card.text)}</div>
    ${stats}</div>`;
}
function heroHTML(side, key) {
  const pips = Array.from({ length: 8 }, (_, i) =>
    `<span class="pip${i < side.tide ? ' full' : ''}"></span>`).join('');
  const pct = Math.max(0, Math.min(100, (side.life / side.maxLife) * 100));
  const targetable = key === 'foe' && G.turn === 'you' && !G.busy && G.screen === 'table' &&
    ((G.selectedBoard && legalAttackTargets(G.you).some((t) => t.type === 'hero')) ||
     (G.selectedHand && (() => { const c = G.you.hand.find((x) => x.uid === G.selectedHand);
        return c && targetNeed(c) === 'any'; })()));
  return `<div class="hero ${key}${targetable ? ' targetable' : ''}" id="hero-${key}" data-hero="${key}">
    <div class="face">${side.face}</div>
    <div class="name">${esc(side.name)}</div>
    <div class="role">${esc(side.role)}</div>
    <div class="life-row"><div class="life">♥ ${side.life}<small>/${side.maxLife}</small></div>
      <div class="life-bar"><i style="width:${pct}%"></i></div></div>
    <div class="tide-row"><span class="tide-label">Tide ${side.tide}/${side.tideMax}</span>${pips}</div>
    <div class="deckline">🂠 Deck ${side.deck.length} · Hand ${side.hand.length} · Board ${side.board.length}/5</div>
  </div>`;
}
function targeting() {
  // What is the player currently aiming at, if anything?
  if (G.turn !== 'you' || G.busy || G.screen !== 'table') return null;
  if (G.selectedBoard) {
    const a = G.you.board.find((c) => c.uid === G.selectedBoard);
    if (a) return { kind: 'attack', attacker: a, targets: legalAttackTargets(G.you) };
  }
  if (G.selectedHand) {
    const c = G.you.hand.find((x) => x.uid === G.selectedHand);
    if (c && targetNeed(c) !== 'none') return { kind: 'spell', card: c, need: targetNeed(c) };
  }
  return null;
}
function isTargetableCreature(ownerKey, card) {
  const t = targeting();
  if (!t) return false;
  if (t.kind === 'attack') return t.targets.some((x) => x.type === 'creature' && x.card.uid === card.uid);
  if (t.need === 'any' || t.need === 'creature') return true;
  if (t.need === 'friendly') return ownerKey === 'you';
  return false;
}
function boardHTML(side, key) {
  if (!side.board.length)
    return `<div class="empty-note">${key === 'you' ? 'Your side of the table is empty — play a creature.' : "Sella's side is empty. Strike while the tide is low."}</div>`;
  return side.board.map((c) => cardHTML(c, { board: true, zone: key + '-board',
    ready: key === 'you' && G.turn === 'you' && !G.busy && c.ready && c.atk > 0,
    tired: key === 'you' && !c.ready,
    selected: G.selectedBoard === c.uid,
    targetable: isTargetableCreature(key, c) })).join('');
}
function handHTML(side, key) {
  if (!side.hand.length) return '<div class="empty-note">No cards in hand.</div>';
  return side.hand.map((c) => {
    if (key === 'foe') return cardHTML(c, { small: true, zone: 'foe-hand',
      unaffordable: c.cost > side.tide && G.turn === 'foe' });
    const playable = G.turn === 'you' && !G.busy && canPlay(side, c);
    return cardHTML(c, { zone: 'you-hand', playable,
      unaffordable: !canPlay(side, c), selected: G.selectedHand === c.uid });
  }).join('');
}
function tableHTML() {
  const t = targeting();
  const banner = G.winner ? (G.winner === 'you' ? '🏆 Victory!' : '🌊 Defeat')
    : G.turn === 'you'
      ? (t ? (t.kind === 'attack' ? `Choose a target for ${esc(t.attacker.name)}` : `Choose a target for ${esc(t.card.name)}`)
           : `☀ Your turn · Round ${G.round}`)
      : '🌙 Warden Sella is thinking…';
  return `<div class="table">
    <div class="rail">
      ${heroHTML(G.foe, 'foe')}
      <div class="log"><h3>Harbour Log</h3>${G.log.map((e) => `<p class="${e.who}">${esc(e.text)}</p>`).join('')}</div>
      ${heroHTML(G.you, 'you')}
    </div>
    <div class="felt">
      <div class="zone-label">Sella's hand — lit by lanterns <span class="count">${G.foe.hand.length} cards · you can see them all</span></div>
      <div class="hand foe">${handHTML(G.foe, 'foe')}</div>
      <div class="board foe">${boardHTML(G.foe, 'foe')}</div>
      <div class="midbar">
        <button class="icon-btn" id="btn-help">? Help (H)</button>
        <div class="turn-banner${G.turn === 'foe' && !G.winner ? ' foe' : ''}">${banner}</div>
        <button class="end-btn" id="btn-end" ${G.turn !== 'you' || G.busy || G.winner ? 'disabled' : ''}>End Turn ⏎</button>
        <button class="icon-btn" id="btn-mute">${muted ? '🔇 Sound off' : '🔊 Sound on'} (M)</button>
      </div>
      <div class="board you">${boardHTML(G.you, 'you')}</div>
      <div class="zone-label">Your hand <span class="count">click a glowing card to play · keys 1–7 · E ends turn</span></div>
      <div class="hand you">${handHTML(G.you, 'you')}</div>
    </div>
  </div>${G.help ? helpHTML() : ''}${G.screen === 'over' ? overHTML() : ''}`;
}
function helpHTML() {
  return `<div class="overlay"><div class="panel"><h2>How the duel works</h2>
  <ul class="rules">
    <li><b>Open hands.</b> The lanterns light both hands — you see every card Sella holds, and she sees yours. No bluffing: out-read her.</li>
    <li><b>Tide</b> is your energy. It grows by 1 each round (max 8) and refills. The blue drop on a card is its cost.</li>
    <li><b>Play</b> creatures (max 5 on your side) and spells by clicking a glowing card, or pressing <b>1–7</b>. Targeted spells then ask you to click a target.</li>
    <li><b>Attack</b> by clicking one of your ready creatures (green glow), then an enemy creature or Sella herself. Creatures fight back with their attack.</li>
    <li><b>Guard</b> must be attacked first. <b>Swift</b> attacks the turn it arrives; others wait a round. <b>Leech</b> heals its hero. <b>Spark / Mend / Draw</b> trigger when played.</li>
    <li>First hero to <b>0 life</b> loses. An empty deck bites: fatigue grows each draw.</li>
    <li>Keys: <b>E</b> or <b>Space</b> end turn · <b>Esc</b> cancel · <b>H</b> help · <b>M</b> mute · <b>R</b> rematch.</li>
  </ul>
  <div class="menu"><button class="big-btn" id="btn-close-help">Back to the table</button></div></div></div>`;
}
function overHTML() {
  const win = G.winner === 'you';
  const s = G.stats;
  return `<div class="overlay"><div class="panel ${win ? 'win' : 'loss'}">
    <p class="kicker">${win ? 'The ninth tide turns for you' : 'The lanterns go dark'}</p>
    <h2>${win ? '🏆 Victory!' : '🌊 Defeat'}</h2>
    ${win ? `<div class="stars">${'★'.repeat(stars())}${'☆'.repeat(3 - stars())}</div>` : ''}
    <p>${win
      ? `Warden Sella bows across the table. “You read every card I held — and still beat me.” The harbour lanterns are yours, Keeper.`
      : `Sella gathers the cards with a small, kind smile. “The tide always comes back, Keeper. So should you.”`}</p>
    <div class="score-grid">
      <div class="score-box"><div class="v">${G.round}</div><div class="k">Rounds</div></div>
      <div class="score-box"><div class="v">${s.dealt}</div><div class="k">Damage dealt</div></div>
      <div class="score-box"><div class="v">${s.slain}</div><div class="k">Creatures swept</div></div>
      <div class="score-box"><div class="v">${Math.max(0, G.you.life)} ♥</div><div class="k">Your life left</div></div>
      <div class="score-box"><div class="v">${Math.max(0, G.foe.life)} ♥</div><div class="k">Sella's life left</div></div>
    </div>
    <div class="menu">
      <button class="big-btn" id="btn-rematch">↻ Rematch (R)</button>
      <button class="ghost-btn" id="btn-title">Title screen</button>
    </div></div></div>`;
}
function titleHTML() {
  const showcase = ['dragon', 'whale', 'phoenix', 'heron'].map((id, i) =>
    cardHTML(makeCard(id), { tilt: [-5, -2, 2, 5][i] })).join('');
  return `<div class="screen">
    <p class="kicker">An open-hand card duel</p>
    <h1 class="title">Lanterns of<br>the <span class="tide">Ninth Tide</span></h1>
    <p class="tagline">The harbour lanterns light <b>both</b> hands — yours and Warden Sella's.
      No hidden cards, no bluffing. Spend your Tide, trade creatures, break her Guards,
      and read the table better than she does.</p>
    <div class="title-cards">${showcase}</div>
    <div class="menu">
      <button class="big-btn" id="btn-start">🏮 Begin the Duel (Enter)</button>
      <button class="ghost-btn${G.difficulty === 'calm' ? ' on' : ''}" id="btn-calm">☀ Calm Tide</button>
      <button class="ghost-btn${G.difficulty === 'storm' ? ' on' : ''}" id="btn-storm">✦ Storm Tide</button>
      <button class="ghost-btn" id="btn-help">? How to play (H)</button>
    </div>
    <p class="hint">Mouse or keys <b>1–7</b> play cards · click a ready creature, then its target ·
      <b>E</b> end turn · <b>M</b> mute. First hero to 0 life loses.</p>
  </div>${G.help ? helpHTML() : ''}`;
}
function render() {
  app.innerHTML = G.screen === 'title' ? titleHTML() : tableHTML();
  G.lastDrawn.clear();
  bind();
}

// ---------------------------------------------------------------- interaction
function endYourTurn() {
  if (G.turn !== 'you' || G.busy || G.winner) return;
  G.busy = true; G.selectedHand = null; G.selectedBoard = null;
  sfx.turn();
  beginTurn('foe');
  render();
  takeSnapshot();
  aiTakeTurn(() => {
    G.busy = false;
    if (!G.winner) { beginTurn('you'); sfx.turn(); }
    render();
  });
}
function clickHandCard(card) {
  if (G.turn !== 'you' || G.busy || G.winner) return;
  if (!canPlay(G.you, card)) {
    sfx.deny();
    announce(card.cost > G.you.tide ? `Not enough Tide for ${card.name}.`
      : card.kind === 'creature' ? 'Your side of the table is full (5).'
      : `${card.name} has no valid target.`);
    const el = document.getElementById('card-' + card.uid);
    if (el) { el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 340); }
    return;
  }
  if (targetNeed(card) === 'none') {
    G.selectedHand = null; G.selectedBoard = null;
    playCard(G.you, card, null);
    render();
  } else {
    G.selectedHand = G.selectedHand === card.uid ? null : card.uid;
    G.selectedBoard = null;
    announce(`Choose a target for ${card.name}, or press Esc.`);
    render();
  }
}
function clickCreature(ownerKey, card) {
  if (G.turn !== 'you' || G.busy || G.winner) return;
  const t = targeting();
  if (t && isTargetableCreature(ownerKey, card)) {
    const owner = sideOf(ownerKey);
    if (t.kind === 'attack') { const a = t.attacker; G.selectedBoard = null; attack(G.you, a, { type: 'creature', owner, card }); }
    else { const c = t.card; G.selectedHand = null; playCard(G.you, c, { type: 'creature', owner, card }); }
    render();
    return;
  }
  if (ownerKey === 'you' && card.ready && card.atk > 0) {
    G.selectedBoard = G.selectedBoard === card.uid ? null : card.uid;
    G.selectedHand = null;
    const guards = guardsOf(G.foe);
    announce(guards.length ? `${card.name} must attack a Guard first.` : `Choose a target for ${card.name}.`);
    render();
  } else if (ownerKey === 'you') {
    sfx.deny();
    announce(card.justPlayed ? `${card.name} arrived this round and must wait (Swift creatures may attack at once).`
      : `${card.name} has already attacked this round.`);
  }
}
function clickHero(key) {
  if (G.turn !== 'you' || G.busy || G.winner) return;
  const t = targeting();
  if (!t) return;
  if (t.kind === 'attack' && key === 'foe' &&
      t.targets.some((x) => x.type === 'hero')) {
    const a = t.attacker; G.selectedBoard = null;
    attack(G.you, a, { type: 'hero', side: G.foe }); render();
  } else if (t.kind === 'spell' && t.need === 'any') {
    const c = t.card; G.selectedHand = null;
    playCard(G.you, c, { type: 'hero', side: sideOf(key) }); render();
  }
}
function bind() {
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
  on('btn-start', () => startGame());
  on('btn-calm', () => { G.difficulty = 'calm'; render(); });
  on('btn-storm', () => { G.difficulty = 'storm'; render(); });
  on('btn-help', () => { G.help = true; render(); });
  on('btn-close-help', () => { G.help = false; render(); });
  on('btn-end', endYourTurn);
  on('btn-mute', () => { muted = !muted; render(); });
  on('btn-rematch', () => startGame());
  on('btn-title', () => { G.screen = 'title'; G.winner = null; render(); });
  for (const el of app.querySelectorAll('.card')) {
    el.addEventListener('click', () => {
      const uidN = +el.dataset.uid, zone = el.dataset.zone;
      if (zone === 'you-hand') { const c = G.you.hand.find((x) => x.uid === uidN); if (c) clickHandCard(c); }
      else if (zone === 'you-board') { const c = G.you.board.find((x) => x.uid === uidN); if (c) clickCreature('you', c); }
      else if (zone === 'foe-board') { const c = G.foe.board.find((x) => x.uid === uidN); if (c) clickCreature('foe', c); }
    });
  }
  for (const el of app.querySelectorAll('.hero'))
    el.addEventListener('click', () => clickHero(el.dataset.hero));
}
document.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'm') { muted = !muted; render(); return; }
  if (k === 'h') { G.help = !G.help; render(); return; }
  if (G.help) { if (k === 'escape' || k === 'enter') { G.help = false; render(); } return; }
  if (G.screen === 'title') { if (k === 'enter' || k === ' ') { e.preventDefault(); startGame(); } return; }
  if (G.screen === 'over') { if (k === 'r' || k === 'enter') startGame(); return; }
  if (k === 'escape') { G.selectedHand = null; G.selectedBoard = null; render(); return; }
  if (k === 'e' || k === ' ') { e.preventDefault(); endYourTurn(); return; }
  const n = parseInt(k, 10);
  if (n >= 1 && n <= 7 && G.you && G.you.hand[n - 1]) clickHandCard(G.you.hand[n - 1]);
});

// ---------------------------------------------------------------- screenshot scenes
// ?shot=title|table|win|loss stages a real, rich state through the same rules/rendering.
function stageShot(name) {
  muted = false; // no sound plays in a still; show the normal sound-on state
  if (name === 'title') { G.screen = 'title'; render(); return; }
  startGame(20261218);
  // Build a mid-game table by hand: round 5, creatures traded, both hands full of choices.
  const put = (side, id, hpDelta = 0, ready = true) => {
    const c = makeCard(id); c.hp += hpDelta; c.ready = ready; c.justPlayed = !ready;
    side.board.push(c); return c;
  };
  const hold = (side, ids) => { side.hand = ids.map(makeCard); };
  G.round = 5; G.stats.rounds = 5;
  G.you.life = 17; G.foe.life = 14;
  G.you.tideMax = 5; G.you.tide = 5; G.foe.tideMax = 5; G.foe.tide = 2;
  G.you.deck = G.you.deck.slice(0, 16); G.foe.deck = G.foe.deck.slice(0, 15);
  put(G.foe, 'stag', -2); put(G.foe, 'eel'); put(G.foe, 'gull', 0, false);
  put(G.you, 'turtle', -1); put(G.you, 'boar'); put(G.you, 'owl');
  hold(G.foe, ['phoenix', 'wave', 'fox', 'bolt', 'whale']);
  hold(G.you, ['salam', 'heron', 'bolt', 'feast', 'shark']);
  G.log = [];
  log('foe', 'Sella plays Thorn Stag (3/7).');
  log('you', 'You play Bramble Boar (4/4).');
  log('you', 'Lantern Crab strikes Sella for 2.');
  log('sys', 'Round 5 — your tide rises to 5.');
  G.turn = 'you'; G.busy = false; G.screen = 'table';
  if (name === 'win' || name === 'loss') {
    G.stats = { dealt: name === 'win' ? 26 : 15, taken: name === 'win' ? 9 : 26, played: 14, slain: name === 'win' ? 7 : 4, rounds: 9 };
    G.round = 9;
    if (name === 'win') { G.you.life = 15; G.foe.life = 0; G.winner = 'you'; }
    else { G.you.life = 0; G.foe.life = 9; G.winner = 'foe'; }
    G.screen = 'over';
  }
  render();
}
if (SHOT) stageShot(SHOT); else render();
