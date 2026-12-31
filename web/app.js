const $=id=>document.getElementById(id);
let audio=$('audio');const audio2=$('audio2');
const EXT=['flac','wav','m4a','mp3','aac','ogg','opus','aif','aiff'];
let tracks=[],queue=[],qIndex=-1,lrcFiles={},token=null,folderId=null,legacyFolderId=null,syncFileId=null,legacySyncFileId=null,filter='all',viewList='all',demo=false;
let deviceId=localStorage.lpDeviceId||(localStorage.lpDeviceId=Math.random().toString(36).slice(2,10));
let settings=Object.assign({cross:0,gapless:true,autoplay:false,sync:true,lyricsSave:true,playMode:'auto',deviceName:''},JSON.parse(localStorage.lpSettings||'{}'));
if(!settings.deviceName)settings.deviceName=/iPhone|iPad/.test(navigator.userAgent)?'iPhone':/Android/.test(navigator.userAgent)?'Android':/Mac/.test(navigator.userAgent)?'Mac':'PC';
let state={favorites:[],playlists:[],currentId:null,position:0,queue:[],volume:.8,shuffle:false,repeat:0,playing:false,deviceId,deviceName:settings.deviceName,updatedAt:0,eq:{enabled:true,preset:'フラット',gains:[0,0,0,0,0,0,0,0,0,0]},lyricsOffsetLines:(localStorage.lpLyricsOffsetLines!=null?+localStorage.lpLyricsOffsetLines:1)};
let saveTimer=null,applyingRemote=false,lastRemoteAt=0;

function toast(m){const t=$('toast');t.textContent=m;t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),3400);}
function fmt(s){if(!isFinite(s))return'0:00';s=Math.max(0,Math.floor(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
function esc(s){return String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}

const ICONS={home:'<path d="M4 10.5 12 3l8 7.5"/><path d="M6 9.5V20a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V9.5"/><path d="M9.5 21v-6h5v6"/>',
library:'<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
upload:'<path d="M12 16V4"/><path d="m6.5 9.5 5.5-5.5 5.5 5.5"/><path d="M4 16v3a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-3"/>',
settings:'<circle cx="12" cy="12" r="3.1"/><path d="M12 2.9v3M12 18.1v3M2.9 12h3M18.1 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" stroke-width="2.5"/><circle cx="12" cy="12" r="6.4"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
music:'<path d="M9 18V6l10-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="16" cy="16" r="3"/>',
play:'<path d="M8 5.2v13.6c0 .8.9 1.3 1.6.9l10-6.8c.6-.4.6-1.4 0-1.8l-10-6.8c-.7-.4-1.6.1-1.6.9Z" fill="currentColor" stroke="none"/>',
pause:'<rect x="6.5" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.9" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none"/>',
prev:'<path d="M6 5v14" stroke-width="2.4"/><path d="M19 5.8v12.4c0 .8-.9 1.3-1.6.9L8.6 12.9c-.6-.4-.6-1.4 0-1.8l8.8-6.2c.7-.4 1.6.1 1.6.9Z" fill="currentColor" stroke="none"/>',
next:'<path d="M18 5v14" stroke-width="2.4"/><path d="M5 5.8v12.4c0 .8.9 1.3 1.6.9l8.8-6.2c.6-.4.6-1.4 0-1.8L6.6 4.9C5.9 4.5 5 5 5 5.8Z" fill="currentColor" stroke="none"/>',
shuffle:'<path d="M4 6h3.5c2.5 0 3.6 1.6 5 3.7L16 15.2c.8 1.2 1.9 2.8 4 2.8"/><path d="m17.5 15.5 2.7 2.5-2.7 2.5"/><path d="M4 18h3.5c1.5 0 2.5-.6 3.4-1.7"/><path d="M13.1 7.7C14 6.6 15 6 16.5 6H20"/><path d="m17.5 3.5 2.7 2.5-2.7 2.5"/>',
repeat:'<path d="m16.5 3.5 3 3-3 3"/><path d="M19.5 6.5H8a4 4 0 0 0-4 4v1"/><path d="m7.5 20.5-3-3 3-3"/><path d="M4.5 17.5H16a4 4 0 0 0 4-4v-1"/>',
repeat1:'<path d="m16.5 3.5 3 3-3 3"/><path d="M19.5 6.5H8a4 4 0 0 0-4 4v1"/><path d="m7.5 20.5-3-3 3-3"/><path d="M4.5 17.5H16a4 4 0 0 0 4-4v-1"/><path d="M10.8 10.2 12.4 9v6"/>',
heart:'<path d="M12 20.3S4.7 15.8 3.2 11.4C2 7.9 4.2 4.8 7.4 4.8c1.9 0 3.6 1 4.6 2.6 1-1.6 2.7-2.6 4.6-2.6 3.2 0 5.4 3.1 4.2 6.6C19.3 15.8 12 20.3 12 20.3Z"/>',
heartFill:'<path d="M12 20.3S4.7 15.8 3.2 11.4C2 7.9 4.2 4.8 7.4 4.8c1.9 0 3.6 1 4.6 2.6 1-1.6 2.7-2.6 4.6-2.6 3.2 0 5.4 3.1 4.2 6.6C19.3 15.8 12 20.3 12 20.3Z" fill="currentColor"/>',
volume:'<path d="M4 10v4h3.5L12 18V6L7.5 10H4Z"/><path d="M15.5 9.5a4 4 0 0 1 0 5"/><path d="M18 7a7.5 7.5 0 0 1 0 10"/>',
list:'<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4.5" cy="18" r="1" fill="currentColor" stroke="none"/>',
user:'<circle cx="12" cy="8" r="3.6"/><path d="M5 20c1.2-3.2 3.8-4.8 7-4.8s5.8 1.6 7 4.8"/>',
wave:'<path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/>',
sliders:'<path d="M7 4v6M7 14v6M12 4v2M12 10v10M17 4v10M17 18v2"/><circle cx="7" cy="12" r="2"/><circle cx="12" cy="8" r="2"/><circle cx="17" cy="16" r="2"/>',
eye:'<path d="M3 12s3.2-5.5 9-5.5S21 12 21 12s-3.2 5.5-9 5.5S3 12 3 12Z"/><circle cx="12" cy="12" r="3"/>',
bell:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15L6 16Z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>',
search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
refresh:'<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 3v4h-4"/>',
disc:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.6"/>',
chart:'<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
moon:'<path d="M20 13.5A8.5 8.5 0 1 1 10.5 4a7 7 0 0 0 9.5 9.5Z"/>',
activity:'<path d="M3 12h4l2.5-7 4 14L16 12h5"/>'};
function icon(n,cls){return '<svg class="ic'+(cls?' '+cls:'')+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[n]+'</svg>';}
function saveSettings(){localStorage.lpSettings=JSON.stringify(settings);}
const hour=new Date().getHours();$('greet').textContent=hour<11?'おはよう':hour<18?'こんにちは':'こんばんは';
const DEFAULT_CLIENT_ID='';
function effectiveClientId(){return ($('clientId').value.trim()||SubAuth.getClientId()||DEFAULT_CLIENT_ID);}
$('clientId').value=SubAuth.getClientId()||DEFAULT_CLIENT_ID;$('deviceName').value=settings.deviceName;
{const prov=SubAuth.provider();if(prov.getClientSecret){$('clientSecretRow').style.display='';$('clientSecret').value=prov.getClientSecret()||'';}}

// codec support
const probe=document.createElement('audio');
const codecs=[['FLAC','audio/flac'],['WAV','audio/wav'],['ALAC/AAC (m4a)','audio/mp4; codecs="alac"'],['AAC','audio/mp4'],['MP3','audio/mpeg'],['OGG Vorbis','audio/ogg; codecs="vorbis"'],['Opus','audio/ogg; codecs="opus"']];
const codecOk={};codecs.forEach(([n,m])=>codecOk[n]=!!probe.canPlayType(m));
$('codecInfo').innerHTML=codecs.map(([n])=>n+': '+(codecOk[n]?'再生可':'<b style="color:#f66">非対応</b>')).join('　');
$('fmtChips').innerHTML=['all',...EXT].map(e=>`<button class="chip ${e==='all'?'on':''}" data-f="${e}">${e==='all'?'すべて':e.toUpperCase()}</button>`).join('');
$('fmtChips').onclick=e=>{const b=e.target.closest('[data-f]');if(!b)return;filter=b.dataset.f;document.querySelectorAll('#fmtChips .chip').forEach(c=>c.classList.toggle('on',c===b));render();};

// views
function showView(v){
 document.querySelectorAll('.view').forEach(x=>x.classList.toggle('on',x.id==='view-'+v));
 document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('on',b.dataset.view===v));
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>showView(b.dataset.view));

// ---------- 認証（共通レイヤー auth/ 経由）+ Drive ----------
// 実装はプラットフォーム別: Web=GIS / Android=Custom Tab+PKCE / Desktop=ループバック+PKCE。
// ここでは SubAuth の共通APIだけを呼ぶ。トークンはメモリ保持（Web）で平文保存しない。
let tokenExp=0,loginBusy=false,silentTried=false;
function applySession(s){token=s?s.accessToken:null;tokenExp=s?s.expiresAt:0;
 if(token&&typeof sendTokenToSW==='function')sendTokenToSW();}
function clearToken(){applySession(null);}
function authInfoText(){
 const p=SubAuth.provider(),c=p.capabilities;
 return p.label+'。'+(c.refreshToken?'リフレッシュトークンで自動更新する。'
  :'リフレッシュトークンは取れない構成。期限切れはサイレント再認証、失敗したら再ログイン。')
  +(c.secureStorage?'トークンは安全な保存先に置く。':'トークンはメモリのみで平文保存しない。');}
async function afterLogin(silent){
 $('loginBtn').textContent='ログイン済み';$('loginBtn2').textContent='再ログイン';
 $('acctInfo').textContent='ログイン済み。Drive専用フォルダを読み込む。';
 const ai=$('authInfo');if(ai)ai.textContent=authInfoText();
 try{await ensureFolder();await loadTracks();await pullSync(true);if(!silent)toast('Drive接続OK');}
 catch(e){if(e.message&&/^40[13]/.test(e.message)){clearToken();if(!silentTried){silentTried=true;login(true);return;}}
  toast('Driveエラー: '+e.message);}}
async function login(silent){
 if(loginBusy)return;
 const cid=effectiveClientId();
 if(!cid){if(!silent)toast('先にクライアントIDを貼って保存して');return;}
 if($('clientId').value.trim())SubAuth.setClientId($('clientId').value.trim());
 {const prov=SubAuth.provider();if(prov.setClientSecret&&$('clientSecret').value.trim())prov.setClientSecret($('clientSecret').value.trim());}
 loginBusy=true;
 try{const s=await SubAuth.signIn({silent:!!silent});applySession(s);await afterLogin(silent);}
 catch(e){if(!silent)toast(e.message==='no-client-id'?'先にクライアントIDを貼って保存して':'ログイン失敗。もう一度押して');}
 finally{loginBusy=false;}
}
let refreshPromise=null;
function refreshTokenSilent(){ // 期限切れ時の自動更新（取れない構成ではサイレント再認証）
 if(refreshPromise)return refreshPromise;
 refreshPromise=(async()=>{try{const s=await SubAuth.refresh();
   if(s){applySession(s);return true;}}catch(e){}return false;})()
  .finally(()=>{refreshPromise=null;});
 return refreshPromise;}
// 開き直したら自動復元: 保存セッション（Webはサイレント再認証）を試す
(async function restoreLogin(){
 if(!SubAuth.getClientId())return;
 try{const s=await SubAuth.restore();
  if(s){applySession(s);afterLogin(true);return;}}catch(e){}
 silentTried=true;
})();
$('loginBtn').onclick=()=>login(false);$('loginBtn2').onclick=()=>login(false);
$('saveClient').onclick=()=>{const v=$('clientId').value.trim();
 {const prov=SubAuth.provider();if(prov.setClientSecret)prov.setClientSecret($('clientSecret').value.trim());}
 if(v){SubAuth.setClientId(v);toast('保存した');}
 else{SubAuth.setClientId('');$('clientId').value='';toast('クライアントIDを消した。Google側で発行したIDを貼って保存して');}};
$('cacheClear').onclick=async()=>{try{if(window.caches)await caches.delete(CACHE_NAME);}catch(e){}
 localStorage.removeItem('lpCacheIndex');renderCacheInfo();toast('曲キャッシュを削除した');};
renderCacheInfo();
$('logout').onclick=async()=>{try{await SubAuth.signOut();}catch(e){}clearToken();
 $('loginBtn').textContent='Googleでログイン';$('loginBtn2').textContent='ログイン';
 $('acctInfo').textContent='未ログイン。ログインするとDrive専用フォルダと同期が有効になる。';toast('ログアウトした');};
async function api(path,opts={}){
 const r=await fetch('https://www.googleapis.com/drive/v3/'+path,{...opts,headers:{Authorization:'Bearer '+token,...(opts.headers||{})}});
 if(!r.ok)throw new Error(r.status+' '+(await r.text()).slice(0,160));
 return r;
}
// 移行仕様: フォルダは Subriginal が正（新規作成・書き込みはこちら）。
// 旧 LosslessPlayer フォルダは移行期間中、読み取りフォールバックのみ。
const DRIVE_FOLDER='Subriginal',LEGACY_DRIVE_FOLDER='LosslessPlayer';
const SYNC_FILE='.subriginal-sync.json',LEGACY_SYNC_FILE='.lossless-sync.json';
async function findFolder(name){
 const q=encodeURIComponent(`name='${name}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
 const j=await (await api('files?q='+q+'&fields=files(id,name)')).json();
 return j.files.length?j.files[0].id:null;
}
async function ensureFolder(){
 folderId=await findFolder(DRIVE_FOLDER);
 legacyFolderId=await findFolder(LEGACY_DRIVE_FOLDER);
 if(!folderId){
  const j=await (await api('files',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({name:DRIVE_FOLDER,mimeType:'application/vnd.google-apps.folder'})})).json();
  folderId=j.id;
  toast(legacyFolderId?'Driveに「Subriginal」フォルダを作った。旧フォルダの曲も読み取る'
                      :'Driveに「Subriginal」フォルダを作った');
 }
}
async function listFolderFiles(fid){
 let files=[],page='';
 do{
  const q=encodeURIComponent(`'${fid}' in parents and trashed=false`);
  const j=await (await api(`files?q=${q}&pageSize=1000&fields=nextPageToken,files(id,name,mimeType,size,modifiedTime)${page?'&pageToken='+page:''}`)).json();
  files.push(...j.files);page=j.nextPageToken||'';
 }while(page);
 return files;
}
async function loadTracks(){
 if(!folderId)return;
 // 新フォルダ優先で旧フォルダとマージ（同名は新側を採用）。書き込みは新側のみ。
 const newFiles=await listFolderFiles(folderId);
 const legacyFiles=legacyFolderId?await listFolderFiles(legacyFolderId):[];
 const seen=new Set(newFiles.map(f=>f.name.toLowerCase()));
 const files=[...newFiles,...legacyFiles.filter(f=>!seen.has(f.name.toLowerCase()))];
 const sync=newFiles.find(f=>f.name===SYNC_FILE);syncFileId=sync?sync.id:null;
 const legacySync=files.find(f=>f.name===LEGACY_SYNC_FILE);
 legacySyncFileId=legacySync?legacySync.id:null;
 lrcFiles={};files.filter(f=>/\.lrc$/i.test(f.name)).forEach(f=>{
   lrcFiles[f.name.replace(/\.lrc$/i,'').toLowerCase()]={id:f.id,name:f.name};});
 tracks=files.filter(f=>EXT.includes((f.name.split('.').pop()||'').toLowerCase()))
   .map(f=>({id:f.id,name:f.name,title:f.name.replace(/\.[^.]+$/,''),artist:'',album:'',ext:f.name.split('.').pop().toLowerCase(),size:+f.size||0,modified:f.modifiedTime,art:null,duration:0}));
 tracks.sort((a,b)=>a.title.localeCompare(b.title,'ja'));
 render();tracks.forEach(t=>{if(t.ext==='flac')parseFlac(t);});
 $('syncInfo').textContent='Drive接続中 ・ '+tracks.length+'曲 ・ '+settings.deviceName;
}
$('reload').onclick=async()=>{if(!token)return toast('未ログイン');await loadTracks();toast('再読み込みした');};

// FLAC tag parse (first 2MB)
async function parseFlac(t){
 try{
  const r=await fetch('https://www.googleapis.com/drive/v3/files/'+t.id+'?alt=media',
    {headers:{Authorization:'Bearer '+token,Range:'bytes=0-2097151'}});
  const buf=new Uint8Array(await r.arrayBuffer());
  if(String.fromCharCode(...buf.slice(0,4))!=='fLaC')return;
  let p=4;const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);
  while(p+4<=buf.length){
    const last=buf[p]&0x80,type=buf[p]&0x7f,len=(buf[p+1]<<16)|(buf[p+2]<<8)|buf[p+3];p+=4;
    if(p+len>buf.length)break;
    if(type===0){const sr=(buf[p]<<12)|(buf[p+1]<<4)|(buf[p+2]>>4);
      const total=Number((BigInt(buf[p+13]&0x0f)<<32n)|BigInt(dv.getUint32(p+14)));
      if(sr&&total)t.duration=total/sr;}
    if(type===4){let q=p;const vl=dv.getUint32(q,true);q+=4+vl;const n=dv.getUint32(q,true);q+=4;
      for(let i=0;i<n;i++){const l=dv.getUint32(q,true);q+=4;
        const s=new TextDecoder().decode(buf.slice(q,q+l));q+=l;const eq=s.indexOf('=');
        if(eq>0){const k=s.slice(0,eq).toUpperCase(),v=s.slice(eq+1);
          if(k==='TITLE')t.title=v;if(k==='ARTIST')t.artist=v;if(k==='ALBUM')t.album=v;if(k==='LYRICS'||k==='UNSYNCEDLYRICS'||k==='SYNCEDLYRICS')t.lyricsTag=v;}}}
    if(type===6){let q=p+4;const ml=dv.getUint32(q);q+=4+ml;const dl=dv.getUint32(q);q+=4+dl;q+=16;
      const il=dv.getUint32(q);q+=4;const mime=new TextDecoder().decode(buf.slice(q,q+ml))||'image/jpeg';
      t.art=URL.createObjectURL(new Blob([buf.slice(q,q+il)],{type:mime}));}
    p+=len;if(last)break;
  }
  render();
  if(state.currentId===t.id&&lyr.trackId===t.id&&lyr.status!=='ok'&&t.lyricsTag)fetchLyrics(t,true);
 }catch(e){}
}

// upload (resumable)
async function uploadFile(file){
 if(demo||!token){addLocal(file);return;}
 if(/\.lrc$/i.test(file.name)&&demo){addLocal(file);return;}
 if(!folderId)await ensureFolder();
 const meta={name:file.name,parents:[folderId]};
 const r=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable',
   {method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(meta)});
 if(!r.ok)throw new Error('アップロード開始失敗 '+r.status);
 const url=r.headers.get('location');const CH=8*1024*1024;let off=0;
 while(off<file.size){
  const chunk=file.slice(off,off+CH);
  const rr=await fetch(url,{method:'PUT',headers:{'Content-Range':`bytes ${off}-${off+chunk.size-1}/${file.size}`},body:chunk});
  if(rr.status!==308&&!rr.ok)throw new Error('アップロード失敗 '+rr.status);
  off+=chunk.size;toast(`アップロード中 ${file.name} ${Math.round(off/file.size*100)}%`);
 }
 toast('アップロード完了: '+file.name);
}
const drop=$('drop');
drop.onclick=()=>$('fileInput').click();
$('fileInput').onchange=e=>{handleFiles([...e.target.files]);e.target.value='';};
['dragover','dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault();drop.classList.toggle('over',ev==='dragover');}));
drop.addEventListener('drop',e=>{e.preventDefault();}); // 実処理は全画面ドロップ側
function addLocal(file){
 if(/\.lrc$/i.test(file.name)){
   const base=file.name.replace(/\.lrc$/i,'').toLowerCase();
   file.text().then(txt=>{
     const t=tracks.find(x=>x.name.replace(/\.[^.]+$/,'').toLowerCase()===base);
     if(t){t.lyricsTag=txt;toast('歌詞を読み込んだ: '+file.name);
       if(state.currentId===t.id)fetchLyrics(t,true);}
     else toast('対応する曲が見つからない: '+file.name);
   });
   return;
 }
 const t={id:'local-'+Math.random().toString(36).slice(2),name:file.name,title:file.name.replace(/\.[^.]+$/,''),artist:'ローカル',album:'',ext:file.name.split('.').pop().toLowerCase(),url:URL.createObjectURL(file),art:null,duration:0};
 tracks.push(t);render();toast('ローカル曲を追加: '+file.name);
 if(t.ext==='flac')parseFlacLocal(t,file);
}
async function parseFlacLocal(t,file){
 try{
  const buf=new Uint8Array(await file.slice(0,2097152).arrayBuffer());
  if(String.fromCharCode(...buf.slice(0,4))!=='fLaC')return;
  let p=4;const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);
  while(p+4<=buf.length){
    const last=buf[p]&0x80,type=buf[p]&0x7f,len=(buf[p+1]<<16)|(buf[p+2]<<8)|buf[p+3];p+=4;
    if(p+len>buf.length)break;
    if(type===0){const sr=(buf[p]<<12)|(buf[p+1]<<4)|(buf[p+2]>>4);
      const total=Number((BigInt(buf[p+13]&0x0f)<<32n)|BigInt(dv.getUint32(p+14)));
      if(sr&&total)t.duration=total/sr;}
    if(type===4){let q=p;const vl=dv.getUint32(q,true);q+=4+vl;const n=dv.getUint32(q,true);q+=4;
      for(let i=0;i<n;i++){const l=dv.getUint32(q,true);q+=4;
        const str=new TextDecoder().decode(buf.slice(q,q+l));q+=l;const eq=str.indexOf('=');
        if(eq>0){const k=str.slice(0,eq).toUpperCase(),v=str.slice(eq+1);
          if(k==='TITLE')t.title=v;if(k==='ARTIST'&&t.artist==='ローカル')t.artist=v;
          if(k==='ALBUM')t.album=v;
          if(k==='LYRICS'||k==='UNSYNCEDLYRICS'||k==='SYNCEDLYRICS')t.lyricsTag=v;}}}
    if(type===6){let q=p+4;const ml=dv.getUint32(q);q+=4+ml;const dl=dv.getUint32(q);q+=4+dl;q+=16;
      const il=dv.getUint32(q);q+=4;const mime=new TextDecoder().decode(buf.slice(q,q+ml))||'image/jpeg';
      t.art=URL.createObjectURL(new Blob([buf.slice(q,q+il)],{type:mime}));}
    p+=len;if(last)break;
  }
  render();renderHome();
  if(state.currentId===t.id&&lyr.status!=='ok'&&t.lyricsTag)fetchLyrics(t,true);
 }catch(e){}
}
$('demoBtn').onclick=()=>{demo=true;showView('upload');toast('デモモード: ファイルをドロップするとローカル再生できる');$('fileInput').click();};

// ---------- sync ----------
async function pushSync(){
 if(!token||!folderId||!settings.sync||applyingRemote)return;
 state.updatedAt=Date.now();state.deviceId=deviceId;state.deviceName=settings.deviceName;
 const body=JSON.stringify(state);
 try{
  if(syncFileId){
   await fetch('https://www.googleapis.com/upload/drive/v3/files/'+syncFileId+'?uploadType=media',
     {method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body});
  }else{
   const r=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
     {method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'multipart/related; boundary=lp'},
      body:'--lp\r\nContent-Type: application/json\r\n\r\n'+JSON.stringify({name:SYNC_FILE,parents:[folderId]})+'\r\n--lp\r\nContent-Type: application/json\r\n\r\n'+body+'\r\n--lp--'});
   const j=await r.json();syncFileId=j.id;
  }
  lastRemoteAt=state.updatedAt;
 }catch(e){}
}
function queueSave(){clearTimeout(saveTimer);saveTimer=setTimeout(pushSync,1200);}
async function pullSync(first=false){
 if(!token||!settings.sync)return;
 if(document.hidden&&!first)return; // 非表示中は同期で起こさない
 try{
  if(!syncFileId){const q=encodeURIComponent(`name='${SYNC_FILE}' and '${folderId}' in parents and trashed=false`);
    const j=await (await api('files?q='+q+'&fields=files(id)')).json();if(j.files.length)syncFileId=j.files[0].id;}
  const readId=syncFileId||legacySyncFileId; // 旧ファイルは読み取りのみ
  if(!readId)return;
  const r=await api('files/'+readId+'?alt=media');const remote=await r.json();
  if(!remote.updatedAt||remote.updatedAt<=lastRemoteAt)return;
  lastRemoteAt=remote.updatedAt;
  const other=remote.deviceId!==deviceId;
  applyingRemote=true;
  state.favorites=remote.favorites||[];state.playlists=remote.playlists||[];
  state.volume=remote.volume??.8;state.shuffle=!!remote.shuffle;state.repeat=remote.repeat||0;
  audio.volume=state.volume;$('vol').value=state.volume*100;if(remote.eq){state.eq=remote.eq;if(eqActive()){applyEQ();}else if(eqCtx&&audio.paused&&!hapticsOn)teardownEQ(true);renderEQ();}
  if(remote.lyricsOffsetLines!=null){state.lyricsOffsetLines=+remote.lyricsOffsetLines;localStorage.lpLyricsOffsetLines=state.lyricsOffsetLines;const so=$('setLyricsOffset');if(so)so.value=String(state.lyricsOffsetLines);lyrTick(true);}
  syncButtons();render();
  if(other&&remote.playing&&Date.now()-remote.updatedAt<30000){
    $('remoteTxt').textContent=`${remote.deviceName||'他端末'}で再生中: ${titleOf(remote.currentId)}`;
    $('remoteBanner').style.display='flex';window._remote=remote;
  }else $('remoteBanner').style.display='none';
  if(first&&remote.currentId&&tracks.find(t=>t.id===remote.currentId)){
    queue=(remote.queue||[]).filter(id=>tracks.find(t=>t.id===id));
    qIndex=queue.indexOf(remote.currentId);
    loadTrack(remote.currentId,remote.position||0,false);
    toast('前回の続きを復元した');
  }
  applyingRemote=false;
 }catch(e){applyingRemote=false;dlog('同期取得エラー: '+e.message);}
}
setInterval(()=>pullSync(),8000);
setInterval(()=>{if(!audio.paused){state.position=audio.currentTime;state.playing=true;if(!document.hidden)queueSave();}},10000);
$('takeover').onclick=()=>{const r=window._remote;if(!r)return;
 queue=(r.queue||[]).filter(id=>tracks.find(t=>t.id===id));qIndex=queue.indexOf(r.currentId);
 loadTrack(r.currentId,r.position||0,true);$('remoteBanner').style.display='none';toast('引き継いだ');};

// ---------- playback ----------
function titleOf(id){const t=tracks.find(x=>x.id===id);return t?t.title:'-';}
function srcOf(t){return t.url||('/drive-stream/'+t.id);}
const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const MIME={'flac':'audio/flac','wav':'audio/wav','m4a':'audio/mp4','mp3':'audio/mpeg','aac':'audio/aac','ogg':'audio/ogg','opus':'audio/ogg','aif':'audio/aiff','aiff':'audio/aiff'};
let loadSeq=0,blobUrl=null,blobForId=null,audioUnlocked=false;
const SILENT_WAV='data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
function sendTokenToSW(){return new Promise(res=>{
 if(!('serviceWorker' in navigator)||!navigator.serviceWorker.controller)return res(false);
 const ch=new MessageChannel();let done=false;
 ch.port1.onmessage=()=>{if(!done){done=true;res(true);}};
 try{navigator.serviceWorker.controller.postMessage({type:'token',token},[ch.port2]);}catch(e){return res(false);}
 setTimeout(()=>{if(!done){done=true;res(false);}},600);
});}
if('serviceWorker' in navigator&&/^https?:$/.test(location.protocol)){
 navigator.serviceWorker.register('sw.js').then(()=>sendTokenToSW());
 navigator.serviceWorker.addEventListener('controllerchange',()=>sendTokenToSW());
}
function playErrorJa(e,t){
 const n=e&&e.name||'';
 if(n==='NotAllowedError')return '再生がブロックされた。再生ボタンをもう一度押して';
 if(n==='NotSupportedError')return (t?t.ext.toUpperCase():'この形式')+'はこの端末で再生できない形式';
 if(n==='AbortError')return '読み込みが中断された。通信を確認してもう一度押して';
 return '再生できない。通信かログイン状態を確認して';
}
// iOS SafariはSW経由のRange再生がabortしやすい（SW再起動でトークンも消える）ため、
// Driveから丸ごと取得してBlob URLで再生する。デスクトップも失敗時に同じ経路へ落とす。
const CACHE_NAME='lp-tracks-v1',CACHE_CAP=500*1048576;
function diag(m){const el=$('diagInfo');if(el)el.textContent=m;}
// 診断ログ: バックグラウンド遷移・停止イベントを端末内に残す（開き直しても読める）
let diagLogArr=[];try{diagLogArr=JSON.parse(localStorage.lpDiagLog||'[]');}catch(e){}
function renderDiagLog(){const el=$('diagLog');if(el){el.textContent=diagLogArr.join('\n');el.scrollTop=el.scrollHeight;}}
function dlog(m){const d=new Date(),p2=n=>String(n).padStart(2,'0');
 diagLogArr.push(p2(d.getHours())+':'+p2(d.getMinutes())+':'+p2(d.getSeconds())+' '+m);
 if(diagLogArr.length>80)diagLogArr=diagLogArr.slice(-80);
 try{localStorage.lpDiagLog=JSON.stringify(diagLogArr);}catch(e){}
 renderDiagLog();}
function cacheIndex(){try{return JSON.parse(localStorage.lpCacheIndex||'{}');}catch(e){return{};}}
function saveCacheIndex(ix){try{localStorage.lpCacheIndex=JSON.stringify(ix);}catch(e){}renderCacheInfo();}
function renderCacheInfo(){const el=$('cacheInfo');if(!el)return;const ix=cacheIndex();
 const n=Object.keys(ix).length,mb=Object.values(ix).reduce((a,v)=>a+(v.size||0),0)/1048576;
 el.textContent=n?('保存済み '+n+'曲 ・ '+mb.toFixed(0)+'MB / 上限500MB。次回は即再生される。')
  :'一度再生した曲は端末に保存され、次回は即再生される（上限500MB、古い順に自動削除）。';}
async function cacheGet(t){try{if(!window.caches)return null;
 const c=await caches.open(CACHE_NAME);const r=await c.match('/track-cache/'+t.id);
 if(!r)return null;const ix=cacheIndex();if(ix[t.id]){ix[t.id].at=Date.now();saveCacheIndex(ix);}
 return await r.blob();}catch(e){return null;}}
async function cachePut(t,blob){try{if(!window.caches||blob.size>CACHE_CAP)return;
 const c=await caches.open(CACHE_NAME);
 await c.put('/track-cache/'+t.id,new Response(blob,{headers:{'Content-Type':blob.type}}));
 const ix=cacheIndex();ix[t.id]={size:blob.size,at:Date.now(),title:t.title};
 let total=Object.values(ix).reduce((a,v)=>a+(v.size||0),0);
 for(const [id,v] of Object.entries(ix).sort((a,b)=>a[1].at-b[1].at)){
  if(total<=CACHE_CAP)break;if(id===t.id)continue;
  await c.delete('/track-cache/'+id);total-=v.size||0;delete ix[id];}
 saveCacheIndex(ix);}catch(e){}}
const sleepMs=ms=>new Promise(r=>setTimeout(r,ms));
async function fetchChunk(t,start,end,seq,got){
 // Range分割取得。失敗したら指数バックオフで再試行、401ならトークン再取得して再試行
 let lastErr=null;
 for(let attempt=0;attempt<6;attempt++){
  if(seq!==loadSeq)throw new Error('cancelled');
  try{
   const r=await fetch('https://www.googleapis.com/drive/v3/files/'+t.id+'?alt=media',
     {headers:{Authorization:'Bearer '+token,Range:'bytes='+start+'-'+end}});
   if(r.status===401){diag('トークン期限切れ。再取得して再試行中…');
     if(await refreshTokenSilent())continue;throw new Error('ログイン期限切れ（401）');}
   if(r.status===416)return new Uint8Array(0);
   if(!r.ok&&r.status!==206)throw new Error('Drive '+r.status);
   const buf=new Uint8Array(await r.arrayBuffer());
   if(r.status===200&&start>0)throw new Error('Range非対応応答');
   return buf;
  }catch(e){lastErr=e;
   if(e.message==='cancelled')throw e;
   diag('読み込み中断（'+Math.floor(got/1048576)+'MB地点、'+(attempt+1)+'回目）: '+e.message+'。再試行中…');
   if(attempt<5)await sleepMs(Math.min(8000,1000*Math.pow(2,attempt)));}
 }
 throw lastErr||new Error('取得失敗');
}
async function downloadTrackBlob(t,seq,onProgress){
 // 並列Range取得（6並列・2MBチャンク）でFLAC丸ごと取得を高速化
 const t0=performance.now();
 if(!t.size){
   const buf=await fetchChunk(t,0,256*1048576-1,seq,0);
   return new Blob([buf],{type:MIME[t.ext]||'application/octet-stream'});
 }
 const CH=2*1048576,PAR=6;
 const nChunks=Math.ceil(t.size/CH);
 const parts=new Array(nChunks);let next=0,got=0;
 async function worker(){
   while(next<nChunks){
     if(seq!==loadSeq)throw new Error('cancelled');
     const i=next++;const start=i*CH,end=Math.min(t.size-1,start+CH-1);
     const buf=await fetchChunk(t,start,end,seq,got);
     parts[i]=buf;got+=buf.length;
     if(onProgress)onProgress(got,t.size);
   }
 }
 await Promise.all(Array.from({length:Math.min(PAR,nChunks)},worker));
 if(seq!==loadSeq)throw new Error('cancelled');
 if(got<t.size*0.99)throw new Error('途中で切れた（'+Math.floor(got/t.size*100)+'%まで取得）');
 diag('ダウンロード完了: '+t.title+'（'+(got/1048576).toFixed(1)+'MB、'+((performance.now()-t0)/1000).toFixed(1)+'秒）');
 return new Blob(parts,{type:MIME[t.ext]||'application/octet-stream'});
}
async function fetchBlobUrl(t,seq){
 if(blobForId===t.id&&blobUrl)return blobUrl;
 const cached=await cacheGet(t);
 if(cached){diag('キャッシュから再生: '+t.title);
  if(blobUrl)URL.revokeObjectURL(blobUrl);
  blobUrl=URL.createObjectURL(cached);blobForId=t.id;return blobUrl;}
 toast('読み込み中… '+t.title);
 diag('ダウンロード開始: '+t.title+(t.size?'（'+(t.size/1048576).toFixed(1)+'MB、並列取得）':''));
 let lastPct=-1;
 const blob=await downloadTrackBlob(t,seq,(got,size)=>{
   const pct=Math.floor(got/size*100);
   if(pct>=lastPct+10&&pct<100){lastPct=pct;
     if(seq===loadSeq)toast('読み込み中 '+pct+'% ・ '+t.title);
     diag('ダウンロード中 '+pct+'%（'+(got/1048576).toFixed(1)+' / '+(size/1048576).toFixed(1)+'MB）');}
 });
 if(seq!==loadSeq)return null;
 await cachePut(t,blob);
 if(blobUrl)URL.revokeObjectURL(blobUrl);
 blobUrl=URL.createObjectURL(blob);blobForId=t.id;
 return blobUrl;
}
// MSE対応形式（MP3/M4A/AAC等）は取得しながら先頭から再生開始。
// FLACはブラウザのMSEが非対応（実測: Chrome audio/flac=false）のため並列取得+Blob。
const MSE_TYPES={'mp3':'audio/mpeg','m4a':'audio/mp4; codecs="mp4a.40.2"','aac':'audio/mp4; codecs="mp4a.40.2"'};
function mseTypeFor(t){
 const MS=window.ManagedMediaSource||window.MediaSource;
 if(!MS||!MSE_TYPES[t.ext])return null;
 try{return MS.isTypeSupported(MSE_TYPES[t.ext])?MSE_TYPES[t.ext]:null;}catch(e){return null;}
}
let mseAbort=null;
async function streamViaMSE(t,seq,pos){
 const mime=mseTypeFor(t);if(!mime)return false;
 const MS=window.ManagedMediaSource||window.MediaSource;
 const ms=new MS();
 if(window.ManagedMediaSource&&ms instanceof window.ManagedMediaSource){
   try{audio.disableRemotePlayback=true;}catch(e){}
 }
 audio.loop=false;audio.volume=state.volume;
 audio.src=URL.createObjectURL(ms);
 await new Promise((res,rej)=>{
   ms.addEventListener('sourceopen',res,{once:true});
   setTimeout(()=>rej(new Error('MSE open timeout')),5000);
 });
 if(seq!==loadSeq)return true;
 const sb=ms.addSourceBuffer(mime);
 const append=buf=>new Promise((res,rej)=>{
   const onEnd=()=>{cleanup();res();};
   const onErr=()=>{cleanup();rej(new Error('MSE append error'));};
   const cleanup=()=>{sb.removeEventListener('updateend',onEnd);sb.removeEventListener('error',onErr);};
   sb.addEventListener('updateend',onEnd);sb.addEventListener('error',onErr);
   try{sb.appendBuffer(buf);}catch(e){cleanup();rej(e);}
 });
 const CH=512*1024,parts=[];let got=0,started=false;
 const t0=performance.now();
 while(!t.size||got<t.size){
   if(seq!==loadSeq)return true;
   const end=t.size?Math.min(t.size-1,got+CH-1):got+CH-1;
   const buf=await fetchChunk(t,got,end,seq,got);
   if(!buf.length)break;
   parts.push(buf);got+=buf.length;
   await append(buf);
   if(!started){
     started=true;
     diag('MSEストリーミング開始: '+t.title+'（開始まで'+((performance.now()-t0)/1000).toFixed(1)+'秒）');
     playWithRetry(t,pos,seq);
   }
   if(t.size&&buf.length<CH)break;
 }
 try{if(ms.readyState==='open')ms.endOfStream();}catch(e){}
 if(parts.length)cachePut(t,new Blob(parts,{type:MIME[t.ext]||mime}));
 return started;
}
let loadingTrack=false;
function waitCanPlay(seq,timeout=12000){
 return new Promise(res=>{
  if(audio.readyState>=3)return res(true);
  let done=false;
  const fin=v=>{if(!done){done=true;cleanup();res(v);}};
  const onCan=()=>fin(true),onErr=()=>fin(false);
  const cleanup=()=>{audio.removeEventListener('canplay',onCan);
    audio.removeEventListener('loadeddata',onCan);
    audio.removeEventListener('error',onErr);};
  audio.addEventListener('canplay',onCan);
  audio.addEventListener('loadeddata',onCan);
  audio.addEventListener('error',onErr);
  setTimeout(()=>fin(audio.readyState>=2),timeout);
 });
}
async function playWithRetry(t,pos,seq){
 // 初回だけ失敗して2回目タップで鳴る問題対策:
 // canplay待ち→play、失敗したらEQ復帰・再読込・Blob再取得まで自動で繰り返す
 let lastErr=null;
 for(let attempt=0;attempt<4;attempt++){
  if(seq!==loadSeq)return false;
  try{
   if(eqCtx&&eqCtx.state==='suspended')await eqCtx.resume();
   await waitCanPlay(seq);
   if(seq!==loadSeq)return false;
   if(pos&&Math.abs(audio.currentTime-pos)>1.5){try{audio.currentTime=pos;}catch(e){}}
   await audio.play();
   if(!audio.paused){diag('再生開始: '+t.title+(attempt?'（自動リトライ'+attempt+'回目で成功）':''));return true;}
   throw new Error('再生が始まらなかった');
  }catch(e){
   lastErr=e;
   if(seq!==loadSeq)return false;
   diag('再生開始に失敗（'+(attempt+1)+'回目）: '+(e.name||'')+' '+e.message+'。自動リトライ中…');
   if(attempt===1&&!t.url&&token){
    // 経路を切り替えて再取得（キャッシュ済みなら即返る）
    try{
     const u=await fetchBlobUrl(t,seq);
     if(u&&seq===loadSeq){audio.src=u;audio.load();}
    }catch(e2){lastErr=e2;}
   }else if(attempt===2){
    try{audio.load();}catch(e2){}
   }
   await sleepMs(400*(attempt+1));
  }
 }
 if(seq===loadSeq)toast(playErrorJa(lastErr,t));
 return false;
}
async function startPlay(t,pos,seq,allowBlobFallback){
 const ok=await playWithRetry(t,pos,seq);
 if(ok||seq!==loadSeq)return;
 if(allowBlobFallback&&!t.url&&token){
  try{
   const u=await fetchBlobUrl(t,seq);
   if(!u||seq!==loadSeq)return;
   audio.src=u;audio.load();
   await playWithRetry(t,pos,seq);
  }catch(e){if(seq===loadSeq)toast(playErrorJa(e,t));}
 }
}
async function loadTrack(id,pos=0,play=true){
 const t=tracks.find(x=>x.id===id);if(!t)return;
 const seq=++loadSeq;
 audio.loop=false;audio.volume=state.volume; // 無音ループの残りを必ず消す
 if(!eqActive()&&!hapticsOn&&eqCtx)teardownEQ(true); // EQオフなら素の経路へ戻してから再生
 dlog('曲読み込み: '+t.title+'（方式='+(settings.playMode||'auto')+' EQ='+(eqActive()?'有効':(eqCtx?'経由中':'素'))+'）');
 if(isIOS&&!audioUnlocked){audioUnlocked=true;try{audio.src=SILENT_WAV;audio.play().catch(()=>{});}catch(e){}}
 const mime=MIME[t.ext]||'audio/*';
 if(!probe.canPlayType(mime)){toast(t.ext.toUpperCase()+'はこのブラウザ非対応。Chrome/EdgeかSafari最新版で試して');}
 state.currentId=id;state.position=pos;
 audio.volume=state.volume;
 audio.onloadedmetadata=()=>{if(pos)audio.currentTime=pos;$('dur').textContent=fmt(audio.duration);};
 $('nowTitle').textContent=t.title;$('nowArtist').textContent=t.artist||t.album||t.ext.toUpperCase();
 $('nowArt').innerHTML=t.art?`<img src="${t.art}">`:icon('music');
 $('qInfo').textContent=t.ext.toUpperCase()+(t.size?' ・ '+(t.size/1048576).toFixed(1)+'MB':'');
 updateFav();renderRows();renderHome();fetchLyrics(t);
 document.title=t.title+' ・ Subriginal';
 if('mediaSession' in navigator)navigator.mediaSession.metadata=new MediaMetadata({title:t.title,artist:t.artist,album:t.album,
   artwork:t.art?[{src:t.art,sizes:'512x512',type:'image/jpeg'}]:[{src:location.origin+'/icon-512.png',sizes:'512x512',type:'image/png'}]});updatePositionState();
 state.queue=queue;queueSave();
 if(t.url){audio.src=t.url;}
 else if(isIOS&&settings.playMode!=='sw'){
   // iOS: SWストリーミングを使わずBlob再生（確実な経路）。設定でSW経路も選べる。
   // 取得中は無音ループを再生し続け、タップの再生許可を切らさない。
   // 取得が中断したら丸ごと自動リトライして、2回目タップを不要にする。
   loadingTrack=true;
   if(play&&mseTypeFor(t)&&!(await cacheGet(t))){
     try{
       const streamed=await streamViaMSE(t,seq,pos);
       loadingTrack=false;
       if(streamed){preloadNext();return;}
     }catch(e){diag('MSE失敗、Blob取得へ切替: '+e.message);}
     if(seq!==loadSeq){loadingTrack=false;return;}
   }
   let gotUrl=null,lastErr=null;
   for(let attempt=0;attempt<3&&!gotUrl;attempt++){
     if(seq!==loadSeq){loadingTrack=false;return;}
     try{
       if(attempt===0&&play){
         audio.loop=true;audio.volume=0;
         if(!audio.src||audio.src.indexOf('data:')!==0)audio.src=SILENT_WAV;
         audio.play().catch(()=>{});
       }
       gotUrl=await fetchBlobUrl(t,seq);
     }catch(e){
       lastErr=e;
       if(seq!==loadSeq){loadingTrack=false;return;}
       diag('取得中断（'+(attempt+1)+'回目）: '+e.message+'。自動リトライ中…');
       if(attempt<2)await sleepMs(800*(attempt+1));
     }
   }
   audio.loop=false;audio.volume=state.volume;
   loadingTrack=false;
   if(seq!==loadSeq)return;
   if(!gotUrl){diag('取得失敗: '+(lastErr&&lastErr.message));
     toast('読み込み失敗: '+(lastErr&&lastErr.message));return;}
   audio.src=gotUrl;audio.load();
 }else{
   await sendTokenToSW();
   if(seq!==loadSeq)return;
   audio.src=srcOf(t);
 }
 if(play)startPlay(t,pos,seq,true); // SW経路で失敗したらBlobへ自動フォールバック
 preloadNext();
}
function playList(list,startId){
 queue=list.map(t=>t.id);qIndex=queue.indexOf(startId);if(qIndex<0)qIndex=0;
 loadTrack(queue[qIndex],0,true);
}
function next(auto=false){
 if(state.repeat===2&&auto){audio.currentTime=0;audio.play().catch(()=>{});return;}
 let n=qIndex+1;
 if(state.shuffle&&queue.length>1){do{n=Math.floor(Math.random()*queue.length);}while(n===qIndex);}
 if(n>=queue.length){
   if(state.repeat===1)n=0;
   else if(settings.autoplay&&tracks.length){const rest=tracks.filter(t=>!queue.includes(t.id));
     if(rest.length){queue.push(...rest.map(t=>t.id));n=qIndex+1;}else return;}
   else return;
 }
 qIndex=n;crossfadeTo(queue[qIndex]);
}
function crossfadeTo(id){
 const sec=+settings.cross||0;
 if(!sec||audio.paused){loadTrack(id,0,true);return;}
 const old=audio; // simple fade-out/in on same element (gapless preload via audio2)
 let v=state.volume;const step=v/(sec*10);
 const iv=setInterval(()=>{v-=step;if(v<=0){clearInterval(iv);loadTrack(id,0,true);
   let v2=0;audio.volume=0;const iv2=setInterval(()=>{v2+=step;audio.volume=Math.min(state.volume,v2);if(v2>=state.volume)clearInterval(iv2);},100);
 }else old.volume=v;},100);
}
let prefetching=null;
function preloadNext(){if(!settings.gapless)return;const n=queue[qIndex+1];if(!n)return;
 const t=tracks.find(x=>x.id===n);if(!t||t.url)return;
 if(isIOS){
   if(prefetching===t.id||!token||document.hidden)return; // 非表示中の先読みダウンロードはメモリ圧迫の元
   prefetching=t.id;
   cacheGet(t).then(c=>{if(c){prefetching=null;return;}
     return fetchBlobUrlQuiet(t);}).catch(()=>{}).finally(()=>{prefetching=null;});
   return;
 }
 audio2.src=srcOf(t);}
async function fetchBlobUrlQuiet(t){
 // 再生中の曲のBlobを壊さず、次曲をキャッシュにだけ入れる
 const seq0=loadSeq;
 const cached=await cacheGet(t);if(cached||!t.size)return;
 const blob=await downloadTrackBlob(t,seq0,null);
 await cachePut(t,blob);
 diag('先読みキャッシュ完了: '+t.title);
}
$('playBtn').onclick=()=>{if(!audio.src){if(tracks.length)playList(visible(),visible()[0].id);return;}
 audio.paused?audio.play().catch(e=>toast(playErrorJa(e,tracks.find(x=>x.id===state.currentId)))):audio.pause();};
$('nextBtn').onclick=()=>next(false);
$('prevBtn').onclick=()=>{if(audio.currentTime>3){audio.currentTime=0;return;}
 if(qIndex>0){qIndex--;loadTrack(queue[qIndex],0,true);}};
$('shuffleBtn').onclick=()=>{state.shuffle=!state.shuffle;syncButtons();queueSave();};
$('repeatBtn').onclick=()=>{state.repeat=(state.repeat+1)%3;syncButtons();queueSave();
 toast(['リピートオフ','全体リピート','1曲リピート'][state.repeat]);};
function syncButtons(){$('shuffleBtn').classList.toggle('on',state.shuffle);
 $('repeatBtn').classList.toggle('on',state.repeat>0);$('repeatBtn').innerHTML=icon(state.repeat===2?'repeat1':'repeat');
 $('homeShuffle').classList.toggle('on',state.shuffle);
 $('homeRepeat').classList.toggle('on',state.repeat>0);$('homeRepeat').innerHTML=icon(state.repeat===2?'repeat1':'repeat');}
function renderHome(){
 const t=tracks.find(x=>x.id===state.currentId);
 $('homeArt').innerHTML=t&&t.art?`<img src="${t.art}">`:icon('music');
 $('homeTitle').textContent=t?t.title:'未再生';
 $('homeArtist').textContent=t?([t.artist,t.album].filter(Boolean).join(' ・ ')||t.ext.toUpperCase()):'ライブラリから曲を選んでね';
 $('homeFav').innerHTML=icon(state.favorites.includes(state.currentId)?'heartFill':'heart');
 $('homeFav').classList.toggle('on',state.favorites.includes(state.currentId));
 let nid=null;
 if(queue.length>1){nid=state.shuffle?null:queue[qIndex+1]||(state.repeat===1?queue[0]:null);}
 const nt=nid?tracks.find(x=>x.id===nid):null;
 $('nextArt').innerHTML=nt&&nt.art?`<img src="${nt.art}">`:icon('music');
 $('nextTitle').textContent=nt?nt.title:(state.shuffle&&queue.length>1?'シャッフル再生中':'—');
 $('nextArtist').textContent=nt?(nt.artist||nt.album||''):'';
}
function bindAudio(el){
 el.onplay=()=>{ensureEQ();$('playBtn').innerHTML=icon('pause');$('homePlay').innerHTML=icon('pause');$('playBtn').classList.add('playing');$('homePlay').classList.add('playing');state.playing=true;state.position=el.currentTime;queueSave();};
 el.onpause=()=>{$('playBtn').innerHTML=icon('play');$('homePlay').innerHTML=icon('play');$('playBtn').classList.remove('playing');$('homePlay').classList.remove('playing');state.playing=false;state.position=el.currentTime;if(!document.hidden)queueSave();};
 el.onended=()=>{dlog('曲終了');next(true);};
 el.onerror=()=>{const code=el.error?el.error.code:'?';dlog('audioエラー code='+code+' hidden='+document.hidden);
  if(loadingTrack)return;const t=tracks.find(x=>x.id===state.currentId);if(!t||t.url)return;
  if(blobForId!==t.id&&token){const seq=loadSeq;
    fetchBlobUrl(t,seq).then(u=>{if(u&&seq===loadSeq){audio.src=u;audio.play().catch(e=>toast(playErrorJa(e,t)));}})
    .catch(()=>toast('再生できない。通信かログイン状態を確認して'));}
  else toast(playErrorJa({name:'NotSupportedError'},t));};
 el.ontimeupdate=()=>{lyrTick();$('cur').textContent=fmt(el.currentTime);$('homeCur').textContent=fmt(el.currentTime);
  if(el.duration){$('seek').value=el.currentTime/el.duration*1000;$('homeSeek').value=el.currentTime/el.duration*1000;$('homeDur').textContent=fmt(el.duration);}};
 el.addEventListener('play',()=>{dlog('再生イベント hidden='+document.hidden);
  if('mediaSession' in navigator)navigator.mediaSession.playbackState='playing';updatePositionState();});
 el.addEventListener('pause',()=>{dlog('一時停止イベント hidden='+document.hidden+' pos='+Math.floor(el.currentTime)+'s'+(eqCtx?' EQ経由(ctx='+eqCtx.state+')':' 素の経路'));
  if('mediaSession' in navigator)navigator.mediaSession.playbackState='paused';updatePositionState();});
 el.addEventListener('loadedmetadata',updatePositionState);
 ['stalled','waiting','suspend','emptied','abort'].forEach(ev=>el.addEventListener(ev,()=>{
  if(!el.paused||document.hidden)dlog('audio '+ev+' hidden='+document.hidden+' pos='+Math.floor(el.currentTime)+'s');}));
}
bindAudio(audio);
$('seek').oninput=e=>{if(audio.duration)audio.currentTime=e.target.value/1000*audio.duration;};
$('homeSeek').oninput=e=>{if(audio.duration)audio.currentTime=e.target.value/1000*audio.duration;};
$('homePlay').onclick=()=>$('playBtn').click();
$('homeNext').onclick=()=>next(false);
$('homePrev').onclick=()=>$('prevBtn').click();
$('homeShuffle').onclick=()=>$('shuffleBtn').click();
$('homeRepeat').onclick=()=>$('repeatBtn').click();
$('homeFav').onclick=()=>{if(state.currentId)toggleFav(state.currentId);};
$('vol').oninput=e=>{state.volume=e.target.value/100;audio.volume=state.volume;queueSave();};
function updatePositionState(){if(!('mediaSession' in navigator)||!navigator.mediaSession.setPositionState)return;
 try{if(audio.duration&&isFinite(audio.duration))navigator.mediaSession.setPositionState({duration:audio.duration,playbackRate:audio.playbackRate||1,position:Math.min(audio.currentTime,audio.duration)});}catch(e){}}
if('mediaSession' in navigator){const ms=navigator.mediaSession;
 const setH=(a,f)=>{try{ms.setActionHandler(a,f);}catch(e){}};
 setH('play',()=>{dlog('ロック画面: 再生');if(eqCtx&&eqCtx.state==='suspended')eqCtx.resume();audio.play().catch(e=>dlog('ロック画面再生失敗: '+e.name));});
 setH('pause',()=>{dlog('ロック画面: 一時停止');audio.pause();});
 setH('nexttrack',()=>next(false));
 setH('previoustrack',()=>$('prevBtn').click());
 setH('seekto',d=>{if(d.seekTime!=null&&audio.duration){audio.currentTime=d.seekTime;updatePositionState();}});
 setH('seekbackward',d=>{audio.currentTime=Math.max(0,audio.currentTime-(d.seekOffset||10));updatePositionState();});
 setH('seekforward',d=>{if(audio.duration)audio.currentTime=Math.min(audio.duration,audio.currentTime+(d.seekOffset||10));updatePositionState();});
}
// 画面を閉じる/他アプリへ切り替えても止めない。EQのAudioContextが止められたら戻す
document.addEventListener('visibilitychange',()=>{
 dlog(document.hidden?'画面非表示（再生中='+!audio.paused+' pos='+Math.floor(audio.currentTime)+'s）'
   :'画面表示（再生中='+!audio.paused+' pos='+Math.floor(audio.currentTime)+'s）');
 if(document.hidden){state.position=audio.currentTime;updatePositionState();return;}
 if(eqCtx&&eqCtx.state==='suspended'&&!audio.paused)eqCtx.resume();
 pullSync();
});
window.addEventListener('pagehide',()=>{dlog('pagehide（再生中='+!audio.paused+'）');
 state.position=audio.currentTime;try{localStorage.lpLastPos=JSON.stringify({id:state.currentId,pos:state.position,at:Date.now()});}catch(e){}});
window.addEventListener('pageshow',e=>{dlog('pageshow persisted='+e.persisted+' 再生中='+!audio.paused);});
setInterval(()=>{if(!audio.paused&&!document.hidden)updatePositionState();},5000);

// favorites / playlists
function updateFav(){renderHome();$('favBtn').innerHTML=icon(state.favorites.includes(state.currentId)?'heartFill':'heart');
 $('favBtn').classList.toggle('on',state.favorites.includes(state.currentId));}
$('favBtn').onclick=()=>{if(!state.currentId)return;toggleFav(state.currentId);};
function toggleFav(id){const i=state.favorites.indexOf(id);
 i>=0?state.favorites.splice(i,1):state.favorites.push(id);updateFav();render();queueSave();}
$('newPl').onclick=()=>{const name=prompt('プレイリスト名');if(!name)return;
 state.playlists.push({id:Math.random().toString(36).slice(2),name,trackIds:[]});render();queueSave();};
function addToPlaylist(trackId){
 if(!state.playlists.length){toast('先にプレイリストを作って');return;}
 const names=state.playlists.map((p,i)=>(i+1)+'. '+p.name).join('\n');
 const n=+prompt('追加先の番号:\n'+names);const p=state.playlists[n-1];if(!p)return;
 if(!p.trackIds.includes(trackId))p.trackIds.push(trackId);render();queueSave();toast(p.name+'に追加した');
}

// ---------- render ----------
function visible(){
 let list=tracks;
 if(viewList==='fav')list=list.filter(t=>state.favorites.includes(t.id));
 else if(viewList.startsWith('pl:')){const p=state.playlists.find(x=>x.id===viewList.slice(3));
   list=p?p.trackIds.map(id=>tracks.find(t=>t.id===id)).filter(Boolean):[];}
 if(filter!=='all')list=list.filter(t=>t.ext===filter);
 const q=$('search').value.trim().toLowerCase();
 if(q)list=list.filter(t=>(t.title+' '+t.artist+' '+t.album).toLowerCase().includes(q));
 return list;
}
$('search').oninput=()=>{const s2=$('search2');if(s2)s2.value=$('search').value;showView('search');render();};
function artHtml(t){return t.art?`<img src="${t.art}">`:icon('music');}
function render(){
 const list=visible();
 $('grid').innerHTML=list.slice(0,60).map(t=>`<div class="card" data-id="${t.id}">
   <div class="art">${artHtml(t)}</div><b>${esc(t.title)}</b>
   <span class="small">${esc(t.artist||t.album||t.ext.toUpperCase())}</span>
   <button class="fab">${icon('play')}</button></div>`).join('')||'<div class="small" style="padding:10px">曲がまだない。ログインするか、ファイルをドロップして。</div>';
 $('grid').querySelectorAll('.card').forEach(c=>c.onclick=()=>playList(visible(),c.dataset.id));
 renderRows();renderPlist();
 $('libTitle').textContent=viewList==='fav'?'お気に入り':viewList.startsWith('pl:')?
   (state.playlists.find(p=>p.id===viewList.slice(3))||{}).name||'プレイリスト':'ライブラリ';
 $('libSub').textContent=list.length+'曲';
}
function renderRows(){
 const list=visible();
 $('rows').innerHTML=list.map((t,i)=>`<tr class="row ${t.id===state.currentId?'playing':''}" data-id="${t.id}">
  <td class="num">${t.id===state.currentId&&!audio.paused?icon('play','playingic'):i+1}</td>
  <td class="t"><div class="rowart"><div class="thumb">${artHtml(t)}</div><div class="rowmeta"><b>${esc(t.title)}</b><span class="small">${esc(t.artist)}</span></div></div></td>
  <td class="hideM">${esc(t.album)}</td><td class="hideM">${t.ext.toUpperCase()}</td>
  <td class="act"><button class="iconbtn fav" data-id="${t.id}">${icon(state.favorites.includes(t.id)?'heartFill':'heart')}</button>
      <button class="iconbtn add" data-id="${t.id}" title="プレイリストに追加">${icon('plus')}</button></td>
  <td class="time">${t.duration?fmt(t.duration):''}</td></tr>`).join('');
 $('rows').querySelectorAll('tr.row').forEach(r=>r.onclick=e=>{
   if(e.target.closest('button'))return;playList(visible(),r.dataset.id);});
 $('rows').querySelectorAll('.fav').forEach(b=>b.onclick=()=>toggleFav(b.dataset.id));
 $('rows').querySelectorAll('.add').forEach(b=>b.onclick=()=>addToPlaylist(b.dataset.id));
}
function renderPlist(){
 $('plist').innerHTML=
  `<button data-v="all"><div class="thumb">${icon('library')}</div><div><b>すべての曲</b><br><span class="small">${tracks.length}曲</span></div></button>
   <button data-v="fav"><div class="thumb" style="background:linear-gradient(135deg,#7a5cff,#c4efd9)">${icon('heartFill')}</div><div><b>お気に入り</b><br><span class="small">${state.favorites.length}曲</span></div></button>`+
  state.playlists.map(p=>`<button data-v="pl:${p.id}"><div class="thumb">${icon('list')}</div><div><b>${esc(p.name)}</b><br><span class="small">${p.trackIds.length}曲</span></div></button>`).join('');
 $('plist').querySelectorAll('button').forEach(b=>b.onclick=()=>{viewList=b.dataset.v;showView('library');render();});
}
document.addEventListener('pointerdown',e=>{
 const el=e.target.closest&&e.target.closest('tr.row,.card');
 if(!el||!el.dataset.id||!token)return;
 const t=tracks.find(x=>x.id===el.dataset.id);
 if(t&&!t.url&&prefetching!==t.id){prefetching=t.id;
   fetchBlobUrlQuiet(t).catch(()=>{}).finally(()=>{if(prefetching===t.id)prefetching=null;});}
},true);
$('playAll').onclick=()=>{const l=visible();if(l.length)playList(l,l[0].id);};


// ---------- lyrics ----------
// 取得順: 1)内蔵タグ 2)Drive同名.lrc 3)LRCLIB API。取得できたらDriveへ.lrc保存(設定ON時)
let lyr={trackId:null,lines:[],synced:false,source:'',status:'idle',active:-1,seq:0,boxH:0};
function parseLRC(text){
 const lines=[];let offset=0;
 for(const raw of String(text||'').split(/\r?\n/)){
  const om=raw.match(/^\[offset:\s*([+-]?\d+)\s*\]/i);
  if(om){offset=+om[1]/1000;continue;}
  const stamps=[...raw.matchAll(/\[(\d+):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)];
  if(!stamps.length)continue;
  const txt=raw.replace(/\[[^\]]*\]/g,'').trim();
  for(const m of stamps){
   let frac=0;
   if(m[3])frac=+m[3]/Math.pow(10,m[3].length);
   lines.push({t:(+m[1])*60+(+m[2])+frac+offset,text:txt});
  }
 }
 lines.sort((a,b)=>a.t-b.t);
 return lines;
}
function lyricsFromText(text){
 const synced=parseLRC(text);
 if(synced.length>=3)return{lines:synced,synced:true};
 const plain=String(text||'').split(/\r?\n/).map(x=>x.replace(/\[[^\]]*\]/g,'').trim())
   .filter(Boolean).map(x=>({t:null,text:x}));
 return{lines:plain,synced:false};
}
function renderLyrics(msg){
 const box=$('lyrLines');
 $('lyrSrc').textContent=lyr.source?('出典: '+lyr.source+(lyr.synced?' ・ 同期歌詞':'')):'';
 if(msg){box.classList.add('plainbox');box.innerHTML='<div class="lyrmsg">'+esc(msg)+'</div>';return;}
 if(!lyr.lines.length){box.classList.add('plainbox');box.innerHTML='<div class="lyrmsg">歌詞が見つからなかった。「曲名を修正して検索」から探し直せる。</div>';return;}
 box.classList.toggle('plainbox',!lyr.synced);
 const linesHtml=lyr.lines.map((l,i)=>
  `<div class="lyrline ${lyr.synced?'sync':'plain'}" data-i="${i}">${esc(l.text)||'（間奏）'}</div>`).join('');
 box.innerHTML=lyr.synced?('<div class="lyrtrack" id="lyrTrack">'+linesHtml+'</div>'):linesHtml;
 if(lyr.synced)box.querySelectorAll('.lyrline').forEach(el=>el.onclick=()=>{
   const i=+el.dataset.i,l=lyr.lines[i];
   if(l&&l.t!=null){const j=i-(state.lyricsOffsetLines||0);
     audio.currentTime=j<0?0:(lyr.lines[j]?lyr.lines[j].t:l.t);
     if(audio.paused)audio.play().catch(()=>{});}});
 lyr.active=-1;lyrTick(true);
}
function lyrCenter(){
 const box=$('lyrLines'),track=$('lyrTrack');
 if(!box||!track||!box.clientHeight)return;
 const el=track.children[Math.max(0,lyr.active)];
 if(!el)return;
 lyr.boxH=box.clientHeight;
 const y=box.clientHeight/2-(el.offsetTop+el.offsetHeight/2);
 track.style.transform='translate3d(0,'+y+'px,0)';
}
function lyrTick(force){
 if(!lyr.synced||!lyr.lines.length)return;
 const now=audio.currentTime;let idx=-1;
 for(let i=0;i<lyr.lines.length;i++){if(lyr.lines[i].t<=now)idx=i;else break;}
 idx=Math.max(-1,Math.min(lyr.lines.length-1,idx+(state.lyricsOffsetLines||0)));
 const box=$('lyrLines');if(!box)return;
 if(idx===lyr.active&&!force){
  if(box.clientHeight&&box.clientHeight!==lyr.boxH)lyrCenter();
  return;
 }
 lyr.active=idx;
 box.querySelectorAll('.lyrline').forEach((el,i)=>{
  el.classList.toggle('on',i===idx);
  el.classList.toggle('near',Math.abs(i-idx)===1);
 });
 lyrCenter();
 requestAnimationFrame(lyrCenter);
}
window.addEventListener('resize',()=>lyrCenter());
function lyrCacheGet(id){try{return JSON.parse(localStorage.lpLyricsCache||'{}')[id]||null;}catch(e){return null;}}
function lyrCachePut(id,val){try{
 const c=JSON.parse(localStorage.lpLyricsCache||'{}');c[id]=val;
 const keys=Object.keys(c);
 if(keys.length>80)keys.slice(0,keys.length-80).forEach(k=>delete c[k]);
 localStorage.lpLyricsCache=JSON.stringify(c);}catch(e){}}
async function saveLrcToDrive(t,text){
 if(!settings.lyricsSave||!token||!folderId||t.url)return;
 const base=t.name.replace(/\.[^.]+$/,'');
 if(lrcFiles[base.toLowerCase()])return;
 try{
  const boundary='lp'+Math.random().toString(36).slice(2);
  const body='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'
   +JSON.stringify({name:base+'.lrc',parents:[folderId]})
   +'\r\n--'+boundary+'\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n'
   +text+'\r\n--'+boundary+'--';
  const r=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
   {method:'POST',headers:{Authorization:'Bearer '+token,
     'Content-Type':'multipart/related; boundary='+boundary},body});
  if(r.ok){const j=await r.json();
   lrcFiles[base.toLowerCase()]={id:j.id,name:base+'.lrc'};
   diag('歌詞をDriveに保存: '+base+'.lrc');}
 }catch(e){}
}
async function fetchFromLRCLIB(title,artist,album,duration){
 const H={'Lrclib-Client':'Subriginal/1.0 (personal player)'};
 const clean=s=>String(s||'').replace(/\s*[\(\[（【].*?[\)\]）】]\s*/g,' ').trim();
 title=clean(title);artist=clean(artist);
 if(!title)return null;
 // 1) exact get
 if(artist&&duration){
  const q=new URLSearchParams({artist_name:artist,track_name:title,duration:String(Math.round(duration))});
  if(album)q.set('album_name',album);
  try{
   const r=await fetch('https://lrclib.net/api/get?'+q,{headers:H});
   if(r.ok){const j=await r.json();
    if(j.syncedLyrics||j.plainLyrics)return j;}
  }catch(e){}
 }
 // 2) search, pick best by duration closeness + synced
 const queries=[];
 if(artist)queries.push(new URLSearchParams({artist_name:artist,track_name:title}));
 queries.push(new URLSearchParams({q:(artist?artist+' ':'')+title}));
 for(const q of queries){
  try{
   const r=await fetch('https://lrclib.net/api/search?'+q,{headers:H});
   if(!r.ok)continue;
   const arr=await r.json();
   const cands=(arr||[]).filter(x=>x.syncedLyrics||x.plainLyrics);
   if(!cands.length)continue;
   const norm=s=>String(s||'').toLowerCase().replace(/[\s　]/g,'');
   cands.sort((a,b)=>{
    const score=x=>{
     let v=0;
     if(norm(x.trackName)===norm(title))v-=100;
     if(artist&&norm(x.artistName)===norm(artist))v-=40;
     if(x.syncedLyrics)v-=30;
     if(duration&&x.duration)v+=Math.min(120,Math.abs(x.duration-duration));
     else v+=30;
     return v;};
    return score(a)-score(b);});
   return cands[0];
  }catch(e){}
 }
 return null;
}
async function fetchLyrics(t,force,override){
 if(!t)return;
 if(!force&&lyr.trackId===t.id&&(lyr.status==='ok'||lyr.status==='loading'))return;
 const seq=++lyr.seq;
 lyr={trackId:t.id,lines:[],synced:false,source:'',status:'loading',active:-1,seq,boxH:0};
 $('lyrTitleIn').value=(override&&override.title)||t.title||'';
 $('lyrArtistIn').value=(override&&override.artist)||t.artist||'';
 renderLyrics('歌詞を取得中…');
 const apply=(text,source,save)=>{
   if(seq!==lyr.seq)return false;
   const parsed=lyricsFromText(text);
   if(!parsed.lines.length)return false;
   lyr.lines=parsed.lines;lyr.synced=parsed.synced;lyr.source=source;lyr.status='ok';
   lyrCachePut(t.id,{text,source});
   renderLyrics();
   if(save)saveLrcToDrive(t,parsed.synced?text:parsed.lines.map(l=>l.text).join('\n'));
   return true;
 };
 try{
  // cache (skip when manual override)
  if(!override){
   const c=lyrCacheGet(t.id);
   if(c&&apply(c.text,c.source,false))return;
  }
  // 1) embedded tag
  if(!override&&t.lyricsTag&&apply(t.lyricsTag,'ファイル内蔵タグ',false))return;
  // 2) same-name .lrc in Drive folder
  if(!override&&token){
   const base=t.name.replace(/\.[^.]+$/,'').toLowerCase();
   const lf=lrcFiles[base];
   if(lf){
    try{
     const r=await api('files/'+lf.id+'?alt=media');
     const txt=await r.text();
     if(apply(txt,'Driveの '+lf.name,false))return;
    }catch(e){}
   }
  }
  // 3) LRCLIB
  const title=(override&&override.title)||t.title;
  const artist=(override&&override.artist)||t.artist;
  const dur=t.duration||audio.duration||0;
  const hit=await fetchFromLRCLIB(title,artist,t.album,dur);
  if(seq!==lyr.seq)return;
  if(hit){
   const text=hit.syncedLyrics||hit.plainLyrics;
   const src='LRCLIB（'+(hit.artistName||artist)+' - '+(hit.trackName||title)+'）';
   if(apply(text,src,true))return;
  }
  if(seq!==lyr.seq)return;
  lyr.status='notfound';lyr.source='';
  renderLyrics();
 }catch(e){
  if(seq!==lyr.seq)return;
  lyr.status='error';
  renderLyrics('歌詞の取得に失敗した。通信を確認して「再検索」を押して。');
 }
}
$('lyrResearch').onclick=()=>{
 const t=tracks.find(x=>x.id===state.currentId);
 if(!t)return toast('曲を選んでね');
 try{const c=JSON.parse(localStorage.lpLyricsCache||'{}');delete c[t.id];
   localStorage.lpLyricsCache=JSON.stringify(c);}catch(e){}
 fetchLyrics(t,true);
};
$('lyrEdit').onclick=()=>$('lyrForm').classList.toggle('open');
$('lyrSearchBtn').onclick=()=>{
 const t=tracks.find(x=>x.id===state.currentId);
 if(!t)return toast('曲を選んでね');
 $('lyrForm').classList.remove('open');
 fetchLyrics(t,true,{title:$('lyrTitleIn').value.trim(),artist:$('lyrArtistIn').value.trim()});
};

// ---------- equalizer ----------
const EQ_FREQS=[31,62,125,250,500,1000,2000,4000,8000,16000];
const EQ_PRESETS={
 'フラット':[0,0,0,0,0,0,0,0,0,0],
 'バスブースト':[7,6,5,3,1,0,0,0,0,0],
 'ボーカル':[-2,-1,0,2,4,4,3,2,0,-1],
 'ロック':[5,4,2,0,-1,0,2,4,5,5],
 'ジャズ':[4,3,1,2,0,0,2,3,4,4],
 'クラシック':[4,3,2,0,-1,-1,0,2,3,4],
 'ポップ':[-1,1,3,4,2,0,-1,-1,1,2],
 'トレブル':[0,0,0,0,0,1,3,5,6,7],
};
let eqCtx=null,eqFilters=[],eqSrc=null,analyser=null,hapticsOn=false;
function eqActive(){
 return !!(state.eq&&state.eq.enabled&&state.eq.gains.some(g=>g!==0));
}
function ensureEQ(){
 // EQが実質オフ（無効 or 全バンド0）の間はAudioContext/MediaElementSourceを
 // 一切作らず、素のaudio要素で再生する。iOSはWebAudio経由だと
 // 画面ロック/切替で止まりやすいため、バックグラウンド再生を優先する。
 if(!eqActive()&&!hapticsOn)return;
 if(eqCtx){if(eqCtx.state==='suspended')eqCtx.resume();return;}
 try{
  eqCtx=new (window.AudioContext||window.webkitAudioContext)();
  dlog('EQ AudioContext生成 state='+eqCtx.state);
  const _ctx=eqCtx;_ctx.addEventListener('statechange',()=>dlog('EQ ctx状態: '+_ctx.state+' hidden='+document.hidden+' 再生中='+!audio.paused));
  eqSrc=eqCtx.createMediaElementSource(audio);
  let node=eqSrc;
  eqFilters=EQ_FREQS.map((f,i)=>{
    const fl=eqCtx.createBiquadFilter();
    fl.type=i===0?'lowshelf':i===EQ_FREQS.length-1?'highshelf':'peaking';
    fl.frequency.value=f;fl.Q.value=1.1;fl.gain.value=0;
    node.connect(fl);node=fl;return fl;
  });
  analyser=eqCtx.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.55;
  node.connect(analyser);analyser.connect(eqCtx.destination);
  applyEQ();
 }catch(e){eqCtx=null;eqFilters=[];}
}
function teardownEQ(swapElement){
 // createMediaElementSourceは要素に永久に紐付く。EQを切ったら要素ごと
 // 新品に差し替えないと、オフでもAudioContext経由のままになる
 // （iOSはバックグラウンドでctxを止めるので音が消える）。これが本命の対策。
 if(!eqCtx)return;
 dlog('EQ経路を切り離し（要素差し替え）');
 try{if(eqSrc)eqSrc.disconnect();}catch(e){}
 try{eqCtx.close();}catch(e){}
 eqCtx=null;eqFilters=[];eqSrc=null;analyser=null;
 if(!swapElement)return;
 const old=audio,wasPlaying=!old.paused,src=old.currentSrc||old.src,pos=old.currentTime;
 const el=document.createElement('audio');
 el.id='audio';el.preload='auto';el.playsInline=true;el.setAttribute('playsinline','');el.setAttribute('webkit-playsinline','');
 old.replaceWith(el);audio=el;bindAudio(el);audioUnlocked=true;
 el.volume=state.volume;
 if(src&&src.indexOf('data:')!==0){
   el.src=src;
   el.addEventListener('loadedmetadata',()=>{if(el.currentSrc!==src&&el.src!==src)return;try{if(pos)el.currentTime=pos;}catch(e){}
     if(wasPlaying)el.play().catch(e=>dlog('要素差し替え後の再生失敗: '+e.name));},{once:true});
 }
 try{old.pause();old.removeAttribute('src');old.load();}catch(e){}
}
function applyEQ(){
 if(!eqFilters.length)return;
 const g=state.eq&&state.eq.enabled?state.eq.gains:EQ_PRESETS['フラット'];
 eqFilters.forEach((f,i)=>{f.gain.value=g[i]||0;});
}
function renderEQ(){
 if(!state.eq)state.eq={enabled:true,preset:'フラット',gains:[0,0,0,0,0,0,0,0,0,0]};
 $('eqOn').classList.toggle('on',!!state.eq.enabled);
 $('eqPresets').innerHTML=[...Object.keys(EQ_PRESETS),'カスタム'].map(n=>
   `<button class="chip ${state.eq.preset===n?'on':''}" data-eq="${n}">${n}</button>`).join('');
 $('eqPresets').querySelectorAll('[data-eq]').forEach(b=>b.onclick=()=>{
   const n=b.dataset.eq;
   if(n==='カスタム'){const c=JSON.parse(localStorage.lpEqCustom||'null');
     if(!c){toast('カスタム未保存。スライダーを動かして保存して');return;}
     state.eq.gains=c.slice();
   }else state.eq.gains=EQ_PRESETS[n].slice();
   state.eq.preset=n;state.eq.enabled=true;if(eqActive()){ensureEQ();applyEQ();}else if(!hapticsOn)teardownEQ(true);renderEQ();queueSave();
 });
 $('eqWrap').innerHTML=EQ_FREQS.map((f,i)=>`<div class="eqband">
   <span class="g">${(state.eq.gains[i]>0?'+':'')+state.eq.gains[i]}</span>
   <input type="range" min="-12" max="12" step="1" value="${state.eq.gains[i]}" data-band="${i}">
   <span class="f">${f>=1000?(f/1000)+'k':f}</span></div>`).join('');
 $('eqWrap').querySelectorAll('[data-band]').forEach(r=>r.oninput=e=>{
   state.eq.gains[+e.target.dataset.band]=+e.target.value;
   state.eq.preset='カスタム';state.eq.enabled=true;ensureEQ();applyEQ();
   e.target.previousElementSibling.textContent=(+e.target.value>0?'+':'')+e.target.value;
   document.querySelectorAll('#eqPresets .chip').forEach(c=>c.classList.toggle('on',c.dataset.eq==='カスタム'));
   $('eqOn').classList.add('on');queueSave();
 });
}
$('eqOn').onclick=()=>{state.eq.enabled=!state.eq.enabled;if(eqActive()){ensureEQ();applyEQ();}else if(!hapticsOn)teardownEQ(true);renderEQ();queueSave();};
$('eqSave').onclick=()=>{localStorage.lpEqCustom=JSON.stringify(state.eq.gains);
 state.eq.preset='カスタム';renderEQ();queueSave();toast('カスタムEQを保存した');};
renderEQ();

// settings wiring
function bindToggle(id,key){const el=$(id);el.classList.toggle('on',!!settings[key]);
 el.onclick=()=>{settings[key]=!settings[key];el.classList.toggle('on',settings[key]);saveSettings();};}
$('setPlayMode').value=settings.playMode||'auto';
$('setPlayMode').onchange=e=>{settings.playMode=e.target.value;saveSettings();dlog('再生方式変更: '+settings.playMode);toast('次の曲から反映される');};
$('diagClear').onclick=()=>{diagLogArr=[];try{localStorage.removeItem('lpDiagLog');}catch(e){}renderDiagLog();};
renderDiagLog();
dlog('起動 standalone='+(navigator.standalone||matchMedia('(display-mode: standalone)').matches)+' iOS='+isIOS+' 方式='+(settings.playMode||'auto'));
bindToggle('setGapless','gapless');bindToggle('setAutoplay','autoplay');bindToggle('setSync','sync');bindToggle('setLyricsSave','lyricsSave');
$('setCross').value=String(settings.cross||0);
$('setCross').onchange=e=>{settings.cross=+e.target.value;saveSettings();};
$('setLyricsOffset').value=String(state.lyricsOffsetLines??1);
$('setLyricsOffset').onchange=e=>{state.lyricsOffsetLines=+e.target.value;localStorage.lpLyricsOffsetLines=state.lyricsOffsetLines;lyrTick(true);queueSave();};
$('deviceName').onchange=e=>{settings.deviceName=e.target.value||settings.deviceName;saveSettings();queueSave();};

// ---------- PC特化: 右パネル / キュー / 右クリック / ショートカット / 全画面ドロップ ----------
function fmtSize(b){return b?(b/1048576).toFixed(1)+' MB':'';}
function renderRight(){
 const t=tracks.find(x=>x.id===state.currentId);
 $('rightArt').innerHTML=t&&t.art?`<img src="${t.art}">`:icon('music');
 $('rightTitle').textContent=t?t.title:'未再生';
 $('rightArtist').textContent=t?([t.artist,t.album].filter(Boolean).join(' ・ ')||t.ext.toUpperCase()):'ライブラリから曲を選んでね';
 const meta=[];
 if(t){meta.push(t.ext.toUpperCase());
  if(t.duration)meta.push(fmt(t.duration));
  if(t.size)meta.push(fmtSize(t.size));
  if(t.size&&t.duration)meta.push(Math.round(t.size*8/t.duration/1000)+' kbps');
  if(state.favorites.includes(t.id))meta.push('お気に入り');}
 $('rightMeta').innerHTML=meta.map(m=>'<span>'+esc(m)+'</span>').join('');
}
let _queueCurShown='__init__';
function renderQueue(){
 const box=$('queueList');if(!box)return;
 if(!queue.length){box.innerHTML='<div class="qempty">キューは空。曲を右クリックして「次に再生」「キューに追加」できる。</div>';if(_queueCurShown!=='__init__')_queueCurShown=null;return;}
 box.innerHTML=queue.map((id,i)=>{
  const t=tracks.find(x=>x.id===id);if(!t)return'';
  return `<button class="qitem ${i===qIndex?'cur':''}" data-qi="${i}">
   <span class="qnum">${i===qIndex&&!audio.paused?icon('play','playingic'):i+1}</span>
   <span class="thumb">${artHtml(t)}</span>
   <span class="qmeta"><b>${esc(t.title)}</b><span class="small">${esc(t.artist||t.album||t.ext.toUpperCase())}</span></span>
   <span class="small">${t.duration?fmt(t.duration):''}</span>
   <span class="qdel" data-qdel="${i}" title="キューから削除">${icon('plus')}</span></button>`;
 }).join('');
 box.querySelectorAll('.qitem').forEach(el=>{
  el.onclick=e=>{
   const del=e.target.closest('[data-qdel]');
   if(del){e.stopPropagation();removeFromQueue(+del.dataset.qdel);return;}
   qIndex=+el.dataset.qi;loadTrack(queue[qIndex],0,true);
  };
  el.oncontextmenu=e=>{e.preventDefault();const i=+el.dataset.qi;showQueueMenu(e.clientX,e.clientY,i);};
 });
 if(_queueCurShown!==state.currentId){
  const first=_queueCurShown==='__init__';
  _queueCurShown=state.currentId;
  const cur=box.querySelector('.qitem.cur'),rp=$('right');
  if(cur&&rp&&!first){
   const d=cur.getBoundingClientRect().top-rp.getBoundingClientRect().top;
   if(d<0||d>rp.clientHeight-76)rp.scrollTop+=d-76;
  }
 }
}
function queueChanged(){state.queue=queue;renderQueue();renderHome();queueSave();}
function insertNext(id){
 if(!queue.length||qIndex<0){queue=[id];qIndex=0;loadTrack(id,0,true);return;}
 queue.splice(qIndex+1,0,id);queueChanged();toast('次に再生する');
}
function enqueue(id){
 if(!queue.length||qIndex<0){queue=[id];qIndex=0;loadTrack(id,0,true);return;}
 queue.push(id);queueChanged();toast('キューに追加した');
}
function removeFromQueue(i){
 if(i===qIndex){toast('再生中の曲はキューから外せない');return;}
 queue.splice(i,1);if(i<qIndex)qIndex--;queueChanged();
}
$('queueClear').onclick=()=>{
 if(qIndex>=0&&queue[qIndex])queue=[queue[qIndex]],qIndex=0;else queue=[],qIndex=-1;
 queueChanged();toast('この先のキューをクリアした');
};

// 歌詞ボックス: 広い画面では右パネル、狭い画面ではホーム内
const lyrMq=matchMedia('(min-width:1181px)');
function placeLyrics(){
 const box=$('lyrBox');if(!box)return;
 const slot=lyrMq.matches?$('lyrRightSlot'):$('lyrHomeSlot');
 if(slot&&box.parentNode!==slot){slot.appendChild(box);requestAnimationFrame(()=>lyrCenter());}
}
lyrMq.addEventListener?lyrMq.addEventListener('change',placeLyrics):lyrMq.addListener(placeLyrics);
placeLyrics();

// 右パネル開閉
function setRightPanel(open){
 document.body.classList.toggle('noRight',!open);
 localStorage.lpRightPanel=open?'1':'0';
 const tg=$('setRightPanel');if(tg)tg.classList.toggle('on',open);
 placeLyrics();
}
setRightPanel(localStorage.lpRightPanel!=='0');
$('setRightPanel').onclick=()=>setRightPanel(document.body.classList.contains('noRight'));

// ---------- 右クリックメニュー ----------
function showCtx(x,y,items){
 const m=$('ctxMenu');
 m.innerHTML=items.map((it,i)=>it.sep?'<div class="sep"></div>'
  :it.head?'<div class="ctxhead">'+esc(it.head)+'</div>'
  :`<button data-ci="${i}" ${it.disabled?'disabled':''} class="${it.danger?'danger':''}">${esc(it.label)}</button>`).join('');
 m.classList.add('open');
 const r=m.getBoundingClientRect();
 m.style.left=Math.min(x,innerWidth-r.width-10)+'px';
 m.style.top=Math.min(y,innerHeight-r.height-10)+'px';
 m.querySelectorAll('[data-ci]').forEach(b=>b.onclick=()=>{
  const it=items[+b.dataset.ci];hideCtx();if(it&&it.fn)it.fn();
 });
}
function hideCtx(){$('ctxMenu').classList.remove('open');}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#ctxMenu'))hideCtx();});
window.addEventListener('resize',hideCtx);
$('main').addEventListener('scroll',hideCtx,{passive:true});
$('right').addEventListener('scroll',hideCtx,{passive:true});

function playlistMenuItems(trackId){
 const items=[{head:'プレイリストに追加'}];
 if(!state.playlists.length)items.push({label:'プレイリストがまだない',disabled:true});
 state.playlists.forEach(pl=>items.push({
  label:(pl.trackIds.includes(trackId)?'✓ ':'')+pl.name,
  fn:()=>{
   if(pl.trackIds.includes(trackId)){pl.trackIds=pl.trackIds.filter(x=>x!==trackId);toast(pl.name+'から外した');}
   else{pl.trackIds.push(trackId);toast(pl.name+'に追加した');}
   render();queueSave();
  }}));
 items.push({sep:true},{label:'新規プレイリストを作って追加',fn:()=>{
  const name=prompt('プレイリスト名');if(!name)return;
  state.playlists.push({id:Math.random().toString(36).slice(2),name,trackIds:[trackId]});
  render();queueSave();toast(name+'に追加した');
 }});
 return items;
}
// 行の「+」もメニュー式に差し替え
addToPlaylist=function(trackId,x,y){
 if(x==null){x=innerWidth/2-115;y=innerHeight/3;}
 showCtx(x,y,playlistMenuItems(trackId));
};
function showTrackMenu(x,y,id){
 const t=tracks.find(v=>v.id===id);if(!t)return;
 const fav=state.favorites.includes(id);
 showCtx(x,y,[
  {head:t.title},
  {label:'再生',fn:()=>playList(visible().some(v=>v.id===id)?visible():tracks,id)},
  {label:'次に再生',fn:()=>insertNext(id)},
  {label:'キューに追加',fn:()=>enqueue(id)},
  {sep:true},
  {label:fav?'お気に入りから外す':'お気に入りに追加',fn:()=>toggleFav(id)},
  {label:'プレイリストに追加…',fn:()=>showCtx(x,y,playlistMenuItems(id))},
  {sep:true},
  {label:'歌詞を再検索',fn:()=>{if(state.currentId!==id){playList(visible().some(v=>v.id===id)?visible():tracks,id);}
    showView('home');try{const c=JSON.parse(localStorage.lpLyricsCache||'{}');delete c[id];
    localStorage.lpLyricsCache=JSON.stringify(c);}catch(e){}fetchLyrics(t,true);}},
  {label:'ファイル名をコピー',fn:()=>{navigator.clipboard&&navigator.clipboard.writeText(t.name||t.title);toast('コピーした');}},
 ]);
}
function showQueueMenu(x,y,i){
 const id=queue[i],t=tracks.find(v=>v.id===id);if(!t)return;
 showCtx(x,y,[
  {head:t.title},
  {label:'この曲を再生',fn:()=>{qIndex=i;loadTrack(id,0,true);}},
  {label:'お気に入り'+(state.favorites.includes(id)?'から外す':'に追加'),fn:()=>toggleFav(id)},
  {label:'プレイリストに追加…',fn:()=>showCtx(x,y,playlistMenuItems(id))},
  {sep:true},
  {label:'キューから削除',danger:true,disabled:i===qIndex,fn:()=>removeFromQueue(i)},
 ]);
}
function showPlaylistMenu(x,y,v){
 const items=[{head:v==='fav'?'お気に入り':v==='all'?'すべての曲':(state.playlists.find(p=>p.id===v.slice(3))||{}).name||'プレイリスト'},
  {label:'再生',fn:()=>{viewList=v;showView('library');render();const l=visible();if(l.length)playList(l,l[0].id);}},
  {label:'開く',fn:()=>{viewList=v;showView('library');render();}}];
 if(v.startsWith('pl:')){
  const pl=state.playlists.find(p=>p.id===v.slice(3));
  items.push({sep:true},
   {label:'名前を変更',fn:()=>{const n=prompt('プレイリスト名',pl.name);if(!n)return;pl.name=n;render();queueSave();}},
   {label:'プレイリストを削除',danger:true,fn:()=>{
     if(!confirm('「'+pl.name+'」を削除する？曲自体は消えない。'))return;
     state.playlists=state.playlists.filter(p=>p.id!==pl.id);
     if(viewList===v)viewList='all';render();queueSave();toast('削除した');}});
 }
 showCtx(x,y,items);
}
// 描画のたびに右クリック/ホバー操作を配線
function bindTrackEls(){
 document.querySelectorAll('#rows tr.row,#grid .card').forEach(el=>{
  el.oncontextmenu=e=>{e.preventDefault();showTrackMenu(e.clientX,e.clientY,el.dataset.id);};
 });
 document.querySelectorAll('#rows .add').forEach(b=>{
  b.onclick=e=>{e.stopPropagation();const r=b.getBoundingClientRect();addToPlaylist(b.dataset.id,r.left-200,r.bottom+4);};
 });
 document.querySelectorAll('#rows td.act').forEach(td=>{
  if(td.querySelector('.more'))return;
  const tr=td.closest('tr.row');if(!tr)return;
  const b=document.createElement('button');
  b.className='iconbtn more';b.title='メニュー（右クリックでも可）';
  b.innerHTML='<svg class="ic" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';
  b.onclick=e=>{e.stopPropagation();const r=b.getBoundingClientRect();showTrackMenu(r.left-210,r.bottom+4,tr.dataset.id);};
  td.appendChild(b);
 });
 document.querySelectorAll('#plist button').forEach(b=>{
  b.oncontextmenu=e=>{e.preventDefault();showPlaylistMenu(e.clientX,e.clientY,b.dataset.v);};
 });
}
const _render=render;render=function(){_render();bindTrackEls();renderQueue();};
const _renderRows=renderRows;renderRows=function(){_renderRows();bindTrackEls();};
const _renderHome=renderHome;renderHome=function(){_renderHome();renderRight();renderQueue();};

// ---------- 全画面ドラッグ&ドロップ / 貼り付け ----------
const AUDIO_RE=/\.(flac|wav|m4a|mp3|aac|ogg|opus|aif|aiff|lrc)$/i;
let uploading=false;
async function handleFiles(files){
 files=[...files].filter(f=>AUDIO_RE.test(f.name));
 if(!files.length){toast('対応する音声ファイルがない');return;}
 if(uploading){toast('アップロード中。終わってからにして');return;}
 uploading=true;
 let ok=0;
 for(let i=0;i<files.length;i++){
  try{await uploadFile(files[i]);ok++;
   if(files.length>1)toast('アップロード '+(i+1)+' / '+files.length+' : '+files[i].name);}
  catch(err){toast(err.message);}
 }
 uploading=false;
 if(token&&ok)await loadTracks();
 if(ok)toast(ok+'件アップロード完了');
}
async function filesFromDrop(dt){
 const items=[...(dt.items||[])];
 const entries=items.map(it=>it.webkitGetAsEntry&&it.webkitGetAsEntry()).filter(Boolean);
 if(!entries.length)return [...dt.files];
 const out=[];
 async function walk(en){
  if(en.isFile){await new Promise(res=>en.file(f=>{out.push(f);res();},res));}
  else if(en.isDirectory){
   const rd=en.createReader();let batch;
   do{batch=await new Promise(res=>rd.readEntries(res,()=>res([])));
     for(const c of batch)await walk(c);}while(batch.length);
  }
 }
 for(const en of entries)await walk(en);
 return out.length?out:[...dt.files];
}
let dragDepth=0;
window.addEventListener('dragenter',e=>{
 if(e.dataTransfer&&[...e.dataTransfer.types].includes('Files')){
  dragDepth++;$('dropOverlay').classList.add('open');}
});
window.addEventListener('dragleave',()=>{
 if(--dragDepth<=0){dragDepth=0;$('dropOverlay').classList.remove('open');}
});
window.addEventListener('dragover',e=>{if(e.dataTransfer&&[...e.dataTransfer.types].includes('Files'))e.preventDefault();});
window.addEventListener('drop',async e=>{
 if(!(e.dataTransfer&&e.dataTransfer.files.length))return;
 e.preventDefault();dragDepth=0;$('dropOverlay').classList.remove('open');
 handleFiles(await filesFromDrop(e.dataTransfer));
});
document.addEventListener('paste',e=>{
 const files=[...(e.clipboardData?e.clipboardData.files:[])];
 if(files.length&&AUDIO_RE.test(files[0].name)){e.preventDefault();handleFiles(files);}
});

// ---------- キーボードショートカット ----------
let _prevVol=null;
function setVolume(v){
 v=Math.min(1,Math.max(0,v));state.volume=v;audio.volume=v;$('vol').value=v*100;queueSave();
 toast('音量 '+Math.round(v*100)+'%');
}
function seekBy(sec){
 if(!audio.duration)return;
 audio.currentTime=Math.min(audio.duration,Math.max(0,audio.currentTime+sec));
 updatePositionState();
}
function toggleSc(force){
 const o=$('scOverlay');
 o.classList.toggle('open',force!=null?force:!o.classList.contains('open'));
}
$('scBtn').onclick=()=>toggleSc(true);
$('scBtn2').onclick=()=>toggleSc(true);
$('scOverlay').addEventListener('pointerdown',e=>{if(e.target===$('scOverlay'))toggleSc(false);});
[['playBtn','再生/停止（Space）'],['nextBtn','次へ（N）'],['prevBtn','前へ（P）'],
 ['shuffleBtn','シャッフル（S）'],['repeatBtn','リピート（R）'],['favBtn','お気に入り（L）'],
 ['homePlay','再生/停止（Space）'],['homeNext','次へ（N）'],['homePrev','前へ（P）'],
 ['homeShuffle','シャッフル（S）'],['homeRepeat','リピート（R）'],['homeFav','お気に入り（L）']]
 .forEach(([id,t])=>{const el=$(id);if(el)el.title=t;});
document.addEventListener('keydown',e=>{
 const t=e.target;
 const typing=t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable);
 if(e.key==='Escape'){
  if($('scOverlay').classList.contains('open')){toggleSc(false);return;}
  if($('ctxMenu').classList.contains('open')){hideCtx();return;}
  if(typing)t.blur();
  return;
 }
 if(typing||e.ctrlKey||e.metaKey||e.altKey)return;
 const k=e.key;
 if(k===' '){e.preventDefault();$('playBtn').click();}
 else if(k==='ArrowRight'){e.preventDefault();seekBy(e.shiftKey?30:10);}
 else if(k==='ArrowLeft'){e.preventDefault();seekBy(e.shiftKey?-30:-10);}
 else if(k==='ArrowUp'){e.preventDefault();setVolume(state.volume+0.05);}
 else if(k==='ArrowDown'){e.preventDefault();setVolume(state.volume-0.05);}
 else if(k==='n'||k==='N')next(false);
 else if(k==='p'||k==='P')$('prevBtn').click();
 else if(k==='l'||k==='L'){if(state.currentId)toggleFav(state.currentId);}
 else if(k==='/'){e.preventDefault();showView('search');const sEl=$('search2');sEl.focus();sEl.select();}
 else if(k==='?')toggleSc();
 else if(k==='s'||k==='S')$('shuffleBtn').click();
 else if(k==='r'||k==='R')$('repeatBtn').click();
 else if(k==='m'||k==='M'){
  if(state.volume>0){_prevVol=state.volume;setVolume(0);}
  else setVolume(_prevVol||0.8);
 }
 else if(k==='q'||k==='Q')setRightPanel(document.body.classList.contains('noRight'));
 else if(k>='1'&&k<='5')showView(['home','library','search','records','settings'][+k-1]);
});

audio.volume=state.volume;syncButtons();render();renderHome();

// ===== Subriginal Web 1.0: 今日 / 検索 / 記録 / 表面休止 / ミュージックの触覚 =====
// 履歴はこのブラウザ内のみ（同期ファイルには含めない）。
const subStore={
 get(k,d){try{return JSON.parse(localStorage[k]||'null')??d;}catch(e){return d;}},
 set(k,v){try{localStorage[k]=JSON.stringify(v);}catch(e){}}
};
let subHistory=subStore.get('subHistory',[]);      // [{id,title,artist,at}]
let subCounts=subStore.get('subCounts',{});        // id -> 回数
let subListen=subStore.get('subListen',{});        // 'YYYY-MM-DD' -> 秒, total
const dayKey=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
function fmtDur(sec){sec=Math.floor(sec||0);if(sec<60)return sec+'秒';if(sec<3600)return Math.floor(sec/60)+'分';
 return Math.floor(sec/3600)+'時間'+Math.floor(sec%3600/60)+'分';}
function recordPlay(t){
 if(!t)return;
 const now=Date.now(),last=subHistory[0];
 if(last&&last.id===t.id&&now-last.at<15000)return; // 連打・再読み込みの二重計上を避ける
 subHistory.unshift({id:t.id,title:t.title,artist:t.artist||'',at:now});
 subHistory=subHistory.slice(0,300);
 subCounts[t.id]=(subCounts[t.id]||0)+1;
 subStore.set('subHistory',subHistory);subStore.set('subCounts',subCounts);
 renderToday();renderRecords();
}
const _loadTrack=loadTrack;
loadTrack=function(id,pos,play){const r=_loadTrack(id,pos,play);
 if(play!==false){const t=tracks.find(x=>x.id===id);if(t)recordPlay(t);}return r;};
setInterval(()=>{if(!audio.paused&&state.currentId){
 const k=dayKey();subListen[k]=(subListen[k]||0)+1;subListen.total=(subListen.total||0)+1;
 if(subListen[k]%10===0)subStore.set('subListen',subListen);
}},1000);

function trackCard(t,sub){
 return `<div class="card" data-subid="${esc(t.id)}"><div class="art">${artHtml(t)}</div><b>${esc(t.title)}</b>
  <span class="small">${esc(sub||t.artist||t.album||t.ext.toUpperCase())}</span>
  <button class="fab">${icon('play')}</button></div>`;
}
function bindCards(box,list){
 if(!box)return;
 box.querySelectorAll('[data-subid]').forEach(c=>c.onclick=()=>{
  const l=list&&list.length?list:tracks;playList(l,c.dataset.subid);});
}
function uniqueRecent(n){
 const seen=new Set(),out=[];
 for(const hst of subHistory){if(seen.has(hst.id))continue;seen.add(hst.id);
  const t=tracks.find(x=>x.id===hst.id);if(t)out.push(t);if(out.length>=n)break;}
 return out;
}
function recommended(n){
 // 根拠のある簡易スコア: お気に入り+3 / 再生回数(最大+3) / 未再生+1.5 / 直近再生は除外気味に-2
 const recentIds=new Set(subHistory.slice(0,5).map(x=>x.id));
 return tracks.filter(t=>t.id!==state.currentId).map(t=>{
  let s=0;const why=[];
  if(state.favorites.includes(t.id)){s+=3;why.push('お気に入り');}
  const c=subCounts[t.id]||0;if(c){s+=Math.min(3,c);why.push(c+'回再生');}
  if(!c){s+=1.5;why.push('未再生');}
  if(recentIds.has(t.id))s-=2;
  return {t,s,why:why.join(' ・ ')};
 }).sort((a,b)=>b.s-a.s).slice(0,n);
}
function statHtml(pairs){return pairs.map(([v,l])=>`<div class="stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');}
function renderToday(){
 const box=$('todayStats');if(!box)return;
 const hr=new Date().getHours();
 $('todayGreet').textContent=(hr<11?'おはよう':hr<18?'こんにちは':'こんばんは')+'、今日';
 $('todayDate').textContent=new Date().toLocaleDateString('ja-JP',{month:'long',day:'numeric',weekday:'long'});
 const todayPlays=subHistory.filter(x=>dayKey(new Date(x.at))===dayKey()).length;
 box.innerHTML=statHtml([
  [String(todayPlays)+'回','今日の再生（この端末）'],
  [fmtDur(subListen[dayKey()]||0),'今日の聴取時間'],
  [String(tracks.length)+'曲','ライブラリ'],
  [String(state.favorites.length)+'曲','お気に入り']]);
 const rec=uniqueRecent(8);
 $('todayRecent').innerHTML=rec.length?rec.map(t=>trackCard(t)).join('')
  :'<div class="emptybox">まだ再生履歴がない。曲を再生するとここに出る。ログイン前でもローカルファイルの再生は記録される。</div>';
 bindCards($('todayRecent'),tracks);
 const rcmd=recommended(8);
 $('todayRec').innerHTML=rcmd.length?rcmd.map(({t,why})=>trackCard(t,why)).join('')
  :'<div class="emptybox">ライブラリに曲がない。ログインするかファイルをドロップして。</div>';
 bindCards($('todayRec'),rcmd.map(x=>x.t));
}
function renderRecords(){
 const box=$('recStats');if(!box)return;
 const totalPlays=Object.values(subCounts).reduce((a,v)=>a+v,0);
 box.innerHTML=statHtml([
  [String(totalPlays)+'回','総再生回数（この端末）'],
  [fmtDur(subListen.total||0),'総聴取時間'],
  [String(Object.keys(subCounts).length)+'曲','再生した曲数'],
  [String(state.favorites.length)+'曲','お気に入り（同期）']]);
 const top=Object.entries(subCounts).sort((a,b)=>b[1]-a[1]).slice(0,10)
  .map(([id,c])=>({t:tracks.find(x=>x.id===id),c})).filter(x=>x.t);
 $('recTop').innerHTML=top.length?'<div class="reclist">'+top.map(({t,c},i)=>
  `<button class="recrow" data-subid="${esc(t.id)}"><span class="small" style="width:22px;text-align:center">${i+1}</span>
   <span class="thumb">${artHtml(t)}</span><span class="rm"><b>${esc(t.title)}</b>
   <span class="small">${esc(t.artist||t.album||'')}</span></span><b>${c}回</b></button>`).join('')+'</div>'
  :'<div class="emptybox">まだ記録がない。再生すると積み上がる。</div>';
 bindCards($('recTop'),tracks);
 $('recRecent').innerHTML=subHistory.length?'<div class="reclist">'+subHistory.slice(0,20).map(hst=>{
  const t=tracks.find(x=>x.id===hst.id);
  const when=new Date(hst.at).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
  return `<button class="recrow" ${t?`data-subid="${esc(t.id)}"`:''}><span class="thumb">${t?artHtml(t):icon('music')}</span>
   <span class="rm"><b>${esc(hst.title)}</b><span class="small">${esc(hst.artist||'')}</span></span>
   <span class="small">${esc(when)}</span></button>`;}).join('')+'</div>'
  :'<div class="emptybox">まだ記録がない。</div>';
 bindCards($('recRecent'),tracks);
}
function renderSearch(){
 const grid=$('searchGrid');if(!grid)return;
 const q=($('search2').value||'').trim().toLowerCase();
 const list=q?tracks.filter(t=>(t.title+' '+t.artist+' '+t.album+' '+t.ext).toLowerCase().includes(q)):tracks;
 $('searchCount').textContent=tracks.length?(list.length+'曲'+(q?'（「'+$('search2').value.trim()+'」）':'')):'ライブラリに曲がない。ログインするかファイルをドロップして。';
 grid.innerHTML=list.slice(0,120).map(t=>trackCard(t)).join('')
  ||'<div class="emptybox">見つからない。表記を変えてみて。</div>';
 bindCards(grid,list);
}
$('search2').oninput=()=>{const s=$('search');if(s)s.value=$('search2').value;renderSearch();};
// render() に今日/記録/検索の再描画を相乗りさせる
const _renderSub=render;
render=function(){_renderSub();renderToday();renderRecords();renderSearch();
{const ai=$('authInfo');if(ai)ai.textContent=authInfoText();}};
// タブ切替時に最新化
const _showView=showView;
showView=function(v){_showView(v);
 if(v==='home')renderToday();if(v==='records')renderRecords();
 if(v==='search'){renderSearch();setTimeout(()=>$('search2').focus(),60);}};
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>showView(b.dataset.view));

// ---------- 表面休止モード ----------
let sleepOn=false,sleepTimer=null;
function setSleep(on){
 sleepOn=on;const el=$('surfaceSleep');
 el.classList.toggle('on',on);el.setAttribute('aria-hidden',String(!on));
 if(on){toast('表面休止。復帰は1秒長押し');
  if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});
 }else{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});toast('復帰した');}
}
['sleepBtn','sleepBtn2','todaySleep'].forEach(id=>{const b=$(id);if(b)b.onclick=()=>setSleep(true);});
const sleepEl=$('surfaceSleep');
sleepEl.addEventListener('pointerdown',e=>{e.preventDefault();
 clearTimeout(sleepTimer);sleepTimer=setTimeout(()=>{if(sleepOn)setSleep(false);},1000);});
['pointerup','pointercancel','pointerleave'].forEach(ev=>
 sleepEl.addEventListener(ev,()=>clearTimeout(sleepTimer)));
sleepEl.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('keydown',e=>{if(sleepOn&&e.key==='Escape')setSleep(false);});

// ---------- ミュージックの触覚（Web近似） ----------
// 125Hz以下のピーク周波数と強さだけを見る。125Hz超が支配的でも低音が弱ければ振動しない。
const vibrateOk=typeof navigator.vibrate==='function';
let hapticTimer=null,hapticTrace=[];
function hapticStatus(msg){const el=$('hapticState');if(el)el.textContent=msg;}
function drawTrace(){
 const cv=$('hapticCanvas');if(!cv)return;const g=cv.getContext('2d');
 g.clearRect(0,0,cv.width,cv.height);
 g.strokeStyle='#ffffff2a';g.beginPath();g.moveTo(0,cv.height-8);g.lineTo(cv.width,cv.height-8);g.stroke();
 if(hapticTrace.length<2)return;
 g.strokeStyle='#a78bff';g.lineWidth=2;g.beginPath();
 hapticTrace.forEach((v,i)=>{const x=i/(119)*cv.width,y=cv.height-8-v*(cv.height-16);
  i?g.lineTo(x,y):g.moveTo(x,y);});
 g.stroke();
}
function hapticTick(){
 if(!hapticsOn)return;
 let env=0,freq=0;
 if(analyser&&eqCtx&&!audio.paused){
  const bins=new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(bins);
  const binHz=eqCtx.sampleRate/analyser.fftSize;
  const maxBin=Math.min(bins.length-1,Math.floor(125/binHz));
  let peak=0,peakBin=0;
  for(let i=1;i<=maxBin;i++){if(bins[i]>peak){peak=bins[i];peakBin=i;}}
  env=peak/255;freq=peakBin*binHz;
 }
 hapticTrace.push(env);if(hapticTrace.length>120)hapticTrace.shift();
 drawTrace();
 if(vibrateOk){
  if(env>0.32&&freq>0&&freq<=125){
   // 100ms窓の中で、音の周波数と同じ周期のパルス列にする。強さはパルス幅で表す。
   const period=Math.max(8,Math.min(50,1000/freq));
   const on=Math.max(3,Math.round(period/2*env));
   const off=Math.max(2,Math.round(period-on));
   const pat=[];let acc=0;
   while(acc<100){pat.push(on,off);acc+=on+off;}
   navigator.vibrate(pat);
   hapticStatus('振動中: '+Math.round(freq)+'Hz / 強さ '+Math.round(env*100)+'%');
  }else{navigator.vibrate(0);
   hapticStatus(audio.paused?'再生待ち':'125Hz以下の低音なし（無振動）');}
 }
}
function setHaptics(on){
 if(on&&!vibrateOk){toast('この環境は navigator.vibrate 非対応。触覚は無効');on=false;}
 hapticsOn=on;localStorage.subHaptics=on?'1':'0';
 $('hapticOn').classList.toggle('on',on);
 const tb=$('todayHaptic');if(tb)tb.textContent=on?'触覚 ON':'触覚';
 clearInterval(hapticTimer);hapticTimer=null;
 if(on){ensureEQ(); // analyserタップ付きの経路を作る（EQフラットでも解析だけ有効）
  if(eqCtx&&eqCtx.state==='suspended')eqCtx.resume();
  hapticTimer=setInterval(hapticTick,100);
  toast('触覚ON。125Hz以下だけ振動する');
 }else{if(vibrateOk)navigator.vibrate(0);
  hapticTrace=[];drawTrace();hapticStatus(vibrateOk?'触覚オフ':'この環境は非対応（navigator.vibrate なし）');
  if(!eqActive()&&eqCtx&&audio.paused)teardownEQ(true);}
}
$('hapticOn').onclick=()=>setHaptics(!hapticsOn);
$('todayHaptic').onclick=()=>setHaptics(!hapticsOn);
if(!vibrateOk){$('hapticOn').classList.add('dis');hapticStatus('この環境は非対応（navigator.vibrate なし）');}
drawTrace();
renderToday();renderRecords();renderSearch();
if(localStorage.subHaptics==='1'&&vibrateOk)setHaptics(true);
