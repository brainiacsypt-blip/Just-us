/* Resolves movie posters (and a fallback description) from Wikipedia, directly in the browser.
   No API key. A result is accepted only if the article really is that film:
   not a disambiguation page, and its intro mentions the release year. Otherwise the card keeps a title fallback. */
(function () {
  'use strict';
  var JU = (window.JU = window.JU || {});

  var API = 'https://en.wikipedia.org/w/api.php';
  var CACHE_KEY = 'justus.wikiPosters.v1';
  var TTL = 7 * 24 * 3600 * 1000;
  var BATCH = 20; // the extracts API returns at most 20 intros per request

  // Extra article titles for names Wikipedia writes differently
  var EXTRA = {
    'barbie-the-princess-and-the-popstar': ['Barbie: The Princess and the Popstar'],
    'barbie-rock-n-royals': ['Barbie in Rock \'N Royals', 'Barbie in Rock ’N Royals'],
    'the-princess-diaries-2': ['The Princess Diaries 2: Royal Engagement'],
    'barbie-fairytopia': ['Barbie Fairytopia'],
    'barbie-in-the-nutcracker': ['Barbie in the Nutcracker'],
    'howl-s-moving-castle': ['Howl\'s Moving Castle (film)', 'Howl\'s Moving Castle (2004 film)']
  };

  function phase1(m) { return [m.title, m.title + ' (' + m.year + ' film)']; }
  function phase2(m) {
    return [m.title + ' (film)', m.title + ' (' + m.year + ' animated film)', m.title + ' (' + m.year + ' Disney film)']
      .concat(EXTRA[m.id] || []);
  }

  function readCache() {
    var c = JU.storage.get(CACHE_KEY, null);
    if (!c || typeof c !== 'object' || !c.items || Date.now() - c.t > TTL) return {};
    return c.items;
  }
  function writeCache(items) { JU.storage.set(CACHE_KEY, { t: Date.now(), items: items }); }

  var stats = { apiOk: 0, apiFail: 0, restOk: 0, restFail: 0, matched: 0, total: 0 };

  function fetchBatch(titles) {
    var url = API + '?action=query&format=json&origin=*&redirects=1' +
      '&prop=pageimages%7Cextracts%7Cpageprops&piprop=thumbnail&pithumbsize=500&pilimit=max' +
      '&exintro=1&explaintext=1&exsentences=2&exlimit=max&ppprop=disambiguation' +
      '&titles=' + encodeURIComponent(titles.join('|'));
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('wiki ' + r.status); return r.json(); })
      .then(function (j) { stats.apiOk++; return j && j.query ? j.query : {}; })
      .catch(function (e) { stats.apiFail++; if (window.console) console.warn('[Just Us] Wikipedia API request failed:', e && e.message); return {}; });
  }

  function indexResult(q, into) {
    var pages = {};
    Object.keys(q.pages || {}).forEach(function (k) { var p = q.pages[k]; if (p && !p.missing) pages[p.title] = p; });
    var map = {};
    (q.normalized || []).forEach(function (n) { map[n.from] = n.to; });
    var redir = {};
    (q.redirects || []).forEach(function (r) { redir[r.from] = r.to; });
    var requested = (q.__requested || []);
    requested.forEach(function (t) {
      var n = map[t] || t;
      var f = redir[n] || n;
      if (pages[f]) into[t] = pages[f];
    });
  }

  function lookup(titles) {
    var out = {}, jobs = [];
    for (var i = 0; i < titles.length; i += BATCH) {
      (function (chunk) {
        jobs.push(fetchBatch(chunk).then(function (q) { q.__requested = chunk; indexResult(q, out); }));
      })(titles.slice(i, i + BATCH));
    }
    return Promise.all(jobs).then(function () { return out; });
  }

  function valid(page, m) {
    if (!page || !page.thumbnail || !page.thumbnail.source) return false;
    if (page.pageprops && page.pageprops.disambiguation !== undefined) return false;
    var ex = page.extract || '';
    if (!ex || /may refer to/i.test(ex)) return false;
    var y = +m.year;
    return [y, y - 1, y + 1].some(function (v) { return ex.indexOf(String(v)) > -1; });
  }

  /* Second route: per-article summary endpoint (carries the film poster as `thumbnail`). */
  function restSummary(title) {
    var url = 'https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_')) + '?redirect=true';
    return fetch(url).then(function (r) { if (r.status === 404) return null; if (!r.ok) throw new Error('rest ' + r.status); return r.json(); })
      .then(function (j) { stats.restOk++; return j; })
      .catch(function (e) { stats.restFail++; if (window.console) console.warn('[Just Us] Wikipedia summary request failed:', e && e.message); return null; });
  }
  function validRest(j, m) {
    if (!j || j.type === 'disambiguation') return false;
    var img = (j.thumbnail && j.thumbnail.source) || (j.originalimage && j.originalimage.source);
    var ex = j.extract || '';
    if (!img || !ex || /may refer to/i.test(ex)) return false;
    var y = +m.year;
    return [y, y - 1, y + 1].some(function (v) { return ex.indexOf(String(v)) > -1; });
  }
  function runRest(movs, found) {
    var queue = [];
    movs.forEach(function (m) {
      phase1(m).concat(phase2(m)).slice(0, 4).forEach(function (t) { queue.push({ m: m, t: t }); });
    });
    var byMovie = {};
    var idx = 0, LANES = 6;
    function lane() {
      if (idx >= queue.length) return Promise.resolve();
      var job = queue[idx++];
      if (found[job.m.id]) return lane();
      return restSummary(job.t).then(function (j) {
        if (!found[job.m.id] && validRest(j, job.m)) {
          var img = (j.thumbnail && j.thumbnail.source) || j.originalimage.source;
          found[job.m.id] = { poster: img.replace(/^http:/, 'https:'), title: j.title || job.t, extract: j.extract };
          apply(job.m, found[job.m.id]);
        }
        return lane();
      });
    }
    var lanes = [];
    for (var i = 0; i < LANES; i++) lanes.push(lane());
    return Promise.all(lanes);
  }

  function firstSentences(ex) {
    var s = String(ex || '').replace(/\s+/g, ' ').trim();
    return s.length > 260 ? s.slice(0, 257).replace(/\s+\S*$/, '') + '…' : s;
  }

  function apply(m, item) {
    m.poster = item.poster;
    m.wikiTitle = item.title;
    if (!m.overview && item.extract) m.overview = firstSentences(item.extract);
  }

  /* Fills poster (a full https URL) on every movie it can verify. Resolves when done; never rejects. */
  function load(movies, onProgress) {
    function tick() { try { if (onProgress) onProgress(); } catch (e) {} }
    var cache = readCache();
    var pending = [];
    movies.forEach(function (m) {
      if (m.poster) return;
      if (cache[m.id] && cache[m.id].poster) apply(m, cache[m.id]); else pending.push(m);
    });
    tick(); // cached posters show immediately
    if (!pending.length || typeof fetch !== 'function') return Promise.resolve(movies);

    var found = {};
    function run(movs, build) {
      var titles = [];
      movs.forEach(function (m) { build(m).forEach(function (t) { if (titles.indexOf(t) === -1) titles.push(t); }); });
      return lookup(titles).then(function (res) {
        movs.forEach(function (m) {
          var cands = build(m);
          for (var i = 0; i < cands.length; i++) {
            var p = res[cands[i]];
            if (valid(p, m)) {
              found[m.id] = { poster: p.thumbnail.source.replace(/^http:/, 'https:'), title: p.title, extract: p.extract };
              apply(m, found[m.id]);
              return;
            }
          }
        });
      });
    }

    stats.total = movies.length;
    return run(pending, phase1).then(function () {
      tick();
      var left = pending.filter(function (m) { return !found[m.id]; });
      return left.length ? run(left, phase2) : null;
    }).then(function () {
      tick();
      var left = pending.filter(function (m) { return !found[m.id]; });
      return left.length ? runRest(left, found).then(tick) : null;
    }).then(function () {
      stats.matched = movies.filter(function (m) { return !!m.poster; }).length;
      if (Object.keys(found).length) {
        var merged = readCache();
        Object.keys(found).forEach(function (k) { merged[k] = found[k]; });
        writeCache(merged);
      }
      return movies;
    }).catch(function () { return movies; });
  }

  JU.posters = { load: load, stats: stats };
})();
