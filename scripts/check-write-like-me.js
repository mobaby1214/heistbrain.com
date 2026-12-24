/**
 * Checks for the Write Like Me tool engine (js/write-like-me.js).
 * Run from the repo root: node scripts/check-write-like-me.js
 */
const assert = require('assert');
const W = require('../js/write-like-me.js');

const casual = [
  "Most of my clients don't have a content problem. They have a Tuesday problem.",
  "Tuesday is when the week gets loud. A client calls, a proposal is due, and the post you meant to write slides to Thursday. I've watched this happen for eleven years, and it's never about talent.",
  "So here's what I tell them. Pick one question a client asked you this week and answer it in 200 words. That's the post. You don't need a hook formula.",
  "---",
  "I ran a workshop last month for nine consultants. I asked each of them to write down the last thing a client thanked them for. Seven wrote the same sentence.",
  "Here's the test I use. Read your draft out loud to someone who doesn't work in your field. If they can repeat the point back, you're done. If they can't, cut the paragraph you're proudest of."
].join('\n\n');

const formal = Array(6).fill(
  'The committee reviewed the proposal in detail; it found that the projected costs were not supported by the evidence provided. Furthermore, the timeline assumed that every supplier would deliver on schedule, which the committee considered unlikely given the record of the previous three years. The report therefore recommends that the organisation delay its decision until an independent assessment has been completed.'
).join('\n\n');

let failures = 0;
const check = (name, fn) => {
  try { fn(); console.log('ok   ' + name); } catch (e) { failures++; console.log('FAIL ' + name + '\n     ' + e.message); }
};
const rule = (rules, id) => rules.find((r) => r.id === id);

check('refuses empty, short and non-English input', () => {
  assert.strictEqual(W.analyze('').reason, 'empty');
  assert.strictEqual(W.analyze('Too short to read.').reason, 'short');
  assert.strictEqual(W.analyze('これは日本語のテキストです。'.repeat(30)).reason, 'language');
});

check('reads a casual first-person sample', () => {
  const m = W.analyze(casual);
  assert.ok(m.ok);
  assert.strictEqual(m.samples, 2);
  assert.ok(m.avgSentence > 6 && m.avgSentence < 14, 'avg ' + m.avgSentence);
  assert.ok(m.contractions > 1.5);
  assert.ok(m.i > 1 && m.you > 1.2);
  assert.strictEqual(m.emDashes, 0);
  const rules = W.buildRules(m);
  assert.match(rule(rules, 'contractions').rule, /^Use contractions/);
  assert.match(rule(rules, 'person').rule, /first person/);
  assert.match(rule(rules, 'dashes').rule, /avoid em dashes/);
  assert.match(rule(rules, 'exclaim').rule, /avoid exclamation marks/);
});

check('reads a formal third-person sample the other way', () => {
  const m = W.analyze(formal);
  assert.ok(m.ok);
  assert.ok(m.avgSentence > 20);
  const rules = W.buildRules(m);
  assert.match(rule(rules, 'contractions').rule, /avoid contractions/);
  assert.match(rule(rules, 'person').rule, /third person/);
  assert.strictEqual(rule(rules, 'semicolons'), undefined, 'semicolons are used, so no ban');
  assert.ok(!rule(rules, 'never').rule.includes('furthermore'), 'a word the writer uses is not banned');
  assert.ok(m.tellsUsed.includes('furthermore'));
});

check('does not split sentences on decimals, web addresses or abbreviations', () => {
  const base = casual + '\n\nThe rate rose 3.5 percent at heistbrain.com last year, e.g. in March, which nobody expected at all.';
  const m = W.analyze(base);
  assert.ok(m.lengths.includes(17), 'expected one 17-word sentence, got ' + m.lengths.slice(-3));
});

check('short version stays inside the character limit and keeps the truth rule', () => {
  const m = W.analyze(casual + '\n\n' + casual.replace(/client/g, 'customer'));
  const rules = W.buildRules(m);
  const out = W.compose(rules, m, { role: 'A'.repeat(120), audience: 'B'.repeat(120) });
  assert.ok(out.short.length <= 1500, 'short is ' + out.short.length);
  assert.match(out.short, /Never invent numbers/);
  assert.match(out.short, /Check the draft against these preferences before returning it\.$/);
  assert.match(out.full, /Check the draft against these preferences before returning it\.$/);
  assert.ok(out.full.length > out.short.length);
});

check('unticked rules and examples leave the output', () => {
  const m = W.analyze(casual);
  const rules = W.buildRules(m);
  rule(rules, 'exclaim').on = false;
  const out = W.compose(rules, m, { examples: false });
  assert.ok(!out.full.includes('exclamation marks'));
  assert.ok(!out.full.includes('Sentences I wrote'));
});

check('the avoid list is off by default and sample output is labelled', () => {
  const m = W.analyze(casual);
  const rules = W.buildRules(m);
  assert.strictEqual(rule(rules, 'never').on, false);
  assert.ok(!W.compose(rules, m, {}).full.includes('Avoid these phrases'));
  assert.match(W.compose(rules, m, { sample: true }).short, /^Fictional sample/);
  assert.ok(!/^Fictional/.test(W.compose(rules, m, {}).short));
});

check('same input gives the same output', () => {
  const a = W.compose(W.buildRules(W.analyze(casual)), W.analyze(casual), {});
  const b = W.compose(W.buildRules(W.analyze(casual)), W.analyze(casual), {});
  assert.strictEqual(a.full, b.full);
});

if (failures) { console.log(failures + ' failed'); process.exit(1); }
console.log('all passed');
