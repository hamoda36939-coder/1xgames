/* 1xGames demo app — three games, one shared balance. No external libs. */
(function(){
'use strict';

/* ---------------- shared state ---------------- */
var BAL = 100000;
var store = {
  get: function(){ try{ var v=parseFloat(localStorage.getItem('xg_bal_v2')); if(!isNaN(v)) BAL=v; }catch(e){} },
  set: function(){ try{ localStorage.setItem('xg_bal_v2', String(BAL)); }catch(e){} }
};
function fmt(n){ return (Math.round(n*100)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function money(n){ return fmt(n)+' EGP'; }
function ri(n){ return Math.round(n).toLocaleString('en-US'); }
function fx(n){ return (Math.abs(n-Math.round(n))<0.005)? ri(n) : fmt(n); }

var stage=document.getElementById('stage');
function fit(){
  var s=Math.min(window.innerWidth/1080, window.innerHeight/2215);
  stage.style.transform='scale('+s+')';
  stage.style.left=Math.round((window.innerWidth-1080*s)/2)+'px';
  stage.style.top=Math.round((window.innerHeight-2215*s)/2)+'px';
}
window.addEventListener('resize',fit); fit();

var screens={launcher:document.getElementById('launcher'),avi:document.getElementById('g-avi'),
  crash:document.getElementById('g-crash'),aof:document.getElementById('g-aof')};
var current='launcher';
function show(name){
  for(var k in screens){ if(k!==name) screens[k].classList.remove('on'); }
  screens[name].classList.add('on');
  current=name;
  if(name!=='avi' && AVI.raf) { cancelAnimationFrame(AVI.raf); AVI.raf=0; }
  if(name!=='crash' && CR.raf){ cancelAnimationFrame(CR.raf); CR.raf=0; }
  if(name==='avi'){ AVI.dirty=true; AVI.loop(); }
  if(name==='crash'){ CR.dirty=true; CR.loop(); }
  refreshBalance();
}
var shownBal=null, balRaf=0, balFlashT=0;
function drawBal(v){
  var t=ri(v);
  var lz=document.getElementById('lz-bal'); if(lz) lz.innerHTML=fmt(v)+'<small>EGP</small>';
  var ap=document.getElementById('avi-pill'); if(ap) ap.textContent=t+' ج.م';
  var ag=document.getElementById('avi-green'); if(ag) ag.textContent=fmt(v)+' EGP';
  var cp=document.getElementById('cr-pill'); if(cp) cp.textContent=t+' ج.م';
  var fp=document.getElementById('aof-pill'); if(fp) fp.innerHTML='<span>'+t+'</span>'+CURB;
}
function flashBal(up){
  var els=['lz-bal','avi-pill','avi-green','cr-pill','aof-pill'], i, e;
  for(i=0;i<els.length;i++){
    e=document.getElementById(els[i]); if(!e) continue;
    e.classList.remove('flash-up','flash-down');
    void e.offsetWidth;
    e.classList.add(up?'flash-up':'flash-down');
  }
  clearTimeout(balFlashT);
  balFlashT=setTimeout(function(){
    for(var j=0;j<els.length;j++){ var q=document.getElementById(els[j]); if(q) q.classList.remove('flash-up','flash-down'); }
  },700);
}
function refreshBalance(){
  var target=BAL;
  if(shownBal===null || Math.abs(target-shownBal)<0.005){
    shownBal=target; drawBal(target);
  } else {
    var from=shownBal, t0=performance.now(), dur=430;
    if(balRaf) cancelAnimationFrame(balRaf);
    flashBal(target>from);
    (function step(){
      var k=Math.min(1,(performance.now()-t0)/dur), e=1-Math.pow(1-k,3);
      shownBal=from+(target-from)*e;
      drawBal(shownBal);
      if(k<1) balRaf=requestAnimationFrame(step);
      else { balRaf=0; shownBal=target; drawBal(target); }
    })();
  }
  if(AVI.phase==='idle') AVI.paint();
  if(CR.phase==='idle') CR.paint();
  if(AOF.phase==='idle') AOF.paint();
}

/* tap helper: pointerdown, no 300ms delay */
function tap(el, fn){
  if(!el) return;
  el.addEventListener('pointerdown', function(e){ e.preventDefault(); fn(e); }, {passive:false});
}
/* pressed look: the element stays dimmed/shrunk for a moment on every tap */
document.addEventListener('pointerdown', function(e){
  var t=e.target && e.target.closest ? e.target.closest('.tap') : null;
  if(!t) return;
  t.classList.add('pressed');
  clearTimeout(t._pt);
  t._pt=setTimeout(function(){ t.classList.remove('pressed'); }, 140);
}, true);
document.addEventListener('pointerup', function(){
  var all=document.querySelectorAll('.tap.pressed');
  for(var i=0;i<all.length;i++){ (function(t){ clearTimeout(t._pt); t._pt=setTimeout(function(){ t.classList.remove('pressed'); },70); })(all[i]); }
}, true);
document.addEventListener('pointercancel', function(){
  var all=document.querySelectorAll('.tap.pressed');
  for(var i=0;i<all.length;i++) all[i].classList.remove('pressed');
}, true);
function toast(el, text, ms){
  if(text.indexOf('<img')>=0){ el.innerHTML=text; } else { el.textContent=text; }
  el.classList.add('show');
  clearTimeout(el._t); el._t=setTimeout(function(){ el.classList.remove('show'); }, ms||1500);
}

/* images */
var IMG={};
function loadImg(k,src,cb){
  var i=new Image(); i.onload=function(){ IMG[k]=i; if(cb)cb(); }; i.src=src;
}
loadImg('plane','assets/plane_avi_hi.png');

function setupCanvas(cv,w,h){
  var dpr=Math.min(window.devicePixelRatio||1,2);
  cv.width=Math.round(w*dpr); cv.height=Math.round(h*dpr);
  var ctx=cv.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  return ctx;
}

/* ================= AVIATOR ================= */
var AVI={stake:1.5, phase:'idle', t0:0, crashAt:2, m:1, raf:0, dirty:true,
  ctx:null, W:1060, H:420, last:0};
AVI.ctx=setupCanvas(document.getElementById('avi-cv'),AVI.W,AVI.H);

function genCrash(){
  var u=Math.random();
  var v=Math.max(1.02, 0.98/(1-u*0.985));   // heavy tail, mostly low
  return Math.min(v, 60);
}

AVI.paint=function(){
  var c=this.ctx, W=this.W, H=this.H;
  c.clearRect(0,0,W,H);
  var t=performance.now()/1000;
  /* rays from bottom-left */
  c.save(); c.translate(-140,H+90);
  var N=30;
  for(var i=0;i<N;i++){
    var a0=(i/N)*Math.PI*2 + t*0.03, a1=((i+0.52)/N)*Math.PI*2 + t*0.03;
    c.beginPath(); c.moveTo(0,0); c.arc(0,0,2000,a0,a1); c.closePath();
    c.fillStyle = (i%2)? 'rgba(255,255,255,0.012)' : 'rgba(255,255,255,0.028)';
    c.fill();
  }
  c.restore();

  var m=this.m, crashed=this.phase==='crash';
  var s=this.prog===undefined?0:this.prog;
  if(crashed) s=1;
  var x0=110, y0=H-56;
  var px=x0+s*(W-360), py=y0-s*(H-190);
  /* curve */
  var pts=[], K=42;
  for(var k=0;k<=K;k++){
    var u=k/K;
    pts.push([x0+u*(px-x0), y0-Math.pow(u,1.55)*(y0-py)]);
  }
  c.beginPath(); c.moveTo(pts[0][0],pts[0][1]);
  for(var k2=1;k2<pts.length;k2++) c.lineTo(pts[k2][0],pts[k2][1]);
  c.lineTo(px,y0); c.lineTo(x0,y0); c.closePath();
  var g=c.createLinearGradient(0,py,0,y0);
  g.addColorStop(0,'rgba(255,45,100,0.80)'); g.addColorStop(0.45,'rgba(190,18,72,0.34)'); g.addColorStop(1,'rgba(110,8,40,0.02)');
  c.fillStyle=g; c.fill();

  c.beginPath(); c.moveTo(pts[0][0],pts[0][1]);
  for(var k3=1;k3<pts.length;k3++) c.lineTo(pts[k3][0],pts[k3][1]);
  c.lineWidth=10; c.strokeStyle=crashed?'#8b8b8b':'#ff2e63';
  c.lineJoin='round'; c.lineCap='round';
  c.shadowColor='rgba(255,46,99,.75)'; c.shadowBlur=18; c.stroke(); c.shadowBlur=0;

  /* plane */
  if(IMG.plane && !crashed){
    var a=Math.atan2(-(y0-py), Math.max(1,px-x0))*0.26;
    var gg=c.createRadialGradient(px,py,0,px,py,130);
    gg.addColorStop(0,'rgba(255,60,110,.32)'); gg.addColorStop(1,'rgba(255,60,110,0)');
    c.fillStyle=gg; c.beginPath(); c.arc(px,py,130,0,Math.PI*2); c.fill();
    var pw=340, ph=170;
    c.save(); c.translate(px+8,py-6); c.rotate(a);
    c.shadowColor='rgba(255,46,99,.6)'; c.shadowBlur=22;
    c.drawImage(IMG.plane, -pw*0.34, -ph*0.62, pw, ph);
    c.restore();
  }
  /* multiplier */
  c.textAlign='center'; c.textBaseline='middle';
  var mid=W/2, midy=H/2-24;
  if(crashed){
    c.font='700 58px Roboto, Arial, sans-serif';
    c.fillStyle='#ff3b3b'; c.fillText('FLEW AWAY!', mid, midy-46);
    c.font='900 116px Roboto, Arial, sans-serif';
    c.fillStyle='#ff3b3b'; c.fillText(this.m.toFixed(2)+'x', mid, midy+52);
  } else {
    c.font='900 124px Roboto, Arial, sans-serif';
    c.fillStyle='rgba(0,0,0,.45)'; c.fillText(this.m.toFixed(2)+'x', mid+4, midy+6);
    c.fillStyle='#ffffff'; c.fillText(this.m.toFixed(2)+'x', mid, midy);
  }
};

AVI.loop=function(){
  var self=this;
  if(current!=='avi'){ this.raf=0; return; }
  var now=performance.now();
  if(this.phase==='run'){
    var el=now-this.t0;
    this.m=Math.pow(2,el/7000);
    this.prog=1-Math.pow(0.5,el/6200);
    if(this.m>=this.crashAt){ this.m=this.crashAt; this.prog=1; this.crash(); }
    if(!this._lt||now-this._lt>110){ this._lt=now; this.paintPanels(); }
  }
  this.paint();
  this.raf=requestAnimationFrame(function(){ self.loop(); });
};

AVI.paintPanels=function(){
  var st=this.stake;
  var v1=document.getElementById('avi-v1'), v2=document.getElementById('avi-v2');
  var sv=fmt(st).replace('.00','');
  v1.textContent=sv; v2.textContent=sv;
  var l1,l2;
  if(this.phase==='run'){ l1='CASH OUT'; l2=money(st*this.m); }
  else { l1='Bet'; l2=money(st); }
  var bg = (this.phase==='run') ? '#ff7a00' : 'transparent';
  ['avi-b1','avi-b2'].forEach(function(id){
    var b=document.getElementById(id);
    b.style.background=bg;
    b.innerHTML='<div class="l1">'+l1+'</div><div class="l2">'+l2+'</div>';
  });
};

AVI.start=function(){
  if(this.phase!=='idle') return;
  if(BAL < this.stake){ toast(document.getElementById('avi-toast'),'Not enough balance',1600); return; }
  sfx('stake');
  BAL -= this.stake; store.set(); refreshBalance();
  this.phase='run'; this.t0=performance.now(); this.m=1; this.crashAt=genCrash();
  this.paintPanels();
  if(!this.raf) this.loop();
};
AVI.crash=function(){
  sfx('lose');
  this.phase='crash';
  this.paintPanels();
  var self=this;
  setTimeout(function(){ if(self.phase==='crash'){ self.phase='idle'; self.m=1; self.paintPanels(); refreshBalance(); } },2300);
};
AVI.cash=function(){
  if(this.phase!=='run') return;
  var win=this.stake*this.m;
  sfx('cash');
  BAL += win; store.set();
  this.phase='idle'; this.m=1;
  toast(document.getElementById('avi-toast'),'You won '+money(win),1700);
  this.paintPanels(); refreshBalance();
};

/* ================= CRASH ================= */
var CR={stake:20, phase:'idle', t0:0, crashAt:2, m:1, raf:0, dirty:true, ctx:null, W:1060, H:320};
var CRPLANE=new Image(); CRPLANE.src='assets/plane_avi_hi.png';
CR.ctx=setupCanvas(document.getElementById('cr-cv'),CR.W,CR.H);

CR.paint=function(){
  var c=this.ctx, W=this.W, H=this.H;
  c.clearRect(0,0,W,H);
  /* mountains */
  function ridge(seedY, amp, col){
    c.beginPath(); c.moveTo(0,H);
    var r=seedY;
    for(var x=0;x<=W;x+=40){
      r = seedY + Math.sin(x*0.011+seedY)*amp + Math.sin(x*0.031+seedY*2)*amp*0.4;
      c.lineTo(x, r);
    }
    c.lineTo(W,H); c.closePath(); c.fillStyle=col; c.fill();
  }
  ridge(H*0.52, 14, 'rgba(44,52,96,0.75)');
  ridge(H*0.72, 11, 'rgba(52,61,110,0.85)');
  /* dotted grid */
  c.strokeStyle='rgba(150,160,210,0.28)'; c.setLineDash([2,9]); c.lineWidth=2;
  for(var i=1;i<=5;i++){ var y=H*i/6; c.beginPath(); c.moveTo(18,y); c.lineTo(W-14,y); c.stroke(); }
  for(var j=1;j<=8;j++){ var x=W*j/9; c.beginPath(); c.moveTo(x,8); c.lineTo(x,H-10); c.stroke(); }
  c.setLineDash([]);
  /* axis dots */
  c.fillStyle='rgba(190,198,235,0.5)';
  for(var d=1;d<=5;d++){ c.beginPath(); c.arc(10,H*d/6,5,0,7); c.fill(); }
  for(var e=1;e<=8;e++){ c.beginPath(); c.arc(W*e/9,H-4,5,0,7); c.fill(); }

  var m=this.m, crashed=this.phase==='crash';
  var s=this.prog===undefined?0:this.prog;
  if(crashed) s=1;
  var x0=100, y0=H-52, px=x0+s*(W-240), py=y0-s*(H-150);
  var K=44, pts=[];
  for(var k=0;k<=K;k++){ var u=k/K; pts.push([x0+u*(px-x0), y0-Math.pow(u,1.7)*(y0-py)]); }
  c.beginPath(); c.moveTo(pts[0][0],pts[0][1]);
  for(var k2=1;k2<pts.length;k2++) c.lineTo(pts[k2][0],pts[k2][1]);
  c.lineWidth=6; c.strokeStyle='#ffc21a'; c.lineJoin='round';
  c.shadowColor='rgba(255,194,26,.6)'; c.shadowBlur=12; c.stroke(); c.shadowBlur=0;

  if(!crashed){
    /* plane rides the tip of the line, tilted along the curve */
    var tx=px-pts[K-1][0], ty=py-pts[K-1][1];
    if(!tx && !ty){ tx=1; ty=-0.35; }
    var ang=Math.atan2(ty,tx);
    var cw=170, ch=85;
    c.save(); c.translate(px,py); c.rotate(ang);
    c.shadowColor='rgba(255,200,60,.85)'; c.shadowBlur=20;
    c.drawImage(CRPLANE,-cw/2,-ch/2,cw,ch);
    c.restore(); c.shadowBlur=0;
  }
  if(crashed){
    /* splat */
    var rnd=mulberry(7);
    for(var b=0;b<26;b++){
      var ang=rnd()*Math.PI*2, rad=Math.pow(rnd(),0.6)*46;
      var rr2=6+rnd()*22;
      c.beginPath();
      c.arc(px+Math.cos(ang)*rad*1.5, py+Math.sin(ang)*rad*0.8, rr2, 0, 7);
      c.fillStyle = b%3===0 ? 'rgba(232,178,60,.85)' : (b%3===1? 'rgba(214,72,58,.85)':'rgba(196,54,72,.8)');
      c.fill();
    }
  }
  /* multiplier */
  c.textAlign='right'; c.textBaseline='alphabetic';
  c.font='900 104px Roboto, Arial, sans-serif';
  c.fillStyle= crashed? '#ff5b5b' : '#ffffff';
  c.shadowColor='rgba(0,0,0,.6)'; c.shadowBlur=10;
  c.fillText(m.toFixed(2)+'x', W-24, H-26); c.shadowBlur=0;
};
function mulberry(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; var t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }

CR.loop=function(){
  var self=this;
  if(current!=='crash'){ this.raf=0; return; }
  var now=performance.now();
  if(this.phase==='run'){
    var el=now-this.t0;
    this.m=Math.pow(2,el/7500);
    this.prog=1-Math.pow(0.5,el/6600);
    if(this.m>=this.crashAt){ this.m=this.crashAt; this.prog=1; this.crash(); }
    if(!this._lt||now-this._lt>110){ this._lt=now; this.paintPanels(); }
  }
  this.paint();
  this.raf=requestAnimationFrame(function(){ self.loop(); });
};

CR.paintPanels=function(){
  var s1=document.getElementById('cr-s1'), s2=document.getElementById('cr-s2');
  s1.textContent=fmt(this.stake).replace('.00',''); s2.textContent=fmt(this.stake).replace('.00','');
  var l1,l2;
  if(this.phase==='run'){ l1='CASH OUT'; l2='('+money(this.stake*this.m)+')'; }
  else { l1='PLACE A BET'; l2='(on the next round)'; }
  ['cr-b1','cr-b2'].forEach(function(id){
    document.getElementById(id).innerHTML='<div class="l1">'+l1+'</div><div class="l2">'+l2+'</div>';
  });
};
CR.start=function(){
  if(this.phase!=='idle') return;
  if(BAL<this.stake){ toast(document.getElementById('cr-toast'),'Not enough balance',1600); return; }
  sfx('stake');
  BAL-=this.stake; store.set(); refreshBalance();
  this.phase='run'; this.t0=performance.now(); this.m=1; this.crashAt=genCrash();
  this.paintPanels();
  if(!this.raf) this.loop();
};
CR.crash=function(){
  sfx('lose');
  this.phase='crash'; this.paintPanels();
  var self=this;
  setTimeout(function(){ if(self.phase==='crash'){ self.phase='idle'; self.m=1; self.paintPanels(); refreshBalance(); } },2400);
};
CR.cash=function(){
  if(this.phase!=='run') return;
  var win=this.stake*this.m;
  sfx('cash');
  BAL+=win; store.set();
  this.phase='idle'; this.m=1;
  toast(document.getElementById('cr-toast'),'You won '+money(win),1700);
  this.paintPanels(); refreshBalance();
};

/* ================= APPLE OF FORTUNE (screenshot based) ================= */

var SFX={click:new Audio('sfx/click.mp3'),blocks:new Audio('sfx/blocks.mp3'),
  stake:new Audio('sfx/stake.mp3'),flip:new Audio('sfx/flip.mp3'),good:new Audio('sfx/good.mp3'),
  bad:new Audio('sfx/bad.mp3'),shift:new Audio('sfx/shift.mp3'),cash:new Audio('sfx/cash.mp3'),lose:new Audio('sfx/lose.mp3')};
SFX.stake.volume=0.55; SFX.flip.volume=0.4; SFX.good.volume=0.5; SFX.bad.volume=0.55;
SFX.shift.volume=0.35; SFX.cash.volume=0.7; SFX.lose.volume=0.6;
function sfx(k){ try{ var a=SFX[k]; if(!a) return; a.currentTime=0; var pr=a.play(); if(pr&&pr.catch) pr.catch(function(){}); }catch(e){} }
function sfxBg(on){ return; }  /* background music is off: no bg audio element exists */

var AOF={stake:100, phase:'idle', level:0, board:[], busy:false, timers:[], lastMult:0};
/* whole board on one screen: 10 rows between the title and the bottom panel,
   columns kept clear of the multiplier column on the left */
var ACOLS=[325,475,625,775,925];
var AROWN=10;
var AROWS=[]; for(var _i=0;_i<AROWN;_i++) AROWS[_i]=300+(AROWN-1-_i)*140;
var AMULT=[1.23,1.54,1.93,2.41,4.02,6.71,11.18,27.97,69.93,349.68];
var ACORES=[1,1,1,1,2,2,2,3,3,4];
var ACELL=136;

var aofFieldEl=document.getElementById('aof-field');
var aofGridEl=document.getElementById('aof-grid');
var aofPillsEl=document.getElementById('aof-pills');
var aofBalEl=document.getElementById('aof-pill');
var aofStakeN=document.getElementById('aof-stake-n');
var aofMsgEl=document.getElementById('aof-msg');
var aofBtnEl=document.getElementById('aof-btn');

var aofZones=[], aofRev=[], aofTokEl=[], aofPillImg=[], aofPillTxt=[];
for(var ar=0;ar<AROWN;ar++){
  aofZones[ar]=[]; aofRev[ar]=[]; aofTokEl[ar]=[];
  for(var ac=0;ac<5;ac++){
    var z=document.createElement('div');
    z.className='aof-cell';
    z.style.left=(ACOLS[ac]-ACELL/2)+'px';
    z.style.top=(AROWS[ar]-ACELL/2)+'px';
    var tk=document.createElement('img');
    tk.className='aof-tok'; tk.src='assets2/cell_default.webp';
    var rv=document.createElement('img');
    rv.className='aof-rev'; rv.style.display='none';
    z.appendChild(tk); z.appendChild(rv);
    (function(rr,cc){ z.addEventListener('pointerdown',function(e){e.preventDefault();AOF.pick(rr,cc);},{passive:false}); })(ar,ac);
    aofGridEl.appendChild(z);
    aofZones[ar][ac]=z; aofRev[ar][ac]=rv; aofTokEl[ar][ac]=tk;
  }
}
for(var pr=0;pr<AROWN;pr++){
  var pi=document.createElement('div');
  pi.className='aof-pillbg';
  pi.style.top=(AROWS[pr]-32)+'px';
  aofPillsEl.appendChild(pi); aofPillImg[pr]=pi;
  var pt=document.createElement('div');
  pt.className='aof-pilltxt'; pt.style.top=(AROWS[pr]-32)+'px';
  pt.textContent=AMULT[pr].toFixed(2)+'x';
  aofPillsEl.appendChild(pt); aofPillTxt[pr]=pt;
}

AOF.clearTimers=function(){ this.timers.forEach(clearTimeout); this.timers=[]; };
AOF.later=function(fn,ms){ this.timers.push(setTimeout(fn,ms)); };

AOF.clearBoard=function(){
  for(var r=0;r<AROWN;r++) for(var c=0;c<5;c++){
    aofRev[r][c].style.display='none';
    aofRev[r][c].removeAttribute('src');
    aofTokEl[r][c].src='assets2/cell_default.webp';
    aofTokEl[r][c].style.display='block';
    aofZones[r][c].style.opacity='1';
    aofZones[r][c].removeAttribute('data-done');
  }
  aofFieldEl.style.transition='none';
  aofFieldEl.style.transform='translateY(0px)';
  void aofFieldEl.offsetHeight;
  aofFieldEl.style.transition='transform .4s linear';
};

AOF.deal=function(){
  this.board=[];
  for(var r=0;r<AROWN;r++){
    var row=[true,true,true,true,true], idx=[0,1,2,3,4];
    for(var i=idx.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=idx[i]; idx[i]=idx[j]; idx[j]=t; }
    for(var k=0;k<ACORES[r];k++) row[idx[k]]=false;
    this.board.push(row);
  }
};

AOF.mult=function(){ return this.level>0 ? AMULT[Math.min(this.level,AROWN)-1] : 0; };
AOF.win=function(){ return Math.round(this.stake*this.mult()*100)/100; };

var CURB='<img class="cur" src="assets2/cur.png" style="width:52px;height:34px;margin-left:10px;vertical-align:-4px">';
var CURS='<img class="cur" src="assets2/cur.png" style="width:30px;height:19px;margin:0 9px;position:relative;top:4px">';
AOF.paint=function(){
  aofBalEl.innerHTML='<span>'+ri(shownBal==null?BAL:shownBal)+'</span>'+CURB;
  var activeRow=(this.phase==='over')?-1:this.level;
  for(var rr=0;rr<AROWN;rr++) for(var cc2=0;cc2<5;cc2++){
    if(aofRev[rr][cc2].style.display!=='none') continue;
    /* unrevealed rows are plain wooden discs; the token only shows on the
       active row; passed rows are the same wood dimmed by the alpha pass below */
    var want = (rr===activeRow) ? 'assets2/cell_active.webp' : 'assets2/cell_default.webp';
    if(aofTokEl[rr][cc2].getAttribute('src')!==want) aofTokEl[rr][cc2].src=want;
  }
  var showCoef=(this.phase==='run' && this.level>0);
  for(var i=0;i<AROWN;i++){
    var act=(i===activeRow);
    if(aofPillImg[i].classList) aofPillImg[i].classList.toggle('on',!!act);
    aofPillTxt[i].textContent='x '+AMULT[i];
    aofPillTxt[i].style.visibility='visible';
  }
  // cell alpha: passed rows .5, rows from level+3 up fade 1-0.1*row, others 1
  for(var r2=0;r2<AROWN;r2++){
    /* with the whole board on screen the far rows must stay readable, so the
       distance fade is gentler than the old scrolling version (floor ~0.6) */
    var al = (this.phase==='run' && r2<this.level) ? 0.5
           : (r2>=this.level+3) ? Math.max(0.6, 1-0.045*r2) : 1;
    for(var c3=0;c3<5;c3++) aofZones[r2][c3].style.opacity=String(al);
  }
  if(this.phase==='run'||this.phase==='over'){
    aofStakeN.textContent=fx(this.win());
    if(this.phase==='run' && this.level===0){
      aofMsgEl.textContent='Choose a cell!';
      aofBtnEl.innerHTML='TAKE<small>'+fx(0)+'<img class="cur" src="assets2/cur.png" style="width:22px;height:14px;margin-left:6px;vertical-align:-1px"></small>';
    } else {
      aofMsgEl.innerHTML='x'+this.mult().toFixed(2)+' · win '+fx(this.win())+CURS;
      aofBtnEl.innerHTML='TAKE<small>'+fx(this.win())+'<img class="cur" src="assets2/cur.png" style="width:22px;height:14px;margin-left:6px;vertical-align:-1px"></small>';
    }
  } else {
    aofStakeN.textContent=fx(this.stake);
    aofMsgEl.innerHTML='min 10'+CURS+' - max 66951.1'+CURS;
    aofBtnEl.innerHTML='STAKE';
  }
};

AOF.start=function(){
  if(this.phase!=='idle') return;
  // background music removed (user request)
  if(BAL<this.stake){ toast(document.getElementById('aof-toast'),'Not enough balance',1600); return; }
  sfx('stake');
  BAL-=this.stake; store.set(); refreshBalance();
  this.phase='run'; this.level=0; this.busy=false;
  this.deal(); this.clearBoard(); this.paint();
};

/* token flip: the token turns over and reveals what is underneath */
AOF.flip=function(tk,rv,src,after){
  tk.style.transition='transform 120ms ease-in';
  tk.style.transform='rotateY(90deg)';
  this.later(function(){
    tk.style.display='none';
    tk.style.transition='none';
    tk.style.transform='none';
    rv.src=src;
    rv.style.display='block';
    rv.style.transition='none';
    rv.style.transform='rotateY(-90deg)';
    void rv.offsetWidth;
    rv.style.transition='transform 140ms ease-out';
    rv.style.transform='rotateY(0deg)';
    if(after) after();
  },120);
};
AOF.pick=function(r,c){
  if(this.phase!=='run'||this.busy) return;
  if(r!==this.level) return;
  this.busy=true;
  var self=this, tk=aofTokEl[r][c], rv=aofRev[r][c];
  var good=this.board[r][c];
  tk.src='assets2/cell_active.webp';
  sfx('click');
  this.later(function(){
    sfx('flip');
    self.flip(tk, rv, good?'assets2/cell_win.webp':'assets2/cell_lose.webp', function(){ sfx(good?'good':'bad'); });
    self.later(function(){  /* row shift starts as the reveal lands (150ms focus + 120ms flip) */
      if(good){
        self.level++;
        sfx('shift');
        /* all ten rows stay on screen, so the board no longer scrolls */
        if(self.level>=AROWN){ self.paint(); self.later(function(){ self.cash(); },430); }
        else { self.busy=false; self.paint(); }
      } else { self.lose(); }
    },120);
  },150);
};

AOF.revealAll=function(){
  var self=this;
  for(var r=0;r<AROWN;r++) for(var c=0;c<5;c++) if(aofRev[r][c].style.display==='none'){
    (function(rr,cc,k){
      self.later(function(){
        self.flip(aofTokEl[rr][cc], aofRev[rr][cc], self.board[rr][cc]?'assets2/cell_win.webp':'assets2/cell_lose.webp');
      }, k*22);
    })(r,c,(r*5+c));
  }
  sfx('blocks');
};
AOF.lose=function(){
  var self=this;
  sfx('lose');
  this.phase='over'; this.paint();
  this.later(function(){
    toast(document.getElementById('aof-toast'),'Better luck next time',1400);
  },700);
  // game code: processEndGame -> openAfterGame waits 450ms, then reveals every cell at once
  this.later(function(){ self.revealAll(); },450);
  // then 300ms (processEndGame) + 250ms (clearGame) before the field clears
  this.later(function(){
    self.phase='idle'; self.level=0; self.busy=false;
    self.clearBoard(); self.paint(); refreshBalance();
  },1000);
};

AOF.winScreen=function(win,mult){
  var el=document.getElementById('aof-win'), amt=document.getElementById('aof-win-amt'),
      sub=document.getElementById('aof-win-sub');
  sub.textContent='x'+mult.toFixed(2)+'  ·  stake '+fx(this.stake);
  /* the amount shown is exactly what the balance just gained: no count-up, so no
     frame can ever display a number that is not the payout */
  amt.innerHTML=fx(win)+'<img src="assets2/cur.png" alt="">';
  el.classList.add('on');
  sfx('cash');
};
AOF.closeWin=function(){
  if(this.winClosed) return;
  this.winClosed=true;
  var self=this, el=document.getElementById('aof-win');
  el.classList.remove('on');
  this.later(function(){
    self.phase='idle'; self.level=0; self.busy=false;
    self.clearBoard(); self.paint(); refreshBalance();
  },260);
};
AOF.cash=function(){
  if(this.phase!=='run') return;
  var win=this.win(), mult=this.mult(), self=this;
  /* nothing won yet: taking is the same as losing the stake (real game pays 0 here) */
  if(win<=0){ this.lose(); return; }
  BAL+=win; store.set(); refreshBalance();
  this.phase='over'; this.busy=true; this.winClosed=false; this.paint();
  // game code: processEndGame -> 150ms -> openAfterGame -> 450ms -> reveal all, then the win screen
  this.later(function(){ self.revealAll(); },600);
  this.later(function(){ self.winScreen(win, mult); },980);
  this.later(function(){ self.closeWin(); },5400);
};

AOF.setStake=function(v){
  if(this.phase!=='idle') return;
  v=Math.max(10, Math.min(v, 66951.1));
  this.stake=Math.round(v*100)/100;
  this.paint();
};

/* ================= wiring ================= */
['avi','crash','aof'].forEach(function(g){
  /* loading screen between the lobby and a game */
  var LD={t:0};
  function openGame(g){
    var src=document.querySelector('#tile-'+g+' img');
    document.getElementById('ld-img').src=src?src.src:'';
    var ld=document.getElementById('loader');
    var bar=document.querySelector('#ld-bar i');
    clearTimeout(LD.t);
    bar.style.transition='none'; bar.style.width='0%';
    ld.classList.add('on'); ld.style.opacity='1';
    requestAnimationFrame(function(){ requestAnimationFrame(function(){
      bar.style.transition='width 900ms cubic-bezier(.2,.7,.2,1)'; bar.style.width='100%';
    }); });
    LD.t=setTimeout(function(){
      if(g==='aof') sfxBg(true);
      show(g);
      ld.style.opacity='0';
      setTimeout(function(){ ld.classList.remove('on'); }, 260);
    }, 1000);
  }
  tap(document.getElementById('tile-'+g), function(){ openGame(g); });
});
tap(document.getElementById('avi-back'), function(){ show('launcher'); });
tap(document.getElementById('cr-back'), function(){ show('launcher'); });
tap(document.getElementById('aof-back'), function(){ sfxBg(false); show('launcher'); });
tap(document.getElementById('aof-add'), function(){ BAL+=10000; store.set(); refreshBalance(); toast(document.getElementById('aof-toast'),'+10,000',1200); });

/* aviator */
tap(document.getElementById('avi-b1'), function(){ AVI.phase==='run'?AVI.cash():AVI.start(); });
tap(document.getElementById('avi-b2'), function(){ AVI.phase==='run'?AVI.cash():AVI.start(); });
tap(document.getElementById('avi-v1'), function(){});
(function(){
  /* invisible tap zones over the baked -/+ and chips of both aviator panels */
  var panels=[790,1178];
  panels.forEach(function(y0){
    var minus=document.createElement('div'), plus=document.createElement('div');
    minus.className='abs tap'; minus.style.cssText='left:40px;top:'+(y0+130)+'px;width:100px;height:74px';
    plus.className='abs tap';  plus.style.cssText='left:350px;top:'+(y0+130)+'px;width:100px;height:74px';
    document.getElementById('g-avi').appendChild(minus); document.getElementById('g-avi').appendChild(plus);
    tap(minus, function(){ AVI.stake=Math.max(0.5, Math.round((AVI.stake-0.5)*100)/100); AVI.paintPanels(); });
    tap(plus,  function(){ AVI.stake=Math.min(10000, Math.round((AVI.stake+0.5)*100)/100); AVI.paintPanels(); });
    var chips=[6,15,30,150];
    for(var ry=0;ry<2;ry++) for(var cx=0;cx<2;cx++){
      var z=document.createElement('div');
      z.className='abs tap';
      z.style.cssText='left:'+(27+cx*203)+'px;top:'+(y0+205+ry*55)+'px;width:195px;height:50px';
      document.getElementById('g-avi').appendChild(z);
      (function(v){ tap(z, function(){ AVI.stake=v; AVI.paintPanels(); }); })(chips[ry*2+cx]);
    }
  });
})();

/* crash */
tap(document.getElementById('cr-b1'), function(){ CR.phase==='run'?CR.cash():CR.start(); });
tap(document.getElementById('cr-b2'), function(){ CR.phase==='run'?CR.cash():CR.start(); });
(function(){
  var panels=[580,885], vals=[10,50,100,400,1000,5000];
  panels.forEach(function(y0){
    for(var ry=0;ry<2;ry++) for(var cx=0;cx<3;cx++){
      var z=document.createElement('div');
      z.className='abs tap';
      z.style.cssText='left:'+(44+cx*178)+'px;top:'+(y0+85+ry*55)+'px;width:160px;height:48px';
      document.getElementById('g-crash').appendChild(z);
      (function(v){ tap(z, function(){ CR.stake=v; CR.paintPanels(); }); })(vals[ry*3+cx]);
    }
  });
})();

/* aof */
tap(document.getElementById('aof-btn'), function(){ sfx('click'); AOF.phase==='run'?AOF.cash():AOF.start(); });
tap(document.getElementById('aof-win-ok'), function(){ sfx('click'); AOF.closeWin(); });
tap(document.getElementById('aof-win'), function(){ AOF.closeWin(); });
(function(){
  var inp=document.getElementById('aof-stake-in');
  if(!inp) return;
  inp.addEventListener('pointerdown', function(){ inp.removeAttribute('readonly'); });
  inp.addEventListener('focus', function(){ inp.value=''; setTimeout(function(){ try{inp.select();}catch(e){} },0); });
  inp.addEventListener('input', function(){
    var v=inp.value.replace(/[^0-9.]/g,'');
    if(v!==inp.value) inp.value=v;
    aofStakeN.textContent = v===''?'0':v;
  });
  inp.addEventListener('blur', function(){
    var n=parseFloat(inp.value);
    inp.value='';
    inp.setAttribute('readonly','readonly');
    if(isFinite(n)) AOF.setStake(n);
    AOF.paint();
  });
  inp.addEventListener('keydown', function(e){ if(e.key==='Enter'){ e.preventDefault(); inp.blur(); } });
})();
Array.prototype.forEach.call(document.querySelectorAll('.aof-ctl'), function(el){
  tap(el, function(){
    sfx('click');
    var act=el.getAttribute('data-act');
    if(act==='min') AOF.setStake(10);
    if(act==='x2')  AOF.setStake(AOF.stake*2);
    if(act==='h2')  AOF.setStake(AOF.stake/2);
    if(act==='max') AOF.setStake(Math.max(10, BAL));
  });
});

/* boot */
store.get();
AVI.paintPanels(); CR.paintPanels(); AOF.paint();
refreshBalance();

/* expose a tiny hook for automated screenshots / tests */
window.XG={show:show, avi:AVI, cr:CR, aof:AOF, bal:function(){return BAL;}};
})();
