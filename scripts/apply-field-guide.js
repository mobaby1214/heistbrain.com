#!/usr/bin/env node
/* Apply the Field Guide look and the "bridge" panels to the reference pages
   (benchmarks and hashtags). See css/field-guide.css for what it is.

   Usage:
     node scripts/apply-field-guide.js              apply to every page that is not frozen
     node scripts/apply-field-guide.js --check      report what would change, write nothing
     node scripts/apply-field-guide.js --release benchmarks/tiktok-views.html [more...]
                                                    apply to a frozen page once its test has ended
     node scripts/apply-field-guide.js --preview DIR
                                                    write converted copies of the FROZEN pages into DIR
                                                    (for review pictures; the live files are not touched)

   Running it twice is safe: a converted page has its panels replaced in place.

   FROZEN pages are part of running tests and must stay byte-identical until
   the date shown. Remove a page from the list (or pass --release) only after
   that date and after the thread that owns the test has read its result. */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

const FROZEN = {
  'benchmarks/tiktok-views.html': '2027-01-03',
  'benchmarks/instagram-follower-growth.html': '2027-01-03',
  'benchmarks/youtube-ctr.html': '2027-01-06',
  'benchmarks/linkedin-engagement.html': '2027-01-18',
  'benchmarks/facebook-reach.html': '2027-01-19'
};

const FONT_OLD = 'family=Schibsted+Grotesk:wght@400..900&display=swap';
const FONT_NEW = 'family=Schibsted+Grotesk:wght@400..900&family=Newsreader:ital,wght@1,500&display=swap';
const CSS_ANCHOR = '<link rel="stylesheet" href="/css/case-file.css">';
const CSS_LINK = '<link rel="stylesheet" href="/css/field-guide.css">';
const JS_TAG = '<script src="/js/field-guide.js" defer></script>';

const COPY = {
  benchmarks: {
    midTitle: 'You have the number. The work is the posts behind it.',
    // Pages that say there is no single honest number get their own opening.
    midTitleFor: {
      'benchmarks/content-roi.html': 'You have the honest math. The work is the posts behind it.',
      'benchmarks/youtube-subscriber-growth.html': 'You have the milestones. The work is the videos and posts behind them.'
    }
  },
  hashtags: {
    midTitle: 'You have the hashtags. Now the posts they go on.'
  }
};

function esc(s) {
  return String(s).replace(/&(?!(?:[a-z]+|#\d+);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function demo() {
  return [
    '    <div class="fg-demo">',
    '      <div class="fg-demo__chat" aria-hidden="true"><span class="fg-demo__who">You, in Claude or ChatGPT</span>Plan next week&rsquo;s posts about my spring workshop. Use my voice.</div>',
    '      <div class="fg-demo__card" aria-hidden="true">',
    '        <div class="fg-demo__head"><span>Heist &middot; Review</span><span>3 drafts</span></div>',
    '        <div class="fg-demo__row"><span class="fg-demo__day">Tue</span><span><span class="fg-demo__title">The question every new client asks first</span><br><span class="fg-demo__pill">Waiting for your OK</span></span></div>',
    '        <div class="fg-demo__row"><span class="fg-demo__day">Thu</span><span><span class="fg-demo__title">What the workshop covers, in plain words</span><br><span class="fg-demo__pill">Waiting for your OK</span></span></div>',
    '        <div class="fg-demo__row"><span class="fg-demo__day">Sat</span><span><span class="fg-demo__title">Three seats left: who it is for</span><br><span class="fg-demo__pill">Waiting for your OK</span></span></div>',
    '      </div>',
    '      <div class="fg-demo__cap">Illustration with sample content. Every draft waits for your review unless you choose automatic approval.</div>',
    '    </div>'
  ].join('\n');
}

function bridgeMid(section, signupHref, rel) {
  const title = (COPY[section].midTitleFor || {})[rel] || COPY[section].midTitle;
  return [
    '<!-- fg:bridge-mid -->',
    '  <aside class="fg-bridge" aria-label="About Heist">',
    '    <div>',
    '      <p class="fg-bridge__eyebrow">If you write with Claude or ChatGPT</p>',
    '      <h3>' + title + '</h3>',
    '      <p>Heist keeps your voice, your audience and your content calendar in one place, and connects to the AI chat you already use. Ask for next week&rsquo;s posts there. The drafts are written from your saved voice and wait in Heist for your OK.</p>',
    '      <div class="fg-actions">',
    '        <a href="' + signupHref + '" class="fg-btn" data-fg-cta="signup" data-fg-place="mid">Start free trial &rarr;</a>',
    '        <a href="/agent-inbox" class="fg-link" data-fg-cta="agent-inbox" data-fg-place="mid">See it work in a chat</a>',
    '      </div>',
    '      <p class="fg-small">7 days free. No credit card required. You post approved social drafts yourself.</p>',
    '    </div>',
    demo(),
    '  </aside>',
    '<!-- /fg:bridge-mid -->'
  ].join('\n');
}

function bridgeEnd(signupHref) {
  return [
    '<!-- fg:bridge-end -->',
    '<section class="fg-close" aria-label="How Heist works">',
    '  <p class="fg-close__eyebrow">How Heist works</p>',
    '  <h3>Stop starting every post from a blank chat.</h3>',
    '  <p>If you already use Claude or ChatGPT for your content, Heist is the part it is missing: a memory of your brand, and a calendar to put the work on.</p>',
    '  <ol class="fg-steps">',
    '    <li><span class="fg-steps__n">01</span><span class="fg-steps__t">Save your voice once</span><span class="fg-steps__d">Tell Heist about your business, your audience and how you write.</span></li>',
    '    <li><span class="fg-steps__n">02</span><span class="fg-steps__t">Ask in the chat you use</span><span class="fg-steps__d">Connect Heist to Claude or ChatGPT and ask for a week of posts or an article.</span></li>',
    '    <li><span class="fg-steps__n">03</span><span class="fg-steps__t">Approve what is good</span><span class="fg-steps__d">Drafts wait for your review. Publish articles to a blog Heist hosts for you, your own domain or a WordPress site you connect.</span></li>',
    '  </ol>',
    '  <div class="fg-actions">',
    '    <a href="' + signupHref + '" class="fg-btn" data-fg-cta="signup" data-fg-place="end">Start free trial &rarr;</a>',
    '    <a href="/tools/write-like-me.html" class="fg-link" data-fg-cta="write-like-me" data-fg-place="end">Or start smaller: free writing instructions for your AI</a>',
    '  </div>',
    '  <p class="fg-small">7 days free. No credit card required. The AI chat connection is part of the trial; <a href="/pricing">pricing</a> shows which plans include it afterwards. Tested with Claude, including its free plan, and with ChatGPT Plus. Heist does not post to Instagram, Facebook, TikTok, LinkedIn or YouTube for new accounts today, so you copy approved social drafts across yourself.</p>',
    '</section>',
    '<!-- /fg:bridge-end -->'
  ].join('\n');
}

function strip(html) {
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

/* Three key figures for the hero, read from the first table on the page
   ("Benchmarks at a glance": metric, value, note). */
/* Which rows to show where the first three are not the headline figures, or
   where a figure needs its unit said in the label. row = index in the first
   table; value, label and note replace the table's text when given. */
const STATS_FOR = {
  'benchmarks/linkedin-post-length.html': [
    { row: 0, value: '1,301-2,500', label: 'Characters: the sweet spot for most posts' },
    { row: 3, value: '2.67%', label: 'Engagement rate at 2,001-2,500 characters' },
    { row: 5, value: '~210', label: 'Characters shown before "see more" on desktop', note: 'About 140 on mobile' }
  ],
  'benchmarks/blog-post-length.html': [
    { row: 0, value: '1,333', label: 'Words in the average published blog post' },
    { row: 1, value: '1,447', label: 'Words in the average top-10 Google result' },
    { row: 3, value: '1,500-2,500', label: 'Words: the sweet spot (our guidance)' }
  ],
  'benchmarks/twitter-engagement.html': [{ row: 0 }, { row: 1 }, { row: 3 }],
  'benchmarks/tiktok-views.html': [
    { row: 0, label: 'Average views per post, 1K-5K followers' },
    { row: 1, label: 'Average views per post, 5K-10K followers' },
    { row: 2, label: 'Average views per post, 10K-50K followers' }
  ],
  'benchmarks/instagram-follower-growth.html': [
    { row: 0, label: 'Follower growth in 2025, 1-5K accounts' },
    { row: 1, label: 'Follower growth in 2025, 5-10K accounts' },
    { row: 2, label: 'Follower growth in 2025, 10-50K accounts' }
  ]
};

function statStrip(html, rel) {
  const table = html.match(/<div class="compare-table">[\s\S]*?<\/table>/);
  if (!table) return '';
  const all = [];
  const re = /<tr><td class="feature">([\s\S]*?)<\/td><td class="h">([\s\S]*?)<\/td><td class="j">([\s\S]*?)<\/td><\/tr>/g;
  let m;
  while ((m = re.exec(table[0]))) all.push({ label: strip(m[1]), value: strip(m[2]), note: strip(m[3]) });
  let rows;
  if (STATS_FOR[rel]) {
    rows = STATS_FOR[rel].map(function (o) {
      const base = all[o.row];
      if (!base) return null;
      return { value: o.value || base.value, label: o.label || base.label, note: o.note || base.note };
    }).filter(Boolean);
  } else {
    // Default: the first three rows, only for a Metric / Value / Notes table with short values.
    const heads = (table[0].match(/<th>[\s\S]*?<\/th>/g) || []).map(strip).join('|').toLowerCase();
    if (heads !== 'metric|value|notes') return '';
    rows = all.slice(0, 3);
  }
  if (rows.length < 3 || rows.some(function (r) { return r.value.length > 12; })) return '';
  const cells = rows.map(function (r) {
    return '      <div class="fg-stat"><div class="fg-stat__num">' + esc(r.value) + '</div><div class="fg-stat__label">' + esc(r.label) + '</div><div class="fg-stat__note">' + esc(r.note) + '</div></div>';
  });
  return ['<!-- fg:stats -->', '    <div class="fg-stats">', cells.join('\n'), '    </div>', '<!-- /fg:stats -->'].join('\n');
}

function replaceBlock(html, name, block) {
  const re = new RegExp('<!-- fg:' + name + ' -->[\\s\\S]*?<!-- /fg:' + name + ' -->');
  return re.test(html) ? html.replace(re, function () { return block; }) : null;
}

function convert(rel, html) {
  const section = rel.split('/')[0];
  const notes = [];
  let out = html;

  const signup = out.match(/href="(https:\/\/app\.heistbrain\.com\/\?[^"]*utm_content=(?:benchmarks|hashtags)-[a-z0-9-]+#signup)"(?![^>]*nav-cta)/g);
  const bodySignup = (signup || []).map(function (s) { return s.slice(6, -1); }).filter(function (h) { return !/-nav#signup$/.test(h); })[0];
  if (!bodySignup) return { error: 'no body sign-up link found' };

  // Theme and assets
  if (out.includes('<body data-theme="dark">')) out = out.replace('<body data-theme="dark">', '<body data-theme="light" class="fg">');
  else if (!out.includes('<body data-theme="light" class="fg">')) return { error: 'unexpected <body> tag' };
  if (!out.includes(FONT_NEW)) {
    if (!out.includes(FONT_OLD)) return { error: 'font link not found' };
    out = out.replace(FONT_OLD, FONT_NEW);
  }
  if (!out.includes(CSS_LINK)) {
    if (!out.includes(CSS_ANCHOR)) return { error: 'case-file.css link not found' };
    out = out.replace(CSS_ANCHOR, CSS_ANCHOR + '\n' + CSS_LINK);
  }
  if (!out.includes(JS_TAG)) out = out.replace('</body>', JS_TAG + '\n</body>');

  // Breadcrumb: the section link pointed at a sibling page instead of the index
  out = out.replace(/(<div class="breadcrumb"><a href="\/">Home<\/a> &rsaquo; <a href=")\/(benchmarks|hashtags)\/[a-z0-9-]+\.html(">)/, '$1/$2/$3');

  out = out.replace(/("name":"(?:Hashtags|Benchmarks)","item":"https:\/\/heistbrain\.com\/(?:hashtags|benchmarks)\/)[a-z0-9-]+\.html"/, '$1"');
  if (rel === 'benchmarks/twitter-engagement.html') out = out.replace('&rsaquo; Average XEngagement Rate (2026)</div>', '&rsaquo; Average X Engagement Rate (2026)</div>');

  // Key figures (benchmark pages with a three-column first table)
  if (section === 'benchmarks' && !/index\.html$/.test(rel)) {
    const stats = statStrip(out, rel);
    if (stats) {
      const replaced = replaceBlock(out, 'stats', stats);
      if (replaced) out = replaced;
      else out = out.replace(/(<p class="lede">[\s\S]*?<\/p>)/, function (all) { return all + '\n' + stats; });
    } else notes.push('no key figures (first table is not metric/value/note)');
  }

  // Mid-article bridge
  const mid = bridgeMid(section, bodySignup, rel);
  let r = replaceBlock(out, 'bridge-mid', mid);
  if (r) out = r;
  else if (/<aside class="cta-box cta-inline"[\s\S]*?<\/aside>/.test(out)) out = out.replace(/[ \t]*<aside class="cta-box cta-inline"[\s\S]*?<\/aside>/, function () { return mid; });
  else notes.push('no mid-article box to replace');

  // Closing panel
  const end = bridgeEnd(bodySignup);
  r = replaceBlock(out, 'bridge-end', end);
  if (r) out = r;
  else if (/<div class="cta-box">[\s\S]*?<\/div>/.test(out)) out = out.replace(/<div class="cta-box">[\s\S]*?<\/div>/, function () { return end; });
  else return { error: 'no closing box to replace' };

  return { html: out, notes: notes };
}

function main() {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const previewAt = args.indexOf('--preview');
  const previewDir = previewAt >= 0 ? path.resolve(args[previewAt + 1]) : null;
  const releaseAt = args.indexOf('--release');
  const release = releaseAt >= 0 ? args.slice(releaseAt + 1).filter(function (a) { return !a.startsWith('--'); }) : [];

  const pages = [];
  ['benchmarks', 'hashtags'].forEach(function (dir) {
    fs.readdirSync(path.join(ROOT, dir)).filter(function (f) { return f.endsWith('.html'); }).sort().forEach(function (f) { pages.push(dir + '/' + f); });
  });

  if (previewAt >= 0 && !args[previewAt + 1]) { console.error('--preview needs a folder'); process.exit(1); }
  const today = new Date().toISOString().slice(0, 10);
  release.forEach(function (rel) {
    if (!pages.includes(rel)) { console.error('unknown page for --release: ' + rel); process.exit(1); }
    if (FROZEN[rel] && FROZEN[rel] > today) console.warn('WARNING: ' + rel + ' is frozen until ' + FROZEN[rel] + ' and today is ' + today + '. Releasing it early changes a page that is part of a running test.');
  });

  let changed = 0, skipped = 0, failed = 0;
  pages.forEach(function (rel) {
    // A page that was released once (it already carries the Field Guide class) stays released.
    const released = release.includes(rel) || fs.readFileSync(path.join(ROOT, rel), 'utf8').includes('<body data-theme="light" class="fg">');
    const frozen = FROZEN[rel] && !released;
    if (previewDir ? !frozen : frozen) {
      if (!previewDir) { console.log('frozen until ' + FROZEN[rel] + ': ' + rel); skipped++; }
      return;
    }
    const file = path.join(ROOT, rel);
    const before = fs.readFileSync(file, 'utf8');
    const res = convert(rel, before);
    if (res.error) { console.error('FAILED ' + rel + ': ' + res.error); failed++; return; }
    if (res.html !== before) {
      changed++;
      if (previewDir) {
        const target = path.join(previewDir, rel);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, res.html);
      } else if (!check) fs.writeFileSync(file, res.html);
    }
    console.log((res.html !== before ? (check ? 'would change ' : previewDir ? 'preview ' : 'changed ') : 'unchanged ') + rel + (res.notes.length ? '  (' + res.notes.join('; ') + ')' : ''));
  });
  console.log('\n' + changed + ' ' + (check ? 'to change' : 'written') + ', ' + skipped + ' frozen, ' + failed + ' failed');
  if (failed) process.exit(1);
}

main();
