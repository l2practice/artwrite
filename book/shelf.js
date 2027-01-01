/* The 3D bookshelf of book.html. The address keeps your place:
   #book-maps (book open on the desk), #maps (reading it), #L06-s2 (a part of lesson 6).
   Shelf.start(opts) runs once the books are in the page. opts.may() says whether lessons may be read,
   opts.view(id, section, same) is told what is on screen. */
window.Shelf=(()=>{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)],root=document.documentElement;
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const store={get(k){try{return localStorage.getItem('wb-'+k)}catch{return null}},set(k,v){try{localStorage.setItem('wb-'+k,v)}catch{}}};
function start(opts){
const views=$$('main>section'),home=$('.home'),stage=$('#stage'),world=$('.world');
const bks=$$('.bk').map((el,i)=>{const [w,h,d]=el.dataset.size.split(',').map(Number),b={el,i,w,h,d,id:el.dataset.book,name:el.getAttribute('aria-label'),card:$('#book-'+el.dataset.book),cv:$('.cv',el)};
  el.style.setProperty('--w',w+'px');el.style.setProperty('--h',h+'px');el.style.setProperty('--d',d+'px');return b});
const N=bks.length,GAP=9,mid=bks.reduce((a,b)=>(a.push(a.length?a.at(-1)+(bks[a.length-1].d+b.d)/2+GAP:0),a),[]);
const lerp=(a,b,t)=>a+(b-a)*t,clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),soft=x=>{x=clamp(x,0,1);return x*x*(3-2*x)},at=(f,t)=>{const n=Math.floor(t);return lerp(f(n),f(Math.min(n+1,N-1)),t-n)};
const S={focus:0,target:0,vel:0,open:0,phase:'shelf',sel:-1,t0:0,start:0,drag:null,lx:0,ly:0,px:0,py:0};
let L={},raf3=0,prev=0,pushed=false;
function measure(){
  const W=stage.clientWidth,H=stage.clientHeight,small=W<768,room=Math.max(W/1920,H/1088),ty=H-Math.max(.1*1088*room,small?88:84);
  const top=$('.hd').getBoundingClientRect().bottom-stage.getBoundingClientRect().top+(small?34:30);
  const tall=(ty-top)/(Math.max(...bks.map(b=>b.h))*1.0+60);
  const row=mid[N-1]+Math.max(...bks.map(b=>b.w))+bks[N-1].d+70;
  L={W,H,small,ty,s:small?Math.max(.3,Math.min(tall,W*.78/590)):Math.max(.3,Math.min(tall,(W-72)/row))};
  world.style.top=ty+'px';kick();
}
const ease=(k)=>still?1:k;
function paintShelf(now){
  const dt=Math.min(.05,(now-prev)/1e3||0);prev=now;let busy=false;
  // spring towards the chosen book
  if(still||S.drag){if(!S.drag)S.focus=S.target;S.vel=0}
  else{const n=S.focus-S.target,i=S.vel+10*n,e=Math.exp(-10*dt);S.focus=clamp(S.target+(n+i*dt)*e,0,N-1);S.vel=(S.vel-10*i*dt)*e;
    if(Math.abs(S.focus-S.target)>.0005||Math.abs(S.vel)>.002)busy=true;else{S.focus=S.target;S.vel=0}}
  const el=(now-S.t0)/1e3;
  if(S.phase==='opening'){S.open=soft(el/(still?.01:1.5));busy=true;if(S.open>=1)S.phase='open'}
  else if(S.phase==='closing'){S.open=1-soft(el/(still?.01:.9));busy=true;if(S.open<=0){S.phase='shelf';S.sel=-1}}
  S.lx+=(S.px-S.lx)*(1-Math.exp(-dt*6));S.ly+=(S.py-S.ly)*(1-Math.exp(-dt*6));if(Math.abs(S.px-S.lx)+Math.abs(S.py-S.ly)>.004)busy=true;
  const {W,H,s,small,ty}=L,f=S.focus,o=S.open,c=at(i=>mid[i],f),spread=(at(i=>bks[i].w,f)-at(i=>bks[i].d,f))/2+(small?34:22);
  const xs=mid.map((m,i)=>(m-c+Math.tanh((i-f)*2)*spread)*s),l=Math.min(...bks.map((b,i)=>xs[i]-lerp(b.d,b.w,Math.exp(-((i-f)**2)*3.8))*s/2)),r=Math.max(...bks.map((b,i)=>xs[i]+lerp(b.d,b.w,Math.exp(-((i-f)**2)*3.8))*s/2)),off=small?0:-(l+r)/2;
  bks.forEach((b,i)=>{
    const near=Math.exp(-((i-f)**2)*3.8),t=still?1:soft(((now-S.start)/1e3-.25-i*.07)/.65);if(t<1)busy=true;
    b.up=lerp(b.up||0,b.hover&&S.phase==='shelf'?1:0,still?1:1-Math.exp(-dt*12));if(Math.abs((b.up||0)-(b.hover&&S.phase==='shelf'?1:0))>.004)busy=true;
    let x=xs[i]+off+(1-t)*50,y=-b.up*12*(1-.3*near),z=lerp(30-b.w*s/2,60,near),k=s,a=90*(1-near)+S.lx*5*near,vis=t,cov=0;
    if(i===S.sel){
      const pw=small?W-24:Math.min(440,W*.34)+32,left=small?16:28,right=small?W-16:W-pw-28,up=small?74:60,down=small?H-L.cardH-26:H-40,co=Math.cos(Math.PI/5);
      const K=Math.min((right-left)/(b.w*(1+co)+12),(down-up)/(b.h+30),small?1:1.15),q=o;
      k=lerp(s,K,q);x=lerp(x,(left+right)/2-W/2+b.w*co*K/2,q);y=lerp(y,(up+down)/2+b.h*K/2-ty,q);z=lerp(z,120,q);a=lerp(a,-2+S.lx*3,q);cov=-144*soft((q-.12)/.88);
    }else if(S.sel>=0){vis*=1-soft(o*1.9-Math.abs(i-S.sel)*.03);z-=o*90}
    const st=b.el.style,rad=a*Math.PI/180;
    st.transform=`translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,${z.toFixed(1)}px) rotateY(${a.toFixed(2)}deg) scale3d(${k.toFixed(4)},${k.toFixed(4)},${k.toFixed(4)})`;
    st.setProperty('--o',vis.toFixed(3));st.visibility=vis<.01?'hidden':'';
    st.setProperty('--s1',(.5*(1-Math.sin(rad))*(a>0?1:0)).toFixed(3));st.setProperty('--s2',(.5*(1-Math.cos(rad))).toFixed(3));
    st.setProperty('--so',((i===S.sel?1-o:vis)*.8).toFixed(3));
    b.cv.style.setProperty('--a',cov.toFixed(2)+'deg');st.setProperty('--tv',cov<-50||vis<.01?'hidden':'inherit');
    b.el.classList.toggle('front',near>.5);
  });
  raf3=busy||S.drag?requestAnimationFrame(paintShelf):0;
}
function kick(){if(!raf3&&L.W&&root.dataset.view==='home'){prev=performance.now();raf3=requestAnimationFrame(paintShelf)}}
function focusBook(i,say=true){
  i=clamp(i,0,N-1);S.target=i;const b=bks[i];$('#count').textContent='Open '+b.name;$('#num').textContent=`${i+1} / ${N}`;$('#prev').disabled=i===0;$('#next').disabled=i===N-1;
  if(say)$('#live').textContent=`${b.name}. Book ${i+1} of ${N}.`;pages(i);kick();
}
const pages=i=>[i,i-1,i+1].forEach(n=>bks[n]&&$$('img[data-src]',bks[n].el).forEach(m=>{m.src=m.dataset.src;m.removeAttribute('data-src')}));
function openBook(i){
  if(S.phase==='open'||S.phase==='opening')return;
  focusBook(i,false);S.sel=i;$$('.card').forEach(c=>c.classList.remove('show','leaving'));const c=bks[i].card;c.classList.add('show');c.scrollTop=0;L.cardH=c.offsetHeight;
  home.classList.add('reading');stage.inert=true;S.phase='opening';S.t0=performance.now();c.focus({preventScroll:true});kick();
}
function closeBook(now){
  if(S.sel<0)return;const b=bks[S.sel];home.classList.remove('reading');stage.inert=false;
  if(now){S.phase='shelf';S.open=0;S.sel=-1;b.card.classList.remove('show')}
  else if(S.phase!=='closing'){b.card.classList.add('leaving');setTimeout(()=>b.card.classList.remove('show','leaving'),still?0:260);S.phase='closing';S.t0=performance.now()-(1-S.open)*900;b.el.focus({preventScroll:true})}
  kick();
}
const go=i=>{pushed=true;location.hash='#book-'+bks[i].id},leave=()=>{if(pushed){pushed=false;history.back()}else location.hash='#top'};

function route(){
  const h=location.hash.slice(1),part=h.match(/^L(\d\d)-s\d+$/),bk=bks.findIndex(b=>'book-'+b.id===h);
  let sec=part?views[part[1]-1]:null;if(!sec&&bk<0&&h)sec=document.getElementById(h)?.closest('main>section')||null;
  if(sec&&!opts.may()){location.replace('#book-'+sec.id);return}
  const v=sec?sec.dataset.view:'home',same=root.dataset.view===v&&!!L.W;root.dataset.view=v;home.classList.toggle('show',v==='home');
  views.forEach(s=>{const on=s.dataset.view===v;s.classList.toggle('show',on);s.classList.toggle('open',on&&!same)});
  if(!same)scrollTo({top:0,behavior:'instant'});
  if(v==='home'){
    if(!same){S.start=performance.now()-(S.start?400:0);measure()}
    if(bk>=0){if(S.sel!==bk){closeBook(true);openBook(bk)}}else closeBook();
  }else{pushed=false;closeBook(true);focusBook(bks.findIndex(b=>b.id===v),false)}
  Promise.resolve(opts.view(v,sec,same)).then(()=>{const el=sec&&h&&document.getElementById(h);if(el&&el!==sec&&location.hash.slice(1)===h)el.scrollIntoView({behavior:'instant'})});
}
addEventListener('hashchange',route);

// Choose a book: click, arrows, swipe, wheel or Tab. Click the cover (or press Enter) to open it.
let moved=false;
bks.forEach((b,i)=>{
  b.el.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();if(moved)return;
    e.detail&&Math.round(S.target)!==i?focusBook(i):go(i)});
  b.el.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){b.hover=true;kick()}});b.el.addEventListener('pointerleave',()=>{b.hover=false;kick()});
  b.el.addEventListener('focus',()=>{if(b.el.matches(':focus-visible')&&S.phase==='shelf')focusBook(i)});
});
$('#prev').onclick=()=>focusBook(S.target-1);$('#next').onclick=()=>focusBook(S.target+1);$('#openb').onclick=()=>go(S.target);
$$('.card .x').forEach(x=>x.onclick=leave);
stage.addEventListener('dragstart',e=>e.preventDefault());
stage.addEventListener('pointerdown',e=>{moved=false;if(e.button||S.phase!=='shelf')return;S.drag={x:e.clientX,f:S.focus,id:e.pointerId,lx:e.clientX,lt:e.timeStamp,v:0}});
addEventListener('pointermove',e=>{const d=S.drag;if(!d||e.pointerId!==d.id)return;const dx=e.clientX-d.x;if(!moved&&Math.abs(dx)<7)return;moved=true;
  d.v=(e.clientX-d.lx)/Math.max(1,e.timeStamp-d.lt);d.lx=e.clientX;d.lt=e.timeStamp;S.focus=clamp(d.f-dx/(L.small?L.W*.55:190),0,N-1);kick()});
const drop=e=>{const d=S.drag;if(!d||e.pointerId!==d.id)return;S.drag=null;if(moved){const to=S.focus-clamp(d.v*.45,-.9,.9);focusBook(Math.round(to));setTimeout(()=>moved=false,0)}};
addEventListener('pointerup',drop);addEventListener('pointercancel',drop);
let wheel=0;stage.addEventListener('wheel',e=>{if(S.phase!=='shelf'||e.ctrlKey)return;e.preventDefault();const d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY,n=performance.now();if(Math.abs(d)>12&&n-wheel>230){wheel=n;focusBook(S.target+Math.sign(d))}},{passive:false});
addEventListener('keydown',e=>{if(e.key==='Escape'&&root.dataset.view!=='home'&&!document.querySelector('dialog[open]')){location.hash='#top';return}
  if(root.dataset.view!=='home'||document.querySelector('dialog[open]')||e.metaKey||e.ctrlKey||e.altKey)return;
  if(S.sel>=0){if(e.key==='Escape')leave();return}
  const to={ArrowLeft:S.target-1,ArrowRight:S.target+1,Home:0,End:N-1}[e.key];if(to!==undefined){e.preventDefault();focusBook(to);if(stage.contains(document.activeElement))bks[S.target].el.focus({preventScroll:true})}
  else if(e.key==='Enter'&&document.activeElement===document.body)go(S.target)});
if(!still&&matchMedia('(hover:hover)').matches)home.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;S.px=e.clientX/innerWidth*2-1;S.py=e.clientY/innerHeight*2-1;kick()});
addEventListener('resize',()=>{if(root.dataset.view==='home'){if(S.sel>=0)L.cardH=bks[S.sel].card.offsetHeight;const c=L.cardH;measure();L.cardH=c}});

// Day or lamplight
const lamp=$('#lamp'),light=()=>lamp.setAttribute('aria-pressed','night'in root.dataset);light();
lamp.onclick=()=>{const n=!('night'in root.dataset);n?root.dataset.night='':delete root.dataset.night;store.set('night',n?'1':'0');light()};

if(store.get('night')==='1'){root.dataset.night='';light()}
focusBook(0,false);route();document.fonts?.ready.then(()=>root.dataset.view==='home'&&S.sel<0&&measure());
return {route,go:id=>{location.hash='#book-'+id},refit:()=>{if(S.sel>=0){L.cardH=bks[S.sel].card.offsetHeight;kick()}}};
}
return {start,store};
})();
