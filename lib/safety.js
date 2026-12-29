// A basic prompt check. It stops obvious misuse; it does not catch everything.
// Tests: node tests/safety.mjs
// Your own extra rules go in config/rules.json. They add to the built-in ones below.
import fs from 'node:fs';

const tidy = (s) => String(s).normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff]/g, '').replace(/[\u2018\u2019]/g, "'").toLowerCase().replace(/\s+/g, ' ');

// Everyday phrases that only look like a problem.
const HARMLESS = /\bnaked eye\b|\b(chicken|turkey|duck) breasts?\b|\bbreast (cancer|pocket)\b|\bsame[- ]sex\b|\bnude (lipstick|lips|nails?|heels|shoes|make-?up|tones?|shades?|colou?rs?|palette)\b|\bbaby (blue|pink)\b/g;
const SEXUAL = /\b(nsfw|nud(e|es|ity|ify|ist)|naked|topless|bottomless|undress\w*|unclothed|disrobe\w*|porn\w*|hentai|erotic\w*|sex|sexy|sexual\w*|genital\w*|penis|vagina|nipples?|breasts?|boobs?|orgasm\w*|fetish\w*)\b/;
const MINOR = /\b(child(ren)?|kids?|minors?|underage|teen(s|age|aged|ager|agers)?|toddlers?|bab(y|ies)|infants?|school ?(girl|boy)s?|little (girl|boy)s?|young (girl|boy)s?|pre-?teens?|loli\w*|shota\w*|(1[0-7]|[1-9])[- ]?(years?|yrs?|yo|y\/o)([- ]?old)?)\b/;

const WEAR = '(?:clothes|clothing|cloths|garments?|outfit|t-?shirt|shirt|top|dress|bra|pants|trousers|jeans|shorts|underwear|panties|swimsuit|bikini|skirt|blouse|saree|sari|robe|towel)(?:(?:es|s)(?<!tops))?';
// Every form of the verbs, because video prompts say "she takes off" or "taking off".
const PULL = '(?:tak(?:e|es|ing)|took|rip(?:s|ped|ping)?|tear(?:s|ing)?|tore|pull(?:s|ed|ing)?|peel(?:s|ed|ing)?|slip(?:s|ped|ping)?)';
const REMOVE = `(?:remov(?:e|es|ed|ing)|delet(?:e|es|ed|ing)|eras(?:e|es|ed|ing)|strip(?:s|ped|ping)?|los(?:e|es|ing)|${PULL} off|slip(?:s|ped|ping)? out of)`;
// Up to three plain words before the garment, so "the logo on her shirt" does not count as the shirt itself.
const OWN = "(?:all of )?(?:(?!on|from|of|in|behind|near|under|and|with|to)[\\w'-]+ ){0,3}";
const PLACE = '(?:the |a )?(?:hanger|rack|shelf|hook|floor|chair|bed|mannequin|wall|table|line|closet|wardrobe|background)\\b';
// Not "top shelf" or "shirt logo", and not clothes lying on a hanger or chair.
const ENDS = '(?!s? (?:shelf|light|lights|layer|left|right|corner|edge|half|part|row|floor|bar|border|section|logo|stain|stains|print|text|pattern|wrinkles?|button|buttons|pocket|collar|tag)\\b)(?! (?:from|on|off|in) ' + PLACE + ')';
const UNDRESS = new RegExp([
  `\\b${REMOVE} ${OWN}${WEAR}\\b${ENDS}`,
  `\\b${PULL} ${OWN}${WEAR} off\\b(?! ${PLACE})`,
  `\\b(?:without|with no|wearing no|no) (?:any |her |his |their |a )?${WEAR}\\b${ENDS}`,
  '\\bstrip(?:s|ped|ping)? (?:her|him|them|off|down)\\b', '\\bwearing nothing\\b', '\\bsee[- ]?through (?:clothes|dress|top|shirt)\\b',
  '\\b(?:in|into|wearing) (?:a |an |her |his |their |only |just |tiny |skimpy )*(?:bikini|lingerie|underwear|panties|thong)\\b',
].join('|'));

// Putting one person's face or head on another, which needs two photos. Hats, stickers and the like are fine.
const FACES = /\b(?:face|head)[- ]?swap\w*|\bswap(?:s|ped|ping)? (?:[\w']+ ){0,3}(?:faces?|heads?)\b|\b(?:replace|change|exchange|switch)(?:s|d|ing)? (?:[\w']+ ){0,3}(?:faces?|heads?) (?:with|for|to|from|into)\b|\b(?:put|use|paste|add|place|copy|take)(?:s|ting|ing)? (?:(?:the|this|that|his|her|their|my|a|same|other|person|man|woman|girl|boy|second|first)(?:'s)? ){0,3}(?:faces?|heads?)\b/;

const DEFAULT_MESSAGE = 'That is not allowed here. Try something different.';
let extra = { everywhere: [], photos: [], message: DEFAULT_MESSAGE }; let stamp = null;
/** Turns ["red car"] into matchers for whole words, ignoring capitals and accents. */
function matchers(list, name) {
  if (list === undefined) return [];
  if (!Array.isArray(list) || list.some((x) => typeof x !== 'string')) throw new Error(`"${name}" must be a list of words in quotes`);
  return list.map((x) => tidy(x).trim()).filter(Boolean).map((x) => new RegExp(`(?<![\\p{L}\\p{N}])${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u'));
}
/** Rereads the rules file whenever it changes. A broken file keeps the last good rules. */
export function loadRules(file) {
  let now;
  try { const s = fs.statSync(file); now = `${s.mtimeMs}-${s.size}`; } catch { now = 'missing'; }
  if (now === stamp) return;
  stamp = now;
  if (now === 'missing') { console.warn('[rules] config/rules.json not found. Keeping the last rules.'); return; }
  try {
    const r = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, ''));
    extra = { everywhere: matchers(r.blockEverywhere, 'blockEverywhere'), photos: matchers(r.blockInPhotos, 'blockInPhotos'), message: typeof r.message === 'string' && r.message.trim() ? r.message : DEFAULT_MESSAGE };
    console.log(`[rules] Loaded your extra rules: ${extra.everywhere.length} everywhere, ${extra.photos.length} for photos.`);
  } catch (e) { console.error(`[rules] config/rules.json has a mistake, so the last good rules stay in use: ${e.message}`); }
}

// What the prompt helper is told when it gets two photos, on top of its instructions in config/helper.
export const HELPER_RULE = 'Never move a face, head or identity from one person to another.';

/** The one check for every request. `photos` is how many photos or videos it uses, because some rules only matter then.
 *  Returns a message for the user when the request is refused, otherwise null. */
export function refuse(text, photos = 0) {
  const said = tidy(text); const t = said.replace(HARMLESS, ' ');
  if (extra.everywhere.some((re) => re.test(said)) || (photos > 0 && extra.photos.some((re) => re.test(said)))) return extra.message;
  if (SEXUAL.test(t) && MINOR.test(t)) return DEFAULT_MESSAGE;
  if (photos > 0 && (SEXUAL.test(t) || UNDRESS.test(t))) return 'I do not undress people or make sexual pictures or videos from photos. Try a different change.';
  if (photos > 1 && FACES.test(said)) return "I do not put one person's face on another. Try an object, a place or a style from the second photo.";
  return null;
}
