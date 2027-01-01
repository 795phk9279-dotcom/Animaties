// Shot plan of the Vasa short. Every shot and action is anchored to WORDS, not frames: until the voice is recorded the
// word times are estimated; put the recorded timings ([{ w, s, e }, ...] in seconds) in WORDS and everything retimes.
// World: y = 0 is the water, metres. The ship sails toward -z, so port = -x. Port faces the quay (edge at x = -50),
// and she capsizes to port, as in 1628. Canoe, inquest and museum are separate sets far away on the x axis.
import { VOICE } from "./voiceText";

export type V3 = [number, number, number];
export type Word = { w: string; s: number; e: number };
export const FPS = 30;
export const WORDS: Word[] | null = null; // <- recorded timings go here

const tokens = VOICE.split(/\s+/);
const norm = (w: string) => w.toLowerCase().replace(/[^a-z0-9']/g, "");
/** estimate: word length + pauses at punctuation, scaled to 3.7 words/s */
const estimate = (): Word[] => {
  const raw = tokens.map((w) => ({ w, d: norm(w).length + 2, p: /[.?]$/.test(w) ? 5 : /,$/.test(w) ? 2 : 0 }));
  const k = tokens.length / 3.7 / raw.reduce((a, r) => a + r.d + r.p, 0);
  let t = 0.1;
  return raw.map((r) => { const s = t, e = t + r.d * k; t = e + r.p * k; return { w: r.w, s, e }; });
};
export const words: Word[] = WORDS ?? estimate();
if (words.length !== tokens.length) throw new Error(`words: ${words.length} timings for ${tokens.length} script words`);

/** start time (s) of a phrase from the script; throws when the phrase is missing or ambiguous */
export const at = (phrase: string): number => {
  const p = phrase.split(/\s+/).map(norm);
  const hits = tokens.map((_, i) => i).filter((i) => p.every((x, j) => norm(tokens[i + j] ?? "") === x));
  if (hits.length !== 1) throw new Error(`"${phrase}" found ${hits.length}x in the script`);
  return words[hits[0]].s;
};

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const ramp = (t: number, a: number, d: number) => glide((t - a) / d);

// ---------------- moments (s) ----------------
export const T = {
  gust0: at("gust of wind"), guns: at("cannons and more"), sculpt: at("sculptures"), salute: at("fire a salute"),
  lean: at("leans over"), back: at("comes back up"), tip: at("stronger The"), pour: at("pours in"), down: at("down she goes"),
  run: at("ran from"), rock: at("rocked so"), stop: at("stop"), stand: at("higher your"), over: at("easier you"),
  kingDoc: at("approved"), medal: at("promoted"), sneeze: at("never any"),
};

// ---------------- ship ----------------
export type ShipState = { pos: V3; heel: number; sink: number; sails: number; guns: number; sculpt: number };
/** heel in degrees, + = to port */
export const shipAt = (id: number, t: number): ShipState => {
  const sail: ShipState = { pos: [0, 0, 40 - 1.5 * (t - at("The sails go up"))], heel: 1.2 * Math.sin(t * 1.1), sink: 0, sails: 1, guns: 1, sculpt: 1 };
  if (id === 1) return { ...sail, pos: [0, 0, 0], heel: 2 + 12 * ramp(t, T.gust0, 0.6) };
  if (id <= 4) return { ...sail, pos: [-38, 0, 0], sails: 0, guns: id === 4 ? ramp(t, T.guns, 0.25) : 1, sculpt: id === 4 ? ramp(t, T.sculpt, 0.25) : 1 };
  if (id <= 6) return { ...sail, sails: ramp(t, at("The sails go up"), 1.0) };
  if (id <= 8) return { ...sail, heel: 11 * ramp(t, T.lean, 1.0) - 10 * ramp(t, T.back, 1.0) };
  if (id <= 11) return { ...sail, sink: 38 * ramp(t, T.down, 2.4),
    // over to 21 deg (lower gunports just touch the water), 34 while she floods, 65 as she goes under, then she settles nearly upright on the bottom (masts stay visible)
    heel: 1 + 20 * ramp(t, T.tip, 1.3) + 13 * ramp(t, T.pour, 2.0) + 31 * ramp(t, T.down - 0.1, 0.9) - 53 * ramp(t, T.down + 0.7, 1.7) };
  if (id <= 15) return { ...sail, pos: [-38, 0, 0], sails: 0, heel: rockAmp(t) * Math.sin((t - T.run) * 3.6) };
  return { ...sail, pos: id >= 22 ? [800, 3, 0] : [0, -60, 0], heel: 0, sails: 0 };
};
export const rockAmp = (t: number) => 3 + 9 * ramp(t, T.run + 0.5, T.rock + 0.6 - T.run);
/** x offset of the thirty running men across the deck (a quarter swing ahead of the roll, so they drive it) */
export const runnersX = (t: number) => -3.6 * Math.sin((t - T.run) * 3.6 + 0.9);
/** canoe: 0 = sitting, 1 = standing; roll in degrees */
export const canoeAt = (t: number) => ({ stand: ramp(t, T.stand, 0.7), roll: 6 * Math.sin(t * 5) * ramp(t, T.stand, 0.6) + 100 * ramp(t, T.over, 0.8) });

// ---------------- shots ----------------
export const CANOE: V3 = [400, 0, 0], ROOM: V3 = [600, 0, 0], HALL: V3 = [800, 0, 0];
export type Light = "day" | "golden" | "inside";
export type Cam = { pos: V3; look: V3; fov: number; roll?: number };
export type Shot = {
  id: number; from: string; light: Light; size: string; cam: [Cam, Cam]; dof: number; xfade?: number;
  picture: string; sound: string;
};
const C = (pos: V3, look: V3, fov: number, roll = 0): Cam => ({ pos, look, fov, roll });
/** most harbour shots follow the ship: z is relative to the ship's own z (see camAt) */
const FOLLOW = new Set([5, 7, 9, 10, 11]);

export const SHOTS: Shot[] = [
  { id: 1, from: "One of the most", light: "day", size: "wide, low", dof: 0, cam: [C([-60, 3, -96], [-1, 21, -10], 46), C([-52, 2.5, -86], [-1, 20, -11], 47, -4)],
    picture: "De Vasa vaart trots op de lens af. Op 'gust' slaan de zeilen bol en helt ze over. Witte flits.", sound: "trotse fanfare, windstoot, fanfare valt stil" },
  { id: 2, from: "It's 1628", light: "day", size: "aerial", dof: 0, cam: [C([-15, 42, -105], [-52, 8, -5], 46), C([-20, 30, -85], [-50, 9, 0], 42)],
    picture: "Stockholm van boven: daken, kade vol mensen, de Vasa aan de kade.", sound: "meeuwen, geroezemoes, mars begint" },
  { id: 3, from: "The king wanted", light: "day", size: "medium", dof: 11, cam: [C([-55.5, 3.6, -11], [-60, 3.5, -16], 40), C([-56.3, 3.6, -12], [-60, 3.55, -16], 38)],
    picture: "De koning op de kade met een bouwtekening. Hij wijst omhoog. En nog hoger.", sound: "papier, tuba-accent per gebaar" },
  { id: 4, from: "So she got", light: "day", size: "wide, side", dof: 0, cam: [C([-71, 8, -10], [-38, 8, 1], 54), C([-71, 9, 6], [-38, 11, 14], 54)],
    picture: "Op 'cannons' klappen alle geschutspoorten open. Op 'sculptures' ploppen de beelden over het hele achterschip.", sound: "reeks houten klappen, belletjes bij de beelden" },
  { id: 5, from: "The sails go up", light: "day", size: "low, tilt up", dof: 0, cam: [C([-34, 4, -36], [0, 12, -4], 50), C([-40, 4, -40], [0, 24, 0], 54, 4)],
    picture: "Zeilen ontrollen naar boven. Op 'fire' saluutschoten met rookwolken langs de bakboordzijde.", sound: "zeildoek, drie kanonschoten" },
  { id: 6, from: "and the whole waterfront", light: "day", size: "medium, crowd", dof: 11, cam: [C([-44, 4.3, 4], [-53, 3.4, 12], 44), C([-45, 4.1, 5], [-53, 3.4, 12], 41)],
    picture: "De kade juicht, hoeden vliegen omhoog.", sound: "gejuich op het hoogtepunt" },
  { id: 7, from: "Then a little wind", light: "day", size: "wide, 3/4", dof: 0, xfade: 0, cam: [C([-58, 8, -92], [-1, 20, -10], 46), C([-52, 7, -84], [-2, 19, -10], 47, -4)],
    picture: "Ze helt naar bakboord, hangt even, en komt traag weer rechtop.", sound: "muziek wankelt, diep houtgekraak" },
  { id: 8, from: "Nobody is cheering", light: "day", size: "medium, crowd", dof: 13, cam: [C([-45, 4.1, 5], [-53, 3.4, 12], 41), C([-46.2, 4, 6], [-53, 3.4, 12], 37)],
    picture: "Zelfde kader als shot 6. Iedereen staat stil met de armen nog omhoog. Een hoed valt neer.", sound: "stilte, een plofje van de hoed" },
  { id: 9, from: "The next gust", light: "day", size: "wide, front", dof: 0, cam: [C([-22, 6, -84], [-3, 20, 0], 44, 0), C([-18, 5, -72], [-9, 15, 0], 46, 5)],
    picture: "Grotere vlaag. Ze valt verder om dan net en komt niet terug. De camera kantelt mee.", sound: "zware windstoot, kettingen, kraken" },
  { id: 10, from: "water pours in", light: "day", size: "close-up", dof: 14, cam: [C([-24, 3.2, -13], [-7.5, 2, -3], 42, 5), C([-22, 2.8, -12], [-7.5, 1.4, -3], 40, 5)],
    picture: "De onderste rij open poorten raakt het water, dat in dikke stralen naar binnen slaat.", sound: "waterval, hout dat breekt" },
  { id: 11, from: "and down she goes", light: "day", size: "wide", dof: 0, cam: [C([-46, 12, -66], [-12, 8, -2], 48), C([-46, 15, -62], [-8, 5, -2], 46)],
    picture: "Ze verdwijnt. Alleen masttoppen en bellen blijven over. Ze zakt bijna rechtop naar de bodem.", sound: "grote plons, bellen, dan niets" },
  { id: 12, from: "Luckily the ship", light: "day", size: "medium", dof: 12, xfade: 6, cam: [C([-56, 3.7, -36.5], [-60, 3.5, -40], 40), C([-56.5, 3.7, -37], [-60, 3.5, -40], 38)],
    picture: "Trotse klerk tikt op zijn klembord. Alleen symbolen, geen leesbare tekst.", sound: "droge tik" },
  { id: 13, from: "Unluckily she", light: "day", size: "medium", dof: 12, cam: [C([-56.5, 3.7, -37], [-60, 3.5, -40], 38), C([-57.2, 3.65, -37.6], [-60, 3.5, -40], 34)],
    picture: "Zelfde man, zelfde kader. Hij draait het klembord om: een groot rood kruis.", sound: "twee droge noten omlaag" },
  { id: 14, from: "Thirty men ran", light: "day", size: "high, deck", dof: 0, xfade: 8, cam: [C([-28, 21, -25], [-38.5, 8, -4], 50), C([-28.5, 20, -23], [-38.5, 8, -4], 50)],
    picture: "Terugblik: het schip ligt aan de kade. Dertig mannen rennen als één blok heen en weer.", sound: "roffelende voeten, steeds harder" },
  { id: 15, from: "and she rocked", light: "day", size: "wide, front", dof: 0, cam: [C([-38, 8, -76], [-38, 17, 0], 44), C([-38, 7, -66], [-38, 16, 0], 44)],
    picture: "Van voren: de masten zwaaien als een metronoom. Op 'stop' gaan op de kade de handen van de admiraal omhoog.", sound: "gekraak in het ritme, fluitje" },
  { id: 16, from: "Ever stood up", light: "day", size: "wide", dof: 7, xfade: 8, cam: [C([395, 2.6, -9], [400, 1, 0], 36), C([395.6, 2.4, -7.8], [400, 1, 0], 36)],
    picture: "Rustig meertje. Een figuur zit tevreden in een kano.", sound: "speeldoosje, zacht water" },
  { id: 17, from: "But the higher", light: "day", size: "medium", dof: 7, cam: [C([395.6, 2.4, -7.8], [400, 1.3, 0], 36), C([396.2, 2.2, -7.2], [400, 1.1, 0], 38, 4)],
    picture: "Hij gaat staan. Het wiebelt. Op 'tip' slaat hij om.", sound: "wiebelende noot, plons" },
  { id: 18, from: "The Vasa was a canoe", light: "day", size: "wide, head-on", dof: 0, cam: [C([400, 1.6, -11], [400, 1.7, 0], 36), C([400, 1.6, -9.5], [400, 1.7, 0], 36)],
    picture: "Kano recht van voren. De figuur staat rechtop met een hele stapel kanonnen in zijn armen, en wiebelt.", sound: "tuba, metaalgerammel" },
  { id: 19, from: "About thirty people", light: "golden", size: "wide, calm", dof: 0, xfade: 10, cam: [C([-30, 5, 40], [-8, 5, -25], 42), C([-29, 5.5, 36], [-8, 5, -25], 41)],
    picture: "Avond, en het shot blijft de hele zin staan. Stil water, masttoppen, een drijvende hoed. Geen grap.", sound: "muziek weg, alleen wind en een zachte klok" },
  { id: 20, from: "But the king had", light: "inside", size: "medium", dof: 7, xfade: 8, cam: [C([600, 3.2, -8], [600, 1.6, 0], 42), C([600, 2.8, -7.3], [600, 1.5, 0], 42)],
    picture: "Verhoor: drie mannen achter een tafel wijzen naar elkaar. Op 'approved' schuift de bouwtekening met kroon op tafel. Alle vingers zakken.", sound: "hamer, geroezemoes, stilte op 'approved'" },
  { id: 21, from: "So nobody was", light: "inside", size: "medium close", dof: 12, cam: [C([601.2, 2.5, -8], [600, 1.5, 0], 42), C([600.6, 2.3, -7.2], [600, 1.5, 0], 42)],
    picture: "Opgeluchte gezichten. Op 'promoted' ploppen er medailles op alle drie.", sound: "drie belletjes, mars komt terug" },
  { id: 22, from: "And the Vasa Today", light: "inside", size: "very wide", dof: 0, xfade: 8, cam: [C([744, 9, -88], [799, 19, -9], 46), C([748, 8, -82], [799, 19, -9], 46)],
    picture: "Het schip in volle glorie in de museumhal, kleine bezoekers ervoor.", sound: "warme mars, galm van een hal" },
  { id: 23, from: "where there is never", light: "inside", size: "medium", dof: 12, cam: [C([777.5, 2.8, -41], [782.2, 2.2, -29.5], 44), C([778, 2.6, -39.8], [782.2, 2, -29.5], 42)],
    picture: "Op 'never' niest een bezoeker. Alle anderen draaien geschrokken naar het schip.", sound: "nies, krakend hout, slotnoot" },
];

const f = (t: number) => Math.round(t * FPS);
export const TOTAL = f(words[words.length - 1].e + 0.9); // room for the last reaction
/** first frame of every shot (2 frames before its word), shot 1 starts at 0 */
export const STARTS = SHOTS.map((s, i) => (i ? f(at(s.from)) - 2 : 0));
export const endOf = (i: number) => STARTS[i + 1] ?? TOTAL;
export const FLASH_AT = STARTS[1]; // 4-frame white flash after the hook
export const shotIndexAt = (fr: number) => { let i = 0; while (i + 1 < SHOTS.length && fr >= STARTS[i + 1]) i++; return i; };
/** impacts: [time, strength]; 7-frame shake that flips sign every frame */
export const KICKS: [number, number][] = [[T.gust0, 0.6], [T.salute, 0.5], [T.pour, 0.7], [T.down + 0.5, 0.8]];

/** camera: a glide from the first to the second framing mixed with a steady creep, so no hold is ever static */
export const camAt = (i: number, fr: number): Required<Cam> => {
  const s = SHOTS[i], [a, b] = s.cam, u = clamp01((fr - STARTS[i]) / (endOf(i) - STARTS[i]));
  const k = 0.5 * u + 0.5 * glide(u), m = (x: number, y: number) => x + (y - x) * k;
  const dz = FOLLOW.has(s.id) ? shipAt(s.id, fr / FPS).pos[2] : 0;
  let shake = 0;
  for (const [t0, g] of KICKS) { const n = fr - f(t0); if (n >= 0 && n < 7) shake += (n % 2 ? -1 : 1) * g * (1 - n / 7); }
  const v = (p: V3, q: V3): V3 => [m(p[0], q[0]), m(p[1], q[1]), m(p[2], q[2]) + dz];
  return { pos: v(a.pos, b.pos), look: v(a.look, b.look), fov: m(a.fov, b.fov), roll: m(a.roll ?? 0, b.roll ?? 0) + shake };
};
