// @ts-nocheck
/* Ice Gladiator — finding places in messages (no DOM). Works in the browser and in Node tests. */
(function(root){
'use strict';
const US_LAT=[17,72],US_LON=[-180,-60];
const okLL=(la,lo)=>isFinite(la)&&isFinite(lo)&&la>=US_LAT[0]&&la<=US_LAT[1]&&lo>=US_LON[0]&&lo<=US_LON[1];
const r6=x=>Math.round(x*1e6)/1e6;
const STATES='AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' ');
const MON={jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,oct:10,nov:11,dec:12,янв:1,фев:2,мар:3,апр:4,мая:5,май:5,июн:6,июл:7,авг:8,сен:9,окт:10,ноя:11,дек:12};

/* every coordinate pair in a text, with the line it sits on (used as a name for lists like "Kingman – (35.21, -113.97)") */
function coords(text){
  const t=String(text||''),out=[],seen=new Set();
  function add(la,lo,idx){
    la=+la;lo=+lo;
    if(!okLL(la,lo)&&okLL(lo,la)){const x=la;la=lo;lo=x;}
    if(!okLL(la,lo))return;
    const k=r6(la).toFixed(4)+','+r6(lo).toFixed(4);if(seen.has(k))return;seen.add(k);
    const a=t.lastIndexOf('\n',idx)+1,b0=t.indexOf('\n',idx),b=b0<0?t.length:b0;
    out.push({lat:r6(la),lon:r6(lo),line:t.slice(a,b),at:idx});
  }
  let m;
  const pats=[
    /[?&](?:q|query|ll|sll|daddr|saddr|destination|center|coordinate)=(-?\d{1,3}\.\d+)(?:,|%2C)\s*(-?\d{1,3}\.\d+)/gi,
    /@(-?\d{1,3}\.\d{3,}),(-?\d{1,3}\.\d{3,})/g,
    /!3d(-?\d{1,3}\.\d+)!4d(-?\d{1,3}\.\d+)/g,
    /lat(?:itude)?\s*[:=]?\s*(-?\d{1,3}\.\d{3,})[^\d-]{1,24}?lo?ng?(?:itude)?\s*[:=]?\s*(-?\d{1,3}\.\d{3,})/gi,
    /(-?\d{1,3}\.\d{3,})\s*°?\s*[,;]?\s+(-?\d{1,3}\.\d{3,})/g,
    /(-?\d{1,3}\.\d{2,})\s*°?\s*,\s*(-?\d{1,3}\.\d{2,})/g
  ];
  for(const re of pats){re.lastIndex=0;while((m=re.exec(t)))add(m[1],m[2],m.index);}
  /* 41.29 N, 81.67 W */
  const nw=/(\d{1,2}\.\d{2,})\s*°?\s*([NS])[,\s]+(\d{1,3}\.\d{2,})\s*°?\s*([EW])/gi;
  while((m=nw.exec(t)))add((m[2].toUpperCase()==='S'?-1:1)*m[1],(m[4].toUpperCase()==='W'?-1:1)*m[3],m.index);
  out.sort((a,b)=>a.at-b.at);
  return out;
}

/* street address "7754 E 20, Loraine, TX 79532", else "City, ST 12345", else "City, ST" */
function address(text){
  const t=String(text||'').replace(/\r/g,'');
  const st='(?:'+STATES.join('|')+')';
  let m=t.match(new RegExp('\\b(\\d{1,6}\\s+[A-Za-z0-9 .\'#/&-]{2,60}?,\\s*[A-Za-z .\'-]{2,40},\\s*'+st+'\\.?\\s*(\\d{5})?)\\b'));
  if(m){const sm=m[1].match(new RegExp(',\\s*('+st+')\\.?\\s*(\\d{5})?\\s*$'));return{q:m[1].trim(),kind:'street',zip:m[2]||'',st:sm?sm[1]:''};}
  m=t.match(new RegExp('\\b([A-Z][A-Za-z .\'-]{1,40}),\\s*('+st+')\\s+(\\d{5})\\b'));
  if(m)return{q:m[1].trim()+', '+m[2]+' '+m[3],kind:'zip',zip:m[3],city:m[1].trim(),st:m[2]};
  const re=new RegExp('\\b([A-Z][A-Za-z.\'-]+(?: [A-Z][A-Za-z.\'-]+){0,3}),\\s*('+st+')\\b','g');
  while((m=re.exec(t))){const c=m[1].trim();if(c.length>=3&&!STATES.includes(c.toUpperCase()))return{q:c+', '+m[2],kind:'city',city:c,st:m[2]};}
  return null;
}

/* a short name: the first line that is not a link, a hashtag, a channel handle or just coordinates */
function title(text,fallback){
  const pm=String(text||'').match(/\/maps\/place\/([^/@?]+)/);
  if(pm){try{const n=decodeURIComponent(pm[1].replace(/\+/g,' ')).trim();if(n&&!/^-?\d/.test(n))fallback=n.slice(0,90);}catch(e){}}
  const lines=String(text||'').split(/\n+/).map(s=>s.replace(/https?:\/\/\S+/g,'').replace(/[#@][\w\u0400-\u04FF_]+/g,'').replace(/lat(?:itude)?\s*[:=]?\s*-?\d+\.\d+[^\d-]{1,24}?lo?ng?(?:itude)?\s*[:=]?\s*-?\d+\.\d+/gi,'').replace(/📍|🔔|📌|💥/g,'').replace(/\(?-?\d{1,3}\.\d{2,}\s*[,;]?\s*-?\d{1,3}\.\d{2,}\)?/g,'').replace(/\s+/g,' ').trim());
  for(const l of lines){if(l.replace(/[^A-Za-zА-Яа-яЁё0-9]/g,'').length>=3&&!/^(location|forwarded from|in reply to)/i.test(l))return l.slice(0,90);}
  return fallback||'Отметка';
}
function lineName(line){
  return String(line||'').replace(/https?:\/\/\S+/g,'').replace(/lat(?:itude)?\s*[:=]?\s*-?\d+\.\d+[^\d-]{1,24}?lo?ng?(?:itude)?\s*[:=]?\s*-?\d+\.\d+/gi,'').replace(/^location\b/i,'').replace(/\(?-?\d{1,3}\.\d{2,}\s*[,;]?\s*-?\d{1,3}\.\d{2,}\)?/g,'').replace(/^[\s•\-–—:📍]+|[\s•\-–—:(]+$/g,'').replace(/\s+/g,' ').trim().slice(0,90);
}
function stateOf(text){
  const m=String(text||'').match(new RegExp('(?:,\\s*|\\b)('+STATES.join('|')+')\\b(?:\\s+\\d{5})?'));
  return m?m[1]:'';
}
function guessKind(text){return /\bLPR\b|камер[аы]|license plate|deep audit|глубок/i.test(String(text||''))?'check':'ice';}
function shortHash(s){let h=2166136261;s=String(s);for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);}

/* what one message gives: places with coordinates, or an address to look up, or nothing */
function fromMessage(msg){
  const text=String(msg.text||''),links=(msg.links||[]).join('\n'),all=text+'\n'+links;
  const cs=coords(all);
  const base={text:text.trim(),date:msg.date||null,key:msg.key||null,kind:guessKind(text)};
  if(cs.length>1){
    return {places:cs.map((c,i)=>Object.assign({},base,{lat:c.lat,lon:c.lon,ax:0,title:lineName(c.line)||title(text),state:stateOf(c.line)||stateOf(text),key:base.key?base.key+':'+i:null})),addr:null};
  }
  if(cs.length===1){const c=cs[0];return {places:[Object.assign({},base,{lat:c.lat,lon:c.lon,ax:0,title:title(text,lineName(c.line)),state:stateOf(text)})],addr:null};}
  const a=address(text);
  if(a)return {places:[],addr:Object.assign({},base,{title:title(text,a.q),state:a.st||stateOf(a.q),addr:a})};
  return {places:[],addr:null};
}

/* "14 May 2026, 07:49:46" / "14.05.2026 07:49:46 UTC-07:00" / "2026-05-14T07:49:46" -> Date (device local time) */
function parseDate(s){
  s=String(s||'').trim();if(!s)return null;
  let m=s.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/);
  if(m)return new Date(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0));
  m=s.match(/(\d{1,2})[.\s/-]([A-Za-zА-Яа-я]{3,}|\d{1,2})[.\s/,-]+(\d{4})[,\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if(m){const mo=/^\d+$/.test(m[2])?+m[2]:MON[m[2].slice(0,3).toLowerCase()];if(mo)return new Date(+m[3],mo-1,+m[1],+m[4],+m[5],+(m[6]||0));}
  const d=new Date(s);return isNaN(d)?null:d;
}

/* Telegram Desktop / macOS export: messages.html (needs a DOMParser) */
function tgHtml(html,DP){
  const doc=new DP().parseFromString(String(html),'text/html');
  doc.querySelectorAll('br').forEach(br=>br.replaceWith('\n'));
  doc.querySelectorAll('blockquote,p,div.text>div').forEach(n=>n.append('\n'));
  const chat=((doc.querySelector('.page_header .name, .page_header .text')||{}).textContent||'').trim();
  const out=[];
  doc.querySelectorAll('div.message').forEach(el=>{
    if(el.classList.contains('service'))return;
    const id=(el.id||'').replace(/^message/,'');if(!id)return;
    const de=el.querySelector('.date[title]');
    const body=el.querySelector('.body')||el;
    const txt=[...body.querySelectorAll(':scope > .text, :scope > .forwarded > .text, .forwarded .text, .media_wrap .text, .reply_to ~ .text')].map(n=>n.textContent).join('\n')||((body.querySelector('.text')||{}).textContent||'');
    const loc=[...body.querySelectorAll('.media_location .status, .media_location .description, .media_location .title, .location')].map(n=>n.textContent).join(' ');
    const links=[...body.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).filter(h=>/^https?:/i.test(h));
    const media=!!body.querySelector('.media_wrap, .photo_wrap, .video_file_wrap');
    out.push({id,date:de?parseDate(de.getAttribute('title')):null,text:(txt+'\n'+loc).trim(),links,media});
  });
  return {chat,messages:out};
}
/* Telegram Desktop export: result.json */
function tgJson(data){
  const d=typeof data==='string'?JSON.parse(data):data;
  const chat=String(d.name||'');
  const msgs=(d.messages||[]).filter(m=>m&&m.type==='message').map(m=>{
    const parts=Array.isArray(m.text)?m.text:[m.text||''];
    const text=parts.map(p=>typeof p==='string'?p:(p&&p.text)||'').join('');
    const links=parts.filter(p=>p&&typeof p==='object'&&(p.href||/^https?:/.test(p.text||''))).map(p=>p.href||p.text);
    if(m.location_information)links.push('https://maps.google.com/?q='+m.location_information.latitude+','+m.location_information.longitude);
    return {id:String(m.id),date:m.date?parseDate(m.date):(m.date_unixtime?new Date(m.date_unixtime*1000):null),text,links,media:!!(m.photo||m.media_type||m.file)};
  });
  return {chat,messages:msgs};
}
function chatKey(chat,id){return /ice\s*locations/i.test(chat||'')?'tg:'+id:'tg:'+shortHash(chat||'chat')+':'+id;}

const api={coords,address,title,lineName,stateOf,guessKind,fromMessage,parseDate,tgHtml,tgJson,chatKey,shortHash,okLL};
root.IGParse=api;
})(globalThis);


export default globalThis.IGParse;
