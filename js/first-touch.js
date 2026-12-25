/* First-touch memory for sign-up links.
   Why: every sign-up link carries its own utm tags (which page, which button),
   so the tags a visitor ARRIVED with (a directory, a social post, an AI
   assistant) were lost at the click. This keeps the first arrival for this
   browser tab's visit (sessionStorage, as the app itself does) and adds it,
   at the moment of the click, to links that go to app.heistbrain.com as ft_*
   parameters. Links in the page source stay as written. The app already saves the full landing address at sign-up, so
   no app change is needed. Campaign tags, referrer host and first page only:
   nothing about the person. No network calls. */
(function () {
  'use strict';
  try {
    var KEY = 'heist_ft';
    var APP = 'https://app.heistbrain.com';
    var ft = null;
    try { ft = JSON.parse(window.sessionStorage.getItem(KEY) || 'null'); } catch (e) { ft = null; }
    if (!ft || typeof ft !== 'object' || !ft.t) {
      ft = { t: Date.now() };
      var q = new URLSearchParams(window.location.search);
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].forEach(function (k) {
        var v = q.get(k);
        if (v) ft[k.slice(4)] = v.slice(0, 40);
      });
      if (document.referrer) {
        try {
          var host = new URL(document.referrer).hostname;
          if (host && !/(^|\.)heistbrain\.com$/.test(host)) ft.ref = host.slice(0, 40);
        } catch (e) { /* unreadable referrer */ }
      }
      ft.page = window.location.pathname.slice(0, 60);
      try { window.sessionStorage.setItem(KEY, JSON.stringify(ft)); } catch (e) { /* storage off: this page only */ }
    }

    function decorate(a) {
      var href = a.getAttribute('href') || '';
      if (href.indexOf(APP) !== 0 || href.indexOf('ft_page=') !== -1) return;
      var u;
      try { u = new URL(href); } catch (e) { return; }
      ['source', 'medium', 'campaign', 'content', 'ref', 'page'].forEach(function (k) {
        if (ft[k]) u.searchParams.set('ft_' + k, ft[k]);
      });
      a.setAttribute('href', u.toString());
    }
    // At the click, so links added later (the line shown after copying
    // hashtags) are covered and the page source is never rewritten on load.
    function onIntent(e) {
      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (a) decorate(a);
    }
    ['pointerdown', 'click', 'auxclick', 'contextmenu'].forEach(function (ev) {
      document.addEventListener(ev, onIntent, true);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Enter') onIntent(e); }, true);
  } catch (e) { /* never break the page for tracking */ }
})();
