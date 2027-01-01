/* PresLink Arcade: with no server in config.js, the pages run on the in-browser demo backend (mock.js). Loaded
   straight after config.js and before the page's own script, so the demo is in place before anything asks for it.
   A file of its own, not an inline script, so the Content-Security-Policy can allow scripts from this site only. */
if (!(window.PRESLINK_CONFIG || {}).SUPABASE_URL) document.write('<script src="mock.js?v=46"><\/script>');
