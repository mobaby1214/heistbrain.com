/* Field Guide pages (benchmarks, hashtags): copy buttons for hashtag sets and
   click events for the "bridge" panels. No network calls of its own; events
   go to the GA tag already on the page, if it loaded. */
(function () {
  'use strict';
  var body = document.body;
  if (!body || !body.classList.contains('fg')) return;
  body.classList.add('fg-js');

  function track(name, params) {
    if (typeof window.gtag !== 'function') return;
    params = params || {};
    params.page_path = window.location.pathname;
    window.gtag('event', name, params);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy') ? resolve() : reject(); } catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }

  // After the first copy on a hashtag page, offer the next step once: a first
  // post. Hashtag pages only, so the benchmark pages keep their own tests.
  var nextShown = false;
  function offerNextStep(bar) {
    if (nextShown) return;
    var m = /^\/hashtags\/([a-z0-9-]+?)(?:\.html)?$/.exec(window.location.pathname);
    if (!m) return;
    nextShown = true;
    var box = document.createElement('p');
    box.className = 'fg-next';
    var text = document.createElement('span');
    text.textContent = 'Need the caption too? Write your first post in Heist without connecting an AI chat. Includes 25 free drafts in total, subject to daily availability of the shared AI model. ';
    var link = document.createElement('a');
    link.href = 'https://app.heistbrain.com/?utm_source=landing&utm_medium=cta&utm_content=hashtags-' + m[1] + '-copied#signup';
    link.setAttribute('data-fg-cta', 'signup');
    link.setAttribute('data-fg-place', 'copied');
    link.textContent = 'Start the 7-day trial.';
    var small = document.createElement('span');
    small.className = 'fg-next__small';
    small.textContent = ' No credit card required.';
    box.appendChild(text);
    box.appendChild(link);
    box.appendChild(small);
    bar.parentNode.insertBefore(box, bar.nextSibling);
    track('copy_next_shown', {});
  }

  // Hashtag sets: one button per set, and a tap on a single tag copies it.
  var lists = document.querySelectorAll('.hashtag-list');
  Array.prototype.forEach.call(lists, function (list, index) {
    var tags = Array.prototype.map.call(list.querySelectorAll('.hashtag'), function (el) {
      return el.textContent.trim();
    });
    if (!tags.length) return;

    var bar = document.createElement('div');
    bar.className = 'fg-copybar';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fg-copy';
    btn.textContent = 'Copy all ' + tags.length;
    var note = document.createElement('span');
    note.className = 'fg-copy-note';
    note.setAttribute('role', 'status');
    note.setAttribute('aria-live', 'polite');
    bar.appendChild(btn);
    bar.appendChild(note);
    list.parentNode.insertBefore(bar, list.nextSibling);

    var timer;
    function say(text) {
      note.textContent = text;
      clearTimeout(timer);
      timer = setTimeout(function () { note.textContent = ''; }, 2400);
    }

    btn.addEventListener('click', function () {
      copyText(tags.join(' ')).then(function () {
        say('Copied. Paste them under your caption.');
        track('hashtags_copied', { set_index: index + 1, tag_count: tags.length, copy_type: 'set' });
        offerNextStep(bar);
      }, function () { say('Copy did not work here. Select the tags and copy them by hand.'); });
    });

    Array.prototype.forEach.call(list.querySelectorAll('.hashtag'), function (el) {
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-label', 'Copy ' + el.textContent.trim());
    });

    function copyOne(tag) {
      var text = tag.textContent.trim();
      copyText(text).then(function () {
        tag.classList.add('is-copied');
        setTimeout(function () { tag.classList.remove('is-copied'); }, 1200);
        say('Copied ' + text);
        track('hashtags_copied', { set_index: index + 1, tag_count: 1, copy_type: 'single' });
        offerNextStep(bar);
      }, function () {});
    }

    list.addEventListener('click', function (e) {
      var tag = e.target.closest ? e.target.closest('.hashtag') : null;
      if (tag) copyOne(tag);
    });
    list.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var tag = e.target.closest ? e.target.closest('.hashtag') : null;
      if (!tag) return;
      e.preventDefault();
      copyOne(tag);
    });
  });

  // Bridge panels: which panel and which link was used.
  document.addEventListener('click', function (e) {
    var link = e.target.closest ? e.target.closest('a[data-fg-cta]') : null;
    if (!link) return;
    track('bridge_click', {
      bridge_place: link.getAttribute('data-fg-place') || '',
      bridge_target: link.getAttribute('data-fg-cta') || ''
    });
  }, true);
})();
