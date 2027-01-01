/* IELTS Writing, the book: sign-in, lessons, model answers opened per class, Finish class.
   Accounts are ArtWrite accounts (aw-common.js + fbdata.js). No lesson text is stored in this repository;
   it lives in Firestore and firestore.rules decides who can read it:

   wbooks/{teacherUid}                         the teacher's copy of the book
   wbooks/{teacherUid}/parts/L01 … L13         {html, media:[part ids], keys:[{id,title}]}; pictures in M01a …
   wbooks/{teacherUid}/keys/L01-01 …           {lesson, title, html, by, edited}   teacher only
   wbookClasses/{classId}                      {teacherUid, finished}
   wbookClasses/{classId}/lessons/L01 …        {teacherUid, keys:{'L01-01': html}}  what this class may see  */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], root = document.documentElement;
const BOOKS = [   // id, name, width, height, depth, spine colour, spine text, IELTS task, model answers, what is inside
  ['charts', 'Graphs and charts', 540, 600, 86, '#d4501c', '#fff3dc', 'Task 1', 14, ['Seven kinds of visual', 'Reporting and comparing figures', 'Ranking', 'Describing trends']],
  ['outline', 'Outline: opening and overview', 590, 560, 78, '#eab62c', '#2a2014', 'Task 1', 13, ['A full sample essay', 'Openings by paraphrasing', 'Overviews for dynamic charts', 'Overviews for static charts']],
  ['dynamic', 'Body paragraphs: dynamic charts', 600, 570, 82, '#1f776d', '#fff3dc', 'Task 1', 4, ['Grouping similar trends', 'Comparing changes over time', 'Four charts to practise']],
  ['static', 'Body paragraphs: static charts', 520, 610, 78, '#d9804f', '#2a1408', 'Task 1', 5, ['Five comparison structures', 'Two, three and more columns', 'Describing age groups']],
  ['process', 'Process essays', 600, 560, 88, '#8fcab9', '#123f3d', 'Task 1', 11, ['Openings and overviews', 'Man-made processes', 'A natural cycle', 'How a machine works']],
  ['maps', 'Map essays', 570, 580, 82, '#2c7556', '#fff3dc', 'Task 1', 10, ['Openings and overviews', 'Directions and locations', 'Language for developments', 'Five maps to practise']],
  ['task2', 'Task 2: academic essays', 500, 620, 90, '#33403f', '#ffdf8a', 'Task 2', 5, ['How Task 2 is scored', 'Features of a paragraph', 'Formal and informal language', 'Staying objective']],
  ['ideas', 'How to write an idea', 540, 600, 80, '#7d2a12', '#fff3dc', 'Task 2', 11, ['Causes and effects', 'Examples', 'Comparison with “if”', 'Combining the structures']],
  ['body', 'How to write body paragraphs', 560, 590, 86, '#ecd8a8', '#3a1c0a', 'Task 2', 6, ['One main idea, four supports', 'Linking ideas', 'Three topics to plan']],
  ['discussion', 'Discussion essays', 600, 560, 78, '#3b6ea8', '#ffffff', 'Task 2', 8, ['Two kinds of opening', 'Benefits and drawbacks', 'Paraphrasing techniques', 'Topic sentences and conclusions']],
  ['argument', 'Argumentative essays', 520, 610, 80, '#17504e', '#ffdf8a', 'Task 2', 8, ['Balanced outlines', 'Three kinds of opening', 'A full sample essay', 'The counter-argument']],
  ['solutions', 'Problems and solutions', 570, 570, 84, '#86c2b0', '#5c1c08', 'Task 2', 11, ['Four-sentence introductions', 'Cause paragraphs', 'Effects', 'Solutions']],
  ['twopart', 'Two-part questions', 540, 600, 76, '#7f3762', '#fff3dc', 'Task 2', 6, ['Answering both questions', 'Three essays to write', 'The end of the book']],
  ['artwrite', 'ArtWrite guide', 560, 600, 84, '#2f66a6', '#ffffff', 'App', 0, ['Signing up', 'Getting your AI keys', 'Writing and submitting', 'Reading the feedback']],
];
const SPINE = { outline: 'Opening and overview', dynamic: 'Dynamic charts', static: 'Static charts', task2: 'Academic essays', ideas: 'Writing an idea', body: 'Body paragraphs' };
const GUIDE = 'artwrite', N = BOOKS.length, lid = i => 'L' + String(i + 1).padStart(2, '0');
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const AR = '<svg class="ar" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 15L15 5M7 5h8v8"/></svg>';
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>', OPEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>';
const ic = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = { unlock: ic('<rect x="3" y="11" width="13" height="9" rx="2"/><path d="M13 11V7.5a4 4 0 0 1 8 0V10"/>'), lock: LOCK.replace('<svg', '<svg class="ic"'), eye: ic('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'), eyeoff: ic('<path d="M4 4l16 16M9.5 5.9A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6.2 7.6A16.5 16.5 0 0 0 2.5 12S6 18.5 12 18.500a9.5 9.5 0 0 0 4-.9"/>'), pen: ic('<path d="M4 20l1-4.500L16.5 4a2.1 2.1 0 0 1 3 3L8.5 19z"/><path d="M14.5 6l3 3"/>'), ai: ic('<path d="M11 4l1.8 5.200L18 11l-5.2 1.800L11 18l-1.8-5.200L4 11l5.2-1.800zM18.5 15.500v5M16 18h5"/>'), ok: OPEN.replace('<svg', '<svg class="ic"'), bold: ic('<path d="M8 5h5a3.5 3.5 0 0 1 0 7H8zM8 12h6a3.5 3.5 0 0 1 0 7H8z"/>'), mark: ic('<path d="M9 14l-3 3 1.5 1.500H11l1-1M9 14l8-9 3.5 3.500L12 17.500zM4 21.500h16"/>'), x: ic('<path d="M6 6l12 12M18 6L6 18"/>') };
// An icon button: its name is read aloud and shown on hover.
const iconBtn = (bar, icon, name, fn, cls) => { const x = document.createElement('button'); x.type = 'button'; x.className = 'ib ' + (cls || ''); x.onclick = fn; x.face = (i, n) => { x.innerHTML = I[i]; x.title = n; x.setAttribute('aria-label', n); }; x.face(icon, name); bar.append(x); return x; };
// "a · b · c" in a cell or a paragraph becomes one line each. Vietnamese text is marked so that it is never hyphenated.
function lines(r) {
  $$('td,th,p,li', r).forEach(e => {
    if (/[ăđơưạ-ỹ]/i.test(e.textContent)) e.lang = 'vi';
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.data.includes(' · '))) return;
    const rows = [[]]; for (const n of [...e.childNodes]) (n.nodeType === 3 ? n.data.split(' · ') : [n]).forEach((x, i) => { if (i) rows.push([]); if (x) rows[rows.length - 1].push(x); });
    const a = rows[0], lead = []; if (a[0].nodeName === 'B' && typeof a[1] === 'string' && $$(':scope>b', e).length === 1) { const k = a[1].lastIndexOf('… ') + 1; lead.push(a[0], a[1].slice(0, k)); a.splice(0, 2, a[1].slice(k).trim()); }
    e.replaceChildren(...lead, ...rows.map(x => { const s = document.createElement('span'); s.className = 'ln'; s.append(...x); return s; }));
  });
}
root.classList.add('on');

/* ---------- The shelf, the cards and one empty section per lesson ---------- */
$('.world').innerHTML = BOOKS.map(([id, name, w, h, d, c, t]) => `<a class="bk" href="#book-${id}" data-book="${id}" data-size="${w},${h},${d}" aria-label="${name}" style="--c:${c};--t:${t};--fs:${Math.min(50, Math.round(740 / (SPINE[id] || name).length))}px" draggable="false"><span class="sh"></span><span class="f paper"></span><span class="f top"></span><span class="f spine"><b>${SPINE[id] || name}</b><i>DNU</i></span><span class="f pg"><img alt="" data-src="book/img/${id}-r.webp" draggable="false"></span><span class="cv"><span class="f in"><img alt="" data-src="book/img/${id}-l.webp" draggable="false"></span><span class="f out"><img alt="" src="book/img/${id}.webp" draggable="false"></span></span></a>`).join('');
$('#cards').innerHTML = BOOKS.map(([id, name, , , , , , task, k, tp], i) => `<article class="card" id="book-${id}" tabindex="-1" aria-labelledby="t-${id}"><button class="x js" aria-label="Close book">×</button><h2 id="t-${id}">${name}</h2><p class="by">Book ${i + 1} of ${N}</p><div class="info"><dl><div><dt>Part of the test</dt><dd>${task === 'App' ? 'Practice app' : task}</dd></div><div><dt>${k ? 'Model answers' : 'Language'}</dt><dd>${k || 'Tiếng Việt'}</dd></div></dl><h3>Inside</h3><ul class="tp">${tp.map(x => `<li>${x}</li>`).join('')}</ul><a class="get" href="#${id}">${k ? 'Read the lesson' : 'Read the guide'} ${AR}</a></div></article>`).join('');
$('#main').insertAdjacentHTML('beforeend', BOOKS.map(([id, name], i) => `<section class="band" id="${id}" data-view="${id}"><a class="back" href="#top">← Back to the bookshelf</a><p class="les">${id === GUIDE ? 'App guide' : 'Lesson ' + (i + 1)}</p><h2>${name}</h2><div class="in2"><p class="state">Opening the book…</p></div><p class="turn">${i ? `<a href="#${BOOKS[i - 1][0]}">← ${BOOKS[i - 1][1]}</a>` : '<span></span>'}${i < N - 1 ? `<a href="#${BOOKS[i + 1][0]}">${BOOKS[i + 1][1]} →</a>` : ''}</p></section>`).join(''));

/* ---------- Small helpers ---------- */
const store = Shelf.store, toastE = $('#toast'); let toastT = 0;
function toast(m, bad) { toastE.textContent = m; toastE.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => toastE.className = '', bad ? 6000 : 3200); }
const askE = $('#ask');
const ask = (t, p, yes) => new Promise(r => { $('#askt').textContent = t; $('#askp').textContent = p; $('#asky').textContent = yes; let v = false; $('#asky').onclick = () => { v = true; askE.close(); }; $('#askn').onclick = () => askE.close(); askE.onclose = () => r(v); askE.showModal(); });
const ALLOW = new Set('P B STRONG I EM U MARK UL OL LI TABLE THEAD TBODY TR TH TD DIV BR H3 H4 SPAN'.split(' '));
function clean(html) {   // model answers can be edited: keep plain formatting only
  const t = document.createElement('template'); t.innerHTML = html;
  $$('*', t.content).forEach(e => { if (/^(SCRIPT|STYLE|IFRAME|OBJECT|TEMPLATE|SVG|MATH)$/i.test(e.tagName)) { e.remove(); return; } const tw = e.className === 'tw'; [...e.attributes].forEach(a => e.removeAttribute(a.name)); if (tw) e.className = 'tw'; if (!ALLOW.has(e.tagName) || e.tagName === 'SPAN') e.replaceWith(...e.childNodes); });
  return t.innerHTML;
}

/* ---------- Who is reading ---------- */
const U = { role: null, uid: '', name: '', sid: '', classId: '', T: '', classes: [], cls: '', finished: false };
let db = null, F = null, opens = {}, offs = [], lessonOffs = [], parts = {}, keyDocs = {}, shelf = null;
const may = () => !!U.role && !(U.role === 'student' && U.finished);
const drop = () => { [...offs, ...lessonOffs].forEach(f => f()); offs = []; lessonOffs = []; opens = {}; };

async function enter() {   // after a sign-in, or on a page opened while still signed in
  const FB = await AW.firebaseReady(); await FB.authReady();
  const u = firebase.auth().currentUser; if (!u) return leave();
  db = firebase.firestore(); F = firebase.firestore.FieldValue;
  const d = await db.doc('users/' + u.uid).get(), p = d.data(); if (!p) return leave();
  Object.assign(U, { role: p.role, uid: u.uid, name: p.name || p.email || '', sid: p.studentId || '', classId: p.classId || '', T: p.role === 'teacher' ? u.uid : p.teacherUid, finished: false });
  if (U.role === 'teacher') {
    const r = await AW.api('class.list'); U.classes = ((r && r.data) || []).map(c => ({ id: c.classId, name: c.className || c.classId }));
    const c = store.get('class-' + U.uid); U.cls = U.classes.some(x => x.id === c) ? c : (U.classes[0] || {}).id || '';
    $('#cls').innerHTML = U.classes.length ? U.classes.map(x => `<option value="${esc(x.id)}">${esc(x.name)}${x.name === x.id ? '' : ' · ' + esc(x.id)}</option>`).join('') : '<option value="">No class yet</option>'; $('#cls').value = U.cls;
    watchClass();
  } else {
    const c = await db.doc('wbookClasses/' + U.classId).get(); U.finished = !!(c.exists && c.data().finished);
    offs.push(db.doc('wbookClasses/' + U.classId).onSnapshot(s => { if (!s.metadata.hasPendingWrites) setFinished(!!(s.exists && s.data().finished)); }, () => {}));
  }
  root.dataset.role = U.role; $('#who').textContent = U.name; $('#tb').hidden = U.role !== 'teacher'; menu(); mark(); shelf && shelf.refit();
  if (U.role === 'student' && U.finished) showDone();
  if (U.role === 'teacher') db.doc('wbooks/' + U.T).get().then(s => { if (!s.exists) offerImport(); }).catch(rulesHint);
}
function leave() { drop(); Object.assign(U, { role: null, uid: '', T: '' }); delete root.dataset.role; AW.session.clear(); wipe(); }
function wipe() { parts = {}; keyDocs = {}; $$('.in2').forEach(e => { e.innerHTML = '<p class="state">Opening the book…</p>'; delete e.dataset.ok; }); }
async function signOut() { try { localStorage.removeItem('aw_session'); sessionStorage.removeItem('aw_session'); await (await AW.firebaseReady()).signOut(); } catch (e) {} location.hash = ''; location.reload(); }
const rulesHint = e => { if (e && e.code === 'permission-denied') toast('Firestore refused the request. Publish the new firestore.rules in the Firebase console first.', true); else if (e) toast('Could not reach the server. Check the connection and try again.', true); };

const form = $('#login');
$$('[name=role]', form).forEach(r => r.onchange = () => { $('#idl').textContent = r.value === 'teacher' ? 'Email' : 'Email or Student ID'; $('#lerr').hidden = true; });
form.onsubmit = async e => {
  e.preventDefault(); const role = $('[name=role]:checked', form).value, id = $('#lid').value.trim(), password = $('#lpw').value, remember = $('#lrm').checked, go = $('#lgo'), err = $('#lerr');
  const bad = m => { err.textContent = m; err.hidden = false; go.disabled = false; go.textContent = 'Sign in'; shelf.refit(); };
  if (!id || !password) return bad(role === 'teacher' ? 'Enter your email and password.' : 'Enter your email (or Student ID) and password.');
  err.hidden = true; go.disabled = true; go.textContent = 'Signing in…';
  try {
    const r = await AW.api(role === 'teacher' ? 'auth.teacherLogin' : 'auth.studentLogin', role === 'teacher' ? { email: id, password, remember } : { studentId: id, password, remember });
    if (!r || !r.success) return bad((r && r.error) || 'Sign-in failed. Try again.');
    AW.session.set(Object.assign({ role }, r.data), { remember }); await enter(); $('#lpw').value = ''; go.disabled = false; go.textContent = 'Sign in';
    if (may()) { toast('Welcome, ' + U.name); const g = $('.card.show .get[href]'); g && g.focus({ preventScroll: true }); }
  } catch (x) { bad('Could not reach the server. Check the connection and try again.'); }
};

/* ---------- Menu ---------- */
const menuE = $('#menu');
function menu() {
  $$(':scope>:not(.x)', menuE).forEach(e => e.remove()); const t = U.role === 'teacher';
  menuE.insertAdjacentHTML('beforeend', BOOKS.map(([id, name], i) => `<a href="#${id}"><i>${i + 1}</i>${name}</a>`).join('') + `<hr>${t ? '<button class="mi" data-do="import">Load book content</button><button class="mi" data-do="pdf">Save the whole book as PDF</button>' : ''}<a class="mi btnless" href="${t ? 'teacher' : 'student'}.html">Go to ArtWrite</a><button class="mi" data-do="out">Sign out</button>`);
}
$('#burger').onclick = () => menuE.showModal(); $('.x', menuE).onclick = () => menuE.close();
menuE.addEventListener('click', e => { if (e.target === menuE && e.clientX < menuE.getBoundingClientRect().left) return menuE.close(); const a = e.target.closest('a,[data-do]'); if (!a) return; menuE.close(); const d = a.dataset.do; if (d === 'out') signOut(); else if (d === 'import') pickFile(); else if (d === 'pdf') savePdf(); });
$('#doneout').onclick = signOut; $('#done').addEventListener('cancel', e => e.preventDefault());

/* ---------- Lessons ---------- */
const getPart = id => parts[id] || (parts[id] = db.doc(`wbooks/${U.T}/parts/${id}`).get().then(s => s.exists ? s.data() : null).catch(e => { delete parts[id]; throw e; }));
const getKeys = L => keyDocs[L] || (keyDocs[L] = db.collection(`wbooks/${U.T}/keys`).where('lesson', '==', L).get().then(q => Object.fromEntries(q.docs.map(d => [d.id, d.data()]))).catch(e => { delete keyDocs[L]; throw e; }));
let current = '';
async function view(v, sec, same) {
  current = v; const i = BOOKS.findIndex(b => b[0] === v); $('#now').textContent = i < 0 ? '' : i === N - 1 ? BOOKS[i][1] : `Lesson ${i + 1}: ${BOOKS[i][1]}`;
  if (!sec) return; setTimeout(() => $('h2', sec).classList.add('seen'), 60); $('#tb').hidden = U.role !== 'teacher' || v === GUIDE;
  const box = $('.in2', sec); if (box.dataset.ok) { status(); return; }
  try { await (v === GUIDE ? guide(box) : lesson(box, i)); } catch (e) {
    box.innerHTML = `<p class="state">${e && e.code === 'permission-denied' ? (U.role === 'teacher' ? 'Firestore refused this request. Publish the new firestore.rules in the Firebase console, then reload.' : 'This lesson is not open to your account. Ask your teacher.') : 'The lesson did not load. Check the connection, then reload the page.'}</p>`;
  }
}
async function lesson(box, i) {
  const L = lid(i), p = await getPart(L);
  if (!p) { box.innerHTML = `<p class="state">${U.role === 'teacher' ? 'The book has no content yet.' : 'Your teacher has not added this lesson yet.'}</p>${U.role === 'teacher' ? '<button class="sm go">Load book content</button>' : ''}`; const b = $('button', box); if (b) b.onclick = pickFile; return; }
  box.dataset.ok = L; box.innerHTML = `<ul class="toc"></ul><p class="saved">What you write here is saved on this device only.</p><div class="body">${p.html}</div>`;
  const body = $('.body', box), hs = $$('h3', body); $('.toc', box).innerHTML = hs.length > 1 ? hs.map(h => `<li><a href="#${h.id}">${esc(h.textContent)}</a></li>`).join('') : '';
  lines(body); $$('.ky', body).forEach(k => paint(k)); BookCharts.mount(body); writing(body, L); if (i === N - 2) lastPage(box);
  (p.media || []).forEach(m => getPart(m).then(d => d && $$('img[data-m]', body).forEach(im => { const s = d.m[im.dataset.m]; if (s) { im.src = s; im.draggable = false; } })).catch(() => {}));
  if (U.role === 'student') lessonOffs.push(db.doc(`wbookClasses/${U.classId}/lessons/${L}`).onSnapshot(s => gotOpen(L, (s.exists && s.data().keys) || {}), () => {}));
  else { status(); getKeys(L).then(() => $$('.ky', body).forEach(k => paint(k))).catch(rulesHint); }
}
function writing(body, L) {
  $$('.wr', body).forEach(w => {   // a writing space stays folded behind its button until someone wants to write
    const a = $('textarea', w), n = $('span', w).textContent, b = document.createElement('button'); b.type = 'button'; b.className = 'wb'; b.setAttribute('aria-expanded', 'false'); a.setAttribute('aria-label', n); w.hidden = true; w.before(b);
    w.face = () => { const has = !!a.value.trim(); b.classList.toggle('has', has); b.innerHTML = `${has ? I.ok : I.pen}<span>${esc(n)}</span>${has ? '<span class="sr"> (written)</span>' : ''}`; }; w.face(); a.addEventListener('input', w.face);
    b.onclick = () => { w.hidden = !w.hidden; b.setAttribute('aria-expanded', String(!w.hidden)); if (!w.hidden) a.focus(); };
  });
  const k = e => `wb:${U.uid}:${L}:${e.dataset.w}`;
  $$('[data-w]', body).forEach(e => { try { e.value = localStorage.getItem(k(e)) || ''; } catch (x) {} const w = e.closest('.wr'); if (w) w.face(); let t = 0; e.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { try { e.value ? localStorage.setItem(k(e), e.value) : localStorage.removeItem(k(e)); } catch (x) {} }, 300); }); });
}
async function guide(box) {   // book 14 is huong-dan.html, so editing that page updates the book
  const r = await fetch('huong-dan.html'); if (!r.ok) throw 0; const doc = new DOMParser().parseFromString(await r.text(), 'text/html'), g = document.createElement('div'); g.className = 'gd';
  const lead = $('main .lead', doc); g.innerHTML = (lead ? `<p class="lead">${lead.innerHTML}</p>` : '') + $$('main>section', doc).map(s => s.outerHTML).join('');
  $$('.cards', g).forEach(c => c.className = 'gcards'); $$('img', g).forEach(i => { i.removeAttribute('onerror'); i.draggable = false; i.onerror = () => (i.closest('figure') || i).remove(); });
  box.replaceChildren(g); box.dataset.ok = '1';
}

/* ---------- Model answers ---------- */
const keyOf = k => { const L = k.dataset.k.slice(0, 3), t = U.role === 'teacher'; return { id: k.dataset.k, L, html: (opens[L] || {})[k.dataset.k], t, doc: null }; };
const className = () => (U.classes.find(c => c.id === U.cls) || {}).name || '';
function paint(k, fresh) {
  const { id, L, html, t } = keyOf(k), on = html != null, name = esc(k.dataset.t);
  k.className = 'ky ' + (on ? 'open' : 'lk') + (fresh ? ' fresh' : '');
  k.innerHTML = on ? `<p class="hdk">${OPEN}<b>Sample</b><span>${name}</span></p><div class="ans">${clean(html)}</div>` : t ? `<p class="hdk" title="${name}">${LOCK}<b>Sample</b><span class="sr">: ${name}</span></p>` : `<button type="button" class="hdk">${LOCK}<b>Sample</b><span class="sr">: ${name}, locked</span></button>`;
  if (on) lines($('.ans', k)); else if (!t) $('.hdk', k).onclick = () => toast('Your teacher will open this sample in class');
  if (!t || !keyDocs[L]) return;
  keyDocs[L].then(ds => {
    const d = ds[id]; if (!d || $('.tl', k)) return; const bar = document.createElement('div'); bar.className = 'tl';
    iconBtn(bar, on ? 'lock' : 'unlock', on ? `Hide from ${className()}` : U.cls ? `Activate for ${className()}` : 'Activate', () => setOpen(L, [id], !on), on ? '' : 'go').disabled = !U.cls || U.finished;
    if (!on) { const e = iconBtn(bar, 'eye', 'Preview', () => { const pv = $('.pv', k); if (pv) { pv.remove(); e.face('eye', 'Preview'); } else { lines(preview(k, d, true)); e.face('eyeoff', 'Close preview'); } }); }
    iconBtn(bar, 'pen', 'Edit', () => edit(k, L, id, d)); if (d.by === 'ai' && !d.edited) iconBtn(bar, 'ai', 'AI draft: please check before class', () => toast('AI draft: please check before class'), 'ai');
    $('.hdk', k).after(bar);
  }).catch(() => {});
}
function preview(k, d, title) { let pv = $('.pv', k); if (!pv) { pv = document.createElement('div'); pv.className = 'pv'; k.append(pv); } pv.innerHTML = (title ? `<p><b>${esc(k.dataset.t)}</b></p>` : '') + clean(d.html); return pv; }
function edit(k, L, id, d) {
  const a = $('.ans', k); if (a) a.hidden = true; const pv = preview(k, d), bar = $('.tl', k); pv.contentEditable = 'true'; pv.focus(); bar.innerHTML = '';
  pv.onpaste = e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); };
  const b = (icon, name, fn, cls) => { const x = iconBtn(bar, icon, name, fn, cls); x.onmousedown = e => e.preventDefault(); return x; };
  const s = b('ok', 'Save', async () => {
    s.disabled = true; const html = clean(pv.innerHTML);
    try {
      const w = db.batch(); w.update(db.doc(`wbooks/${U.T}/keys/${id}`), { html, edited: true });
      for (const c of U.classes) { const r = db.doc(`wbookClasses/${c.id}/lessons/${L}`), x = await r.get(); if (x.exists && (x.data().keys || {})[id] != null) w.set(r, { teacherUid: U.uid, keys: { [id]: html } }, { merge: true }); }
      await w.commit(); d.html = html; d.edited = true; toast('Saved'); paint(k);
    } catch (e) { s.disabled = false; rulesHint(e); }
  }, 'go');
  b('bold', 'Bold', () => document.execCommand('bold')); b('mark', 'Highlight', () => { const g = getSelection(); if (!g.rangeCount || g.isCollapsed || !pv.contains(g.anchorNode)) return; const r = g.getRangeAt(0), m = document.createElement('mark'); m.append(r.extractContents()); r.insertNode(m); });
  b('x', 'Cancel', () => paint(k));
}
async function setOpen(L, ids, on) {
  try {
    const ds = await getKeys(L), keys = {}; ids.forEach(i => { if (ds[i]) keys[i] = on ? ds[i].html : F.delete(); });
    await db.doc(`wbookClasses/${U.cls}/lessons/${L}`).set({ teacherUid: U.uid, keys }, { merge: true });
    toast(`${ids.length > 1 ? ids.length + ' model answers' : 'Model answer'} ${on ? 'open for' : 'hidden from'} ${className()}`);
  } catch (e) { rulesHint(e); }
}
function gotOpen(L, m) {   // live: a class sees an answer the moment it is activated
  const old = opens[L]; opens[L] = m; const names = [];
  $$(`.ky[data-k^="${L}-"]`).forEach(k => { const a = (old || {})[k.dataset.k], b = m[k.dataset.k]; if (a === b || $('.pv[contenteditable]', k)) return; const fresh = !!old && a == null && b != null; paint(k, fresh); if (fresh) names.push(k.dataset.t); });
  if (U.role === 'student' && names.length) toast(names.length > 1 ? `${names.length} model answers are open now` : `Open now: ${names[0]}`);
}
function watchClass() {
  drop(); U.finished = false; if (!U.cls) return; const c = U.cls;
  offs.push(db.collection(`wbookClasses/${c}/lessons`).onSnapshot(q => { const m = {}; q.forEach(d => m[d.id] = d.data().keys || {}); BOOKS.forEach((b, i) => { if (i < N - 1) gotOpen(lid(i), m[lid(i)] || {}); }); status(); }, rulesHint));
  offs.push(db.doc('wbookClasses/' + c).onSnapshot(s => setFinished(!!(s.exists && s.data().finished)), () => {}));
}
$('#cls').onchange = e => { U.cls = e.target.value; store.set('class-' + U.uid, U.cls); watchClass(); $$('.ky').forEach(k => paint(k)); status(); };
const here = () => { const i = BOOKS.findIndex(b => b[0] === current), L = lid(i); return { L, ids: $$(`#${current} .ky`).map(k => k.dataset.k) }; };
function status() {
  if (U.role !== 'teacher' || !current || current === 'home') return; const { L, ids } = here(), n = ids.filter(i => (opens[L] || {})[i] != null).length, off = !U.cls || U.finished;
  $('#st').innerHTML = U.finished ? '<span class="fin">Finished: this class is locked out</span>' : U.cls ? `${n}/${ids.length} open` : 'Create a class in ArtWrite first';
  $('#openAll').disabled = off || n === ids.length; $('#hideAll').disabled = off || !n; $$('.last').forEach(paintLast);
}
for (const [id, i, n] of [['openAll', 'unlock', 'Open all'], ['hideAll', 'lock', 'Hide all']]) $('#' + id).innerHTML = I[i] + n;
$('#openAll').onclick = () => { const h = here(); setOpen(h.L, h.ids.filter(i => (opens[h.L] || {})[i] == null), true); };
$('#hideAll').onclick = () => { const h = here(); setOpen(h.L, h.ids.filter(i => (opens[h.L] || {})[i] != null), false); };

/* ---------- The last page ---------- */
function lastPage(box) { const d = document.createElement('div'); d.className = 'last'; box.append(d); paintLast(d); }
function paintLast(d) {
  if (U.role !== 'teacher') { d.innerHTML = '<h3>This is the end of the book</h3><p>Well done. Go back to any lesson to practise again.</p>'; return; }
  const n = esc(className());
  d.innerHTML = `<h3>This is the end of the book</h3><p>${!U.cls ? 'Choose a class at the top of this page to finish its course.' : U.finished ? `<b>${n}</b> has finished. Its students cannot open the book. You can save the book as a PDF and send it to them.` : `When the course ends, finish <b>${n}</b>. Its students can no longer open this book; their ArtWrite accounts keep working.`}</p><div class="acts">${U.cls ? `<button class="sm ${U.finished ? '' : 'go'}" data-a="fin">${U.finished ? 'Reopen for ' + n : 'Finish class'}</button>` : ''}<button class="sm ${U.finished ? 'go' : ''}" data-a="pdf">Save the whole book as PDF</button></div>`;
  $('[data-a=pdf]', d).onclick = savePdf; const f = $('[data-a=fin]', d); if (f) f.onclick = async () => {
    const fin = !U.finished; if (fin && !await ask(`Finish ${className()}?`, 'Students in this class are locked out of the book straight away. You can reopen it later.', 'Finish class')) return;
    try { await db.doc('wbookClasses/' + U.cls).set({ teacherUid: U.uid, finished: fin, finishedAt: fin ? F.serverTimestamp() : null }, { merge: true }); toast(fin ? `${className()} is finished` : `${className()} can read the book again`); } catch (e) { rulesHint(e); }
  };
}
function setFinished(v) {
  if (U.finished === v) return; U.finished = v;
  if (U.role === 'teacher') { $$('.ky').forEach(k => $('.pv[contenteditable]', k) || paint(k)); status(); return; }
  if (v) { lessonOffs.forEach(f => f()); lessonOffs = []; opens = {}; wipe(); location.hash = '#top'; showDone(); } else location.reload();
}
function showDone() { const d = $('#done'); if (!d.open) d.showModal(); }

/* ---------- Loading the book content (teacher, once) ---------- */
async function offerImport() { if (await ask('Add the book content', 'Your account has no book yet. Choose the file ielts-book.json to load the 13 lessons and the model answers.', 'Choose the file')) pickFile(); }
const pickFile = () => { const f = $('#file'); f.value = ''; f.click(); };
$('#file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; let b; try { b = JSON.parse(await f.text()); } catch (x) {}
  if (!b || b.kind !== 'ielts-writing-book' || !b.parts || !b.keys) return toast('This is not a book content file.', true);
  toast('Loading the book…');
  try {
    const base = `wbooks/${U.T}`, have = await db.collection(base + '/keys').get(), kept = new Set(have.docs.filter(d => d.data().edited).map(d => d.id));
    await db.doc(base).set({ title: b.title, version: b.version, updatedAt: F.serverTimestamp() });
    let w = db.batch(), size = 0; for (const [id, p] of Object.entries(b.parts)) { const n = JSON.stringify(p).length; if (size + n > 4e6) { await w.commit(); w = db.batch(); size = 0; } w.set(db.doc(`${base}/parts/${id}`), p); size += n; } await w.commit();
    w = db.batch(); for (const [id, k] of Object.entries(b.keys)) if (!kept.has(id)) w.set(db.doc(`${base}/keys/${id}`), Object.assign({ edited: false }, k)); await w.commit();
    wipe(); toast(`The book is ready: 13 lessons, ${Object.keys(b.keys).length} model answers.${kept.size ? ` ${kept.size} answers you edited were kept.` : ''}`); shelf.route();
  } catch (x) { rulesHint(x); }
};

/* ---------- PDF for the teacher to send ---------- */
async function savePdf() {
  toast('Preparing the PDF…'); const P = document.createElement('div'); P.id = 'print'; P.innerHTML = '<div class="cov"><h2>IELTS Writing</h2><p>Dong Nai University</p></div>';
  try {
    for (let i = 0; i < N - 1; i++) {
      const L = lid(i), [p, ks] = await Promise.all([getPart(L), getKeys(L)]); if (!p) { toast('Load the book content first.', true); return; }
      const pics = Object.assign({}, ...(await Promise.all((p.media || []).map(getPart))).map(d => (d || {}).m)), d = document.createElement('div'); d.className = 'pl'; d.innerHTML = `<p class="les">Lesson ${i + 1}</p><h2>${BOOKS[i][1]}</h2><div class="body">${p.html}</div>`;
      $$('[id]', d).forEach(e => e.removeAttribute('id')); $$('.wr', d).forEach(e => e.remove()); $$('.bl', d).forEach(e => { const s = document.createElement('span'); s.className = 'bl'; s.textContent = '\u00a0'; e.replaceWith(s); });
      $$('img[data-m]', d).forEach(im => im.src = pics[im.dataset.m] || ''); $$('.ky', d).forEach(k => { const x = ks[k.dataset.k]; if (!x) return k.remove(); k.innerHTML = `<b>${esc(x.title)}</b>${clean(x.html)}`; if (x.html.length > 1500) k.classList.add('long'); }); P.append(d);
    }
    lines(P); document.body.append(P); BookCharts.mount(P); BookCharts.finish(P); await Promise.all($$('img', P).map(im => im.decode().catch(() => {}))); await document.fonts.ready;
    toastE.className = ''; const t = document.title; document.title = 'IELTS Writing' + (U.cls ? ' - ' + className() : ''); const end = () => { P.remove(); document.title = t; }; addEventListener('afterprint', end, { once: true }); print();
  } catch (e) { P.remove(); rulesHint(e); }
}

/* ---------- Students: no copying, saving or printing, and their name across the page ---------- */
const isStu = () => U.role === 'student', field = e => e.target.closest && e.target.closest('input,textarea');
for (const ev of ['copy', 'cut', 'contextmenu', 'dragstart', 'selectstart']) document.addEventListener(ev, e => { if (isStu() && !field(e)) e.preventDefault(); });
// The student's name appears only while a screenshot is being taken. A page is never told about a screenshot, so this watches
// for the keys held just before one: Cmd+Shift (Mac), Win+Shift (Windows), Ctrl+Alt (Zalo and others). Phones cannot be detected.
let wmT = 0;
const shotKeys = e => { const o = $('#wm'); if (!o || !((e.metaKey && e.shiftKey) || (e.ctrlKey && e.altKey) || e.key === 'PrintScreen')) return; o.classList.add('on'); clearTimeout(wmT); wmT = setTimeout(() => o.classList.remove('on'), 8000); };
for (const t of ['keydown', 'keyup']) addEventListener(t, shotKeys, true);
document.addEventListener('keydown', e => { if (isStu() && (e.ctrlKey || e.metaKey) && /^[spu]$/i.test(e.key)) e.preventDefault(); }, true);
function mark() {
  const o = $('#wm'); if (o) o.remove(); if (!isStu()) return; const t = esc(`${U.name} · ${U.sid}`), w = Math.max(300, t.length * 11 + 60), d = document.createElement('div'); d.id = 'wm'; d.setAttribute('aria-hidden', 'true');
  d.style.backgroundImage = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="210"><text x="${w / 2}" y="110" text-anchor="middle" transform="rotate(-22 ${w / 2} 105)" font-family="sans-serif" font-size="18" font-weight="600" fill="#000">${t}</text></svg>`)}")`; document.body.append(d);
}

/* ---------- Start ---------- */
const holdLogin = () => { const h = location.hash.slice(1), c = h && document.getElementById(h); if (!U.role && c && c.classList.contains('card') && form.parentElement !== c) c.append(form); };
addEventListener('hashchange', holdLogin);
(async () => {
  const s = AW.session.get(); if (s) await enter().catch(() => { leave(); toast('Could not reach the server. Sign in again.', true); });
  holdLogin(); if (!U.role) { const h = location.hash.slice(1), i = BOOKS.findIndex(b => b[0] === h); if (i >= 0) { history.replaceState(null, '', '#book-' + h); holdLogin(); } }
  shelf = Shelf.start({ may, view });
  if (!U.role && !/^#book-/.test(location.hash)) setTimeout(() => { if (!U.role && !/^#book-/.test(location.hash)) shelf.go(BOOKS[0][0]); }, 1900);
})();
})();
