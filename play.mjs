// server/local.ts
import { createServer } from "node:http";
import { readFile, readdir } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// shared.ts
var doctors = [
  {
    name: "Dr. Fuse",
    full: "Dr. Otto Fuse",
    field: "Experimental medicine",
    line: "Hold this. If it gets warm, let go."
  },
  {
    name: "Dr. Vex",
    full: "Dr. Vera Vex",
    field: "Patient relations",
    line: "I read your chart. You left out the good part."
  },
  {
    name: "Dr. Jinx",
    full: "Dr. Julian Jinx",
    field: "Anesthesiology",
    line: "Count backward from ten. I want to see if you can."
  },
  { name: "Dr. Oops", full: "Dr. Oscar Oops", field: "General surgery", line: "Has anybody seen my watch?" },
  {
    name: "Dr. Hex",
    full: "Dr. Hattie Hex",
    field: "Second opinions",
    line: "You\u2019re right. The first doctor was an idiot, too."
  },
  {
    name: "Dr. Bones",
    full: "Dr. Beau Bones",
    field: "Orthopedics",
    line: "Relax. You\u2019ve got another one on the other side."
  },
  {
    name: "Dr. Grim",
    full: "Dr. Mortimer Grim",
    field: "Discharge planning",
    line: "Go ahead and cancel that follow-up."
  },
  {
    name: "Dr. Snakes",
    full: "Dr. Cleo Snakes",
    field: "Ophthalmology",
    line: "Look me in the eyes. No, these two."
  },
  {
    name: "Dr. Acula",
    full: "Dr. Vesper Acula",
    field: "Hematology",
    line: "Your blood work was exquisite."
  },
  {
    name: "Dr. Plague",
    full: "Dr. Basil Plague",
    field: "Infectious disease",
    line: "Good news. They\u2019re naming it after you."
  },
  {
    name: "Dr. Spin",
    full: "Dr. Miles Spin",
    field: "Preowned organs",
    line: "One previous owner. Never smoked. Mostly highway miles."
  }
];
var roster = [6, 7, 8, 9, 10, 0, 1, 2, 3, 4, 5];
var validDoctor = (i) => Number.isInteger(i) && i >= 0 && i < doctors.length;

// cards/symptoms.json
import { readFileSync } from "node:fs";
var symptoms_default = JSON.parse(readFileSync(new URL("./cards/symptoms.json", import.meta.url), "utf8"));

// cards/causes.json
import { readFileSync as readFileSync2 } from "node:fs";
var causes_default = JSON.parse(readFileSync2(new URL("./cards/causes.json", import.meta.url), "utf8"));

// cards/treatments.json
import { readFileSync as readFileSync3 } from "node:fs";
var treatments_default = JSON.parse(readFileSync3(new URL("./cards/treatments.json", import.meta.url), "utf8"));

// cards/christmas.json
import { readFileSync as readFileSync4 } from "node:fs";
var christmas_default = JSON.parse(readFileSync4(new URL("./cards/christmas.json", import.meta.url), "utf8"));

// cards/prescriptions.json
import { readFileSync as readFileSync5 } from "node:fs";
var prescriptions_default = JSON.parse(readFileSync5(new URL("./cards/prescriptions.json", import.meta.url), "utf8"));

// server/prescription.ts
function cleanPrescription(input) {
  return input.normalize("NFC").replace(/\s+/gu, " ").trim();
}
function prescriptionError(text, limit, family) {
  if (!text || !/[^\p{C}\p{Z}\p{M}]/u.test(text)) return "Write a prescription first.";
  if (Array.from(text).length > limit) return "Keep it to " + limit + " characters.";
  if (/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(text)) return "Please use plain text.";
  if (family && /\b(fuck\w*|shit\w*|bullshit|asshole|bitch\w*|cunt\w*|dick\w*|cock\w*|porn\w*|sex\w*|pussy|motherfuck\w*)\b/i.test(
    text.normalize("NFKC")
  ))
    return "Keep it family friendly. Try different wording.";
  return "";
}

// packs.ts
var catalog = [
  { id: "default-18", group: "Default", rating: "18+" },
  { id: "default-10", group: "Default", rating: "10+" },
  { id: "christmas-18", group: "Christmas", rating: "18+" },
  { id: "christmas-10", group: "Christmas", rating: "10+" }
];
function allowedPacks(mode) {
  return catalog.filter((pack) => pack.rating === "10+" || mode === "18+");
}
function defaultPack(mode) {
  return mode === "18+" ? "default-18" : "default-10";
}
function selectedPacks(mode, input) {
  if (!Array.isArray(input)) return [defaultPack(mode)];
  return allowedPacks(mode).filter((p) => input.includes(p.id)).map((p) => p.id);
}
function effectivePacks(mode, input) {
  const chosen = selectedPacks(mode, input);
  return chosen.length ? chosen : [defaultPack(mode)];
}

// server/rules.ts
var sources = { Default: { symptoms: symptoms_default, causes: causes_default, treatments: treatments_default }, Christmas: christmas_default };
var banks = /* @__PURE__ */ new Map();
var index = /* @__PURE__ */ new Map();
for (const { id } of catalog) {
  banks.set(id, { symptoms: [], causes: [], treatments: [] });
}
for (const [group, source] of Object.entries(sources)) {
  for (const kind of ["symptoms", "causes", "treatments"]) {
    for (const card2 of source[kind]) {
      const pack = catalog.find((p) => p.group === group && p.rating === card2.rating);
      if (!pack || !/^[sct][FU]\d+$/.test(card2.id) || card2.id[0] !== kind[0] || index.has(card2.id) || card2.rating !== (card2.id[1] === "F" ? "10+" : "18+") || !/^[a-z]+$/.test(card2.topic) || !card2.text.trim() || Array.from(card2.text).length > 96) throw Error("Invalid card " + card2.id);
      const entry = { ...card2, rating: pack.rating, pack: pack.id };
      index.set(card2.id, entry);
      banks.get(pack.id)[kind].push(entry);
    }
  }
}
for (const t of index.values()) {
  if (t.replyTo) {
    const c = index.get(t.replyTo);
    if (!t.id.startsWith("t") || !c?.id.startsWith("c") || c.pack !== t.pack || c.topic !== t.topic) throw Error("Invalid reply " + t.id);
  }
}
var canonical = (topic) => topic === "ear" ? "ears" : topic;
function compatible(s, c) {
  return s.rating === c.rating && (c.topic === "any" || s.topic === "any" || canonical(c.topic) === canonical(s.topic));
}
for (const [id, bank] of banks) {
  if (!bank.symptoms.length || bank.treatments.length < 220) throw Error("Incomplete pack " + id);
  for (const s of bank.symptoms) {
    if (bank.causes.filter((c) => compatible(s, c)).length < 3)
      throw Error("Insufficient causes for " + s.id + " in " + id);
  }
}
function poolFor(r, kind) {
  return effectivePacks(r.mode, r.packs).flatMap((id) => banks.get(id)[kind]);
}
if (![prescriptions_default.writeInPercent, prescriptions_default.swapMatchPercent, prescriptions_default.maxCharacters, prescriptions_default.cooldownRounds].every(
  (n) => Number.isInteger(n) && n >= 0
) || prescriptions_default.writeInPercent + prescriptions_default.swapMatchPercent > 100 || prescriptions_default.maxCharacters < 1 || prescriptions_default.maxCharacters > 90)
  throw Error("Invalid prescription rules");
for (const rating of ["10+", "18+"]) {
  if (prescriptions_default.templates.filter((t) => t.rating === rating && t.kind === "writeIn" && t.text.trim()).length !== 1)
    throw Error("Missing prescription template for " + rating);
}
var RuleError = class extends Error {
};
function assert(ok, msg = "That\u2019s not your move.") {
  if (!ok) throw new RuleError(msg);
}
var random = (n) => Math.floor(Math.random() * n);
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
var pick = (a) => a[random(a.length)];
function newPlayer(r, name, avatar, key, bot = false) {
  assert(r.players.length < 6, "All six seats are taken. Join as a watcher.");
  let seat = 0;
  while (r.players.some((p2) => p2.seat === seat)) seat++;
  const p = { seat, name, avatar, score: 0, bot, key, hand: [], seen: Date.now() };
  r.players.push(p);
  r.players.sort((a, b) => a.seat - b.seat);
  return p;
}
function addBot(r) {
  const free = roster.filter((i) => r.players.every((p) => p.avatar !== i));
  const a = r.sim ? free[0] : pick(free);
  let name = doctors[a].name;
  let suffix = 1;
  while (r.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) name = "Bot " + suffix++;
  newPlayer(r, name, a, "", true);
}
function identity(c) {
  const name = typeof c.name === "string" ? c.name.trim().replace(/\s+/g, " ") : "";
  assert(
    name && name.length <= 16 && !/[<>\x00-\x1F]/.test(name),
    "Enter a display name of 1 to 16 characters."
  );
  assert(validDoctor(c.avatar), "Choose a doctor.");
  return { name, avatar: c.avatar };
}
function create(c, code, key) {
  assert(c.mode === "10+" || c.mode === "18+", "Choose a card rating.");
  assert([3, 5, 7].includes(c.target), "Pick a winning score.");
  const { name, avatar } = identity(c);
  const r = {
    code,
    revision: 0,
    mode: c.mode,
    packs: effectivePacks(c.mode, c.packs),
    target: c.target,
    phase: "lobby",
    round: 0,
    players: [],
    host: 0,
    judge: 0,
    spectators: [],
    decks: {},
    format: 3,
    played: [],
    cause: "",
    options: [],
    symptom: "",
    plays: [],
    history: [],
    anim: [],
    counter: 0,
    due: 0,
    sim: null
  };
  newPlayer(r, name, avatar, key);
  if (c.op === "simulate") {
    r.sim = { key, view: 0, auto: true };
    while (r.players.length < 6) addBot(r);
    start(r);
  }
  return r;
}
function join(r, c, key) {
  assert(!r.sim, "Simulation rooms are private.");
  assert(r.mode === "10+" || c.ack, "ADULT");
  const { name, avatar } = identity(c);
  if (c.op === "watch") {
    r.spectators = r.spectators.filter((s) => Date.now() - s.seen < 12e4);
    assert(r.spectators.length < 80, "Watch room full.");
    r.spectators.push({ key, seen: Date.now() });
  } else {
    assert(r.phase === "lobby", "Game in progress. Join as a watcher.");
    assert(
      !r.players.some((p) => p.name.toLowerCase() === name.toLowerCase()),
      "That name is already on the roster."
    );
    newPlayer(r, name, avatar, key);
  }
}
function who(r, key) {
  assert(key, "SESSION");
  if (r.sim) {
    assert(key === r.sim.key, "SESSION");
    return r.players.find((p2) => p2.seat === r.sim.view);
  }
  const p = r.players.find((p2) => p2.key === key);
  assert(p || r.spectators.some((s) => s.key === key), "SESSION");
  return p;
}
function take(r, name, pool, excluded = []) {
  const bag = r.decks[name] ??= [];
  const eligible = new Set(pool.filter((id) => !excluded.includes(id)));
  let i = bag.findLastIndex((id) => eligible.has(id));
  if (i < 0) {
    assert(eligible.size, "Add more cards to " + name);
    const blocked = shuffle(pool.filter((id) => !eligible.has(id)));
    r.decks[name] = [...blocked, ...shuffle([...eligible])];
    return r.decks[name].pop();
  }
  return bag.splice(i, 1)[0];
}
function drawSymptom(r) {
  const pool = poolFor(r, "symptoms");
  const topics = [...new Set(pool.map((s) => canonical(s.topic)))];
  const previous = r.history.at(-1)?.cards[0];
  const last = previous && canonical(index.get(previous).topic);
  const topic = take(r, "topics", topics, last && topics.length > 1 ? [last] : []);
  return take(
    r,
    "symptoms." + topic,
    pool.filter((s) => canonical(s.topic) === topic).map((s) => s.id)
  );
}
function fresh(r, pool, column, needed) {
  const won = new Set(r.history.map((h) => h.cards[column]));
  const available = pool.filter((id) => !won.has(id));
  return available.length >= needed ? available : pool;
}
function drawCauses(r) {
  const symptom = index.get(r.symptom);
  const topic = canonical(symptom.topic);
  const pool = poolFor(r, "causes").filter((c) => compatible(symptom, c));
  const specific = pool.filter((c) => c.topic !== "any").map((c) => c.id);
  const general = pool.filter((c) => c.topic === "any").map((c) => c.id);
  const exactCount = Math.min(specific.length, general.length ? Math.max(2, 3 - general.length) : 3);
  function deal(key, ids, n) {
    const eligible = fresh(r, ids, 1, n);
    for (let i = 0; i < n; i++) r.options.push(take(r, "causes." + key, eligible, r.options));
  }
  deal(topic === "any" ? "all" : topic, specific, exactCount);
  deal("any", general, 3 - exactCount);
  shuffle(r.options);
}
var blank = (id) => id.startsWith("tW");
function drawTreatment(r, p, reason) {
  const roll = reason === "deal" ? 100 : random(100);
  if (roll < prescriptions_default.writeInPercent && r.round >= (p.nextWriteInRound ?? 0) && !p.hand.some(blank)) {
    p.nextWriteInRound = r.round + prescriptions_default.cooldownRounds;
    return "tW" + crypto.randomUUID();
  }
  const blocked = new Set(r.played);
  for (const player of r.players) {
    for (const id of player.hand) blocked.add(id);
    if (player.discarded) blocked.add(player.discarded);
  }
  const available = poolFor(r, "treatments").filter((t) => !blocked.has(t.id));
  assert(available.length, "Out of unused treatments. Add cards to this deck.");
  if (reason === "swap") {
    const causeTopic = index.get(r.cause).topic;
    const topic = canonical(causeTopic === "any" ? index.get(r.symptom).topic : causeTopic);
    if (roll >= prescriptions_default.writeInPercent && roll < prescriptions_default.writeInPercent + prescriptions_default.swapMatchPercent) {
      const replies = available.filter((t) => t.replyTo === r.cause);
      if (replies.length) return pick(replies).id;
      const topical = available.filter((t) => topic !== "any" && canonical(t.topic) === topic && !t.replyTo);
      if (topical.length) return pick(topical).id;
    }
    const other = available.filter((t) => t.replyTo !== r.cause);
    if (other.length) return pick(other).id;
  }
  return pick(available).id;
}
function upgrade(r) {
  if (r.format === 3) return false;
  r.played = [];
  if (r.format === 2) {
    r.played = [.../* @__PURE__ */ new Set([...r.history.map((h) => h.cards[2]), ...r.plays.map((t) => t.id)])];
    r.format = 3;
    return true;
  }
  const old = r;
  old.previousCases = r.history;
  r.history = [];
  delete old.patient;
  r.format = 3;
  r.decks = {};
  r.plays = [];
  r.anim = [];
  r.options = [];
  r.symptom = "";
  r.cause = "";
  r.players.forEach((p) => {
    p.hand = [];
  });
  if (r.phase === "over" || r.phase === "lobby") {
    r.phase = "lobby";
    r.round = 0;
  } else {
    r.phase = "flip";
    for (const p of r.players) for (let i = 0; i < 5; i++) p.hand.push(drawTreatment(r, p, "deal"));
  }
  return true;
}
function motion(r, seat, type, source) {
  r.anim.push({ n: ++r.counter, seat, type, source });
  r.anim = r.anim.slice(-18);
}
function next(r) {
  if (r.round)
    r.judge = r.players[(r.players.findIndex((p) => p.seat === r.judge) + 1) % r.players.length].seat;
  for (const p of r.players) delete p.discarded;
  r.round++;
  r.plays = [];
  r.options = [];
  r.cause = "";
  r.symptom = "";
  r.phase = "flip";
}
function start(r) {
  assert(r.players.length >= 3, "At least three doctors are required.");
  r.history = [];
  r.round = 0;
  r.played = [];
  r.judge = r.host;
  r.anim = [];
  r.decks = {};
  r.players.forEach((p) => {
    p.hand = [];
    p.score = 0;
    delete p.nextWriteInRound;
    delete p.discarded;
  });
  for (const p of r.players) {
    for (let i = 0; i < 5; i++) p.hand.push(drawTreatment(r, p, "deal"));
    motion(r, p.seat, "draw", "rx");
  }
  next(r);
  r.due = Date.now() + 1600;
}
function pending(r, p) {
  if (r.phase === "submit") return p.seat !== r.judge && !r.plays.some((t) => t.seat === p.seat);
  return p.seat === r.judge && !["lobby", "over"].includes(r.phase);
}
function play(r, p, c) {
  const { seat } = p, { op, id } = c;
  assert(c.round === r.round && pending(r, p));
  const writing = r.phase === "submit" && op === "submit" && typeof id === "string" && blank(id);
  assert(writing || c.prescription === void 0, "Only a write-in treatment accepts text.");
  switch (r.phase) {
    case "flip":
      assert(op === "flip");
      r.symptom = drawSymptom(r);
      r.phase = "draw";
      motion(r, seat, "flip", "case");
      break;
    case "draw":
      assert(op === "draw");
      drawCauses(r);
      r.phase = "choose";
      motion(r, seat, "draw", "case");
      break;
    case "choose":
      assert(op === "choose" && id && r.options.includes(id));
      r.cause = id;
      r.options = [];
      r.phase = "submit";
      motion(r, seat, "play", "case");
      break;
    case "submit": {
      assert(id && p.hand.includes(id));
      const slot = p.hand.indexOf(id);
      if (op === "swap") {
        assert(!p.discarded, "You\u2019ve already swapped a card this round.");
        p.hand[slot] = drawTreatment(r, p, "swap");
        p.discarded = id;
        motion(r, seat, "draw", "rx");
        return;
      }
      assert(op === "submit");
      let prescription;
      if (writing) {
        assert(typeof c.prescription === "string", "Write a prescription first.");
        prescription = cleanPrescription(c.prescription);
        const error = prescriptionError(prescription, prescriptions_default.maxCharacters, r.mode === "10+");
        assert(!error, error);
      }
      const replacement = drawTreatment(r, p, "refill");
      if (writing) p.nextWriteInRound = r.round + prescriptions_default.cooldownRounds + 1;
      else r.played.push(id);
      r.plays.push({ id, seat, revealed: false, prescription });
      p.hand[slot] = replacement;
      motion(r, seat, "play", "rx");
      motion(r, seat, "draw", "rx");
      if (r.plays.length === r.players.length - 1) {
        shuffle(r.plays);
        r.phase = "read";
      }
      break;
    }
    case "read": {
      assert(op === "reveal");
      const card2 = r.plays.find((t) => !t.revealed);
      card2.revealed = true;
      motion(r, seat, "flip", "center");
      if (r.plays.every((t) => t.revealed)) r.phase = "award";
      break;
    }
    case "award": {
      const win = r.plays.find((t) => t.id === id);
      assert(op === "award" && win);
      const winner = r.players.find((p2) => p2.seat === win.seat);
      winner.score++;
      r.history.push({
        round: r.round,
        winner: winner.name,
        avatar: winner.avatar,
        cards: [r.symptom, r.cause, win.id],
        prescription: win.prescription
      });
      motion(r, win.seat, "win", "center");
      r.phase = winner.score >= r.target ? "over" : "result";
      break;
    }
    case "result":
      assert(op === "next");
      next(r);
      break;
    default:
      assert(false);
  }
  r.due = Date.now() + ({ submit: 720, read: 1850, award: 2800, result: 3400 }[r.phase] || 1400);
}
function botStep(r, force = false) {
  if (!force && Date.now() < r.due) return false;
  const p = r.players.find(
    (p2) => pending(r, p2) && (force || (r.sim ? r.sim.auto && r.sim.view !== p2.seat : p2.bot))
  );
  if (!p) return false;
  const op = { read: "reveal", result: "next" }[r.phase] || r.phase;
  const id = op === "submit" ? pick(p.hand.filter((id2) => !blank(id2))) : op === "choose" ? pick(r.options) : op === "award" ? pick(r.plays).id : void 0;
  play(r, p, { op, id, round: r.round });
  return true;
}
function act(r, key, c) {
  const p = who(r, key);
  const s = r.spectators.find((s2) => s2.key === key);
  const now = Date.now();
  if (c.op === "leave") {
    if (r.sim) {
      r.players = [];
      return true;
    }
    if (s) r.spectators = r.spectators.filter((w) => w !== s);
    if (p) release(r, p);
    return true;
  }
  if (c.op === "poll") {
    const visitor = s || p;
    let changed = false;
    if (visitor && now - visitor.seen > 2e4) {
      visitor.seen = now;
      changed = true;
    }
    return botStep(r) || changed;
  }
  if (r.sim) {
    switch (c.op) {
      case "view":
        assert(c.seat === -1 || r.players.some((p2) => p2.seat === c.seat));
        r.sim.view = c.seat;
        r.due = now + 1200;
        return true;
      case "auto":
        r.sim.auto = !r.sim.auto;
        return true;
      case "step":
        assert(botStep(r, true), "No move to simulate.");
        return true;
    }
  }
  assert(p);
  if (c.op === "takeover") {
    assert(!r.sim && now - r.players.find((p2) => p2.seat === r.host).seen > 9e4);
    r.host = p.seat;
    return true;
  }
  if (c.op === "replace") {
    const lost = r.players.find((p2) => p2.seat === c.seat);
    assert(
      !r.sim && p.seat === r.host && lost && lost.seat !== p.seat && (lost.bot || now - lost.seen > 9e4)
    );
    release(r, lost);
    return true;
  }
  if (c.op === "target") {
    assert(p.seat === r.host && r.phase === "lobby" && [3, 5, 7].includes(c.target));
    r.target = c.target;
    return true;
  }
  if (c.op === "start" || c.op === "bot" || c.op === "rematch") {
    assert(r.sim || p.seat === r.host, "Only the host can do that.");
    assert(c.op === "rematch" ? r.phase === "over" : r.phase === "lobby");
    if (c.op === "bot") addBot(r);
    else start(r);
  } else play(r, p, c);
  p.seen = now;
  return true;
}
function release(r, p) {
  if (r.phase === "lobby") r.players = r.players.filter((t) => t !== p);
  else {
    p.bot = true;
    p.key = "";
  }
  if (r.host === p.seat) r.host = r.players.find((q) => !q.bot)?.seat ?? -1;
}
function card(id) {
  const src = index.get(id);
  return { id: src.id, rating: src.rating, text: src.text };
}
function treatment(r, id, prescription) {
  if (!blank(id)) return card(id);
  if (prescription) return { id, rating: r.mode, kind: "written", text: prescription };
  const packs = effectivePacks(r.mode, r.packs);
  const rating = catalog.some((p) => packs.includes(p.id) && p.rating === "18+") ? "18+" : "10+";
  const template = prescriptions_default.templates.find((t) => t.rating === rating);
  return { id, rating, kind: "writeIn", text: template.text, limit: prescriptions_default.maxCharacters };
}
function view(r, key) {
  const p = who(r, key);
  const me = p?.seat ?? -1;
  return {
    code: r.code,
    rev: r.revision,
    rxRules: {
      writeInPercent: prescriptions_default.writeInPercent,
      swapMatchPercent: prescriptions_default.swapMatchPercent,
      cooldownRounds: prescriptions_default.cooldownRounds,
      maxCharacters: prescriptions_default.maxCharacters
    },
    phase: r.phase,
    round: r.round,
    mode: r.mode,
    packs: effectivePacks(r.mode, r.packs),
    target: r.target,
    host: r.host,
    judge: r.judge,
    me,
    players: r.players.map((q) => ({
      seat: q.seat,
      name: q.name,
      score: q.score,
      avatar: q.avatar,
      bot: r.sim ? false : q.bot,
      submitted: r.plays.some((t) => t.seat === q.seat),
      away: !r.sim && !q.bot && Date.now() - q.seen > 9e4
    })),
    watchers: r.spectators.filter((s) => Date.now() - s.seen < 9e4).length,
    symptom: r.symptom ? card(r.symptom) : null,
    cause: r.cause ? card(r.cause) : null,
    submissions: r.plays.length,
    revealed: r.plays.filter((t) => t.revealed).map((t) => treatment(r, t.id, t.prescription)),
    history: r.history.map(({ round, winner, avatar, cards, prescription }) => ({
      round,
      winner,
      avatar,
      cards: [card(cards[0]), card(cards[1]), treatment(r, cards[2], prescription)]
    })),
    ...p ? {
      hand: p.hand.map((id) => treatment(r, id)),
      canSwap: r.phase === "submit" && pending(r, p) && !p.discarded,
      ...p.seat === r.judge ? { options: r.options.map(card) } : {}
    } : {},
    sim: r.sim ? { auto: r.sim.auto } : null,
    anim: r.anim
  };
}

// server/api.ts
function makeCode() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => letters[n % letters.length]).join(
    ""
  );
}
async function request(db2, cmd) {
  assert(cmd && typeof cmd.op === "string", "No command");
  const fresh2 = ["create", "simulate"].includes(cmd.op);
  const entering = cmd.op === "join" || cmd.op === "watch";
  const key = fresh2 || entering ? crypto.randomUUID() : cmd.auth;
  assert(typeof key === "string" && key.length === 36, "SESSION");
  if (fresh2) await db2.clean();
  for (let i = 0; i < 12; i++) {
    const code = fresh2 ? makeCode() : String(cmd.code).toUpperCase();
    assert(/^[A-Z]{4}$/.test(code), "Enter four letters.");
    const r = fresh2 ? create(cmd, code, key) : await db2.load(code);
    assert(r && r.players.length, "Room not found. Check the code.");
    const old = r.revision;
    const changed = upgrade(r);
    if (entering) join(r, cmd, key);
    const write = fresh2 || entering || act(r, key, cmd);
    if (write || changed) {
      r.revision++;
      if (!await db2.save(r, old)) continue;
    }
    if (cmd.op === "leave") return { left: true };
    return { state: view(r, key), ...fresh2 || entering ? { auth: key } : {} };
  }
  throw new RuleError("The room is busy. Try again.");
}
async function handle(db2, req) {
  const reply = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
  try {
    assert(
      req.method === "POST" && req.headers.get("content-type")?.startsWith("application/json"),
      "Send JSON."
    );
    const body = await req.text();
    assert(body.length < 2048, "Request too long.");
    return reply(await request(db2, JSON.parse(body)));
  } catch (e) {
    if (e instanceof RuleError || e instanceof SyntaxError)
      return reply({ error: e instanceof SyntaxError ? "Invalid input." : e.message }, 400);
    console.error("Room storage failed", e instanceof Error ? e.message : "unknown");
    return reply({ error: "The ward is offline. Please retry." }, 503);
  }
}

// server/local.ts
var root = fileURLToPath(new URL("./static/", import.meta.url));
var audioTypes = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".m4a": "audio/mp4"
};
var audioFiles = /* @__PURE__ */ new Map();
async function tracks(folder) {
  const dir = fileURLToPath(new URL("./audio/" + folder + "/", import.meta.url));
  const entries = await readdir(dir, { withFileTypes: true }).catch((error) => {
    if (error.code !== "ENOENT") console.warn("Cannot read audio/" + folder, error.message);
    return [];
  });
  const urls = [];
  for (const entry of entries) {
    const type = audioTypes[extname(entry.name).toLowerCase()];
    if (!entry.isFile() || !type) continue;
    const url = "/audio/" + folder + "/" + encodeURIComponent(entry.name);
    audioFiles.set(url, { path: resolve(dir, entry.name), type });
    urls.push(url);
  }
  return urls.sort();
}
var playlist = JSON.stringify({ songs: await tracks("songs"), announcements: await tracks("announcements") });
var rooms = /* @__PURE__ */ new Map();
var feeds = /* @__PURE__ */ new Map();
var db = {
  async clean() {
    for (const [k, v] of rooms) if (v.expires < Date.now()) rooms.delete(k);
  },
  async load(code) {
    const entry = rooms.get(code);
    return entry && entry.expires > Date.now() ? structuredClone(entry.room) : null;
  },
  async save(r, prev) {
    if ((rooms.get(r.code)?.room.revision ?? 0) !== prev) return false;
    rooms.set(r.code, { expires: Date.now() + 216e5, room: r });
    for (const stream of feeds.get(r.code) || []) stream.write("data: " + r.revision + "\n\n");
    return true;
  }
};
setInterval(() => {
  db.clean();
  for (const set of feeds.values()) for (const s of set) s.write(": ping\n\n");
}, 25e3).unref();
async function serve(req, res) {
  const url = new URL(req.url || "/", "http://localhost");
  if (url.pathname === "/api/menu-audio") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-cache" }).end(playlist);
    return;
  }
  const audio = audioFiles.get(url.pathname);
  if (audio) {
    const data2 = await readFile(audio.path);
    res.writeHead(200, { "Content-Type": audio.type, "Cache-Control": "private, max-age=3600" }).end(data2);
    return;
  }
  if (url.pathname === "/api/feed") {
    const code = url.searchParams.get("code") || "";
    if (!rooms.has(code)) {
      res.writeHead(404).end();
      return;
    }
    const pool = feeds.get(code) || /* @__PURE__ */ new Set();
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
    res.write(": connected\n\n");
    pool.add(res);
    feeds.set(code, pool);
    res.on("close", () => {
      pool.delete(res);
      if (!pool.size) feeds.delete(code);
    });
    return;
  }
  if (url.pathname === "/api/room") {
    let data2 = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      data2 += chunk;
      if (data2.length > 2048) {
        res.writeHead(413).end();
        return;
      }
    }
    if (req.method !== "POST") {
      res.writeHead(405).end();
      return;
    }
    const result = await handle(
      db,
      new Request("http://localhost/api/room", {
        method: "POST",
        headers: { "Content-Type": req.headers["content-type"] || "" },
        body: data2
      })
    );
    res.writeHead(result.status, Object.fromEntries(result.headers)).end(await result.text());
    return;
  }
  const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  if (!/^[a-zA-Z0-9_-]+\.(html|js|css|svg|webp|png|woff2)$/.test(file)) {
    res.writeHead(404).end();
    return;
  }
  const data = await readFile(resolve(root, file));
  const mime = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".webp": "image/webp",
    ".png": "image/png",
    ".woff2": "font/woff2",
    ".svg": "image/svg+xml"
  };
  res.writeHead(200, { "Content-Type": mime[extname(file)], "Cache-Control": "no-cache" }).end(data);
}
var port = Number(process.env.PORT || 3e3);
createServer((req, res) => serve(req, res).catch(() => res.writeHead(404).end())).listen(
  port,
  process.env.HOST || "0.0.0.0",
  () => {
    console.log("Bad Doctor is open!  http://localhost:" + port);
    if (!process.env.HOST) {
      for (const n of Object.values(networkInterfaces()).flat())
        if (n?.family === "IPv4" && !n.internal)
          console.log("Same Wi-Fi:  http://" + n.address + ":" + port);
    }
  }
);
