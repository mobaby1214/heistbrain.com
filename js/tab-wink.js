/* The bandit in the browser tab tips his hat to you once per visit.
   Why: a small brand touch (Morgan, Jan 2 2027). It draws the site's own
   /favicon.svg at a few angles, shows them for about a second, then puts the
   original icon links back exactly as they were, so the address search engines
   read never changes. Skipped for people who ask for less motion and on touch
   screens, which have no tab icon. Browsers that ignore icon changes simply
   keep the still icon. Undo: remove this file's script tag from index.html. */
(function () {
  'use strict';
  try {
    var KEY = 'heist_wink';
    var mm = window.matchMedia;
    if (!mm || mm('(prefers-reduced-motion: reduce)').matches || !mm('(hover: hover)').matches) return;
    try { if (sessionStorage.getItem(KEY)) return; } catch (e) { return; }

    var SIZE = 64;
    var ANGLES = [-7, -14, -18, -18, -18, -18, -14, -7, 0, 7, 14, 18, 18, 18, 14, 7];
    var STEP = 75;

    var draw = function (svg, deg) {
      return new Promise(function (ok, no) {
        var img = new Image();
        img.onload = function () {
          var c = document.createElement('canvas');
          c.width = c.height = SIZE;
          c.getContext('2d').drawImage(img, 0, 0, SIZE, SIZE);
          ok(c.toDataURL('image/png'));
        };
        img.onerror = no;
        // turn only the bandit; the burgundy tile behind him stays put
        img.src = 'data:image/svg+xml,' + encodeURIComponent(
          svg.replace('<g transform="', '<g transform="rotate(' + deg + ' 100 110) '));
      });
    };

    var play = function (frames) {
      if (document.hidden) return;
      var links = [].slice.call(document.querySelectorAll('link[rel="icon"]'));
      if (!links.length) return;
      try { sessionStorage.setItem(KEY, '1'); } catch (e) { /* storage off */ }

      var live = document.createElement('link');
      live.rel = 'icon';
      live.type = 'image/png';
      var i = 0;
      links.forEach(function (l) { l.parentNode.removeChild(l); });
      live.href = frames[0];
      document.head.appendChild(live);
      var restore = function () {
        clearInterval(timer);
        if (live.parentNode) live.parentNode.removeChild(live);
        links.forEach(function (l) { document.head.appendChild(l); });
      };
      var timer = setInterval(function () {
        i += 1;
        if (i >= frames.length || document.hidden) { restore(); return; }
        live.href = frames[i];
      }, STEP);
    };

    var start = function () {
      setTimeout(function () {
        if (document.hidden) return;
        fetch('/favicon.svg?v=2').then(function (r) { return r.ok ? r.text() : Promise.reject(); })
          .then(function (svg) { return Promise.all(ANGLES.map(function (d) { return draw(svg, d); })); })
          .then(play)
          .catch(function () { /* keep the still icon */ });
      }, 1500);
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start);
  } catch (e) { /* never get in the way of the page */ }
})();
