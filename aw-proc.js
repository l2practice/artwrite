/* aw-proc.js — records HOW an essay was written (write.html), for the teacher's review.
 *
 * Time is counted as "active minutes": the number of different clock minutes in which the student typed,
 * deleted or pasted something. Reading the interactive board, switching tabs, or having the page open in two
 * tabs therefore neither adds nor removes active time; time away from the writing tab is reported separately.
 * What is kept is a handful of counters, never the keystrokes or the text.
 */
(function(){
  'use strict';
  var S=null, KEY='', editor=null, awaySince=0, saveT=0, chan=null, myId=Math.random().toString(36).slice(2,9);
  var yielded=false, myClaim=0, opts={};

  function blank(){ return { first:0, last:0, mins:{}, typed:0, pasted:0, pastes:0, maxPaste:0, dels:0, cuts:0, away:0, awayN:0, maxAway:0, swaps:0, blocked:0, blockedChars:0, tabs:[myId] }; }
  function load(){
    try{ var j=JSON.parse(localStorage.getItem(KEY)||'null'); if(j&&j.mins&&typeof j.mins==='object'){ if(!j.tabs||!j.tabs.indexOf) j.tabs=[]; if(j.tabs.indexOf(myId)<0) j.tabs.push(myId); return j; } }catch(e){}
    return blank();
  }
  function save(force){
    if(yielded) return;   // a tab that gave way must not overwrite the active tab's record
    var now=Date.now(); if(!force && now-saveT<3000) return; saveT=now;
    try{ localStorage.setItem(KEY, JSON.stringify(S)); }catch(e){}
  }
  function mark(){
    if(yielded) return;
    var t=Date.now(); if(!S.first) S.first=t; S.last=t; S.mins[Math.floor(t/60000)]=1; save();
  }
  function awayStart(){ if(!awaySince) awaySince=Date.now(); }
  function awayEnd(){
    if(!awaySince) return; var d=Math.round((Date.now()-awaySince)/1000); awaySince=0;
    if(d>=5){ S.away+=d; S.awayN++; if(d>S.maxAway) S.maxAway=d; save(true); }
  }

  function merge(o){
    if(!o||!o.mins) return;
    Object.keys(o.mins).forEach(function(m){ S.mins[m]=1; });
    ['typed','pasted','pastes','maxPaste','dels','cuts','away','awayN','maxAway','swaps','blocked','blockedChars'].forEach(function(k){ S[k]=Math.max(S[k]||0,o[k]||0); });
    if(o.first && (!S.first || o.first<S.first)) S.first=o.first;
    if(o.last>S.last) S.last=o.last;
    (o.tabs||[]).forEach(function(id){ if(S.tabs.indexOf(id)<0) S.tabs.push(id); });
    save(true);
  }
  /* Only one tab may write a given essay: the newest tab wins, an older one is covered and read-only until the
     student presses "Write in this tab" (which makes it the newest). Two tabs would overwrite each other's draft. */
  function claim(){ myClaim=Date.now(); if(chan) chan.postMessage({k:KEY,id:myId,t:'claim',ts:myClaim}); }
  function giveWay(){
    if(yielded) return;
    S.swaps=(S.swaps||0)+1; save(true);
    if(chan) chan.postMessage({k:KEY,id:myId,t:'state',s:S});
    yielded=true; if(opts.onYield) opts.onYield();
  }
  function takeOver(){
    if(!yielded) return;
    var fresh=load(); S=fresh;   // the other tab saved its record when it gave way
    yielded=false; claim(); if(opts.onResume) opts.onResume();
  }

  function init(ed, key, o){
    editor=ed; KEY=key; S=load(); opts=o||{};
    editor.addEventListener('beforeinput', function(e){
      var t=e.inputType||'';
      if(t==='insertText'){ S.typed+=(e.data||'').length||1; mark(); }
      else if(t==='insertParagraph'||t==='insertLineBreak'){ S.typed+=1; mark(); }
      else if(t.indexOf('delete')===0){ S.dels++; if(t==='deleteByCut') S.cuts++; mark(); }
    }, true);
    editor.addEventListener('compositionend', function(e){ S.typed+=(e.data||'').length; mark(); }, true);
    editor.addEventListener('paste', function(e){
      var cd=e.clipboardData||window.clipboardData, n=0, txt='';
      try{ txt=(cd&&(cd.getData('text/plain')||cd.getData('text')))||''; n=txt.length; }catch(x){}
      if(opts.isBlocked && opts.isBlocked(txt)){ S.blocked++; S.blockedChars+=n; save(true); return; }   // refused by the page: nothing entered the essay
      S.pastes++; S.pasted+=n; if(n>S.maxPaste) S.maxPaste=n; mark();
    }, true);
    editor.addEventListener('drop', function(e){
      var n=0, txt=''; try{ txt=(e.dataTransfer&&e.dataTransfer.getData('text/plain'))||''; n=txt.length; }catch(x){}
      if(n && opts.isBlocked && opts.isBlocked(txt)){ S.blocked++; S.blockedChars+=n; save(true); return; }
      if(n){ S.pastes++; S.pasted+=n; if(n>S.maxPaste) S.maxPaste=n; mark(); }
    }, true);
    document.addEventListener('visibilitychange', function(){ document.hidden?awayStart():awayEnd(); });
    window.addEventListener('blur', awayStart);
    window.addEventListener('focus', awayEnd);
    window.addEventListener('pagehide', function(){ awayEnd(); save(true); });
    if(document.hidden||!document.hasFocus()) awayStart();
    // other writing tabs of the same browser (same topic): remember how many were seen
    try{
      chan=new BroadcastChannel('aw-write');
      var ping=function(){ chan.postMessage({k:KEY,id:myId}); };
      chan.onmessage=function(m){
        var d=m.data||{}; if(d.k!==KEY || d.id===myId) return;
        if(S.tabs.indexOf(d.id)<0){ S.tabs.push(d.id); save(true); }
        if(d.t==='claim'){ if(d.ts>myClaim || (d.ts===myClaim && d.id>myId)) giveWay(); }
        else if(d.t==='state' && !yielded){ merge(d.s); }
      };
      ping(); claim(); setInterval(ping,10000);
    }catch(e){}
  }

  /* compact record sent with the submission */
  function snapshot(finalChars){
    if(!S) return null; awayEnd(); if(document.hidden||!document.hasFocus()) awayStart();
    var act=Object.keys(S.mins).length;
    return { v:1, act:act, wall:S.first?Math.round((Date.now()-S.first)/1000):0, typed:S.typed, pasted:S.pasted, pastes:S.pastes,
             maxPaste:S.maxPaste, dels:S.dels, cuts:S.cuts, away:S.away, awayN:S.awayN, maxAway:S.maxAway, swaps:S.swaps||0, blocked:S.blocked||0, blockedChars:S.blockedChars||0,
             tabs:Math.max(1,S.tabs.length), chars:+finalChars||0 };
  }
  function reset(){ if(!KEY) return; S=blank(); try{ localStorage.removeItem(KEY); }catch(e){} }

  window.AWProc={ init:init, snapshot:snapshot, reset:reset, takeOver:takeOver, isYielded:function(){ return yielded; } };
})();
