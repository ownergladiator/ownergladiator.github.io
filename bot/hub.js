// @ts-nocheck
/* Taken as is from the OwnerGladiator Hub page, so that the bot counts exactly like the app does.
   S is the app's state: use withState(state, fn) and only call synchronous code inside. */
var S={};var LANG='ru';function t(k){return k==='ld.new'?'Груз':k;}function todayISO(){return isoOf(new Date());}
export function withState(s,fn){var was=S;S=s;try{return fn();}finally{S=was;}}
var STATE_NAMES={AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming',DC:'District of Columbia'};
var NAME2ST={};
var CENTROID={AL:[32.8,-86.8],AK:[64.2,-152.5],AZ:[34.3,-111.7],AR:[34.9,-92.4],CA:[37.2,-119.5],CO:[39.0,-105.5],CT:[41.6,-72.7],DE:[39.0,-75.5],FL:[28.6,-82.4],GA:[32.7,-83.4],HI:[20.8,-156.3],ID:[44.4,-114.6],IL:[40.0,-89.2],IN:[39.9,-86.3],IA:[42.1,-93.5],KS:[38.5,-98.4],KY:[37.5,-85.3],LA:[31.1,-92.0],ME:[45.3,-69.2],MD:[39.0,-76.8],MA:[42.3,-71.8],MI:[44.3,-85.4],MN:[46.3,-94.3],MS:[32.7,-89.7],MO:[38.4,-92.5],MT:[47.0,-109.6],NE:[41.5,-99.8],NV:[39.3,-116.6],NH:[43.7,-71.6],NJ:[40.1,-74.7],NM:[34.4,-106.1],NY:[42.9,-75.5],NC:[35.5,-79.4],ND:[47.4,-100.5],OH:[40.3,-82.8],OK:[35.6,-97.5],OR:[43.9,-120.6],PA:[40.9,-77.8],RI:[41.7,-71.5],SC:[33.9,-80.9],SD:[44.4,-100.2],TN:[35.9,-86.4],TX:[31.5,-99.3],UT:[39.3,-111.7],VT:[44.0,-72.7],VA:[37.5,-78.8],WA:[47.4,-120.5],WV:[38.6,-80.6],WI:[44.6,-89.9],WY:[43.0,-107.5],DC:[38.9,-77.0]};
function num(v){var n=parseFloat(String(v==null?'':v).replace(',','.'));return isNaN(n)?0:n;}
function isoOf(d){var m=d.getMonth()+1,dd=d.getDate();return d.getFullYear()+'-'+(m<10?'0':'')+m+'-'+(dd<10?'0':'')+dd;}
function addDaysISO(iso,n){var d=new Date(iso+'T00:00:00');d.setDate(d.getDate()+n);return isoOf(d);}
function isISO(s){return/^\d{4}-\d{2}-\d{2}$/.test(String(s||''));}
function daysBetween(a,b){return Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/864e5);}
function stateCodes(text){var u=String(text||'').toUpperCase();var m=u.match(/\b[A-Z]{2}\b/g)||[];return m.filter(function(x){return STATE_NAMES[x];});}
function loadDays(l){if(!l.pickup||!l.delivery)return 0;var a=new Date(l.pickup+'T00:00:00'),b=new Date(l.delivery+'T00:00:00');if(isNaN(a)||isNaN(b)||b<a)return 0;return Math.round((b-a)/864e5)+1;}
function isHandover(a,b){if(!isISO(a)||!isISO(b))return false;var n=daysBetween(a,b);return n>=7&&n%7===0;}
function daysUnion(loads,wa,wb){var set={};(loads||[]).forEach(function(l){if(!l.pickup||!l.delivery)return;var a=new Date(l.pickup+'T00:00:00'),b=new Date(l.delivery+'T00:00:00');if(isNaN(a)||isNaN(b)||b<a)return;var n=0;while(a<=b&&n<62){set[isoOf(a)]=1;a.setDate(a.getDate()+1);n++;}});
 var ks=Object.keys(set).sort(),n=ks.length;if(n<2)return n;var f=ks[0],l=ks[n-1];
 if(isHandover(f,l)||(l===wb&&isHandover(wa,wb)))n--;return n;}
function weekDays(w){var L=w&&w.loads;if(L&&L.some&&L.some(function(l){return l&&l.pickup&&l.delivery;}))return daysUnion(L,String(w.startDate||''),String(w.endDate||w.weekEndDate||''));return num(w&&w.totalDays);}
function spanDays(a,b){var n=daysBetween(a,b)+1;return isHandover(a,b)?n-1:n;}
function monthOf(w){var e=w.endDate||w.weekEndDate||'';if(/^\d{4}-\d{2}/.test(e))return e.slice(0,7);var s=w.startDate||'';if(/^\d{4}-\d{2}-\d{2}/.test(s)){var d=new Date(s+'T00:00:00');var dow=d.getDay()||7;d.setDate(d.getDate()+(4-dow));return isoOf(d).slice(0,7);}return w.monthYear||todayISO().slice(0,7);}
function isMaintItem(name,type){var n=String(name||'').toLowerCase();return type==='cpm'||type==='dlr_mile'||/(^|[^а-яa-z])то([^а-яa-z]|$)/i.test(n)||/maint|ремонт|oil|масл|аморт|reserve|резерв|tire|шин/.test(n);}
function hav(a,b){var R=3958.8,r=Math.PI/180,dLa=(b.lat-a.lat)*r,dLo=(b.lon-a.lon)*r;var x=Math.sin(dLa/2)*Math.sin(dLa/2)+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin(dLo/2)*Math.sin(dLo/2);return 2*R*Math.asin(Math.sqrt(x));}
function ptList(l){return l&&Array.isArray(l.partials)?l.partials:[];}
function ptSum(l){var o={n:0,pay:0,mi:0,unp:0,unpN:0};ptList(l).forEach(function(q){var pay=num(q.pay),mi=num(q.miles);if(pay>0||mi>0||String(q.fromText||'').trim()||String(q.toText||'').trim())o.n++;o.pay+=pay;o.mi+=mi;if(q.unpaid&&pay>0){o.unp+=pay;o.unpN++;}});return o;}
function ptOut(q){return{fromText:q.fromText||'',toText:q.toText||'',fromGeo:q.fromGeo||null,toGeo:q.toGeo||null,miles:num(q.miles),pay:num(q.pay),broker:q.broker||'',loadNo:q.loadNo||'',unpaid:!!q.unpaid,mAuto:!!q.mAuto};}
function ptRoute(q){return[String(q.fromText||'').trim(),String(q.toText||'').trim()].filter(Boolean).join(' → ');}
function tripGross(l){return num(l.gross)+ptSum(l).pay;}
function tripLoaded(l){return num(l.miles)+ptSum(l).mi;}
function loadSide(l,side){var p=routeParts(l.route),v=side==='from'?(l.fromText||p[0]):(l.toText||p[1]);return String(v||'').trim();}
function routeParts(r){
 r=String(r||'').trim();if(!r)return['',''];
 var m=r.split(/\s*(?:->|→|=>|—|–|\s-\s|\bto\b)\s*/i).filter(Boolean);
 if(m.length>=2)return[m[0].trim(),m[m.length-1].trim()];
 var s=r.match(/^([A-Za-z]{2})\s*-\s*([A-Za-z]{2})$/);
 if(s)return[s[1].toUpperCase(),s[2].toUpperCase()];
 return[r,''];
}
function stFrom(x){var u=String(x||'').toUpperCase().replace(/\./g,'').trim();if(STATE_NAMES[u])return u;return NAME2ST[String(x||'').toLowerCase().trim()]||'';}
function parseCityState(raw){
 var s=raw.replace(/\s+/g,' ').trim(),st='',city='';
 var parts=s.split(',').map(function(x){return x.trim();}).filter(Boolean);
 if(parts.length>=2){st=stFrom(parts[parts.length-1].replace(/\s*\d{5}(-\d{4})?$/,''));city=st?parts.slice(0,-1).join(' '):parts[0];}
 else{
  var p=parts[0]||'';
  if(stFrom(p)){st=stFrom(p);}
  else{
   var tk=p.split(' ');
   if(tk.length>=3){var two=tk.slice(-2).join(' ');if(NAME2ST[two.toLowerCase()]){st=NAME2ST[two.toLowerCase()];city=tk.slice(0,-2).join(' ');}}
   if(!st&&tk.length>=2){var one=stFrom(tk[tk.length-1]);if(one){st=one;city=tk.slice(0,-1).join(' ');}}
   if(!st)city=p;
  }
 }
 return{city:city,st:st};
}
function brkSplit(o){
 var b=String(o.broker||'').trim(),n=String(o.loadNo||'').trim(),m;
 if(!n&&b){
  if((m=b.match(/^(.*?)\s*[\/|#]\s*#?\s*([A-Za-z0-9][A-Za-z0-9\-. ]*)$/))&&/\d{3}/.test(m[2])){b=m[1].trim();n=m[2].trim();}
  else if((m=b.match(/^(.*?[^\d\s])\s+#?(\d[\d\-]{4,})$/))){b=m[1].trim();n=m[2];}
  else if(/^#?\d[\d\-]{4,}$/.test(b)){n=b.replace('#','');b='';}
 }
 o.broker=b;o.loadNo=n;return o;
}
function brokerName(s){return String(s||'').replace(/\([^)]*\)/g,' ').replace(/\s*[\/|#].*$/,'').replace(/\s+[-–]?\s*\d{4,}\s*$/,'').replace(/[\s,]+(inc|llc|ltd|corp|co)\.?\s*$/i,'').replace(/\s+/g,' ').replace(/[\s,.\-]+$/,'').trim();}
function brokerKey(s){return brokerName(s).toLowerCase().replace(/[^a-z0-9а-яё]+/g,'');}
function noKey(s){return String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/^0+/,'');}
function loadLabel(l){return[String(l.fromText||'').trim(),String(l.toText||'').trim()].filter(Boolean).join(' → ')||String(l.route||'').replace(/\s*->\s*/g,' → ').trim()||t('ld.new');}
function isBlankLoad(l){return!String(l.fromText||'').trim()&&!String(l.toText||'').trim()&&!String(l.route||'').trim()&&!num(l.gross)&&!num(l.miles)&&!ptSum(l).n;}
function recCity(s){var x=String(s||'').replace(/\b([A-Z])\s([A-Z])\s*$/,'$1$2'),st=stateCodes(x).pop()||'',c=x.toLowerCase().replace(/,?\s*[a-z]{2}\s*(\d{5})?\s*$/,'').replace(/\bst\.?\s/g,'saint ').replace(/\bft\.?\s/g,'fort ').replace(/\bmt\.?\s/g,'mount ').replace(/[^a-z]/g,'');if(!st)st=stFrom(x);return{c:c,s:st};}
function recScore(a,h){
 var no=!!(a.nk&&h.nk&&(a.nk===h.nk||(Math.min(a.nk.length,h.nk.length)>=5&&(a.nk.indexOf(h.nk)>=0||h.nk.indexOf(a.nk)>=0)))),dd=a.date&&h.date?Math.abs(daysBetween(a.date,h.date)):9;
 if(no)return dd<=30?200-dd:0;if(dd>6)return 0;
 var p=function(x,y){return x.c&&x.c===y.c&&x.s===y.s?30:x.s&&x.s===y.s?8:0;},d=Math.abs(a.g-h.g);
 return p(a.f,h.f)+p(a.t,h.t)+(d<=0.5?30:d<=Math.max(a.g,h.g)*.12?12:0)+(dd<=1?15:dd<=3?8:0);
}
function recBuild(sts,weeks){
 var H=[],A=[],out=[];
 weeks.forEach(function(w,wi){(w.loads||[]).forEach(function(l){
  var add=function(x,pay,q){var o=brkSplit({broker:x.broker,loadNo:x.loadNo}),g=num(pay);if(!(g>0))return;var fr=q?x.fromText:loadSide(l,'from'),to=q?x.toText:loadSide(l,'to');H.push({w:w,wi:wi,g:g,nk:noKey(o.loadNo),no:o.loadNo,f:recCity(fr),t:recCity(to),r:[fr,to].filter(Boolean).join(' → ')||'#'+(o.loadNo||'?'),date:l.delivery||l.pickup||'',unp:!!x.unpaid,x:x});};
  add(l,l.gross);ptList(l).forEach(function(q){add(q,q.pay,true);});});});
 sts.forEach(function(s,si){(s.loads||[]).forEach(function(l){var g=num(l.gross);if(!(g>0))return;A.push({si:si,g:g,nk:noKey(l.no),no:l.no||'',f:recCity(l.pu),t:recCity(l.del),r:[l.pu,l.del].filter(Boolean).map(function(x){return String(x).replace(/,\s*/,', ').replace(/([A-Z])\s([A-Z])$/,'$1$2');}).join(' → '),date:l.date||''});});});
 var P=[];A.forEach(function(a){H.forEach(function(h){var s=recScore(a,h);if(s>=45)P.push({a:a,h:h,s:s});});});
 P.sort(function(x,y){return y.s-x.s;});P.forEach(function(p){if(p.a.h||p.h.a)return;p.a.h=p.h;p.h.a=p.a;});
 /* two or three lines on one side written as one on the other (a load and its partial, two short loads kept as one) */
 var groups=function(ones,many,mk){ones.forEach(function(o){if(mk.done(o))return;var c=many.filter(function(x){return!mk.done(x)&&mk.near(o,x);}).slice(0,8),hit=null;
  for(var i=0;i<c.length&&!hit;i++)for(var j=i+1;j<c.length&&!hit;j++){if(Math.abs(c[i].g+c[j].g-o.g)<1)hit=[c[i],c[j]];for(var k=j+1;k<c.length&&!hit;k++)if(Math.abs(c[i].g+c[j].g+c[k].g-o.g)<1)hit=[c[i],c[j],c[k]];}
  if(hit)mk.join(o,hit);});};
 var near=function(x,y){return!!x.date&&!!y.date&&Math.abs(daysBetween(x.date,y.date))<=4;};
 groups(H,A,{done:function(x){return!!(x.a||x.h);},near:function(h,a){return near(h,a);},join:function(h,L){h.a=L[0];L.forEach(function(a){a.h=h;a.same=1;});}});
 groups(A,H,{done:function(x){return!!(x.a||x.h);},near:function(a,h){return near(a,h);},join:function(a,L){a.h=L[0];a.same=1;L.forEach(function(h){h.a=a;});}});
 var minS='',maxE='';sts.forEach(function(s){if(s.ps&&(!minS||s.ps<minS))minS=s.ps;if(s.pe>maxE)maxE=s.pe;});
 var wait=H.filter(function(h){return!h.a&&h.date>maxE;}),R={under:0,wait:{n:wait.length,g:wait.reduce(function(x,h){return x+h.g;},0)}};
 sts.forEach(function(s,si){
  var mine=A.filter(function(a){return a.si===si;}),q=[],ok=0,cnt={},best=null,paid=[];
  mine.forEach(function(a){if(!a.h){q.push({k:'x|'+a.nk+'|'+a.g,t:'extra',r:a.r,a:a.g});return;}
   cnt[a.h.wi]=(cnt[a.h.wi]||0)+1;if(best==null||cnt[a.h.wi]>cnt[best])best=a.h.wi;var d=a.same?0:a.g-a.h.g;if(d>=-0.5&&a.h.unp&&paid.indexOf(a.h)<0)paid.push(a.h);
   if(Math.abs(d)<=0.5)ok++;else q.push({k:'d|'+a.nk+'|'+a.g+'|'+a.h.g,t:'less',r:a.h.r,a:a.g,b:a.h.g,d:d});});
  var miss=H.filter(function(h){return!h.a&&s.ps&&s.pe&&h.date>=s.ps&&h.date<=s.pe&&!h.used;});
  miss.forEach(function(h){h.used=true;q.push({k:'m|'+h.r+'|'+h.g+'|'+h.date,t:'miss',r:h.r,a:h.g,d:-h.g,w:h.w});});
  var W=best!=null?weeks[best]:null,ded=[];
  if(W){
   var sc={},hc={},cat=function(m,k,v,n){if(!m[k])m[k]={v:0,n:[]};m[k].v+=v;if(n&&m[k].n.indexOf(n)<0)m[k].n.push(n);};
   (s.ded||[]).forEach(function(e){var k=e.key==='pct'?'comm':e.key==='ins'?'ins':e.key==='eld'?'eld':e.key==='fuel'?'fuel':e.key==='lease'?'truck':e.key==='maint'?'maint':smCat(String(e.type||'')+' '+String(e.desc||''),'fixed');cat(sc,k,num(e.total),e.type||e.desc);});
   (W.expensesList||[]).forEach(function(e){cat(hc,smCat(e.name,e.type),num(e.calculatedSum));});if(W.userRole!=='driver')cat(hc,'fuel',num(W.fuelCost));
   Object.keys(sc).forEach(function(k){var a=sc[k].v,b=(hc[k]&&hc[k].v)||0;if(k==='maint'&&b>=a)return;var tol=k==='fuel'?Math.max(2,a*.005):1;ded.push({c:k,a:a,b:b,n:sc[k].n});if(Math.abs(a-b)>tol)q.push({k:'c|'+k+'|'+a.toFixed(2)+'|'+b.toFixed(2),t:'ded',c:k,a:a,b:b,n:sc[k].n,info:a<b});});
   var extra=(s.bill||[]).filter(function(b){return!/total\s*gross/i.test(String(b.nature||'')+' '+String(b.desc||''));});
   (W.incomeList||[]).forEach(function(b){var v=num(b.calculatedSum);if(!(v>0))return;var hit=extra.some(function(x){return Math.abs(num(x.total)-v)<1;})||mine.some(function(a){return!a.h&&Math.abs(a.g-v)<1;});if(!hit)q.push({k:'b|'+b.name+'|'+v,t:'bon',r:b.name,a:v,d:-v});});
  }
  out.push({id:s.id,ref:s.ref,ps:s.ps,pe:s.pe,date:s.date,n:mine.length,ok:ok,q:q,ded:ded,paid:paid,W:W,none:mine.length>0&&!mine.some(function(a){return a.h;})&&!miss.length});
 });
 R.list=out;return R;
}
function smCat(name,type){
 var n=String(name||'').toLowerCase();
 if(/fuel|diesel|топлив|дизел|солярк|\bdef\b/.test(n))return'fuel';
 if(/insur|страх/.test(n))return'ins';
 if(/rent|аренд|lease|лизинг|truck\s*(pay|note|loan)|плат[аеыу]\s+за\s+трак|плат[её]ж\s+за\s+(трак|прицеп)|кредит|(truck|trailer)[^,;]{0,25}\bpay(ment)?s?\b/.test(n))return'truck';
 if(/\beld\b|logbook|log\s*book|логбук|dash\s*cam|видеорег|pre-?pass|samsara|motive|keep\s*truckin|bestpass|phone|телефон|связь|tablet|планшет/.test(n))return'eld';
 if(/toll|платн|scale|весы|parking|парков|e-?z\s*pass|i-?pass/.test(n))return'road';
 if(/комисс|commission|dispatch|диспетч|factoring|факторинг/.test(n)||type==='percent')return'comm';
 if(isMaintItem(name,type)||/repair|ремонт|service|сервис|wash|мойк/.test(n))return'maint';
 return'other';
}
var ONT=[[-82.25,42.92],[-82.3,42.5],[-82.75,42.27],[-82.5,42.08],[-81.6,42.55],[-80.6,42.75],[-79.9,42.95],[-79.35,43.05],[-79.3,43.17],[-79.75,43.32],[-79.4,43.62],[-78.8,43.88],[-78.3,44],[-77.4,44.15],[-76.6,44.32],[-76.6,44.7],[-78.5,44.7],[-80,44.6],[-81.3,44.3],[-81.65,43.35]];
var ERIE={lat:42.087,lon:-80.08};
function inPoly(x,y,P){var ins=false;for(var i=0,j=P.length-1;i<P.length;j=i++){var xi=P[i][0],yi=P[i][1],xj=P[j][0],yj=P[j][1];if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))ins=!ins;}return ins;}
function viaCanada(line){var n=0;for(var i=0;i<line.length;i++){if(inPoly(line[i][0],line[i][1],ONT)&&++n>=2)return true;}return false;}
function polyDec(s){s=s||'';var o=[],i=0,la=0,lo=0,n=s.length;while(i<n){var b,sh=0,r=0;do{b=s.charCodeAt(i++)-63;r|=(b&31)<<sh;sh+=5;}while(b>=32&&i<n);la+=(r&1)?~(r>>1):(r>>1);sh=0;r=0;do{b=s.charCodeAt(i++)-63;r|=(b&31)<<sh;sh+=5;}while(b>=32&&i<n);lo+=(r&1)?~(r>>1):(r>>1);o.push([lo/1e5,la/1e5]);}return o;}
function osrmUrl(list){return'https://router.project-osrm.org/route/v1/driving/'+list.map(function(g){return(+g.lon).toFixed(5)+','+(+g.lat).toFixed(5);}).join(';')+'?overview=simplified&geometries=polyline';}
function calc(){
 var isD=S.role==='driver',split=S.milesMode==='split';
 var loaded=0,dh=0,gross=0,first='',last='',unpaid=0,unpaidN=0;
 var pPay=0,pMi=0,pN=0;
 S.loads.forEach(function(l){var ps=ptSum(l),g0=num(l.gross),m=num(l.miles)+ps.mi,d=split?num(l.deadhead):0,g=g0+ps.pay;loaded+=m;dh+=d;gross+=g;pPay+=ps.pay;pMi+=ps.mi;pN+=ps.n;if(l.pickup&&(!first||l.pickup<first))first=l.pickup;if(l.delivery&&(!last||l.delivery>last))last=l.delivery;if(l.unpaid&&g0>0){unpaid+=g0;unpaidN++;}unpaid+=ps.unp;unpaidN+=ps.unpN;});
 var miles=loaded+dh;
 var dGal=0,dUsd=0,defUsd=0,fStates={};
 S.fuel.forEach(function(f){var g=num(f.dieselGal),c=num(f.dieselCost);dGal+=g;dUsd+=c;defUsd+=num(f.defCost);if(g>0||c>0){var sc=stateCodes(f.loc);var k=sc.length?sc[sc.length-1]:'OTHER';if(!fStates[k])fStates[k]={gal:0,cost:0};fStates[k].gal+=g;fStates[k].cost+=c;}});
 var fuelCost=0;
 if(!isD){if(S.fuelMode==='mpg')fuelCost=miles/Math.max(0.1,num(S.mpg)||9)*num(S.diesel);else fuelCost=dUsd+defUsd;}
 var fixed=0,pct=0,cpmS=0,maintAdd=0,list=[];
 S.exps.forEach(function(e){var v=num(e.val),sub=0;
  if(e.type==='fixed'){sub=v;fixed+=sub;}else if(e.type==='percent'){sub=gross*v/100;pct+=sub;}else if(e.type==='cpm'){sub=miles*v/100;cpmS+=sub;}else if(e.type==='dlr_mile'){sub=miles*v;cpmS+=sub;}
  e._sum=sub;if(!isD&&isMaintItem(e.name,e.type))maintAdd+=sub;
  if(sub>0)list.push({name:e.name,type:e.type,val:v,calculatedSum:sub});});
 var own=fixed+pct+cpmS;
 /* bonuses and extra income (detention, layover, safety bonus…): the same calculation types as expenses, added to net */
 var bonus=0,incList=[];
 S.incs.forEach(function(e){var v=num(e.val),sub=0;
  if(e.type==='fixed')sub=v;else if(e.type==='percent')sub=gross*v/100;else if(e.type==='cpm')sub=miles*v/100;else if(e.type==='dlr_mile')sub=miles*v;
  if(!(sub>0))sub=0;e._sum=sub;if(sub>0){bonus+=sub;incList.push({name:e.name,type:e.type,val:v,calculatedSum:sub});}});
 var drvPct=num(S.driverPct)||30,drvPay=gross*drvPct/100;
 var totalExp=isD?own:fuelCost+own;
 var net=(isD?(drvPay-own):(gross-totalExp))+bonus,rev=gross+bonus;
 /* the week's own dates (picked in the Week tab) win; otherwise the first pickup / last delivery */
 var wa=isISO(S.wFrom)?S.wFrom:'',wb=isISO(S.wTo)?S.wTo:'',sd=wa||first||(wb?addDaysISO(wb,-6):''),ed=wb||last||(wa?addDaysISO(wa,6):'');
 return{weekLabel:S.label||'Week',tripName:tripNorm(S.trip),startDate:sd,endDate:ed,datesManual:!!(wa||wb),loadsFrom:first,loadsTo:last,partialPay:pPay,partialMiles:pMi,partialCount:pN,monthYear:monthOf({endDate:ed,startDate:sd}),userRole:S.role,driverPct:drvPct,driverGrossPay:drvPay,
  milesMode:S.milesMode,milesCalc:S.milesCalc,fuelMode:S.fuelMode,loadedMiles:loaded,deadheadMiles:dh,totalMiles:miles,totalGross:gross,totalExpenses:totalExp,netProfit:net,totalDays:daysUnion(S.loads,sd,ed),
  netRpm:miles>0?net/miles:0,margin:rev>0?net/rev*100:0,cpm:miles>0?totalExp/miles:0,avgRpm:miles>0?gross/miles:0,loadedRpm:loaded>0?gross/loaded:0,fuelCost:fuelCost,
  fuelLogs:S.fuel.map(fuelOut),
  fixedExpenses:fixed,percentExpenses:pct,cpmExpenses:cpmS,maintSaved:maintAdd,expensesList:list,bonusTotal:bonus,incomeList:incList,
  unpaidAmount:unpaid,unpaidCount:unpaidN,_dGal:dGal,_dUsd:dUsd,_fStates:fStates,_own:own};
}
function fuelOut(f){var o={loc:f.loc,dieselGal:num(f.dieselGal),dieselCost:num(f.dieselCost),defGal:num(f.defGal),defCost:num(f.defCost)};if(isISO(f.date))o.date=f.date;if(f.code)o.code=String(f.code);return o;}
function tripNorm(n){return String(n==null?'':n).replace(/\s+/g,' ').trim().slice(0,60);}
function tripKey(n){return tripNorm(n).toLowerCase();}
function isTonu(l){return/\btonu\b/i.test([l.route,l.fromText,l.toText].join(' '))||(tripLoaded(l)<=0&&tripGross(l)>0);}
function rateOf(a){var g=0,m=0;a.forEach(function(x){g+=x.g;m+=x.mi;});return m>0?g/m:0;}
function evHist(){
 var isD=S.role==='driver',L=[];
 var put=function(l){var g=tripGross(l),mi=tripLoaded(l)+num(l.deadhead);if(!(g>0&&mi>0)||isTonu(l))return;L.push({g:g,mi:mi,l:l,b:brkSplit({broker:l.broker,loadNo:l.loadNo}).broker,st:stateCodes(loadSide(l,'from')).pop()||'',geo:l.fromGeo,g0:num(l.gross),unp:l.unpaid?num(l.gross):0});};
 S.archive.forEach(function(w){if((w.userRole==='driver')!==isD||(S.ed&&w.db_id===S.ed.id))return;(w.loads||[]).forEach(put);});S.loads.forEach(put);return L;
}
function evMarket(geo,H){
 if(!geo)return null;var near=H.filter(function(x){return x.geo&&!x.geo.approx&&!geo.approx&&hav(x.geo,geo)<=150;}),st=geo.st||'';
 if(near.length>=2)return{n:near.length,r:rateOf(near),k:'near'};
 var s=H.filter(function(x){return x.st&&x.st===st;});if(s.length>=2)return{n:s.length,r:rateOf(s),k:'st',st:st};
 var one=near.length?near:s;return one.length?{n:1,r:rateOf(one),k:'one'}:{n:0,k:'none'};
}
function evBroker(name,H){
 var k=brokerKey(name);if(!k)return null;var a=H.filter(function(x){return brokerKey(x.b)===k;}),u=0;a.forEach(function(x){u+=x.unp;});
 return{name:brokerName(name),n:a.length,r:rateOf(a),unp:u};
}
function evStats(){
 var isD=S.role==='driver',G=0,E=0,P=0,N=0,M=0,n=0,X=0;
 S.archive.forEach(function(w){if((w.userRole==='driver')!==isD)return;var m=num(w.totalMiles);if(!(m>0))return;n++;M+=m;G+=num(w.totalGross);E+=num(w.totalExpenses);P+=num(w.percentExpenses);N+=num(w.netProfit)-num(w.bonusTotal);});
 if(!n)return null;
 S.extras.forEach(function(x){X+=num(x.amt);});
 if(isD||P<0)P=0;
 return{n:n,M:M,X:X,p:G>0?Math.min(.9,P/G):0,cpm:(E+X)/M,cpmNoPct:(E-P+X)/M,xpm:X/M,nrpm:(N-X)/M};
}
function evDayAvg(){var isD=S.role==='driver',N=0,D=0,X=0;S.archive.forEach(function(w){if((w.userRole==='driver')!==isD||!(num(w.totalMiles)>0))return;N+=num(w.netProfit)-num(w.bonusTotal);D+=weekDays(w);});S.extras.forEach(function(x){X+=num(x.amt);});return D>0?(N-X)/D:0;}
var DT_K=['pu','de'];
function isDT(s){return/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(s||''))&&!isNaN(new Date(s));}
function detOut(l){
 var d=l&&l.det;if(!d||typeof d!=='object')return null;var o={},any=false;
 ['free','rate'].forEach(function(k){if(d[k]!=null&&d[k]!==''&&num(d[k])>=0){o[k]=num(d[k]);any=true;}});
 DT_K.forEach(function(k){var s=d[k];if(!s)return;var q={};['ap','in','out'].forEach(function(f){if(isDT(s[f]))q[f]=s[f];});if(s.ref)q.ref=String(s.ref);if(Object.keys(q).length){o[k]=q;any=true;}});
 return any?o:null;
}
function detFree(l){var d=l.det;return d&&d.free!=null&&d.free!==''?num(d.free):S.detFree;}
function detRate(l){var d=l.det;return d&&d.rate!=null&&d.rate!==''?num(d.rate):S.detRate;}
function detCalc(l,k,now){
 var s=l&&l.det&&l.det[k];if(!s||!isDT(s.in))return null;
 var a=+new Date(s.in),ap=isDT(s.ap)?+new Date(s.ap):0,end=isDT(s.out)?+new Date(s.out):(now||Date.now());
 if(isDT(s.out)&&end<a)return{bad:true};
 var from=Math.max(a,ap)+detFree(l)*36e5,over=Math.max(0,end-from),h=Math.floor(over/9e5)/4;
 return{live:!isDT(s.out),on:Math.max(0,end-a),left:Math.max(0,from-end),from:from,h:h,amt:Math.round(h*detRate(l)*100)/100};
}
function usDT(ms){var d=new Date(ms),h=d.getHours();return(d.getMonth()+1)+'/'+d.getDate()+' '+((h%12)||12)+':'+String(d.getMinutes()).padStart(2,'0')+(h<12?' AM':' PM');}
function detMsg(l,k){
 var s=l.det[k],c=detCalc(l,k),place=k==='pu'?l.fromText:l.toText,at=(k==='pu'?'pickup':'delivery')+(String(place||'').trim()?' in '+String(place).trim():''),no=String(l.loadNo||'').trim();
 var H=function(x){return String(+x.toFixed(2))+(x===1?' hour':' hours');},L=['Hi, this is the driver on load'+(no?' #'+no:'')+(l.fromText&&l.toText?' ('+l.fromText+' to '+l.toText+')':'')+'.',''];
 L.push('Arrived at '+at+': '+usDT(+new Date(s.in)));if(isDT(s.ap))L.push('Appointment: '+usDT(+new Date(s.ap)));
 if(!c.live){L.push('Departed: '+usDT(+new Date(s.out)),'Free time: '+H(detFree(l)));
  if(c.h>0)L.push('Detention: '+H(c.h)+' x $'+detRate(l)+'/hour = $'+c.amt,'','Please confirm the detention and send an updated rate confirmation. Thank you.');
  else L.push('','Please note the in and out times for your records. Thank you.');}
 else if(c.left>0)L.push('','I am still waiting. Free time ends at '+usDT(c.from)+', after that detention starts at $'+detRate(l)+'/hour. Please let the facility know. Thank you.');
 else L.push('Free time ended: '+usDT(c.from),'','I am still waiting, and detention is running at $'+detRate(l)+'/hour. Please confirm. Thank you.');
 return L.join('\n');
}
export {STATE_NAMES,NAME2ST,CENTROID,num,isoOf,addDaysISO,isISO,daysBetween,stateCodes,loadDays,isHandover,daysUnion,weekDays,spanDays,monthOf,isMaintItem,hav,ptList,ptSum,ptOut,ptRoute,tripGross,tripLoaded,loadSide,routeParts,stFrom,parseCityState,brkSplit,brokerName,brokerKey,noKey,loadLabel,isBlankLoad,recCity,recScore,recBuild,smCat,ONT,ERIE,inPoly,viaCanada,polyDec,osrmUrl,calc,fuelOut,tripNorm,tripKey,isTonu,rateOf,evHist,evMarket,evBroker,evStats,evDayAvg,DT_K,isDT,detOut,detFree,detRate,detCalc,usDT,detMsg};
