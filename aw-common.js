/*───────────────────────────────────────────────────
  ArticuWrite — shared client library (aw-common.js)
  Include once per page:  <script src="aw-common.js"></script>
  Provides: AW.api, AW.session, AW.toast, AW.el, guards.
───────────────────────────────────────────────────*/
(function (global) {
  'use strict';

  // ── CONFIG ─────────────────────────────────────
  var GAS = 'https://script.google.com/macros/s/AKfycbxgVhsy3WKU-hL7rW7GZaNsn0B-z6zt6iH2Q-UlpbJVqP9koAE49P175m0tR3ISGp-m/exec';

  /*── FIREBASE ─────────────────────────────────────
    Paste the Web app config from Firebase console → Project settings →
    Your apps. The switch is `enabled` below.                           */
  var AW_FIREBASE = global.AW_FIREBASE || {
    // false = the app keeps using the Google Sheet. Set true only after the
    // migration (Firebase.gs, steps 0–5) has run.
    enabled: true,
    config: {
      apiKey: 'AIzaSyCj8WTr6eaqMGhqKltiZ9444LELV-7ZDIw',
      authDomain: 'articuwrite.firebaseapp.com',
      databaseURL: 'https://articuwrite-default-rtdb.asia-southeast1.firebasedatabase.app',
      projectId: 'articuwrite',
      storageBucket: 'articuwrite.firebasestorage.app',
      messagingSenderId: '708165704313',
      appId: '1:708165704313:web:0afc74ef0e73c52ff412a8'
    },
    studentDomain: 'students.articuwrite.app'   // must match FB.STUDENT_DOMAIN in Firebase.gs
  };
  global.AW_FIREBASE = AW_FIREBASE;

  var AW = {
    GAS: GAS,
    firebaseOn: !!(AW_FIREBASE.enabled && AW_FIREBASE.config && AW_FIREBASE.config.apiKey),
    // where to send unauthenticated users
    LOGIN_PAGE: 'login.html',
    STUDENT_HOME: 'student.html',
    TEACHER_HOME: 'teacher.html',
  };

  /*── API ──────────────────────────────────────────
    POST via fetch (preferred). Falls back to JSONP GET
    if fetch is blocked by CORS/redirect on some setups.
    Returns a Promise resolving to the parsed response.
  ─────────────────────────────────────────────────*/
  AW._legacyApi = function (action, payload) {
    payload = payload || {};
    return postJSON(action, payload).catch(function () {
      // fallback to JSONP for read actions
      return jsonp(action, payload);
    });
  };

  // Firebase on: fbdata.js answers (Firestore, or Apps Script for the rest).
  AW.api = function (action, payload) {
    if (!AW.firebaseOn) return AW._legacyApi(action, payload);
    return AW.firebaseReady().then(function (FB) { return FB.call(action, payload || {}); })
      .then(function (res) {
        if (res && res.success === false && (res.error === 'SESSION_EXPIRED' || res.error === 'CLASS_ARCHIVED')) {
          AW.session.clear();
          if (!/(login|signup)\.html/.test(location.pathname))
            location.href = AW.LOGIN_PAGE + (res.error === 'CLASS_ARCHIVED' ? '?closed=1' : '');
        }
        return res;
      });
  };

  /*── Firebase SDK + fbdata.js, loaded once on first use ──*/
  var FB_SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var _fbLoad = null;
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res;
      s.onerror = function () { rej(new Error('Không tải được ' + src)); };
      document.head.appendChild(s);
    });
  }
  AW.firebaseReady = function () {
    if (!_fbLoad) {
      _fbLoad = loadScript(FB_SDK + 'firebase-app-compat.js')
        .then(function () { return Promise.all([loadScript(FB_SDK + 'firebase-auth-compat.js'),
                                                loadScript(FB_SDK + 'firebase-firestore-compat.js'),
                                                loadScript(FB_SDK + 'firebase-database-compat.js')]); })
        .then(function () { return loadScript('fbdata.js?v=12'); })
        .then(function () { return global.FB; });
      _fbLoad.catch(function () { _fbLoad = null; });   // allow a retry after a network error
    }
    return _fbLoad;
  };

  /*── AW.apiLarge ──────────────────────────────────────────────────
    For payloads too big for JSONP (e.g. Items JSON with 30 sentences).
    Fire-and-confirm pattern:
      1. POST the full payload immediately (GAS stores it; browser can't
         read CORS response body from GAS, so we don't try).
      2. After 1.5 s, JSONP a slim payload (items: []) to confirm creation.
    Generate setId client-side so both steps share the same identity.   */
  AW.apiLarge = function (action, payload) {
    var sid = payload.setId || ('tr_' + Date.now().toString(36).toUpperCase());
    var full = {}; for (var k in payload) full[k] = payload[k]; full.setId = sid;
    var slim = {}; for (var k2 in payload) slim[k2] = payload[k2];
    slim.setId = sid; slim.items = []; // strip items so JSONP URL stays short

    // Step 1: fire POST (best-effort; can't read response due to CORS)
    postJSON(action, full).catch(function () {});

    // Step 2: after 1.5 s confirm via JSONP slim payload
    return new Promise(function (resolve) {
      var done = false;
      var ok = function (v) { if (!done) { done = true; resolve(v); } };
      // Safety net — always resolve after 10 s
      setTimeout(function () { ok({ success: true, data: { setId: sid } }); }, 10000);
      setTimeout(function () {
        jsonp(action, slim)
          .then(function (res) { ok(res && res.success ? res : { success: true, data: { setId: sid } }); })
          .catch(function () { ok({ success: true, data: { setId: sid } }); });
      }, 1500);
    });
  };

  function postJSON(action, payload) {
    return fetch(GAS, {
      method: 'POST',
      // text/plain avoids CORS preflight against Apps Script
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: action, payload: payload }),
      redirect: 'follow',
    }).then(function (r) { return r.json(); });
  }

  var _jsonpId = 0;
  function jsonp(action, payload) {
    return new Promise(function (resolve, reject) {
      var cb = 'awcb_' + (++_jsonpId) + '_' + Date.now();
      var timer = setTimeout(function () { cleanup(); reject(new Error('JSONP timeout')); }, 20000);
      global[cb] = function (data) { cleanup(); resolve(data); };
      function cleanup() {
        clearTimeout(timer);
        try { delete global[cb]; } catch (e) { global[cb] = undefined; }
        if (s && s.parentNode) s.parentNode.removeChild(s);
      }
      var params = new URLSearchParams({
        action: action, callback: cb, payload: JSON.stringify(payload),
      });
      var s = document.createElement('script');
      s.src = GAS + '?' + params.toString();
      s.onerror = function () { cleanup(); reject(new Error('JSONP network error')); };
      document.head.appendChild(s);
    });
  }

  /*── SESSION ─────────────────────────────────────────────────────
      Tab-close: "Remember me" = localStorage (survives close, 12h TTL).
                 No "Remember me" = sessionStorage (dies with tab).
      Idle-out:  45 min of no mouse/keyboard/touch → auto logout.
      API keys (aw_gemini_key) are intentionally kept across sessions.
  ─────────────────────────────────────────────────────────────────*/
  var SKEY           = 'aw_session';
  var IDLE_KEY       = 'aw_last_active';
  var IDLE_LIMIT_MS  = 45 * 60 * 1000;   // 45 minutes
  var SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours hard cap

  function _refreshIdle() {
    try { localStorage.setItem(IDLE_KEY, String(Date.now())); } catch(e) {}
  }
  function _isIdle() {
    try {
      var t = parseInt(localStorage.getItem(IDLE_KEY) || '0', 10);
      // If IDLE_KEY never set (first visit), not idle
      return t > 0 && (Date.now() - t) > IDLE_LIMIT_MS;
    } catch(e) { return false; }
  }

  AW.session = {
    // opts.remember = true  → localStorage (persists after tab close)
    // opts.remember = false → sessionStorage (cleared when tab closes)
    // Default is FALSE — safer for shared/lab computers
    set: function(obj, opts) {
      var remember = !!(opts && opts.remember === true);
      var payload  = JSON.stringify({ data:obj, exp:Date.now()+SESSION_TTL_MS });
      try { sessionStorage.removeItem(SKEY); } catch(e) {}
      try { localStorage.removeItem(SKEY);   } catch(e) {}
      try {
        if (remember) localStorage.setItem(SKEY, payload);
        else          sessionStorage.setItem(SKEY, payload);
      } catch(e) {}
      _refreshIdle();
    },
    get: function() {
      var raw = null;
      try { raw = sessionStorage.getItem(SKEY) || localStorage.getItem(SKEY); } catch(e) {}
      if (!raw) return null;
      try {
        var o = JSON.parse(raw);
        if (!o || !o.data || !o.exp) { AW.session.clear(); return null; }
        if (Date.now() > o.exp)      { AW.session.clear(); return null; }
        if (_isIdle())               { AW.session.clear(); return null; }
        return o.data;
      } catch(e) { AW.session.clear(); return null; }
    },
    clear: function() {
      try { localStorage.removeItem(SKEY);   } catch(e) {}
      try { sessionStorage.removeItem(SKEY); } catch(e) {}
      // Firebase keeps its own sign-in: end it too (idle-out, logout, expiry)
      if (AW.firebaseOn) AW.firebaseReady().then(function (FB) { return FB.signOut(); }).catch(function () {});
      // Keep: aw_gemini_key, aw_groq_key, aw_last_active
    },
    role:   function() { var s = AW.session.get(); return s ? s.role : null; },
    require: function(role) {
      var s = AW.session.get();
      if (!s || (role && s.role !== role)) {
        location.href = AW.LOGIN_PAGE;
        return null;
      }
      _refreshIdle(); // reset idle clock on every page load
      return s;
    },
    logout: function() {
      var go = function () { location.href = AW.LOGIN_PAGE; };
      if (!AW.firebaseOn) { AW.session.clear(); go(); return; }
      // wait for the Firebase sign-out (max 2 s) before leaving the page
      try { localStorage.removeItem(SKEY); sessionStorage.removeItem(SKEY); } catch (e) {}
      Promise.race([AW.firebaseReady().then(function (FB) { return FB.signOut(); }),
                    new Promise(function (r) { setTimeout(r, 2000); })]).then(go, go);
    },
  };

  // Activity listeners — reset idle clock on any interaction
  // (throttled to once per minute to avoid excessive localStorage writes)
  var _idleThrottle = 0;
  function _onActivity() {
    var now = Date.now();
    if (now - _idleThrottle > 60000) { _idleThrottle = now; _refreshIdle(); }
  }
  ['click','keydown','touchstart','scroll'].forEach(function(ev) {
    document.addEventListener(ev, _onActivity, { passive:true, capture:true });
  });

  // Gemini key is stored separately (never leaves device)
  AW.geminiKey = {
    get: function () { return localStorage.getItem('aw_gemini_key') || ''; },
    set: function (k) { localStorage.setItem('aw_gemini_key', k || ''); },
  };
  AW.groqKey = {
    get: function () { return localStorage.getItem('aw_groq_key') || ''; },
    set: function (k) { localStorage.setItem('aw_groq_key', k || ''); },
  };

  /*── DOM + UX helpers ─────────────────────────────*/
  AW.el = function (sel, root) { return (root || document).querySelector(sel); };
  AW.els = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var _toastEl = null;
  AW.toast = function (msg, kind, ms) {
    if (!_toastEl) {
      _toastEl = document.createElement('div');
      _toastEl.className = 'aw-toast';
      document.body.appendChild(_toastEl);
    }
    _toastEl.textContent = msg;
    _toastEl.className = 'aw-toast show' + (kind ? ' ' + kind : '');
    clearTimeout(_toastEl._t);
    _toastEl._t = setTimeout(function () {
      _toastEl.className = 'aw-toast' + (kind ? ' ' + kind : '');
    }, ms || 2600);
  };

  // Inject the shared logo mark (pencil-in-rounded-square) as SVG string
  AW.logoSVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M5.4 18.6 6.39 15.21 16.15 5.45 18.55 7.85 8.79 17.61Z"/><path d="M6.39 15.21 8.79 17.61M14.95 6.65 17.35 9.05"/><path d="M5.4 18.6H13.1M15.5 18.6H17.7"/></svg>';

  AW.brandLockup = function () {
    return '<a class="aw-logo" href="#" aria-label="Writing App"><span class="aw-logo-mark">' + AW.logoSVG +
           '</span><span class="aw-logo-name">ArticuWrite</span></a>';
  };

  // word counter for essays
  /* The overall band is computed by the app from the four criteria. When the
     AI's text quotes its own overall ("Điểm Overall đạt 5.5") and that differs,
     the number in the text is replaced so the page never contradicts itself.
     Also used when showing feedback saved before this check existed. */
  AW.syncOverall = function (text, overall) {
    var o = parseFloat(overall);
    if (!text || isNaN(o)) return text;
    var shown = (Math.round(o * 2) / 2).toFixed(1);
    return String(text).replace(/((?:overall(?:\s+band)?|band\s+overall|điểm\s+tổng(?:\s+thể)?|tổng\s+điểm)[^0-9\n]{0,24}?)(\d(?:[.,]\d)?)(?!\d)/gi,
      function (m, pre, num) { return pre + shown; });
  };
  /* The AI's band description is one run-on paragraph: "TR (5.0): … LR (6.0): … GRA (5.0): … CC (5.0): …".
     Show it as one line per criterion (also for feedback saved earlier). Text without those labels is shown as is. */
  AW.bandDescHtml = function (text) {
    var t = String(text || '').trim(); if (!t) return '';
    var re = /\b(TR|TA|CC|LR|GRA)\s*\(\s*(\d(?:[.,]\d)?)\s*\)\s*:\s*/g, m, hits = [];
    while ((m = re.exec(t))) hits.push({ k: m[1], s: m[2].replace(',', '.'), at: m.index, end: re.lastIndex });
    if (!hits.length) return AW.esc(t);
    var out = '', intro = t.slice(0, hits[0].at).trim();
    if (intro) out += '<div class="bd-intro">' + AW.esc(intro) + '</div>';
    hits.forEach(function (h, i) {
      var body = t.slice(h.end, i + 1 < hits.length ? hits[i + 1].at : t.length).trim().replace(/[.;\s]+$/, '');
      out += '<div class="bd-row"><b class="bd-k">' + h.k + '</b><span class="bd-s">' + h.s + '</span><span class="bd-t">' + AW.esc(body) + '</span></div>';
    });
    return '<div class="bd">' + out + '</div>';
  };
  AW.wordCount = function (text) {
    var t = (text || '').replace(/<[^>]*>/g, ' ').trim();
    return t ? t.split(/\s+/).length : 0;
  };

  // load Google Fonts once
  (function loadFonts() {
    if (document.getElementById('aw-fonts')) return;
    var l = document.createElement('link');
    l.id = 'aw-fonts'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap';
    document.head.appendChild(l);
  })();

  /*── icons (inline SVG) ───────────────────────────*/
  var IC = {
    modes:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    library:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 5a1 1 0 0 1 1-1h5v16H5a1 1 0 0 1-1-1V5z"/><path d="M14 4h5a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-5V4z"/></svg>',
    progress:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    settings:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.2.62.79 1.05 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    live:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M5 12a7 7 0 0 1 14 0M2 12a10 10 0 0 1 20 0"/></svg>',
    results:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h4"/></svg>',
    overview:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>',
    bell:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>',
    menu:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12h18M3 6h18M3 18h18"/></svg>',
    tasks:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/></svg>',
    chat:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
    board:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20l4-4 4 4"/></svg>',
    translate:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h8M8 3v2M6 5c0 4 3 7 6 8M10 5c0 4-3 7-6 8M13 21l4-9 4 9M14.5 18h5"/></svg>',
    pen:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/></svg>',
    clock:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></svg>',
    home:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l9-7 9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
    exam:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="14" r="7"/><path d="M12 10.5V14l2 1.5M10 3h4M12 3v4M18.5 7.5l1.5-1.5"/></svg>',
    classroom:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="11" rx="1.5"/><path d="M7 7h6M7 10h4"/><circle cx="17" cy="18" r="2"/><path d="M13 22c0-2 1.8-3 4-3s4 1 4 3"/></svg>',
    homework:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 9.5V20h14V9.5"/><path d="M10 17l1-3 4-4 2 2-4 4z"/></svg>',
    copy:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
    pause:  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>',
    save:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>',
  };
  AW.icon = function (name) { return IC[name] || ''; };

  /*──────── dark mode ────────
     data-theme="dark" on <html> (set early by a tiny script in each page's <head>);
     the choice is kept in localStorage; it starts in light mode. */
  var MOON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  AW.theme = function () { return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; };
  AW.setTheme = function (t) {
    t = t === 'dark' ? 'dark' : 'light';
    if (t === 'dark') document.documentElement.setAttribute('data-theme', 'dark'); else document.documentElement.removeAttribute('data-theme');
    try { localStorage.setItem('aw_theme', t); } catch (e) {}
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', t === 'dark' ? '#0E1828' : '#3774BD');
    [].forEach.call(document.querySelectorAll('[data-theme-switch]'), function (b) { b.setAttribute('aria-checked', String(t === 'dark')); });
  };
  AW.themeSwitchHtml = function () {
    return '<button type="button" class="aw-switch" role="switch" data-theme-switch aria-label="Dark mode" title="Dark mode" aria-checked="' + (AW.theme() === 'dark') + '"></button>';
  };
  AW.themeRowHtml = function () { return '<div class="aw-theme-row" title="Dark mode">' + MOON + AW.themeSwitchHtml() + '</div>'; };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-theme-switch]'); if (!b) return;
    AW.setTheme(AW.theme() === 'dark' ? 'light' : 'dark');
  });
  document.addEventListener('DOMContentLoaded', function () { AW.setTheme(AW.theme()); });

  /*── One sidebar for every page ─────────────────────
     AW.navFor(role, active, home): the same short rail everywhere. On its own
     home page (teacher.html / student.html) a section is switched in place
     (data-nav); from any other page it is a link back to that section.   */
  var NAV = {
    teacher: { home: 'teacher.html', items: [
      ['overview', 'Overview', 'overview'], ['live', 'Live', 'live'], ['assignments', 'Tasks', 'tasks'],
      ['results', 'Results', 'progress'], ['queries', 'Questions', 'chat'],
      ['board', 'Board', 'board', 'board.html'], ['library', 'Library', 'library', 'library.html'],
      ['settings', 'Settings', 'settings'] ] },
    student: { home: 'student.html', items: [
      ['modes', 'Practice', 'modes'], ['test', 'Test', 'exam'], ['board', 'Board', 'board', 'board.html'], ['library', 'Library', 'library', 'library.html'],
      ['progress', 'Progress', 'progress'], ['notes', 'Notes', 'pen'], ['translate', 'Translate', 'translate'], ['qa', 'Q&A', 'chat'],
      ['settings', 'Settings', 'settings'] ] }
  };
  AW.navFor = function (role, active, onHome) {
    var n = NAV[role === 'teacher' ? 'teacher' : 'student'];
    return n.items.map(function (it) {
      var o = { id: it[0], label: it[1], icon: it[2], active: it[0] === active };
      if (it[3]) o.href = it[3];
      else if (!onHome) o.href = n.home + (it[0] === n.items[0][0] ? '' : '#' + it[0]);
      return o;
    });
  };

  /*── My notes: vocabulary + free notes, saved with the student's account
     (student.html#notes and the drawer on the writing page). Export PDF gives
     them a copy that outlives the class.                                   */
  AW.notesPanel = function (el) {
    el.innerHTML =
      '<div style="max-width:860px">' +
        '<label class="aw-label" for="awNtV">Vocabulary</label>' +
        '<textarea class="aw-input" id="awNtV" rows="9" style="resize:vertical;width:100%;box-sizing:border-box" placeholder="word / collocation — nghĩa — ví dụ" disabled></textarea>' +
        '<label class="aw-label" for="awNtN" style="margin-top:12px;display:block">Notes</label>' +
        '<textarea class="aw-input" id="awNtN" rows="9" style="resize:vertical;width:100%;box-sizing:border-box" placeholder="Ghi chú của bạn…" disabled></textarea>' +
        '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px">' +
          '<button type="button" class="aw-btn aw-btn-primary" id="awNtSave" disabled>Save</button>' +
          '<button type="button" class="aw-btn aw-btn-ghost" id="awNtPdf">⤓ Export PDF</button>' +
          '<span id="awNtSt" style="font-size:.82rem;color:var(--aw-ink-3)">Loading…</span></div></div>';
    var v = el.querySelector('#awNtV'), n = el.querySelector('#awNtN'), st = el.querySelector('#awNtSt'),
        btn = el.querySelector('#awNtSave'), t = null;
    function save() {
      clearTimeout(t); st.textContent = 'Saving…';
      AW.api('notes.save', { vocab: v.value, notes: n.value }).then(function (res) {
        st.textContent = res && res.success ? 'Saved ✓' : ((res && res.error) || 'Chưa lưu được — thử lại.');
      }, function () { st.textContent = 'Chưa lưu được — kiểm tra mạng.'; });
    }
    // nothing can be typed (or saved over the stored notes) until they have loaded
    AW.api('notes.get', {}).then(function (res) {
      if (!res || !res.success) { st.textContent = (res && res.error) || 'Không tải được ghi chú.'; return; }
      v.value = res.data.vocab || ''; n.value = res.data.notes || '';
      v.disabled = n.disabled = btn.disabled = false; st.textContent = '';
      [v, n].forEach(function (x) { x.oninput = function () { st.textContent = 'Not saved yet'; clearTimeout(t); t = setTimeout(save, 1500); }; });
      btn.onclick = save;
    }, function () { st.textContent = 'Không tải được ghi chú — kiểm tra mạng.'; });
    el.querySelector('#awNtPdf').onclick = function () {
      var s = AW.session.get() || {}, w = window.open('', '_blank');
      if (!w) { AW.toast('Hãy cho phép cửa sổ bật lên để xuất PDF.', 'err'); return; }
      w.document.write('<html><head><title>My Notes</title><style>@import url(https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap);body{font-family:\'Be Vietnam Pro\',system-ui,sans-serif;max-width:720px;margin:30px auto;padding:0 20px;color:var(--aw-ink)}h2{color:#3774BD;font-size:1.05rem;margin:22px 0 6px}pre{white-space:pre-wrap;font:inherit;line-height:1.6;margin:0}</style></head><body>' +
        '<h1>My Notes</h1><p style="color:#62678A">' + AW.esc(s.name || '') + ' · ' + new Date().toLocaleDateString('vi-VN') + '</p>' +
        '<h2>Vocabulary</h2><pre>' + AW.esc(v.value) + '</pre><h2>Notes</h2><pre>' + AW.esc(n.value) + '</pre></body></html>');
      w.document.close(); setTimeout(function () { w.print(); }, 300);
    };
  };

  /*── Names cut short by the column: mark them so hovering shows the full
     text (.res-who.trunc .res-full). Re-checked when the window resizes. */
  AW.markTruncated = function (root) {
    (root || document).querySelectorAll('.res-who').forEach(function (w) {
      var n = w.querySelector('.res-nm');
      if (n) w.classList.toggle('trunc', n.scrollWidth > n.clientWidth + 1);
    });
  };
  var _truncT = null;
  global.addEventListener('resize', function () { clearTimeout(_truncT); _truncT = setTimeout(function () { AW.markTruncated(); }, 150); });

  /*── Overdue homework: the student can't open it, only ask for more time.
     a = { topicId, topic, myDeadline|deadline }. opts.onClose runs on Close. */
  AW.showOverdue = function (a, opts) {
    opts = opts || {};
    var old = document.getElementById('awOverdue'); if (old) old.remove();
    var bg = document.createElement('div');
    bg.id = 'awOverdue'; bg.className = 'aw-od-bg';
    bg.innerHTML =
      '<div class="aw-od" role="dialog" aria-modal="true" aria-labelledby="awOdT">' +
        '<div class="aw-od-ic">' + AW.icon('clock') + '</div>' +
        '<h2 id="awOdT">This homework is overdue</h2>' +
        '<p class="aw-od-sub"><b>' + AW.esc(a.topic || '') + '</b><br>Deadline: ' + AW.esc(AW.fmtDate(a.myDeadline || a.deadline)) + '</p>' +
        '<div id="awOdBody"><span class="aw-spin aw-spin-dark"></span></div>' +
        '<div class="aw-od-foot"><button type="button" class="aw-btn aw-btn-ghost" id="awOdClose">Close</button></div>' +
      '</div>';
    document.body.appendChild(bg);
    function close() { bg.remove(); if (opts.onClose) opts.onClose(); }
    document.getElementById('awOdClose').onclick = close;
    bg.onclick = function (e) { if (e.target === bg) close(); };
    var body = document.getElementById('awOdBody');
    function askForm(note) {
      body.innerHTML = (note ? '<p class="aw-od-note">' + note + '</p>' : '') +
        '<p class="aw-od-txt">Ask your teacher for more time. They get a message and can give you a new deadline.</p>' +
        '<label class="aw-label" for="awOdReason">Reason (optional)</label>' +
        '<textarea class="aw-input" id="awOdReason" rows="3" maxlength="500" placeholder="e.g. I was sick on Monday"></textarea>' +
        '<button type="button" class="aw-btn aw-btn-dark aw-btn-block" id="awOdAsk" style="margin-top:12px">Ask for an extension</button>';
      document.getElementById('awOdAsk').onclick = function () {
        var b = this; b.disabled = true; b.textContent = 'Sending…';
        AW.api('write.requestExtension', { topicId: a.topicId, reason: document.getElementById('awOdReason').value.trim() })
          .then(function (res) {
            if (res && res.success) waiting(new Date().toISOString());
            else { b.disabled = false; b.textContent = 'Ask for an extension'; AW.toast((res && res.error) || 'Could not send the request', 'err'); }
          });
      };
    }
    function waiting(when) {
      body.innerHTML = '<p class="aw-od-note ok">Request sent' + (when ? ' on ' + AW.esc(AW.fmtDate(when)) : '') +
        '. Your teacher will see it; when they extend the deadline the task opens again.</p>';
    }
    AW.api('write.myExtensionRequest', { topicId: a.topicId }).then(function (res) {
      var r = res && res.success && res.data;
      if (r && r.status === 'pending') waiting(r.createdAt);
      else if (r && r.status === 'declined') askForm('Your teacher declined the last request.');
      else askForm('');
    }).catch(function () { askForm(''); });
  };

  /*── SHELL renderer (sidebar + topbar) ────────────*/
  AW.renderShell = function (opts) {
    var s = AW.session.get() || {};
    var name = (opts.user && opts.user.name) || s.name || s.email || 'User';
    var roleLabel = (opts.user && opts.user.role) || (s.role === 'teacher' ? 'Teacher' : 'Student');
    var initials = name.split(/\s+/).map(function (w) { return w[0] || ''; }).slice(0, 2).join('').toUpperCase();

    var navHtml = opts.nav.map(function (n) {
      var cls = 'aw-nav' + (n.sub ? ' aw-nav-sub' : '') + (n.active ? ' active' : '');
      var ic = n.icon ? AW.icon(n.icon) : '';
      return '<a class="' + cls + '" ' + (n.href ? 'href="' + n.href + '"' : 'data-nav="' + n.id + '"') + '>' +
             ic + '<span>' + n.label + '</span></a>';
    }).join('');

    var html =
      '<div class="aw-shell">' +
        '<aside class="aw-side" id="awSide">' +
          AW.brandLockup() + navHtml +
          '<div class="aw-side-foot">' +
            AW.themeRowHtml() +
            '<div class="aw-avatar" title="' + AW.esc(name) + ' · ' + roleLabel + '">' + initials + '</div>' +
            '<button class="aw-nav" id="awLogout" title="Sign out">' + AW.icon('logout') + '<span>Sign out</span></button>' +
          '</div>' +
        '</aside>' +
        '<div class="aw-main">' +
          '<header class="aw-topbar">' +
            '<button class="aw-menu-btn" id="awMenuBtn" aria-label="Menu">' + AW.icon('menu') + '</button>' +
            '<div><div class="aw-eyebrow">' + (opts.eyebrow || '') + '</div>' +
            '<h1 class="aw-page-title" id="awPageTitle">' + (opts.title || '') + '</h1></div>' +
            '<div class="aw-topbar-right" id="awTopRight"></div>' +
          '</header>' +
          '<main class="aw-content" id="awContent"></main>' +
        '</div>' +
      '</div>';

    document.getElementById(opts.mount || 'app').innerHTML = html;
    document.getElementById('awLogout').onclick = function () { AW.session.logout(); };

    // ── Idle auto-logout with 5-minute warning ──────────────────
    // Check every 60s. Show banner at T-5min, logout at T=0.
    var _idleWarned = false;
    var _idleCheck = setInterval(function() {
      try {
        var t   = parseInt(localStorage.getItem(IDLE_KEY) || '0', 10);
        if (!t) return;
        var ago = Date.now() - t;
        var warn5 = IDLE_LIMIT_MS - 5 * 60 * 1000; // 40 min

        if (ago >= IDLE_LIMIT_MS) {
          clearInterval(_idleCheck);
          AW.session.clear();
          // Show message before redirect so user understands what happened
          var overlay = document.createElement('div');
          overlay.style.cssText = 'position:fixed;inset:0;background:rgba(16,34,46,.85);z-index:99999;display:flex;align-items:center;justify-content:center';
          overlay.innerHTML = '<div style="background:var(--aw-surface);border-radius:16px;padding:28px 32px;max-width:380px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.4)">' +
            '<div style="font-size:2rem;margin-bottom:10px">⏰</div>' +
            '<h2 style="margin:0 0 8px;font-size:1.1rem">Phiên làm việc đã hết hạn</h2>' +
            '<p style="color:var(--aw-ink-2);font-size:.9rem;margin:0 0 18px">Bạn không hoạt động trong 45 phút. Vui lòng đăng nhập lại.</p>' +
            '<a href="' + AW.LOGIN_PAGE + '" style="display:inline-block;background:#3774BD;color:#fff;padding:10px 24px;border-radius:24px;text-decoration:none;font-weight:700">Sign in again</a>' +
          '</div>';
          document.body.appendChild(overlay);
          setTimeout(function(){ location.href = AW.LOGIN_PAGE; }, 3000);

        } else if (!_idleWarned && ago >= warn5) {
          _idleWarned = true;
          var mins = Math.ceil((IDLE_LIMIT_MS - ago) / 60000);
          // Show dismissible warning toast
          var warn = document.createElement('div');
          warn.id = 'aw-idle-warn';
          warn.style.cssText = 'position:fixed;bottom:80px;left:50%;transform:translateX(-50%);' +
            'background:#B42318;color:#fff;padding:12px 20px;border-radius:12px;z-index:9998;' +
            'font-size:.88rem;font-weight:600;box-shadow:0 4px 20px rgba(0,0,0,.3);' +
            'display:flex;align-items:center;gap:12px;max-width:360px;text-align:left';
          warn.innerHTML = '⏰ Còn <b>' + mins + ' phút</b> trước khi tự động đăng xuất. <button onclick="this.parentNode.remove()" style="background:rgba(255,255,255,.2);border:none;border-radius:8px;color:#fff;padding:4px 10px;cursor:pointer;font-size:.8rem">Dismiss</button>';
          document.body.appendChild(warn);
        }
      } catch(e) {}
    }, 60000);
    var menuBtn = document.getElementById('awMenuBtn');
    if (menuBtn) menuBtn.onclick = function (e) {
      e.stopPropagation();  // prevent the outside-click listener from immediately closing it
      document.getElementById('awSide').classList.toggle('open');
    };
    // close sidebar when clicking outside on mobile (only when actually open)
    document.addEventListener('click', function(e){
      var side = document.getElementById('awSide');
      if (!side || !side.classList.contains('open')) return;
      if (side.contains(e.target)) return;               // click inside sidebar
      if (menuBtn && menuBtn.contains(e.target)) return; // click on the button itself
      side.classList.remove('open');
    });
    AW.els('[data-nav]').forEach(function (a) {
      a.onclick = function () { if (opts.onNav) opts.onNav(a.getAttribute('data-nav'), a); };
    });
    return document.getElementById('awContent');
  };

  AW.setActiveNav = function (id) {
    AW.els('.aw-nav').forEach(function (a) { a.classList.remove('active'); });
    var el = AW.el('[data-nav="' + id + '"]'); if (el) el.classList.add('active');
  };

  AW.scoreClass = function (n) {
    n = parseFloat(n); if (isNaN(n)) return '';
    return n >= 80 ? 'aw-score-hi' : n >= 60 ? 'aw-score-mid' : 'aw-score-lo';
  };
  AW.esc = function (str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c];
    });
  };

  // Strip HTML tags, return plain text (for displaying saved richtext prompts)
  /*  HTML (e.g. a prompt typed in the teacher's editor) → plain text that keeps
      the teacher's line breaks: <br> and the end of each block (div, p, li …)
      become a new line. Plain textContent ran the lines together.          */
  AW.stripHtml = function (html) {
    var tmp = document.createElement('div');
    tmp.innerHTML = html || '';
    tmp.querySelectorAll('br').forEach(function (b) { b.replaceWith('\n'); });
    var BLOCK = /^(DIV|P|LI|H[1-6]|TR|BLOCKQUOTE|PRE|UL|OL|TABLE)$/;
    tmp.querySelectorAll('div,p,li,h1,h2,h3,h4,h5,h6,tr,blockquote,pre').forEach(function (el) {
      // the browser keeps the first line as bare text and puts each later line in a <div>
      var prev = el.previousSibling;
      if (prev && !(prev.nodeType === 1 && BLOCK.test(prev.tagName)) && !/\n$/.test(prev.textContent)) el.before('\n');
      el.append('\n');
    });
    return (tmp.textContent || '').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  };

  /*  AW.fmtDate — format any date string/value as local dd/MM/yyyy HH:mm.
      Uses the browser's timezone automatically (no hardcoded UTC+7).
      If the value is just a date (yyyy-MM-dd), shows only the date part.
      Falls back to the raw string if parsing fails.                        */
  AW.fmtDate = function (val) {
    if (!val) return '—';
    var s = String(val).trim();
    if (!s) return '—';
    var d = new Date(s);
    if (isNaN(d.getTime())) return s; // unparseable → show raw
    // Date-only input (yyyy-MM-dd): show as dd/MM/yyyy without time
    var dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(s);
    if (dateOnly) {
      return d.toLocaleDateString('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric' });
    }
    // Full datetime: show dd/MM/yyyy HH:mm
    return d.toLocaleDateString('vi-VN', { day:'2-digit', month:'2-digit', year:'numeric' }) +
           ' ' + d.toLocaleTimeString('vi-VN', { hour:'2-digit', minute:'2-digit', hour12:false });
  };

  /*──────── Today's Word widget ────────
    Rotates at 3 AM (server-side day index) OR after every 5 logins.
    Renders into the element with id given (default 'todaysWord').
  */
  /* The word comes from the Vocabulary tab of the Sheet (Apps Script). The
     last answer is kept on the device and shown at once; if Apps Script is
     slow, fails or the tab is empty, a built-in list takes over, so the
     card never disappears. Same day rule as the server: changes at 3 AM. */
  var TW_KEY = 'aw_todays_word';
  var TW_FALLBACK = [
    ['substantial','səbˈstænʃl','B2','đáng kể, lớn','considerable, significant','There was a substantial increase in online shopping.'],
    ['decline','dɪˈklaɪn','B2','giảm, sụt giảm','decrease, fall, drop','The number of visitors declined sharply after 2010.'],
    ['fluctuate','ˈflʌktʃueɪt','C1','dao động, lên xuống thất thường','vary, rise and fall','Oil prices fluctuated throughout the decade.'],
    ['proportion','prəˈpɔːʃn','B2','tỉ lệ, phần','share, percentage, ratio','A larger proportion of women chose education.'],
    ['approximately','əˈprɒksɪmətli','B2','xấp xỉ, khoảng','roughly, around, about','Approximately half of the respondents agreed.'],
    ['detrimental','ˌdetrɪˈmentl','C1','có hại','harmful, damaging','Lack of sleep is detrimental to health.'],
    ['beneficial','ˌbenɪˈfɪʃl','B2','có lợi','advantageous, helpful','Regular exercise is beneficial for students.'],
    ['inevitable','ɪnˈevɪtəbl','B2','tất yếu, không tránh khỏi','unavoidable, certain','Some job losses are inevitable as technology advances.'],
    ['ubiquitous','juːˈbɪkwɪtəs','C1','có mặt khắp nơi','widespread, pervasive','Smartphones have become ubiquitous in modern life.'],
    ['stringent','ˈstrɪndʒənt','C1','nghiêm ngặt','strict, rigorous','Governments should impose stringent rules on pollution.'],
    ['alleviate','əˈliːvieɪt','C1','làm giảm nhẹ','ease, relieve, reduce','Building more housing could alleviate the problem.'],
    ['exacerbate','ɪɡˈzæsəbeɪt','C1','làm trầm trọng thêm','worsen, aggravate','Heavy traffic exacerbates air pollution in cities.'],
    ['predominantly','prɪˈdɒmɪnəntli','C1','chủ yếu','mainly, mostly, largely','The workforce is predominantly young.'],
    ['considerable','kənˈsɪdərəbl','B2','đáng kể','substantial, significant','The project requires considerable investment.'],
    ['phenomenon','fəˈnɒmɪnən','B2','hiện tượng','occurrence, trend','Remote work is a relatively new phenomenon.'],
    ['sustainable','səˈsteɪnəbl','B2','bền vững','viable, long-lasting','Cities need more sustainable forms of transport.'],
    ['accessible','əkˈsesəbl','B2','dễ tiếp cận','available, reachable','Online courses make education more accessible.'],
    ['diminish','dɪˈmɪnɪʃ','C1','giảm bớt, thu nhỏ','reduce, lessen','The importance of printed books has diminished.'],
    ['surge','sɜːdʒ','C1','tăng vọt','soar, rocket, jump','There was a surge in demand during the holidays.'],
    ['plummet','ˈplʌmɪt','C1','giảm mạnh, lao dốc','plunge, drop sharply','Sales plummeted in the final quarter.'],
    ['comparable','ˈkɒmpərəbl','B2','tương đương','similar, equivalent','The figures for the two cities were comparable.'],
    ['subsequently','ˈsʌbsɪkwəntli','B2','sau đó','later, afterwards','The rate peaked in 2015 and subsequently fell.'],
    ['crucial','ˈkruːʃl','B2','then chốt, rất quan trọng','vital, essential','Teachers play a crucial role in shaping attitudes.'],
    ['controversial','ˌkɒntrəˈvɜːʃl','B2','gây tranh cãi','debatable, contentious','Animal testing remains a controversial issue.'],
    ['incentive','ɪnˈsentɪv','B2','động lực, khuyến khích','motivation, reward','Tax cuts give companies an incentive to invest.'],
    ['mitigate','ˈmɪtɪɡeɪt','C1','giảm thiểu','lessen, reduce, ease','Planting trees can mitigate the effects of heat.'],
    ['disparity','dɪˈspærəti','C1','sự chênh lệch','gap, difference, inequality','There is a wide disparity between urban and rural incomes.'],
    ['steadily','ˈstedɪli','B2','đều đặn, từ từ','gradually, consistently','The population grew steadily over the period.'],
    ['outweigh','ˌaʊtˈweɪ','C1','vượt trội hơn','exceed, override','The benefits clearly outweigh the drawbacks.'],
    ['compelling','kəmˈpelɪŋ','C1','thuyết phục','convincing, persuasive','There is compelling evidence that diet affects mood.']
  ];
  function twDayIndex() { return Math.floor((Date.now() - 3 * 3600000) / 86400000); }
  function twPack(r) { return { word: r[0], ipa: r[1], band: r[2], meaningVi: r[3], synonyms: r[4].split(/,\s*/), examples: [r[5]] }; }
  function twFallback() {
    var n = TW_FALLBACK.length, i = ((twDayIndex() % n) + n) % n;
    return { current: twPack(TW_FALLBACK[i]), previous: twPack(TW_FALLBACK[(i - 1 + n) % n]) };
  }
  AW.renderTodaysWord = function (mountId) {
    var mount = document.getElementById(mountId || 'todaysWord');
    if (!mount) return;
    var day = twDayIndex(), cached = null;
    try { cached = JSON.parse(localStorage.getItem(TW_KEY) || 'null'); } catch (e) {}
    var shown = false;
    function show(d) { if (d && d.current && d.current.word) { draw(d); shown = true; } }
    if (cached && cached.day === day) show(cached.data);
    // Server picks the word by day so every student sees the same one.
    AW.api('vocab.today', {}).then(function (res) {
      var d = res && res.success && res.data;
      if (d && d.current && d.current.word) {
        try { localStorage.setItem(TW_KEY, JSON.stringify({ day: day, data: d })); } catch (e) {}
        show(d);
      } else if (!shown) show(twFallback());
    }).catch(function () { if (!shown) show(twFallback()); });
    // Apps Script can take a while to wake up: don't leave the card empty
    setTimeout(function () { if (!shown) show(twFallback()); }, 6000);
    function draw(d) {
      var c = d.current, prev = d.previous;
      mount.innerHTML =
        '<div class="aw-tw">' +
          '<div class="aw-tw-glow"></div>' +
          '<div class="aw-tw-grid">' +
            '<div class="aw-tw-left">' +
              '<div class="aw-tw-eyebrow">✦ TODAY\'S WORD</div>' +
              '<div class="aw-tw-word">' + AW.esc(c.word) +
                (c.ipa ? '<span class="aw-tw-ipa">/' + AW.esc(c.ipa) + '/</span>' : '') +
                (c.band ? '<span class="aw-tw-band">' + AW.esc(c.band) + '</span>' : '') +
              '</div>' +
              (c.meaningVi ? '<div class="aw-tw-mean"><span class="aw-tw-flag">🇻🇳</span> ' + AW.esc(c.meaningVi) + '</div>' : '') +
              (c.synonyms && c.synonyms.length ?
                '<div class="aw-tw-syn"><span class="aw-tw-lbl">SYNONYMS</span><div class="aw-tw-chips">' +
                c.synonyms.map(function (s) { return '<span class="aw-tw-chip">' + AW.esc(s) + '</span>'; }).join('') + '</div></div>' : '') +
            '</div>' +
            '<div class="aw-tw-right">' +
              (prev && prev.word ?
                '<div class="aw-tw-prev"><span class="aw-tw-prev-lbl">PREVIOUSLY</span>' +
                '<div class="aw-tw-prev-word">' + AW.esc(prev.word) + '</div>' +
                (prev.meaningVi ? '<div class="aw-tw-prev-mean">' + AW.esc(prev.meaningVi) + '</div>' : '') + '</div>' : '') +
              (c.examples && c.examples.length ?
                '<div class="aw-tw-ex"><span class="aw-tw-lbl">EXAMPLES</span>' +
                c.examples.map(function (e) { return '<p>"' + AW.esc(e) + '"</p>'; }).join('') + '</div>' : '') +
            '</div>' +
          '</div>' +
        '</div>';
    }
  };
  // call once per session to increment login count (used by rotation)
  AW.bumpLoginCount = function () {
    var LK = 'aw_login_count';
    localStorage.setItem(LK, String(parseInt(localStorage.getItem(LK) || '0', 10) + 1));
  };

  /*──────── Class mode: Experimental (AI on) vs Control (AI off) ────────
     The teacher flips this per class. Students in a control class keep every
     human feature but see no AI grading or AI tutor, so the two research
     groups differ only in the thing being studied.
     Cached briefly so navigating between pages doesn't re-query each time. */
  var AI_TTL = 120000; // 2 minutes
  /* Synchronous read of the cached flag. Returns true/false, or null when we
     have never looked it up on this device. Lets a page render immediately
     with the right controls instead of flashing the wrong ones. */
  AW.classAICached = function (classId) {
    if (!classId) return null;
    try {
      var hit = JSON.parse(sessionStorage.getItem('aw_classai_' + classId) || 'null');
      if (hit && (Date.now() - hit.t) < AI_TTL) return hit.on !== false;
    } catch (e) {}
    return null;
  };
  AW.loadClassAI = function (classId, cb) {
    if (!classId) { cb(true); return; }
    var key = 'aw_classai_' + classId;
    try {
      var hit = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (hit && (Date.now() - hit.t) < AI_TTL) { cb(hit.on !== false); return; }
    } catch (e) {}
    AW.api('class.get', { classId: classId }).then(function (res) {
      // default to ON if the class can't be read, so a network hiccup never
      // silently downgrades an experimental class
      var on = !(res && res.data && res.data.aiEnabled === false);
      try { sessionStorage.setItem(key, JSON.stringify({ on: on, t: Date.now() })); } catch (e) {}
      cb(on);
    }).catch(function () { cb(true); });
  };

  /*── Grammar + vocabulary feedback, one renderer for every page.
     Errors first, then upgrades; each item shows its type; a quote the app
     could not find in the text is flagged; "Start here" groups the repeated
     error types; each criterion says why it is not one band higher.        */
  var FB_TYPE = { subject_verb_agreement:'Subject–verb agreement', verb_tense:'Verb tense', verb_form:'Verb form', plural_noun:'Plural noun',
    article:'Article', preposition:'Preposition', word_form:'Word form', word_order:'Word order', missing_word:'Missing word',
    sentence_structure:'Sentence structure', punctuation:'Punctuation', capitalisation:'Capitalisation', spelling:'Spelling',
    word_choice:'Word choice', collocation:'Collocation', register:'Register', repetition:'Repetition' };
  function fbType(t) { return FB_TYPE[t] || String(t || '').replace(/_/g, ' '); }
  function fbItems(list, a, b) {
    var errs = list.filter(function (e) { return e.severity !== 'upgrade'; }), ups = list.filter(function (e) { return e.severity === 'upgrade'; });
    function row(e) {
      return '<div class="aw-fb-item fbx-it"><span class="fbx-w">' + AW.esc(e[a]) + '</span> → <span class="fbx-c">' + AW.esc(e[b]) + '</span>' +
        (e.type ? ' <span class="fbx-t">' + AW.esc(fbType(e.type)) + '</span>' : '') +
        (e.dict ? ' <span class="fbx-t fbx-ok" title="Cụm gợi ý có trong từ điển collocation của lớp">✓ dictionary</span>' : '') +
        (e.unlocated ? ' <span class="fbx-t fbx-un" title="Không tìm thấy đúng cụm này trong bài — hãy kiểm tra lại nhận xét này">not found in the text</span>' : '') +
        (e.explanation_vi ? '<br><small>' + AW.esc(e.explanation_vi) + '</small>' : '') + '</div>';
    }
    return errs.map(row).join('') + (ups.length ? '<div class="fbx-sub">Could be stronger (not errors)</div>' + ups.map(row).join('') : '');
  }
  /* Feedback saved from a damaged AI reply may hold scores like Infinity / 8e+199: drop them before they are drawn. */
  AW.sanitizeFb = function (fb) {
    if (!fb || typeof fb !== 'object') return fb;
    var bad = function (v) { var n = parseFloat(v); return isNaN(n) || !isFinite(n) || n < 0 || n > 9; };
    if (fb.scores && typeof fb.scores === 'object') ['TR', 'CC', 'LR', 'GRA'].forEach(function (k) { if (fb.scores[k] != null && bad(fb.scores[k])) delete fb.scores[k]; });
    if (fb.overall != null && fb.overall !== 'Done' && bad(fb.overall)) fb.overall = '';
    return fb;
  };

  /* "Done" badge for practice with no band: a green tile with a check mark (the word Done sits beside it). */
  AW.doneBadge = function (px) {
    px = px || 60;
    return '<div class="aw-done-badge" style="width:' + px + 'px;height:' + px + 'px;border-radius:' + Math.round(px * 0.32) + 'px;background:linear-gradient(135deg,#1FA971,#16825B);display:flex;align-items:center;justify-content:center;flex:0 0 auto;box-shadow:0 6px 16px rgba(22,130,91,.32)">' +
      '<svg width="' + Math.round(px * 0.52) + '" height="' + Math.round(px * 0.52) + '" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>';
  };
  AW.doneSub = function (fb) {
    return fb && fb.writing_type === 'paragraph' ? 'Paragraph practice · comments only, no band' : 'Sentence practice · grammar & vocabulary, no band';
  };

  /* Sentence practice: one comment per sentence — the sentence, what is wrong, the corrected sentence. */
  AW.fbSentencesHtml = function (fb) {
    if (!fb || fb.writing_type !== 'sentences') return '';
    var list = (fb.tr_comments || []).filter(function (c) { return c && c.quote; });
    if (!list.length) return '';
    return '<div class="aw-fb-block rv-block"><h4>Sentences</h4>' + list.map(function (c) {
      return '<div class="aw-fb-item">' + (c.paragraph_role ? '<b>' + AW.esc(c.paragraph_role) + ':</b> ' : '') +
        '<i style="color:var(--aw-ink-3)">“' + AW.esc(c.quote) + '”</i> ' + AW.esc(c.assessment_vi || '') +
        (c.suggestion_en ? '<br><span style="color:#1E7E42;font-size:.88rem">→ ' + AW.esc(c.suggestion_en) + '</span>' : '') + '</div>';
    }).join('') + '</div>';
  };

  AW.fbErrorsHtml = function (fb) {
    fb = fb || {};
    var g = fb.gra_errors || [], l = fb.lr_issues || [], h = '';
    var count = {}, real = g.concat(l).filter(function (e) { return e.severity !== 'upgrade' && e.type; });
    real.forEach(function (e) { count[e.type] = (count[e.type] || 0) + 1; });
    var top = Object.keys(count).filter(function (k) { return count[k] >= 2; }).sort(function (x, y) { return count[y] - count[x]; }).slice(0, 3);
    if (top.length) h += '<div class="aw-fb-block rv-block fbx-start"><h4>Start here</h4>' + top.map(function (k) {
      return '<div class="aw-fb-item">Fix the <b>' + AW.esc(fbType(k)) + '</b> errors — ' + count[k] + ' places in the text.</div>'; }).join('') + '</div>';
    var notes = fb.criteria_notes || {}, names = { TR: 'Task Response', CC: 'Coherence & Cohesion', LR: 'Lexical Resource', GRA: 'Grammar' };
    var nh = Object.keys(names).map(function (k) {
      var n = notes[k], cc = (k === 'CC' && fb.cc_feedback) || {};
      if (k === 'CC' && !n && cc.assessment_vi) n = {};
      if (!n) return '';
      var li = function (arr, sign) { return [].concat(arr || []).filter(Boolean).map(function (x) { return '<div class="fbx-li">' + sign + ' ' + AW.esc(x) + '</div>'; }).join(''); };
      var ev = k === 'CC' ? [].concat(cc.evidence || []).filter(function (x) { return x && x.quote; }) : [];
      var body = (k === 'CC' && cc.assessment_vi ? '<div class="fbx-li">' + AW.esc(cc.assessment_vi) + '</div>' : '') +
        (n.why_not_higher_vi ? '<div class="fbx-why"><b>Not higher because:</b> ' + AW.esc(n.why_not_higher_vi) + '</div>' : '') + li(n.strengths_vi, '✓') + li(n.improve_vi, '→') + (k === 'CC' && !(n.improve_vi || []).length ? li(cc.suggestions, '→') : '') +
        (ev.length ? '<div class="fbx-ev"><b>Evidence (' + ev.length + ')</b>' + ev.map(function (x) { return '<div class="fbx-li">“' + AW.esc(x.quote) + '” ' + AW.esc(x.note_vi || '') + '</div>'; }).join('') + '</div>' : '');
      return body ? '<div class="aw-fb-item"><b>' + names[k] + (fb.scores && fb.scores[k] != null ? ' · ' + AW.esc(String(fb.scores[k])) : '') + '</b>' + body + '</div>' : '';
    }).join('');
    if (nh) h += '<div class="aw-fb-block rv-block"><h4>By criterion</h4>' + nh + '</div>';
    var ne = function (x) { return x.filter(function (e) { return e.severity !== 'upgrade'; }).length; };
    var none = '<div class="aw-fb-item">No clear errors found.</div>';
    if (fb.gra_errors || fb.lr_issues || fb.scores !== undefined) {
      h += '<div class="aw-fb-block rv-block"><h4>Grammar (' + ne(g) + ' errors)</h4>' + (g.length ? fbItems(g, 'wrong', 'correct') : none) + '</div>';
      h += '<div class="aw-fb-block rv-block"><h4>Vocabulary (' + ne(l) + ' errors)</h4>' + (l.length ? fbItems(l, 'original', 'better') : none) + '</div>';
    }
    return h;
  };
  (function () {
    var st = document.createElement('style');
    st.textContent = '.fbx-w{color:#D2372F;text-decoration:line-through}.fbx-c{color:#16825B;font-weight:600}' +
      '.fbx-t{display:inline-block;font-size:.68rem;font-weight:700;padding:1px 7px;border-radius:999px;background:var(--aw-primary-lt);color:var(--aw-primary-tx);vertical-align:1px}' +
      '.fbx-ok{background:#DDF3EA;color:#14633F}.fbx-un{background:#FFF1C7;color:#7A5A00}' +
      '.fbx-it small{color:var(--aw-ink-3);font-size:.8rem}.fbx-it{margin:0 0 8px;line-height:1.5}' +
      '.fbx-sub{margin:12px 0 6px;font-size:.78rem;font-weight:700;color:var(--aw-ink-3)}' +
      '.fbx-why{margin:4px 0;font-size:.86rem}.fbx-li{font-size:.86rem;color:var(--aw-ink-2)}.fbx-start{background:#FFF8EC;border-radius:12px;padding:10px 12px}';
    document.head.appendChild(st);
  })();

  /*── Keyboard: cards and rows marked role="button\" tabindex="0" answer
     Enter and Space like real buttons.                                   */
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="button"][tabindex]')) { e.preventDefault(); e.target.click(); }
  });
  /*── Phones show .aw-table rows as stacked cards (aw-theme.css); each cell
     takes its column heading as a label. Tables are drawn in many places,
     so they are labelled here as they appear.                            */
  var _tblT = null;
  function labelTables() {
    document.querySelectorAll('.aw-table').forEach(function (t) {
      var heads = [].map.call(t.querySelectorAll('thead th'), function (h) { return h.textContent.trim(); });
      if (!heads.length) return;
      t.querySelectorAll('tbody tr').forEach(function (tr) {
        var col = 0;
        [].forEach.call(tr.children, function (td) {
          if (!td.hasAttribute('data-label')) td.setAttribute('data-label', td.colSpan > 1 ? '' : (heads[col] || ''));
          col += td.colSpan || 1;
        });
      });
    });
  }
  if (global.MutationObserver) new MutationObserver(function () { clearTimeout(_tblT); _tblT = setTimeout(labelTables, 80); })
    .observe(document.documentElement, { childList: true, subtree: true });

  global.AW = AW;
})(window);
