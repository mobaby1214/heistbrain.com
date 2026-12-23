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
    '    <div class="fg-demo" aria-hidden="true">',
    '      <div class="fg-demo__chat"><span class="fg-demo__who">You, in Claude or ChatGPT</span>Plan next week&rsquo;s posts about my spring workshop. Use my voice.</div>',
    '      <div class="fg-demo__card">',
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
    '      <p class="fg-small">7 days free. No credit card required.</p>',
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
    '    <li><span class="fg-steps__n">03</span><span class="fg-steps__t">Approve what is good</span><span class="fg-steps__d">Drafts wait for your review. Publish articles to a blog Heist hosts for you, your own domain or WordPress.</span></li>',
    '  </ol>',
    '  <div class="fg-actions">',
    '    <a href="' + signupHref + '" class="fg-btn" data-fg-cta="signup" data-fg-place="end">Start free trial &rarr;</a>',
    '    <a href="/tools/write-like-me.html" class="fg-link" data-fg-cta="write-like-me" data-fg-place="end">Or start smaller: free writing instructions for your AI</a>',
    '  </div>',
    '  <p class="fg-small">7 days free. No credit card required. The AI chat connection is part of the trial. Heist does not post to Instagram, Facebook or TikTok for new accounts today, so for those you copy the approved draft across yourself.</p>',
    '</section>',
    '<!-- /fg:bridge-end -->'
  ].join('\n');
}

function strip(html) {
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

/* Three key figures for the hero, read from the first table on the page
   ("Benchmarks at a glance": metric, value, note). */
function statStrip(html) {
  const table = html.match(/<div class="compare-table">[\s\S]*?<\/table>/);
  if (!table) return '';
  const rows = [];
  const re = /<tr><td class="feature">([\s\S]*?)<\/td><td class="h">([\s\S]*?)<\/td><td class="j">([\s\S]*?)<\/td><\/tr>/g;
  let m;
  while ((m = re.exec(table[0])) && rows.length < 3) {
    const value = strip(m[2]);
    if (value.length > 14) continue;
    rows.push({ label: strip(m[1]), value: value, note: strip(m[3]) });
  }
  if (rows.length < 3) return '';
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

  // Key figures (benchmark pages with a three-column first table)
  if (section === 'benchmarks' && !/index\.html$/.test(rel)) {
    const stats = statStrip(out);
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

  let changed = 0, skipped = 0, failed = 0;
  pages.forEach(function (rel) {
    const frozen = FROZEN[rel] && !release.includes(rel);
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
