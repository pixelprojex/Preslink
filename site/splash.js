/* PresLink Arcade: whether the welcome plays. Loaded in the head, before anything draws. */
// The welcome animation plays once each visit: the first time the site opens in a tab, not on every reload
// (app.js notes it in sessionStorage). The other two exceptions: the way back from the
// payment page (the coin cabinet is the welcome there), and search engines and link previews, which see the
// page itself at once. Decided here, before anything draws, so there is nothing to hide after the fact.
(function () {
  try {
    var back = /session_id=|cancelled=/.test(location.search);
    var robot = /bot|crawl|spider|slurp|lighthouse|inspectiontool|facebookexternalhit|whatsapp|embedly|preview/i.test(navigator.userAgent);
    if (back || robot || sessionStorage.getItem('preslink.nosplash')) document.documentElement.classList.add('no-splash');
  } catch (e) { document.documentElement.classList.add('no-splash'); }
})();
