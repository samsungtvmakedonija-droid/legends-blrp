/* Balkan Legends - voice sobe u browseru (WebRTC): glas + dijeljenje ekrana.
   BLVoice.open()            -> lista soba
   BLVoice.open('app12')     -> odmah uđi u sobu (npr. razgovor za prijavu #12) */
(function(){
'use strict';
var POLL_MS=1500;
var wrap,box,pill,st=null,busy=false;
var CAN_SHARE=!!(navigator.mediaDevices&&navigator.mediaDevices.getDisplayMedia);
function A(){return window.BLApi}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function $(id){return document.getElementById(id)}
function safeImg(u){return /^(\/api\/avatar\/[a-f0-9]{40}\?v=[a-z0-9]+|https:\/\/[^\s"'<>]+)$/.test(u||'')?u:''}
function avatar(name,url){var u=safeImg(url);return '<span class="av">'+(u?'<img src="'+esc(u)+'" alt="" referrerpolicy="no-referrer">':esc((name||'?').charAt(0).toUpperCase()))+'</span>'}

function ensure(){
  if(wrap)return;
  wrap=document.createElement('div');wrap.className='vwrap';wrap.hidden=true;wrap.setAttribute('role','dialog');wrap.setAttribute('aria-modal','true');wrap.setAttribute('aria-label','Voice');
  wrap.innerHTML='<div class="vbox" id="vbox"></div>';
  document.body.appendChild(wrap);box=$('vbox');
  wrap.addEventListener('click',function(e){if(e.target===wrap)hide()});
  pill=document.createElement('div');pill.className='vpill';pill.hidden=true;document.body.appendChild(pill);
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!wrap.hidden&&!document.fullscreenElement)hide()});
  window.addEventListener('pagehide',function(){if(st)leave(true)});
}
function head(title,sub){return '<div class="vhead"><div><h2>'+esc(title)+'</h2>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div><button class="vx" type="button" id="vClose" aria-label="Zatvori">×</button></div>'}
function bindClose(){$('vClose').onclick=hide}
function hide(){if(!wrap)return;wrap.hidden=true;document.body.classList.remove('vopen');updatePill()}
function show(){ensure();wrap.hidden=false;document.body.classList.add('vopen');pill.hidden=true}
function updatePill(){
  if(!pill)return;
  if(!st||!wrap.hidden){pill.hidden=true;return}
  var n=Object.keys(st.peers).length+1;
  pill.hidden=false;
  pill.innerHTML='<span class="vdot'+(st.muted?' off':'')+'"></span><b>'+esc(st.info.name)+'</b><span>'+n+' u sobi'+(st.screen?' · dijeliš ekran':'')+'</span>'+
    '<button type="button" id="vpMute">'+(st.muted?'Uključi mikrofon':'Utišaj')+'</button><button type="button" id="vpOpen">Otvori</button><button type="button" class="bad" id="vpLeave">Izađi</button>';
  $('vpMute').onclick=toggleMute;$('vpOpen').onclick=function(){show();renderRoom()};$('vpLeave').onclick=function(){leave()};
}

/* ---------------- lista soba ---------------- */
function rooms(msg){
  show();
  box.classList.remove('wide');
  box.innerHTML=head('Voice sobe','Pričaj sa staffom i igračima direktno u browseru. Treba ti mikrofon.')+'<div class="vlist" id="vList"><div class="vempty">Učitavanje…</div></div>'+(msg?'<div class="vmsg err">'+esc(msg)+'</div>':'');
  bindClose();
  A().get('voice/rooms').then(function(d){
    var l=$('vList');if(!l)return;
    if(!d.rooms.length){l.innerHTML='<div class="vempty">Nema dostupnih soba.</div>';return}
    l.innerHTML=d.rooms.map(function(r){
      var tag=r.access==='staff'?'<span class="vtag staff">Staff</span>':r.access==='interview'?'<span class="vtag int">Razgovor</span>':'<span class="vtag">Javna</span>';
      return '<div class="vroom"><div><b>'+esc(r.name)+'</b> '+tag+'<small>'+(r.count?r.count+' u sobi':'prazno')+'</small></div><button class="btn main" type="button" data-k="'+esc(r.key)+'">Uđi</button></div>'}).join('');
    [].forEach.call(l.querySelectorAll('[data-k]'),function(b){b.onclick=function(){join(b.getAttribute('data-k'))}});
  }).catch(function(e){var l=$('vList');if(l)l.innerHTML='<div class="vempty err">'+esc(e.message||'Greška.')+'</div>'});
}

/* ---------------- ulazak ---------------- */
function join(key){
  if(busy)return;
  if(st&&st.room===key){show();renderRoom();return}
  if(st)leave(true);
  show();box.classList.remove('wide');
  box.innerHTML=head('Spajanje…')+'<div class="vempty">Dozvoli pristup mikrofonu kad browser pita.</div>';bindClose();
  if(!window.RTCPeerConnection||!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){rooms('Ovaj browser ne podržava voice. Koristi Chrome, Edge, Firefox ili Safari.');return}
  busy=true;
  navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})
  .catch(function(){throw new Error('Mikrofon nije dozvoljen ili nije pronađen. Klikni na ikonu lokota pored adrese sajta, dozvoli mikrofon i pokušaj ponovo.')})
  .then(function(stream){
    return A().post('voice/join',{room:key}).then(function(d){
      st={room:key,info:d.room,peerId:d.peerId,ice:d.ice,relay:!!d.relay,isStaff:!!d.staff,local:stream,muted:false,screen:null,pcs:{},peers:{},audio:{},vids:{},meters:{},vol:{},timer:null,fails:0,blocked:false,stageKey:''};
      setupMeter('me',stream);
      d.peers.forEach(function(p){st.peers[p.id]=p;call(p.id)});
      st.timer=setInterval(poll,POLL_MS);st.wd=setInterval(watchdog,3000);
      renderRoom();
    }).catch(function(e){stream.getTracks().forEach(function(t){t.stop()});throw e});
  })
  .catch(function(e){rooms(e.message||'Ulazak u sobu nije uspio.')})
  .then(function(){busy=false});
}

/* ---------------- WebRTC ---------------- */
// bez "trickle ICE": čekamo da browser skupi adrese (i TURN relay), najviše 5 s
function waitIce(pc){return new Promise(function(ok){
  if(pc.iceGatheringState==='complete')return ok();
  var t=setTimeout(ok,5000);
  pc.addEventListener('icegatheringstatechange',function(){if(pc.iceGatheringState==='complete'){clearTimeout(t);ok()}});
})}
function signal(to,data){return A().post('voice/signal',{room:st.room,peerId:st.peerId,to:to,data:data}).catch(function(){})}
function setScreenOn(pc){
  if(!pc._vt)return;
  pc._vt.sender.replaceTrack(st&&st.screen?st.screen:null).catch(function(){});
  try{var p=pc._vt.sender.getParameters();if(!p.encodings||!p.encodings.length)p.encodings=[{}];p.encodings[0].maxBitrate=1500000;pc._vt.sender.setParameters(p).catch(function(){})}catch(e){}
}
function makePC(pid){
  var pc=new RTCPeerConnection({iceServers:st.ice});
  st.local.getTracks().forEach(function(t){pc.addTrack(t,st.local)});
  pc.ontrack=function(e){
    if(!st||st.pcs[pid]!==pc)return;
    var tr=e.track;
    if(tr.kind==='video'){st.vids[pid]=new MediaStream([tr]);renderStage();return}
    var s=e.streams&&e.streams[0]?e.streams[0]:new MediaStream([tr]);
    var a=st.audio[pid];
    if(!a){a=document.createElement('audio');a.autoplay=true;a.playsInline=true;a.style.display='none';document.body.appendChild(a);st.audio[pid]=a}
    a.srcObject=s;a.volume=st.vol[pid]!=null?st.vol[pid]:1;
    var pr=a.play();if(pr&&pr.catch)pr.catch(function(){if(st){st.blocked=true;renderRoomControls()}});
    setupMeter(pid,s);
  };
  pc._t0=Date.now();
  st.first=st.first||{};if(!st.first[pid])st.first[pid]=Date.now(); // od prvog pokušaja (i kroz ponovne pokušaje)
  pc.onconnectionstatechange=function(){
    if(!st||st.pcs[pid]!==pc)return;
    var c=pc.connectionState;
    if(c==='connected'){pc._ok=true;delete st.first[pid];detectVia(pc)}
    if(c==='failed'&&pc._offerer&&(pc._retries||0)<2){var n=(pc._retries||0)+1;setTimeout(function(){if(st&&st.peers[pid]&&st.pcs[pid]===pc)call(pid,n)},800)}
    renderPeers();
  };
  pc.oniceconnectionstatechange=function(){if(st&&st.pcs[pid]===pc)renderPeers()};
  if(st.pcs[pid])try{st.pcs[pid].close()}catch(e){}
  st.pcs[pid]=pc;delete st.vids[pid];
  return pc;
}
function call(pid,retry){
  var pc=makePC(pid);pc._offerer=true;pc._retries=Number(retry)||0;
  // video kanal za dijeljenje ekrana postoji od početka, pa se ekran pali/gasi bez ponovnog spajanja
  pc._vt=pc.addTransceiver('video',{direction:'sendrecv'});setScreenOn(pc);
  pc.createOffer().then(function(o){return pc.setLocalDescription(o)}).then(function(){return waitIce(pc)})
   .then(function(){if(!st||st.pcs[pid]!==pc)return;
     var offer={type:'offer',sdp:pc.localDescription.sdp};
     // ako odgovor ne stigne za 10 s (izgubljena poruka), pošalji ponudu još jednom
     setTimeout(function(){if(st&&st.pcs[pid]===pc&&pc.signalingState==='have-local-offer')signal(pid,offer)},10000);
     return signal(pid,offer)}).catch(function(){});
}
// je li veza direktna ili ide preko TURN servera (za prikaz i dijagnostiku)
function detectVia(pc){
  if(!pc.getStats)return;
  pc.getStats().then(function(rep){
    var pair=null,loc={};
    rep.forEach(function(s){if(s.type==='transport'&&s.selectedCandidatePairId)pair=rep.get(s.selectedCandidatePairId)});
    if(!pair)rep.forEach(function(s){if(s.type==='candidate-pair'&&s.state==='succeeded'&&(s.nominated||s.selected))pair=s});
    if(pair)loc=rep.get(pair.localCandidateId)||{};
    pc._via=loc.candidateType==='relay'?'relay':'direct';renderPeers();
  }).catch(function(){});
}
// zapela veza (nije povezana ni nakon 20 s) -> pokušaj ponovo; poslije 15 s objasni zašto
function watchdog(){
  if(!st)return;var stuck=false,pending=false;
  Object.keys(st.pcs).forEach(function(pid){var pc=st.pcs[pid];
    var c=pc.connectionState||pc.iceConnectionState;if(c==='connected'||c==='completed'||pc._ok)return;
    pending=true;
    if(Date.now()-((st.first&&st.first[pid])||pc._t0)>15000)stuck=true;
    if(Date.now()-pc._t0>20000&&pc._offerer&&(pc._retries||0)<2&&!pc._restarting){pc._restarting=true;call(pid,(pc._retries||0)+1)}
  });
  var n=$('vNote');if(!n)return;
  if(stuck){
    n.className='vmsg err';
    n.textContent=st.relay
      ?'Veza se teško uspostavlja, pokušavamo ponovo… Ako ne uspije za minut, izađi i uđi ponovo u sobu.'
      :(st.isStaff?'Veza ne prolazi: tvoja ili tuđa mreža (ruter, mobilni operater) blokira direktnu vezu. Treba podesiti TURN server (Cloudflare, besplatno) – vidi UPUTSTVO.md, korak "Voice ne spaja". '
                  :'Veza ne prolazi kroz tvoju mrežu ili mrežu druge osobe. Probaj preko WiFi-a umjesto mobilnih podataka i javi staffu.');
  }else if(!pending&&n.className.indexOf('err')>-1){n.className='vmsg';n.textContent='Sve veze su uspostavljene.'}
}
function onSignal(sg){
  var pid=sg.from,d=sg.data||{};
  if(!st)return Promise.resolve();
  if(d.type==='offer'){
    var pc=makePC(pid);
    return pc.setRemoteDescription({type:'offer',sdp:d.sdp}).then(function(){
      pc.getTransceivers().forEach(function(t){if(t.receiver&&t.receiver.track&&t.receiver.track.kind==='video'&&!pc._vt){pc._vt=t;try{t.direction='sendrecv'}catch(e){}}});
      setScreenOn(pc);
      return pc.createAnswer()}).then(function(a){return pc.setLocalDescription(a)})
     .then(function(){return waitIce(pc)}).then(function(){if(st&&st.pcs[pid]===pc)return signal(pid,{type:'answer',sdp:pc.localDescription.sdp})}).catch(function(){});
  }
  if(d.type==='answer'){var p2=st.pcs[pid];if(p2&&p2.signalingState==='have-local-offer')return p2.setRemoteDescription({type:'answer',sdp:d.sdp}).catch(function(){})}
  if(d.type==='bye')dropPeer(pid);
  return Promise.resolve();
}
function dropPeer(pid){
  if(!st)return;
  if(st.pcs[pid]){try{st.pcs[pid].close()}catch(e){}delete st.pcs[pid]}
  if(st.audio[pid]){st.audio[pid].srcObject=null;st.audio[pid].remove();delete st.audio[pid]}
  if(st.meters[pid]){try{st.meters[pid].src.disconnect()}catch(e){}delete st.meters[pid]}
  delete st.vids[pid];delete st.peers[pid];if(st.first)delete st.first[pid];
}
function poll(){
  if(!st||st.polling)return;st.polling=true;var me=st;
  A().post('voice/poll',{room:st.room,peerId:st.peerId,muted:st.muted,sharing:!!st.screen}).then(function(d){
    if(st!==me)return;
    if(st.fails>=3){var n=$('vNote');if(n&&n.textContent.indexOf('kratko prekinuta')>-1){n.className='vmsg';n.textContent='Veza sa serverom je ponovo uspostavljena.'}}
    st.fails=0;
    var now={};d.peers.forEach(function(p){now[p.id]=p;st.peers[p.id]=p});
    Object.keys(st.peers).forEach(function(id){if(!now[id])dropPeer(id)});
    var chain=Promise.resolve();
    d.signals.forEach(function(s){chain=chain.then(function(){return onSignal(s)})});
    return chain.then(function(){renderPeers();renderStage();updatePill()});
  }).catch(function(e){
    if(st!==me)return;
    // izlaz samo kad NAŠ server jasno kaže (istekla prijava, izbačen iz sobe, soba obrisana)
    if(e.server&&(e.code==='auth'||e.code==='gone'||e.status===403||e.status===404)){
      if(e.code==='gone'&&!st.rejoining){st.rejoining=true;rejoin();return} // npr. server ga je očistio poslije prekida -> tiho uđi ponovo
      var m=e.message;leave(true);rooms(m||'Veza sa sobom je prekinuta.');return}
    // kratki prekid: ostani u sobi (glas ide direktno, server treba samo za nove ulaske); odustani tek poslije ~2 min
    st.fails++;
    var n=$('vNote');if(n&&st.fails>=3){n.className='vmsg err';n.textContent='Veza sa serverom je kratko prekinuta, pokušavam ponovo… (razgovor i dalje radi)'}
    if(st.fails>80){leave(true);rooms('Izgubljena veza sa serverom. Provjeri internet i uđi ponovo.')}
  }).then(function(){me.polling=false});
}

// server je zaboravio ovog učesnika (npr. dugi prekid) -> novi ulaz u istu sobu, isti mikrofon, bez izbacivanja
function rejoin(){
  if(!st)return;var s=st;
  A().post('voice/join',{room:s.room}).then(function(d){
    if(st!==s)return;
    Object.keys(s.pcs).forEach(function(id){try{s.pcs[id].close()}catch(e){}});
    Object.keys(s.audio).forEach(function(id){s.audio[id].srcObject=null;s.audio[id].remove()});
    s.pcs={};s.audio={};s.vids={};s.peers={};s.first={};s.peerId=d.peerId;s.ice=d.ice;s.relay=!!d.relay;s.fails=0;s.rejoining=false;
    d.peers.forEach(function(p){s.peers[p.id]=p;call(p.id)});
    renderPeers();renderStage();
  }).catch(function(e){if(st!==s)return;s.rejoining=false;if(e.server&&e.status!==429){leave(true);rooms(e.message||'Veza sa sobom je prekinuta.')}});
}

/* ---------------- dijeljenje ekrana ---------------- */
function startShare(){
  if(!st||st.screen||!CAN_SHARE)return;
  navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:15,max:30},width:{max:1920},height:{max:1080}},audio:false}).then(function(ms){
    if(!st){ms.getTracks().forEach(function(t){t.stop()});return}
    var tr=ms.getVideoTracks()[0];if(!tr)return;
    try{tr.contentHint='detail'}catch(e){}
    tr.onended=stopShare; // korisnik kliknuo "Stop sharing" u browseru
    st.screen=tr;st.screenStream=ms;
    Object.keys(st.pcs).forEach(function(id){setScreenOn(st.pcs[id])});
    renderRoomControls();renderStage();poll();
  }).catch(function(e){if(e&&e.name!=='NotAllowedError'){var m=$('vNote');if(m){m.className='vmsg err';m.textContent='Dijeljenje ekrana nije uspjelo.'}}});
}
function stopShare(){
  if(!st||!st.screen)return;
  var tr=st.screen;st.screen=null;
  Object.keys(st.pcs).forEach(function(id){setScreenOn(st.pcs[id])});
  try{tr.stop()}catch(e){}
  renderRoomControls();renderStage();poll();
}

/* ---------------- indikator govora ---------------- */
var actx=null,raf=null;
function setupMeter(id,stream){
  try{
    if(!stream.getAudioTracks().length)return;
    if(!actx){var C=window.AudioContext||window.webkitAudioContext;if(!C)return;actx=new C()}
    if(actx.state==='suspended')actx.resume();
    if(st.meters[id]){try{st.meters[id].src.disconnect()}catch(e){}}
    var src=actx.createMediaStreamSource(stream),an=actx.createAnalyser();an.fftSize=512;src.connect(an);
    st.meters[id]={src:src,an:an,buf:new Uint8Array(an.fftSize)};
    if(!raf)loop();
  }catch(e){}
}
function loop(){
  raf=requestAnimationFrame(loop);
  if(!st||!wrap||wrap.hidden)return;
  Object.keys(st.meters).forEach(function(id){
    var m=st.meters[id];m.an.getByteTimeDomainData(m.buf);var sum=0;for(var i=0;i<m.buf.length;i+=4){var v=(m.buf[i]-128)/128;sum+=v*v}
    var lvl=Math.sqrt(sum/(m.buf.length/4));var el=document.querySelector('.vpeer[data-id="'+id+'"]');
    if(el)el.classList.toggle('talk',lvl>0.035&&!(id==='me'&&st.muted));
  });
}

/* ---------------- prikaz sobe ---------------- */
function stateLabel(pid){
  var pc=st.pcs[pid];if(!pc)return['Čeka vezu…','wait'];
  var c=pc.connectionState||pc.iceConnectionState;
  if(c==='connected'||c==='completed')return['Povezan'+(pc._via==='relay'?' (preko servera)':''),'ok'];
  if(c==='failed')return['Veza nije uspjela','bad'];
  if(c==='disconnected')return['Veza prekinuta…','wait'];
  return['Spajanje…','wait'];
}
function renderRoom(){
  if(!st)return rooms();
  show();
  box.innerHTML=head(st.info.name,st.info.access==='interview'?'Razgovor za prijavu. Pričaj normalno, staff te čuje.':'Voice soba')+
    '<div class="vstage" id="vStage" hidden></div>'+
    '<div class="vpeers" id="vPeers"></div>'+
    '<div class="vctl" id="vCtl"></div>'+
    '<div class="vmsg" id="vNote">Ako nekoga ne čuješ: provjeri da nije utišan i da mu je jačina gore. Na nekim mrežama (firme, škole) veza može biti blokirana.</div>';
  bindClose();st.stageKey='';
  renderRoomControls();renderPeers();renderStage();
}
function renderRoomControls(){
  var c=$('vCtl');if(!c||!st)return;
  c.innerHTML=(st.blocked?'<button class="btn main" type="button" id="vSound">🔊 Uključi zvuk</button>':'')+
    '<button class="btn main" type="button" id="vMute">'+(st.muted?'🔇 Uključi mikrofon':'🎙 Utišaj se')+'</button>'+
    (CAN_SHARE?'<button class="btn'+(st.screen?' bad':'')+'" type="button" id="vShare">'+(st.screen?'⏹ Prekini dijeljenje':'🖥 Podijeli ekran')+'</button>':'')+
    '<button class="btn" type="button" id="vBack">Sve sobe</button><button class="btn bad" type="button" id="vLeave">Izađi iz sobe</button>';
  $('vMute').onclick=toggleMute;$('vLeave').onclick=function(){leave();rooms()};$('vBack').onclick=function(){leave();rooms()};
  if($('vShare'))$('vShare').onclick=function(){if(st.screen)stopShare();else startShare()};
  if($('vSound'))$('vSound').onclick=function(){st.blocked=false;Object.keys(st.audio).forEach(function(id){var p=st.audio[id].play();if(p&&p.catch)p.catch(function(){})});if(actx)actx.resume();renderRoomControls()};
  updatePill();
}
function renderStage(){
  var el=$('vStage');if(!el||!st)return;
  var tiles=[];
  if(st.screen)tiles.push({id:'me',name:'Ti',stream:st.screenStream});
  Object.keys(st.peers).forEach(function(id){if(st.peers[id].sharing&&st.vids[id])tiles.push({id:id,name:st.peers[id].name,stream:st.vids[id]})});
  var key=tiles.map(function(t){return t.id}).join(',');
  box.classList.toggle('wide',tiles.length>0);
  if(key===st.stageKey)return; // isti ekrani -> ne crtaj ponovo (bez treperenja)
  st.stageKey=key;el.hidden=!tiles.length;el.innerHTML='';
  tiles.forEach(function(t){
    var d=document.createElement('div');d.className='vscreen';
    var v=document.createElement('video');v.autoplay=true;v.playsInline=true;v.muted=true;v.srcObject=t.stream;
    var p=v.play();if(p&&p.catch)p.catch(function(){});
    var lab=document.createElement('div');lab.className='vslab';lab.textContent=(t.id==='me'?'Dijeliš svoj ekran':t.name+' dijeli ekran');
    var fs=document.createElement('button');fs.type='button';fs.className='vfs';fs.textContent='⛶ Cijeli ekran';
    fs.onclick=function(){var x=d.requestFullscreen||d.webkitRequestFullscreen;if(x)x.call(d)};
    d.appendChild(v);d.appendChild(lab);d.appendChild(fs);el.appendChild(d);
  });
}
function renderPeers(){
  var el=$('vPeers');if(!el||!st)return;
  var focused=document.activeElement&&document.activeElement.getAttribute&&document.activeElement.getAttribute('data-v');
  if(focused)return; // ne crtaj dok korisnik pomjera klizač
  var me='<div class="vpeer me" data-id="me">'+avatar(A().me(),A().meAvatar())+'<div><b>Ti</b><small>'+(st.muted?'utišan':'mikrofon uključen')+(st.screen?' · dijeliš ekran':'')+'</small></div></div>';
  var others=Object.keys(st.peers).map(function(id){var p=st.peers[id],s=stateLabel(id),v=st.vol[id]!=null?st.vol[id]:1;
    return '<div class="vpeer" data-id="'+esc(id)+'">'+avatar(p.name,p.avatar)+'<div><b>'+esc(p.name)+(p.staff?' <span class="vtag staff">Staff</span>':'')+'</b>'+
      '<small class="'+s[1]+'">'+s[0]+(p.muted?' · utišan':'')+(p.sharing?' · dijeli ekran':'')+'</small></div>'+
      '<label class="vvol" title="Jačina">🔊<input type="range" min="0" max="1" step="0.05" value="'+v+'" data-v="'+esc(id)+'" aria-label="Jačina za '+esc(p.name)+'"></label></div>'}).join('');
  el.innerHTML=me+(others||'<div class="vempty">Čekaš da neko uđe u sobu…</div>');
  [].forEach.call(el.querySelectorAll('[data-v]'),function(r){r.oninput=function(){var id=r.getAttribute('data-v');st.vol[id]=Number(r.value);if(st.audio[id])st.audio[id].volume=Number(r.value)}});
}
function toggleMute(){
  if(!st)return;st.muted=!st.muted;st.local.getAudioTracks().forEach(function(t){t.enabled=!st.muted});
  renderRoomControls();renderPeers();poll();
}

/* ---------------- izlazak ---------------- */
function leave(silent){
  if(!st)return;var s=st;st=null;
  clearInterval(s.timer);clearInterval(s.wd);
  try{A().post('voice/leave',{room:s.room,peerId:s.peerId},true)}catch(e){}
  Object.keys(s.pcs).forEach(function(id){try{s.pcs[id].close()}catch(e){}});
  Object.keys(s.audio).forEach(function(id){s.audio[id].srcObject=null;s.audio[id].remove()});
  Object.keys(s.meters).forEach(function(id){try{s.meters[id].src.disconnect()}catch(e){}});
  s.local.getTracks().forEach(function(t){t.stop()});
  if(s.screen)try{s.screen.stop()}catch(e){}
  if(box)box.classList.remove('wide');
  updatePill();
}

window.BLVoice={open:function(room){ensure();if(room)join(room);else if(st){show();renderRoom()}else rooms()},leave:function(){leave()},active:function(){return !!st}};
})();
