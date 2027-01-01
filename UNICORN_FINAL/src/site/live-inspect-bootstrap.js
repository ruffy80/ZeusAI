'use strict';
/**
 * Minimal Live Inspect bootstrap for standalone HTML pages that do NOT load
 * src/site/v2/client.js. Inject once before </body>. Buttons/anchors with
 * data-live-inspect open an in-page drawer instead of dumping raw JSON.
 */
function scriptTag(nonce) {
  const nonceAttr = nonce ? ` nonce="${String(nonce).replace(/[^a-zA-Z0-9+/=_-]/g, '')}"` : '';
  return `<script${nonceAttr}>(function(){
if(window.__zeusLiveInspectBoot)return;window.__zeusLiveInspectBoot=1;
try{if(window.trustedTypes&&window.trustedTypes.createPolicy&&!window.trustedTypes.defaultPolicy){window.trustedTypes.createPolicy('default',{createHTML:function(s){return String(s);},createScriptURL:function(s){return String(s);},createScript:function(s){return String(s);}});}}catch(_){}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function ensure(){
  var d=document.getElementById('zeusLiveInspect');
  if(d)return d;
  d=document.createElement('div');
  d.id='zeusLiveInspect';
  d.setAttribute('role','dialog');
  d.style.cssText='display:none;position:fixed;inset:0;z-index:12000;background:rgba(5,4,10,.72);padding:16px;align-items:flex-end;justify-content:center';
  d.innerHTML='<div style="width:min(920px,100%);max-height:86vh;overflow:auto;background:#0b0f17;border:1px solid rgba(163,138,255,.35);border-radius:16px;padding:18px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><span style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#8aa0b8">Live inspect</span><h3 id="zeusLiveInspectTitle" style="margin:6px 0 0;color:#e8ecff">…</h3></div><div style="display:flex;gap:8px"><button type="button" id="zeusLiveInspectCopy" style="padding:8px 12px;border-radius:8px;border:1px solid #2c3550;background:#14132a;color:#eaf0ff">Copy JSON</button><button type="button" id="zeusLiveInspectClose" style="padding:8px 12px;border-radius:8px;border:1px solid #2c3550;background:#14132a;color:#eaf0ff">Close</button></div></div><div id="zeusLiveInspectSummary" style="margin-top:12px;color:#cfd6ff"></div><details style="margin-top:12px"><summary style="cursor:pointer;color:#8aa0b8">Raw JSON</summary><pre id="zeusLiveInspectRaw" style="margin-top:8px;max-height:40vh;overflow:auto;font:12px/1.45 ui-monospace,monospace;color:#9ad;white-space:pre-wrap"></pre></details></div>';
  document.body.appendChild(d);
  d.addEventListener('click',function(e){if(e.target===d)close();});
  document.getElementById('zeusLiveInspectClose').onclick=close;
  document.getElementById('zeusLiveInspectCopy').onclick=function(){
    var t=(document.getElementById('zeusLiveInspectRaw')||{}).textContent||'';
    try{navigator.clipboard.writeText(t);this.textContent='Copied ✓';var b=this;setTimeout(function(){b.textContent='Copy JSON';},1200);}catch(_){ }
  };
  document.addEventListener('keydown',function(e){if(e.key==='Escape')close();});
  return d;
}
function close(){var d=document.getElementById('zeusLiveInspect');if(d)d.style.display='none';}
function labelize(k){return String(k||'').replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/(\\d+h)/gi,' $1').replace(/_/g,' ').replace(/\\s+/g,' ').trim().replace(/^./,function(c){return c.toUpperCase();});}
function safeHref(u){var s=String(u||'').trim();return /^(\\/|https:\\/\\/zeusai\\.pro\\/)/.test(s)?s:'';}
function summarize(data,endpoint){
  if(data==null)return '<p>Empty response.</p>';
  if(typeof data!=='object')return '<p>'+esc(data)+'</p>';
  var parts=['<div style="font-size:12px;color:#8aa0b8;margin-bottom:8px;overflow-wrap:anywhere"><code>'+esc(endpoint)+'</code> · live</div>'];
  if(data.title)parts.push('<div><b>'+esc(data.title)+'</b></div>');
  if(data.version)parts.push('<div>Version · <code>'+esc(data.version)+'</code></div>');
  if(data.ok!=null)parts.push('<div>Status · <b style="color:'+(data.ok?'#7fffd4':'#ff8a8a')+'">'+esc(data.ok?'ok':'degraded')+'</b></div>');
  if(Array.isArray(data.services))parts.push('<div>Live Buyable Services · <b style="color:#00ffa3">'+data.services.length+'</b></div>');
  if(Array.isArray(data.items))parts.push('<div>Items · <b style="color:#00ffa3">'+data.items.length+'</b></div>');
  if(data.summary&&typeof data.summary==='object'&&!Array.isArray(data.summary)){
    var sKeys=Object.keys(data.summary).slice(0,12);
    if(sKeys.length){
      parts.push('<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px;margin-top:10px">'+sKeys.map(function(k){
        var v=data.summary[k];
        var val=typeof v==='object'?JSON.stringify(v):String(v);
        var color=/regress|broken|block|fail/i.test(k)&&Number(v)>0?'#ff8a8a':(/improv|fix|ok/i.test(k)&&Number(v)>0?'#00ffa3':'#eef2ff');
        return '<div style="background:#121726;border:1px solid #242d46;border-radius:10px;padding:9px 10px;min-width:0"><div style="font-size:11px;color:#8aa0b8;line-height:1.25">'+esc(labelize(k))+'</div><div style="font-size:16px;font-weight:700;color:'+color+';margin-top:3px;overflow-wrap:anywhere">'+esc(val)+'</div></div>';
      }).join('')+'</div>');
    }
  }
  if(Array.isArray(data.movers)){
    if(!data.movers.length){
      parts.push('<div style="margin-top:12px;padding:12px;border-radius:10px;background:#121726;border:1px solid #242d46;font-size:13px;color:#93a8cf">No score deltas recorded yet — first-time scans produce no synthetic mover events.</div>');
    }else{
      parts.push('<div style="margin-top:12px;display:flex;flex-direction:column;gap:8px">'+data.movers.slice(0,15).map(function(m){
        var d=Number(m&&m.delta)||0;
        var col=d<0?'#ff8a8a':(d>0?'#00ffa3':'#a8b3d1');
        var bg=d<0?'rgba(255,107,107,.12)':(d>0?'rgba(0,255,163,.12)':'rgba(148,163,184,.12)');
        var deltaTxt=(d>0?'+':'')+d+' pts';
        var scores=(m&&m.fromScore!=null&&m.toScore!=null)?(esc(m.fromScore)+' → '+esc(m.toScore)):'';
        var dt=m&&m.toScannedAt?esc(String(m.toScannedAt).slice(0,10)):'';
        var rep=safeHref(m&&m.reportUrl);
        var vs=safeHref(m&&m.vsZeusUrl);
        var links=[];
        if(rep)links.push('<a href="'+esc(rep)+'" data-allow-raw="1" style="color:#9ec5ff;font-size:12px;text-decoration:none">Audit →</a>');
        if(vs&&vs!==rep)links.push('<a href="'+esc(vs)+'" data-allow-raw="1" style="color:#00ffa3;font-size:12px;text-decoration:none">Compare →</a>');
        return '<div style="background:#121726;border:1px solid #242d46;border-radius:10px;padding:10px 12px;min-width:0">'
          +'<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">'
          +'<b style="color:#eef2ff;font-size:13.5px;overflow-wrap:anywhere">'+esc(m&&m.host||m&&m.label||'unknown')+'</b>'
          +'<span style="font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:999px;background:'+bg+';color:'+col+'">'+esc(deltaTxt)+'</span></div>'
          +(scores||dt?'<div style="font-size:12px;color:#8aa0b8;margin-top:4px">'+scores+(scores&&dt?' · ':'')+dt+'</div>':'')
          +(m&&m.headline?'<div style="font-size:12.5px;color:#cfd6ff;margin-top:5px;line-height:1.35;overflow-wrap:anywhere">'+esc(m.headline)+'</div>':'')
          +(links.length?'<div style="display:flex;gap:14px;margin-top:7px">'+links.join('')+'</div>':'')
          +'</div>';
      }).join('')+'</div>');
    }
    if(data.honesty)parts.push('<div style="margin-top:10px;font-size:11.5px;color:#8aa0b8;line-height:1.4">'+esc(data.honesty)+'</div>');
    return parts.join('');
  }
  if(data.body&&typeof data.body==='string'){
    var preview=esc(data.body.slice(0,1200));
    parts.push('<div style="margin:6px 0;font-size:12.5px;color:#93a8cf">Direct URL: <code>'+esc(location.origin+endpoint)+'</code></div>');
    parts.push('<pre style="margin:8px 0;max-height:220px;overflow:auto;font:12px/1.45 ui-monospace,monospace;color:#a7f3d0;white-space:pre-wrap">'+preview+'</pre>');
    return parts.join('');
  }
  var keys=Object.keys(data).slice(0,14);
  if(parts.length<3)parts.push('<div style="font-size:13px;color:#8aa0b8">Keys: '+keys.map(esc).join(', ')+(Object.keys(data).length>14?'…':'')+'</div>');
  return parts.join('');
}
async function open(endpoint,title){
  var d=ensure();d.style.display='flex';
  document.getElementById('zeusLiveInspectTitle').textContent=String(title||'Live inspect').slice(0,80);
  document.getElementById('zeusLiveInspectSummary').innerHTML='<p style="color:#8aa0b8">Loading…</p>';
  document.getElementById('zeusLiveInspectRaw').textContent='';
  try{
    var r;
    try{ r=await fetch(endpoint,{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}}); }
    catch(_){ r=await fetch(endpoint,{credentials:'same-origin',headers:{Accept:'application/json'}}); }
    var ct=String(r.headers.get('content-type')||'');
    var data; if(ct.indexOf('json')>=0) data=await r.json(); else { var t=await r.text(); try{data=JSON.parse(t);}catch(_){data={ok:r.ok,status:r.status,body:t.slice(0,4000)};} }
    document.getElementById('zeusLiveInspectSummary').innerHTML=summarize(data,endpoint);
    document.getElementById('zeusLiveInspectRaw').textContent=JSON.stringify(data,null,2);
  }catch(e){
    document.getElementById('zeusLiveInspectSummary').innerHTML='<p style="color:#ff6b6b">'+esc(e&&e.message||e)+'</p>';
  }
}
window.__zeusOpenLiveInspect=open;
window.__zeusCloseLiveInspect=close;
document.addEventListener('click',function(e){
  var a=e.target.closest('[data-live-inspect],a[href]');
  if(!a)return;
  if(a.hasAttribute('download')||a.getAttribute('data-allow-raw')==='1')return;
  var href=a.getAttribute('data-live-inspect')||a.getAttribute('href')||'';
  href=String(href).trim();
  if(!href||href.charAt(0)==='#'||/^https?:|^mailto:|^javascript:/i.test(href))return;
  try{ if(href.indexOf('/api-explorer')===0){ var u=new URL(href,location.origin); href=u.searchParams.get('endpoint')||href; } }catch(_){ }
  if(/^\\/api-explorer\\/?$/.test(href.split('?')[0])&&href.indexOf('endpoint=')<0)return;
  var isApi=/^(\\/api\\/|\\/\\.well-known\\/|\\/integrity\\.json|\\/openapi)/.test(href);
  var isInspect=a.hasAttribute('data-live-inspect');
  if(!isInspect&&!isApi)return;
  if(/\\.(svg|png|jpe?g|gif|webp|csv|zip|pdf)$/i.test(href))return;
  e.preventDefault();e.stopPropagation();
  (window.__zeusOpenLiveInspect||open)(href,a.getAttribute('data-live-title')||a.textContent||'Live inspect');
},true);
})();</script>`;
}

function btn(endpoint, label, attrs) {
  const a = attrs || {};
  const cls = a.className || 'btn';
  const style = a.style ? ` style="${String(a.style).replace(/"/g, '&quot;')}"` : '';
  const title = String(label || 'Inspect live').replace(/</g, '');
  return `<button type="button" class="${cls}" data-live-inspect="${endpoint}" data-live-title="${title.replace(/"/g, '')}"${style}>${title}</button>`;
}

module.exports = { scriptTag, btn };
