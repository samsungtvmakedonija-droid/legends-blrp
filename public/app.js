(function(){
'use strict';
function $(id){return document.getElementById(id)}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function num(n){return Number(n||0).toLocaleString('de-DE')}
function money(n){return num(n)+' $'}
function dur(s){s=Math.max(0,Math.floor(Number(s)||0));var d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60);
  if(d>0)return d+' d '+h+' h';if(h>0)return h+' h '+m+' min';return m+' min'}
function clock(s){s=Math.max(0,Math.floor(s));var h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;
  return (h<10?'0':'')+h+':'+(m<10?'0':'')+m+':'+(x<10?'0':'')+x}
function dateStr(t){return t?new Date(t*1000).toLocaleDateString('de-DE'):''}
function safeUrl(u){return /^https:\/\/[^\s"'<>]+$/.test(u||'')||/^\/api\/img\/[a-f0-9]{24}$/.test(u||'')?u:''}

var path=location.pathname;
if(!/\/$/.test(path)&&!/\.[a-z0-9]+$/i.test(path))path+='/';
var API=(window.BL_API||path.replace(/[^\/]*$/,''))+'api/';
var TOKEN=null;try{TOKEN=localStorage.getItem('blt')}catch(e){}
function saveToken(t){TOKEN=t;try{if(t)localStorage.setItem('blt',t);else localStorage.removeItem('blt')}catch(e){}}
var user=null,BP=null,LB=[],SHOP=[],shopKey=null,bpTier='ALL',bpAll=false,JOBS=null,jobsAt=0,CFG={};

/* Kad je FiveM server ugašen, javni dijelovi sajta (shop, staff, poslovi, battle pass) se učitavaju iz fallback/*.json */
var FALLBACK={shop:1,staff:1,jobs:1,battlepass:1};
/* Zahtjev prema serveru. e.server = odgovor je stigao od našeg servera (JSON);
   bez toga je to kratki prekid (internet, Netlify zastoj) i NIKAD ne odjavljuje korisnika. */
function once(p,opt){
  return fetch(API+p,opt).then(function(r){
    return r.json().catch(function(){var e=new Error('Server trenutno nije dostupan.');e.status=r.status||502;e.transient=true;throw e})
     .then(function(d){if(!r.ok){var e=new Error(d&&d.error||'Greška');e.status=r.status;e.code=d&&d.code;e.server=true;e.transient=r.status>=500||r.status===429&&!d.code;throw e}return d})},
    function(){var e=new Error('Nema veze sa serverom.');e.status=0;e.transient=true;throw e});
}
function api(p,opt){opt=opt||{};opt.headers=opt.headers||{};if(TOKEN)opt.headers['X-Token']=TOKEN;
  var get=!opt.method||opt.method==='GET';
  var go=function(n){return once(p,opt).catch(function(e){
    // GET zahtjeve ponovi (do 2 puta) kod kratkog prekida
    if(get&&e.transient&&n<2)return new Promise(function(ok){setTimeout(ok,700*(n+1))}).then(function(){return go(n+1)});
    throw e})};
  return go(0).then(function(d){netState(true);return d}).catch(function(e){
    if(e.transient)netState(false);else netState(true);
    if(get&&FALLBACK[p]&&e.transient){
      return fetch('fallback/'+p+'.json',{cache:'no-cache'}).then(function(r){if(!r.ok)throw e;return r.json()}).then(function(d){d.offline=true;return d})}
    if(!e.status)e.message='Nema veze sa serverom. Provjeri internet, pokušavam ponovo…';
    throw e})}
// stvarno istekla prijava (server je to jasno rekao) -> jedino tada odjava
function authLost(e){return e&&e.status===401&&e.code==='auth'}
// mala traka na dnu dok traje prekid veze
var netBar=null,netBad=0;
// bez trake na ekranu: sajt tiho ponavlja zahtjeve; razlog se vidi samo u konzoli (F12) i na /api/health
function netState(ok){
  if(ok){netBad=0;return}
  netBad++;
  if(netBad===3&&window.console)console.warn('[Balkan Legends] Server ne odgovara. Otvori /api/health da vidiš razlog.');
}
function post(p,body,keepalive){var o={method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})};if(keepalive)o.keepalive=true;return api(p,o)}
window.BLApi={get:function(p){return api(p)},post:post,me:function(){return user?(user.name||user.email):''},meAvatar:function(){return user?user.picture||'':''}};
function avUrl(u){return /^(\/api\/avatar\/[a-f0-9]{40}\?v=[a-z0-9]+|https:\/\/[^\s"'<>]+)$/.test(u||'')?u:''}

/* ---------- modal ---------- */
var modal,box,btn,lastFocus=null;
function show(html){box.classList.remove('wide');box.innerHTML='<button class="x" type="button" aria-label="Zatvori" id="cl">×</button>'+html;
  $('cl').onclick=close_;if(!modal.classList.contains('open')){lastFocus=document.activeElement;modal.classList.add('open')}
  var f=box.querySelector('input,.btn');if(f)f.focus()}
function close_(){modal.classList.remove('open');if(lastFocus&&lastFocus.focus)lastFocus.focus()}

/* ---------- status + postavke ---------- */
function ext(u){return /^https?:/.test(u)?u:'https://'+u}
function status(){api('status').then(function(d){
  CFG=d;
  if(d.online===true){$('stState').innerHTML='<span class="dot"></span>Online';$('stPl').textContent=d.players+' / '+(d.max||'?')}
  else if(d.online===false){$('stState').innerHTML='<span class="dot off"></span>Offline';$('stPl').textContent='–'}
  else{$('stState').innerHTML='<span class="dot"></span>Uđi i igraj';$('stPl').textContent='–'}
  $('stReg').textContent=d.season||'–';
  if(d.join){var u=d.join.replace(/^https?:\/\//,'');$('joinBtn').href='fivem://connect/'+u;$('ftJoin').href='fivem://connect/'+u;$('ftJoin').textContent='Igraj: '+u;$('copyIp').textContent='Kopiraj '+u;$('copyIp').dataset.v=u}
  if(d.tagline)$('tagline').textContent=d.tagline;
  var an=$('announce');if(d.announcement){$('announceTxt').textContent=d.announcement;an.hidden=false}else an.hidden=true;
  [['discord',['discordBtn','dcBtn2']],['tiktok',['ttBtn']],['youtube',['ytBtn2','ytChannel']]].forEach(function(p){
    p[1].forEach(function(id){var el=$(id);if(d[p[0]]){el.href=ext(d[p[0]]);el.hidden=false}else el.hidden=true})});
}).catch(function(){$('stState').innerHTML='<span class="dot"></span>Uđi i igraj';$('stPl').textContent='–'})}

/* ---------- profil / prijava ---------- */
function setUserUI(){
  var pic=user&&avUrl(user.picture);
  btn.innerHTML=user?(pic?'<img class="hav" src="'+esc(pic)+'" alt="" referrerpolicy="no-referrer">':'')+esc((user.name||user.email).split(' ')[0])+(user.unreadTickets?'<span class="hdot" title="Nova poruka u tiketu"></span>':''):'Prijava';
  btn.setAttribute('aria-label',user&&user.unreadTickets?'Profil – imaš novu poruku u tiketu':'');
  $('adminBtn').hidden=!(user&&user.admin&&user.admin.panel);
  if(!user&&window.BLVoice&&BLVoice.active())BLVoice.leave();
  renderBp();renderOrgs();
}
function loadProfile(){
  if(!TOKEN){user=null;setUserUI();return Promise.resolve(false)}
  return api('profile').then(function(d){user=d;setUserUI();return true})
   .catch(function(e){
     // odjava SAMO kad server kaže da je prijava istekla; kod prekida zadrži korisnika i pokušaj kasnije
     if(authLost(e)){saveToken(null);user=null;setUserUI();return false}
     return !!user})}
var CONF=null,confP=null,gsiP=null,loginTab='login';
function conf(){if(CONF)return Promise.resolve(CONF);if(!confP)confP=api('config').then(function(c){CONF=c;return c}).catch(function(e){confP=null;throw e});return confP}
function gsi(){if(gsiP)return gsiP;
  gsiP=conf().then(function(c){if(!c.googleClientId)throw new Error('nogoogle');
    return new Promise(function(ok,no){if(window.google&&google.accounts&&google.accounts.id)return ok();
      var sc=document.createElement('script');sc.src='https://accounts.google.com/gsi/client';sc.async=true;sc.onload=function(){ok()};sc.onerror=function(){no(new Error('Google prijava se nije učitala (blokator reklama?). Koristi email i lozinku.'))};document.head.appendChild(sc)})
     .then(function(){google.accounts.id.initialize({client_id:c.googleClientId,callback:onGoogle,ux_mode:'popup',auto_select:false,cancel_on_tap_outside:true})})
  }).catch(function(e){gsiP=null;throw e});
  return gsiP}
function loggedIn(d){saveToken(d.token);return loadProfile().then(function(ok){if(!ok)throw new Error('Prijava nije uspjela. Pokušaj ponovo.');profileView()})}
function onGoogle(r){
  var m=$('msg');if(m){m.className='note';m.textContent='Prijava…'}
  post('login',{credential:r.credential}).then(loggedIn).catch(function(e){loginView(e.message||'Prijava nije uspjela.')})}
function loginView(msg,isErr){
  var reg=loginTab==='reg';
  show('<h2 id="mt">'+(reg?'Registracija':'Prijava')+'</h2>'+
   '<div class="tabs" role="tablist" style="margin:0 0 14px"><button class="tab" type="button" role="tab" aria-selected="'+!reg+'" id="tLog">Prijava</button><button class="tab" type="button" role="tab" aria-selected="'+reg+'" id="tReg">Novi nalog</button></div>'+
   (reg?'<label class="lbl" for="lName">Ime (ime lika ili nadimak)</label><input class="inp" id="lName" maxlength="60" autocomplete="nickname">':'')+
   '<label class="lbl" for="lMail">Email</label><input class="inp" id="lMail" type="email" maxlength="120" autocomplete="email" placeholder="ime@gmail.com">'+
   '<label class="lbl" for="lPw">Lozinka'+(reg?' (najmanje 8 znakova)':'')+'</label><input class="inp" id="lPw" type="password" maxlength="200" autocomplete="'+(reg?'new-password':'current-password')+'">'+
   '<button class="btn main block" type="button" id="go" style="margin-top:14px">'+(reg?'Napravi nalog':'Prijavi se')+'</button>'+
   (reg?'':'<p style="text-align:center;margin:10px 0 0"><button class="lnk" type="button" id="forgot">Zaboravljena lozinka?</button></p>')+
   '<div id="gwrap" hidden><div style="text-align:center;color:var(--mute);margin:14px 0 10px">ili</div><div id="gbtn" style="display:flex;justify-content:center;min-height:44px"></div></div>'+
   '<div class="note'+(isErr!==false&&msg?' err':'')+'" id="msg" role="status">'+esc(msg||(reg?'Nalog ti treba za zahtjeve iz shopa.':'Staff i admini se prijavljuju emailom i lozinkom koju im da osnivač.'))+'</div>');
  $('tLog').onclick=function(){loginTab='login';loginView()};$('tReg').onclick=function(){loginTab='reg';loginView()};
  function go(){var em=$('lMail').value.trim(),pw=$('lPw').value,m=$('msg');
    function err(t){m.className='note err';m.textContent=t}
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em))return err('Upiši ispravan email.');
    if(!pw)return err('Upiši lozinku.');
    if(reg&&pw.length<8)return err('Lozinka mora imati najmanje 8 znakova.');
    if(reg&&!$('lName').value.trim())return err('Upiši ime.');
    $('go').disabled=true;m.className='note';m.textContent='Prijava…';
    (reg?post('register',{email:em,password:pw,name:$('lName').value.trim()}):post('login-password',{email:em,password:pw}))
     .then(function(d){if(d&&d.verify)return checkEmailView(d.email);return loggedIn(d)})
     .catch(function(e){$('go').disabled=false;err(e.message||'Prijava nije uspjela.');
       if(e.code==='unverified')m.insertAdjacentHTML('beforeend','<br><button class="lnk" type="button" id="resend">Pošalji link za potvrdu ponovo</button>'),$('resend').onclick=function(){resend(em,m)}})}
  $('go').onclick=go;
  if($('forgot'))$('forgot').onclick=function(){
    var em=$('lMail').value.trim();
    // bez podešenog Gmaila: lozinku resetuje staff u admin panelu
    conf().then(function(c){if(c.emailVerify)forgotView(em);else forgotStaffView()}).catch(function(){forgotStaffView()})};
  [].forEach.call(box.querySelectorAll('.inp'),function(i){i.addEventListener('keydown',function(e){if(e.key==='Enter')go()})});
  gsi().then(function(){var el=$('gbtn');if(!el)return;$('gwrap').hidden=false;
    google.accounts.id.renderButton(el,{type:'standard',theme:'filled_black',size:'large',shape:'pill',text:'signin_with',locale:'bs',width:280})
  }).catch(function(e){if(e&&e.message!=='nogoogle'&&$('gwrap')){$('gwrap').hidden=false;$('gbtn').innerHTML='<small style="color:var(--mute)">'+esc(e.message)+'</small>'}});
}
/* ---------- potvrda emaila i nova lozinka ---------- */
function resend(em,m){
  m.className='note';m.textContent='Šaljem…';
  post('resend-verify',{email:em}).then(function(){m.className='note';m.textContent='Ako nalog čeka potvrdu, poslali smo novi link na '+em+'. Provjeri inbox i Spam.'})
   .catch(function(e){m.className='note err';m.textContent=e.message||'Greška.'})}
function checkEmailView(em){
  loginTab='login'; // sljedeći put prozor otvori na prijavi
  show('<div class="mailok">✉️</div><h2 id="mt" style="text-align:center">Provjeri email</h2>'+
   '<p style="color:var(--mute);text-align:center">Poslali smo link za potvrdu na<br><b style="color:var(--text)">'+esc(em)+'</b></p>'+
   '<ol class="steps"><li>Otvori email od <b>Balkan Legends Roleplay</b>.</li><li>Klikni <b>Potvrdi nalog</b>.</li><li>Automatski si prijavljen na sajtu.</li></ol>'+
   '<p style="color:var(--mute);font-size:13px">Nema emaila? Pogledaj u <b>Spam</b> / <b>Promocije</b> i sačekaj minut.</p>'+
   '<button class="btn block" type="button" id="cRes">Pošalji link ponovo</button><div class="note" id="cMsg"></div>');
  $('cRes').onclick=function(){resend(em,$('cMsg'))};
}
function forgotView(em){
  show('<h2 id="mt">Zaboravljena lozinka</h2><p style="color:var(--mute);margin:0">Upiši email naloga. Poslat ćemo ti link za novu lozinku.</p>'+
   '<label class="lbl" for="fMail">Email</label><input class="inp" id="fMail" type="email" maxlength="120" autocomplete="email" value="'+esc(em||'')+'">'+
   '<button class="btn main block" type="button" id="fGo" style="margin-top:14px">Pošalji link</button><button class="btn block" type="button" id="fBack" style="margin-top:8px">Nazad na prijavu</button><div class="note" id="fMsg"></div>');
  $('fBack').onclick=function(){loginTab='login';loginView()};
  $('fGo').onclick=function(){var b=this,m=$('fMsg'),v=$('fMail').value.trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)){m.className='note err';m.textContent='Upiši ispravan email.';return}
    b.disabled=true;m.className='note';m.textContent='Šaljem…';
    post('forgot',{email:v}).then(function(){b.disabled=false;m.className='note';m.textContent='Ako postoji nalog sa tim emailom, poslali smo link za novu lozinku. Provjeri inbox i Spam. Link važi 1 sat.'})
     .catch(function(e){b.disabled=false;m.className='note err';m.textContent=e.message||'Greška.'})};
}
function forgotStaffView(){
  var dc=$('discordBtn'),url=dc&&!dc.hidden&&safeUrl(dc.getAttribute('href'));
  show('<h2 id="mt">Zaboravljena lozinka</h2><p style="color:var(--mute);margin:0 0 12px">Nema problema, staff ti može postaviti novu lozinku.</p>'+
   '<ol class="steps"><li>Javi se staffu na Discordu (npr. u ticket kanalu).</li><li>Reci im <b>email</b> sa kojim si napravio nalog.</li><li>Staff ti postavi novu lozinku i pošalje ti je privatno.</li><li>Prijavi se i promijeni je u profilu ("Promijeni lozinku").</li></ol>'+
   (url?'<a class="btn main block" href="'+esc(url)+'" target="_blank" rel="noopener" style="margin-top:14px">Otvori Discord</a>':'')+
   '<button class="btn block" type="button" id="fBack" style="margin-top:8px">Nazad na prijavu</button>');
  $('fBack').onclick=function(){loginTab='login';loginView()};
}
function resetView(t){
  show('<h2 id="mt">Nova lozinka</h2><label class="lbl" for="rPw">Nova lozinka (najmanje 8 znakova)</label><input class="inp" id="rPw" type="password" autocomplete="new-password" maxlength="200">'+
   '<label class="lbl" for="rPw2">Ponovi lozinku</label><input class="inp" id="rPw2" type="password" autocomplete="new-password" maxlength="200">'+
   '<button class="btn main block" type="button" id="rGo" style="margin-top:14px">Sačuvaj i prijavi me</button><div class="note" id="rMsg"></div>');
  $('rGo').onclick=function(){var b=this,m=$('rMsg'),a=$('rPw').value,c=$('rPw2').value;
    function err(x){m.className='note err';m.textContent=x}
    if(a.length<8)return err('Lozinka mora imati najmanje 8 znakova.');if(a!==c)return err('Lozinke se ne poklapaju.');
    b.disabled=true;post('reset',{t:t,password:a}).then(function(d){saveToken(d.token);return loadProfile()}).then(function(){
      show('<h2 id="mt">Lozinka promijenjena</h2><p style="color:var(--mute)">Prijavljen si sa novom lozinkom.</p>')})
     .catch(function(e){b.disabled=false;err(e.message||'Link je istekao. Zatraži novi.')})};
}
// linkovi iz emaila dolaze kao #potvrda=ok&login=… ili #reset=…
function handleHash(){
  var h=location.hash.replace(/^#/,'');if(!/(^|&)(potvrda|reset)=/.test(h))return false;
  var p={};h.split('&').forEach(function(kv){var i=kv.indexOf('=');if(i>0)p[kv.slice(0,i)]=decodeURIComponent(kv.slice(i+1))});
  try{history.replaceState(null,'',location.pathname+location.search)}catch(e){location.hash=''}
  if(p.reset){resetView(p.reset);return true}
  if(p.potvrda==='ok'&&p.login){saveToken(p.login);loadProfile().then(function(){
    show('<div class="mailok">✅</div><h2 id="mt" style="text-align:center">Nalog potvrđen!</h2><p style="color:var(--mute);text-align:center">Dobrodošao, <b style="color:var(--text)">'+esc(user?user.name:'')+'</b>. Sada si prijavljen i možeš u voice, slati prijave i tikete.</p><button class="btn main block" type="button" id="okGo">Super</button>');
    $('okGo').onclick=close_});return true}
  show('<h2 id="mt">Link nije ispravan</h2><p style="color:var(--mute)">Link za potvrdu je istekao ili je već iskorišten. Ako si već potvrdio nalog, samo se prijavi. Inače napravi nalog ponovo ili zatraži novi link.</p><button class="btn main block" type="button" id="okLog">Prijava</button>');
  $('okLog').onclick=function(){loginTab='login';loginView()};
  return true;
}

function pwView(){
  show('<h2 id="mt">Promjena lozinke</h2><label class="lbl" for="pOld">Stara lozinka</label><input class="inp" id="pOld" type="password" autocomplete="current-password">'+
   '<label class="lbl" for="pNew">Nova lozinka (najmanje 8 znakova)</label><input class="inp" id="pNew" type="password" autocomplete="new-password">'+
   '<button class="btn main block" type="button" id="pGo" style="margin-top:14px">Sačuvaj</button><button class="btn block" type="button" id="pBack" style="margin-top:8px">Nazad</button><div class="note" id="pMsg"></div>');
  $('pBack').onclick=profileView;
  $('pGo').onclick=function(){var m=$('pMsg'),nw=$('pNew').value;if(nw.length<8){m.className='note err';m.textContent='Nova lozinka mora imati najmanje 8 znakova.';return}
    post('password',{old:$('pOld').value,password:nw}).then(function(){m.className='note';m.textContent='Lozinka je promijenjena.'}).catch(function(e){m.className='note err';m.textContent=e.message||'Greška.'})};
}
var ST={pending:'Na čekanju',approved:'Odobreno',rejected:'Odbijeno',completed:'Isporučeno'};
function profileView(){
  if(!user){loginView();return}
  var orders=(user.orders||[]).map(function(o){return '<li><span>#'+Number(o.id)+' '+esc(o.product)+(o.char_name?' · '+esc(o.char_name):'')+(o.note?'<br><small style="color:var(--mute)">'+esc(o.note)+'</small>':'')+'</span><b>'+esc(ST[o.status]||o.status)+'</b></li>'}).join('');
  var pic=avUrl(user.picture);
  var adm=user.admin&&user.admin.panel?'<button class="btn main block" type="button" id="openAdm" style="margin-bottom:10px">Otvori admin panel ('+esc(user.admin.title||'Staff')+')</button>':'';
  show('<div class="phead"><label class="pav" title="Promijeni profilnu sliku">'+(pic?'<img src="'+esc(pic)+'" alt="Profilna slika" referrerpolicy="no-referrer">':'<span>'+esc((user.name||user.email).charAt(0).toUpperCase())+'</span>')+
     '<input type="file" id="avFile" accept="image/*" hidden><i>📷</i></label>'+
   '<div><h2 id="mt" style="margin:0">'+esc(user.name||user.email)+'</h2><div style="color:var(--mute)">'+esc(user.email)+'</div>'+
   '<div class="pbtns"><button class="lnk" type="button" id="avPick">'+(pic?'Promijeni sliku':'Dodaj profilnu sliku')+'</button>'+(user.hasAvatar?' · <button class="lnk" type="button" id="avDel">Ukloni sliku</button>':'')+
   ' · <button class="lnk" type="button" id="nmPick">Promijeni ime</button></div>'+
   (user.nextChange&&!(user.admin&&user.admin.founder)?'<div class="pbtns" style="margin-top:2px">Ime možeš ponovo promijeniti '+esc(fmtDay(user.nextChange))+'.</div>':'')+
   '<div class="note" id="avMsg" style="margin:4px 0 0"></div></div></div>'+
   (user.admin&&user.admin.panel?'<div class="row"><span>Uloga</span><b>'+esc(user.admin.title||'Staff')+'</b></div>':'')+
   rolesHtml()+appsHtml()+ticketsHtml()+
   (orders?'<p style="margin:12px 0 0;font-weight:600">Moji zahtjevi iz shopa</p><ul class="own">'+orders+'</ul>':'')+adm+
   '<button class="btn block" type="button" id="pVoice" style="margin-bottom:10px">🎙 Voice sobe</button>'+
   (user.via==='pw'?'<button class="btn block" type="button" id="chpw" style="margin-bottom:10px">Promijeni lozinku</button>':'')+
   '<button class="btn block" type="button" id="out">Odjavi se</button>');
  if($('chpw'))$('chpw').onclick=pwView;
  $('avPick').onclick=function(){$('avFile').click()};
  $('nmPick').onclick=nameView;
  $('avFile').onchange=function(){var f=this.files&&this.files[0];this.value='';if(f)uploadAvatar(f)};
  if($('avDel'))$('avDel').onclick=function(){post('avatar',{remove:true}).then(function(){return loadProfile()}).then(profileView).catch(function(e){avMsg(e.message,true)})};
  $('pVoice').onclick=function(){close_();BLVoice.open()};
  [].forEach.call(box.querySelectorAll('[data-tk]'),function(b){b.onclick=function(){ticketView(Number(b.getAttribute('data-tk')))}});
  if($('newTk'))$('newTk').onclick=newTicketView;
  [].forEach.call(box.querySelectorAll('[data-room]'),function(b){b.onclick=function(){close_();BLVoice.open(b.getAttribute('data-room'))}});
  if($('openAdm'))$('openAdm').onclick=function(){close_();openAdmin()};
  $('out').onclick=function(){var t=TOKEN;if(t)fetch(API+'logout',{method:'POST',headers:{'X-Token':t}}).catch(function(){});
    try{google.accounts.id.disableAutoSelect()}catch(e){}
    user=null;saveToken(null);setUserUI();close_()};
}

/* ---------- admin panel (isti kod kao in-game) ---------- */
function openAdmin(){
  if(!user||!user.admin||!user.admin.panel)return;
  var w=$('adminWrap');w.hidden=false;document.body.style.overflow='hidden';
  function rpc(action,data){return post('admin',{action:action,data:data||{}}).then(function(r){return r.data}).catch(function(e){
    if(authLost(e)){closeAdmin();saveToken(null);user=null;setUserUI()}throw e})}
  window.BLAdmin.mount($('adminRoot'),{rpc:rpc,me:user.admin,mode:'web',onClose:closeAdmin});
}
function closeAdmin(){$('adminWrap').hidden=true;document.body.style.overflow='';$('adminRoot').innerHTML='';
  loadNews();loadVideos();loadShop();loadStaff();loadJobs();loadBp();loadCity();loadOrgs();status()}

/* ---------- slike: otvori fajl (i sa telefona), ispravi rotaciju, smanji i pošalji ---------- */
var HEIC_MSG='Ovaj format slike (npr. HEIC sa iPhone-a) browser ne može otvoriti. Pošalji JPG/PNG ili screenshot. Na iPhone-u: Podešavanja → Kamera → Formati → "Najkompatibilnije".';
function openImage(file){
  return new Promise(function(ok,no){
    if(!file)return no(new Error('Nije izabrana slika.'));
    var isImg=/^image\//.test(file.type||'')||/\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(file.name||'');
    if(!isImg)return no(new Error('Izaberi sliku (JPG, PNG, WEBP…).'));
    if(file.size>25*1024*1024)return no(new Error('Slika je prevelika (najviše 25 MB).'));
    function viaImg(){var url=URL.createObjectURL(file),img=new Image();
      img.onload=function(){URL.revokeObjectURL(url);ok(img)};img.onerror=function(){URL.revokeObjectURL(url);no(new Error(HEIC_MSG))};img.src=url}
    if(window.createImageBitmap){createImageBitmap(file,{imageOrientation:'from-image'}).then(ok).catch(viaImg)}else viaImg();
  });
}
// maxSide: najveća strana; square: izreži kvadrat iz sredine (profilna)
function imageToData(img,maxSide,square){
  var W=img.naturalWidth||img.width,H=img.naturalHeight||img.height;
  if(!W||!H)throw new Error('Slika je prazna ili oštećena.');
  var sx=0,sy=0,sw=W,sh=H;
  if(square){var side=Math.min(W,H);sx=(W-side)/2;sy=(H-side)/2;sw=sh=side}
  var sc=Math.min(1,maxSide/Math.max(sw,sh)),q=0.86,data;
  for(var i=0;i<5;i++){
    var c=document.createElement('canvas');c.width=Math.max(1,Math.round(sw*sc));c.height=Math.max(1,Math.round(sh*sc));
    var x=c.getContext('2d');x.fillStyle='#0b1a38';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';x.drawImage(img,sx,sy,sw,sh,0,0,c.width,c.height);
    data=c.toDataURL('image/jpeg',q);
    if(data.length*0.75<1500000)return data;
    q-=0.12;sc*=0.8; // prevelika -> smanji
  }
  return data;
}
function uploadImage(file,purpose,maxSide){
  return openImage(file).then(function(img){return post('upload',{image:imageToData(img,maxSide||1600,false),purpose:purpose})}).then(function(d){return d.url});
}
window.BLImg={upload:uploadImage,safe:safeUrl};

/* ---------- profilna slika: kvadrat 256x256 ---------- */
function avMsg(t,err){var m=$('avMsg');if(m){m.className='note'+(err?' err':'');m.textContent=t||''}}
function uploadAvatar(file){
  avMsg('Učitavanje slike…');
  openImage(file).then(function(img){return post('avatar',{image:imageToData(img,256,true)})})
   .then(function(){return loadProfile()}).then(function(){profileView();avMsg('Profilna slika je sačuvana.')})
   .catch(function(e){avMsg(e.message||'Slika nije sačuvana.',true)});
}

/* ---------- promjena imena (jednom u 10 dana) ---------- */
function fmtDay(t){return new Date(t*1000).toLocaleDateString('de-DE')}
function nameView(){
  var wait=user.nextChange&&!(user.admin&&user.admin.founder);
  show('<h2 id="mt">Promjena imena</h2><p style="color:var(--mute);margin:0">Ime možeš promijeniti <b style="color:var(--text)">jednom u 10 dana</b>. Ime mora biti jedinstveno (3–24 znaka: slova, brojevi, razmak, . _ -).</p>'+
   '<label class="lbl" for="nmIn">Novo ime</label><input class="inp" id="nmIn" maxlength="24" value="'+esc(user.name||'')+'" autocomplete="nickname"'+(wait?' disabled':'')+'>'+
   (wait?'<div class="note err">Sljedeća promjena moguća: <b>'+esc(fmtDay(user.nextChange))+'</b>.</div>':'')+
   '<button class="btn main block" type="button" id="nmGo" style="margin-top:14px"'+(wait?' disabled':'')+'>Sačuvaj ime</button><button class="btn block" type="button" id="nmBack" style="margin-top:8px">Nazad</button><div class="note" id="nmMsg"></div>');
  $('nmBack').onclick=profileView;
  function go(){var b=$('nmGo'),m=$('nmMsg'),v=$('nmIn').value.trim();
    if(v.length<3){m.className='note err';m.textContent='Ime mora imati najmanje 3 znaka.';return}
    b.disabled=true;
    post('name',{name:v}).then(function(){return loadProfile()}).then(function(){profileView()})
     .catch(function(e){b.disabled=false;m.className='note err';m.textContent=e.message||'Ime nije promijenjeno.'})}
  $('nmGo').onclick=go;$('nmIn').addEventListener('keydown',function(e){if(e.key==='Enter')go()});
}

/* ---------- rolovi i tiketi (profil) ---------- */
function roleChip(r){var c=/^#[0-9a-f]{6}$/i.test(r.color||'')?r.color:'#4aa8ff';return '<span class="rchip" style="--rc:'+c+'">'+esc(r.name)+'</span>'}
function rolesHtml(){var r=user&&user.roles||[];return r.length?'<div class="rchips">'+r.map(roleChip).join('')+'</div>':''}
function ticketsHtml(){
  var t=user&&user.tickets||[];
  return '<div class="ptk"><p style="margin:12px 0 6px;font-weight:600">Tiketi'+(user.unreadTickets?' <span class="ubadge">'+Number(user.unreadTickets)+' novo</span>':'')+'</p>'+
   (t.length?'<ul class="own tklist">'+t.map(function(x){return '<li><button type="button" class="tkrow'+(x.unread?' unread':'')+'" data-tk="'+Number(x.id)+'"><span>#'+Number(x.id)+' '+esc(x.subject)+'</span><b class="'+(x.status==='open'?'ok':'')+'">'+(x.unread?'● nova poruka':x.status==='open'?'otvoren':'zatvoren')+'</b></button></li>'}).join('')+'</ul>':'<p style="color:var(--mute);margin:0 0 8px">Nemaš tiketa. Kad ti se prihvati prijava, ovdje se otvori tiket sa osnivačem i vođom staffa.</p>')+
   '<button class="btn block" type="button" id="newTk" style="margin-bottom:10px">✉ Otvori tiket (pomoć od staffa)</button></div>'}
function newTicketView(){
  show('<h2 id="mt">Novi tiket</h2><p style="color:var(--mute);margin:0">Piši staffu (osnivač i vođa staffa). Odgovor stiže u ovaj tiket.</p>'+
   '<label class="lbl" for="tkS">Naslov *</label><input class="inp" id="tkS" maxlength="120" placeholder="npr. Problem sa vozilom">'+
   '<label class="lbl" for="tkT">Poruka *</label><textarea class="inp" id="tkT" maxlength="2000" rows="5"></textarea>'+
   '<button class="btn main block" type="button" id="tkGo" style="margin-top:14px">Otvori tiket</button><button class="btn block" type="button" id="tkBack" style="margin-top:8px">Nazad</button><div class="note" id="tkMsg"></div>');
  $('tkBack').onclick=profileView;
  $('tkGo').onclick=function(){var b=this,m=$('tkMsg');b.disabled=true;
    post('tickets',{subject:$('tkS').value.trim(),text:$('tkT').value.trim()}).then(function(d){return loadProfile().then(function(){ticketView(d.id)})})
     .catch(function(e){b.disabled=false;m.className='note err';m.textContent=e.message||'Greška.'})};
}
function ticketView(id){
  show('<div id="tkHost"></div>');box.classList.add('wide');
  mountTicket($('tkHost'),id,{onBack:function(){box.classList.remove('wide');loadProfile().then(profileView)}});
}
/* chat tiketa: koristi ga i igrač (profil) i staff (admin panel) */
function mountTicket(el,id,opt){
  opt=opt||{};var last=0,timer=null,info=null,busy=false;
  el.innerHTML='<div class="tk"><div class="tkhead"><button class="lnk tkback" type="button">← Nazad</button><div class="tkt"><b class="tktitle">Tiket #'+Number(id)+'</b><small class="tksub"></small></div><span class="tkact"></span></div>'+
    '<div class="tkmsgs" role="log" aria-live="polite"><div class="tkempty">Učitavanje…</div></div>'+
    '<div class="tkprev" hidden><img alt="Slika za slanje"><button type="button" class="tkrm" aria-label="Ukloni sliku">×</button><span></span></div>'+
    '<form class="tkform"><label class="btn tkattach" title="Dodaj sliku" aria-label="Dodaj sliku">📷<input type="file" accept="image/*" hidden></label><textarea rows="2" maxlength="2000" placeholder="Napiši poruku… (Enter šalje, Shift+Enter novi red)" aria-label="Poruka"></textarea><button class="btn main" type="submit">Pošalji</button></form><div class="note tkerr"></div></div>';
  var q=function(s){return el.querySelector(s)},list=q('.tkmsgs'),form=q('.tkform'),ta=q('textarea'),err=q('.tkerr'),prev=q('.tkprev'),pending=null;
  q('.tkattach input').onchange=function(){var f=this.files&&this.files[0];this.value='';if(!f)return;
    prev.hidden=false;prev.querySelector('span').textContent='Učitavanje slike…';prev.querySelector('img').removeAttribute('src');pending='busy';
    uploadImage(f,'ticket',1600).then(function(u){pending=u;prev.querySelector('img').src=u;prev.querySelector('span').textContent='Slika je spremna – klikni Pošalji.'})
     .catch(function(e){pending=null;prev.hidden=true;err.className='note err tkerr';err.textContent=e.message||'Slika nije učitana.'})};
  q('.tkrm').onclick=function(){pending=null;prev.hidden=true};
  q('.tkback').onclick=function(){stop();if(opt.onBack)opt.onBack()};
  function stop(){if(timer){clearInterval(timer);timer=null}}
  function fmt(t){var d=new Date(t*1000);return d.toLocaleDateString('de-DE')+' '+d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})}
  function msgHtml(m){
    if(m.system)return '<div class="tkm sys">'+esc(m.text)+' · '+fmt(m.t)+'</div>';
    var av=avUrl(m.avatar);
    return '<div class="tkm'+(m.mine?' mine':'')+(m.staff?' staff':'')+'">'+
      '<span class="tkav">'+(av?'<img src="'+esc(av)+'" alt="">':esc((m.name||'?').charAt(0).toUpperCase()))+'</span>'+
      '<div class="tkb"><div class="tkn">'+esc(m.name)+(m.staff?' <span class="vtag staff">Staff</span>':'')+' <time>'+fmt(m.t)+'</time></div>'+
      (safeUrl(m.image)?'<a href="'+esc(m.image)+'" target="_blank" rel="noopener"><img class="tkimg" src="'+esc(m.image)+'" alt="Slika" loading="lazy"></a>':'')+
      (m.text?'<div class="tkx">'+esc(m.text)+'</div>':'')+'</div></div>'}
  function load(){
    if(!document.body.contains(el)){stop();return}
    if(busy)return;busy=true;
    api('ticket/'+id+'?since='+last).then(function(d){err.textContent='';
      info=d.ticket;
      q('.tktitle').textContent='#'+info.id+' '+info.subject;
      q('.tksub').textContent=(opt.staff?info.ownerName+' ('+info.owner+') · ':'')+(info.status==='open'?'Otvoren':'Zatvoren');
      var closed=info.status!=='open';form.hidden=closed;
      if(closed&&!q('.tkclosed'))form.insertAdjacentHTML('afterend','<div class="note tkclosed">Tiket je zatvoren.</div>');
      if(!closed&&q('.tkclosed'))q('.tkclosed').remove();
      if(opt.actions)opt.actions(q('.tkact'),info,refresh);
      if(d.messages.length){
        var atBottom=list.scrollHeight-list.scrollTop-list.clientHeight<60||last===0;
        if(last===0)list.innerHTML='';
        list.insertAdjacentHTML('beforeend',d.messages.map(msgHtml).join(''));
        last=d.messages[d.messages.length-1].id;
        if(atBottom)list.scrollTop=list.scrollHeight;
      }else if(last===0)list.innerHTML='<div class="tkempty">Još nema poruka.</div>';
    }).catch(function(e){err.className='note err tkerr';err.textContent=e.message||'Greška.';if(authLost(e)||(e.server&&e.status===404))stop()})
    .then(function(){busy=false});
  }
  function refresh(){last=0;load()}
  form.onsubmit=function(e){e.preventDefault();var t=ta.value.trim();
    if(pending==='busy'){err.className='note tkerr';err.textContent='Sačekaj da se slika učita.';return}
    if(!t&&!pending)return;
    var b=form.querySelector('button[type=submit]');b.disabled=true;err.textContent='';
    post('ticket/'+id+'/msg',{text:t,image:pending||''}).then(function(){ta.value='';pending=null;prev.hidden=true;load()}).catch(function(e){err.className='note err tkerr';err.textContent=e.message||'Poruka nije poslana.'}).then(function(){b.disabled=false;ta.focus()})};
  ta.addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();form.requestSubmit?form.requestSubmit():form.onsubmit(e)}});
  load();timer=setInterval(load,4000);
  return {stop:stop,refresh:refresh};
}
window.BLTicket={mount:mountTicket};

/* ---------- moje prijave (profil) ---------- */
var AST={pending:'Na čekanju',accepted:'Primljen',rejected:'Odbijen'};
function appsHtml(){
  var a=user&&user.apps||[];if(!a.length)return '';
  return '<p style="margin:12px 0 0;font-weight:600">Moje prijave</p><ul class="own">'+a.map(function(x){
    return '<li><span>#'+Number(x.id)+' '+esc(x.type==='staff'?'Staff':x.org_name)+(x.note?'<br><small style="color:var(--mute)">'+esc(x.note)+'</small>':'')+
      (x.interview&&x.status==='pending'?'<br><button class="btn main" type="button" data-room="'+esc(x.room)+'" style="margin-top:8px">🎙 Pozvan si na razgovor – uđi u voice</button>':'')+
      '</span><b class="ast '+esc(x.status)+'">'+esc(AST[x.status]||x.status)+'</b></li>'}).join('')+'</ul>'}

/* ---------- vijesti iz grada ---------- */
function loadCity(){return api('citynews').then(function(d){
  var n=d.news||[];$('grad').hidden=!n.length;
  [].forEach.call(document.querySelectorAll('[data-sec=grad]'),function(a){a.hidden=!n.length});
  var br=n.filter(function(x){return x.breaking})[0];
  $('cityBreaking').hidden=!br;if(br)$('cityBreaking').innerHTML='<b>HITNO</b><span>'+esc(br.title)+'</span>';
  $('cityGrid').innerHTML=n.map(function(p){var img=safeUrl(p.image);
    return '<article class="card post city">'+(img?'<img src="'+esc(img)+'" alt="" loading="lazy" referrerpolicy="no-referrer">':'')+
     '<div class="in"><div class="meta"><span class="ccat">'+esc(p.cat)+'</span>'+(p.breaking?'<span class="pin">Hitno</span>':'')+(p.pinned?'<span class="pin">★</span>':'')+'<span>'+esc(dateStr(p.t))+'</span></div>'+
     '<h3>'+esc(p.title)+'</h3><p class="body">'+esc(p.body)+'</p><div class="rep">Piše: '+esc(p.reporter)+'</div></div></article>'}).join('');
}).catch(function(){})}

/* ---------- prijave: staff i organizacije ---------- */
var ORGS=null;
function loadOrgs(){return api('orgs').then(function(d){ORGS=d;renderOrgs()}).catch(function(){
  if($('orgGrid'))$('orgGrid').innerHTML='<div class="empty">Prijave trenutno nisu dostupne.</div>'})}
function renderOrgs(){
  if(!ORGS||!$('orgGrid'))return;
  var so=ORGS.staffOpen;
  $('staffApply').innerHTML='<span class="tag '+(so?'green':'')+'">'+(so?'Otvoreno':'Zatvoreno')+'</span><h3>Prijava za staff</h3><p>Želiš pomagati igračima i paziti na pravila? Popuni prijavu, a ako uđeš u uži izbor, zovemo te na razgovor u voice.</p>'+
    '<button class="btn main" type="button" id="applyStaff"'+(so?'':' disabled')+'>'+(so?'Prijavi se za staff':'Prijave su zatvorene')+'</button>';
  if(so)$('applyStaff').onclick=function(){applyView('staff')};
  var o=ORGS.orgs||[];
  $('orgGrid').innerHTML=o.length?o.map(function(x){
    return '<div class="card org'+(x.open?'':' closed')+'"><span class="tag '+(x.open?'green':'')+'">'+(x.open?'Prijave otvorene':'Zatvoreno')+'</span>'+(x.kind?'<div class="loc">'+esc(x.kind)+'</div>':'')+
      '<h3>'+esc(x.name)+'</h3><p>'+esc(x.desc||'')+'</p>'+(x.open?'<button class="btn" type="button" data-org="'+Number(x.id)+'">Prijavi se</button>':'')+'</div>'}).join(''):'<div class="empty">Trenutno nema organizacija.</div>';
  [].forEach.call($('orgGrid').querySelectorAll('[data-org]'),function(b){b.onclick=function(){
    var id=Number(b.getAttribute('data-org'));applyView('org',o.filter(function(x){return x.id===id})[0])}});
}
function applyView(type,org){
  if(!user){loginView('Prijavi se ili napravi nalog da bi poslao prijavu.',false);return}
  var f=function(id,label,ph,max,area,req){return '<label class="lbl" for="'+id+'">'+label+(req?' *':'')+'</label>'+(area?'<textarea class="inp" id="'+id+'" maxlength="'+max+'" rows="4" placeholder="'+esc(ph)+'"></textarea>':'<input class="inp" id="'+id+'" maxlength="'+max+'" placeholder="'+esc(ph)+'">')};
  show('<h2 id="mt">'+(type==='staff'?'Prijava za staff':'Prijava: '+esc(org.name))+'</h2><p style="color:var(--mute);margin:0">Odgovaraj iskreno. Polja sa * su obavezna.</p>'+
    f('aChar','Ime lika u igri','npr. Marko Marković',60,false,true)+
    '<div class="two">'+f('aAge','Godine (stvarne)','npr. 19',3,false,true)+f('aDc','Discord','npr. marko123',60,false,true)+'</div>'+
    (type==='staff'?f('aAct','Koliko si aktivan?','npr. svaki dan 4-5 sati, vikendom više',80,false,true):'')+
    f('aExp',type==='staff'?'Iskustvo u staffu (drugi serveri, Discord…)':'RP iskustvo','Gdje si igrao, šta si radio…',1000,true,false)+
    f('aWhy',type==='staff'?'Zašto baš ti? Kako bi riješio svađu dva igrača?':'Zašto želiš u ovu organizaciju?','Najmanje par rečenica…',1500,true,true)+
    '<button class="btn main block" type="button" id="aSend" style="margin-top:16px">Pošalji prijavu</button><div class="note" id="aMsg">Odgovor vidiš u svom profilu. Ako te pozovemo na razgovor, tamo se pojavi dugme za voice.</div>');
  $('aSend').onclick=function(){var b=this,m=$('aMsg');
    var ans={char:$('aChar').value.trim(),age:$('aAge').value.trim(),discord:$('aDc').value.trim(),exp:$('aExp').value.trim(),why:$('aWhy').value.trim()};
    if(type==='staff')ans.active=$('aAct').value.trim();
    function err(t){m.className='note err';m.textContent=t}
    if(!ans.char||!ans.age||!ans.discord||!ans.why||(type==='staff'&&!ans.active))return err('Popuni sva polja sa *.');
    if(!/^\d{1,2}$/.test(ans.age))return err('Godine upiši brojem.');
    if(ans.why.length<30)return err('Napiši malo više o tome zašto se prijavljuješ (bar 30 znakova).');
    b.disabled=true;
    post('apply',{type:type,orgId:org&&org.id,answers:ans}).then(function(d){
      show('<h2 id="mt">Prijava poslana</h2><p style="color:var(--mute)">Broj prijave <b style="color:var(--text)">#'+Number(d.id)+'</b>. Status pratiš u svom profilu (klik na svoje ime gore desno).</p>');
      loadProfile()}).catch(function(e){b.disabled=false;err(e.message||'Slanje nije uspjelo.')})};
}

/* ---------- prijedlog videa ---------- */
function suggestView(){
  if(!user){loginView('Prijavi se da bi predložio video.',false);return}
  show('<h2 id="mt">Predloži video</h2><p style="color:var(--mute);margin:0">Snimio si nešto sa servera? Pošalji link, a staff ga objavi na sajtu.</p>'+
   '<label class="lbl" for="sUrl">YouTube link *</label><input class="inp" id="sUrl" type="url" placeholder="https://www.youtube.com/watch?v=…">'+
   '<label class="lbl" for="sNote">Poruka staffu (opciono)</label><input class="inp" id="sNote" maxlength="300">'+
   '<button class="btn main block" type="button" id="sGo" style="margin-top:14px">Pošalji</button><div class="note" id="sMsg"></div>');
  $('sGo').onclick=function(){var b=this,m=$('sMsg');b.disabled=true;
    post('suggest-video',{url:$('sUrl').value.trim(),note:$('sNote').value.trim()}).then(function(d){m.className='note';m.textContent='Poslano: '+d.title+'. Staff će ga pregledati.'})
     .catch(function(e){b.disabled=false;m.className='note err';m.textContent=e.message||'Greška.'})};
}

/* ---------- novosti ---------- */
function loadNews(){return api('news').then(function(d){
  var n=d.news||[];$('novosti').hidden=!n.length;
  [].forEach.call(document.querySelectorAll('[data-sec=novosti]'),function(a){a.hidden=!n.length});
  $('newsGrid').innerHTML=n.map(function(p){var img=safeUrl(p.image);
    return '<article class="card post">'+(img?'<img src="'+esc(img)+'" alt="" loading="lazy" referrerpolicy="no-referrer">':'')+
     '<div class="in"><div class="meta">'+(p.pinned?'<span class="pin">★ Zakačeno</span>':'')+'<span>'+esc(dateStr(p.t))+'</span></div><h3>'+esc(p.title)+'</h3><p class="body">'+esc(p.body)+'</p></div></article>'}).join('')
 }).catch(function(){})}

/* ---------- videi ---------- */
function vplay(id,title,cls){return '<button class="vplay '+(cls||'')+'" type="button" data-yt="'+esc(id)+'" aria-label="Pokreni video: '+esc(title)+'"><img src="https://i.ytimg.com/vi/'+esc(id)+'/hqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer"></button>'}
function loadVideos(){return api('videos').then(function(d){
  var v=d.videos||[];$('videi').hidden=!v.length;
  [].forEach.call(document.querySelectorAll('[data-sec=videi]'),function(a){a.hidden=!v.length});
  if(!v.length)return;
  var f=v[0],rest=v.slice(1);
  $('videoFeat').innerHTML='<div class="vfeat">'+vplay(f.yt_id,f.title)+'<div><div class="tag purple">'+(f.featured?'Istaknuto':'Najnovije')+'</div><h3>'+esc(f.title)+'</h3>'+(f.descr?'<p>'+esc(f.descr)+'</p>':'')+'<p><a class="btn ghost" target="_blank" rel="noopener" href="https://www.youtube.com/watch?v='+esc(f.yt_id)+'">Otvori na YouTube-u</a></p></div></div>';
  $('videoGrid').innerHTML=rest.map(function(x){return '<div class="vcard">'+vplay(x.yt_id,x.title)+'<h3>'+esc(x.title)+'</h3>'+(x.descr?'<p>'+esc(x.descr)+'</p>':'')+'</div>'}).join('');
 }).catch(function(){})}
document.addEventListener('click',function(e){
  var b=e.target.closest&&e.target.closest('.vplay[data-yt]');if(!b||b.classList.contains('playing'))return;
  var id=b.getAttribute('data-yt');if(!/^[\w-]{11}$/.test(id))return;
  b.classList.add('playing');b.innerHTML='<iframe src="https://www.youtube-nocookie.com/embed/'+id+'?autoplay=1&rel=0" title="YouTube video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>'});

/* ---------- battle pass ---------- */
function parseDate(s){if(!s)return null;var d=new Date(String(s).replace(' ','T'));return isNaN(d)?null:d}
function loadBp(){return api('battlepass').then(function(d){BP=d;LB=d.leaderboard||[];renderBp();renderLb()}).catch(function(){
  $('bpLead').textContent='Podaci o Battle Passu trenutno nisu dostupni.'})}
function renderBp(){
  if(!BP||!BP.config){return}
  $('battlepass').hidden=BP.config.enabled===false;[].forEach.call(document.querySelectorAll('a[href="#battlepass"]'),function(a){a.hidden=BP.config.enabled===false});
  var c=BP.config,hours=Math.round(c.secondsPerLevel/3600*10)/10,r=c.rewards||[];
  var total=0;for(var i=0;i<r.length;i++)total+=Number(r[i].amount||0);
  $('bpSeason').textContent='Battle Pass · '+(c.season||'Sezona');
  $('bpLead').textContent='Svakih '+hours+' h igre otključava jedan nivo. Nagrada ('+(c.account==='bank'?'u banku':'u gotovinu')+') '+(c.autoClaim?'stiže automatski kad pređeš nivo.':'se preuzima u pauza meniju (ESC).');
  var end=parseDate(c.seasonEnd),left='';
  if(end){var ms=end-Date.now();left=ms>0?Math.ceil(ms/86400000)+' d':'Završena'}
  $('bpFacts').innerHTML=
   '<div class="fact"><b>'+c.maxLevel+'</b><span>nivoa u sezoni</span></div>'+
   '<div class="fact"><b>'+hours+' h</b><span>igre = 1 nivo</span></div>'+
   '<div class="fact"><b>'+money(total)+'</b><span>ukupno nagrada</span></div>'+
   '<div class="fact"><b>'+(left||'–')+'</b><span>'+(end&&end-Date.now()>0?'do kraja sezone':'status sezone')+'</span></div>';
  var me=$('bpMe');
  if(user&&user.bp){var p=user.bp,lvl=p.level||0,pct=lvl>=c.maxLevel?100:Math.round((p.intoLevel||0)/(p.perLevel||c.secondsPerLevel)*100);
    var nextR=r[lvl]?r[lvl].amount:0,remain=Math.max(0,(p.perLevel||c.secondsPerLevel)-(p.intoLevel||0));
    me.innerHTML='<h3>'+esc(user.char)+'</h3><div class="lvl-big"><b>'+lvl+'</b><span>/ '+c.maxLevel+' nivo'+(p.rank?' · mjesto #'+p.rank:'')+'</span></div>'+
     '<div class="bar" role="progressbar" aria-valuenow="'+pct+'" aria-valuemin="0" aria-valuemax="100"><i style="width:'+pct+'%"></i></div>'+
     (lvl>=c.maxLevel?'<div class="row"><span>Maksimalni nivo</span><b>Legenda</b></div>':
      '<div class="row"><span>Do nivoa '+(lvl+1)+'</span><b>'+dur(remain)+'</b></div><div class="row"><span>Sljedeća nagrada</span><b>'+money(nextR)+'</b></div>')+
     '<div class="row"><span>Ukupno odigrano</span><b>'+dur(p.playtime)+'</b></div>';
  }else{
    me.innerHTML='<h3>Tvoj napredak</h3><p style="color:var(--mute);margin:8px 0 0">Svoj nivo, sate i sljedeću nagradu vidiš u igri: <b>ESC → Battle Pass</b>. Nagrade stižu automatski kad pređeš nivo.</p>';
  }
  var tiers=[['ALL','Svi'],['RARE','Rare'],['EPIC','Epic'],['LEGENDARY','Legendary']];
  $('bpTabs').innerHTML=tiers.map(function(t){return '<button class="tab" type="button" role="tab" aria-selected="'+(t[0]===bpTier)+'" data-k="'+t[0]+'">'+t[1]+'</button>'}).join('');
  [].forEach.call($('bpTabs').children,function(b){b.onclick=function(){bpTier=b.dataset.k;bpAll=false;renderBp()}});
  var lvl2=user&&user.bp?user.bp.level||0:0;
  var list=r.filter(function(x){return bpTier==='ALL'||x.tier===bpTier});
  var shown=bpAll||bpTier!=='ALL'?list:list.slice(0,25);
  $('bpLevels').innerHTML=shown.map(function(x){
    var cls='lv '+esc(x.tier)+(x.level<=lvl2?' done':'')+(user&&x.level===lvl2+1?' next':'');
    return '<div class="'+cls+'"><div class="n">NIVO '+x.level+'</div><div class="r">'+money(x.amount)+'</div><div class="t">'+esc(x.tier)+'</div>'+(x.bonus?'<div class="bonus">+ '+esc(x.bonus)+'</div>':'')+'</div>'}).join('');
  var more=$('bpMore');more.hidden=!(bpTier==='ALL'&&!bpAll&&list.length>25);
  more.onclick=function(){bpAll=true;renderBp()};
}
function renderLb(){
  if(!$('bpLb'))return;
  if(!LB.length){$('bpLb').innerHTML='<li><span></span><span style="color:var(--mute)">Još nema igrača na listi.</span></li>';return}
  $('bpLb').innerHTML=LB.map(function(p,i){return '<li><span class="pos">'+(i+1)+'</span><span>'+esc(p.name)+'</span><span class="lvt">Nivo '+Number(p.level||0)+'</span><span class="hrs">'+Math.floor((p.playtime||0)/3600)+' h</span></li>'}).join('')}

/* ---------- poslovi ---------- */
var ICONS={
 fish:'<path d="M3 12c3-5 8-6 12-3l4-2v10l-4-2c-4 3-9 2-12-3z"/><circle cx="8" cy="11" r=".6"/>',
 pick:'<path d="M14 4l6 6M4 20l9-9M9 5c3-2 7-1 10 2M5 9c-2 3-1 7 2 10"/>',
 egg:'<path d="M12 3c4 0 7 6 7 10a7 7 0 0 1-14 0c0-4 3-10 7-10z"/>',
 truck:'<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
 apple:'<path d="M12 8c-3-2-7 0-6 5 1 4 3 7 6 7s5-3 6-7c1-5-3-7-6-5zM12 8c0-2 1-4 3-5"/>',
 target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
 job:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M3 13h18"/>'};
function loadJobs(){return api('jobs').then(function(d){JOBS=d;jobsAt=Date.now();renderJobs()}).catch(function(){
  $('jobsGrid').innerHTML='<div class="empty">Podaci o poslovima trenutno nisu dostupni.</div>'})}
function renderJobs(){
  if(!JOBS)return;
  var jobs=JOBS.jobs||[];
  $('jobLevels').innerHTML=(JOBS.payLevels||[]).map(function(l){return '<span>'+esc(l.label)+': <b>'+money(l.amount)+'</b></span>'}).join('');
  if(!jobs.length){$('jobsGrid').innerHTML='<div class="empty">Nema dostupnih poslova.</div>'}else{
   $('jobsGrid').innerHTML=jobs.map(function(j){
     var ic='<span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true">'+(ICONS[j.icon]||ICONS.job)+'</svg></span>';
     if(j.soon)return '<div class="card job soon">'+ic+'<span class="tag">Uskoro</span><h3>'+esc(j.label)+'</h3><p>Ovaj posao stiže uskoro.</p></div>';
     var pay=j.pay?'<div class="pay"><b>'+money(j.pay.amount)+'</b><small>'+esc(j.pay.label)+' plata po paketu/turi'+(j.pay.next!=null?' · promjena za <span data-next="'+Number(j.pay.next)+'">'+clock(j.pay.next)+'</span>':'')+'</small></div>':'<div class="pay"><small>Plata se određuje pri prijavi.</small></div>';
     return '<div class="card job">'+ic+'<span class="tag green">Dostupno</span><h3>'+esc(j.label)+'</h3>'+(j.location?'<div class="loc">'+esc(j.location)+'</div>':'')+'<p>'+esc(j.desc||'')+'</p>'+pay+'</div>'}).join('')}
  var esx=(JOBS.esx||[]).filter(function(j){return j.grades&&j.grades.length});
  $('esxBox').hidden=!esx.length;
  $('esxGrid').innerHTML=esx.map(function(j){return '<div class="card"><h3>'+esc(j.label)+'</h3>'+j.grades.map(function(g){return '<div class="row"><span>'+esc(g.label)+'</span><b>'+money(g.salary)+'</b></div>'}).join('')+'</div>'}).join('');
}

/* ---------- shop ---------- */
function loadShop(){return api('shop').then(function(d){SHOP=d.shop||[];
  if(!SHOP.length){$('tabs').innerHTML='';$('shopGrid').innerHTML='<div class="empty">Shop je trenutno prazan.</div>';return}
  var keep=SHOP.some(function(c){return c.key===shopKey});shopTab(keep?shopKey:SHOP[0].key)}).catch(function(){
  $('shopGrid').innerHTML='<div class="empty">Shop trenutno nije dostupan.</div>'})}
function shopTab(k){
  shopKey=k;
  $('tabs').innerHTML=SHOP.map(function(c){return '<button class="tab" type="button" role="tab" aria-selected="'+(c.key===k)+'" data-k="'+esc(c.key)+'">'+esc(c.title)+'</button>'}).join('');
  [].forEach.call($('tabs').children,function(b){b.onclick=function(){shopTab(b.dataset.k)}});
  var cat=SHOP.filter(function(c){return c.key===k})[0];if(!cat)return;
  $('shopGrid').innerHTML=cat.items.map(function(s,i){return '<div class="card">'+(cat.tag?'<span class="tag">'+esc(cat.tag)+'</span>':'')+'<h3>'+esc(s.name)+'</h3><p>'+esc(s.desc)+'</p><div class="price">'+esc(s.price)+'</div><button class="btn main" type="button" data-i="'+i+'">Kupi</button></div>'}).join('');
  [].forEach.call($('shopGrid').querySelectorAll('.btn'),function(b){b.onclick=function(){buy(cat.items[b.dataset.i])}});
}
function buy(item){
  if(item.id==null){show('<h2 id="mt">Shop se učitava</h2><p style="color:var(--mute)">Osvježi stranicu za trenutak pa pokušaj ponovo.</p>');return}
  if(!user){loginView();return}
  var lastChar='';try{lastChar=localStorage.getItem('blchar')||''}catch(e){}
  show('<h2 id="mt">Slanje zahtjeva</h2><p style="color:var(--mute);margin:0">'+esc(item.name)+' · <b style="color:var(--text)">'+esc(item.price)+'</b></p>'+
   '<label style="display:block;margin:16px 0 6px;font-weight:600" for="chn">Ime lika u igri</label><input class="inp" id="chn" maxlength="100" placeholder="npr. Marko Marković" value="'+esc(lastChar)+'">'+
   '<label style="display:block;margin:12px 0 6px;font-weight:600" for="dcn">Discord (opciono)</label><input class="inp" id="dcn" maxlength="60" placeholder="npr. marko123">'+
   '<ol class="steps"><li>Pošalji zahtjev ispod.</li><li>Otvori ticket na Discordu i dogovori uplatu sa staffom.</li><li>Staff provjerava uplatu i aktivira paket.</li></ol>'+
   '<button class="btn main block" type="button" id="send" style="margin-top:16px">Pošalji zahtjev</button><div class="note" id="bmsg">Ovo nije online naplata niti automatska isporuka.</div>');
  $('send').onclick=function(){var b=this,cn=$('chn').value.trim();
    if(!cn){$('bmsg').className='note err';$('bmsg').textContent='Upiši ime svog lika u igri.';return}
    try{localStorage.setItem('blchar',cn)}catch(e){}
    b.disabled=true;
    post('orders',{itemId:item.id,charName:cn,discord:$('dcn').value.trim()}).then(function(d){
      show('<h2 id="mt">Zahtjev evidentiran</h2><p style="color:var(--mute)">Broj zahtjeva <b style="color:var(--text)">#'+Number(d.orderId)+'</b>. '+esc(d.message||'')+'</p>');
      return loadProfile()}).catch(function(e){
      show('<h2 id="mt">Nije uspjelo</h2><div class="note err">'+esc(authLost(e)?'Prijava je istekla. Prijavi se ponovo.':e.message||'Server nije dostupan.')+'</div>');if(authLost(e)){user=null;saveToken(null);setUserUI()}})};
}

/* ---------- staff ---------- */
function loadStaff(){return api('staff').then(function(d){
  var s=d.staff||[];$('staffGrid').innerHTML=s.map(function(m){var f=m.rank==='founder'||m.founder,hd=m.rank==='head';
    var ap=avUrl(m.avatar);
    return '<div class="card person'+(f?' founder':hd?' head':'')+'"><div class="avatar">'+(ap?'<img src="'+esc(ap)+'" alt="" loading="lazy">':esc((m.name||'?').charAt(0).toUpperCase()))+'</div><h3>'+esc(m.name)+'</h3><span class="role">'+esc(m.role)+'</span></div>'}).join('')
 }).catch(function(){})}

/* ---------- UI ---------- */
function initUI(){
  modal=$('modal');box=$('box');btn=$('loginBtn');
  modal.addEventListener('click',function(e){if(e.target===modal)close_()});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){if(!$('adminWrap').hidden)closeAdmin();else close_()}});
  btn.onclick=function(){if(user)profileView();else loginView()};
  $('adminBtn').onclick=openAdmin;
  $('voiceBtn').onclick=function(){if(user)BLVoice.open();else{loginTab='reg';loginView('Napravi besplatan nalog (ili se prijavi) da uđeš u voice.',false)}};
  [].forEach.call(document.querySelectorAll('[data-suggest]'),function(b){b.onclick=suggestView});
  $('copyIp').onclick=function(){var b=this,v=b.dataset.v||'cfx.re/join/leml4m7',old=b.textContent;
    if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(v).then(function(){b.textContent='Kopirano ✓';setTimeout(function(){b.textContent=old},1800)}).catch(function(){b.textContent=v})}else{b.textContent=v}};
  var bg=$('burger'),dr=$('drawer');
  bg.onclick=function(){var o=dr.classList.toggle('open');bg.setAttribute('aria-expanded',o)};
  [].forEach.call(dr.querySelectorAll('a'),function(a){a.onclick=function(){dr.classList.remove('open');bg.setAttribute('aria-expanded','false')}});
  var secs=[].map.call(document.querySelectorAll('.links a'),function(a){return document.querySelector(a.getAttribute('href'))}).filter(Boolean);
  function setActive(id){[].forEach.call(document.querySelectorAll('.links a,.drawer a'),function(a){a.classList.toggle('active',a.getAttribute('href')==='#'+id)})}
  var tt=$('totop');tt.onclick=function(){window.scrollTo({top:0,behavior:'smooth'})};
  window.addEventListener('scroll',function(){
    tt.classList.toggle('show',window.scrollY>700);
    var cur='';secs.forEach(function(s){if(!s.hidden&&s.getBoundingClientRect().top<140)cur=s.id});setActive(cur)},{passive:true});
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(en){en.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.06});
    [].forEach.call(document.querySelectorAll('section:not(.hero) .wrap'),function(e){e.classList.add('reveal');io.observe(e)});
  }
  setInterval(function(){
    var els=document.querySelectorAll('[data-next]'),expired=false;
    [].forEach.call(els,function(el){var left=Number(el.getAttribute('data-next'))-(Date.now()-jobsAt)/1000;el.textContent=clock(left);if(left<=0)expired=true});
    if(expired&&Date.now()-jobsAt>5000)loadJobs();
  },1000);
}

function fx(){
  var c=$('fx');if(!c||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  var x=c.getContext('2d'),W,H,P=[];
  function size(){W=c.width=c.offsetWidth;H=c.height=c.offsetHeight;P=[];var n=Math.min(70,Math.floor(W/20));for(var i=0;i<n;i++)P.push({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.8+.4,v:Math.random()*.35+.1,a:Math.random()*.6+.2})}
  size();window.addEventListener('resize',size);
  (function tick(){x.clearRect(0,0,W,H);P.forEach(function(p){p.y-=p.v;if(p.y<-4){p.y=H+4;p.x=Math.random()*W}x.beginPath();x.arc(p.x,p.y,p.r,0,6.3);x.fillStyle='rgba(120,190,255,'+p.a+')';x.fill()});requestAnimationFrame(tick)})();
}
function countUp(el,to){var s=0,t0=performance.now();(function f(t){var k=Math.min(1,(t-t0)/900);el.textContent=num(Math.round(to*k));if(k<1)requestAnimationFrame(f)})(t0)}
function extras(){
  var pr=$('progress');window.addEventListener('scroll',function(){var m=document.documentElement.scrollHeight-innerHeight;pr.style.width=(m>0?scrollY/m*100:0)+'%'},{passive:true});
  document.addEventListener('mousemove',function(e){var c=e.target.closest&&e.target.closest('.card');if(!c)return;var r=c.getBoundingClientRect();c.style.setProperty('--mx',(e.clientX-r.left)+'px');c.style.setProperty('--my',(e.clientY-r.top)+'px')});
}
function start(){fx();extras();
  initUI();status();setInterval(function(){if(document.visibilityState==='visible')status()},60000);
  var fromMail=/(^#|&)(potvrda|reset)=/.test(location.hash);
  window.addEventListener('hashchange',function(){if(/(^#|&)(potvrda|reset)=/.test(location.hash))handleHash()});
  loadProfile().then(function(){if(fromMail)handleHash();loadBp();loadJobs();loadShop();loadStaff();loadNews();loadVideos();loadCity();loadOrgs()});
  setInterval(loadBp,60000);setInterval(function(){if(TOKEN)loadProfile()},60000);
  setInterval(function(){if($('adminWrap').hidden){loadNews();loadVideos();loadShop();loadStaff();loadCity();loadOrgs()}},60000);
  // nove poruke u tiketima (crvena tačka gore desno)
  setInterval(function(){if(TOKEN&&!modal.classList.contains('open')&&document.visibilityState==='visible')loadProfile()},45000);
  // vraćanje na tab: odmah osvježi (i oporavi se poslije prekida)
  document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'&&TOKEN)loadProfile()});
}
window.BLApp={start:start};
})();
