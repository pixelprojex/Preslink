/* PresLink Arcade posters: the format, the words for the mode, and the QR code, drawn into poster.html. */
(function () {
  'use strict';
  var TILE = "<g transform=\"translate(11.73 0) scale(0.08)\"><defs><clipPath id=\"qr-left\"><rect x=\"-3000\" y=\"-3000\" width=\"3000\" height=\"6000\"/></clipPath><clipPath id=\"qr-right\"><rect x=\"0\" y=\"-3000\" width=\"3000\" height=\"6000\"/></clipPath></defs><g transform=\"translate(633.2 422.52) scale(0.51) rotate(30)\"><path d=\"M -372 -301.5 V 301.5 M 372 -301.5 V 301.5\" fill=\"none\" stroke=\"#f2ea5f\" stroke-width=\"240\"/><path d=\"M -372 -300 A 372 372 0 0 1 372 -300\" fill=\"none\" stroke=\"#c33b29\" stroke-width=\"240\" /><path d=\"M 372 300 A 372 372 0 0 1 -372 300\" fill=\"none\" stroke=\"#5cb73b\" stroke-width=\"240\" /><g clip-path=\"url(#qr-left)\"><path d=\"M -372 750 A 372 372 0 0 1 372 750\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"272\" /></g><path d=\"M -372 750 A 372 372 0 0 1 372 750\" fill=\"none\" stroke=\"#8a219d\" stroke-width=\"240\" /><path d=\"M 372 1350 A 372 372 0 0 1 -372 1350\" fill=\"none\" stroke=\"#141414\" stroke-width=\"240\" /><rect x=\"-492\" y=\"750\" width=\"240\" height=\"600\" fill=\"#ffffff\" stroke=\"#141414\" stroke-width=\"22\" stroke-linejoin=\"miter\"/><rect x=\"252\" y=\"750\" width=\"240\" height=\"600\" fill=\"#ffffff\" stroke=\"#141414\" stroke-width=\"22\" stroke-linejoin=\"miter\"/><g clip-path=\"url(#qr-right)\"><path d=\"M 372 300 A 372 372 0 0 1 -372 300\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"272\" /><path d=\"M -372 -301.5 V 301.5 M 372 -301.5 V 301.5\" fill=\"none\" stroke=\"#f2ea5f\" stroke-width=\"240\"/><path d=\"M -372 -300 A 372 372 0 0 1 372 -300\" fill=\"none\" stroke=\"#c33b29\" stroke-width=\"240\" /><path d=\"M 372 300 A 372 372 0 0 1 -372 300\" fill=\"none\" stroke=\"#5cb73b\" stroke-width=\"240\" /></g><polygon points=\"0,-347 44.7,-227.5 172.1,-221.9 72.3,-142.5 106.4,-19.6 0,-90 -106.4,-19.6 -72.3,-142.5 -172.1,-221.9 -44.7,-227.5\" fill=\"#141414\"/></g></g>";
  var SITE = 'https://preslink.netlify.app/';
  var FORMATS = {
    a3: { cls: 'print', tag: 'a3', page: 'A3' },
    a4: { cls: 'print a4', tag: 'a4', page: 'A4' },
    social: { cls: 'social', tag: 'social' },
    message: { cls: 'message', tag: 'msg' },
  };
  var params = new URLSearchParams(location.search);
  var f = FORMATS[params.get('f')] ? params.get('f') : 'a3';
  var fmt = FORMATS[f];
  var honours = params.get('mode') === 'honours';
  var closes = (params.get('closes') || '').trim().slice(0, 40);
  var org = (params.get('org') || '').trim().slice(0, 120);
  document.body.className = fmt.cls + (params.has('render') ? ' render' : '');
  document.getElementById('page-size').textContent = fmt.page ? '@page { size: ' + fmt.page + '; margin: 0; }' : '';
  Array.prototype.forEach.call(document.querySelectorAll('.seg a'), function (a) { if (a.getAttribute('href') === '?f=' + f) a.setAttribute('aria-current', 'page'); });
  var save = document.getElementById('save'), label = { a3: 'A3', a4: 'A4', social: 'Social', message: 'Message' }[f];
  save.href = '/' + f;
  save.setAttribute('download', 'PresLink-Arcade-' + label + (fmt.page ? '.pdf' : '.png'));
  document.title = 'PresLink Arcade poster · ' + label;

  // Each format keeps only its own pieces: the code is for paper and messages, the photos for paper and posts.
  var drop = function (sel) { Array.prototype.forEach.call(document.querySelectorAll(sel), function (el) { el.remove(); }); };
  // The code is for paper only: the post and the message are read on the phone that would have to scan it, so they
  // carry the address and three photos instead. Paper carries the photos as captioned stories and the code in a
  // purple panel with the prices.
  if (f === 'social') { drop('.qr-tile, .stories'); document.getElementById('scan-label').textContent = 'Play now at'; }
  else if (f === 'message') drop('.stories, .terms, .scan');
  else drop('.mosaic');

  if (honours) document.getElementById('lede-win').textContent = 'Top scores are honoured.';
  var terms = document.getElementById('terms');
  if (terms) {
// The small print: who may pay, who runs it and where the terms are. The post carries only the first.
    var minors = 'Under 18s need a parent’s or guardian’s permission to pay.';
    terms.textContent = f === 'social' ? minors
      : minors + ' Run by PresLink, Presentation Brothers College, Cork' + (org ? ', under ' + org : '') + '.'
        + (closes ? ' The game closes on ' + closes + '.' : '') + ' Terms at preslink.netlify.app.';
  }

  // ---- The QR code, as inline SVG ----
  // Error correction H (30 %), so the centre tile and the rounded modules stay well inside what a reader can
  // repair. The SVG carries its own four-module quiet zone (ISO/IEC 18004), so nothing printed beside the code
  // can crowd it. The finder patterns are only lightly rounded, so the 1:1:3:1:1 ratio readers look for survives.
  var box = document.getElementById('qr');
  if (box) {
    var url = SITE + '?r=' + fmt.tag;
    var INK = '#1c1c1e';
    var qr = qrcode(0, 'H');
    qr.addData(url);
    qr.make();
    var n = qr.getModuleCount(), quiet = 4, size = n + quiet * 2;
    var num = function (v) { return (Math.round(v * 1000) / 1000).toString(); };
    // The centre tile: about a fifth of the code, whole modules, centred on the grid.
    var k = Math.round(n * 0.21);
    if ((k % 2) !== (n % 2)) k += 1;
    var first = (n - k) / 2, tx = first + quiet;
    var inFinder = function (r, c) { return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7); };
    var underTile = function (r, c) { return r >= first && r < first + k && c >= first && c < first + k; };
    var out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="geometricPrecision">', '<rect width="' + size + '" height="' + size + '" fill="#fff"/>', '<g fill="' + INK + '">'];
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (!qr.isDark(r, c) || inFinder(r, c) || underTile(r, c)) continue;
        out.push('<rect x="' + (c + quiet) + '" y="' + (r + quiet) + '" width="1" height="1" rx="0.3"/>');
      }
    }
    var finder = function (x, y) {
      out.push('<rect x="' + x + '" y="' + y + '" width="7" height="7" rx="1.2" fill="' + INK + '"/>');
      out.push('<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="5" height="5" rx="0.9" fill="#fff"/>');
      out.push('<rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="3" height="3" rx="0.5" fill="' + INK + '"/>');
    };
    finder(quiet, quiet); finder(quiet + n - 7, quiet); finder(quiet, quiet + n - 7);
    out.push('</g>');
    // the centre tile: the PresLink mark, inline so it always prints
    out.push('<rect x="' + num(tx) + '" y="' + num(tx) + '" width="' + num(k) + '" height="' + num(k) + '" rx="' + num(k * 0.18) + '" fill="#fff"/>');
    var cw = k * 0.8, cx = tx + (k - cw) / 2;
    out.push('<g transform="translate(' + num(cx) + ' ' + num(cx) + ') scale(' + num(cw / 100) + ')">' + TILE + '</g>');
    out.push('</svg>');
    box.innerHTML = out.join('');
    box.setAttribute('data-url', url);
  }

  // ---- On screen: shrink the sheet to the window ----
  var sheet = document.querySelector('.sheet'), frame = document.querySelector('.frame');
  function fit() {
    if (document.body.classList.contains('render')) return;
    sheet.style.transform = '';
    var w = sheet.offsetWidth, h = sheet.offsetHeight;
    var s = Math.min(1, (document.documentElement.clientWidth - 32) / w);
    sheet.style.transform = s < 1 ? 'scale(' + s + ')' : '';
    frame.style.width = Math.round(w * s) + 'px';
    frame.style.height = Math.round(h * s) + 'px';
  }
  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('beforeprint', function () { sheet.style.transform = ''; frame.style.width = ''; frame.style.height = ''; });
  window.addEventListener('afterprint', fit);
})();
