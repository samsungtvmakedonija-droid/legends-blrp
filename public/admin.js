/* Balkan Legends admin panel - isti kod radi na webu i u igri.
   BLAdmin.mount(root, { rpc(action,data)->Promise, me:{name,title,founder,perms[]}, mode:'web'|'game', onClose }) */
(function(){
'use strict';
function h(tag,attrs){
  var el=document.createElement(tag),i,k,c;attrs=attrs||{};
  for(k in attrs){var v=attrs[k];if(v==null||v===false)continue;
    if(k==='class')el.className=String(v).split(/\s+/).filter(Boolean).map(function(x){return 'b-'+x}).join(' ');else if(k.slice(0,2)==='on')el.addEventListener(k.slice(2),v);
    else if(k==='value')el.value=v;else if(k==='checked')el.checked=!!v;else el.setAttribute(k,v===true?'':v)}
  for(i=2;i<arguments.length;i++){c=arguments[i];if(c==null||c===false)continue;
    (Array.isArray(c)?c:[c]).forEach(function(n){if(n==null||n===false)return;el.appendChild(typeof n==='object'?n:document.createTextNode(String(n)))})}
  return el}
function fmtDate(t){if(!t)return '';var d=new Date(t*1000);return d.toLocaleDateString('de-DE')+' '+d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})}
function ytId(u){u=String(u||'').trim();if(/^[\w-]{11}$/.test(u))return u;
  var m=u.match(/youtu\.be\/([\w-]{11})/)||u.match(/[?&]v=([\w-]{11})/)||u.match(/\/(?:shorts|embed|live)\/([\w-]{11})/);return m?m[1]:null}
var ST={pending:'Na čekanju',approved:'Odobreno',rejected:'Odbijeno',completed:'Isporučeno'};
var PERM_LABEL={orders:'Kupovine / zahtjevi',apps:'Prijave (staff i org) + razgovori',tickets:'Tiketi (vođa staffa)',members:'Članovi i rolovi',voice:'Voice sobe i pozivi',news:'Novosti',citynews:'Vijesti iz grada',videos:'Videi',shop:'Shop',jobs:'Poslovi i Battle Pass',settings:'Postavke sajta',staff:'Upravljanje staffom i adminima'};
var AST={pending:'Na čekanju',accepted:'Primljen',rejected:'Odbijen'};
var APP_Q={char:'Ime lika',age:'Godine',discord:'Discord',active:'Aktivnost',exp:'Iskustvo',why:'Zašto'};
var TABS=[['overview','Pregled',null],['tickets','Tiketi','tickets'],['apps','Prijave','apps'],['members','Članovi i rolovi','members'],['voice','Voice sobe','voice'],['orders','Kupovine','orders'],['orgs','Organizacije','apps'],['news','Novosti','news'],['citynews','Vijesti iz grada','citynews'],['videos','YouTube videi','videos'],['jobs','Poslovi','jobs'],['bp','Battle Pass','jobs'],['shop','Shop','shop'],['staff','Staff i admini','staff'],['settings','Postavke','settings'],['log','Dnevnik','staff']];

function mount(root,ctx){
  var me=ctx.me||{perms:[]},rpc=ctx.rpc,tab='overview',pendingN=0,appsN=0,suggN=0,tkN=0,timer=null,tkChat=null;
  var has=function(p){return !p||me.founder||(me.perms||[]).indexOf(p)>-1};
  root.innerHTML='';root.classList.add('bla');
  var nav=h('nav'),main=h('main');
  var top=h('div',{class:'top'},
    h('div',{class:'brand'},'Balkan Legends',h('small',null,'ROLEPLAY · ADMIN PANEL')),
    h('div',{class:'me'},h('b',null,me.name||'—'),h('span',null,me.title||'')),
    h('button',{class:'x',type:'button','aria-label':'Zatvori',onclick:function(){stop();ctx.onClose&&ctx.onClose()}},'×'));
  root.append(top,nav,main);
  function stop(){if(timer){clearInterval(timer);timer=null}if(tkChat){tkChat.stop();tkChat=null}}
  function toast(msg,err){var t=h('div',{class:'toast'+(err?' err':'')},msg);root.appendChild(t);setTimeout(function(){t.remove()},3200)}
  function call(a,d){return rpc(a,d||{}).catch(function(e){toast(e.message||'Greška',true);throw e})}
  function arm(btn,fn,label){ // dvostruki klik za brisanje
    var armed=false,t;btn.addEventListener('click',function(){
      if(!armed){armed=true;btn.classList.add('b-arm');btn.textContent='Sigurno?';t=setTimeout(function(){armed=false;btn.classList.remove('b-arm');btn.textContent=label},3000)}
      else{clearTimeout(t);fn()}});return btn}
  function delBtn(fn,label){label=label||'Obriši';return arm(h('button',{class:'btn bad sm',type:'button'},label),fn,label)}
  function field(label,el){return h('div',null,h('label',null,label),el)}
  // polje za sliku: učitaj sa uređaja ili zalijepi https link, sa pregledom
  function imgField(label,im){
    im.setAttribute('type','text');
    var pv=h('img',{class:'imgpv',alt:''}),st=h('span',{class:'muted'}),fi=h('input',{type:'file',accept:'image/*',style:'display:none'});
    function upd(){var u=window.BLImg&&window.BLImg.safe(im.value.trim());pv.style.display=u?'':'none';if(u)pv.src=u}
    im.addEventListener('input',upd);
    fi.onchange=function(){var f=fi.files&&fi.files[0];fi.value='';if(!f)return;st.textContent='Učitavanje…';
      window.BLImg.upload(f,'news',1600).then(function(u){im.value=u;upd();st.textContent='Slika učitana.'}).catch(function(e){st.textContent='';toast(e.message||'Slika nije učitana.',true)})};
    var up=h('button',{class:'btn sm',type:'button',onclick:function(){fi.click()}},'📷 Učitaj sa uređaja');
    var rm=h('button',{class:'btn sm',type:'button',onclick:function(){im.value='';upd();st.textContent=''}},'Ukloni');
    setTimeout(upd,0);
    return h('div',null,h('label',null,label),h('div',{class:'row'},h('div',{class:'grow'},im),up,rm,fi),h('div',{class:'row',style:'margin-top:6px'},pv,st));
  }
  function setTab(t){tab=t;stop();draw()}
  function drawNav(){nav.innerHTML='';TABS.forEach(function(t){if(!has(t[2]))return;
    var b=h('button',{type:'button',class:t[0]===tab?'on':'',onclick:function(){setTab(t[0])}},t[1]);
    if(t[0]==='orders'&&pendingN)b.appendChild(h('span',{class:'badge'},pendingN));
    if(t[0]==='apps'&&appsN)b.appendChild(h('span',{class:'badge'},appsN));
    if(t[0]==='tickets'&&tkN)b.appendChild(h('span',{class:'badge'},tkN));
    if(t[0]==='videos'&&suggN)b.appendChild(h('span',{class:'badge'},suggN));nav.appendChild(b)})}
  function draw(){drawNav();main.innerHTML='';main.scrollTop=0;
    ({overview:vOverview,tickets:vTickets,members:vMembers,orders:vOrders,apps:vApps,orgs:vOrgs,citynews:vCity,voice:vVoice,news:vNews,videos:vVideos,jobs:vJobs,bp:vBp,shop:vShop,staff:vStaff,settings:vSettings,log:vLog})[tab]()}

  /* ---- pregled ---- */
  function vOverview(){
    main.append(h('h2',null,'Dobrodošao, '+(me.name||'')),h('p',{class:'sub'},'Tvoja uloga: '+(me.title||'Staff')+'. Ovdje vidiš samo ono za što imaš pravo.'));
    var box=h('div');main.appendChild(box);
    call('overview').then(function(d){
      pendingN=d.pending||0;drawNav();
      var tiles=[['Online igrača',d.online,0]];
      if(d.pending!=null)tiles.push(['Zahtjeva na čekanju',d.pending,d.pending>0],['Ukupno zahtjeva',d.ordersTotal,0]);
      if(d.items!=null)tiles.push(['Artikala u shopu',d.items,0]);
      if(d.tickets!=null){tkN=d.tickets;tiles.push(['Tiketa sa novom porukom',d.tickets,d.tickets>0])}
      if(d.members!=null)tiles.push(['Registrovanih članova',d.members,0]);
      if(d.apps!=null){appsN=d.apps;tiles.push(['Prijava na čekanju',d.apps,d.apps>0])}
      if(d.sugg!=null){suggN=d.sugg;if(d.sugg)tiles.push(['Predloženih videa',d.sugg,1])}
      if(d.city!=null)tiles.push(['Vijesti iz grada',d.city,0]);drawNav();
      if(d.news!=null)tiles.push(['Novosti',d.news,0]);if(d.videos!=null)tiles.push(['Videa',d.videos,0]);if(d.staff!=null)tiles.push(['Staff članova',d.staff,0]);
      box.appendChild(h('div',{class:'tiles'},tiles.map(function(t){return h('div',{class:'tile'+(t[2]?' hot':'')},h('b',null,t[1]),h('span',null,t[0]))})));
      if(d.recent&&d.recent.length){box.appendChild(h('h2',{style:'font-size:17px;margin-top:6px'},'Novi zahtjevi'));
        d.recent.forEach(function(o){box.appendChild(h('div',{class:'card row'},h('b',null,'#'+o.id),h('span',{class:'grow'},o.product+' · '+o.price+' · '+(o.char_name||'?')),h('span',{class:'muted'},fmtDate(o.t))))});
        box.appendChild(h('button',{class:'btn main',type:'button',onclick:function(){setTab('orders')}},'Otvori kupovine'))}
    }).catch(function(){})}

  /* ---- kupovine ---- */
  var oFilter='';
  function vOrders(){
    main.append(h('h2',null,'Kupovine i zahtjevi'),h('p',{class:'sub'},'Provjeri uplatu, pa odobri / odbij / označi kao isporučeno. Igrač vidi status u svom profilu na sajtu.'));
    var chips=h('div',{class:'chips'}),list=h('div');
    [['','Sve'],['pending','Na čekanju'],['approved','Odobreno'],['completed','Isporučeno'],['rejected','Odbijeno']].forEach(function(f){
      chips.appendChild(h('button',{type:'button',class:oFilter===f[0]?'on':'',onclick:function(){oFilter=f[0];draw()}},f[1]))});
    main.append(chips,list);
    function load(){call('orders.list',{status:oFilter}).then(function(d){
      list.innerHTML='';if(!d.orders.length){list.appendChild(h('div',{class:'empty'},'Nema zahtjeva.'));return}
      var np=0;d.orders.forEach(function(o){if(o.status==='pending')np++;
        var note=h('input',{type:'text',placeholder:'Napomena (opciono)',value:o.note||'',maxlength:250});
        function set(s){call('orders.set',{id:o.id,status:s,note:note.value}).then(function(){toast('Zahtjev #'+o.id+': '+ST[s]);load()})}
        list.appendChild(h('div',{class:'card'},
          h('div',{class:'row'},h('b',null,'#'+o.id),h('span',{class:'grow'},h('b',null,o.product),' · ',o.price),h('span',{class:'pill '+o.status},ST[o.status])),
          h('div',{class:'muted',style:'margin:4px 0 8px'},'Lik: '+(o.char_name||'?')+(o.discord?' · Discord: '+o.discord:'')+' · '+(o.email||'')+' · '+fmtDate(o.t)+(o.handled_by?' · obradio: '+o.handled_by:'')),
          h('div',{class:'row'},h('div',{class:'grow'},note),
            h('button',{class:'btn ok sm',type:'button',onclick:function(){set('approved')}},'Odobri'),
            h('button',{class:'btn ok sm',type:'button',onclick:function(){set('completed')}},'Isporučeno'),
            h('button',{class:'btn bad sm',type:'button',onclick:function(){set('rejected')}},'Odbij'),
            o.status!=='pending'?h('button',{class:'btn sm',type:'button',onclick:function(){set('pending')}},'Vrati'):null)))});
      if(!oFilter){pendingN=np;drawNav()}
    }).catch(function(){})}
    load();timer=setInterval(load,15000)}

  /* ---- novosti ---- */
  function vNews(){
    main.append(h('h2',null,'Novosti'),h('p',{class:'sub'},'Objave koje se prikazuju na početnoj stranici weba.'));
    var form=h('div',{class:'card'}),list=h('div'),editId=null;
    var t=h('input',{type:'text',maxlength:120}),b=h('textarea',{maxlength:4000}),im=h('input',{type:'url',placeholder:'https://… ili učitaj sliku'}),pin=h('input',{type:'checkbox'});
    var save=h('button',{class:'btn main',type:'button'},'Objavi'),cancel=h('button',{class:'btn',type:'button',style:'display:none'},'Odustani');
    function reset(){editId=null;t.value=b.value=im.value='';pin.checked=false;im.dispatchEvent(new Event('input'));save.textContent='Objavi';cancel.style.display='none'}
    cancel.onclick=reset;
    save.onclick=function(){call('news.save',{id:editId,title:t.value,body:b.value,image:im.value,pinned:pin.checked}).then(function(){toast('Sačuvano.');reset();load()})};
    form.append(field('Naslov',t),field('Tekst',b),imgField('Slika (opciono): učitaj sa uređaja ili zalijepi https link',im),h('label',{class:'chk'},pin,'Zakači na vrh'),h('div',{class:'row',style:'margin-top:12px'},save,cancel));
    main.append(form,list);
    function load(){call('news.list').then(function(d){list.innerHTML='';if(!d.news.length)list.appendChild(h('div',{class:'empty'},'Još nema novosti.'));
      d.news.forEach(function(n){list.appendChild(h('div',{class:'card'},
        h('div',{class:'row'},h('b',{class:'grow'},n.title),n.pinned?h('span',{class:'pill gold'},'Zakačeno'):null,h('span',{class:'muted'},fmtDate(n.t))),
        h('p',{class:'muted',style:'white-space:pre-wrap;margin:6px 0 10px'},n.body.length>220?n.body.slice(0,220)+'…':n.body),
        h('div',{class:'row'},h('button',{class:'btn sm',type:'button',onclick:function(){editId=n.id;t.value=n.title;b.value=n.body;im.value=n.image||'';im.dispatchEvent(new Event('input'));pin.checked=!!n.pinned;save.textContent='Sačuvaj izmjene';cancel.style.display='';main.scrollTop=0}},'Uredi'),
          delBtn(function(){call('news.delete',{id:n.id}).then(load)}))))})}).catch(function(){})}
    load()}

  /* ---- videi ---- */
  function vVideos(){
    main.append(h('h2',null,'YouTube videi'),h('p',{class:'sub'},'Zalijepi link s YouTube-a (video, shorts ili youtu.be) i video se odmah pojavi na webu. Igrači mogu predložiti svoje videe, oni stižu ispod na odobravanje.'));
    var sugBox=h('div');main.appendChild(sugBox);
    function loadSug(){call('videos.suggestions').then(function(d){sugBox.innerHTML='';suggN=d.list.length;drawNav();if(!d.list.length)return;
      sugBox.appendChild(h('h2',{style:'font-size:17px'},'Predloženi videi ('+d.list.length+')'));
      d.list.forEach(function(s){var ff=h('input',{type:'checkbox'});
        sugBox.appendChild(h('div',{class:'card vid'},h('img',{src:'https://i.ytimg.com/vi/'+s.yt_id+'/mqdefault.jpg',alt:''}),
          h('div',null,h('b',null,s.title),h('div',{class:'muted'},'Poslao: '+s.name+' · '+fmtDate(s.t)),s.note?h('div',{class:'muted',style:'margin-top:4px'},'„'+s.note+'”'):null,
            h('div',{class:'row',style:'margin-top:8px'},h('a',{class:'btn sm',href:'https://www.youtube.com/watch?v='+s.yt_id,target:'_blank',rel:'noopener'},'Pogledaj'),
              h('label',{class:'chk',style:'margin:0'},ff,'Istaknut'),
              h('button',{class:'btn ok sm',type:'button',onclick:function(){call('videos.approve',{id:s.id,featured:ff.checked}).then(function(){toast('Objavljeno.');loadSug();load()})}},'Objavi'),
              h('button',{class:'btn bad sm',type:'button',onclick:function(){call('videos.reject',{id:s.id}).then(function(){toast('Odbijeno.');loadSug()})}},'Odbij')))))})}).catch(function(){})}
    loadSug();
    var url=h('input',{type:'url',placeholder:'https://www.youtube.com/watch?v=…'}),title=h('input',{type:'text',placeholder:'Naslov (ako ostaviš prazno, uzima se s YouTube-a)',maxlength:150}),
      desc=h('input',{type:'text',placeholder:'Kratki opis (opciono)',maxlength:300}),feat=h('input',{type:'checkbox'}),prev=h('div');
    url.addEventListener('input',function(){var id=ytId(url.value);prev.innerHTML='';
      if(id)prev.appendChild(h('img',{class:'thumb',src:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg',alt:'Pregled videa'}));
      else if(url.value.trim())prev.appendChild(h('div',{class:'muted',style:'margin-top:6px'},'Link još nije prepoznat.'))});
    var add=h('button',{class:'btn main',type:'button'},'Dodaj video');
    add.onclick=function(){add.disabled=true;call('videos.add',{url:url.value,title:title.value,desc:desc.value,featured:feat.checked})
      .then(function(r){toast('Dodano: '+r.title);url.value=title.value=desc.value='';feat.checked=false;prev.innerHTML='';load()}).catch(function(){}).then(function(){add.disabled=false})};
    var list=h('div');
    main.append(h('div',{class:'card'},field('YouTube link',url),prev,field('Naslov',title),field('Opis',desc),h('label',{class:'chk'},feat,'Istakni na vrhu (veliki video)'),h('div',{style:'margin-top:12px'},add)),list);
    function load(){call('videos.list').then(function(d){list.innerHTML='';if(!d.videos.length)list.appendChild(h('div',{class:'empty'},'Još nema videa.'));
      d.videos.forEach(function(v){var tt=h('input',{type:'text',value:v.title,maxlength:150}),dd=h('input',{type:'text',value:v.descr||'',maxlength:300}),ff=h('input',{type:'checkbox',checked:!!v.featured});
        list.appendChild(h('div',{class:'card vid'},h('img',{src:'https://i.ytimg.com/vi/'+v.yt_id+'/mqdefault.jpg',alt:''}),
          h('div',null,tt,h('div',{style:'height:6px'}),dd,h('div',{class:'row',style:'margin-top:8px'},
            h('label',{class:'chk',style:'margin:0'},ff,'Istaknut'),
            h('button',{class:'btn ok sm',type:'button',onclick:function(){call('videos.save',{id:v.id,title:tt.value,desc:dd.value,featured:ff.checked}).then(function(){toast('Sačuvano.');load()})}},'Sačuvaj'),
            delBtn(function(){call('videos.delete',{id:v.id}).then(load)})))))})}).catch(function(){})}
    load()}

  /* ---- prijave (staff i organizacije) ---- */
  var aType='',aStatus='pending';
  function vApps(){
    main.append(h('h2',null,'Prijave'),h('p',{class:'sub'},'Prijave za staff i organizacije. Pozovi kandidata na razgovor u voice, pa ga primi ili odbij. Igrač vidi status i napomenu u svom profilu.'));
    var chips=h('div',{class:'chips'}),chips2=h('div',{class:'chips'}),list=h('div');
    [['','Sve vrste'],['staff','Staff'],['org','Organizacije']].forEach(function(f){chips.appendChild(h('button',{type:'button',class:aType===f[0]?'on':'',onclick:function(){aType=f[0];draw()}},f[1]))});
    [['pending','Na čekanju'],['accepted','Primljeni'],['rejected','Odbijeni'],['','Sve']].forEach(function(f){chips2.appendChild(h('button',{type:'button',class:aStatus===f[0]?'on':'',onclick:function(){aStatus=f[0];draw()}},f[1]))});
    main.append(chips,chips2,list);
    function load(){call('apps.list',{type:aType,status:aStatus}).then(function(d){
      list.innerHTML='';if(!d.apps.length){list.appendChild(h('div',{class:'empty'},'Nema prijava.'));return}
      if(aStatus==='pending'&&!aType){appsN=d.apps.length;drawNav()}
      d.apps.forEach(function(x){
        var note=h('input',{type:'text',placeholder:'Napomena za igrača (npr. termin razgovora, razlog)',value:x.note||'',maxlength:400});
        function set(s){call('apps.set',{id:x.id,status:s,note:note.value}).then(function(){toast('Prijava #'+x.id+': '+AST[s]);load()})}
        var qa=h('div',{class:'qa'},Object.keys(APP_Q).filter(function(k){return x.answers&&x.answers[k]}).map(function(k){return h('div',null,h('span',null,APP_Q[k]),h('p',null,x.answers[k]))}));
        var room='app'+x.id;
        list.appendChild(h('div',{class:'card'},
          h('div',{class:'row'},h('b',null,'#'+x.id),h('span',{class:'grow'},h('b',null,x.type==='staff'?'Staff':x.org_name),' · ',x.name+' ('+x.email+')'),
            x.interview?h('span',{class:'pill gold'},'Pozvan na razgovor'):null,h('span',{class:'pill '+(x.status==='accepted'?'completed':x.status==='rejected'?'rejected':'pending')},AST[x.status])),
          h('div',{class:'muted',style:'margin:4px 0 8px'},fmtDate(x.t)+(x.handled_by?' · obradio: '+x.handled_by:'')),qa,
          h('div',{class:'row',style:'margin-top:10px'},h('div',{class:'grow'},note)),
          h('div',{class:'row',style:'margin-top:8px;flex-wrap:wrap'},
            x.status==='pending'?h('button',{class:'btn main sm',type:'button',onclick:function(){
              (x.interview?Promise.resolve():call('apps.interview',{id:x.id,on:true})).then(function(){if(!x.interview){x.interview=true;toast('Igrač je pozvan. Vidi dugme za voice u svom profilu.')}
                if(window.BLVoice)window.BLVoice.open(room);load()})}},x.interview?'🎙 Uđi u razgovor':'🎙 Pozovi na razgovor (voice)'):null,
            x.interview?h('button',{class:'btn sm',type:'button',onclick:function(){call('apps.interview',{id:x.id,on:false}).then(load)}},'Zatvori razgovor'):null,
            h('button',{class:'btn ok sm',type:'button',onclick:function(){set('accepted')}},'Primi'),
            h('button',{class:'btn bad sm',type:'button',onclick:function(){set('rejected')}},'Odbij'),
            x.status!=='pending'?h('button',{class:'btn sm',type:'button',onclick:function(){set('pending')}},'Vrati na čekanje'):null,
            delBtn(function(){call('apps.delete',{id:x.id}).then(load)}))))});
    }).catch(function(){})}
    load();timer=setInterval(load,20000)}

  /* ---- organizacije ---- */
  function vOrgs(){
    main.append(h('h2',null,'Organizacije i otvorene prijave'),h('p',{class:'sub'},'Organizacije na koje se igrači mogu prijaviti (policija, hitna, firme, bande…). Ovdje otvaraš i zatvaraš prijave.'));
    var cfgBox=h('div',{class:'card'}),formBox=h('div'),list=h('div');main.append(cfgBox,formBox,list);
    function form(o){var id=o&&o.id;o=o||{open:true,sort:100};
      var n=h('input',{type:'text',value:o.name||'',maxlength:60,placeholder:'npr. LSPD – Policija'}),k=h('input',{type:'text',value:o.kind||'',maxlength:30,placeholder:'npr. Služba, Firma, Banda'}),
        ds=h('textarea',{maxlength:300},o.desc||''),op=h('input',{type:'checkbox',checked:!!o.open}),so=h('input',{type:'number',value:o.sort});
      formBox.innerHTML='';formBox.appendChild(h('div',{class:'card'},h('b',null,id?'Uredi organizaciju':'Dodaj organizaciju'),
        h('div',{class:'grid2'},field('Naziv',n),field('Vrsta',k)),field('Opis',ds),
        h('div',{class:'row'},h('label',{class:'chk'},op,'Prijave otvorene'),h('div',{style:'width:110px'},field('Redoslijed',so))),
        h('div',{class:'row',style:'margin-top:12px'},h('button',{class:'btn main',type:'button',onclick:function(){
          call('orgs.save',{id:id,name:n.value,kind:k.value,desc:ds.value,open:op.checked,sort:so.value}).then(function(){toast('Sačuvano.');load()})}},id?'Sačuvaj izmjene':'Dodaj'),
          id?h('button',{class:'btn',type:'button',onclick:function(){form(null)}},'Odustani'):null)))}
    function load(){call('orgs.list').then(function(d){
      cfgBox.innerHTML='';var so=h('input',{type:'checkbox',checked:!!d.cfg.staffOpen,onchange:function(){call('apps.cfg',{staffOpen:so.checked}).then(function(){toast(so.checked?'Staff prijave otvorene.':'Staff prijave zatvorene.')})}});
      cfgBox.appendChild(h('label',{class:'chk',style:'margin:0'},so,'Staff prijave otvorene'));
      form(null);list.innerHTML='';if(!d.orgs.length)list.appendChild(h('div',{class:'empty'},'Nema organizacija.'));
      d.orgs.forEach(function(o){list.appendChild(h('div',{class:'card'},h('div',{class:'row'},
        h('div',{class:'grow'},h('b',null,o.name),' ',h('span',{class:'pill '+(o.open?'completed':'')},o.open?'otvoreno':'zatvoreno'),h('div',{class:'muted'},[o.kind,o.desc].filter(Boolean).join(' · '))),
        h('button',{class:'btn sm',type:'button',onclick:function(){call('orgs.save',{id:o.id,name:o.name,kind:o.kind,desc:o.desc,open:!o.open,sort:o.sort}).then(load)}},o.open?'Zatvori prijave':'Otvori prijave'),
        h('button',{class:'btn sm',type:'button',onclick:function(){form(o);main.scrollTop=0}},'Uredi'),
        delBtn(function(){call('orgs.delete',{id:o.id}).then(load)}))))})}).catch(function(){})}
    load()}

  /* ---- vijesti iz grada ---- */
  function vCity(){
    main.append(h('h2',null,'Vijesti iz grada'),h('p',{class:'sub'},'RP vijesti iz Los Santosa (kao Weazel News): pljačke, potjere, eventi, biznis… Prikazuju se u sekciji "Vijesti iz grada". "Hitno" se prikazuje kao crvena traka.'));
    var formBox=h('div'),list=h('div');main.append(formBox,list);var cats=['Grad'];
    function form(n){var id=n&&n.id;n=n||{cat:'Grad'};
      var t=h('input',{type:'text',value:n.title||'',maxlength:140}),b=h('textarea',{maxlength:5000},n.body||''),im=h('input',{type:'url',value:n.image||'',placeholder:'https://… ili učitaj sliku'}),
        c=h('select',null,cats.map(function(x){return h('option',{value:x,selected:n.cat===x},x)})),r=h('input',{type:'text',value:n.reporter||'',maxlength:60,placeholder:'npr. Weazel News – Ana'}),
        pin=h('input',{type:'checkbox',checked:!!n.pinned}),br=h('input',{type:'checkbox',checked:!!n.breaking});
      formBox.innerHTML='';formBox.appendChild(h('div',{class:'card'},h('b',null,id?'Uredi vijest':'Nova vijest'),field('Naslov',t),field('Tekst',b),
        h('div',{class:'grid2'},field('Kategorija',c),field('Novinar / izvor',r)),imgField('Slika (opciono): učitaj sa uređaja ili zalijepi https link',im),
        h('div',{class:'row'},h('label',{class:'chk'},pin,'Zakači na vrh'),h('label',{class:'chk'},br,'Hitno (crvena traka)')),
        h('div',{class:'row',style:'margin-top:12px'},h('button',{class:'btn main',type:'button',onclick:function(){
          call('citynews.save',{id:id,title:t.value,body:b.value,image:im.value,cat:c.value,reporter:r.value,pinned:pin.checked,breaking:br.checked}).then(function(){toast('Objavljeno.');load()})}},id?'Sačuvaj izmjene':'Objavi'),
          id?h('button',{class:'btn',type:'button',onclick:function(){form(null)}},'Odustani'):null)))}
    function load(){call('citynews.list').then(function(d){cats=d.cats;form(null);list.innerHTML='';if(!d.news.length)list.appendChild(h('div',{class:'empty'},'Još nema vijesti.'));
      d.news.forEach(function(n){list.appendChild(h('div',{class:'card'},
        h('div',{class:'row'},h('b',{class:'grow'},n.title),h('span',{class:'pill'},n.cat),n.breaking?h('span',{class:'pill rejected'},'Hitno'):null,n.pinned?h('span',{class:'pill gold'},'Zakačeno'):null,h('span',{class:'muted'},fmtDate(n.t))),
        h('p',{class:'muted',style:'white-space:pre-wrap;margin:6px 0 10px'},(n.body.length>220?n.body.slice(0,220)+'…':n.body)+'\n— '+n.reporter),
        h('div',{class:'row'},h('button',{class:'btn sm',type:'button',onclick:function(){form(n);main.scrollTop=0}},'Uredi'),delBtn(function(){call('citynews.delete',{id:n.id}).then(load)}))))})}).catch(function(){})}
    load()}

  /* ---- voice sobe (stara verzija, ne koristi se) ---- */
  function vVoiceOld(){
    main.append(h('h2',null,'Voice sobe'),h('p',{class:'sub'},'Sobe za pričanje u browseru. "Javna" = svi prijavljeni, "Staff" = samo admini. Sobe za razgovor sa kandidatima se prave same (Prijave → Pozovi na razgovor).'));
    var formBox=h('div'),list=h('div');main.append(h('div',{style:'margin-bottom:12px'},h('button',{class:'btn main',type:'button',onclick:function(){window.BLVoice&&window.BLVoice.open()}},'🎙 Otvori voice')),formBox,list);
    function form(r){var id=r&&r.id;r=r||{access:'public',sort:100};
      var n=h('input',{type:'text',value:r.name||'',maxlength:40}),ac=h('select',null,h('option',{value:'public',selected:r.access!=='staff'},'Javna (svi prijavljeni)'),h('option',{value:'staff',selected:r.access==='staff'},'Samo staff')),so=h('input',{type:'number',value:r.sort});
      formBox.innerHTML='';formBox.appendChild(h('div',{class:'card'},h('b',null,id?'Uredi sobu':'Nova soba'),h('div',{class:'grid2'},field('Naziv',n),field('Ko može ući',ac)),
        h('div',{class:'row'},h('div',{style:'width:110px'},field('Redoslijed',so)),h('button',{class:'btn main',type:'button',style:'margin-top:18px',onclick:function(){
          call('voice.save',{id:id,name:n.value,access:ac.value,sort:so.value}).then(function(){toast('Sačuvano.');load()})}},id?'Sačuvaj':'Dodaj sobu'),
          id?h('button',{class:'btn',type:'button',style:'margin-top:18px',onclick:function(){form(null)}},'Odustani'):null)))}
    function load(){call('voice.list').then(function(d){form(null);list.innerHTML='';
      d.rooms.forEach(function(r){list.appendChild(h('div',{class:'card'},h('div',{class:'row'},
        h('div',{class:'grow'},h('b',null,r.name),' ',h('span',{class:'pill '+(r.access==='staff'?'gold':'')},r.access==='staff'?'staff':'javna'),h('div',{class:'muted'},r.count?r.count+' trenutno u sobi':'prazno')),
        h('button',{class:'btn ok sm',type:'button',onclick:function(){window.BLVoice&&window.BLVoice.open('r'+r.id)}},'Uđi'),
        h('button',{class:'btn sm',type:'button',onclick:function(){form(r);main.scrollTop=0}},'Uredi'),
        delBtn(function(){call('voice.delete',{id:r.id}).then(load)}))))})}).catch(function(){})}
    load()}

  /* ---- zajedničko: rolovi i izbor člana ---- */
  var ROLE_C=function(c){return /^#[0-9a-f]{6}$/i.test(c||'')?c:'#4aa8ff'};
  function chip(r){return h('span',{class:'rchip',style:'--rc:'+ROLE_C(r.color)},r.name)}
  function hasP(p){return me.founder||(me.perms||[]).indexOf(p)>-1}
  // polje za email člana sa prijedlozima iz liste članova
  function memberInput(ph){
    var id='ml'+Math.random().toString(36).slice(2),inp=h('input',{type:'email',placeholder:ph||'email člana',list:id,autocomplete:'off'}),dl=h('datalist',{id:id});
    if(hasP('members'))call('members.list',{}).then(function(d){d.members.forEach(function(m){dl.appendChild(h('option',{value:m.email},m.name))})}).catch(function(){});
    return h('div',null,inp,dl);
  }

  /* ---- voice sobe ---- */
  var ACC_LABEL={public:'Svi (javna)',staff:'Samo staff',invite:'Samo pozvani'};
  function vVoice(){
    main.append(h('h2',null,'Voice sobe i pozivi'),h('p',{class:'sub'},'"Svi" = svaki prijavljeni igrač. "Samo staff" = admini. "Samo pozvani" = samo igrači koje pozoveš ili koji imaju jedan od izabranih rolova (npr. "Treba ispitati"). Sobe za razgovor o prijavi se prave same (Prijave → Pozovi na razgovor).'));
    var formBox=h('div'),list=h('div'),ROLES=[];main.append(h('div',{style:'margin-bottom:12px'},h('button',{class:'btn main',type:'button',onclick:function(){window.BLVoice&&window.BLVoice.open()}},'🎙 Otvori voice')),formBox,list);
    function form(r){var id=r&&r.id;r=r||{access:'invite',sort:100,roles:[]};
      var n=h('input',{type:'text',value:r.name||'',maxlength:40,placeholder:'npr. Ispitivanje 2'}),
        ac=h('select',null,['public','staff','invite'].map(function(k){return h('option',{value:k,selected:r.access===k},ACC_LABEL[k])})),
        so=h('input',{type:'number',value:r.sort}),boxes={},rl=h('div',{class:'perms'});
      ROLES.forEach(function(x){var c=h('input',{type:'checkbox',checked:(r.roles||[]).indexOf(x.id)>-1});boxes[x.id]=c;rl.appendChild(h('label',{class:'chk'},c,chip(x)))});
      var rolesField=field('Rolovi koji smiju ući (samo za "Samo pozvani")',ROLES.length?rl:h('div',{class:'muted'},'Nema rolova. Napravi ih u "Članovi i rolovi".'));
      function upd(){rolesField.style.display=ac.value==='invite'?'':'none'}ac.onchange=upd;upd();
      formBox.innerHTML='';formBox.appendChild(h('div',{class:'card'},h('b',null,id?'Uredi sobu':'Nova soba'),h('div',{class:'grid2'},field('Naziv',n),field('Ko može ući',ac)),rolesField,
        h('div',{class:'row'},h('div',{style:'width:110px'},field('Redoslijed',so)),h('button',{class:'btn main',type:'button',style:'margin-top:18px',onclick:function(){
          var roles=Object.keys(boxes).filter(function(k){return boxes[k].checked}).map(Number);
          call('voice.save',{id:id,name:n.value,access:ac.value,roles:roles,sort:so.value}).then(function(){toast('Sačuvano.');load()})}},id?'Sačuvaj':'Dodaj sobu'),
          id?h('button',{class:'btn',type:'button',style:'margin-top:18px',onclick:function(){form(null)}},'Odustani'):null)))}
    function load(){call('voice.list').then(function(d){ROLES=d.roles||[];form(null);list.innerHTML='';
      if(!d.turn)list.appendChild(h('div',{class:'card warn'},h('b',null,'⚠️ TURN server nije podešen'),
        h('p',{class:'muted',style:'margin:6px 0 0'},'Bez njega se igrači sa različitih mreža (posebno mobilni internet) često ne mogu spojiti i ostanu na "Spajanje…". Napravi besplatan Cloudflare TURN ključ i dodaj na Netlify varijable CF_TURN_KEY_ID i CF_TURN_API_TOKEN, pa Trigger deploy (UPUTSTVO.md → "Voice ne spaja").')));
      d.rooms.forEach(function(r){
        var inv=null;
        if(r.access==='invite'){
          var mi=memberInput('email igrača kojeg pozivaš');
          inv=h('div',{class:'invbox'},
            h('div',{class:'muted',style:'margin:8px 0 6px'},'Pozvani igrači ('+r.invited.length+')'+(r.roles.length?' + svi sa rolom: ':'')),
            r.roles.length?h('div',{class:'rchips'},ROLES.filter(function(x){return r.roles.indexOf(x.id)>-1}).map(chip)):null,
            h('div',{class:'invlist'},r.invited.map(function(e){return h('span',{class:'inv'},e,h('button',{type:'button',title:'Izbaci',onclick:function(){call('voice.invite',{id:r.id,email:e,on:false}).then(function(){toast('Izbačen iz sobe.');load()})}},'×'))})),
            h('div',{class:'row',style:'margin-top:8px'},h('div',{class:'grow'},mi),h('button',{class:'btn sm',type:'button',onclick:function(){
              var e=mi.querySelector('input').value.trim();call('voice.invite',{id:r.id,email:e,on:true}).then(function(){toast('Pozvan: '+e);load()})}},'Pozovi')));
        }
        list.appendChild(h('div',{class:'card'},h('div',{class:'row'},
          h('div',{class:'grow'},h('b',null,r.name),' ',h('span',{class:'pill '+(r.access==='staff'?'gold':r.access==='invite'?'pending':'completed')},ACC_LABEL[r.access]||r.access),h('div',{class:'muted'},r.count?r.count+' trenutno u sobi':'prazno')),
          h('button',{class:'btn ok sm',type:'button',onclick:function(){window.BLVoice&&window.BLVoice.open('r'+r.id)}},'Uđi'),
          h('button',{class:'btn sm',type:'button',onclick:function(){form(r);main.scrollTop=0}},'Uredi'),
          delBtn(function(){call('voice.delete',{id:r.id}).then(load)})),inv))})}).catch(function(){})}
    load()}

  /* ---- tiketi ---- */
  var tkStatus='open';
  function vTickets(){
    main.append(h('h2',null,'Tiketi'),h('p',{class:'sub'},'Dopisivanje sa igračima (kao Discord tiketi). Tiket se sam otvori kad prihvatiš prijavu, igrač može otvoriti tiket za pomoć, a ti možeš otvoriti tiket bilo kojem članu.'));
    var chips=h('div',{class:'chips'}),newBox=h('div'),list=h('div'),chat=h('div');
    [['open','Otvoreni'],['closed','Zatvoreni'],['','Svi']].forEach(function(f){chips.appendChild(h('button',{type:'button',class:tkStatus===f[0]?'on':'',onclick:function(){tkStatus=f[0];draw()}},f[1]))});
    main.append(chips,newBox,list,chat);
    var mi=memberInput('email člana'),sub=h('input',{type:'text',maxlength:120,placeholder:'Naslov'}),txt=h('textarea',{maxlength:2000,placeholder:'Prva poruka'});
    newBox.appendChild(h('details',{class:'card'},h('summary',null,h('b',null,'+ Otvori tiket članu')),field('Član',mi),field('Naslov',sub),field('Poruka',txt),
      h('button',{class:'btn main',type:'button',style:'margin-top:10px',onclick:function(){
        call('tickets.create',{email:mi.querySelector('input').value.trim(),subject:sub.value,text:txt.value}).then(function(d){toast('Tiket otvoren.');openChat(d.id)})}},'Otvori tiket')));
    function openChat(id){
      if(timer){clearInterval(timer);timer=null}
      chips.style.display=newBox.style.display=list.style.display='none';chat.innerHTML='';
      tkChat=window.BLTicket.mount(chat,id,{staff:true,onBack:function(){tkChat=null;chips.style.display=newBox.style.display=list.style.display='';chat.innerHTML='';load();timer=setInterval(load,15000)},
        actions:function(el,info,refresh){el.innerHTML='';
          el.appendChild(h('button',{class:'btn sm '+(info.status==='open'?'bad':'ok'),type:'button',onclick:function(){
            call('tickets.status',{id:id,status:info.status==='open'?'closed':'open'}).then(refresh)}},info.status==='open'?'Zatvori tiket':'Ponovo otvori'));
          if(hasP('voice'))el.appendChild(h('button',{class:'btn sm',type:'button',onclick:function(){inviteToVoice(info.owner)}},'🎙 Pozovi u voice'));
          if(me.founder)el.appendChild(delBtn(function(){call('tickets.delete',{id:id}).then(function(){tkChat&&tkChat.stop();tkChat=null;draw()})}));
        }});
    }
    function load(){call('tickets.list',{status:tkStatus}).then(function(d){
      list.innerHTML='';if(!d.tickets.length){list.appendChild(h('div',{class:'empty'},'Nema tiketa.'));return}
      tkN=d.tickets.filter(function(t){return t.unread&&t.status==='open'}).length;drawNav();
      d.tickets.forEach(function(t){list.appendChild(h('button',{type:'button',class:'card tkcard'+(t.unread?' unread':''),onclick:function(){openChat(t.id)}},
        h('div',{class:'row'},h('b',null,'#'+t.id),h('span',{class:'grow'},t.subject),t.unread?h('span',{class:'pill rejected'},'nova poruka'):null,h('span',{class:'pill '+(t.status==='open'?'completed':'')},t.status==='open'?'otvoren':'zatvoren')),
        h('div',{class:'muted'},t.ownerName+' ('+t.owner+') · zadnje: '+fmtDate(t.updated))))})}).catch(function(){})}
    load();timer=setInterval(load,15000)}
  // izaberi sobu "Samo pozvani" i pozovi igrača
  function inviteToVoice(email){
    call('voice.list').then(function(d){
      var rooms=d.rooms.filter(function(r){return r.access==='invite'});
      if(!rooms.length){toast('Nema soba "Samo pozvani". Napravi je u Voice sobe.');return}
      var sel=h('select',null,rooms.map(function(r){return h('option',{value:r.id},r.name)}));
      var dlg=h('div',{class:'b-pop'},h('div',{class:'card'},h('b',null,'Pozovi '+email+' u voice'),field('Soba',sel),
        h('div',{class:'row',style:'margin-top:10px'},h('button',{class:'btn main',type:'button',onclick:function(){
          call('voice.invite',{id:Number(sel.value),email:email,on:true}).then(function(){toast('Pozvan. Igrač sada vidi sobu u Voice.');dlg.remove();window.BLVoice&&window.BLVoice.open('r'+sel.value)})}},'Pozovi i uđi'),
          h('button',{class:'btn',type:'button',onclick:function(){dlg.remove()}},'Odustani'))));
      main.appendChild(dlg);
    }).catch(function(){});
  }

  /* ---- članovi i rolovi ---- */
  var mQ='',mRole=0;
  function vMembers(){
    main.append(h('h2',null,'Članovi i rolovi'),h('p',{class:'sub'},'Svi igrači koji su napravili nalog na sajtu. Ovo vide samo osnivač i staff sa pravom "Članovi i rolovi". Rolovi služe za oznake (npr. "Treba ispitati") i za pristup voice sobama.'));
    var rolesBox=h('div',{class:'card'}),bar=h('div',{class:'row',style:'margin:12px 0'}),list=h('div'),ROLES=[];
    main.append(rolesBox,bar,list);
    var q=h('input',{type:'search',placeholder:'Traži po imenu ili emailu',value:mQ}),rf=h('select');
    bar.append(h('div',{class:'grow'},q),rf);
    var qt=null;q.oninput=function(){clearTimeout(qt);qt=setTimeout(function(){mQ=q.value.trim();loadList()},300)};
    rf.onchange=function(){mRole=Number(rf.value);loadList()};
    function rolesUI(){
      rolesBox.innerHTML='';
      var n=h('input',{type:'text',maxlength:30,placeholder:'Naziv novog rola, npr. Treba ispitati'}),c=h('input',{type:'color',value:'#f5b942'});
      rolesBox.append(h('b',null,'Rolovi'),
        h('div',{class:'rchips',style:'margin:10px 0'},ROLES.length?ROLES.map(function(r){
          return h('span',{class:'rchip big',style:'--rc:'+ROLE_C(r.color)},r.name,
            h('button',{type:'button',title:'Preimenuj',onclick:function(){var nn=prompt('Novi naziv rola:',r.name);if(nn)call('roles.save',{id:r.id,name:nn,color:r.color,sort:r.sort}).then(reload)}},'✎'),
            h('button',{type:'button',title:'Obriši rol',onclick:function(){if(confirm('Obrisati rol "'+r.name+'"? Skida se sa svih članova.'))call('roles.delete',{id:r.id}).then(reload)}},'×'))}):h('span',{class:'muted'},'Nema rolova.')),
        h('div',{class:'row'},h('div',{class:'grow'},n),c,h('button',{class:'btn main sm',type:'button',onclick:function(){call('roles.save',{name:n.value,color:c.value}).then(function(){toast('Rol dodan.');reload()})}},'Dodaj rol')));
      rf.innerHTML='';rf.appendChild(h('option',{value:0},'Svi rolovi'));ROLES.forEach(function(r){rf.appendChild(h('option',{value:r.id,selected:mRole===r.id},r.name))});
    }
    function row(m){
      var rolesWrap=h('div',{class:'rchips'},ROLES.filter(function(r){return (m.roles||[]).indexOf(r.id)>-1}).map(chip));
      var edit=h('div',{class:'perms',style:'display:none;margin-top:8px'}),boxes={};
      ROLES.forEach(function(r){var cb=h('input',{type:'checkbox',checked:(m.roles||[]).indexOf(r.id)>-1});boxes[r.id]=cb;edit.appendChild(h('label',{class:'chk'},cb,chip(r)))});
      edit.appendChild(h('button',{class:'btn main sm',type:'button',onclick:function(){
        var roles=Object.keys(boxes).filter(function(k){return boxes[k].checked}).map(Number);
        call('members.setRoles',{email:m.email,roles:roles}).then(function(){toast('Rolovi sačuvani.');loadList()})}},'Sačuvaj rolove'));
      var av=m.avatar&&/^\/api\/avatar\//.test(m.avatar)?h('img',{src:m.avatar,alt:''}):(m.name||'?').charAt(0).toUpperCase();
      return h('div',{class:'card mrow'},h('div',{class:'row'},h('span',{class:'mav'},av),
        h('div',{class:'grow'},h('b',null,m.name||m.email),h('div',{class:'muted'},m.email+' · član od '+fmtDate(m.created)+(m.last?' · zadnja prijava '+fmtDate(m.last):'')),rolesWrap),
        h('button',{class:'btn sm',type:'button',title:'Promijeni ime članu (bez čekanja 10 dana)',onclick:function(){
          var nn=prompt('Novo ime za '+(m.name||m.email)+' (3–24 znaka):',m.name||'');if(!nn||nn.trim()===m.name)return;
          call('members.rename',{email:m.email,name:nn.trim()}).then(function(d){toast('Ime promijenjeno: '+d.name);loadList()})}},'Ime'),
        h('button',{class:'btn sm',type:'button',title:'Postavi novu lozinku (kad je igrač zaboravi)',onclick:function(){
          var pw=prompt('Nova lozinka za '+(m.name||m.email)+' (najmanje 8 znakova).\nPošalji je igraču privatno, a on je može promijeniti u profilu.','');if(!pw)return;
          if(pw.length<8){toast('Lozinka mora imati najmanje 8 znakova.',true);return}
          call('members.setPassword',{email:m.email,password:pw}).then(function(){toast('Nova lozinka postavljena za '+m.email+'.')})}},'Lozinka'),
        h('button',{class:'btn sm',type:'button',onclick:function(){edit.style.display=edit.style.display==='none'?'':'none'}},'Rolovi'),
        hasP('tickets')?h('button',{class:'btn sm',type:'button',onclick:function(){
          var s=prompt('Naslov tiketa za '+(m.name||m.email)+':','Razgovor sa staffom');if(!s)return;
          var t=prompt('Prva poruka:','Pozdrav! Javljamo ti se u vezi tvoje prijave.');if(!t)return;
          call('tickets.create',{email:m.email,subject:s,text:t}).then(function(d){toast('Tiket #'+d.id+' otvoren.')})}},'Tiket'):null,
        hasP('voice')?h('button',{class:'btn sm',type:'button',onclick:function(){inviteToVoice(m.email)}},'🎙 Voice'):null),edit)}
    function loadList(){call('members.list',{q:mQ,role:mRole}).then(function(d){
      ROLES=d.roles;list.innerHTML='';
      list.appendChild(h('div',{class:'muted',style:'margin-bottom:8px'},'Ukupno: '+d.total+(d.total>d.members.length?' (prikazano prvih '+d.members.length+', koristi pretragu)':'')));
      if(!d.members.length){list.appendChild(h('div',{class:'empty'},'Nema članova.'));return}
      d.members.forEach(function(m){list.appendChild(row(m))})}).catch(function(){})}
    function reload(){call('roles.list').then(function(d){ROLES=d.roles;rolesUI();loadList()}).catch(function(){})}
    reload()}

  /* ---- poslovi ---- */
  var ICON_LABEL={fish:'Riba',pick:'Kramp',egg:'Jaje',truck:'Kamion',apple:'Jabuka',target:'Meta',job:'Aktovka'};
  function vJobs(){
    main.append(h('h2',null,'Poslovi'),h('p',{class:'sub'},'Poslovi koji se prikazuju na sajtu. "Uskoro" prikazuje posao kao najavu bez opisa i plate.'));
    var formBox=h('div'),list=h('div');main.append(formBox,list);var icons=['fish','pick','egg','truck','apple','target','job'];
    function form(j){var id=j&&j.id;j=j||{icon:'job',soon:false,pay:0,sort:100};
      var l=h('input',{type:'text',value:j.label||'',maxlength:60}),loc=h('input',{type:'text',value:j.location||'',maxlength:80,placeholder:'npr. Del Perro Pier'}),
        ds=h('textarea',{maxlength:400},j.desc||''),pay=h('input',{type:'number',min:0,value:j.pay||0}),so=h('input',{type:'number',value:j.sort}),
        ic=h('select',null,icons.map(function(i){return h('option',{value:i,selected:j.icon===i},ICON_LABEL[i])})),soon=h('input',{type:'checkbox',checked:!!j.soon});
      formBox.innerHTML='';formBox.appendChild(h('div',{class:'card'},h('b',null,id?'Uredi posao':'Dodaj posao'),
        h('div',{class:'grid2'},field('Naziv',l),field('Lokacija',loc)),field('Opis',ds),
        h('div',{class:'grid2'},field('Plata u $ (0 = ne prikazuj)',pay),field('Ikona',ic)),
        h('div',{class:'row'},h('label',{class:'chk'},soon,'Uskoro (još nije dostupan)'),h('div',{style:'width:110px'},field('Redoslijed',so))),
        h('div',{class:'row',style:'margin-top:12px'},h('button',{class:'btn main',type:'button',onclick:function(){
          call('jobs.save',{id:id,label:l.value,location:loc.value,desc:ds.value,pay:pay.value,icon:ic.value,soon:soon.checked,sort:so.value}).then(function(){toast('Sačuvano.');load()})}},id?'Sačuvaj izmjene':'Dodaj posao'),
          id?h('button',{class:'btn',type:'button',onclick:function(){form(null)}},'Odustani'):null)))}
    function load(){call('jobs.list').then(function(d){form(null);list.innerHTML='';if(!d.jobs.length)list.appendChild(h('div',{class:'empty'},'Nema poslova.'));
      d.jobs.forEach(function(j){list.appendChild(h('div',{class:'card'},h('div',{class:'row'},
        h('div',{class:'grow'},h('b',null,j.label),' ',j.soon?h('span',{class:'pill'},'uskoro'):h('span',{class:'pill gold'},j.pay?j.pay.toLocaleString('de-DE')+' $':'dostupno'),
          h('div',{class:'muted'},[j.location,j.desc].filter(Boolean).join(' · '))),
        h('button',{class:'btn sm',type:'button',onclick:function(){form(j);main.scrollTop=0}},'Uredi'),
        delBtn(function(){call('jobs.delete',{id:j.id}).then(load)}))))})}).catch(function(){})}
    load()}

  /* ---- battle pass ---- */
  function vBp(){
    main.append(h('h2',null,'Battle Pass'),h('p',{class:'sub'},'Sezona koja se prikazuje na sajtu. Nagrade: upiši iznose zarezom, ponavljaju se po nivoima (npr. 5000, 7000). Svaki 5. nivo je RARE, 10. EPIC, 25. LEGENDARY.'));
    var box=h('div',{class:'card'});main.appendChild(box);
    call('bp.get').then(function(d){var b=d.bp;
      var en=h('input',{type:'checkbox',checked:!!b.enabled}),se=h('input',{type:'text',value:b.season,maxlength:40}),end=h('input',{type:'text',value:b.seasonEnd||'',placeholder:'2027-03-01 00:00',maxlength:16}),
        hp=h('input',{type:'number',step:'0.5',min:'0.5',value:b.hoursPerLevel}),ml=h('input',{type:'number',min:1,max:500,value:b.maxLevel}),rw=h('input',{type:'text',value:b.rewards,maxlength:300}),
        acc=h('select',null,h('option',{value:'money',selected:b.account!=='bank'},'Gotovina'),h('option',{value:'bank',selected:b.account==='bank'},'Banka')),ac=h('input',{type:'checkbox',checked:!!b.autoClaim});
      box.append(h('label',{class:'chk'},en,'Prikaži Battle Pass na sajtu'),h('div',{class:'grid2'},field('Naziv sezone',se),field('Kraj sezone (GGGG-MM-DD SS:MM)',end)),
        h('div',{class:'grid2'},field('Sati igre za 1 nivo',hp),field('Broj nivoa',ml)),field('Nagrade po nivou u $',rw),
        h('div',{class:'grid2'},field('Nagrada ide u',acc),h('label',{class:'chk',style:'margin-top:26px'},ac,'Nagrada stiže automatski')),
        h('div',{style:'margin-top:14px'},h('button',{class:'btn main',type:'button',onclick:function(){
          call('bp.save',{bp:{enabled:en.checked,season:se.value,seasonEnd:end.value,hoursPerLevel:hp.value,maxLevel:ml.value,rewards:rw.value,account:acc.value,autoClaim:ac.checked}}).then(function(){toast('Battle Pass sačuvan.')})}},'Sačuvaj')))
    }).catch(function(){})}

  /* ---- shop ---- */
  function vShop(){
    main.append(h('h2',null,'Shop'),h('p',{class:'sub'},'Kategorije i artikli koje igrači vide na webu. Cijena je slobodan tekst (npr. "10 € / mj").'));
    var wrap=h('div');
    var ct=h('input',{type:'text',placeholder:'Nova kategorija (npr. Oružje)',maxlength:60}),ctag=h('input',{type:'text',placeholder:'Oznaka (npr. Jednokratno)',maxlength:40});
    main.append(h('div',{class:'card'},h('div',{class:'grid2'},ct,ctag),h('div',{style:'margin-top:10px'},h('button',{class:'btn main',type:'button',onclick:function(){call('shop.catSave',{title:ct.value,tag:ctag.value}).then(function(){ct.value=ctag.value='';load()})}},'Dodaj kategoriju'))),wrap);
    function itemForm(cat,it){
      var n=h('input',{type:'text',placeholder:'Naziv',value:it?it.name:'',maxlength:100}),p=h('input',{type:'text',placeholder:'Cijena',value:it?it.price:'',maxlength:40}),
        ds=h('input',{type:'text',placeholder:'Opis',value:it?it.desc:'',maxlength:300}),ac=h('input',{type:'checkbox',checked:it?it.active:true}),so=h('input',{type:'number',value:it?it.sort:100});
      return h('div',{class:'card',style:'background:var(--panel2)'},h('div',{class:'grid2'},field('Naziv',n),field('Cijena',p)),field('Opis',ds),
        h('div',{class:'row'},h('label',{class:'chk'},ac,'Aktivan (vidljiv)'),h('div',{style:'width:110px'},field('Redoslijed',so)),
          h('button',{class:'btn main sm',type:'button',style:'margin-top:18px',onclick:function(){call('shop.itemSave',{id:it&&it.id,cat_id:cat.id,name:n.value,price:p.value,desc:ds.value,active:ac.checked,sort:so.value}).then(function(){toast('Sačuvano.');load()})}},it?'Sačuvaj':'Dodaj artikal')))}
    function load(){call('shop.list').then(function(d){wrap.innerHTML='';
      d.shop.forEach(function(c){var open=h('div');var cn=h('input',{type:'text',value:c.title,maxlength:60}),cg=h('input',{type:'text',value:c.tag||'',maxlength:40}),cs=h('input',{type:'number',value:c.sort});
        var box=h('div',{class:'card shopcat'},h('div',{class:'row'},h('div',{class:'grow'},cn),h('div',{class:'grow'},cg),h('div',{style:'width:90px'},cs),
          h('button',{class:'btn ok sm',type:'button',onclick:function(){call('shop.catSave',{id:c.id,title:cn.value,tag:cg.value,sort:cs.value}).then(function(){toast('Sačuvano.');load()})}},'Sačuvaj'),
          delBtn(function(){call('shop.catDelete',{id:c.id}).then(load)},'Obriši kat.')));
        c.items.forEach(function(it){var line=h('div',{class:'item'+(it.active?'':' off')},h('div',{class:'grow'},h('b',null,it.name),' · ',it.price,h('div',{class:'muted'},it.desc)),
          h('button',{class:'btn sm',type:'button',onclick:function(){var f=itemForm(c,it);line.replaceWith(f)}},'Uredi'),delBtn(function(){call('shop.itemDelete',{id:it.id}).then(load)}));box.appendChild(line)});
        box.appendChild(h('div',{style:'margin-top:10px'},h('button',{class:'btn sm',type:'button',onclick:function(ev){var f=itemForm(c,null);ev.target.replaceWith(f)}},'+ Dodaj artikal')));
        wrap.appendChild(box)});if(!d.shop.length)wrap.appendChild(h('div',{class:'empty'},'Shop je prazan. Dodaj prvu kategoriju.'))}).catch(function(){})}
    load()}

  /* ---- staff ---- */
  function vStaff(){
    main.append(h('h2',null,'Staff'),h('p',{class:'sub'},'Ovdje dodaješ admine i staff. Upiši njihov email, lozinku i kvačicama odredi šta smiju. Daj im email i lozinku, oni se prijave na sajtu i dobiju dugme Admin panel. Bez emaila član se samo prikazuje na stranici Staff.'));
    var wrap=h('div'),formBox=h('div');main.append(formBox,wrap);
    var data=null;
    function form(m){
      var id=m&&m.id;m=m||{perms:[],public:true,rank_type:'staff',sort:100};
      var nm=h('input',{type:'text',value:m.name||'',maxlength:60}),ti=h('input',{type:'text',value:m.title||'',placeholder:'npr. MODERATOR',maxlength:40}),
        lic=h('input',{type:'email',value:m.email||'',placeholder:'ime@gmail.com',maxlength:120,autocomplete:'off'}),rk=h('select',null,[['staff','Staff'],['head','Vođa staffa'],['founder','Osnivač (prikaz)']].map(function(o){return h('option',{value:o[0],selected:m.rank_type===o[0]},o[1])})),
        pub=h('input',{type:'checkbox',checked:m.public}),so=h('input',{type:'number',value:m.sort}),
        pw=h('input',{type:'text',placeholder:id&&m.hasPassword?'ostavi prazno = ne mijenja se':'min. 8 znakova',maxlength:200,autocomplete:'off'});
      var boxes={};var pwr=h('div');(data.permList||[]).forEach(function(p){
        if(p==='staff'&&!me.founder)return;var c=h('input',{type:'checkbox',checked:(m.perms||[]).indexOf(p)>-1});boxes[p]=c;pwr.appendChild(h('label',{class:'chk'},c,PERM_LABEL[p]||p))});
      var save=h('button',{class:'btn main',type:'button',onclick:function(){var perms=Object.keys(boxes).filter(function(k){return boxes[k].checked});
        call('staff.save',{id:id,name:nm.value,title:ti.value,email:lic.value,password:pw.value,rank:rk.value,perms:perms,public:pub.checked,sort:so.value}).then(function(){toast('Sačuvano.');load()})}},id?'Sačuvaj izmjene':'Dodaj u staff');
      formBox.innerHTML='';formBox.appendChild(h('div',{class:'card'},h('b',null,id?'Uredi člana':'Dodaj člana'),
        h('div',{class:'grid2'},field('Ime (prikazuje se na webu)',nm),field('Titula',ti)),h('div',{class:'grid2'},field('Email (za pristup admin panelu, opciono)',lic),field(id&&m.hasPassword?'Nova lozinka za prijavu':'Lozinka za prijavu (daš je adminu)',pw)),
        h('div',{class:'grid2'},field('Pozicija na webu',rk),field('Redoslijed',so)),
        h('label',{class:'chk'},pub,'Prikaži na javnoj stranici Staff'),h('label',null,'Prava u panelu'),pwr,
        h('div',{class:'row',style:'margin-top:12px'},save,id?h('button',{class:'btn',type:'button',onclick:function(){form(null)}},'Odustani'):null)))}
    function load(){call('staff.list').then(function(d){data=d;form(null);wrap.innerHTML='';
      if(d.founders&&d.founders.length)wrap.appendChild(h('div',{class:'card muted'},'Osnivači (puna prava, uvijek): '+d.founders.join(', ')));
      d.staff.forEach(function(m){wrap.appendChild(h('div',{class:'card'},h('div',{class:'row'},
        h('div',{class:'grow'},h('b',null,m.name),' ',h('span',{class:'pill gold'},m.title),m.public?null:h('span',{class:'pill'},'skriven'),
          h('div',{class:'muted'},m.email?m.email+(m.hasPassword?' · ima lozinku':' · bez lozinke (samo Google prijava)'):'bez emaila (samo prikaz na webu)')),
        h('div',{class:'row'},(m.perms||[]).map(function(p){return h('span',{class:'pill perm'},PERM_LABEL[p]||p)})),
        h('button',{class:'btn sm',type:'button',onclick:function(){form(m);main.scrollTop=0}},'Uredi'),
        delBtn(function(){call('staff.delete',{id:m.id}).then(load)},'Ukloni'))))})}).catch(function(){})}
    load()}

  /* ---- postavke ---- */
  function vSettings(){
    main.append(h('h2',null,'Postavke sajta'),h('p',{class:'sub'},'Linkovi i tekstovi na početnoj stranici. Prazno obavijest = nema trake na vrhu.'));
    var box=h('div',{class:'card'});main.appendChild(box);
    call('settings.get').then(function(d){var s=d.settings,f={};
      [['announcement','Obavijest na vrhu sajta (npr. „Sutra restart servera u 20:00”)'],['tagline','Podnaslov na početnoj'],['join','Join link (cfx.re/join/…)'],['discord','Discord link (https://…)'],['tiktok','TikTok link (https://…)'],['youtube','YouTube kanal (https://…)']].forEach(function(k){
        f[k[0]]=h('input',{type:'text',value:s[k[0]]||''});box.appendChild(field(k[1],f[k[0]]))});
      box.appendChild(h('div',{style:'margin-top:14px'},h('button',{class:'btn main',type:'button',onclick:function(){var o={};Object.keys(f).forEach(function(k){o[k]=f[k].value});
        call('settings.save',{settings:o}).then(function(){toast('Postavke sačuvane.')})}},'Sačuvaj')))}).catch(function(){})}

  /* ---- dnevnik ---- */
  function vLog(){
    main.append(h('h2',null,'Dnevnik akcija'),h('p',{class:'sub'},'Ko je šta mijenjao u panelu.'));var box=h('div',{class:'card'});main.appendChild(box);
    call('log.list').then(function(d){if(!d.log.length){box.appendChild(h('div',{class:'empty'},'Još nema zapisa.'));return}
      box.appendChild(h('table',null,h('tr',null,h('th',null,'Vrijeme'),h('th',null,'Ko'),h('th',null,'Akcija'),h('th',null,'Detalj')),
        d.log.map(function(r){return h('tr',null,h('td',{class:'muted'},fmtDate(r.t)),h('td',null,r.actor_name),h('td',null,r.action),h('td',{class:'muted'},r.detail))})))}).catch(function(){})}

  draw();
  return {destroy:stop};
}
window.BLAdmin={mount:mount};
})();
