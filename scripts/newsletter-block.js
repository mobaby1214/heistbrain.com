/**
 * Newsletter sign-up: write the one sign-up form into every page that carries it.
 *
 * The form posts to the Heist app's own newsletter endpoint (plain HTML POST,
 * no JavaScript). The server refuses a sign-up without the consent box and
 * records the label wording as the consent shown, so the form lives HERE, in
 * one place, and pages get it from this script rather than by hand.
 *
 * What it does (all of it idempotent: a second run changes nothing):
 *   1. newsletter.html      the form between <!-- nl-form:start/end -->
 *   2. blog.html            the block inside .newsletter-section (replaces the old Formspree form)
 *   3. blog/*.html          the block after the closing trial call-to-action (.blog-post-cta)
 *   4. guides/*.html        the block after the closing trial call-to-action (.cta-box)
 *   5. every page with a block gets /css/newsletter.css and the label font in <head>
 *   6. footer "Company" column gets one "Newsletter" link, on every allowed page
 *
 * Pages this script must never write (other work and live tests need them
 * byte-identical) are listed in FORBIDDEN; it throws rather than touch one.
 * Redirect stubs under blog/ (no <article>) are skipped.
 *
 * Usage, from the marketing repo root:
 *   node scripts/newsletter-block.js           write
 *   node scripts/newsletter-block.js --check   exit 1 if any page is out of date
 *
 * To change the copy or the endpoint, edit the constants below and run it again.
 * To remove the block everywhere, see the pull request that added this file.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CHECK = process.argv.includes('--check');

// ---- The form (single source) ---------------------------------------------
const ACTION = 'https://app.heistbrain.com/newsletter/41cace1f-0a40-4cf7-af34-8113df2d92d3/subscribe';
// The server stores this sentence as the consent the person saw. Do not reword it here alone.
const CONSENT = 'I want to get this newsletter by email. I can unsubscribe at any time.';
const BUTTON = 'Send me the next issue';
const LABEL = 'Heist newsletter';
const PROMISE = 'One short email every Tuesday with one thing you can paste into Claude or ChatGPT so the draft sounds like you wrote it.';
const FINE = 'You&rsquo;ll get a confirmation email first. Only people who sign up here get the newsletter, and every issue has a one-click unsubscribe.';

const FORM = `<form class="nl-form" method="post" action="${ACTION}">
    <label class="nl-field-label" for="nl-email">Email address</label>
    <div class="nl-row">
      <input class="nl-input" type="email" id="nl-email" name="email" required autocomplete="email" inputmode="email" placeholder="you@example.com">
      <button class="nl-button" type="submit">${BUTTON}</button>
    </div>
    <div class="nl-hp" aria-hidden="true">
      <label for="nl-website">Leave this field empty</label>
      <input type="text" id="nl-website" name="website" tabindex="-1" autocomplete="off">
    </div>
    <label class="nl-consent" for="nl-consent"><input class="nl-check" type="checkbox" id="nl-consent" name="consent" value="yes" required><span>${CONSENT}</span></label>
  </form>
  <p class="nl-fine">${FINE}</p>`;

const FORM_START = '<!-- nl-form:start (written by scripts/newsletter-block.js) -->';
const FORM_END = '<!-- nl-form:end -->';
const BLOCK_START = '<!-- nl-block:start (written by scripts/newsletter-block.js) -->';
const BLOCK_END = '<!-- nl-block:end -->';
const HEAD_START = '<!-- nl-head:start (written by scripts/newsletter-block.js) -->';
const HEAD_END = '<!-- nl-head:end -->';

const BLOCK = `${BLOCK_START}
<section class="nl-block" data-theme="light" aria-label="Newsletter sign-up">
  <p class="nl-label">${LABEL}</p>
  <p class="nl-promise">${PROMISE}</p>
  ${FORM}
  <p class="nl-more"><a href="/newsletter">See what the first issues cover</a></p>
</section>
${BLOCK_END}`;

const HEAD = `${HEAD_START}
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/newsletter.css">
${HEAD_END}`;

// ---- Footer link -----------------------------------------------------------
const FOOTER_OLD = '<h4>Company</h4><a href="/about">About</a><a href="/blog">Blog</a><a href="mailto:support@heistbrain.com">Contact</a></div>';
const FOOTER_NEW = '<h4>Company</h4><a href="/about">About</a><a href="/blog">Blog</a><a href="/newsletter">Newsletter</a><a href="mailto:support@heistbrain.com">Contact</a></div>';

// ---- Guards ----------------------------------------------------------------
const FORBIDDEN_FILES = ['index.html', 'agent-inbox.html', 'pricing.html', 'founding.html'];
const FORBIDDEN_DIRS = ['for/', 'benchmarks/', 'hashtags/', 'vs/', 'tools/', 'pricing/'];
const isForbidden = (rel) => FORBIDDEN_FILES.includes(rel) || FORBIDDEN_DIRS.some((d) => rel.startsWith(d));

function walk(dir, out = []) {
    for (const name of fs.readdirSync(dir)) {
        if (name.startsWith('.') || name === 'node_modules' || name === 'scripts') continue;
        const full = path.join(dir, name);
        if (fs.statSync(full).isDirectory()) walk(full, out);
        else if (name.endsWith('.html')) out.push(path.relative(ROOT, full).replace(/\\/g, '/'));
    }
    return out;
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const between = (start, end) => new RegExp(`${escapeRe(start)}[\\s\\S]*?${escapeRe(end)}`);

// Replace a marked region, or fail loudly: a page that should carry one and
// does not is a bug, not something to skip.
function setRegion(html, start, end, content, rel) {
    const re = between(start, end);
    if (!re.test(html)) throw new Error(`${rel}: markers ${start} ... ${end} not found`);
    return html.replace(re, () => content);
}

// Insert the block after the LAST simple <div class="CLS">...</div> (the closing
// trial call-to-action), so the trial offer stays first.
function insertAfterCta(html, cls, rel) {
    if (between(BLOCK_START, BLOCK_END).test(html)) return setRegion(html, BLOCK_START, BLOCK_END, BLOCK, rel);
    const open = `<div class="${cls}">`;
    const at = html.lastIndexOf(open);
    if (at === -1) throw new Error(`${rel}: no ${open} to place the block after`);
    const close = html.indexOf('</div>', at);
    const inner = html.slice(at + open.length, close);
    if (close === -1 || inner.includes('<div')) throw new Error(`${rel}: ${open} is not a simple block`);
    const cut = close + '</div>'.length;
    return `${html.slice(0, cut)}\n\n${BLOCK}${html.slice(cut)}`;
}

function setHead(html, rel) {
    if (between(HEAD_START, HEAD_END).test(html)) return setRegion(html, HEAD_START, HEAD_END, HEAD, rel);
    // After case-file.css, so the block's rules load last (the bridge file's order rule).
    const anchor = '<link rel="stylesheet" href="/css/case-file.css">';
    if (!html.includes(anchor)) throw new Error(`${rel}: no case-file.css link to place the stylesheet after`);
    return html.replace(anchor, () => `${anchor}\n${HEAD}`);
}

// Only inside <footer>...</footer>.
function setFooterLink(html) {
    const a = html.indexOf('<footer');
    const b = html.indexOf('</footer>', a);
    if (a === -1 || b === -1) return html;
    const footer = html.slice(a, b);
    if (!footer.includes(FOOTER_OLD)) return html;
    return html.slice(0, a) + footer.replace(FOOTER_OLD, () => FOOTER_NEW) + html.slice(b);
}

// blog.html: first run swaps the old Formspree section body for the block.
const BLOG_OLD = /<h2>Don't miss the next play\.<\/h2>[\s\S]*?<p class="newsletter-fine">[^<]*<\/p>/;

const changed = [];
const skipped = [];
for (const rel of walk(ROOT).sort()) {
    if (isForbidden(rel)) continue;
    const before = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    let html = before;

    if (rel === 'newsletter.html') {
        html = setRegion(html, FORM_START, FORM_END, `${FORM_START}\n  ${FORM}\n  ${FORM_END}`, rel);
    } else if (rel === 'blog.html') {
        html = between(BLOCK_START, BLOCK_END).test(html)
            ? setRegion(html, BLOCK_START, BLOCK_END, BLOCK, rel)
            : html.replace(BLOG_OLD, () => BLOCK);
        if (!html.includes(BLOCK_START)) throw new Error(`${rel}: newsletter section not found`);
        html = setHead(html, rel);
    } else if (rel.startsWith('blog/') || rel.startsWith('guides/')) {
        if (!html.includes('<article')) {
            skipped.push(`${rel} (redirect stub, no article)`);
        } else {
            html = insertAfterCta(html, rel.startsWith('blog/') ? 'blog-post-cta' : 'cta-box', rel);
            html = setHead(html, rel);
        }
    }

    html = setFooterLink(html);

    if (html !== before) {
        if (isForbidden(rel)) throw new Error(`${rel}: refusing to write a protected page`);
        changed.push(rel);
        if (!CHECK) fs.writeFileSync(path.join(ROOT, rel), html);
    }
}

for (const s of skipped) console.log(`skipped: ${s}`);
if (CHECK) {
    if (changed.length) {
        console.error(`out of date (${changed.length}):\n  ${changed.join('\n  ')}\nRun: node scripts/newsletter-block.js`);
        process.exit(1);
    }
    console.log('newsletter block: every page is up to date');
} else {
    console.log(changed.length ? `wrote ${changed.length} file(s):\n  ${changed.join('\n  ')}` : 'nothing to change');
}
