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
