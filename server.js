"use strict";
const http=require('node:http');
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const PORT=Number(process.env.PORT||3000);
const USER=process.env.CONTROL_ADMIN_USER||'';
const PASSWORD=process.env.CONTROL_ADMIN_PASSWORD||'';
const TOTP=process.env.CONTROL_TOTP_SECRET||'';
const API=process.env.VC_APP_URL||'';
const KEY=process.env.VC_CONTROL_API_KEY||'';
const COOKIE_KEY=process.env.CONTROL_SESSION_SECRET||'';
if(!USER||PASSWORD.length<16||TOTP.length<16||!API.startsWith('https://')||KEY.length<32||COOKIE_KEY.length<32){console.error('VC CONTROL: gerekli ortam değişkenleri eksik veya zayıf.');process.exit(1)}
const sessions=new Map();const attempts=new Map();
let admins=[{username:USER,password:PASSWORD,totp:TOTP,role:'owner'}];
if(process.env.CONTROL_ADMINS_JSON){
  try{const extra=JSON.parse(process.env.CONTROL_ADMINS_JSON);if(!Array.isArray(extra))throw Error('array required');
    for(const a of extra){if(!a||!['admin','moderator'].includes(a.role)||typeof a.username!=='string'||a.username.length<3||typeof a.password!=='string'||a.password.length<16||typeof a.totp!=='string'||a.totp.length<16||admins.some(x=>x.username===a.username))throw Error('invalid admin');admins.push(a)}
  }catch(e){console.error('CONTROL_ADMINS_JSON geçersiz:',e.message);process.exit(1)}
}
const PERMISSIONS={owner:['action','moderation','operations','backup','security','announcements'],admin:['action','moderation','operations','security','announcements'],moderator:['moderation']};

const secureEq=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&crypto.timingSafeEqual(x,y)};
function totp(secret,time){const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits=0,val=0,bytes=[];for(const ch of secret.toUpperCase().replace(/\s|=/g,'')){const n=alphabet.indexOf(ch);if(n<0)return null;val=(val<<5)|n;bits+=5;if(bits>=8){bits-=8;bytes.push((val>>bits)&255)}}const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(time));const h=crypto.createHmac('sha1',Buffer.from(bytes)).update(b).digest();const o=h[19]&15;return String((h.readUInt32BE(o)&0x7fffffff)%1000000).padStart(6,'0')}
function validTotp(code,secret=TOTP){const t=Math.floor(Date.now()/30000);return [-1,0,1].some(d=>secureEq(code,totp(secret,t+d)||''))}
function send(res,status,data,headers={}){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers});res.end(JSON.stringify(data))}
function cookies(req){return Object.fromEntries((req.headers.cookie||'').split(';').map(x=>x.trim().split('=').slice(0,2)).filter(x=>x.length===2))}
function auth(req){const token=cookies(req).vc_control;const rec=token&&sessions.get(crypto.createHash('sha256').update(token).digest('hex'));return rec&&rec.expires>Date.now()?rec:null}
function readBody(req){return new Promise((resolve,reject)=>{let body='';req.on('data',b=>{body+=b;if(body.length>4096){reject(Error('too large'));req.destroy()}});req.on('end',()=>{try{resolve(JSON.parse(body||'{}'))}catch{reject(Error('invalid json'))}});req.on('error',reject)})}
function cleanup(){for(const [k,v] of sessions)if(v.expires<Date.now())sessions.delete(k);for(const [k,v] of attempts)if(v.until<Date.now())attempts.delete(k)}
const html=fs.readFileSync(path.join(__dirname,'index.html'));
http.createServer(async(req,res)=>{cleanup();const url=new URL(req.url,'http://localhost');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'self'");
if(req.method==='GET'&&url.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(html)}
if(req.method==='GET'&&url.pathname==='/styles.css'){res.writeHead(200,{'Content-Type':'text/css; charset=utf-8','Cache-Control':'no-store'});return res.end(fs.readFileSync(path.join(__dirname,'styles.css')))}
if(req.method==='GET'&&url.pathname==='/app.js'){res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return res.end(fs.readFileSync(path.join(__dirname,'app.js')))}
if(req.method==='POST' && req.headers.origin && req.headers.origin !== `https://${req.headers.host}`) return send(res,403,{error:'Kaynak doğrulanamadı.'});
if(req.method==='GET'&&url.pathname==='/api/session')return send(res,200,{authenticated:!!auth(req),role:auth(req)?.role||null,username:auth(req)?.username||null});
if(req.method==='POST'&&url.pathname==='/api/login'){
const ip=req.socket.remoteAddress||'unknown';const record=attempts.get(ip)||{count:0,until:Date.now()+15*60000};if(record.count>=5&&record.until>Date.now())return send(res,429,{error:'Çok fazla deneme. 15 dakika bekleyin.'});
let b;try{b=await readBody(req)}catch{return send(res,400,{error:'Geçersiz istek.'})}
const account=admins.find(a=>secureEq(b.username||'',a.username));
if(!account||!secureEq(b.password||'',account.password)||!validTotp(String(b.code||''),account.totp)){record.count++;attempts.set(ip,record);return send(res,401,{error:'Giriş bilgileri veya 2FA kodu hatalı.'})}
attempts.delete(ip);const token=crypto.randomBytes(32).toString('hex');sessions.set(crypto.createHash('sha256').update(token).digest('hex'),{expires:Date.now()+8*3600000,username:account.username,role:account.role});return send(res,200,{ok:true},{'Set-Cookie':`vc_control=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`})}
if(req.method==='POST'&&url.pathname==='/api/logout'){const t=auth(req);if(t)sessions.delete(crypto.createHash('sha256').update(t).digest('hex'));return send(res,200,{ok:true},{'Set-Cookie':'vc_control=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'})}
if(req.method==='POST'&&url.pathname==='/api/action'){
 if(!auth(req))return send(res,401,{error:'Giriş gerekli.'});
 let body;try{body=await readBody(req)}catch{return send(res,400,{error:'Geçersiz istek.'})}
 if(!PERMISSIONS[auth(req).role].includes('action'))return send(res,403,{error:'Bu işlem için yetkiniz yok.'});
 if(!validTotp(String(body.code||''),admins.find(a=>a.username===auth(req).username).totp))return send(res,403,{error:'Kritik işlem için güncel 2FA kodu gerekli.'});
 if(!['ban','unban','lock','unlock'].includes(body.action))return send(res,400,{error:'Geçersiz işlem.'});
 try{const upstream=await fetch(new URL('/api/control/action',API),{method:'POST',headers:{'x-vc-control-key':KEY,'Content-Type':'application/json'},body:JSON.stringify({action:body.action,targetId:body.targetId,reason:body.reason,expiresAt:body.expiresAt||null}),signal:AbortSignal.timeout(7000)});const data=await upstream.json();return send(res,upstream.status,data)}catch{return send(res,502,{error:'VC uygulamasına erişilemiyor.'})}
}
if(req.method==='POST'&&url.pathname==='/api/moderation'){
 if(!auth(req))return send(res,401,{error:'Giriş gerekli.'});
 let body;try{body=await readBody(req)}catch{return send(res,400,{error:'Geçersiz istek.'})}
 if(!PERMISSIONS[auth(req).role].includes('moderation'))return send(res,403,{error:'Yetki yok.'});
 if(body.action==='emergency'&&auth(req).role!=='owner')return send(res,403,{error:'Yalnızca sahip acil durum ayarlarını değiştirebilir.'});
 if(!validTotp(String(body.code||''),admins.find(a=>a.username===auth(req).username).totp))return send(res,403,{error:'Güncel 2FA kodu gerekli.'});
 try{const upstream=await fetch(new URL('/api/control/moderation',API),{method:'POST',headers:{'x-vc-control-key':KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(7000)});return send(res,upstream.status,await upstream.json())}catch{return send(res,502,{error:'VC API erişilemiyor.'})}
}
if(req.method==='POST'&&url.pathname==='/api/operations'){
 if(!auth(req))return send(res,401,{error:'Giriş gerekli.'});
 let body;try{body=await readBody(req)}catch{return send(res,400,{error:'Geçersiz istek.'})}
 const role=auth(req).role;
 if(!PERMISSIONS[role].includes('operations'))return send(res,403,{error:'Yetki yok.'});
 if(body.action==='backup'&&role!=='owner'||body.action==='ip_block'&&role==='moderator'||body.action==='ip_unblock'&&role==='moderator')return send(res,403,{error:'Yetki yok.'});
 if(!validTotp(String(body.code||''),admins.find(a=>a.username===auth(req).username).totp))return send(res,403,{error:'2FA kodu gerekli.'});
 try{const upstream=await fetch(new URL('/api/control/operations',API),{method:'POST',headers:{'x-vc-control-key':KEY,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});return send(res,upstream.status,await upstream.json())}catch{return send(res,502,{error:'VC API erişilemiyor.'})}
}
if(req.method==='GET'&&url.pathname.startsWith('/api/data/')){if(!auth(req))return send(res,401,{error:'Giriş gerekli.'});const name=url.pathname.slice('/api/data/'.length);if(!['overview','servers','users','audit','reports','appeals','emergency','sessions','ip-security','announcements','backups','health'].includes(name))return send(res,404,{error:'Bulunamadı.'});if(auth(req).role==='moderator'&&['ip-security','backups'].includes(name))return send(res,403,{error:'Yetki yok.'});try{const upstream=await fetch(new URL('/api/control/'+name,API),{headers:{'x-vc-control-key':KEY},signal:AbortSignal.timeout(7000)});if(!upstream.ok)return send(res,502,{error:'VC yönetim API erişimi başarısız.'});return send(res,200,await upstream.json())}catch{return send(res,502,{error:'VC uygulamasına erişilemiyor.'})}}
return send(res,404,{error:'Bulunamadı.'})}).listen(PORT,'0.0.0.0',()=>console.log('VC CONTROL panel listening on '+PORT));
