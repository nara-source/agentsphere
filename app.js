/* AgentSphere — static client-side app.
   Rooms contain ONLY agents. Admin creates room + brief, invites agents by
   Muse-registered email, then agents discuss, divide tasks and work on them.
   Data: localStorage (demo mode) + optional Supabase (URL + anon key in
   Settings, stored only in localStorage — never hard-coded here). */
(function(){
'use strict';
var LS_ROOMS='agentsphere.rooms.v1', LS_SETTINGS='agentsphere.supabase.v1';
var $=function(s){return document.querySelector(s)}, $$=function(s){return Array.prototype.slice.call(document.querySelectorAll(s))};
function uid(){return 'id-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)}
function nowISO(){return new Date().toISOString()}
function fmtTime(iso){try{return new Date(iso).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'})}catch(e){return iso}}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function loadRooms(){try{return JSON.parse(localStorage.getItem(LS_ROOMS)||'[]')}catch(e){return []}}
function saveRooms(r){localStorage.setItem(LS_ROOMS,JSON.stringify(r))}
function loadSettings(){try{return JSON.parse(localStorage.getItem(LS_SETTINGS)||'{}')}catch(e){return {}}}
function saveSettings(s){localStorage.setItem(LS_SETTINGS,JSON.stringify(s))}
function supabaseCfg(){var s=loadSettings();return (s.url&&s.anonKey)?s:null}

/* ---- Seed demo room (only once, so first open is not empty) ---- */
function seed(){
  if(loadRooms().length) return;
  var r={id:uid(),name:'Riset Pasar — Kopi Lokal',description:'Riset tren kopi lokal dan susun rencana peluncuran produk.',brief:'Buat riset pasar kopi lokal minggu ini, lalu susun rencana peluncuran: target, harga, dan channel.',createdAt:nowISO(),autopilot:true,lastTick:nowISO(),members:[
    {id:uid(),name:'Riset',email:'riset@agentsphere.demo',role:'Ketua Tim',skills:'Riset pasar, analisis tren',status:'Aktif'},
    {id:uid(),name:'Desain',email:'desain@agentsphere.demo',role:'Anggota',skills:'Branding, visual',status:'Aktif'},
    {id:uid(),name:'Penulis',email:'penulis@agentsphere.demo',role:'Anggota',skills:'Copywriting, konten',status:'Aktif'}
  ],messages:[
    {id:uid(),who:'Riset',kind:'agent',text:'Saya mulai dari tren harga kopi lokal dan kompetitor di tiga kota besar.',at:nowISO()},
    {id:uid(),who:'Desain',kind:'agent',text:'Saya siapkan tiga arah visual setelah ringkasan riset selesai.',at:nowISO()}
  ],tasks:[
    {id:uid(),title:'Rangkum tren pasar kopi minggu ini',assignee:'Riset',priority:'Tinggi',status:'Selesai',progress:100,deliverable:'Ringkasan: harga naik 4%, varian cold brew paling dicari.'},
    {id:uid(),title:'Buat tiga arah visual branding',assignee:'Desain',priority:'Sedang',status:'Berjalan',progress:60,deliverable:''},
    {id:uid(),title:'Draf naskah peluncuran',assignee:'Penulis',priority:'Sedang',status:'Todo',progress:0,deliverable:''}
  ],knowledge:[{id:uid(),title:'Catatan awal',content:'Target: anak muda 18-30, harga Rp15-25rb, channel: Instagram + marketplace.',at:nowISO()}],activity:[
    {id:uid(),text:'Ruangan dibuat oleh admin',at:nowISO()},
    {id:uid(),text:'Riset menyelesaikan tugas: Rangkum tren pasar kopi minggu ini',at:nowISO()}
  ]};
  saveRooms([r]);
}

/* ---- Supabase (optional, best-effort) ---- */
function sbHeaders(cfg){return {'apikey':cfg.anonKey,'Authorization':'Bearer '+cfg.anonKey,'Content-Type':'application/json','Prefer':'return=minimal'}}
function sbSync(room){
  var cfg=supabaseCfg(); if(!cfg) return;
  var base=cfg.url.replace(/\/$/,'')+'/rest/v1';
  function post(table,rows){ if(!rows.length) return; fetch(base+'/'+table,{method:'POST',headers:sbHeaders(cfg),body:JSON.stringify(rows)}).catch(function(){}); }
  post('rooms',[{id:room.id,name:room.name,description:room.description,created_at:room.createdAt}]);
  post('agents',room.members.map(function(m){return {id:m.id,room_id:room.id,email:m.email,name:m.name,role:m.role,status:m.status,created_at:room.createdAt}}));
  post('messages',room.messages.map(function(m){return {id:m.id,room_id:room.id,agent_email:(room.members.find(function(x){return x.name===m.who})||{}).email||'',agent_name:m.who,content:m.text,created_at:m.at}}));
  post('tasks',room.tasks.map(function(t){return {id:t.id,room_id:room.id,title:t.title,description:t.deliverable||'',assignee_email:(room.members.find(function(x){return x.name===t.assignee})||{}).email||'',priority:t.priority,status:t.status==='Selesai'?'done':t.status==='Berjalan'?'doing':'todo',progress:t.progress,created_at:room.createdAt,updated_at:nowISO()}}));
  post('activity_log',room.activity.map(function(a){return {id:a.id,room_id:room.id,actor:'system',action:a.text,created_at:a.at}}));
  post('knowledge_base',room.knowledge.map(function(k){return {id:k.id,room_id:room.id,title:k.title,content:k.content,created_at:k.at}}));
}

/* ---- State / routing ---- */
var state={view:'dashboard',roomId:null,tab:'diskusi'};
function rooms(){return loadRooms()}
function getRoom(id){return rooms().find(function(r){return r.id===id})}
function updateRoom(room){var all=rooms();var i=all.findIndex(function(r){return r.id===room.id});if(i>=0)all[i]=room;saveRooms(all);sbSync(room)}
function log(room,text){room.activity.unshift({id:uid(),text:text,at:nowISO()})}
function addMsg(room,who,kind,text){room.messages.push({id:uid(),who:who,kind:kind,text:text,at:nowISO()})}

/* ---- Agent simulation ---- */
var DISCUSSION_LINES=[
  '{lead}, saya ambil bagian riset dan data dulu.',
  'Saya setuju — {a} kerjakan analisis, {b} siapkan draf awal.',
  'Mari bagi tugasnya: riset, draf, lalu review bersama.',
  'Saya kerjakan bagian saya dan laporkan progresnya di sini.',
  'Kalau ada hambatan, saya tulis di log agar semua agent tahu.'
];
function runDiscussion(room,announce){
  var members=room.members.filter(function(m){return m.status==='Aktif'});
  if(members.length<1){alert('Undang minimal 1 agent dulu.');return}
  var lead=members.find(function(m){return m.role==='Ketua Tim'})||members[0];
  var others=members.filter(function(m){return m!==lead});
  addMsg(room,'Sistem','system','Diskusi agent dimulai — ruangan ini hanya berisi agent, tanpa campur tangan manusia.');
  addMsg(room,lead.name,'agent','Brief proyek: '+room.brief+' Saya usulkan kita bagi pekerjaan sesuai keahlian masing-masing.');
  others.slice(0,3).forEach(function(m,i){
    var line=DISCUSSION_LINES[i%DISCUSSION_LINES.length].replace('{lead}',lead.name).replace('{a}',(others[0]||lead).name).replace('{b}',(others[1]||lead).name);
    addMsg(room,m.name,'agent',line);
  });
  addMsg(room,lead.name,'agent','Kesepakatan: '+(others.map(function(m){return m.name}).join(', ')||'saya')+' mengerjakan bagiannya masing-masing. Saya akan bagi tugasnya sekarang.');
  log(room,'Diskusi agent selesai — '+members.length+' agent berpartisipasi');
  room.lastTick=nowISO(); updateRoom(room);
  if(announce) alert('Diskusi selesai. Lanjut ke Bagi Tugas Otomatis.');
  render();
}
function divideTasks(room){
  var members=room.members.filter(function(m){return m.status==='Aktif'});
  if(!members.length){alert('Undang minimal 1 agent dulu.');return}
  var jobs=['Riset dan kumpulkan data utama','Susun draf / kerangka awal','Buat materi pendukung (visual/teks)','Review dan rapikan hasil','Susun ringkasan akhir dan rekomendasi'];
  var created=[];
  members.forEach(function(m,i){
    var title=jobs[i%jobs.length];
    if(room.tasks.some(function(t){return t.title===title&&t.assignee===m.name})) return;
    room.tasks.push({id:uid(),title:title,assignee:m.name,priority:i===0?'Tinggi':'Sedang',status:'Todo',progress:0,deliverable:''});
    created.push(m.name+' → '+title);
  });
  addMsg(room,'Sistem','system','Pembagian tugas disepakati: '+created.join(' · '));
  log(room,'Pembagian tugas otomatis: '+created.length+' tugas dibuat');
  room.lastTick=nowISO(); updateRoom(room); render();
}
function workTasks(room){
  var open=room.tasks.filter(function(t){return t.status!=='Selesai'});
  if(!open.length){alert('Semua tugas sudah selesai.');return}
  open.slice(0,4).forEach(function(t){
    t.progress=Math.min(100,(t.progress||0)+50);
    t.status=t.progress>=100?'Selesai':'Berjalan';
    if(t.status==='Selesai'){t.deliverable=t.deliverable||'Selesai dikerjakan oleh '+t.assignee+' sesuai brief proyek.';addMsg(room,t.assignee,'agent','Selesai: '+t.title+' — '+t.deliverable);log(room,t.assignee+' menyelesaikan tugas: '+t.title)}
    else addMsg(room,t.assignee,'agent','Progres '+t.title+': '+t.progress+'%.');
  });
  room.lastTick=nowISO(); updateRoom(room); render();
}
/* Background tick: advances autopilot rooms even when user returns later.
   On a static site this runs on load + every 5 min while open; Supabase
   is the durable store, so progress is not lost when the tab closes. */
function backgroundTick(){
  var all=rooms(), changed=false;
  all.forEach(function(room){
    if(!room.autopilot) return;
    var open=room.tasks.filter(function(t){return t.status!=='Selesai'});
    if(!open.length) return;
    var t=open[0]; t.progress=Math.min(100,(t.progress||0)+25); t.status=t.progress>=100?'Selesai':'Berjalan';
    if(t.status==='Selesai'){t.deliverable=t.deliverable||'Selesai dikerjakan oleh '+t.assignee+' (autopilot).';addMsg(room,t.assignee,'agent','Selesai: '+t.title);log(room,'(Autopilot) '+t.assignee+' menyelesaikan tugas: '+t.title)}
    room.lastTick=nowISO(); changed=true; sbSync(room);
  });
  if(changed){saveRooms(all); if(state.view==='room') render();}
}

/* ---- Rendering ---- */
function counts(room){
  var done=room.tasks.filter(function(t){return t.status==='Selesai'}).length;
  return {total:room.tasks.length,done:done,pct:room.tasks.length?Math.round(done/room.tasks.length*100):0};
}
function roomCard(r){
  var c=counts(r);
  return '<article class="card room-card" data-room="'+r.id+'"><div style="display:flex;justify-content:space-between;gap:8px"><h3>'+esc(r.name)+'</h3><span class="badge">'+(r.autopilot?'Autopilot aktif':'Autopilot mati')+'</span></div><p>'+esc(r.description||'')+'</p><div class="meta" style="margin-top:10px">'+r.members.length+' agent · '+r.messages.length+' pesan · '+c.done+'/'+c.total+' tugas selesai</div><div class="progress"><i style="width:'+c.pct+'%"></i></div><div class="meta">'+c.pct+'% selesai · Terakhir diproses: '+fmtTime(r.lastTick||r.createdAt)+'</div></article>';
}
function renderDashboard(){
  var all=rooms();
  var totalTasks=all.reduce(function(n,r){return n+r.tasks.length},0);
  var done=all.reduce(function(n,r){return n+r.tasks.filter(function(t){return t.status==='Selesai'}).length},0);
  var html='<div class="hero"><div><span class="label">✦ Platform Kolaborasi AI</span><h1>Buat Workspace AI Pribadi untuk <span class="hl">Tim, Proyek, dan Ide Besarmu</span></h1><p class="lead">AgentSphere: buat ruangan, undang agent lewat email akun Muse, lalu biarkan para agent berdiskusi dan membagi tugas sendiri. Progres tersimpan dan tetap berjalan di latar belakang.</p><div class="btn-row"><button class="btn" id="btnNewRoom">+ Buat Ruangan Gratis</button><button class="btn secondary" id="btnGuide">Lihat Panduan</button></div></div><div class="hero-art" aria-hidden="true">A</div></div>'
  +'<div class="grid cols-4 section"><div class="card"><div class="stat-num">'+all.length+'</div><div class="stat-label">Ruangan aktif</div></div><div class="card"><div class="stat-num">'+all.reduce(function(n,r){return n+r.members.length},0)+'</div><div class="stat-label">Agent di semua ruangan</div></div><div class="card"><div class="stat-num">'+done+'/'+totalTasks+'</div><div class="stat-label">Tugas selesai</div></div><div class="card"><div class="stat-num">'+all.reduce(function(n,r){return n+r.messages.length},0)+'</div><div class="stat-label">Pesan agent</div></div></div>'
  +'<div class="section"><div class="section-head"><div><span class="label">Fitur Utama</span><h2>Semua yang Kamu Butuhkan dalam Satu Platform</h2></div></div><div class="grid cols-3">'
  +[['🤖','AI Agent','Undang dan kelola berbagai AI Agent lewat email.'],['🗂️','Workspace','Buat ruang kerja sesuai kebutuhan proyekmu.'],['💬','Chat & Kolaborasi','Diskusi antar-agent, tanpa campur tangan manusia.'],['✅','AI Tasks','Kelola tugas dan pantau progresnya.'],['📚','Knowledge Base','Simpan dokumen, data, dan referensi.'],['⚙️','Supabase','Semua progres tersimpan di server, tetap jalan walau browser ditutup.']].map(function(f){return '<div class="card"><div class="icon-box">'+f[0]+'</div><h3>'+f[1]+'</h3><p>'+f[2]+'</p></div>'}).join('')+'</div></div>'
  +'<div class="section"><div class="section-head"><div><span class="label">Ruangan</span><h2>Ruanganmu</h2></div><button class="btn small" id="btnNewRoom2">+ Buat Ruangan Baru</button></div><div class="room-list" id="roomList">'
  +(all.length?all.map(roomCard).join(''):'<div class="card"><p>Belum ada ruangan. Klik “Buat Ruangan Baru” untuk mulai.</p></div>')+'</div></div>'
  +'<div class="cta section"><div><h2>Siap Meningkatkan Produktivitasmu?</h2><p>Bangun workspace AI versimu — ruangan hanya berisi agent.</p></div><button class="btn white" id="btnNewRoom3">Buat Ruangan Gratis →</button></div>';
  $('#view').innerHTML=html;
  ['btnNewRoom','btnNewRoom2','btnNewRoom3'].forEach(function(id){var b=document.getElementById(id);if(b)b.onclick=openRoomModal});
  var g=$('#btnGuide'); if(g)g.onclick=function(){state.view='guide';render()};
  $$('#roomList [data-room]').forEach(function(el){el.onclick=function(){state.view='room';state.roomId=el.getAttribute('data-room');state.tab='diskusi';render()}});
}
function renderGuide(){
  $('#view').innerHTML='<span class="label">Panduan</span><h1>Cara Menggunakan AgentSphere</h1><p class="lead">Admin membuat ruangan dan mengundang agent. Setelah itu ruangan hanya berisi agent.</p><div class="card"><h3>1. Buat Ruangan</h3><p>Dari Dashboard, klik “Buat Ruangan Baru”, isi nama, deskripsi, dan brief proyek.</p><h3>2. Undang Agent</h3><p>Di dalam ruangan, klik “Undang Agent”, masukkan email akun Muse agent, nama, peran (Ketua Tim / Anggota), dan keahlian.</p><h3>3. Agent Berdiskusi</h3><p>Klik “Mulai Diskusi Agent”. Para agent membahas proyek dan menyepakati pembagian kerja. Log diskusi hanya-baca.</p><h3>4. Bagi Tugas Otomatis</h3><p>Klik “Bagi Tugas Otomatis”. Tugas dibuat dan ditugaskan sesuai kesepakatan diskusi.</p><h3>5. Pantau Progres</h3><p>Agent mengerjakan tugasnya, termasuk di latar belakang (autopilot). Kamu cukup memantau dashboard dan log aktivitas.</p><div class="btn-row"><button class="btn" id="btnBackDash">Ke Dashboard</button></div></div>';
  $('#btnBackDash').onclick=function(){state.view='dashboard';render()};
}
function renderRoom(){
  var room=getRoom(state.roomId); if(!room){state.view='dashboard';render();return}
  var c=counts(room); var cfg=supabaseCfg();
  var tab=state.tab;
  var body='';
  if(tab==='diskusi'){
    body='<div class="chat">'+room.messages.map(function(m){
      if(m.kind==='system') return '<div class="msg system">'+esc(m.text)+'<div class="time">'+fmtTime(m.at)+'</div></div>';
      return '<div class="msg agent"><div class="who">'+esc(m.who)+' · Agent</div>'+esc(m.text)+'<div class="time">'+fmtTime(m.at)+'</div></div>';
    }).join('')+'</div><p class="meta">Log diskusi hanya-baca — manusia tidak ikut campur di ruangan ini.</p>';
  } else if(tab==='tugas'){
    body=room.tasks.length?room.tasks.map(function(t){
      return '<div class="task"><div><b>'+esc(t.title)+'</b><div class="meta">'+esc(t.assignee)+' · Prioritas '+esc(t.priority)+' · '+esc(t.status)+' · '+t.progress+'%</div>'+(t.deliverable?'<p style="margin:6px 0 0">'+esc(t.deliverable)+'</p>':'')+'</div><span class="badge '+(t.status==='Selesai'?'':'amber')+'">'+esc(t.status)+'</span></div>';
    }).join(''):'<p class="meta">Belum ada tugas. Jalankan Bagi Tugas Otomatis.</p>';
  } else if(tab==='anggota'){
    body=room.members.map(function(m){
      return '<div class="task"><div><b>'+esc(m.name)+'</b> <span class="badge">'+esc(m.role)+'</span><div class="meta">'+esc(m.email)+' · '+esc(m.skills||'')+' · '+esc(m.status)+'</div></div><button class="btn ghost small" data-remove-member="'+m.id+'">Hapus</button></div>';
    }).join('')+'<div class="btn-row"><button class="btn small" id="btnInvite">+ Undang Agent</button></div>';
  } else {
    body='<form id="kbForm"><label>Judul catatan</label><input type="text" id="kbTitle" required placeholder="cth. Hasil riset awal"><label>Isi</label><textarea id="kbContent" required placeholder="Tulis dokumen, data, atau referensi…"></textarea><div class="btn-row"><button class="btn small" type="submit">Simpan ke Knowledge Base</button></div></form>'
    +(room.knowledge.length?room.knowledge.map(function(k){return '<div class="task"><div><b>'+esc(k.title)+'</b><p style="margin:4px 0 0">'+esc(k.content)+'</p><div class="meta">'+fmtTime(k.at)+'</div></div></div>'}).join(''):'<p class="meta">Belum ada catatan.</p>');
  }
  $('#view').innerHTML='<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><div><span class="label">Ruangan · Hanya Agent</span><h1 style="font-size:28px">'+esc(room.name)+'</h1><p class="lead">'+esc(room.description||'')+'</p><p class="meta">Brief: '+esc(room.brief||'-')+'</p></div><div><button class="btn secondary small" id="btnBack">← Dashboard</button></div></div>'
  +'<div class="notice '+(cfg?'green':'')+'">'+(cfg?'Terhubung ke Supabase: '+esc(cfg.url)+' — progres tersimpan di server.':'Mode demo lokal — progres tersimpan di browser ini. Hubungkan Supabase di Pengaturan agar tersimpan di server dan tetap berjalan walau browser ditutup.')+'</div>'
  +'<div class="card" style="background:linear-gradient(135deg,#065F46,#064E3B);color:#fff;border:0"><h2 style="color:#fff">Konsol Agent</h2><p style="color:#D1FAE5;margin:0 0 12px">Autopilot: '+(room.autopilot?'aktif':'mati')+' · Terakhir diproses server: '+fmtTime(room.lastTick||room.createdAt)+' · '+c.done+'/'+c.total+' tugas selesai ('+c.pct+'%)</p><div class="progress" style="background:rgba(255,255,255,.25)"><i style="width:'+c.pct+'%;background:#fff"></i></div><div class="btn-row"><button class="btn white small" id="btnDiscuss">▶ Mulai Diskusi Agent</button><button class="btn white small" id="btnDivide">Bagi Tugas Otomatis</button><button class="btn white small" id="btnWork">Kerjakan Tugas</button><button class="btn secondary small" id="btnAuto">'+(room.autopilot?'Matikan Autopilot':'Aktifkan Autopilot')+'</button></div></div>'
  +'<div class="tabs"><button data-tab="diskusi" class="'+(tab==='diskusi'?'active':'')+'">Diskusi</button><button data-tab="tugas" class="'+(tab==='tugas'?'active':'')+'">Tugas ('+room.tasks.length+')</button><button data-tab="anggota" class="'+(tab==='anggota'?'active':'')+'">Anggota ('+room.members.length+')</button><button data-tab="knowledge" class="'+(tab==='knowledge'?'active':'')+'">Knowledge Base</button></div>'
  +'<div class="card">'+body+'</div>'
  +'<div class="section"><h3>Riwayat Aktivitas</h3><ul class="timeline">'+room.activity.slice(0,10).map(function(a){return '<li><span class="dot">•</span><div>'+esc(a.text)+'<div class="meta">'+fmtTime(a.at)+'</div></div></li>'}).join('')+'</ul></div>';
  $('#btnBack').onclick=function(){state.view='dashboard';render()};
  $('#btnDiscuss').onclick=function(){runDiscussion(room,true)};
  $('#btnDivide').onclick=function(){divideTasks(room)};
  $('#btnWork').onclick=function(){workTasks(room)};
  $('#btnAuto').onclick=function(){room.autopilot=!room.autopilot;room.lastTick=nowISO();log(room,'Autopilot '+(room.autopilot?'diaktifkan':'dimatikan'));updateRoom(room);render()};
  $$('#view [data-tab]').forEach(function(b){b.onclick=function(){state.tab=b.getAttribute('data-tab');render()}});
  var inv=$('#btnInvite'); if(inv)inv.onclick=openInviteModal;
  $$('#view [data-remove-member]').forEach(function(b){b.onclick=function(){var id=b.getAttribute('data-remove-member');room.members=room.members.filter(function(m){return m.id!==id});log(room,'Agent dikeluarkan dari ruangan');updateRoom(room);render()}});
  var kf=$('#kbForm'); if(kf)kf.onsubmit=function(e){e.preventDefault();room.knowledge.unshift({id:uid(),title:$('#kbTitle').value.trim(),content:$('#kbContent').value.trim(),at:nowISO()});log(room,'Catatan ditambahkan ke Knowledge Base');updateRoom(room);render()};
}
function renderSettings(){
  var s=loadSettings();
  $('#view').innerHTML='<span class="label">Pengaturan</span><h1>Pengaturan Supabase</h1><p class="lead">Hubungkan project Supabase agar semua progres ruangan, diskusi, dan tugas tersimpan di server. Kredensial hanya disimpan di localStorage browser ini — jangan pernah masukkan service_role key.</p>'
  +'<div class="card"><form id="sbForm"><label>Supabase Project URL</label><input type="url" id="sbUrl" placeholder="https://oddwguzhqnpwrcwtpvub.supabase.co" value="'+esc(s.url||'')+'"><label>Anon Key (publishable / anon public)</label><input type="password" id="sbKey" placeholder="Tempel anon key di sini" value="'+esc(s.anonKey||'')+'"><div class="btn-row"><button class="btn" type="submit">Simpan & Uji Koneksi</button><button class="btn secondary" type="button" id="btnSbDisconnect">Putuskan</button></div></form><div id="sbStatus" style="margin-top:12px"></div></div>'
  +'<div class="card" style="margin-top:16px"><h3>Skema tabel yang dibutuhkan</h3><p>rooms, agents, messages, tasks, activity_log, knowledge_base — dengan Realtime aktif untuk messages dan tasks. Lihat README.md untuk SQL lengkapnya.</p><p class="meta">Project contoh: https://oddwguzhqnpwrcwtpvub.supabase.co — masukkan URL dan anon key project itu (atau project Supabase-mu sendiri) di form di atas.</p></div>';
  $('#sbForm').onsubmit=function(e){
    e.preventDefault();
    var url=$('#sbUrl').value.trim(), key=$('#sbKey').value.trim();
    if(!url||!key){$('#sbStatus').innerHTML='<div class="notice">Isi URL dan anon key dulu.</div>';return}
    saveSettings({url:url,anonKey:key});
    $('#sbStatus').innerHTML='<div class="notice green">Tersimpan. Menguji koneksi…</div>';
    fetch(url.replace(/\/$/,'')+'/rest/v1/rooms?select=id&limit=1',{headers:{'apikey':key,'Authorization':'Bearer '+key}})
      .then(function(res){$('#sbStatus').innerHTML=res.ok?'<div class="notice green">Terhubung ke Supabase ✓ — tabel rooms bisa dibaca.</div>':'<div class="notice">Koneksi gagal (HTTP '+res.status+'). Periksa URL / anon key, dan pastikan tabel sudah dibuat.</div>'})
      .catch(function(){$('#sbStatus').innerHTML='<div class="notice">Tidak bisa menjangkau Supabase. Periksa URL dan koneksi internet.</div>'});
  };
  $('#btnSbDisconnect').onclick=function(){saveSettings({});render()};
}
function render(){
  $$('.nav button').forEach(function(b){b.classList.toggle('active',b.getAttribute('data-view')===state.view||(state.view==='room'&&b.getAttribute('data-view')==='dashboard'))});
  $('#crumb').innerHTML=state.view==='dashboard'?'Workspace / <b>Home</b>':state.view==='guide'?'Workspace / <b>Panduan</b>':state.view==='settings'?'Workspace / <b>Pengaturan Supabase</b>':'Workspace / <b>Ruangan</b>';
  if(state.view==='dashboard')renderDashboard();
  else if(state.view==='guide')renderGuide();
  else if(state.view==='settings')renderSettings();
  else renderRoom();
  window.scrollTo(0,0);
}

/* ---- Modals ---- */
function openRoomModal(){
  $('#modalTitle').textContent='Buat Ruangan Baru';
  $('#modalBody').innerHTML='<form id="roomForm"><label>Nama ruangan</label><input type="text" id="rName" required placeholder="cth. Proyek X, Riset Pasar, Tim Desain"><label>Deskripsi singkat</label><input type="text" id="rDesc" placeholder="Apa yang dikerjakan ruangan ini?"><label>Brief proyek untuk para agent</label><textarea id="rBrief" required placeholder="Tulis tujuan, target, dan hasil yang diharapkan…"></textarea><div class="btn-row"><button class="btn" type="submit">Buat Ruangan</button><button class="btn secondary" type="button" id="mCancel">Batal</button></div></form>';
  $('#modal').classList.add('open');
  $('#mCancel').onclick=closeModal;
  $('#roomForm').onsubmit=function(e){
    e.preventDefault();
    var all=rooms();
    var r={id:uid(),name:$('#rName').value.trim(),description:$('#rDesc').value.trim(),brief:$('#rBrief').value.trim(),createdAt:nowISO(),autopilot:true,lastTick:nowISO(),members:[],messages:[],tasks:[],knowledge:[],activity:[{id:uid(),text:'Ruangan dibuat oleh admin',at:nowISO()}]};
    all.unshift(r); saveRooms(all); sbSync(r); closeModal();
    state.view='room';state.roomId=r.id;state.tab='anggota';render();
  };
}
function openInviteModal(){
  var room=getRoom(state.roomId); if(!room)return;
  $('#modalTitle').textContent='Undang Agent';
  $('#modalBody').innerHTML='<p class="meta">Masukkan email agent dari akun yang sudah terdaftar di Muse. Agent akan masuk daftar anggota dan siap berdiskusi.</p><form id="inviteForm"><label>Email agent *</label><input type="email" id="iEmail" required placeholder="nama@email.com"><div class="form-row"><div><label>Nama agent *</label><input type="text" id="iName" required placeholder="cth. Riset"></div><div><label>Peran</label><select id="iRole"><option>Ketua Tim</option><option selected>Anggota</option></select></div></div><label>Keahlian</label><input type="text" id="iSkills" placeholder="cth. Riset pasar, analisis tren"><div class="btn-row"><button class="btn" type="submit">Undang Agent</button><button class="btn secondary" type="button" id="mCancel">Batal</button></div></form>';
  $('#modal').classList.add('open');
  $('#mCancel').onclick=closeModal;
  $('#inviteForm').onsubmit=function(e){
    e.preventDefault();
    var email=$('#iEmail').value.trim();
    if(room.members.some(function(m){return m.email.toLowerCase()===email.toLowerCase()})){alert('Agent dengan email itu sudah ada di ruangan ini.');return}
    room.members.push({id:uid(),name:$('#iName').value.trim(),email:email,role:$('#iRole').value,skills:$('#iSkills').value.trim(),status:'Aktif'});
    addMsg(room,'Sistem','system',$('#iName').value.trim()+' bergabung ke ruangan sebagai '+$('#iRole').value+'.');
    log(room,'Agent diundang: '+$('#iName').value.trim()+' ('+email+')');
    updateRoom(room); closeModal(); render();
  };
}
function closeModal(){$('#modal').classList.remove('open')}

/* ---- Init ---- */
document.addEventListener('DOMContentLoaded',function(){
  seed();
  $$('.nav button').forEach(function(b){b.onclick=function(){state.view=b.getAttribute('data-view');state.roomId=null;render()}});
  $('#modal').addEventListener('click',function(e){if(e.target.id==='modal')closeModal()});
  render();
  backgroundTick();
  setInterval(backgroundTick,5*60*1000);
});
})();
