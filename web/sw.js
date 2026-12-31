let token='';
self.addEventListener('message',e=>{
  if(e.data&&e.data.type==='token'){
    token=e.data.token;
    if(e.ports&&e.ports[0])e.ports[0].postMessage({ok:true});
  }
});
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  const m=u.pathname.match(/^\/drive-stream\/(.+)$/);
  if(!m)return;
  e.respondWith((async()=>{
    if(!token)return new Response('no token',{status:401});
    const headers={Authorization:'Bearer '+token};
    const range=e.request.headers.get('range');
    if(range)headers.Range=range;
    const r=await fetch('https://www.googleapis.com/drive/v3/files/'+m[1]+'?alt=media',{headers});
    if(!range||r.status===206||!r.ok)return r;
    // Range要求に200で返ってきたら自前で206に切り出す（Safari系はここでabortする）
    const mm=/bytes=(\d+)-(\d*)/.exec(range);
    if(!mm)return r;
    const buf=await r.arrayBuffer();
    const start=+mm[1];
    const end=mm[2]?Math.min(+mm[2],buf.byteLength-1):buf.byteLength-1;
    if(start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+buf.byteLength}});
    return new Response(buf.slice(start,end+1),{status:206,headers:{
      'Content-Type':r.headers.get('content-type')||'application/octet-stream',
      'Content-Range':'bytes '+start+'-'+end+'/'+buf.byteLength,
      'Content-Length':String(end-start+1),
      'Accept-Ranges':'bytes'
    }});
  })());
});
