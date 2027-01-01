/** Checks for js/rebuild-custom-gpt.js. Run from the repo root: node scripts/check-rebuild-custom-gpt.js */
const assert = require('assert');
const W = require('../js/write-like-me.js');
const R = require('../js/rebuild-custom-gpt.js');

const answers = [
  'Subject: The quote you forgot to send. Most late quotes are not late because of price. They are late because nobody owned the next step. Pick one person today and give them the list.',
  'Here is a simple way to do it. Write down every open quote. Put a name beside each one. Call the oldest first, because that customer has waited the longest. Keep each call under five minutes.',
  '---',
  'Subject: Your busiest month starts now. Spring bookings open this week. Regular customers should hear it from you before they see it online. Send them a short note with three dates.',
  'Keep the note plain. Say what is open, what it costs and how to book. Leave out the discount. People who already trust you need a date more than they need a deal. Reply to each booking the same day.'
].join('\n\n');
let fail = 0;
const check = (n, f) => { try { f(); console.log('ok   ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n     ' + e.message); } };
const m = W.analyze(answers);
const rules = R.rules(m);

check('keeps answer patterns, drops personal-voice ones', () => {
  assert.ok(m.ok);
  const ids = rules.map((r) => r.id);
  assert.ok(ids.includes('rhythm') && ids.includes('emoji'));
  ['hallmarks', 'phrases', 'never', 'truth', 'preamble'].forEach((i) => assert.ok(!ids.includes(i), i));
});
check('instructions carry the job, remembered rules and facts rule', () => {
  const t = R.instructions(rules, { job: 'Write my weekly newsletter', audience: 'Garden centre customers', remembered: '- Always start with a subject line\n2) Never offer a discount\n\n' });
  assert.match(t, /# Your job\nWrite my weekly newsletter\./);
  assert.match(t, /- Always start with a subject line\.\n- Never offer a discount\./);
  assert.match(t, /Don't invent numbers/);
  assert.ok(!/my voice|how I write/i.test(t));
});
check('unticked rules stay out of both outputs', () => {
  const off = rules.map((r) => Object.assign({}, r, { on: r.id !== 'rhythm' }));
  const rule = rules.find((r) => r.id === 'rhythm').rule;
  assert.ok(!R.instructions(off, { job: 'x' }).includes(rule));
  assert.ok(!R.prompt(off, { job: 'x', answers }).includes(rule));
});
check('works from memory alone, with no saved answers', () => {
  const t = R.instructions([], { job: 'Write proposals', remembered: 'Keep to one page' });
  assert.ok(!t.includes('# Style'));
  assert.match(t, /Keep to one page\./);
});
check('prompt includes the answers, waits for replies and claims no recovery', () => {
  const t = R.prompt(rules, { job: 'x', answers });
  assert.ok(t.includes('The quote you forgot to send'));
  assert.match(t, /stop and wait for my reply/);
  assert.match(t, /Don't say you recovered/);
});
check('paragraph rule states the counted length', () => {
  const r = rules.find((x) => x.id === 'paragraphs');
  assert.ok(r.rule.includes('about ' + Math.round(m.avgParagraph) + ' sentence'), r.rule);
});
check('no em dashes in our own wording', () => {
  assert.ok(!/\u2014/.test(R.instructions(rules, { job: 'x' }) + R.prompt(rules, { job: 'x', answers })));
});
process.exit(fail ? 1 : 0);
