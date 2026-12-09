/* Princess Cinema: banner, collections, search, movie sheet, date planning */
(function () {
  'use strict';

  var D = window.JUST_US_MOVIES || { collections: [], imageBase: '' };
  var BASE = D.imageBase || 'https://image.tmdb.org/t/p/';
  var $ = function (id) { return document.getElementById(id); };

  var all = [];
  D.collections.forEach(function (c) { c.movies.forEach(function (m) { all.push(m); }); });
  var byId = {};
  all.forEach(function (m) { byId[m.id] = m; });

  var SNACKS = ['Chocolate brownies', 'Popcorn', 'Heart-shaped cookies', 'Chocolate strawberries', 'Hot chocolate', 'Something of your choice'];
  var CHOICE = 'Something of your choice';
  var state = { movie: null, plan: null };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) { return String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim(); }
  function imgUrl(path, size) { if (!path) return null; return /^https?:\/\//.test(path) ? path : BASE + size + path; }
  function runtimeText(min) { return min ? Math.floor(min / 60) + 'h ' + (min % 60) + 'm' : ''; }
  function metaText(m) { return [m.year || '', runtimeText(m.runtime)].filter(Boolean).join(' · '); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  /* ----- posters (never an infinite fallback loop: the fallback is not an <img>) ----- */
  function fallbackNode(m) {
    var f = document.createElement('span');
    f.className = 'poster-fallback';
    f.innerHTML = JU.icon('heart', 16) + '<b>' + esc(m.title) + '</b>' + (m.year ? '<i>' + esc(m.year) + '</i>' : '');
    return f;
  }
  function posterNode(m, size) {
    var frame = document.createElement('span');
    frame.className = 'poster';
    var url = imgUrl(m.poster, size || 'w342');
    function useFallback() { frame.textContent = ''; frame.appendChild(fallbackNode(m)); }
    if (!url) { useFallback(); return frame; }
    var im = new Image();
    im.alt = '';
    im.decoding = 'async';
    im.loading = 'lazy';
    im.addEventListener('error', useFallback, { once: true });
    im.src = url;
    frame.appendChild(im);
    return frame;
  }
  function cardNode(m) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'card';
    b.setAttribute('data-id', m.id);
    b.setAttribute('role', 'listitem');
    b.setAttribute('aria-label', m.title + (m.year ? ' (' + m.year + ')' : ''));
    b.appendChild(posterNode(m, 'w342'));
    var t = document.createElement('span'); t.className = 'card-title'; t.textContent = m.title;
    var y = document.createElement('span'); y.className = 'card-year'; y.textContent = m.year || '';
    b.appendChild(t); b.appendChild(y);
    return b;
  }
  function setBackdrop(img, m) {
    var url = imgUrl(m.backdrop, 'w1280');
    var usePoster = !url && !!m.poster;
    if (usePoster) url = imgUrl(m.poster, 'w500');
    img.classList.toggle('is-poster', usePoster);
    img.hidden = true;
    img.onerror = function () { img.hidden = true; img.onerror = null; };
    img.onload = function () { img.hidden = false; };
    if (url) img.src = url; else img.removeAttribute('src');
  }

  /* ----- hero ----- */
  var hero = byId['barbie-of-swan-lake'] || all[0];
  function renderHero() {
    if (!hero) return;
    $('heroTitle').textContent = hero.title;
    var meta = $('heroMeta');
    meta.innerHTML = '';
    [hero.year, runtimeText(hero.runtime)].filter(Boolean).forEach(function (t, i) {
      if (i) { var d = document.createElement('span'); d.className = 'dot'; meta.appendChild(d); }
      var s = document.createElement('span'); s.textContent = t; meta.appendChild(s);
    });
    $('heroOverview').textContent = hero.overview || '';
    setBackdrop($('heroBg'), hero);
    $('heroPlan').addEventListener('click', function () { openPlan(hero); });
    $('heroInfo').addEventListener('click', function () { openDetail(hero); });
  }

  /* ----- rows ----- */
  function renderRows() {
    var rows = $('rows');
    rows.textContent = '';
    D.collections.forEach(function (c) {
      var sec = document.createElement('section');
      sec.className = 'row';
      sec.setAttribute('aria-label', c.title);
      sec.innerHTML =
        '<div class="row-head"><h2>' + esc(c.title) + '</h2><span class="muted">' + c.movies.length + ' films</span></div>' +
        '<div class="row-body">' +
        '<button class="row-nav prev" type="button" aria-label="Scroll ' + esc(c.title) + ' left">' + JU.icon('chevron-left', 26) + '</button>' +
        '<div class="track" role="list"></div>' +
        '<button class="row-nav next" type="button" aria-label="Scroll ' + esc(c.title) + ' right">' + JU.icon('chevron-right', 26) + '</button>' +
        '</div>';
      var track = sec.querySelector('.track');
      c.movies.forEach(function (m) { track.appendChild(cardNode(m)); });
      sec.querySelector('.prev').addEventListener('click', function () { track.scrollBy({ left: -track.clientWidth * 0.85, behavior: 'smooth' }); });
      sec.querySelector('.next').addEventListener('click', function () { track.scrollBy({ left: track.clientWidth * 0.85, behavior: 'smooth' }); });
      rows.appendChild(sec);
    });
    rows.addEventListener('click', cardClick);
  }
  function cardClick(e) {
    var card = e.target.closest('.card');
    if (!card) return;
    var m = byId[card.getAttribute('data-id')];
    if (m) openDetail(m);
  }

  /* ----- search ----- */
  var input = $('searchInput');
  var results = $('results');
  function runSearch() {
    var raw = input.value.trim();
    $('searchBox').classList.toggle('has-value', raw.length > 0);
    if (!raw) { results.hidden = true; $('rows').hidden = false; return; }
    var q = norm(raw);
    var hits = all.filter(function (m) { return norm(m.title).indexOf(q) > -1 || String(m.year).indexOf(q) > -1; });
    $('rows').hidden = true;
    results.hidden = false;
    results.textContent = '';

    var custom = document.createElement('button');
    custom.type = 'button';
    custom.className = 'custom-btn';
    custom.innerHTML = JU.icon('film', 22) + '<span>Use <b>' + esc(raw) + '</b> as a custom movie</span>';
    custom.addEventListener('click', function () {
      openPlan({ id: 'custom', title: raw, year: '', poster: null, backdrop: null, custom: true });
    });
    results.appendChild(custom);

    if (hits.length) {
      var grid = document.createElement('div');
      grid.className = 'results-grid';
      grid.setAttribute('role', 'list');
      hits.forEach(function (m) { grid.appendChild(cardNode(m)); });
      grid.addEventListener('click', cardClick);
      results.appendChild(grid);
    } else {
      var p = document.createElement('p');
      p.className = 'empty';
      p.textContent = 'Nothing in the catalogue matches. You can still use it as a custom movie above.';
      results.appendChild(p);
    }
  }
  input.addEventListener('input', runSearch);
  input.addEventListener('keydown', function (e) { if (e.key === 'Escape' && input.value) { input.value = ''; runSearch(); } });
  $('searchClear').addEventListener('click', function () { input.value = ''; runSearch(); input.focus(); });

  /* ----- detail ----- */
  var detailDialog = $('detailDialog');
  function openDetail(m) {
    state.movie = m;
    $('detailTitle').textContent = m.title;
    $('detailMeta').textContent = metaText(m);
    $('detailOverview').textContent = m.overview || 'A cosy pick for movie night.';
    var p = $('detailPoster');
    p.textContent = '';
    p.appendChild(posterNode(m, 'w342'));
    setBackdrop($('detailBackdrop'), m);
    JU.openDialog(detailDialog);
  }
  $('detailPlan').addEventListener('click', function () {
    JU.closeDialog(detailDialog);
    openPlan(state.movie);
  });

  /* ----- plan form ----- */
  var planDialog = $('planDialog');
  var chips = $('snackChips');
  SNACKS.forEach(function (s) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = s;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', function () {
      var on = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on && s === CHOICE) $('planSnackCustom').focus();
    });
    chips.appendChild(b);
  });

  function resetForm() {
    $('planDate').value = todayStr();
    $('planDate').min = todayStr();
    $('planTime').value = '19:00';
    $('planSnackCustom').value = '';
    $('planWishes').value = '';
    Array.prototype.forEach.call(chips.children, function (c) { c.setAttribute('aria-pressed', 'false'); });
  }
  function openPlan(m, opts) {
    state.movie = m;
    var keep = opts && opts.keep;
    if (!keep) resetForm();
    $('planMovieTitle').textContent = m.title + (m.year ? ' (' + m.year + ')' : '');
    var mp = $('planPoster');
    mp.textContent = '';
    mp.className = 'mini-poster';
    mp.appendChild(posterNode(m, 'w185'));
    JU.openDialog(planDialog);
  }

  function snackText() {
    var picked = [];
    Array.prototype.forEach.call(chips.children, function (c) {
      if (c.getAttribute('aria-pressed') === 'true' && c.textContent !== CHOICE) picked.push(c.textContent);
    });
    var custom = $('planSnackCustom').value.trim();
    if (custom) picked.push(custom);
    return picked.length ? picked.join(', ') : "Princess's choice";
  }

  $('planForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var date = $('planDate').value || todayStr();
    var time = $('planTime').value || '19:00';
    var plan = {
      movie: state.movie,
      date: date,
      time: time,
      snacks: snackText(),
      wishes: $('planWishes').value.trim()
    };
    state.plan = plan;
    JU.closeDialog(planDialog);
    JU.ticket.show(plan, { onBack: function () { openPlan(state.movie, { keep: true }); } });
  });

  function refreshPosters() {
    Array.prototype.forEach.call(document.querySelectorAll('.card[data-id]'), function (card) {
      var m = byId[card.getAttribute('data-id')];
      if (!m || !m.poster) return;
      var old = card.querySelector('.poster');
      if (old && !old.querySelector('img')) card.replaceChild(posterNode(m, 'w342'), old);
    });
    if (hero) {
      setBackdrop($('heroBg'), hero);
      if (!$('heroOverview').textContent) $('heroOverview').textContent = hero.overview || '';
    }
  }

  JU.bindDialog(detailDialog);
  JU.bindDialog(planDialog);
  renderHero();
  renderRows();
  if (JU.posters) JU.posters.load(all, refreshPosters).then(function () {
    refreshPosters();
    var st = JU.posters.stats, hint = document.querySelector('.search-hint');
    if (!hint || st.matched > 0) return;
    var offline = (st.apiOk + st.restOk) === 0;
    hint.textContent = offline
      ? "Couldn't reach Wikipedia from this network, so movies show title cards instead of posters."
      : "Wikipedia didn't return posters for these titles, so movies show title cards instead.";
  });
})();
