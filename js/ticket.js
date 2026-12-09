/* Movie ticket: drawn straight onto a canvas (what you see is exactly what gets exported as PNG). */
(function () {
  'use strict';
  var JU = (window.JU = window.JU || {});

  var W = 2200, H = 980;
  var SERIF = '"Cormorant Garamond", "Playfair Display", Georgia, serif';
  var SCRIPT = '"Pinyon Script", "Great Vibes", "Snell Roundhand", cursive';
  var C = {
    pink: '#F6D6DF', cream1: '#FFF8EA', cream2: '#F3DDC2',
    rose: '#B76E79', roseLight: '#E3A99C', plum: '#4A2236', ink: '#2E1622', soft: '#6E4757'
  };
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- drawing helpers ---------- */
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function spacedWidth(ctx, t, sp) {
    var w = 0;
    for (var i = 0; i < t.length; i++) w += ctx.measureText(t[i]).width + sp;
    return w - sp;
  }
  function drawSpaced(ctx, t, x, y, sp, align) {
    var w = spacedWidth(ctx, t, sp);
    var cx = align === 'center' ? x - w / 2 : x;
    var prev = ctx.textAlign;
    ctx.textAlign = 'left';
    for (var i = 0; i < t.length; i++) {
      ctx.fillText(t[i], cx, y);
      cx += ctx.measureText(t[i]).width + sp;
    }
    ctx.textAlign = prev;
  }
  function truncate(ctx, t, maxW) {
    if (ctx.measureText(t).width <= maxW) return t;
    while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t.replace(/\s+$/, '') + '…';
  }
  function wrapLines(ctx, text, maxW, maxLines) {
    var words = String(text).split(/\s+/).filter(Boolean), lines = [], line = '', i;
    for (i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width <= maxW || !line) line = test;
      else { lines.push(line); line = words[i]; }
    }
    if (line) lines.push(line);
    var truncated = false;
    if (lines.length > maxLines) {
      truncated = true;
      var kept = lines.slice(0, maxLines);
      kept[maxLines - 1] = kept[maxLines - 1] + ' ' + lines.slice(maxLines).join(' ');
      lines = kept;
    }
    lines = lines.map(function (l) { return truncate(ctx, l, maxW); });
    return { lines: lines, truncated: truncated };
  }
  function seeded(str) { /* tiny deterministic RNG so the barcode matches the ticket number */
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {
      h += 0x6D2B79F5;
      var t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function ticketNumber(plan) {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '', i;
    for (i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return 'JU-' + plan.date.replace(/-/g, '').slice(2) + '-' + s;
  }
  function longDate(iso) {
    var p = iso.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    if (isNaN(d.getTime())) return iso;
    try { return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).replace(/,/g, ''); }
    catch (e) { return iso; }
  }
  function longTime(hhmm) {
    var p = hhmm.split(':'), h = +p[0], m = p[1] || '00';
    if (isNaN(h)) return hhmm;
    return ((h % 12) || 12) + ':' + m + ' ' + (h >= 12 ? 'PM' : 'AM');
  }
  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'movie'; }

  function loadImage(url) {
    return new Promise(function (resolve) {
      if (!url) return resolve(null);
      var im = new Image(), done = false;
      function finish(v) { if (!done) { done = true; clearTimeout(t); resolve(v); } }
      var t = setTimeout(function () { finish(null); }, 8000);
      im.crossOrigin = 'anonymous';
      im.referrerPolicy = 'no-referrer';
      im.onload = function () { finish(im); };
      im.onerror = function () { finish(null); };
      im.src = url;
    });
  }
  function loadFonts() {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    var jobs = [
      document.fonts.load('600 80px "Cormorant Garamond"'),
      document.fonts.load('500 30px "Cormorant Garamond"'),
      document.fonts.load('italic 500 36px "Cormorant Garamond"'),
      document.fonts.load('80px "Pinyon Script"')
    ];
    return Promise.race([
      Promise.all(jobs).catch(function () {}),
      new Promise(function (r) { setTimeout(r, 2500); })
    ]);
  }

  /* ---------- the ticket ---------- */
  function drawTicket(canvas, plan, number, posterImg) {
    var ctx = canvas.getContext('2d');
    canvas.width = W; canvas.height = H;
    var movie = plan.movie;
    var X = 50, Y = 50, TW = 2100, TH = 880, DIV = 1830;

    ctx.fillStyle = C.pink; ctx.fillRect(0, 0, W, H);

    // paper with shadow
    ctx.save();
    ctx.shadowColor = 'rgba(120, 40, 70, 0.28)'; ctx.shadowBlur = 56; ctx.shadowOffsetY = 26;
    rr(ctx, X, Y, TW, TH, 40);
    var paper = ctx.createLinearGradient(X, Y, X + TW, Y + TH);
    paper.addColorStop(0, C.cream1); paper.addColorStop(1, C.cream2);
    ctx.fillStyle = paper; ctx.fill();
    ctx.restore();

    // gloss
    ctx.save(); rr(ctx, X, Y, TW, TH, 40); ctx.clip();
    var gloss = ctx.createLinearGradient(X, Y, X + 900, Y + TH);
    gloss.addColorStop(0, 'rgba(255,255,255,.35)'); gloss.addColorStop(.5, 'rgba(255,255,255,0)');
    ctx.fillStyle = gloss; ctx.fillRect(X, Y, TW, TH);
    ctx.restore();

    // rose-gold borders
    var foil = ctx.createLinearGradient(X, Y, X + TW, Y + TH);
    foil.addColorStop(0, '#C98A86'); foil.addColorStop(.5, '#E8B9A6'); foil.addColorStop(1, '#B76E79');
    ctx.strokeStyle = foil; ctx.lineWidth = 6; rr(ctx, 92, 92, 2016, 796, 22); ctx.stroke();
    ctx.strokeStyle = 'rgba(183,110,121,.65)'; ctx.lineWidth = 2; ctx.setLineDash([3, 12]);
    rr(ctx, 112, 112, 1976, 756, 14); ctx.stroke(); ctx.setLineDash([]);

    // notches
    ctx.fillStyle = C.pink;
    [[X, 490], [X + TW, 490], [DIV, Y], [DIV, Y + TH]].forEach(function (p) {
      ctx.beginPath(); ctx.arc(p[0], p[1], 42, 0, Math.PI * 2); ctx.fill();
    });

    // perforation
    ctx.strokeStyle = C.rose; ctx.lineWidth = 4; ctx.setLineDash([16, 14]);
    ctx.beginPath(); ctx.moveTo(DIV, 132); ctx.lineTo(DIV, 848); ctx.stroke(); ctx.setLineDash([]);

    // poster
    var PX = 150, PY = 150, PW = 453, PH = 680;
    ctx.save();
    ctx.shadowColor = 'rgba(80,30,50,.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10;
    rr(ctx, PX - 9, PY - 9, PW + 18, PH + 18, 18); ctx.fillStyle = '#E9D2B0'; ctx.fill();
    ctx.restore();
    ctx.save(); rr(ctx, PX, PY, PW, PH, 10); ctx.clip();
    if (posterImg) {
      var s = Math.max(PW / posterImg.width, PH / posterImg.height);
      var dw = posterImg.width * s, dh = posterImg.height * s;
      ctx.drawImage(posterImg, PX + (PW - dw) / 2, PY + (PH - dh) / 2, dw, dh);
    } else {
      var g = ctx.createLinearGradient(PX, PY, PX + PW, PY + PH);
      g.addColorStop(0, '#E84A7F'); g.addColorStop(1, '#6B1D40');
      ctx.fillStyle = g; ctx.fillRect(PX, PY, PW, PH);
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.font = '500 26px ' + SERIF;
      drawSpaced(ctx, 'JUST US CINEMA', PX + PW / 2, PY + 90, 6, 'center');
      var fs = 64, wl;
      for (; fs >= 36; fs -= 4) {
        ctx.font = '600 ' + fs + 'px ' + SERIF;
        wl = wrapLines(ctx, movie.title, PW - 70, 5);
        if (!wl.truncated) break;
      }
      var lh = fs * 1.12, y0 = PY + PH / 2 - (wl.lines.length * lh) / 2 + fs * 0.8;
      wl.lines.forEach(function (l, i) { ctx.fillText(l, PX + PW / 2, y0 + i * lh); });
      if (movie.year) { ctx.font = 'italic 500 32px ' + SERIF; ctx.fillText(String(movie.year), PX + PW / 2, PY + PH - 70); }
    }
    ctx.restore();
    ctx.textAlign = 'left';

    // text column: pick the largest title size where everything fits
    var X0 = 700, MAXW = 1060, TOP = 150, AVAIL = 680;
    function layout(size) {
      ctx.font = '600 ' + size + 'px ' + SERIF;
      var t = wrapLines(ctx, movie.title, MAXW, 3);
      if (t.lines.length > 2 || t.truncated) return null;
      ctx.font = 'italic 500 36px ' + SERIF;
      var wishes = plan.wishes ? wrapLines(ctx, 'Wishes: ' + plan.wishes, MAXW, 2) : { lines: [] };
      var lh = size * 1.08;
      var total = 28 + 30 + lh * t.lines.length + 22 + 124 + 46 + 18 + 44 + 14 + 40 + (wishes.lines.length ? 6 + wishes.lines.length * 40 : 0) + 24 + 56;
      return { size: size, lines: t.lines, lh: lh, wishes: wishes.lines, total: total };
    }
    var L = null, sz;
    for (sz = 84; sz >= 50 && !L; sz -= 4) {
      var cand = layout(sz);
      if (cand && cand.total <= AVAIL) L = cand;
    }
    if (!L) { /* very long title: force 2 truncated lines at the smallest size */
      ctx.font = '600 50px ' + SERIF;
      var tt = wrapLines(ctx, movie.title, MAXW, 2);
      ctx.font = 'italic 500 36px ' + SERIF;
      var ww = plan.wishes ? wrapLines(ctx, 'Wishes: ' + plan.wishes, MAXW, 1).lines : [];
      L = { size: 50, lines: tt.lines, lh: 54, wishes: ww, total: 28 + 30 + 108 + 22 + 124 + 46 + 18 + 44 + 14 + 40 + (ww.length ? 46 : 0) + 24 + 56 };
    }
    var y = TOP + Math.max(0, (AVAIL - L.total) / 2) * 0.7;

    ctx.fillStyle = C.rose; ctx.font = '500 28px ' + SERIF;
    drawSpaced(ctx, 'JUST US CINEMA  ·  PRIVATE SCREENING', X0, y + 28, 9, 'left');
    y += 28 + 30;

    ctx.fillStyle = C.plum; ctx.font = '600 ' + L.size + 'px ' + SERIF;
    L.lines.forEach(function (l, i) { ctx.fillText(l, X0, y + L.size * 0.85 + i * L.lh); });
    y += L.lh * L.lines.length + 22;

    ctx.fillStyle = C.rose; ctx.font = '500 22px ' + SERIF;
    drawSpaced(ctx, 'GUEST', X0, y + 22, 7, 'left');
    ctx.font = '88px ' + SCRIPT;
    ctx.fillText('Princess Jyoti', X0 - 4, y + 28 + 72);
    y += 124;

    ctx.fillStyle = C.soft; ctx.font = 'italic 500 38px ' + SERIF;
    ctx.fillText('Partner: Vishal', X0, y + 34);
    y += 46 + 18;

    ctx.fillStyle = C.ink; ctx.font = '600 42px ' + SERIF;
    ctx.fillText(truncate(ctx, longDate(plan.date) + '  ·  ' + longTime(plan.time), MAXW), X0, y + 36);
    y += 44 + 14;

    ctx.fillStyle = C.soft; ctx.font = 'italic 500 36px ' + SERIF;
    ctx.fillText(truncate(ctx, 'Snacks: ' + plan.snacks, MAXW), X0, y + 30);
    y += 40;
    if (L.wishes.length) {
      y += 6;
      L.wishes.forEach(function (l, i) { ctx.fillText(l, X0, y + 30 + i * 40); });
      y += L.wishes.length * 40;
    }
    y += 24;

    ctx.fillStyle = C.rose; ctx.font = '54px ' + SCRIPT;
    ctx.fillText('Different cities. Same movie. Same love.', X0 - 2, y + 44);

    // stub: barcode
    var rnd = seeded(number), by = 236, on = true;
    ctx.fillStyle = C.ink;
    while (by < 724) {
      var bh = 3 + Math.floor(rnd() * 8);
      if (by + bh > 728) bh = 728 - by;
      if (on) ctx.fillRect(1872, by, 62, bh);
      by += bh; on = !on;
    }
    // stub: rotated text
    ctx.save();
    ctx.translate(2000, 482); ctx.rotate(Math.PI / 2);
    ctx.fillStyle = C.rose; ctx.textAlign = 'center'; ctx.font = '56px ' + SCRIPT;
    ctx.fillText('Jyoti & Vishal', 0, 0);
    ctx.restore();
    ctx.save();
    ctx.translate(2074, 482); ctx.rotate(Math.PI / 2);
    ctx.fillStyle = C.rose; ctx.font = '500 32px ' + SERIF;
    drawSpaced(ctx, 'ADMIT TWO', 0, 0, 10, 'center');
    ctx.restore();
    ctx.textAlign = 'center'; ctx.fillStyle = C.soft; ctx.font = '600 24px ' + SERIF;
    drawSpaced(ctx, number, 1969, 790, 1, 'center');
    ctx.textAlign = 'left';
  }

  function render(plan) {
    var number = ticketNumber(plan);
    var pp = plan.movie.poster;
    var url = pp ? (/^https?:\/\//.test(pp) ? pp : ((window.JUST_US_MOVIES && window.JUST_US_MOVIES.imageBase) || 'https://image.tmdb.org/t/p/') + 'w500' + pp) : null;
    return Promise.all([loadFonts(), loadImage(url)]).then(function (r) {
      var canvas = document.createElement('canvas');
      drawTicket(canvas, plan, number, r[1]);
      return { canvas: canvas, number: number, posterIncluded: !!r[1], posterRequested: !!url };
    });
  }
  function toBlob(canvas) {
    return new Promise(function (resolve) {
      try { canvas.toBlob(function (b) { resolve(b || null); }, 'image/png'); }
      catch (e) { resolve(null); }
    });
  }
  function shareText(plan, number) {
    var m = plan.movie;
    return [
      'Our movie date is planned.',
      'Movie: ' + m.title + (m.year ? ' (' + m.year + ')' : ''),
      'When: ' + longDate(plan.date) + ', ' + longTime(plan.time),
      'Snacks: ' + plan.snacks,
      plan.wishes ? 'Wishes: ' + plan.wishes : '',
      'Ticket ' + number,
      'Different cities. Same movie. Same love.',
      '- Jyoti'
    ].filter(Boolean).join('\n');
  }

  /* ---------- dialog UI ---------- */
  var dialog, wrap, btnDl, btnShare, status, fallback, btnWa, btnDl2, btnBack;
  var current = null;

  function setStatus(msg) { status.textContent = msg || ''; }

  function download() {
    if (!current || !current.canvas) return;
    var name = 'just-us-ticket-' + slug(current.plan.movie.title) + '.png';
    function save(href, revoke) {
      var a = document.createElement('a');
      a.href = href; a.download = name; a.rel = 'noopener';
      document.body.appendChild(a); a.click(); a.remove();
      if (revoke) setTimeout(function () { URL.revokeObjectURL(href); }, 4000);
      setStatus('Ticket saved as ' + name + '. Check your downloads.');
    }
    if (current.blob) save(URL.createObjectURL(current.blob), true);
    else { try { save(current.canvas.toDataURL('image/png'), false); } catch (e) { setStatus('Could not export the ticket in this browser.'); } }
  }

  function showFallback(text) {
    fallback.hidden = false;
    btnWa.href = 'https://wa.me/?text=' + encodeURIComponent(text);
  }

  function share() {
    if (!current || !current.canvas) return;
    var text = shareText(current.plan, current.number);
    var name = 'just-us-ticket-' + slug(current.plan.movie.title) + '.png';
    var file = null;
    try { if (current.blob) file = new File([current.blob], name, { type: 'image/png' }); } catch (e) { file = null; }

    var canShareFiles = !!(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] }));
    if (!canShareFiles) {
      setStatus('');
      showFallback(text);
      return;
    }
    navigator.share({ files: [file], title: 'Our movie date', text: text }).then(function () {
      setStatus('Share sheet closed. If you picked Vishal, it should be in your chat.');
    }).catch(function (err) {
      if (err && err.name === 'AbortError') { setStatus('Sharing cancelled. Nothing was sent.'); return; }
      setStatus('');
      showFallback(text);
    });
  }

  function show(plan, opts) {
    init();
    current = { plan: plan, canvas: null, blob: null, number: '' };
    var mine = current;
    wrap.className = 'ticket-wrap';
    wrap.innerHTML = '<p class="printing">Printing your ticket…</p>';
    btnDl.disabled = true; btnShare.disabled = true;
    fallback.hidden = true; setStatus('');
    mine.onBack = opts && opts.onBack;
    JU.openDialog(dialog);

    render(plan).then(function (res) {
      if (current !== mine) return;
      mine.canvas = res.canvas; mine.number = res.number;
      res.canvas.setAttribute('role', 'img');
      res.canvas.setAttribute('aria-label', 'Cinema ticket for ' + plan.movie.title + ', ' + longDate(plan.date) + ' at ' + longTime(plan.time) + '. Admit two. Ticket number ' + res.number + '.');
      wrap.textContent = '';
      wrap.className = 'ticket-wrap has-ticket';
      wrap.appendChild(res.canvas);
      btnDl.disabled = false;
      if (res.posterRequested && !res.posterIncluded) setStatus("The poster couldn't be loaded, so the ticket uses a title card instead.");
      return toBlob(res.canvas).then(function (b) {
        if (current !== mine) return;
        mine.blob = b;
        btnShare.disabled = false;
      });
    }).catch(function () {
      if (current !== mine) return;
      wrap.innerHTML = '<p class="printing">Something went wrong while drawing the ticket. Please go back and try again.</p>';
    });
  }

  function init() {
    if (dialog) return;
    dialog = $('ticketDialog'); wrap = $('ticketWrap');
    btnDl = $('btnDownload'); btnShare = $('btnShare'); status = $('ticketStatus');
    fallback = $('shareFallback'); btnWa = $('btnWhatsApp'); btnDl2 = $('btnDownload2'); btnBack = $('btnBack');
    btnDl.addEventListener('click', download);
    btnDl2.addEventListener('click', download);
    btnShare.addEventListener('click', share);
    btnBack.addEventListener('click', function () {
      var cb = current && current.onBack;
      JU.closeDialog(dialog);
      if (cb) cb();
    });
    JU.bindDialog(dialog);
  }

  JU.ticket = { show: show, render: render };
})();
