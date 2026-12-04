#!/usr/bin/env node
// Inserts the Heist Pixel snippet before </head> in every .html page that
// doesn't have it yet. Idempotent: pages already carrying the key are skipped.
// Site key = the www.heistbrain.com row in Heist Settings > Website & Blog Analytics.
// The endpoint is set explicitly because pixel.js otherwise posts to
// location.origin (heistbrain.com), not app.heistbrain.com.
const fs = require('fs');
const path = require('path');

const KEY = 'inrn9tchl5db';
const MARK = '__HEIST_PIXEL_SITE_KEY';
const SNIPPET =
  '<script>window.__HEIST_PIXEL_SITE_KEY="' + KEY + '";' +
  'window.__HEIST_PIXEL_ENDPOINT="https://app.heistbrain.com/api/track/pageview";</script>\n' +
  '<script async src="https://app.heistbrain.com/pixel.js"></script>\n';
const SKIP = new Set(['.git', 'node_modules', '.github', '.claude']);

let changed = 0, skipped = 0, nohead = 0;
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p); continue; }
    if (!e.name.endsWith('.html')) continue;
    const html = fs.readFileSync(p, 'utf8');
    if (html.includes(MARK)) { skipped++; continue; }
    const i = html.search(/<\/head>/i);
    if (i < 0) { nohead++; continue; }
    fs.writeFileSync(p, html.slice(0, i) + SNIPPET + html.slice(i));
    changed++;
  }
}
walk(process.argv[2] || '.');
console.log(`heist-pixel: injected ${changed}, already had it ${skipped}, no </head> ${nohead}`);
