const $=id=>document.getElementById(id);let cache={};let pending=null;const error=m=>$('error').textContent=m||'';async function api(path,opts){const r=await fetch(path,{credentials:'same-origin',...opts});let j;try{j=await r.json()}catch{throw Error('Sunucudan JSON yanıtı alınamadı.')}if(!r.ok)throw Error(j.error||'İstek başarısız');return j}function td(row,value){const e=document.createElement('td');e.textContent=String(value??'—');row.append(e);return e}function btn(cell,label,action,targetId,name){const b=document.createElement('button');b.className='tiny '+(action==='ban'||action==='lock'?'danger':'secondary');b.textContent=label;b.onclick=()=>openAction(action,targetId,name);cell.append(b)}function render(){const s=$('serversearch').value.toLocaleLowerCase('tr'),u=$('usersearch').value.toLocaleLowerCase('tr');$('stats').replaceChildren();for(const [label,value] of Object.entries({Kullanıcılar:cache.overview.users,Sunucular:cache.overview.servers,Oturumlar:cache.overview.sessions,Mesajlar:cache.overview.messages,'WebSocket bağlantıları':cache.overview.websocketConnections})){const e=document.createElement('div');e.className='stat';const name=document.createElement('span');name.textContent=label;const num=document.createElement('strong');num.textContent=value;e.append(name,num);$('stats').append(e)}$('servers').replaceChildren();for(const item of cache.servers.servers.filter(x=>(x.name+' '+x.id).toLocaleLowerCase('tr').includes(s))){const tr=document.createElement('tr');td(tr,item.name);td(tr,item.ownerId);td(tr,item.members);const state=td(tr,'');const badge=document.createElement('span');badge.className='pill'+(item.locked?' bad':'');badge.textContent=item.locked?'Kilitli':'Aktif';state.append(badge);const cell=td(tr,'');btn(cell,item.locked?'Kilidi kaldır':'Kilitle',item.locked?'unlock':'lock',item.id,item.name);$('servers').append(tr)}$('users').replaceChildren();for(const item of cache.users.users.filter(x=>(x.username+' '+x.id).toLocaleLowerCase('tr').includes(u))){const tr=document.createElement('tr');td(tr,item.username);td(tr,item.id);td(tr,item.createdAt?.slice(0,10));const state=td(tr,'');const badge=document.createElement('span');badge.className='pill'+(item.banned?' bad':'');badge.textContent=item.banned?'Yasaklı':'Aktif';state.append(badge);const cell=td(tr,'');btn(cell,item.banned?'Banı kaldır':'Banla',item.banned?'unban':'ban',item.id,item.username);$('users').append(tr)}$('audit').replaceChildren();for(const a of cache.audit.audit){const tr=document.createElement('tr');[a.createdAt?.replace('T',' ').slice(0,19),a.action,a.targetId,a.reason].forEach(x=>td(tr,x));$('audit').append(tr)}renderModeration();renderOperations()}async function load(){const session=await api('/api/session');$('login').hidden=session.authenticated;$('dashboard').hidden=!session.authenticated;$('logout').hidden=!session.authenticated;if(!session.authenticated)return;try{const names=['overview','servers','users','audit','reports','appeals','emergency','sessions','ip-security','announcements','backups','health'];const values=await Promise.all(names.map(n=>api('/api/data/'+n).catch(e=>({error:e.message}))));cache=Object.fromEntries(names.map((n,i)=>[n,values[i]]));render();error('')}catch(e){error(e.message)}}function openAction(action,targetId,name){pending={action,targetId};$('actiontitle').textContent=({ban:'Kullanıcıyı yasakla',unban:'Banı kaldır',lock:'Sunucuyu kilitle',unlock:'Sunucu kilidini kaldır'})[action];$('actiontarget').textContent=name+' · '+targetId;$('durationwrap').hidden=action!=='ban';$('reason').value='';$('confirmcode').value='';$('confirm').showModal()}$('cancel').onclick=()=>$('confirm').close();$('actionform').onsubmit=async e=>{e.preventDefault();if(!pending)return;const days=Number($('duration').value);const expiresAt=pending.action==='ban'&&days?new Date(Date.now()+days*86400000).toISOString():null;try{await api('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...pending,reason:$('reason').value,code:$('confirmcode').value,expiresAt})});$('confirm').close();pending=null;await load()}catch(e){alert(e.message)}};$('loginform').onsubmit=async e=>{e.preventDefault();error('');try{await api('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:$('username').value,password:$('password').value,code:$('code').value})});$('password').value='';$('code').value='';await load()}catch(e){error(e.message)}};$('logout').onclick=async()=>{await api('/api/logout',{method:'POST'});await load()};$('refresh').onclick=()=>load().catch(e=>error(e.message));$('serversearch').oninput=()=>{if(cache.servers)render()};$('usersearch').oninput=()=>{if(cache.users)render()};document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.view').forEach(x=>x.hidden=x.id!=='view-'+b.dataset.tab)});load().catch(e=>error(e.message));
function renderModeration(){
 for(const [kind,items] of [['reports',cache.reports?.reports||[]],['appeals',cache.appeals?.appeals||[]]]){
  const tbody=$(kind);tbody.replaceChildren();
  for(const item of items){const tr=document.createElement('tr');
   const cols=kind==='reports'?[item.createdAt?.slice(0,16),item.targetType,item.targetId,item.reason,item.status]:[item.createdAt?.slice(0,16),item.userId,item.reason,item.status];
   for(const x of cols)td(tr,x);
   const cell=td(tr,'');const button=document.createElement('button');button.className='tiny secondary';button.textContent='İncele';button.onclick=async()=>{
    const status=prompt('Yeni durum: open / reviewing / resolved / rejected',item.status);
    if(status===null)return;
    if(!['open','reviewing','resolved','rejected'].includes(status)){alert('Geçersiz durum');return}
    const note=prompt('İnceleme notu (en az 5 karakter)');if(note===null)return;
    const code=prompt('Google Authenticator 6 haneli kod');if(code===null)return;
    try{await api('/api/moderation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:kind==='reports'?'report_status':'appeal_status',id:item.id,status,note,code})});await load()}catch(e){alert(e.message)}
   };cell.append(button);tbody.append(tr);
  }
 }
 $('stopregistration').checked=!!cache.emergency?.registration;
 $('stopservers').checked=!!cache.emergency?.serverCreation;
 $('sessions').replaceChildren();for(const item of cache.sessions?.sessions||[]){const tr=document.createElement('tr');[item.userId,item.id,item.createdAt?.slice(0,16),item.device].forEach(x=>td(tr,x));$('sessions').append(tr)}
}
$('saveemergency').onclick=async()=>{
 if(!confirm('Platformun kayıt ve sunucu oluşturma ayarları değiştirilsin mi?'))return;
 const reason=prompt('İşlem gerekçesi (en az 5 karakter)');if(reason===null)return;
 const code=prompt('Google Authenticator 6 haneli kod');if(code===null)return;
 try{await api('/api/moderation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'emergency',registration:$('stopregistration').checked,serverCreation:$('stopservers').checked,reason,code})});await load()}catch(e){alert(e.message)}
};

async function critical(action,extra={}){const reason=prompt('İşlem gerekçesi (en az 5 karakter)');if(reason===null)return;if(reason.trim().length<5){alert('Gerekçe kısa');return}if(!confirm('Bu kritik işlemi onaylıyor musunuz?'))return;const code=prompt('Güncel 6 haneli 2FA kodu');if(code===null)return;try{await api('/api/operations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,reason,code,...extra})});await load()}catch(e){alert(e.message)}}
function renderOperations(){
 $('ipblocks').textContent=JSON.stringify(cache['ip-security']?.blocks||[],null,2);
 $('ipevents').textContent=JSON.stringify(cache['ip-security']?.events||[],null,2);
 $('announcements').replaceChildren();
 for (const item of cache.announcements?.announcements || []) {
   const card=document.createElement('div');card.className='announcement-admin-item';
   const message=document.createElement('p');message.textContent=item.message||'';
   const meta=document.createElement('small');meta.textContent=`${item.active?'Yayında':'Yayından kaldırıldı'} · ${item.at||''}`;
   const actions=document.createElement('div');actions.className='actions';
   if(item.active){const remove=document.createElement('button');remove.className='secondary tiny';remove.textContent='Yayından kaldır';remove.onclick=()=>critical('remove_announcement',{id:item.id});actions.append(remove)}
   const del=document.createElement('button');del.className='danger tiny';del.textContent='Kalıcı sil';del.onclick=()=>critical('delete_announcement',{id:item.id});actions.append(del);
   card.append(message,meta,actions);$('announcements').append(card);
 }
 $('backups').textContent=JSON.stringify(cache.backups||{},null,2);
 $('health').textContent=JSON.stringify(cache.health||{},null,2);
 $('sessions4').replaceChildren();for(const x of cache.sessions?.sessions||[]){const tr=document.createElement('tr');td(tr,x.userId);td(tr,x.id);td(tr,x.createdAt);const cell=td(tr,'');const b=document.createElement('button');b.textContent='Sonlandır';b.className='tiny danger';b.onclick=()=>critical('revoke_session',{id:x.id});cell.append(b);$('sessions4').append(tr)}
}
$('ipblock').onclick=()=>critical('ip_block',{ip:$('ipaddr').value,days:Number($('ipdays').value)});
$('ipunblock').onclick=()=>critical('ip_unblock',{ip:$('ipaddr').value});
$('announce').onclick=()=>critical('announce',{message:$('announcementtext').value});
$('manualbackup').onclick=()=>critical('backup');
