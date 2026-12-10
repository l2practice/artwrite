/* aw-aitells.js — "AI tells" scanner for English essays (teacher side).
 *
 * Marks stock phrases and vocabulary that language models over-use, then reports how much of the essay is
 * marked: share of words, number of phrases, share of sentences. It is a checklist of writing habits, NOT a
 * detector: students taught IELTS templates use many of the same phrases, so the numbers are only worth
 * what the teacher's own labels make them worth (see fit/predict below, which learns from those labels).
 *
 * The categories and word lists were written for this app after reading the pattern lists of
 *   - Wikipedia: Signs of AI writing (WikiProject AI Cleanup),
 *   - blader/humanizer (MIT) and brandonwise/humanizer (MIT).
 * No code was copied (see CREDITS.md).
 */
(function(){
  'use strict';

  var CATS = [
    { id:'vocab1', label:'AI-favoured words' },
    { id:'vocab2', label:'Formal linkers & fillers' },
    { id:'phrase', label:'Stock phrases' },
    { id:'parallel', label:'“Not just X, but Y”' },
    { id:'inflate', label:'Inflated / figurative' },
    { id:'ingtail', label:'Trailing -ing phrases' },
    { id:'vague', label:'Vague authority' },
    { id:'hedge', label:'Stacked hedges' },
    { id:'stage', label:'Chatbot / speech openers' },
    { id:'format', label:'Formatting (**, #, emoji, —)' }
  ];

  function rx(src, flags){ return new RegExp(src, flags || 'gi'); }
  function words(list){ return rx('\\b(?:' + list + ')\\b'); }

  var RULES = [
    { cat:'vocab1', re: words(
      'delv(?:e|es|ed|ing)|tapestr(?:y|ies)|intricat(?:e|es|ely)|intricac(?:y|ies)|pivotal|testament|bustling|realm|' +
      'meticulous(?:ly)?|embark(?:s|ed|ing)?|showcas(?:e|es|ed|ing)|underscor(?:e|es|ed|ing)|fostering|foster(?:s|ed)?|' +
      'seamless(?:ly)?|groundbreaking|renowned|synerg(?:y|ies|istic)|leverag(?:e|es|ed|ing)|garner(?:s|ed|ing)?|' +
      'interplay|multifaceted|myriad|plethora|paramount|nuanced|holistic(?:ally)?|ever-evolving|cornerstone|' +
      'quintessential|overarching|burgeoning|nascent|ubiquitous|indelible|harness(?:es|ed|ing)?|unleash(?:es|ed|ing)?|' +
      'spearhead(?:s|ed|ing)?|elevat(?:e|es|ed|ing)|bolster(?:s|ed|ing)?|galvaniz(?:e|es|ed|ing)|juxtapos(?:e|es|ed|ing|ition)|' +
      'unravel(?:s|ed|ing)?|unpack(?:s|ed|ing)?|invaluable|endeavou?r(?:s|ed|ing)?|encompass(?:es|ed|ing)?|' +
      'catalys(?:t|ts)|reimagin(?:e|es|ed|ing)|empower(?:s|ed|ing|ment)?|daunting|poised') },
    { cat:'vocab2', re: words(
      'moreover|furthermore|additionally|notably|consequently|subsequently|accordingly|nonetheless|indeed|ultimately|' +
      'arguably|essentially|fundamentally|inherently|profoundly|utili[sz](?:e|es|ed|ing|ation)|facilitat(?:e|es|ed|ing|ion)|' +
      'comprehensive(?:ly)?|crucial(?:ly)?|vital(?:ly)?|transformative|innovative|navigat(?:e|es|ed|ing)|resonat(?:e|es|ed|ing)|' +
      'cultivat(?:e|es|ed|ing)|align(?:s|ed|ing|ment)?|optimi[sz](?:e|es|ed|ing|ation)|enhanc(?:e|es|ed|ing|ement)|' +
      'robust|dynamic|imperative|integral|indispensable|instrumental|noteworthy|commendable|compelling') },
    { cat:'phrase', re: rx(
      '\\bit(?:\\s+is|\'s)\\s+(?:worth|important to|essential to|crucial to|worth noting)\\s+(?:not(?:e|ing)\\s+)?that\\b|' +
      '\\bit\\s+should\\s+be\\s+noted\\s+that\\b|\\bit\\s+bears\\s+mentioning\\b|' +
      '\\bin\\s+today\'?s\\s+(?:fast-paced|digital|modern|globali[sz]ed|ever-changing|interconnected)?\\s*(?:world|society|age|era)\\b|' +
      '\\bin\\s+the\\s+realm\\s+of\\b|\\bpave\\s+the\\s+way\\s+(?:for|to)\\b|\\bat\\s+the\\s+forefront\\s+of\\b|' +
      '\\ba\\s+testament\\s+to\\b|\\b(?:stands|serves)\\s+as\\s+(?:a|an|the)\\b|' +
      '\\bplays?\\s+an?\\s+(?:crucial|pivotal|vital|key|significant|important|critical|essential)\\s+role\\b|' +
      '\\bnavigate\\s+the\\s+(?:complexities|challenges|landscape)\\b|\\bthe\\s+landscape\\s+of\\b|' +
      '\\bdelve\\s+into\\b|\\bembark\\s+on\\s+a\\s+journey\\b|\\bunlock\\s+the\\s+(?:potential|power|full)\\b|' +
      '\\bharness\\s+the\\s+(?:power|potential)\\s+of\\b|\\bfoster\\s+a\\s+(?:culture|sense|environment)\\s+of\\b|' +
      '\\bat\\s+its\\s+core\\b|\\bdeep\\s+dive\\b|\\bgame[- ]chang(?:er|ing)\\b|\\bwhen\\s+it\\s+comes\\s+to\\b|' +
      '\\bin\\s+(?:the\\s+)?(?:conclusion|summary)\\b|\\bto\\s+(?:sum\\s+up|conclude)\\b|\\bby\\s+and\\s+large\\b') },
    { cat:'parallel', re: rx(
      '\\b(?:it\'?s|it\\s+is|this\\s+is|that\'?s|that\\s+is)\\s+not\\s+(?:just|only|merely|simply)\\b[^.!?\\n]{1,90}?(?:,|;|—|–|-)\\s*(?:it\'?s|it\\s+is|but|rather)\\b[^.!?\\n]{0,60}|' +
      '\\bnot\\s+only\\b[^.!?\\n]{1,100}?\\bbut\\s+(?:also|even)\\b|' +
      '\\bisn\'?t\\s+(?:just|only|merely)\\b[^.!?\\n]{1,80}?(?:,|;|—)\\s*it\'?s\\b') },
    { cat:'inflate', re: rx(
      '\\ba\\s+(?:rich\\s+)?tapestry\\s+of\\b|\\bmarks?\\s+a\\s+(?:pivotal|significant|new|turning)\\s+(?:moment|chapter|era|point)\\b|' +
      '\\bthe\\s+future\\s+(?:looks|is)\\s+(?:bright|promising)\\b|\\bin\\s+an?\\s+(?:increasingly|ever)[- ]\\w+(?:\\s+\\w+)?\\s+world\\b|' +
      '\\b(?:ever|rapidly)[- ](?:changing|evolving)\\b|\\bfast-paced\\b|\\bthe\\s+ever-growing\\b|' +
      '\\bshap(?:e|es|ing)\\s+the\\s+(?:future|trajectory|course)\\b|\\bpush(?:es|ed|ing)?\\s+the\\s+boundaries\\b|' +
      '\\bstand(?:s|ing)?\\s+at\\s+the\\s+(?:crossroads|intersection)\\b|\\bhas\\s+(?:long|always)\\s+been\\b|' +
      '\\bresonates?\\s+with\\b|\\bpaint(?:s|ed|ing)?\\s+a\\s+(?:vivid|rich|clear)\\s+picture\\b') },
    { cat:'ingtail', re: rx(
      ',\\s+(?:highlighting|underscoring|showcasing|reflecting|symbolizing|symbolising|emphasi[sz]ing|demonstrating|' +
      'contributing\\s+to|ensuring|fostering|enabling|paving|shaping|cultivating)\\b[^.!?;\\n]{0,70}') },
    { cat:'vague', re: rx(
      '\\bexperts\\s+(?:believe|say|agree|argue|suggest)\\b|\\bstudies\\s+(?:show|suggest|have\\s+shown|indicate|reveal)\\b|' +
      '\\bresearch\\s+(?:shows|suggests|indicates|has\\s+shown)\\b|\\bit\\s+is\\s+(?:widely|generally|commonly|often)\\s+' +
      '(?:believed|known|recognized|recognised|argued|said|accepted)\\b|\\bmany\\s+(?:experts|researchers|scholars)\\b|' +
      '\\baccording\\s+to\\s+(?:some\\s+)?(?:experts|studies|researchers)\\b|\\bobservers\\s+(?:note|say)\\b') },
    { cat:'hedge', re: rx(
      '\\b(?:could|may|might|can|would)\\s+(?:potentially|possibly|arguably|conceivably)\\b|' +
      '\\b(?:potentially|possibly)\\s+(?:could|may|might|be)\\b|\\bit\\s+(?:could|can|may)\\s+be\\s+argued\\b|' +
      '\\bto\\s+some\\s+extent\\b|\\bin\\s+many\\s+ways\\b') },
    { cat:'stage', re: rx(
      '\\blet\'?s\\s+(?:dive|delve|explore|unpack|break)\\b|\\bhere\'?s\\s+the\\s+(?:thing|deal|catch)\\b|' +
      '\\blet\\s+that\\s+sink\\s+in\\b|\\bthe\\s+(?:truth|reality)\\s+is\\b|\\bsimply\\s+put\\b|\\bput\\s+simply\\b|' +
      '\\bmake\\s+no\\s+mistake\\b|\\bthe\\s+bottom\\s+line\\b|\\bi\\s+hope\\s+this\\s+helps\\b|\\bgreat\\s+question\\b|' +
      '\\bas\\s+an\\s+ai\\b|\\bcertainly!|\\blet\\s+me\\s+know\\s+if\\b|\\bwhat\'?s\\s+more\\b|\\bsure!\\s+here\\b|' +
      '\\bhere\\s+is\\s+(?:a|an|the)\\s+(?:\\d+-?word\\s+)?(?:essay|sample|model|response)\\b') },
    { cat:'format', re: rx(
      '\\*\\*[^*\\n]{1,80}\\*\\*|^#{1,4}\\s.*$|[\\u2014]|[\\u{1F300}-\\u{1FAFF}\\u2600-\\u27BF]', 'gmu') }
  ];

  var TOKEN = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;

  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function reEsc(s){ return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function ignoreSpans(text, phrases){
    var out=[];
    (phrases||[]).forEach(function(p){
      p=String(p||'').trim(); if(p.length<2) return;
      var re=new RegExp(reEsc(p).replace(/\s+/g,'\\s+'),'gi'), m;
      while((m=re.exec(text))){ out.push([m.index, m.index+m[0].length]); if(m[0].length===0) re.lastIndex++; }
    });
    return out;
  }
  function overlaps(a0,a1,list){ for(var i=0;i<list.length;i++){ if(a0<list[i][1] && a1>list[i][0]) return true; } return false; }

  function scan(text, opts){
    text=String(text||''); opts=opts||{};
    var ign=ignoreSpans(text, opts.ignore);
    // 1. candidate marks
    var cand=[];
    RULES.forEach(function(r){
      r.re.lastIndex=0; var m;
      while((m=r.re.exec(text))){
        if(m[0].length===0){ r.re.lastIndex++; continue; }
        var s=m.index, e=m.index+m[0].length;
        if(!overlaps(s,e,ign)) cand.push({s:s,e:e,cat:r.cat});
      }
    });
    cand.sort(function(a,b){ return a.s-b.s || (b.e-b.s)-(a.e-a.s); });
    var marks=[], last=-1;
    cand.forEach(function(c){ if(c.s>=last){ marks.push(c); last=c.e; } });
    // 2. words
    var toks=[], m2; TOKEN.lastIndex=0;
    while((m2=TOKEN.exec(text))){ if(!overlaps(m2.index, m2.index+m2[0].length, ign)) toks.push([m2.index, m2.index+m2[0].length]); }
    var total=toks.length, markedW=0, catW={}; CATS.forEach(function(c){ catW[c.id]=0; });
    var mi=0;
    toks.forEach(function(t){
      while(mi<marks.length && marks[mi].e<=t[0]) mi++;
      if(mi<marks.length && t[0]>=marks[mi].s && t[0]<marks[mi].e){ markedW++; catW[marks[mi].cat]++; }
    });
    // 3. sentences (≥3 words)
    var sents=[], sre=/[^.!?\n]+[.!?]*/g, sm;
    while((sm=sre.exec(text))){
      var seg=sm[0], n=(seg.match(TOKEN)||[]).length;
      if(n>=3) sents.push({s:sm.index, e:sm.index+seg.length, n:n});
    }
    var hitS=0; sents.forEach(function(se){ for(var i=0;i<marks.length;i++){ if(marks[i].s<se.e && marks[i].e>se.s){ hitS++; return; } } });
    // sentence-length variation (info only)
    var mean=sents.length?sents.reduce(function(a,b){return a+b.n;},0)/sents.length:0;
    var sd=sents.length?Math.sqrt(sents.reduce(function(a,b){return a+Math.pow(b.n-mean,2);},0)/sents.length):0;
    var catPct={}; CATS.forEach(function(c){ catPct[c.id]= total? +(catW[c.id]*100/total).toFixed(2) : 0; });
    return {
      marks:marks, words:total, ignoredSpans:ign.length,
      markedWords:markedW, pct: total? +(markedW*100/total).toFixed(1) : 0,
      phrases:marks.length, sentences:sents.length, hitSentences:hitS, sentPct: sents.length? +(hitS*100/sents.length).toFixed(1):0,
      catPct:catPct, catCount:(function(){ var o={}; CATS.forEach(function(c){o[c.id]=0;}); marks.forEach(function(k){o[k.cat]++;}); return o; })(),
      cov: mean? +(sd/mean).toFixed(2) : 0, ignore:ign
    };
  }

  /* HTML of the essay with marked spans (yellow) and ignored template spans (grey). */
  function markedHtml(text, rep){
    text=String(text||'');
    var ev=[]; rep.marks.forEach(function(k){ ev.push({s:k.s,e:k.e,t:'m',cat:k.cat}); });
    (rep.ignore||[]).forEach(function(k){ ev.push({s:k[0],e:k[1],t:'i'}); });
    ev.sort(function(a,b){ return a.s-b.s; });
    var out='', pos=0;
    ev.forEach(function(x){
      if(x.s<pos) return;
      out+=esc(text.slice(pos,x.s));
      var lab=x.t==='m'?(CATS.filter(function(c){return c.id===x.cat;})[0]||{}).label:'Template (ignored)';
      out+='<mark class="'+(x.t==='m'?'tl-m':'tl-i')+'" title="'+esc(lab||'')+'">'+esc(text.slice(x.s,x.e))+'</mark>';
      pos=x.e;
    });
    return out+esc(text.slice(pos));
  }

  /* ── learning from the teacher's own percentages ─────────────────────────────
     rows: [{x:{catId:pct,...}, y:0..100}]. Ridge regression of y on the ten category rates (+ intercept).
     Gives the fitted model, its leave-one-out mean absolute error, and a predictor. */
  function design(x){ var v=[1]; CATS.forEach(function(c){ v.push(+x[c.id]||0); }); return v; }
  function invert(A){
    var n=A.length, M=A.map(function(r,i){ var e=[]; for(var j=0;j<n;j++) e.push(i===j?1:0); return r.concat(e); });
    for(var i=0;i<n;i++){
      var p=i; for(var r=i+1;r<n;r++) if(Math.abs(M[r][i])>Math.abs(M[p][i])) p=r;
      if(Math.abs(M[p][i])<1e-12) return null;
      var t=M[i]; M[i]=M[p]; M[p]=t;
      var d=M[i][i]; for(var c=0;c<2*n;c++) M[i][c]/=d;
      for(var r2=0;r2<n;r2++){ if(r2===i) continue; var f=M[r2][i]; if(!f) continue; for(var c2=0;c2<2*n;c2++) M[r2][c2]-=f*M[i][c2]; }
    }
    return M.map(function(r){ return r.slice(n); });
  }
  function fit(rows, lambda){
    lambda = lambda==null ? 4 : lambda;
    if(!rows || rows.length<12) return null;
    var X=rows.map(function(r){ return design(r.x); }), y=rows.map(function(r){ return +r.y||0; }), n=X[0].length;
    var A=[], b=[]; for(var i=0;i<n;i++){ A.push(new Array(n).fill(0)); b.push(0); }
    X.forEach(function(v,k){ for(var i=0;i<n;i++){ b[i]+=v[i]*y[k]; for(var j=0;j<n;j++) A[i][j]+=v[i]*v[j]; } });
    for(var d=1; d<n; d++) A[d][d]+=lambda;           // intercept is not penalised
    var Ai=invert(A); if(!Ai) return null;
    var w=[]; for(var i2=0;i2<n;i2++){ var s=0; for(var j2=0;j2<n;j2++) s+=Ai[i2][j2]*b[j2]; w.push(s); }
    var mae=0;
    X.forEach(function(v,k){
      var pred=0, h=0, Av=[];
      for(var i=0;i<n;i++){ pred+=w[i]*v[i]; var s2=0; for(var j=0;j<n;j++) s2+=Ai[i][j]*v[j]; h+=v[i]*s2; }
      var loo=(y[k]-pred)/Math.max(1e-6,1-h); mae+=Math.abs(loo);
    });
    var mean=y.reduce(function(a,c){return a+c;},0)/y.length, base=y.reduce(function(a,c){return a+Math.abs(c-mean);},0)/y.length;
    return { w:w, n:rows.length, mae:+(mae/rows.length).toFixed(1), baseline:+base.toFixed(1) };
  }
  function predict(model, x){
    if(!model) return null; var v=design(x), s=0; for(var i=0;i<v.length;i++) s+=model.w[i]*v[i];
    return Math.max(0, Math.min(100, Math.round(s)));
  }

  window.AWTells = { CATS:CATS, scan:scan, markedHtml:markedHtml, fit:fit, predict:predict };
})();
