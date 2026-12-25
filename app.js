/* 小狗撲克復盤：單頁應用。路由 #/（首頁）、#/d=all、#/d=2026-11-26,2026-11-25、再加 &h=手號 打開單手視窗。
   單手視窗本身在 dialog.js（由 make_report 的視窗程式抽出，外觀與功能不動）。 */
(function(){
'use strict';
var BBV=0.05;
var POSN={UTG:'強抓位',UTG1:'EP',MP:'EP2',HJ:'MP',CO:'CO',BTN:'BTN',SB:'SB',BB:'BB'};
var POSORD=['UTG','UTG1','MP','HJ','CO','BTN','SB','BB'];
var SEATS=['UTG','UTG1','BB','MP','SB','HJ','BTN','CO'];
var SY={s:'♠',h:'♥',d:'♦',c:'♣'};
var RKS='AKQJT98765432';
var PTN={limp:'沒人加注',srp:'單一加注','3b':'3B','4b':'4B 以上'};
function $(i){return document.getElementById(i)}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function any(o){for(var k in o)return true;return false}
var app=$('app'),jump=$('jump');

var DATA=null,HANDS=[],DAYS=[],byNo={},dayBy={};
var TPL={},dayLoad={},TBL=null,R={view:'home',dstr:'all',d:[],h:null},curKey='';
var F={big:0,res:'',err:0,sd:0,wp:0,pos:{},pt:{},np:{},cards:[],cm:'exact',sort:'no',dir:1,more:0,cp:0};
var RES=[],seatSel=null,infoOpen=false;

function jget(u){return fetch(u).then(function(r){if(!r.ok)throw new Error(u+' '+r.status);return r.json()})}
function tget(u){return fetch(u).then(function(r){if(!r.ok)throw new Error(u+' '+r.status);return r.text()})}

/* ---------- 路由 ---------- */
function parse(){
  var h=location.hash||'',m,o={view:'home',d:null,h:null};
  if(m=/^#h(\d+)$/.exec(h)){o.view='resolve';o.h=m[1];return o}
  if(h.indexOf('#/')!==0)return o;
  if(h.indexOf('#/coach')===0){o.view='coach';return o}
  var q={};h.slice(2).split('&').forEach(function(kv){var i=kv.indexOf('=');if(i>0)q[kv.slice(0,i)]=decodeURIComponent(kv.slice(i+1))});
  if(q.h&&!q.d){o.view='resolve';o.h=q.h;return o}
  if(q.d){o.view='search';o.d=q.d}
  o.h=q.h||null;return o}
function hashFor(dstr,h){return '#/d='+dstr+(h?'&h='+h:'')}
function dstrOf(ids){ids=ids.slice().sort();return ids.length===DAYS.length?'all':ids.join(',')}
function idsOf(dstr){if(dstr==='all')return DAYS.map(function(d){return d.id});
  var a=dstr.split(',').filter(function(x){return dayBy[x]});return a.length?a.sort():DAYS.map(function(d){return d.id})}
function base(){return location.pathname+location.search}

var PPH=window.PPH={
  order:function(){return RES.map(function(h){return String(h.n)})},
  all:function(no){var h=byNo[no],s=h?h.s:null;var a=HANDS.filter(function(x){return !s||x.s===s}).map(function(x){return String(x.n)});return a.length?a:[String(no)]},
  tpl:function(no){return TPL[no]||null},
  ensure:function(no,cb){var h=byNo[no];if(!h)return;loadDay(h.s).then(function(){if(TPL[no])cb()},function(){toastErr()})},
  url:function(no){return base()+hashFor(R.dstr,no)},
  shareUrl:function(no){var h=byNo[no];return location.origin+location.pathname+hashFor(h?h.s:R.dstr,no)},
  curH:function(){return parse().h}
};
function toastErr(){alert('載入這一天的牌譜失敗，請檢查網路後再試。')}

function loadDay(id){
  if(dayLoad[id])return dayLoad[id];
  dayLoad[id]=tget('days/'+id+'.html').then(function(t){
    var doc=new DOMParser().parseFromString(t,'text/html');
    [].forEach.call(doc.querySelectorAll('template[data-no]'),function(x){TPL[x.dataset.no]=x})
  },function(e){delete dayLoad[id];throw e});
  return dayLoad[id]}

function loadData(){
  if(DATA)return Promise.resolve();
  return jget('hands.json').then(function(d){
    DATA=d;HANDS=d.hands;DAYS=d.days.slice().sort(function(a,b){return a.id<b.id?1:-1});
    HANDS.forEach(function(h){byNo[h.n]=h});DAYS.forEach(function(x){dayBy[x.id]=x})})}
function loadTbl(){return TBL?Promise.resolve():jget('tbl.json').then(function(d){TBL=d})}

/* ---------- 共用小零件 ---------- */
function cardsHTML(c){var o='';for(var i=0;i+1<c.length;i+=2)o+='<span class="cd '+c[i+1]+'">'+c[i]+SY[c[i+1]]+'</span>';return o}
function usd(x,sign){var s=Math.abs(x).toFixed(2);return(sign===false?'':x>0?'+':x<0?'−':'')+'$'+s}
function netSpan(bb){var x=bb*BBV;return'<span class="'+(x>0?'win':x<0?'lose':'')+'">'+usd(x)+'</span>'}
function f1(x){return(x>=0?'+':'−')+Math.abs(x).toFixed(1)}
function cls(x){return x>0?'p':x<0?'m':''}
function sel(){return R.d}

/* 2026-12-05：日期變多之後，最近 RECENT 場直接列，更早的照月份收起來 */
var RECENT=7,olderOpen=false;
function monthGroups(list){var g=[],by={};list.forEach(function(d){var k=d.id.slice(0,7);if(!by[k]){by[k]={k:k,name:k.slice(0,4)+' 年 '+(+k.slice(5,7))+' 月',days:[]};g.push(by[k])}by[k].days.push(d)});return g}
/* ---------- 首頁 ---------- */
function renderHome(){
  document.title='小狗撲克復盤';jump.innerHTML='';$('back').hidden=true;
  var tot=DAYS.reduce(function(a,d){return{h:a.h+d.hands,n:a.n+d.net}},{h:0,n:0});
  function card(d){
    var errs=d.big+d.small;
    return'<div class="dcard" data-id="'+d.id+'"><a class="dmain" href="'+hashFor(d.id)+'"><div class="dt1"><b>'+esc(d.label)+'</b><span class="dnet '+cls(d.net)+'">'+usd(d.net)+'</span></div>'+
      '<div class="dt2">'+d.hands+' 手・WPT 明顯錯 '+d.lacking+'・求解器抓到 '+errs+' 個錯</div></a>'+
      '<label class="ck" title="勾選後可一次看多天"><input type="checkbox" data-ck="'+d.id+'" aria-label="選取 '+esc(d.label)+'"></label></div>'}
  var cards=DAYS.slice(0,RECENT).map(card).join('');
  var older=monthGroups(DAYS.slice(RECENT)).map(function(m){
    var n=m.days.reduce(function(a,d){return a+d.net},0),h=m.days.reduce(function(a,d){return a+d.hands},0);
    return'<details class="fold mgrp"><summary><span class="mg1">'+m.name+'</span><span class="mg2">'+m.days.length+' 場・'+h+' 手</span><span class="dnet '+cls(n)+'">'+usd(n)+'</span></summary>'+
      '<div class="mgbody"><a class="btn ghost sm" href="'+hashFor(dstrOf(DAYS.filter(function(d){return d.id.slice(0,7)===m.k}).map(function(d){return d.id})))+'">看整個月 →</a><div class="dlist">'+m.days.map(card).join('')+'</div></div></details>'}).join('');
  if(older)cards+='</div><h3 class="mgh">更早的場次</h3><div class="mlist">'+older;
  app.innerHTML='<h1>小狗撲克復盤</h1><p class="mute" style="margin:0">WPT Global 現金桌實戰，每一手都用求解器對照。先選要覆盤哪一天。</p>'+
    '<a class="coachbtn" href="#/coach"><b>教練</b><span>你的數據 vs 求解器、漏洞、有沒有進步</span><i>→</i></a>'+
    '<section><h2>選日期</h2><p class="mute sm">點一天直接進去；想一次看好幾天，勾右邊的框，再按下面的按鈕。</p><button type="button" class="btn ghost sm" id="ckall">全選（含更早的場次）</button><div class="dlist">'+cards+'</div></section>'+
    '<a class="btn" href="'+hashFor('all')+'">看全部日期（'+DAYS.length+' 天・'+tot.h+' 手）</a>'+
    '<div class="pickbar" id="pickbar" hidden><a class="btn" id="pickgo" href="#">看選的日期</a><button type="button" class="btn ghost" id="evgo">看線圖</button></div>'+
    '<p class="mute sm">求解器對手範圍是估的，三人底池與 3bet 底池只看方向。對手暱稱一律換成代號。手牌紀錄與求解僅供學習。</p>';
  PPH.conv(app)}
function updatePick(){
  var ids=[].map.call(app.querySelectorAll('input[data-ck]:checked'),function(i){return i.dataset.ck});
  [].forEach.call(app.querySelectorAll('.dcard'),function(c){c.classList.toggle('on',ids.indexOf(c.dataset.id)>=0)});
  var all=app.querySelectorAll('input[data-ck]'),ca=$('ckall');if(ca)ca.textContent=(all.length&&ids.length===all.length)?'取消全選':'全選（含更早的場次）';
  var pb=$('pickbar');if(!pb)return;pb.hidden=!ids.length;
  if(ids.length){var g=$('pickgo');g.href=hashFor(dstrOf(ids));g.textContent='看選的 '+ids.length+' 天 →'}}

/* ---------- 教練總評 ---------- */
function coachBody(text){
  var lines=String(text).split('\n'),out=[],ol=false;
  function inl(s){return esc(s).replace(/#(\d{1,4})\b/g,function(m,n){return byNo[n]?'<a href="'+PPH.url(n)+'" data-h="'+n+'">#'+n+'</a>':m})}
  lines.slice(1).forEach(function(l){l=l.replace(/\s+$/,'');
    var m=/^\d+\.\s+(.*)$/.exec(l);
    if(m){if(!ol){out.push('<ol>');ol=true}out.push('<li>'+inl(m[1])+'</li>');return}
    if(ol){out.push('</ol>');ol=false}
    if(!l.trim())return;
    if(l.indexOf('## ')===0){out.push('<h4>'+inl(l.slice(3))+'</h4>');return}
    out.push('<p>'+inl(l)+'</p>')});
  if(ol)out.push('</ol>');return out.join('')}
function coachHTML(ids){
  var days=DAYS.filter(function(d){return ids.indexOf(d.id)>=0});
  return days.map(function(d,i){
    var open=days.length===1||i===0;
    var head=d.coach?String(d.coach).split('\n')[0]:'這天還沒有教練總評。';
    return'<details class="coach"'+(open?' open':'')+'><summary><span class="cd1">'+esc(d.label)+'</span><span class="cn '+cls(d.net)+'">'+usd(d.net)+'</span><span class="ch">'+inl2(head)+'</span></summary>'+
      (d.coach?'<div class="cbody">'+coachBody(d.coach)+'<div class="cat">更新：'+esc(d.coach_at||'')+'　（數字來自牌譜與求解資料庫）</div></div>':'')+'</details>'}).join('')}
function inl2(s){return esc(s)}

/* ---------- 牌桌（八個位置） ---------- */
function tRows(k){var ids=sel();return TBL.hands.filter(function(h){return ids.indexOf(h.s)>=0&&(k==null||h.pos===k)})}
function agg(rows){var a={n:0,net:0,v:0,p:0,o3:0,b3:0,lk:0,cl:0,sv:0,loss:0};rows.forEach(function(h){a.n++;a.net+=h.net;a.v+=h.v;a.p+=h.p;a.o3+=h.o3;a.b3+=h.b3;a.lk+=h.lk;a.cl+=h.cl;if(h.sv){a.sv++;a.loss+=h.ls}});return a}
function pct(a,b){return b?Math.round(100*a/b):null}
function tableHTML(){
  var seats=SEATS.map(function(k,i){return'<button type="button" class="ps s'+i+'" id="seat'+i+'" data-seat="'+k+'" aria-expanded="false"></button>'}).join('');
  return'<details class="fold tb" id="tbdet"'+(tbOpen()?' open':'')+'><summary>牌桌：你在每個位置的表現</summary>'+
    '<p class="mute sm noconv" style="margin:8px 0 0">跟著上面選的日期變。點座位看詳細。數字是你自己在該位置的數據，BB＝牌桌上的大盲 0.05 美元（跟牌桌顯示一樣）；上方「真BB」＝真實大盲 0.22 美元（前注＋盲注＋straddle 合計 ÷ 1.5），拿來跟一般桌比贏率。</p>'+
    '<div class="mute" id="tsum" style="margin:8px 0 0"></div><div class="ptb"><div class="pfelt" id="pfelt"></div>'+seats+'</div><div class="tdetail" id="tdetail" hidden></div></details>'}
function tbOpen(){try{return localStorage.getItem('pp_tb')!=='0'}catch(_){return true}}
function drawTable(){
  if(!TBL||!$('tsum'))return;
  var tot=agg(tRows(null));
  $('tsum').innerHTML='合計 '+tot.n+' 手　<b class="'+cls(tot.net)+'">'+f1(tot.net/BBV)+' BB</b>（'+usd(tot.net)+'）　8 人桌有抓位';
  SEATS.forEach(function(k,i){var a=agg(tRows(k)),bb=a.net/BBV,el=$('seat'+i);
    el.className='ps s'+i+(a.n?(bb>=0?' win':' lose'):' none');
    el.setAttribute('aria-expanded',seatSel===k?'true':'false');
    el.setAttribute('aria-label',POSN[k]+'，'+a.n+'手，VPIP '+pct(a.v,a.n)+'，PFR '+pct(a.p,a.n)+'，'+f1(bb)+' BB');
    el.innerHTML='<div class="nm"><span>'+POSN[k]+(k==='BTN'?'<span class="dealer">D</span>':'')+'</span><small>'+a.n+'手</small></div>'+
      (a.n?'<div class="bb '+cls(bb)+'">'+f1(bb)+'<i>BB</i></div><div class="st"><div><em>VPIP</em>'+pct(a.v,a.n)+'%</div><div><em>PFR</em>'+pct(a.p,a.n)+'%</div></div>':'<div class="bb">—</div><div class="st"><div><em>這幾天沒有手</em></div></div>')});
  var d=$('tdetail');
  if(!seatSel){d.hidden=true;return}
  var a=agg(tRows(seatSel)),bb=a.net/BBV;d.hidden=false;
  var h='<div class="tcard"><h3>'+POSN[seatSel]+'<small class="mute">'+a.n+' 手</small></h3>';
  if(!a.n){d.innerHTML=h+'<p class="mute">選的日子沒有在這個位置打的牌。</p></div>';return}
  function cell(t,v){return'<div class="dcell"><span>'+t+'</span>'+v+'</div>'}
  h+='<div class="dgrid">'+cell('輸贏（BB）','<b class="'+cls(bb)+'">'+f1(bb)+' BB</b>')+cell('輸贏（美元）','<b class="'+cls(a.net)+'">'+usd(a.net)+'</b>')+
   cell('bb/100（每百手贏幾個大盲）','<b class="'+cls(bb)+'">'+f1(bb/a.n*100)+' BB</b><small>每 100 手（切「真BB」會換算）</small>')+
   cell('VPIP（主動入池）','<b>'+pct(a.v,a.n)+'%</b><small>'+a.v+' / '+a.n+' 手</small>')+
   cell('PFR（翻前加注）','<b>'+pct(a.p,a.n)+'%</b><small>'+a.p+' / '+a.n+' 手</small>')+
   cell('3bet%','<b>'+(a.o3?pct(a.b3,a.o3)+'%':'—')+'</b><small>'+(a.o3?a.b3+' / '+a.o3+' 次有機會':'這位置沒有機會')+'</small>')+
   cell('WPT「明顯錯」','<b>'+a.lk+' 個</b><small>每百手 '+(a.lk/a.n*100).toFixed(1)+'</small>')+
   cell('WPT「邊緣」','<b>'+a.cl+' 個</b>')+
   cell('求解少賺','<b>'+(a.sv?'$'+a.loss.toFixed(2):'—')+'</b><small>'+(a.sv?'已求解 '+a.sv+' 手（兩人底池）':'這位置沒有求解資料')+'</small>')+'</div>'+
   '<button class="btn ghost" type="button" data-act="seatfilter">只看這個位置的手牌 ↓</button>'+
   '<p class="mute sm">VPIP：主動投錢入池的比例（抓位強制 $0.10、大盲沒人加注時過牌不算）。</p></div>';
  d.innerHTML=h}

/* ---------- 篩選與清單 ---------- */
function cardMatch(c){
  var s=F.cards;if(!s.length)return true;
  var a=[c[0],c[1]],b=[c[2],c[3]],suited=c[1]===c[3];
  var x=s[0],y=s[1];
  if(!y){
    if(F.cm==='exact')return(a[0]===x.r&&a[1]===x.s)||(b[0]===x.r&&b[1]===x.s);
    var has=a[0]===x.r||b[0]===x.r;if(!has)return false;
    return F.cm==='any'?true:F.cm==='suited'?suited:!suited}
  if(F.cm==='exact'){
    var m1=a[0]===x.r&&a[1]===x.s&&b[0]===y.r&&b[1]===y.s,m2=a[0]===y.r&&a[1]===y.s&&b[0]===x.r&&b[1]===x.s;return m1||m2}
  var rk=[a[0],b[0]].sort().join(''),want=[x.r,y.r].sort().join('');
  if(rk!==want)return false;
  return F.cm==='any'?true:F.cm==='suited'?suited:!suited}
function match(h){
  if(sel().indexOf(h.s)<0)return false;
  if(F.big&&h.pot/(h.k||1)<100)return false;
  if(F.res==='w'&&!(h.nb>0))return false;if(F.res==='l'&&!(h.nb<0))return false;
  if(F.err&&!(h.lv==='big'||h.lv==='small'))return false;
  if(F.sd&&!h.sd)return false;if(F.wp&&!h.wp)return false;
  if(any(F.pos)&&!F.pos[h.p])return false;
  if(any(F.pt)&&!F.pt[h.pt])return false;
  if(any(F.np)&&!F.np[h.np>=3?3:h.np])return false;
  return cardMatch(h.c)}
function compute(){
  var k={no:'n',pot:'pot',net:'nb'}[F.sort];
  RES=HANDS.filter(match);
  RES.sort(function(a,b){var d=(a[k]-b[k])*F.dir;return d||(a.n-b.n)})}
function rowHTML(h){
  var dl=dayBy[h.s]?dayBy[h.s].label:'';
  return'<a class="hr" href="'+base()+hashFor(R.dstr,h.n)+'" data-h="'+h.n+'"'+(h.k?' data-k="'+h.k+'"':'')+'><span class="no">#'+h.n+'</span><span class="dt">'+esc(dl)+'</span>'+
    '<span class="who"><span class="ps1">'+POSN[h.p]+'</span>'+cardsHTML(h.c)+'</span>'+
    '<span class="sub">'+(h.f?'<span class="bd">'+cardsHTML(h.f)+'</span>':'<span class="bd mute">沒看翻牌</span>')+
    '<span class="tagz">'+h.tg.map(function(t){return'<span class="pill '+t[0]+'">'+esc(t[1])+'</span>'}).join('')+'</span></span>'+
    '<span class="pot">池 $'+(h.pot*BBV).toFixed(2)+'</span><span class="net">'+netSpan(h.nb)+'</span><span class="go">›</span></a>'}
function renderRows(){
  compute();
  var box=$('hrows');if(!box)return;
  box.innerHTML=RES.length?RES.map(rowHTML).join(''):'<div class="empty">沒有符合的手牌。放寬條件，或按「清除條件」。</div>';
  var tot=HANDS.filter(function(h){return sel().indexOf(h.s)>=0}).length;
  $('fcnt').innerHTML='符合 <b>'+RES.length+'</b> 手（這幾天共 '+tot+' 手可看）';
  [].forEach.call(document.querySelectorAll('.sorth button'),function(b){var on=F.sort===b.dataset.sort;b.setAttribute('aria-pressed',on?'true':'false');
    b.querySelector('i').textContent=on?(F.dir>0?'▲':'▼'):'↕';
    b.setAttribute('aria-label',b.dataset.name+(on?'，目前'+(F.dir>0?'小到大':'大到小')+'，再按一次反過來':'，按一下用這個排序'))});
  PPH.conv(box)}
function cardHint(){
  var s=F.cards;if(!s.length)return'點上面的牌，最多 2 張。';
  var nm=function(c){return(c.r==='T'?'10':c.r)+SY[c.s]},rn=function(c){return c.r==='T'?'10':c.r};
  if(s.length===1){
    if(F.cm==='exact')return'找手牌含 '+nm(s[0])+' 的手。';
    if(F.cm==='any')return'找手牌含 '+rn(s[0])+'（任何花色）的手。';
    return'找手牌含 '+rn(s[0])+'、且兩張'+(F.cm==='suited'?'同花':'不同花')+'的手。'}
  if(F.cm==='exact')return'找手牌剛好是 '+nm(s[0])+' '+nm(s[1])+' 的手。';
  var t=rn(s[0])+rn(s[1]);
  return F.cm==='any'?'找 '+t+'，不分花色（同花、不同花都算）。':F.cm==='suited'?'找 '+t+'s：同花。':'找 '+t+'o：不同花。'}
function pickHTML(){var s=F.cards;return s.length?s.map(function(c){return'<span class="cd '+c.s+'">'+(c.r==='T'?'10':c.r)+SY[c.s]+'</span>'}).join(''):'<span class="none">還沒選牌</span>'}
function cpanelHTML(){
  var h='<div class="pick" id="pick"></div><div class="modes" role="group" aria-label="花色條件">'+
    [['exact','指定花色'],['any','不分花色'],['suited','同花'],['off','不同花']].map(function(m){return'<button type="button" class="chip" data-cm="'+m[0]+'" aria-pressed="false">'+m[1]+'</button>'}).join('')+'</div>';
  h+='<div class="cgrid"><span></span>'+RKS.split('').map(function(r){return'<span class="rh">'+(r==='T'?'10':r)+'</span>'}).join('');
  'shdc'.split('').forEach(function(su){
    h+='<span class="sl '+su+'">'+SY[su]+'</span>';
    RKS.split('').forEach(function(r){h+='<button type="button" class="'+su+'" data-r="'+r+'" data-s="'+su+'" aria-pressed="false" aria-label="'+(r==='T'?'10':r)+SY[su]+'">'+(r==='T'?'10':r)+'</button>'})});
  h+='</div><p class="chint" id="chint"></p><div class="fbar"><button type="button" data-act="cclear">清除牌</button><button type="button" data-act="cdone">完成</button></div>';
  return h}
function syncCards(){
  var p=$('pick');if(!p)return;p.innerHTML=pickHTML();$('chint').textContent=cardHint();
  [].forEach.call(document.querySelectorAll('.cgrid button'),function(b){b.setAttribute('aria-pressed',F.cards.some(function(c){return c.r===b.dataset.r&&c.s===b.dataset.s})?'true':'false')});
  [].forEach.call(document.querySelectorAll('[data-cm]'),function(b){b.setAttribute('aria-pressed',b.dataset.cm===F.cm?'true':'false')})}
function nActive(){return(F.big?1:0)+(F.res?1:0)+(F.err?1:0)+(F.sd?1:0)+(F.wp?1:0)+Object.keys(F.pos).length+Object.keys(F.pt).length+Object.keys(F.np).length+(F.cards.length?1:0)}
function syncFilter(){
  var q=function(a,v){var e=document.querySelector('[data-q="'+a+'"]');if(e)e.setAttribute('aria-pressed',v?'true':'false')};
  q('big',F.big);q('w',F.res==='w');q('l',F.res==='l');q('err',F.err);q('sd',F.sd);q('wp',F.wp);
  [].forEach.call(document.querySelectorAll('[data-pos]'),function(b){b.setAttribute('aria-pressed',F.pos[b.dataset.pos]?'true':'false')});
  [].forEach.call(document.querySelectorAll('[data-pt]'),function(b){b.setAttribute('aria-pressed',F.pt[b.dataset.pt]?'true':'false')});
  [].forEach.call(document.querySelectorAll('[data-np]'),function(b){b.setAttribute('aria-pressed',F.np[b.dataset.np]?'true':'false')});
  var kb=document.querySelector('[data-act="cards"]');if(kb){kb.setAttribute('aria-pressed',F.cards.length?'true':'false');
    kb.textContent='🃏 牌面搜尋'+(F.cards.length?'：'+F.cards.map(function(c){return(c.r==='T'?'10':c.r)+SY[c.s]}).join(' '):'')}
  var mb=document.querySelector('[data-act="more"]');if(mb){var n=Object.keys(F.pos).length+Object.keys(F.pt).length+Object.keys(F.np).length+(F.wp?1:0);mb.textContent='更多條件'+(n?'（'+n+'）':'')+(F.more?' ▴':' ▾');mb.setAttribute('aria-expanded',F.more?'true':'false')}
  $('fpanel2').hidden=!F.more;$('cpanel').hidden=!F.cp;
  $('freset').hidden=!nActive();
  syncCards()}
function filterHTML(){
  var Q=function(k,t,c){return'<button type="button" class="chip'+(c||'')+'" data-q="'+k+'" aria-pressed="false">'+t+'</button>'};
  return'<div class="qbar" role="group" aria-label="快速條件">'+Q('big','大底池 ≥100BB')+Q('w','贏')+Q('l','輸')+Q('err','打錯')+Q('sd','有攤牌')+
    '<button type="button" class="chip k" data-act="cards" aria-pressed="false">🃏 牌面搜尋</button>'+
    '<button type="button" class="chip k" data-act="more" aria-expanded="false">更多條件 ▾</button></div>'+
    '<div class="cpanel" id="cpanel" hidden>'+cpanelHTML()+'</div>'+
    '<div class="fpanel2" id="fpanel2" hidden>'+
    '<div class="grp"><span>位置</span>'+POSORD.map(function(p){return'<button type="button" class="chip" data-pos="'+p+'" aria-pressed="false">'+POSN[p]+'</button>'}).join('')+'</div>'+
    '<div class="grp"><span>底池類型</span>'+['limp','srp','3b','4b'].map(function(p){return'<button type="button" class="chip" data-pt="'+p+'" aria-pressed="false">'+PTN[p]+'</button>'}).join('')+'</div>'+
    '<div class="grp"><span>人數</span>'+[[1,'沒人跟'],[2,'兩人'],[3,'三人以上']].map(function(p){return'<button type="button" class="chip" data-np="'+p[0]+'" aria-pressed="false">'+p[1]+'</button>'}).join('')+'</div>'+
    '<div class="grp"><span>求解</span>'+Q('wp','WPT 明顯錯')+'</div></div>'+
    '<div class="fbar"><span class="fcnt" id="fcnt"></span><button type="button" id="freset" data-act="reset" hidden>清除條件</button></div>'+
    '<div class="sorth" role="group" aria-label="排序">'+
    [['no','手號／日期'],['pot','底池'],['net','輸贏']].map(function(s){return'<button type="button" data-sort="'+s[0]+'" data-name="'+s[1]+'" aria-pressed="false">'+s[1]+' <i>↕</i></button>'}).join('')+'</div>'+
    '<div class="hrows" id="hrows"></div>'}

/* ---------- 說明與統計（依日期，打開才載入） ---------- */
function drawInfo(){
  var box=$('infobox');if(!box||!infoOpen)return;
  var pages={};sel().forEach(function(id){pages[dayBy[id].page]=1});
  box.innerHTML='<p class="mute">載入中…</p>';
  Promise.all(Object.keys(pages).map(function(p){return tget('info/'+p+'.html').then(function(t){return{p:p,t:t}})})).then(function(rs){
    var ids=sel(),out=document.createElement('div');out.className='infowrap';
    rs.forEach(function(r){
      var doc=new DOMParser().parseFromString(r.t,'text/html');
      [].forEach.call(doc.body.children,function(sec){
        var ds=(sec.dataset.days||'').split(' ').filter(Boolean);
        if(ds.length&&!ds.some(function(d){return ids.indexOf(d)>=0}))return;
        [].forEach.call(sec.querySelectorAll('[data-day]'),function(a){if(ids.indexOf(a.dataset.day)<0)a.remove()});
        out.appendChild(document.importNode(sec,true))})});
    box.replaceChildren(out);if(!out.children.length)box.innerHTML='<p class="mute">這幾天沒有額外說明。</p>';
    PPH.conv(box)},function(){box.innerHTML='<p class="mute">載入失敗，請稍後再試。</p>'})}

/* ---------- 打錯的手（一進來就看到） ---------- */
var STZ={'Pre-flop':'翻前',Flop:'翻牌',Turn:'轉牌',River:'河牌'};
function actZ(a){var m=/^(\w+)(?:\((\d+)\))?$/.exec(a||'');if(!m)return a;
  var z={Fold:'棄牌',Check:'過牌',Call:'跟注',Bet:'下注',Raise:'加注',AllIn:'全下'}[m[1]]||m[1];
  return z+(m[2]?' $'+(m[2]/100).toFixed(2):'')}
function errsHTML(ids){
  var es=(DATA.errs||[]).filter(function(e){return ids.indexOf(e.s)>=0});
  if(!es.length)return'<section id="errs"><h2>打錯的手</h2><p class="mute">這幾天求解器沒抓到錯。</p></section>';
  var big=es.filter(function(e){return e.lv==='big'}).length,tot=es.reduce(function(a,e){return a+e.l},0);
  return'<section id="errs"><h2>打錯的手（'+es.length+'）</h2><p class="mute sm">求解器對照抓到的，期望值差大的排前面：明顯錯 '+big+' 個（≥$0.20）、提示 '+(es.length-big)+' 個（$0.05–0.20），合計 '+usd(tot,false)+'。點一手直接看牌桌重播。</p><div class="elist">'+
    es.map(function(e){var h=byNo[e.n]||{};
      return'<a class="erow" href="'+PPH.url(e.n)+'" data-h="'+e.n+'"><span class="e1"><b class="en">#'+e.n+'</b><span class="ep">'+esc(POSN[h.p]||h.p||'')+'</span><span class="ecards">'+cardsHTML(h.c||'')+'</span><span class="eloss '+e.lv+'">−'+usd(e.l,false)+'</span></span>'+
        '<span class="e2">'+(STZ[e.st]||e.st)+'：你'+actZ(e.did)+' → 求解器偏好'+actZ(e.best)+'</span>'+
        '<span class="e3"><span class="etag '+e.lv+'">'+(e.lv==='big'?'明顯錯':'提示')+'</span>'+esc(e.k)+(e.rb==='穩'?'・緊鬆對手都一樣':'・看對手')+'</span></a>'}).join('')+'</div></section>'}

/* ---------- 疑惑的手（Ian 打牌時截圖點名的，放最前面） ---------- */
function asksHTML(ids){
  var as=(DATA.asks||[]).filter(function(a){return ids.indexOf(a.s)>=0});
  if(!as.length)return'';
  var LV={big:'明顯錯',small:'提示',ok:'差不多',opt:'可以詐唬',na:'數字不可靠',none:'沒有翻後'};
  return'<section id="asks"><h2>疑惑的手（'+as.length+'）</h2><p class="mute sm">你打牌時截圖點名的手，期望值差大的排前面。每手列的是差最多的那一步。點一手直接看牌桌重播。</p><p class="mute sm">這類牌通常少見、跟或不跟差很小，重點是對手會不會詐唬。</p><div class="elist">'+
    as.map(function(a){var h=byNo[a.n]||{},lv=a.lv,
      l2=lv==='none'?'翻前就結束，沒有翻後可以解':(a.l<0.05?'每一步跟求解器差不到 $0.05':(STZ[a.st]||a.st)+'：你'+actZ(a.did)+' → 求解器偏好'+actZ(a.best)),
      l3=lv==='none'?'':(lv==='ok'||a.l<0.05?'':esc(a.k||'')+'・')+(a.mw?'三人以上底池，只解緊範圍':(a.rb==='穩'?'緊鬆對手都一樣':a.rb?'看對手':''));
      return'<a class="erow" href="'+PPH.url(a.n)+'" data-h="'+a.n+'"><span class="e1"><b class="en">#'+a.n+'</b><span class="ep">'+esc(POSN[h.p]||h.p||'')+'</span><span class="ecards">'+cardsHTML(h.c||'')+'</span>'+(a.l>=0.05?'<span class="eloss '+lv+'">−'+usd(a.l,false)+'</span>':'')+'</span>'+
        '<span class="e2">'+l2+'</span>'+
        '<span class="e3"><span class="etag '+lv+'">'+LV[lv]+'</span>'+l3+(a.t?'　截圖 '+esc(a.t):'')+'</span></a>'}).join('')+'</div></section>'}

/* ---------- 搜尋頁 ---------- */
function renderSearch(){
  var ids=sel(),ds=DAYS.filter(function(d){return ids.indexOf(d.id)>=0});
  document.title='小狗撲克復盤｜'+ds.map(function(d){return d.label}).join('、');
  $('back').hidden=false;
  jump.innerHTML=((DATA.asks||[]).some(function(a){return ids.indexOf(a.s)>=0})?[['asks','疑惑']]:[]).concat([['errs','打錯'],['coach','總評'],['tbsec','牌桌'],['list','手牌'],['info','說明']]).map(function(j){return'<button type="button" data-jump="'+j[0]+'">'+j[1]+'</button>'}).join('');
  var allSel=ids.length===DAYS.length;
  function chip(d){return'<button type="button" class="chip" data-day="'+d.id+'" aria-pressed="'+(!allSel&&ids.indexOf(d.id)>=0)+'">'+esc(d.label)+'</button>'}
  var oldDays=DAYS.slice(RECENT),oldSel=allSel?0:oldDays.filter(function(d){return ids.indexOf(d.id)>=0}).length;
  var chips='<button type="button" class="chip" data-day="all" aria-pressed="'+allSel+'">全部</button>'+DAYS.slice(0,RECENT).map(chip).join('');
  if(oldDays.length)chips+='<details class="dmore" id="dmore"'+(olderOpen||oldSel?' open':'')+'><summary class="chip">更早 '+oldDays.length+' 場'+(oldSel?'（選了 '+oldSel+'）':'')+'</summary>'+
    monthGroups(oldDays).map(function(m){return'<div class="dmrow"><button type="button" class="chip mon" data-month="'+m.k+'">'+m.name+' 整月</button>'+m.days.map(chip).join('')+'</div>'}).join('')+'</details>';
  var tot=ds.reduce(function(a,d){return{h:a.h+d.hands,n:a.n+d.net}},{h:0,n:0});
  app.innerHTML='<div><h1>小狗撲克復盤</h1><div class="dchips" role="group" aria-label="選日期" style="margin-top:8px">'+chips+'</div>'+
    '<p class="sumline">共 <b>'+tot.h+'</b> 手　牌譜加總 <b class="'+cls(tot.n)+'">'+usd(tot.n)+'</b>（'+f1(tot.n/BBV)+' BB）'+(tot.h?'　贏率 <b class="'+cls(tot.n)+'">'+f1(tot.n/0.22/tot.h*100)+' 真BB／100 手</b><small class="mute">（牌譜、未扣抽水）</small>':'')+'</p></div>'+
    asksHTML(ids)+
    errsHTML(ids)+
    '<section id="coach"><h2>教練總評</h2><p class="sm" style="margin:0 0 8px"><a href="#/coach">看教練頁（你的數據 vs 求解器、漏洞、有沒有進步）→</a></p><div class="noconv">'+coachHTML(ids)+'</div></section>'+
    '<section id="tbsec">'+tableHTML()+'</section>'+
    '<section id="list"><h2>手牌</h2>'+filterHTML()+'</section>'+
    '<section id="info"><details class="fold" id="infodet"'+(infoOpen?' open':'')+'><summary>說明與統計</summary><div id="infobox"></div></details></section>';
  syncFilter();renderRows();PPH.conv(app);
  loadTbl().then(function(){drawTable();PPH.conv($('tbsec'))},function(){var s=$('tsum');if(s)s.textContent='牌桌資料載入失敗'});
  if(infoOpen)drawInfo()}

/* ---------- 教練頁（#/coach）。資料在 coach.json（coach_build.py 算的）。2026-11-29 第三輪：改成牌手看數據的方式（HUD 數字、一行例子、三句話） ---------- */
var COACH=null;
function loadCoach(){return COACH?Promise.resolve():jget('coach.json').then(function(d){COACH=d})}
function hlink(n,s,txt){return'<a href="#/d='+s+'&h='+n+'">'+(txt||('#'+n))+'</a>'}
function vtag(v){return'<span class="vt '+v.v+'">'+esc(v.t)+'</span>'}
function pc(x){return x==null?'—':x+'%'}
function est(x,neg){return x<0.05?'差不多':(neg?'−':'約 ')+'$'+x.toFixed(1)}   // 求解器的差距只當估計：到角、小於 $0.05 不寫金額
function bdHTML(b){var o='';for(var j=0;j+1<(b||'').length;j+=2)o+='<span class="cd '+b[j+1]+'">'+b[j]+SY[b[j+1]]+'</span>';return o}
/* 一行例子：#1549 BTN A♥K♣ 3B 底池，翻牌 2♠4♠8♣，EP2 過牌 → 你下 75% */
function exLine(x,tail){
  if(!x||!x.pos)return'';
  return'<a class="exl" href="#/d='+x.s+'&h='+x.n+'"><b>#'+x.n+'</b> '+esc(POSN[x.pos]||x.pos)+' <span class="ecards">'+cardsHTML(x.cards||'')+'</span> '+esc(x.pt||'')+'，'+esc(x.st)+' '+bdHTML(x.board)+
    (x.va?'，'+esc(POSN[x.vp]||x.vp)+' '+esc(x.va):'')+' → 你'+esc(x.ha)+(tail?'<span class="ext">'+tail+'</span>':'')+'</a>'}
function exList(xs,verb){return(xs||[]).map(function(x){return exLine(x,verb&&x.sol!=null?'求解器這手'+verb+' '+x.sol+'%':'')}).join('')}
function pair(you,sol){return'<div class="pr"><span><small>你</small><b>'+pc(you)+'</b></span><span><small>求解器</small><b>'+pc(sol)+'</b></span></div>'}
function hudCard(h){
  return'<div class="hc '+(h.flag||'')+'"><div class="hn">'+esc(h.name)+'</div><div class="hs">'+esc(h.sub||'　')+'</div>'+pair(h.you,h.sol)+'<div class="hcnt">'+h.n+' 次'+(h.flag==='grey'?'・次數少':h.flag==='red'?'・差很多':'')+'</div></div>'}
function coachHud(C){
  var pre=(C.pre||[]).map(function(p){return'<div class="hc"><div class="hn">'+esc(p.name)+'</div><div class="pr one"><span><small>你</small><b>'+p.you+'%</b></span></div><div class="hcnt">'+p.n+(p.key==='3b'?' 次機會':' 手')+'</div></div>'}).join('');
  var W=C.winrate,wr='';
  if(W)wr='<div class="hc wr"><div class="hn">贏率（真BB／100 手）</div><div class="hs">已扣抽水・'+W.hands+' 手</div>'+
    '<div class="pr one"><span><small>你</small><b>'+f1(W.after)+'</b></span></div>'+
    '<div class="hcnt">95% 範圍 '+f1(W.lo)+' ～ '+f1(W.hi)+'・拿掉最大 5 手 '+f1(W.no_top5)+'</div>'+
    '<div class="hcnt">牌譜 +'+W.sheet+'、抽水約 −'+W.rake+'（用 '+W.rake_n+' 場帳戶實拿估）</div></div>';
  return'<section id="c-hud"><h2>你的數據</h2>'+wr+(pre?'<div class="hud3">'+pre+'</div>':'')+'<div class="hud2">'+C.hud.map(hudCard).join('')+'</div>'+
    '<p class="mute sm">紅框＝跟求解器差很多、次數也夠；灰＝不到 '+C.min_scn+' 次，先別當真。求解器的數字是它拿你當時那幾手牌的打法。翻前三格沒有求解器對照。只算兩人底池。</p></section>'}
function coachTrend(C){
  var T=C.trend.slice(-5),n0=C.trend.length-T.length;
  var head='<tr><th class="k">每場的數字</th>'+T.map(function(t){return'<th class="num">'+esc(t.label)+'</th>'}).join('')+'<th class="num">求解器</th></tr>';
  function row(nm,sub,per,sol){return'<tr><td class="k">'+esc(nm)+(sub?'<small>'+esc(sub)+'</small>':'')+'</td>'+per.slice(n0).map(function(p){return'<td class="num'+(p.n<5?' dim':'')+'">'+(p.you==null?'·':p.you)+'</td>'}).join('')+'<td class="num sol">'+(sol==null?'—':sol)+'</td></tr>'}
  var rows=(C.winrate?row('贏率','真BB／100 手・牌譜未扣抽水',C.winrate.per,null):'')+(C.pre||[]).map(function(p){return row(p.name,'',p.per,null)}).join('')+C.hud.map(function(h){return row(h.name,h.sub,h.per,h.sol)}).join('');
  var mx=Math.max.apply(null,T.map(function(t){return t.err||0}).concat([1]));
  var bars=T.map(function(t){var few=t.base<C.rules.min_base,h=Math.round(100*(t.err||0)/mx);
    return'<div class="tcol'+(few?' few':'')+'"><div class="tv">'+t.err+'</div><div class="tb"><i style="height:'+Math.max(h,2)+'%"></i></div><div class="tl">'+esc(t.label)+'</div><div class="tn">'+t.base+' 個決定</div><div class="tn">'+est(t.loss_all)+'</div></div>'}).join('');
  var kh='<tr><th class="k">落差類型</th>'+T.map(function(t){return'<th class="num">'+esc(t.label)+'</th>'}).join('')+'</tr>';
  var kr=C.kinds.map(function(k){return'<tr><td class="k">'+esc(k.name)+'<br>'+vtag(C.verdict.k[k.k])+'</td>'+T.map(function(t){var c=t.k[k.k]||0;return'<td class="num">'+(c||'·')+'</td>'}).join('')+'</tr>'}).join('');
  var pv=C.verdict.prev,last=C.trend[C.trend.length-1];
  return'<section id="c-trend"><h2>有沒有進步</h2>'+
    '<p class="cv">整體：'+vtag(C.verdict.all)+'　'+esc(last.label)+' 這場 '+last.base+' 個翻後決定有 '+last.err+' 個落差，之前 '+(C.trend.length-1)+' 場是 '+pv.base+' 個裡 '+pv.err+' 個。</p>'+
    '<table class="ctab fix hudt">'+head+rows+'</table>'+
    '<p class="mute sm">數字是百分比，看它有沒有往最右邊求解器那欄靠近。淡色＝那場不到 5 次。單場次數少，數字會跳，至少看三場的方向。</p>'+
    '<details class="fold bd2"><summary>詳細：每場落差數</summary><div class="tbars">'+bars+'</div><table class="ctab fix">'+kh+kr+'</table>'+
    '<p class="mute sm">兩邊都要有 '+C.rules.min_base+' 個以上翻後決定、合計至少 '+C.rules.min_events+' 個落差才判定，否則寫樣本不夠。三人以上底池另外有 '+C.trend.reduce(function(a,t){return a+t.dir_n},0)+' 個落差只看方向，不算在這裡。</p></details></section>'}
function bars(c,verb){
  return pair(c.hero,c.hand)+'<div class="bb"><span class="bl">求解器</span><span class="bt"><i class="s" style="width:'+(c.hand||0)+'%"></i></span></div>'+
    '<div class="bb"><span class="bl">你</span><span class="bt"><i class="h" style="width:'+(c.hero||0)+'%"></i></span></div>'}
function ctag(c){return c.few?'<span class="vt na">次數少</span>':(c.clear?'<span class="vt worse">差很多</span>':'')}
function scnRow(c,i){
  return'<div class="brow'+(c.few?' few':'')+'"><div class="b1"><b>'+(i!=null?'<span class="rk2">'+(i+1)+'</span>':'')+esc(c.name)+'</b>'+ctag(c)+'</div>'+
    '<div class="b2">'+c.n+' 次・'+esc(c.verb)+'的比例</div>'+bars(c)+exList(c.ex,c.verb)+
    '<div class="b3"><span>期望值差合計</span><span class="num">'+est(c.loss)+'</span></div></div>'}
function coachScn(C){
  var known=C.scn.filter(function(c){return c.key.indexOf('other')!==0}),unk=C.scn.filter(function(c){return c.key.indexOf('other')===0});
  var top=known.slice(0,3),rest=known.slice(3);
  return'<section id="c-scn"><h2>最常遇到的局面</h2><p class="mute sm">照次數排。每個配你打過的牌，點了開重播。</p>'+
    top.map(scnRow).join('')+
    (rest.length?'<details class="fold bd2"><summary>其他 '+rest.length+' 種局面</summary>'+rest.map(function(c,i){return scnRow(c,i+3)}).join('')+'</details>':'')+
    '<p class="mute sm">'+(unk.length?'另外 '+unk.reduce(function(a,c){return a+c.n},0)+' 次翻前打法少見，沒有歸類。':'')+'SB vs BB 只算翻牌；轉牌、河牌沒有再照底池類型細分。</p></section>'}
function coachFaced(C){
  if(!C.faced||!C.faced.length)return'';
  var rows=C.faced.map(function(f){
    return'<div class="brow'+(f.few?' few':'')+'"><div class="b1"><b>'+esc(f.name)+'</b>'+(f.few?'<span class="vt na">次數少</span>':'')+'</div>'+
      '<div class="b2">'+f.n+' 次：蓋 <b>'+f.fold+'</b>・跟 <b>'+f.call+'</b>・加注 <b>'+f.rz+'</b>　下面是不蓋的比例</div>'+bars(f)+exList(f.ex,'不蓋')+
      '<div class="b3"><span>期望值差合計</span><span class="num">'+est(f.loss)+'</span></div></div>'}).join('');
  return'<section id="c-faced"><h2>面對下注：看人</h2><p class="mute sm">跟或蓋的差距通常很小，關鍵是這個人會不會偷。求解器不知道他不偷，所以對鬆被動的人蓋得比它多，不一定是錯。</p>'+rows+
    '<p class="mute sm">鬆被動＝VPIP 35 以上、PFR 不到 VPIP 的四成，至少看過 20 手。</p></section>'}
function coachLeaks(C){
  var cards=C.leaks.map(function(L,i){
    var ex=L.ex.map(function(x){return exLine(x,'求解器偏好'+esc(x.best)+'，差'+est(x.l)+(x.vt==='lp'?'・對手鬆被動':''))}).join('');
    var lp=L.lp&&L.lp.n?'<p class="lpnote">其中 <b>'+L.lp.n+'</b> 次（'+est(L.lp.loss)+'）是對鬆被動的人，他們少偷，<b>這幾次多半蓋得對</b>。'+(L.lp.unk?'另外 '+L.lp.unk+' 次對手資料太少。':'')+'</p>':'';
    return'<div class="lcard"><div class="l1 g3"><span class="rk">'+(i+1)+'</span><b>'+esc(L.name)+'</b><span class="num ll">'+est(L.loss,true)+'</span></div>'+
      '<div class="l2">'+L.n+' 次（明顯的 '+L.big+' 次），'+L.days+' 場有出現</div>'+lp+ex+'</div>'}).join('');
  var dir=C.dir_only.length?'<p class="mute sm">三人以上底池另計、只看方向：'+C.dir_only.map(function(d){return esc(d.name)+' '+d.n+' 次'}).join('、')+'。</p>':'';
  return'<section id="c-leaks"><h2>漏洞排行</h2><p class="mute sm">'+C.trend.length+' 場合計，照期望值差排。</p>'+cards+dir+'</section>'}
function coachBoard(C){
  var B=C.board;
  function tab(r,title,verb){
    var cs=B.flop.filter(function(c){return c.role===r});if(!cs.length)return'';
    return'<h3 class="bh">'+title+'</h3><table class="ctab fix bdt"><tr><th class="k">牌面</th><th class="num">你</th><th class="num">求解器</th><th class="num">常用尺寸</th><th class="num">次數</th></tr>'+
      cs.map(function(c){return'<tr class="'+(c.few?'dimrow':c.clear?'redrow':'')+'"><td class="k">'+esc(c.name)+(c.bd?'<small>例 '+bdHTML(c.bd)+'</small>':'')+'</td><td class="num"><b>'+pc(c.hero)+'</b></td><td class="num">'+pc(c.hand)+'</td><td class="num">'+esc(c.mode||'—')+'</td><td class="num">'+c.n+'</td></tr>'}).join('')+'</table>'}
  var top=B.top?'<p class="cv">差最多的：<b>'+esc((B.top.role==='你是進攻方'?'你是加注方・':'你是跟注方・')+B.top.name)+'</b>，你下注 '+B.top.hero+'%、求解器 '+B.top.hand+'%（'+B.top.n+' 次）。</p>':'';
  return'<section id="c-board"><h2>牌面：翻牌下注％</h2>'+top+tab('你是進攻方','你是翻前加注方（C-bet％）')+tab('你是跟注方','你是翻前跟注方（沒人下注時的下注％）')+
    '<p class="mute sm">紅字＝差很多且次數夠；淡色＝不到 '+C.rules.min_cell+' 次。常用尺寸＝求解器在這類牌面最常用的下注大小（佔底池）。只有 '+B.sessions.length+' 場有尺寸資料；轉牌、河牌沒有分牌面。</p></section>'}
function coachQuiz(C){
  if(!C.quiz.length)return'<section id="c-quiz"><h2>先答再看</h2><p class="mute">這場沒有可以出題的手。</p></section>';
  var qs=C.quiz.map(function(q,i){
    var line=q.steps.map(function(s){return s.card?'<span class="qc">發 <span class="cd '+s.card[1]+'">'+s.card[0]+SY[s.card[1]]+'</span></span>':'<span class="qs">'+(s.me?'你':'對手')+esc(s.a)+'</span>'}).join('<span class="qa">→</span>');
    var A=q.ans,rows=q.acts.map(function(a,k){return'<tr><td>'+esc(a)+'</td><td class="num">'+A.rng[k]+'%</td><td class="num">'+A.hand[k]+'%</td><td class="num">'+(A.gap[k]<0.005?'最佳':est(A.gap[k],true))+'</td></tr>'}).join('');
    return'<div class="qcard"><div class="q1"><b>第 '+(i+1)+' 題</b><span class="bn">'+esc(POSN[q.pos]||q.pos)+'・'+esc(q.side)+'</span></div>'+
      '<div class="q2">你的牌 <span class="ecards">'+cardsHTML(q.cards)+'</span>　'+esc(q.st)+' '+bdHTML(q.board)+'</div>'+
      '<div class="q3">翻前：'+esc(q.role||'—')+'　底池 '+usd(q.pot,false)+'</div>'+
      '<div class="q3">對手：'+esc(q.vt)+'</div>'+
      (line?'<div class="qline">'+line+'</div>':'<div class="q3">翻牌你先動。</div>')+
      '<p class="qhint">輪到你。先自己決定打法和尺寸，再打開。</p>'+
      '<details class="qans"><summary>看選項與答案</summary><div class="qopt">求解器考慮的選項：'+q.acts.map(function(a){return'<span>'+esc(a)+'</span>'}).join('')+'</div>'+
      '<table class="ctab fix q4"><tr><th class="k">選項</th><th class="num">整個範圍</th><th class="num">你這手牌</th><th class="num">比最佳少</th></tr>'+rows+'</table>'+
      '<p>你當時：<b>'+esc(A.did)+'</b>。'+(A.same?'跟求解器差不多。':'求解器偏好 <b>'+esc(A.best)+'</b>，差'+est(A.loss)+'。')+'　'+hlink(q.n,q.s,'看重播 #'+q.n)+'</p></details></div>'}).join('');
  return'<section id="c-quiz"><h2>先答再看</h2><p class="mute sm">'+esc(C.latest.label)+' 你自己的手，優先挑最常遇到的局面。有打對的也有打錯的。</p>'+qs+'</section>'}
/* 2026-12-06 關卡成績單：練的局面 vs 不練的對照局面（左手擦藥、右手不擦）。每格＝那場錯幾次／碰到幾次（差 ≥1 BB 才算錯） */
function coachLadder(C){
  var L=C.ladder;if(!L||!L.rows||!L.rows.length)return'';
  var S=L.sessions.slice(-10),n0=L.sessions.length-S.length;
  var RN={train:'練',control:'對照（不練）',review:'已過關・複習'};
  var head='<tr><th class="k">局面</th><th class="num">開始練前</th><th class="num">開始練後</th>'+S.map(function(s){return'<th class="num">'+esc(s.label)+'</th>'}).join('')+'</tr>';
  function cellH(x){if(!x.n)return'<td class="num lad0'+(x.after?' ladA':'')+'">·</td>';var c=x.e===0?'ladok':x.e===1?'ladmid':'ladbad';return'<td class="num '+c+(x.after?' ladA':'')+'"><b>'+x.e+'</b>/'+x.n+'</td>'}
  function agg(a){return a.n?'<b>錯 '+a.rate+'%</b><small>'+a.e+'/'+a.n+' 次</small><small>每百次少賺 '+a.bb100+' BB</small>':'<small>還沒有</small>'}
  var rows=L.rows.map(function(r){return'<tr class="lad-'+r.role+'"><td class="k"><span class="ladr">'+RN[r.role]+'</span>'+esc(r.name)+(r.start?'<small>開始練 '+esc(r.start.slice(5).replace('-','/'))+(r.passed?'・'+esc(r.passed.slice(5).replace('-','/'))+' 過關':'')+'</small>':'<small>故意不練，只記錄</small>')+'</td><td class="num">'+agg(r.before)+'</td><td class="num">'+(r.start?agg(r.after):'<small>—</small>')+'</td>'+r.per.slice(n0).map(cellH).join('')+'</tr>'}).join('');
  var T=L.rows.find(function(r){return r.role==='train'}),P=T&&T.pass;
  var st=P?(P.ok?'<p class="cv"><b>這關過關了</b>：'+esc(P.rule)+'。</p>':'<p class="cv">過關條件：'+esc(P.rule)+'。開始練之後已打 '+P.done+' 場（看最近兩場）。</p>'):'';
  return'<section id="c-ladder"><h2>關卡成績單</h2>'+st+
    '<div class="scroll"><table class="ctab ladt">'+head+rows+'</table></div>'+
    '<p class="mute sm">每格＝那場<b>錯幾次</b>／碰到幾次，差 ≥1 BB 才算錯。綠＝0 錯、黃＝1 錯、紅＝2 錯以上；底色深的是開始練之後的場次。<br>怎麼看有沒有效：「練」那列在開始練之後錯變少，「對照」那列沒變 → 練習有效。兩列一起變好 → 可能只是運氣或對手變弱。<br>只算兩人底池、整手底池 ≤60 BB、求解器可靠、不含多人縮成兩人的近似解。練習題在 <a href="https://claude.ai/artifact/7Yp9i34gmaRKYkEnBbbLdC" target="_blank" rel="noopener">撲克關卡練習</a>。</p></section>'}
function renderCoach(){
  var C=COACH;document.title='小狗撲克復盤｜教練';$('back').hidden=false;
  jump.innerHTML=[['c-ladder','關卡'],['c-hud','數據'],['c-say','重點'],['c-trend','進步'],['c-scn','局面'],['c-faced','看人'],['c-leaks','漏洞'],['c-board','牌面'],['c-quiz','考我']].map(function(j){return'<button type="button" data-jump="'+j[0]+'">'+j[1]+'</button>'}).join('');
  var f=C.follow,fo=C.focus;
  var follow=f?'<div class="lcard"><div class="l1"><b>'+esc(f.label)+'</b>'+vtag(f.verdict)+'</div>'+
      '<div class="l2">'+esc(f.from_label)+' 以前：'+f.before.base+' 個翻後決定裡 '+f.before.n+' 次</div>'+
      '<div class="l2">'+esc(C.latest.label)+' 這場：'+f.now.base+' 個裡 <b>'+f.now.n+'</b> 次，差'+est(f.now.loss)+'</div>'+
      (f.backfilled?'<p class="lpnote">這個重點是 '+esc(f.created)+' 才回頭算的，打 '+esc(C.latest.label)+' 時你還不知道，這次只當對照。</p>':'')+'</div>'
    :'<p class="mute">還沒有上一場的重點可以比。</p>';
  var focus=fo?'<div class="lcard fo"><div class="l1"><b>'+esc(fo.label)+'</b></div><p class="fdo">'+esc(fo.do)+'。</p>'+
      '<div class="l2">'+esc(fo.why||'')+'</div>'+
      (fo.kind==='棄太緊'?'<div class="l2">例外：鬆被動的人下大注，蓋牌多半是對的。要練的是對一般對手、中小尺寸下注別太快蓋。</div>':'')+
      '<div class="l2 mute">下一場會自動回頭看這一項有沒有變。</div></div>':'<p class="mute">資料還不夠選重點。</p>';
  app.innerHTML='<div><h1>教練</h1><p class="mute sm" style="margin:0">'+C.trend.length+' 場、'+C.base_all+' 個翻後決定。對手範圍是估的，數字只看方向。更新：'+esc(C.updated)+'</p></div>'+
    coachLadder(C)+coachHud(C)+
    '<section id="c-say"><h2>重點</h2><ol class="say">'+(C.say||[]).map(function(t){return'<li>'+esc(t)+'</li>'}).join('')+'</ol>'+
    '<div class="prin"><b>兩個原則</b><ul>'+(C.principles||[]).map(function(t){return'<li>'+esc(t)+'</li>'}).join('')+'</ul><small>出處：'+esc(C.principles_src||'')+'</small></div>'+
    '<h3 class="bh">下一場只練一件事</h3><p>看最上面的<button type="button" class="linkbtn" data-jump="c-ladder">關卡成績單</button>「練」那一列。</p>'+
    '<p><a href="'+hashFor(C.latest.id)+'">看 '+esc(C.latest.label)+' 的逐手內容 →</a></p></section>'+
    coachTrend(C)+coachScn(C)+coachFaced(C)+coachLeaks(C)+coachBoard(C)+coachQuiz(C);
  PPH.conv(app)}

/* ---------- 主流程 ---------- */
function route(force){
  var o=parse(),first=(curKey==='');
  return loadData().then(function(){
    if(first&&o.h&&o.view==='search')o.shared=true;
    if(o.view==='resolve'){
      var h=byNo[o.h];
      if(!h){history.replaceState(null,'',base()+'#/');return route(true)}
      history.replaceState(null,'',base()+hashFor(h.s));o={view:'search',d:h.s,h:o.h,shared:true}}
    if(o.view==='coach'){
      if(!force&&curKey==='coach')return;curKey='coach';R={view:'coach',dstr:'all',d:[],h:null};PPH.close();
      return loadCoach().then(function(){renderCoach();window.scrollTo(0,0)},function(){app.innerHTML='<p class="mute">教練資料還沒產生，請稍後再試。<a href="#/">回首頁</a></p>';$('back').hidden=false;jump.innerHTML=''})}
    if(o.view==='home'){
      var k='home';if(!force&&k===curKey)return;curKey=k;R={view:'home',dstr:'all',d:[],h:null};
      PPH.close();renderHome();window.scrollTo(0,0);return}
    var ids=idsOf(o.d),dstr=dstrOf(ids);
    if(o.h&&byNo[o.h]&&ids.indexOf(byNo[o.h].s)<0){ids=ids.concat(byNo[o.h].s);dstr=dstrOf(ids)}
    var key='s:'+dstr;
    if(force||key!==curKey){curKey=key;R={view:'search',dstr:dstr,d:ids,h:o.h};
      if(location.hash!==hashFor(dstr,o.h)&&!o.h)history.replaceState(null,'',base()+hashFor(dstr));
      renderSearch();if(!o.shared)window.scrollTo(0,0)}
    R.h=o.h;
    if(o.h){if(o.shared||!PPH.isOpen())PPH.openShared&&(o.shared?PPH.openShared(o.h):PPH.open(o.h))}
    else PPH.close()})}

function changeDays(ids){
  var dstr=dstrOf(ids);history.replaceState(null,'',base()+hashFor(dstr));curKey='s:'+dstr;
  R={view:'search',dstr:dstr,d:idsOf(dstr),h:null};seatSel=null;renderSearch()}

document.addEventListener('click',function(ev){
  var t=ev.target;if(!t.closest)return;var b;
  if(app.contains(t)||t.closest('nav')){
    if(b=t.closest('[data-jump]')){var e=$(b.dataset.jump);if(e){if(b.dataset.jump==='info'){var dd=$('infodet');if(dd)dd.open=true}e.scrollIntoView({behavior:'smooth',block:'start'})}return}
    if(b=t.closest('[data-month]')){olderOpen=true;changeDays(DAYS.filter(function(d){return d.id.slice(0,7)===b.dataset.month}).map(function(d){return d.id}));return}
    if(t.closest('#dmore>summary')){olderOpen=!$('dmore').open;return}
    if(b=t.closest('[data-day]')){
      var id=b.dataset.day,ids=R.d.slice(),all=ids.length===DAYS.length;
      if(id==='all')ids=DAYS.map(function(d){return d.id});
      else if(all)ids=[id];
      else{var i=ids.indexOf(id);if(i>=0)ids.splice(i,1);else ids.push(id);if(!ids.length)ids=DAYS.map(function(d){return d.id})}
      changeDays(ids);return}
    if(b=t.closest('[data-q]')){var k=b.dataset.q;
      if(k==='big')F.big=F.big?0:1;else if(k==='w')F.res=F.res==='w'?'':'w';else if(k==='l')F.res=F.res==='l'?'':'l';
      else F[k]=F[k]?0:1;syncFilter();renderRows();return}
    if(b=t.closest('[data-pos]')){var p=b.dataset.pos;if(F.pos[p])delete F.pos[p];else F.pos[p]=1;syncFilter();renderRows();return}
    if(b=t.closest('[data-pt]')){var q=b.dataset.pt;if(F.pt[q])delete F.pt[q];else F.pt[q]=1;syncFilter();renderRows();return}
    if(b=t.closest('[data-np]')){var n=b.dataset.np;if(F.np[n])delete F.np[n];else F.np[n]=1;syncFilter();renderRows();return}
    if(b=t.closest('[data-cm]')){F.cm=b.dataset.cm;syncFilter();renderRows();return}
    if(b=t.closest('.cgrid button')){
      var c={r:b.dataset.r,s:b.dataset.s},i2=-1;F.cards.forEach(function(x,i){if(x.r===c.r&&x.s===c.s)i2=i});
      if(i2>=0)F.cards.splice(i2,1);else{F.cards.push(c);if(F.cards.length>2)F.cards.shift()}
      syncFilter();renderRows();return}
    if(b=t.closest('[data-sort]')){var s=b.dataset.sort;
      if(F.sort===s)F.dir=-F.dir;else{F.sort=s;F.dir=s==='no'?1:-1}
      renderRows();return}
    if(b=t.closest('[data-act]')){var a=b.dataset.act;
      if(a==='more'){F.more=F.more?0:1;syncFilter()}
      else if(a==='cards'){F.cp=F.cp?0:1;syncFilter()}
      else if(a==='cdone'){F.cp=0;syncFilter()}
      else if(a==='cclear'){F.cards=[];syncFilter();renderRows()}
      else if(a==='reset'){F.big=0;F.res='';F.err=0;F.sd=0;F.wp=0;F.pos={};F.pt={};F.np={};F.cards=[];syncFilter();renderRows()}
      else if(a==='seatfilter'){F.pos={};F.pos[seatSel]=1;F.more=1;syncFilter();renderRows();$('list').scrollIntoView({behavior:'smooth',block:'start'})}
      return}
    if(b=t.closest('[data-seat]')){var k2=b.dataset.seat;seatSel=seatSel===k2?null:k2;drawTable();if(seatSel)$('tdetail').scrollIntoView({behavior:'smooth',block:'nearest'});return}
  }
  if(b=t.closest('input[data-ck]')){updatePick();return}
  if(t.closest('#ckall')){var al=app.querySelectorAll('input[data-ck]'),on=[].some.call(al,function(i){return!i.checked});[].forEach.call(al,function(i){i.checked=on});updatePick();return}
  if(t.closest('#evgo')){showEV([].map.call(app.querySelectorAll('input[data-ck]:checked'),function(i){return i.dataset.ck}));return}
  if(t.closest('#evclose')||t.id==='evwrap'){closeEV();return}
});
/* ---------- 線圖：實際輸贏（綠）vs 全下期望值（紅），抽水前 ---------- */
var EVD=null;
function closeEV(){var w=$('evwrap');if(w)w.remove();document.body.style.overflow=''}
function showEV(ids){
  (EVD?Promise.resolve():jget('ev.json').then(function(d){EVD=d})).then(function(){
    ids=ids.slice().sort();var rows=[];ids.forEach(function(id){(EVD[id]||[]).forEach(function(r){rows.push(r)})});
    var a=[0],e=[0],kk=[0],sa=0,se=0,sk=0;rows.forEach(function(r){sa+=r[0];se+=r[1];sk+=r[0]-(r.length>2?r[2]:0);a.push(sa);e.push(se);kk.push(sk)});var rk=sa-sk;
    /* 12-22 Ian「設置框框可以勾選 可以自行勾選要的線」：每條線一個勾選框，Y 軸照勾的線重算；勾選記在這台瀏覽器 */
    var SER=[['a','evgn','g'],['e','evr','r'],['k','evbl','b']],DAT={a:a,e:e,k:kk},vis={a:1,e:1,k:1};
    try{var sv=JSON.parse(localStorage.getItem('pp_evl')||'null');if(sv&&(sv.a||sv.e||sv.k))vis=sv}catch(_){}
    function svgFor(){
    var on=SER.filter(function(x){return vis[x[0]]}),all=[0];on.forEach(function(x){all=all.concat(DAT[x[0]])});
    var W=640,H=340,L=60,Rm=12,T=14,B=34,lo=Math.min.apply(null,all),hi=Math.max.apply(null,all);
    if(hi-lo<1){hi+=1}var pad=(hi-lo)*0.06;lo-=pad;hi+=pad;var n=Math.max(1,a.length-1);
    function X(i){return L+(W-L-Rm)*i/n}function Y(v){return T+(H-T-B)*(hi-v)/(hi-lo)}
    function path(v){return v.map(function(y,i){return(i?'L':'M')+X(i).toFixed(1)+' '+Y(y).toFixed(1)}).join('')}
    var step=Math.pow(10,Math.floor(Math.log10((hi-lo)/4)));[1,2,5,10].some(function(m){if((hi-lo)/(step*m)<=6){step*=m;return true}});
    var grid='';for(var g=Math.ceil(lo/step)*step;g<=hi;g+=step){grid+='<line x1="'+L+'" x2="'+(W-Rm)+'" y1="'+Y(g)+'" y2="'+Y(g)+'" class="'+(Math.abs(g)<1e-9?'ev0':'evg')+'"/><text x="'+(L-6)+'" y="'+(Y(g)+4)+'" text-anchor="end">'+(g<0?'−':'')+'$'+Math.abs(Math.round(g))+'</text>'}
    var xt='',xs=Math.pow(10,Math.floor(Math.log10(n/4)));[1,2,5,10].some(function(m){if(n/(xs*m)<=6){xs*=m;return true}});
    for(var k=0;k<=n;k+=xs)xt+='<text x="'+X(k)+'" y="'+(H-B+18)+'" text-anchor="middle">'+k+'</text>';
    return '<svg class="evsvg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="累計輸贏線圖">'+grid+xt+
      '<text x="'+((L+W-Rm)/2)+'" y="'+(H-2)+'" text-anchor="middle">手數</text>'+
      on.slice().reverse().map(function(x){return'<path d="'+path(DAT[x[0]])+'" class="'+x[1]+'"/>'}).join('')+'</svg>'}
    function ck(k,c,t,v){return'<label class="evck"><input type="checkbox" data-evl="'+k+'"'+(vis[k]?' checked':'')+'><i class="evk '+c+'"></i>'+t+' <b class="'+cls(v)+'">'+usd(v)+'</b></label>'}
    var luck=sa-se;
    var lab=ids.map(function(id){return dayBy[id]?dayBy[id].label:id}).join('、');
    var adj=rows.filter(function(r){return r.length>3});
    var w=document.createElement('div');w.id='evwrap';w.className='evwrap';
    w.innerHTML='<div class="evbox" role="dialog" aria-modal="true" aria-label="線圖"><div class="evhd"><b>線圖・'+esc(lab)+'</b><button type="button" id="evclose" class="evx" aria-label="關閉">✕</button></div>'+
      '<div class="evleg" role="group" aria-label="要顯示的線">'+ck('a','g','實際輸贏',sa)+ck('e','r','全下期望值',se)+ck('k','b','扣水後（估）',sk)+'</div>'+
      '<div id="evplot">'+svgFor()+'</div>'+
      '<p class="sm">'+(luck>=0?'實際比期望值多 <b class="p">'+usd(luck,false)+'</b>：全下時運氣比平均好。':'實際比期望值少 <b class="m">'+usd(-luck,false)+'</b>：全下時運氣比平均差，這段是跑輸，不是打錯。')+'</p>'+
      '<p class="sm">抽水估計吃掉 <b class="m">'+usd(rk,false)+'</b>（藍線）。估法：你贏、有看到翻牌的底池，抽最終底池 4%、上限 $0.30；用 12-12、12-14 實測校正，誤差約 ±5%。</p>'+'<p class="mute sm">綠線、紅線是抽水前的數字。全下期望值＝牌還沒發完就全下、攤牌看得到對手的牌時，用勝率乘底池算「應該贏多少」；其他手跟實際一樣。'+
      (adj.length?'這段有 '+adj.length+' 手全下：'+adj.map(function(r){return'#'+r[3]+' '+usd(r[0])+'→'+usd(r[1])}).join('、'):'這段沒有全下的手。')+'</p></div>';
    w.addEventListener('change',function(ev){var t=ev.target;if(!t.dataset||!t.dataset.evl)return;
      vis[t.dataset.evl]=t.checked?1:0;if(!vis.a&&!vis.e&&!vis.k){vis[t.dataset.evl]=1;t.checked=true;return}   /* 至少留一條 */
      try{localStorage.setItem('pp_evl',JSON.stringify(vis))}catch(_){}
      $('evplot').innerHTML=svgFor()});
    document.body.appendChild(w);document.body.style.overflow='hidden';$('evclose').focus()})}
document.addEventListener('keydown',function(ev){if(ev.key==='Escape'&&$('evwrap'))closeEV()});
document.addEventListener('toggle',function(ev){
  var d=ev.target;if(!d||!d.id)return;
  if(d.id==='infodet'){infoOpen=d.open;if(d.open)drawInfo()}
  if(d.id==='tbdet'){try{localStorage.setItem('pp_tb',d.open?'1':'0')}catch(_){}}},true);
function onNav(){route(false).catch(function(e){app.innerHTML='<p class="mute">資料載入失敗：'+esc(e.message)+'。請重新整理。</p>'})}
window.addEventListener('hashchange',onNav);
window.addEventListener('popstate',function(){setTimeout(onNav,0)});
PPH.start=function(){onNav()};
})();
