/* Open When Letters page. Content lives in data/letters-content.js */
(function () {
  'use strict';
  var data = window.JUST_US_LETTERS || { letters: [], signoff: [] };
  var grid = document.getElementById('envelopes');
  var dialog = document.getElementById('letterDialog');
  var KEY = 'justus.openedLetters';
  var opened = JU.storage.get(KEY, []);
  if (!Array.isArray(opened)) opened = [];

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* Slightly irregular wax-seal outline */
  function sealPath(cx, cy, r, n) {
    var pts = [];
    for (var i = 0; i < n * 2; i++) {
      var a = (Math.PI * 2 * i) / (n * 2);
      var rr = r + (i % 2 ? 1.6 : -0.6) + ((i * 7) % 3) * 0.35;
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    var d = 'M' + ((pts[0][0] + pts[pts.length - 1][0]) / 2).toFixed(1) + ' ' + ((pts[0][1] + pts[pts.length - 1][1]) / 2).toFixed(1);
    for (var j = 0; j < pts.length; j++) {
      var nx = pts[(j + 1) % pts.length];
      d += ' Q' + pts[j][0].toFixed(1) + ' ' + pts[j][1].toFixed(1) + ' ' + ((pts[j][0] + nx[0]) / 2).toFixed(1) + ' ' + ((pts[j][1] + nx[1]) / 2).toFixed(1);
    }
    return d + 'Z';
  }

  function envelopeArt(letter, i) {
    var g = 'g' + i;
    return '<svg class="env-art" viewBox="0 0 240 150" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<radialGradient id="' + g + 'w" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#F58AAE"/><stop offset=".55" stop-color="#D23A72"/><stop offset="1" stop-color="#8F1F4F"/></radialGradient>' +
      '<linearGradient id="' + g + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d2832"/><stop offset="1" stop-color="#1b181e"/></linearGradient>' +
      '</defs>' +
      '<path d="M0 0H240V150H0Z" fill="rgba(255,255,255,0.015)"/>' +
      '<path d="M0 150 L104 78" stroke="rgba(255,255,255,.08)" stroke-width="1" fill="none"/>' +
      '<path d="M240 150 L136 78" stroke="rgba(255,255,255,.08)" stroke-width="1" fill="none"/>' +
      '<path d="M0 0 L120 88 L240 0Z" fill="url(#' + g + 'f)" stroke="rgba(255,255,255,.1)" stroke-width="1"/>' +
      '<path d="M120 94 q0 14 -5 22" stroke="#B02A5B" stroke-width="4" stroke-linecap="round" fill="none" opacity=".7"/>' +
      '<path d="' + sealPath(120, 86, 21, 9) + '" fill="url(#' + g + 'w)"/>' +
      '<circle cx="120" cy="86" r="15.5" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="1"/>' +
      '<path d="M104 77 a21 21 0 0 1 14 -9" stroke="rgba(255,255,255,.35)" stroke-width="2" stroke-linecap="round" fill="none"/>' +
      '<g transform="translate(110.5 76.5) scale(.8)" fill="none" stroke="#fff" stroke-opacity=".92" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + JU.iconPaths(letter.icon) + '</g>' +
      '</svg>';
  }

  function render() {
    grid.innerHTML = '';
    data.letters.forEach(function (letter, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'env' + (opened.indexOf(letter.id) > -1 ? ' is-opened' : '');
      b.setAttribute('data-id', letter.id);
      b.setAttribute('aria-label', letter.prefix + ' ' + letter.rest);
      b.innerHTML = envelopeArt(letter, i) +
        '<span class="read" title="Read">' + JU.icon('check', 12) + '</span>' +
        '<span class="env-label"><small>' + esc(letter.prefix) + '</small><b>' + esc(letter.rest) + '</b></span>';
      grid.appendChild(b);
    });
  }

  function openLetter(id) {
    var letter = data.letters.filter(function (l) { return l.id === id; })[0];
    if (!letter) return;
    document.getElementById('letterPrefix').textContent = letter.prefix;
    document.getElementById('letterTitle').textContent = letter.rest.charAt(0).toUpperCase() + letter.rest.slice(1);
    document.getElementById('letterSeal').innerHTML = JU.icon(letter.icon, 22);
    document.getElementById('letterBody').innerHTML = letter.body.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
    document.getElementById('letterSign').innerHTML = (data.signoff || []).map(esc).join('<br>');
    JU.openDialog(dialog);

    if (opened.indexOf(id) === -1) {
      opened.push(id);
      JU.storage.set(KEY, opened);
      var card = grid.querySelector('[data-id="' + id + '"]');
      if (card) card.classList.add('is-opened');
    }
  }

  grid.addEventListener('click', function (e) {
    var btn = e.target.closest('.env');
    if (btn) openLetter(btn.getAttribute('data-id'));
  });

  render();
  JU.bindDialog(dialog);
})();
