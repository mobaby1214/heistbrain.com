/*
 * Write Like Me (tools/write-like-me.html)
 *
 * Reads writing samples in the visitor's browser and turns what it counts into
 * instructions for an AI assistant. No network calls, no AI model: every rule
 * is a count of the pasted text, shown beside the rule it produced.
 *
 * WLM.analyze(text)            -> measurements
 * WLM.buildRules(measurements) -> [{ id, group, rule, evidence, priority, on }]
 * WLM.compose(rules, m, opts)  -> { short, full }
 *
 * The same file runs in Node for the checks in scripts/check-write-like-me.js.
 */
(function (root) {
  'use strict';

  var STOP = new Set(('the a an and or but if then else when at by for with about against between into through during before after above below to from up down in out on off over under again further is are was were be been being have has had having do does did doing will would could should may might must can of this that these those i me my we us our you your he she it its they them their what which who whom whose as so than too very just only also not no yes here there need needs last most more some any all each every many much other others such same own come comes came keep keeps make makes made get gets got like want know think time times way ways well back even still first second third one two three four five how why where now onto because while without within really thing things going take takes give gives said says see look dont cant isnt its im ive youre thats were theyre didnt doesnt wont wasnt arent').split(' '));

  var ABBREV = /\b(e\.g|i\.e|etc|vs|mr|mrs|ms|dr|prof|inc|ltd|co|st|no|approx|fig)\./gi;

  // Words and phrases people commonly flag as AI filler. A term goes on the
  // "never use" list only when it does not appear in the visitor's own samples.
  var TELLS = [
    ['delve', /\bdelv(e|es|ed|ing)\b/], ['leverage', /\bleverag(e|es|ed|ing)\b/],
    ['unlock', /\bunlock(s|ed|ing)?\b/], ['elevate', /\belevat(e|es|ed|ing)\b/],
    ['seamless', /\bseamless(ly)?\b/], ['robust', /\brobust\b/],
    ['landscape', /\blandscape\b/], ['game-changer', /\bgame[- ]chang(er|ers|ing)\b/],
    ['in today\'s world', /\bin today's\b/], ['tapestry', /\btapestry\b/],
    ['realm', /\brealm\b/], ['harness', /\bharness(es|ed|ing)?\b/],
    ['foster', /\bfoster(s|ed|ing)?\b/], ['embark', /\bembark(s|ed|ing)?\b/],
    ['testament', /\btestament\b/], ['pivotal', /\bpivotal\b/],
    ['transformative', /\btransformative\b/], ['holistic', /\bholistic\b/],
    ['synergy', /\bsynerg(y|ies)\b/], ['empower', /\bempower(s|ed|ing)?\b/],
    ['revolutionize', /\brevolutioni[sz](e|es|ed|ing)\b/], ['supercharge', /\bsupercharg(e|es|ed|ing)\b/],
    ['cutting-edge', /\bcutting[- ]edge\b/], ['ever-evolving', /\bever[- ](evolving|changing)\b/],
    ['fast-paced', /\bfast[- ]paced\b/], ['dive into', /\b(deep )?div(e|es|ing) into\b/],
    ['navigate', /\bnavigat(e|es|ed|ing)\b/], ['moreover', /\bmoreover\b/],
    ['furthermore', /\bfurthermore\b/], ['in conclusion', /\bin conclusion\b/],
    ['it\'s important to note', /\bit(?:'s| is) (important|worth) (to note|noting)\b/],
    ['when it comes to', /\bwhen it comes to\b/], ['at the end of the day', /\bat the end of the day\b/],
    ['look no further', /\blook no further\b/], ['let\'s face it', /\blet's face it\b/]
  ];

  var HEDGES = /\b(i think|i guess|i suspect|maybe|perhaps|probably|might|sort of|kind of|in my experience|as far as i can tell|i could be wrong)\b/g;
  var INTENS = /\b(very|really|extremely|incredibly|absolutely|totally|super|truly|highly)\b/g;
  var CONTRACTION = /\b(?:[a-z]+n't|[a-z]+'(?:re|ll|ve|m|d)|(?:it|that|there|here|what|who|he|she|let|how|where)'s)\b/g;

  function round(n, d) { var p = Math.pow(10, d || 0); return Math.round(n * p) / p; }
  function per100(count, words) { return words ? (count / words) * 100 : 0; }
  function median(list) {
    if (!list.length) return 0;
    var s = list.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }
  function wordsOf(s) { return s.match(/[A-Za-z0-9]+(?:'[A-Za-z]+)*/g) || []; }
  function syllables(word) {
    var w = word.toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return 1;
    var n = w.replace(/[^aeiouy]+/g, ' ').trim().split(' ').filter(Boolean).length;
    if (w.length > 2 && w.charAt(w.length - 1) === 'e' && n > 1) n--;
    return Math.max(1, n);
  }
  function oneIn(share) { return Math.max(2, Math.round(1 / share)); }
  function list(items) {
    if (items.length < 2) return items.join('');
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  }

  function splitSentences(line) {
    // Dots inside tokens (3.5, heistbrain.com, e.g.) are not sentence ends.
    var safe = line.replace(ABBREV, function (m) { return m.replace(/\./g, '\u2024'); })
      .replace(/\.(?=[A-Za-z0-9])/g, '\u2024');
    var parts = safe.match(/[^.!?\u2026]+(?:[.!?\u2026]+["')\]]*|$)/g) || [];
    return parts.map(function (p) { return p.replace(/\u2024/g, '.').trim(); }).filter(function (p) { return /[A-Za-z0-9]/.test(p); });
  }

  function analyze(raw) {
    var text = String(raw || '').replace(/\r\n?/g, '\n').replace(/[\u2018\u2019\u02BC]/g, "'").replace(/[\u201C\u201D]/g, '"').trim();
    var allWords = wordsOf(text);
    var m = { ok: false, words: allWords.length };
    if (!allWords.length) { m.reason = text.length > 20 ? 'language' : 'empty'; return m; }
    var letters = (text.match(/[A-Za-z]/g) || []).length;
    var otherLetters = (text.match(/[^\x00-\x7F]/g) || []).length;
    if (letters < otherLetters) { m.reason = 'language'; return m; }
    if (allWords.length < 120) { m.reason = 'short'; return m; }

    var samples = text.split(/\n\s*(?:-{3,}|\*{3,}|={3,}|_{3,})\s*(?=\n|$)/).map(function (s) { return s.trim(); }).filter(function (s) { return wordsOf(s).length >= 12; });
    if (!samples.length) samples = [text];

    var sentences = [];   // { text, n, sample }
    var paragraphs = [];  // sentence counts
    var bullets = 0, headings = 0;
    var openings = [], endings = [];

    samples.forEach(function (sample, si) {
      var blocks = /\n\s*\n/.test(sample) ? sample.split(/\n\s*\n/) : sample.split(/\n/);
      var sampleSentences = [];
      blocks.forEach(function (block) {
        var count = 0;
        block.split('\n').forEach(function (line) {
          var l = line.trim();
          if (!l) return;
          var isBullet = /^(?:[-*\u2022\u2013]|\d{1,2}[.)])\s+/.test(l);
          if (isBullet) { bullets++; l = l.replace(/^(?:[-*\u2022\u2013]|\d{1,2}[.)])\s+/, ''); }
          l = l.replace(/^#{1,6}\s+/, '');
          var lineWords = wordsOf(l).length;
          if (!isBullet && lineWords <= 7 && !/[.!?\u2026:]["')\]]*$/.test(l)) { headings++; return; }
          splitSentences(l).forEach(function (s) {
            var n = wordsOf(s).length;
            if (!n) return;
            var item = { text: s, n: n, sample: si, bullet: isBullet };
            sentences.push(item); sampleSentences.push(item); count++;
          });
        });
        if (count) paragraphs.push(count);
      });
      if (sampleSentences.length) {
        openings.push(sampleSentences[0].text);
        endings.push(sampleSentences[sampleSentences.length - 1].text);
      }
    });

    if (sentences.length < 6) { m.reason = 'short'; return m; }

    var lower = text.toLowerCase();
    var words = allWords.length;
    var lengths = sentences.map(function (s) { return s.n; });
    var total = lengths.reduce(function (a, b) { return a + b; }, 0);
    var count = sentences.length;

    m.ok = true;
    m.thin = words < 300;
    m.samples = samples.length;
    m.sentences = count;
    m.lengths = lengths;
    m.avgSentence = total / count;
    m.medianSentence = median(lengths);
    m.shortShare = lengths.filter(function (n) { return n <= 8; }).length / count;
    m.longShare = lengths.filter(function (n) { return n >= 25; }).length / count;
    m.longest = Math.max.apply(null, lengths);
    m.fragmentShare = lengths.filter(function (n) { return n <= 3; }).length / count;
    m.paragraphs = paragraphs.length;
    m.avgParagraph = paragraphs.length ? paragraphs.reduce(function (a, b) { return a + b; }, 0) / paragraphs.length : 0;
    m.bullets = bullets;
    m.headings = headings;

    var syl = 0;
    allWords.forEach(function (w) { syl += syllables(w); });
    m.flesch = 206.835 - 1.015 * m.avgSentence - 84.6 * (syl / words);

    m.contractions = per100((lower.match(CONTRACTION) || []).length, words);
    var bases = allWords.map(function (w) { return w.toLowerCase().split("'")[0]; });
    var tally = function (set) { return bases.filter(function (b) { return set.indexOf(b) !== -1; }).length; };
    m.i = per100(tally(['i', 'my', 'me', 'mine', 'myself']), words);
    m.we = per100(tally(['we', 'our', 'us', 'ours', 'ourselves']), words);
    m.you = per100(tally(['you', 'your', 'yours', 'yourself']), words);

    m.questionShare = sentences.filter(function (s) { return /\?["')\]]*$/.test(s.text); }).length / count;
    m.exclaimShare = sentences.filter(function (s) { return /!["')\]]*$/.test(s.text); }).length / count;
    m.emDashes = (text.match(/\u2014|\s--\s|\s\u2013\s/g) || []).length;
    m.semicolons = (text.match(/;/g) || []).length;
    m.asides = (text.match(/\([^)]{3,}\)/g) || []).length;
    var emoji = [];
    try { emoji = text.match(new RegExp('\\p{Extended_Pictographic}', 'gu')) || []; } catch (e) { emoji = []; }
    m.emoji = emoji.length;
    m.openerShare = sentences.filter(function (s) { return /^["'(]*(and|but|so|or|yet|because)\b/i.test(s.text); }).length / count;
    m.hedges = per100((lower.match(HEDGES) || []).length, words);
    m.intensifiers = per100((lower.match(INTENS) || []).length, words);
    m.digits = per100((text.match(/\b\d[\d,.%]*\b/g) || []).length, words);

    // Words the writer returns to.
    var freq = {};
    allWords.forEach(function (w) {
      var k = w.toLowerCase();
      if (k.length > 3 && !STOP.has(k) && !STOP.has(k.replace(/'/g, '')) && k.indexOf("'") === -1 && !/^\d+$/.test(k)) freq[k] = (freq[k] || 0) + 1;
    });
    var minWord = words < 300 ? 2 : 3;
    m.hallmarks = Object.keys(freq).filter(function (k) { return freq[k] >= minWord; })
      .sort(function (a, b) { return freq[b] - freq[a] || a.localeCompare(b); }).slice(0, 8);

    // Phrases of two to four words that recur.
    var grams = {};
    sentences.forEach(function (s) {
      var ws = wordsOf(s.text.toLowerCase());
      for (var size = 2; size <= 4; size++) {
        for (var i = 0; i + size <= ws.length; i++) {
          var g = ws.slice(i, i + size);
          if (STOP.has(g[0]) || STOP.has(g[size - 1])) continue;
          var key = g.join(' ');
          grams[key] = (grams[key] || 0) + 1;
        }
      }
    });
    var minGram = words < 400 ? 2 : 3;
    var phraseKeys = Object.keys(grams).filter(function (k) { return grams[k] >= minGram; })
      .sort(function (a, b) { return grams[b] * b.split(' ').length - grams[a] * a.split(' ').length || a.localeCompare(b); });
    m.phrases = [];
    phraseKeys.forEach(function (k) {
      if (m.phrases.length >= 5) return;
      var dup = m.phrases.some(function (p) { return p.indexOf(k) !== -1 || k.indexOf(p) !== -1; });
      if (!dup) m.phrases.push(k);
    });

    m.tellsAbsent = TELLS.filter(function (t) { return !t[1].test(lower); }).map(function (t) { return t[0]; });
    m.tellsUsed = TELLS.filter(function (t) { return t[1].test(lower); }).map(function (t) { return t[0]; });

    // How pieces open and close (needs at least two samples to say anything).
    var kind = function (s) {
      if (/\?["')\]]*$/.test(s)) return 'question';
      if (/^["'(]*(i|i'm|i've|my|we|our)\b/i.test(s)) return 'personal';
      if (/^["'(]*\d/.test(s)) return 'number';
      return 'statement';
    };
    var majority = function (items) {
      var c = {};
      items.forEach(function (s) { var k = kind(s); c[k] = (c[k] || 0) + 1; });
      var top = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; })[0];
      return items.length >= 2 && c[top] / items.length > 0.5 ? { kind: top, n: c[top], of: items.length } : null;
    };
    m.opening = majority(openings);
    m.ending = majority(endings);

    // Example sentences: ordinary length, carry the writer's own vocabulary,
    // drawn from different parts of the text.
    var med = m.medianSentence;
    var scored = sentences.map(function (s, idx) {
      if (s.bullet || s.n < 7 || s.n > 30) return null;
      if (/https?:|www\.|@|\d{4,}/.test(s.text)) return null;
      var sl = s.text.toLowerCase();
      var hits = m.hallmarks.filter(function (h) { return sl.indexOf(h) !== -1; }).length;
      return { text: s.text, idx: idx, score: hits * 2 - Math.abs(s.n - med) / Math.max(med, 1) };
    }).filter(Boolean);
    m.examples = [];
    for (var third = 0; third < 3; third++) {
      var lo = Math.floor((count * third) / 3), hi = Math.floor((count * (third + 1)) / 3);
      var pool = scored.filter(function (s) { return s.idx >= lo && s.idx < hi; }).sort(function (a, b) { return b.score - a.score; });
      if (pool.length) m.examples.push(pool[0].text);
    }
    return m;
  }

  function readingLabel(flesch) {
    if (flesch >= 80) return 'conversational, easy to read aloud';
    if (flesch >= 65) return 'plain English';
    if (flesch >= 50) return 'moderately complex';
    return 'more complex';
  }

  function buildRules(m) {
    var rules = [];
    var add = function (id, group, rule, evidence, priority, on) {
      rules.push({ id: id, group: group, rule: rule, evidence: evidence, priority: priority, on: on !== false });
    };
    var avg = Math.round(m.avgSentence);
    var pct = function (share) { return Math.round(share * 100) + '%'; };

    // Rhythm
    var rhythm = 'Average about ' + avg + ' words a sentence.';
    if (m.shortShare >= 0.3) rhythm += ' About ' + Math.round(m.shortShare * 10) + ' in 10 are 8 words or fewer. Let the rest run longer, and don\'t string several very short sentences together.';
    if (m.longShare >= 0.2) rhythm += ' Let some run past 25 words.';
    else if (m.longShare <= 0.05) rhythm += ' Almost never go past 25 words.';
    add('rhythm', 'Rhythm', rhythm,
      'Average ' + round(m.avgSentence, 1) + ' words. ' + pct(m.shortShare) + ' of sentences are 8 words or fewer, ' + pct(m.longShare) + ' are 25 or more. Longest: ' + m.longest + '.', 1);

    if (m.fragmentShare >= 0.05) add('fragments', 'Rhythm', 'Use the odd one- to three-word sentence for emphasis.', pct(m.fragmentShare) + ' of sentences are three words or fewer.', 6);

    if (m.paragraphs >= 3) {
      var para = m.avgParagraph <= 2.2 ? 'Keep paragraphs to one or two sentences.' : m.avgParagraph <= 4.2 ? 'Keep paragraphs to three or four sentences.' : 'Write full paragraphs of about ' + Math.round(m.avgParagraph) + ' sentences.';
      add('paragraphs', 'Rhythm', para, m.paragraphs + ' paragraphs, ' + round(m.avgParagraph, 1) + ' sentences each on average.', 4);
    }

    if (m.openerShare >= 0.06) add('openers', 'Rhythm', 'Starting a sentence with And, But or So is fine.', pct(m.openerShare) + ' of sentences start that way.', 7);

    // Person
    var person = [];
    if (m.i >= 1 && m.i >= m.we) person.push('Write in the first person, as "I".');
    else if (m.we >= 1) person.push('Speak as "we".');
    if (m.you >= 1.2) person.push('Talk straight to the reader as "you".');
    if (!person.length) person.push(m.you < 0.3 && m.i < 0.3 && m.we < 0.3 ? 'Stay in the third person. Don\'t address the reader directly.' : 'Use "I" and "you" lightly.');
    add('person', 'Point of view', person.join(' '),
      'Per 100 words: I/my ' + round(m.i, 1) + ', we/our ' + round(m.we, 1) + ', you/your ' + round(m.you, 1) + '.', 2);

    if (m.contractions >= 1.5) add('contractions', 'Point of view', 'Use contractions: don\'t, it\'s, you\'re.', round(m.contractions, 1) + ' contractions per 100 words.', 3);
    else if (m.contractions < 0.3) add('contractions', 'Point of view', 'Prefer to avoid contractions unless the task calls for them.', round(m.contractions, 1) + ' contractions per 100 words.', 3);
    else add('contractions', 'Point of view', 'Use a contraction now and then, not in every sentence.', round(m.contractions, 1) + ' contractions per 100 words.', 5);

    add('reading', 'Point of view', 'Keep the wording ' + readingLabel(m.flesch) + '.', 'Flesch reading ease ' + Math.round(m.flesch) + ' (higher is easier; 60 to 70 is plain English).', 5);

    if (m.hedges >= 0.6) add('hedges', 'Point of view', 'Say "I think" or "probably" when something isn\'t certain.', round(m.hedges, 1) + ' hedging phrases per 100 words.', 8);
    if (m.intensifiers < 0.2) add('intensifiers', 'Point of view', 'Skip intensifiers such as very, really and extremely.', round(m.intensifiers, 1) + ' per 100 words.', 6);
    if (m.digits >= 1) add('numbers', 'Point of view', 'Use a specific number where there is one.', round(m.digits, 1) + ' figures per 100 words.', 8);

    // Punctuation
    if (m.questionShare >= 0.08) add('questions', 'Punctuation', 'Ask the reader a question now and then, about one sentence in ' + oneIn(m.questionShare) + '.', pct(m.questionShare) + ' of sentences are questions.', 5);
    else if (m.questionShare === 0 && m.sentences >= 15) add('questions', 'Punctuation', 'Prefer to avoid rhetorical questions unless the task calls for them.', 'No questions in ' + m.sentences + ' sentences.', 6);

    if (m.exclaimShare === 0) add('exclaim', 'Punctuation', 'Prefer to avoid exclamation marks unless the task calls for them.', 'None in ' + m.sentences + ' sentences.', 3);
    else if (m.exclaimShare >= 0.05) add('exclaim', 'Punctuation', 'Exclamation marks are fine, about one sentence in ' + oneIn(m.exclaimShare) + '.', pct(m.exclaimShare) + ' of sentences end with one.', 6);
    else add('exclaim', 'Punctuation', 'At most one exclamation mark in a piece.', pct(m.exclaimShare) + ' of sentences end with one.', 6);

    var dashRate = (m.emDashes / m.words) * 1000;
    if (m.emDashes === 0) add('dashes', 'Punctuation', 'Prefer to avoid em dashes unless the task calls for them.', 'None in ' + m.words + ' words.', 2);
    else add('dashes', 'Punctuation', dashRate >= 6 ? 'Dashes are part of how I write. Use them freely.' : 'A dash now and then is fine. Not in every paragraph.', m.emDashes + ' in ' + m.words + ' words.', 7);

    if (m.semicolons === 0) add('semicolons', 'Punctuation', 'Prefer to avoid semicolons unless the task calls for them.', 'None in ' + m.words + ' words.', 5);
    if ((m.asides / m.words) * 1000 >= 3) add('asides', 'Punctuation', 'Drop in a short aside in brackets now and then.', m.asides + ' bracketed asides.', 8);

    if (m.emoji === 0) add('emoji', 'Punctuation', 'Prefer to avoid emoji unless the task calls for them.', 'None in the samples.', 4);
    else add('emoji', 'Punctuation', 'Emoji are fine in small doses.', m.emoji + ' in ' + m.words + ' words.', 7);

    // Shape
    if (m.bullets >= 3) add('lists', 'Shape', 'Short bullet lists are fine where they help.', m.bullets + ' list lines in the samples.', 7);
    else if (m.words >= 250) add('lists', 'Shape', 'Prefer sentences and paragraphs. Avoid bullet lists unless the task calls for them.', m.bullets + ' list lines in ' + m.words + ' words.', 4);
    if (m.headings === 0 && m.words >= 250) add('headings', 'Shape', 'Prefer to avoid headings and bold labels in a short piece unless the task calls for them.', 'None in the samples.', 7);

    var openText = { question: 'Open with a question.', personal: 'Open with a relevant personal observation only if I supplied one.', number: 'Open with a verified number when relevant.', statement: 'Open with a plain statement. No warm-up line.' };
    if (m.opening) add('opening', 'Shape', openText[m.opening.kind], m.opening.n + ' of ' + m.opening.of + ' pieces open this way.', 6);
    if (m.ending && m.ending.kind === 'question') add('ending', 'Shape', 'End with a question to the reader.', m.ending.n + ' of ' + m.ending.of + ' pieces end with one.', 7);
    else if (m.ending && m.ending.kind === 'statement') add('ending', 'Shape', 'End on a plain statement. No summary line, no sign-off question.', m.ending.n + ' of ' + m.ending.of + ' pieces end this way.', 8);

    // Words
    if (m.hallmarks.length >= 3) add('hallmarks', 'Words', 'Topic words that recur in my samples: ' + m.hallmarks.join(', ') + '. Treat them as suggestions, not requirements.', 'The most repeated words in the samples, common words left out. They may reflect the topic more than the voice.', 9);
    if (m.phrases.length) add('phrases', 'Words', 'Phrases that recur in my samples: ' + m.phrases.map(function (p) { return '"' + p + '"'; }).join(', ') + '. Treat them as suggestions, not requirements.', 'Each appears more than once.', 8);
    if (m.tellsAbsent.length) add('never', 'Words', 'Avoid these phrases unless they fit the task: ' + m.tellsAbsent.slice(0, 16).join(', ') + '.',
      'Not found in these samples; absence does not establish a preference.' + (m.tellsUsed.length ? ' Left off because the samples use ' + (m.tellsUsed.length > 1 ? 'them' : 'it') + ': ' + list(m.tellsUsed.slice(0, 6)) + '.' : ''), 9, false);

    // Standing rules (not measured)
    add('truth', 'Standing rules', 'Use only the facts I give you. Never invent numbers, quotes, experiences, reactions, results or offers. If an essential detail is missing, ask me before drafting.', 'General writing rule added by Heist. Not measured from your writing.', 0);
    add('preamble', 'Standing rules', 'Once you have what you need, return only the draft, at the length I asked for.', 'General writing rule added by Heist. Not measured from your writing.', 3);
    return rules;
  }

  var CHECK = 'Check the draft against these preferences before returning it.';

  function header(m, opts) {
    var lines = [];
    if (opts.sample) lines.push('Fictional sample. These rules come from demo text, not from my writing.');
    lines.push('Write in my voice.');
    if (opts.role) lines.push('About me: ' + opts.role.replace(/\s+/g, ' ').trim().replace(/\.$/, '') + '.');
    if (opts.audience) lines.push('I write for: ' + opts.audience.replace(/\s+/g, ' ').trim().replace(/\.$/, '') + '.');
    lines.push('These suggested rules come from patterns in writing samples and general writing guidance. Use them as preferences, adapting to the task and audience.');
    return lines;
  }

  function compose(rules, m, opts) {
    opts = opts || {};
    var limit = opts.limit || 1500;
    var active = rules.filter(function (r) { return r.on; });
    var head = header(m, opts);

    // Full: grouped, with examples.
    var groups = [];
    active.forEach(function (r) { if (groups.indexOf(r.group) === -1) groups.push(r.group); });
    var full = ['# How to write as me', ''].concat(head, ['']);
    groups.forEach(function (g) {
      full.push('## ' + g);
      active.filter(function (r) { return r.group === g; }).forEach(function (r) { full.push('- ' + r.rule); });
      full.push('');
    });
    if (opts.examples !== false && m.examples.length) {
      full.push('## Sentences I wrote');
      full.push('Match style, not facts. Do not copy these sentences or assume their claims apply.');
      m.examples.forEach(function (e) { full.push('- "' + e.replace(/"/g, "'") + '"'); });
      full.push('');
    }
    full.push(CHECK);

    // Short: most important rules first, inside the character limit.
    var shortHead = head.join(' ');
    var picked = [];
    var length = shortHead.length + 1 + CHECK.length + 1;
    active.slice().sort(function (a, b) { return a.priority - b.priority; }).forEach(function (r) {
      var cost = r.rule.length + 3;
      if (length + cost <= limit) { picked.push(r); length += cost; }
    });
    picked.sort(function (a, b) { return rules.indexOf(a) - rules.indexOf(b); });
    var short = shortHead + '\n' + picked.map(function (r) { return '- ' + r.rule; }).join('\n') + '\n' + CHECK;

    return { short: short, full: full.join('\n'), shortCount: picked.length, activeCount: active.length };
  }

  var api = { analyze: analyze, buildRules: buildRules, compose: compose };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WLM = api;
})(typeof window !== 'undefined' ? window : this);
