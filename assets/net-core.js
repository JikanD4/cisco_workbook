/* Network Lab — réseau IPv4 et IPv6 simulé en mémoire. Aucun accès réseau. */
(() => {
'use strict';
const kinds={pc:'PC',linux:'Serveur Linux',switch:'Switch L2',l3:'Switch L3',router:'Routeur',firewall:'Pare-feu',hub:'Hub'};
const stems={pc:'PC',linux:'SRV',switch:'SW',l3:'MLS',router:'R',firewall:'FW',hub:'HUB'};
const range=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const sockets={
  pc:['Fa0'],linux:['eth0'],switch:[...range(24,i=>'Fa0/'+(i+1)),'Gi0/1','Gi0/2'],
  router:range(4,i=>'Gi0/'+i),firewall:range(6,i=>'eth'+i),hub:range(8,i=>'P'+(i+1))
};
sockets.l3=[...sockets.switch];
const switching=n=>n.type==='switch'||n.type==='l3';
const routesOn=n=>router(n)||(n.type==='l3'&&n.routing);
const host=n=>['pc','linux'].includes(n.type), router=n=>['router','firewall'].includes(n.type);
const ports=n=>sockets[n.type], clone=o=>JSON.parse(JSON.stringify(o));
const check=(v,m='Données du projet invalides.')=>{if(!v)throw Error(m)};
const ip=s=>typeof s==='string' && /^(\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split('.').every(x=>+x<256 && String(+x)===x);
const addr=s=>s.split('/')[0], bits=s=>+s.split('/')[1];
const cidr=s=>typeof s==='string'&&ip(addr(s))&&/\/(\d|[12]\d|3[0-2])$/.test(s)&&s.split('/').length===2;
const num=s=>addr(s).split('.').reduce((a,v)=>a*256+Number(v),0);
const dot=n=>[24,16,8,0].map(k=>(n>>>k)&255).join('.');
const mask=b=>dot(2**32-2**(32-b));
function prefix(v){
  v=String(v).replace(/^\//,'');
  if(/^\d{1,2}$/.test(v)&&+v<=32)return +v;
  for(let i=0;i<=32;i++)if(mask(i)===v)return i;
  throw Error('Masque invalide. Utilise /24 ou 255.255.255.0, par exemple.');
}
function address(v,m=24){
  v=v.trim(); if(!v)return '';
  let a=v.includes('/')?v:v+'/'+prefix(m);
  check(cidr(a)&&bits(a)>0,'Adresse IPv4 ou préfixe invalide.');return a;
}
const network=s=>dot(num(s)&num(mask(bits(s))))+'/'+bits(s);
const has=(net,x)=>net==='any'||(cidr(net)&&ip(x)&&network(x+'/'+bits(net))===network(net));
const idVlan=v=>/^\d{1,4}$/.test(v)&&+v>0&&+v<=4094;
function vlanList(s){
  if(!s||s==='all')return [];
  const out=new Set();
  for(let r of s.split(',')){
    let [a,b=a,...extra]=r.split('-');
    check(!extra.length&&idVlan(a)&&idVlan(b)&&+a<=+b,'VLAN attendu entre 1 et 4094.');
    for(let i=+a;i<=+b;i++)out.add(i);
  }
  return [...out].sort((a,b)=>a-b);
}
function portName(n,s){
  let key=s.toLowerCase().replace(/\s/g,'').replace(/^fastethernet/,'fa').replace(/^gigabitethernet/,'gi');
  return ports(n).find(p=>p.toLowerCase()===key)||(/^eth\d+$/.test(key)?ports(n)[+key.slice(3)]:null);
}
const port=()=>({ip:'',down:false,vlan:1,mode:'access',allowed:[],description:''});
function device(type,id,name,x,y){
  check(typeof type==='string'&&Object.hasOwn(kinds,type),'Type inconnu.');
  return {id,type,name,x,y,power:true,ip:'',gw:'',dns:'',ifaces:Object.fromEntries(sockets[type].map(p=>[p,port()])),
    ...(type==='l3'?{routing:false,svis:{}}:{}),
    vlans:{1:'default'},svi:1,sviDown:false,mirror:{src:'',dst:''},routes:[],policy:[],icmp:true,
    files:{},dirs:['/home/lab','/var/www/html','/etc','/tmp','/'],cwd:'/home/lab',packages:[],
    services:{dns:false,dhcp:false,http:false,ssh:false,...(['pc','linux'].includes(type)?{tftp:false}:{})},records:{},pool:{start:'',end:'',prefix:24,gw:'',dns:''},startup:null};
}
function snapshot(n){
  let {id,type,x,y,power,startup,cwd,...config}=n;return clone(config);
}
const cleanText=(s,max=80)=>String(s??'').replace(/[\x00-\x1f]/g,'').trim().slice(0,max);
const dict=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const pathOK=s=>s.startsWith('/')&&s.length<500&&!s.split('/').some(z=>z==='..'||z==='.')&&!/[\\\x00-\x1f]/.test(s);
function restore(raw,n,legacy,index,first=true){
  check(dict(raw));n.name=cleanText(raw.name||n.name,40)||n.id;
  for(const key of ['gw','dns','ip']){
    let v=raw[key]||'';check(!v||(key==='ip'?cidr(v):ip(v)),'Adresse de projet invalide.');n[key]=v;
  }
  n.power=raw.power!==false;n.icmp=raw.icmp!==false;
  for(const [k,v] of Object.entries(raw.vlans||{})){check(idVlan(k));n.vlans[k]=cleanText(v,32)}
  if(raw.svi!=null){check(idVlan(raw.svi));n.svi=+raw.svi}
  n.sviDown=!!raw.sviDown;
  if(n.type==='l3'){
    n.routing=raw.routing===true;
    check(dict(raw.svis||{}));
    for(let [v,e] of Object.entries(raw.svis||{})){
      check(idVlan(v)&&dict(e)&&(e.ip===''||cidr(e.ip)),'Interface VLAN invalide.');
      n.svis[+v]={ip:e.ip,down:!!e.down};
    }
  }
  for(const p of ports(n)){
    let k=legacy?index[p]:p;
    const c=(legacy?raw.portCfg?.[k]:raw.ifaces?.[p])||{};
    let v=(legacy?raw.ports?.[k]:c.ip)||'';
    check(dict(c)&&(!v||cidr(v))&&idVlan(c.vlan??1));
    let allowed=c.allowed??[];check(Array.isArray(allowed)&&allowed.length<=4094&&allowed.every(idVlan));
    n.ifaces[p]={ip:v,down:!!c.down,vlan:+(c.vlan??1),mode:c.mode==='trunk'?'trunk':n.type==='l3'&&c.mode==='routed'?'routed':'access',allowed:allowed.map(Number),description:cleanText(c.description)};
  }
  if(raw.mirror?.src||raw.mirror?.dst){
    for(let k of ['src','dst']){let p=raw.mirror[k]||'';check(!p||ports(n).includes(p));n.mirror[k]=p}
  }
  for(const r of raw.routes||[]){check(cidr(r.net)&&ip(r.via));n.routes.push({net:network(r.net),via:r.via})}
  for(const rule of raw.policy||[]){
    check(Array.isArray(rule));let [a,s,d,p='ICMP']=rule;
    check(['allow','deny'].includes(a)&&[s,d].every(x=>x==='any'||cidr(x))&&['ANY','ICMP','HTTP','HTTPS','DNS','SSH','TFTP','TCP','UDP'].includes(p.toUpperCase()));
    n.policy.push([a,s,d,p.toUpperCase()]);
  }
  for(let k of Object.keys(n.services))n.services[k]=!!raw.services?.[k];
  for(let [k,v] of Object.entries(raw.records||{})){check(ip(v)&&/^[\w.-]+$/.test(k));if(k!=='__proto__')n.records[k.toLowerCase()]=v}
  if(raw.pool){for(let k of ['start','end','gw','dns']){let v=raw.pool[k]||'';check(!v||ip(v));n.pool[k]=v}n.pool.prefix=prefix(raw.pool.prefix??24)}
  for(let [k,v] of Object.entries(raw.files||{})){check(pathOK(k)&&typeof v==='string');n.files[k]=v}
  if(Array.isArray(raw.dirs))n.dirs=[...new Set([...n.dirs,...raw.dirs.filter(s=>typeof s==='string'&&pathOK(s))])];
  if(n.dirs.includes(raw.cwd))n.cwd=raw.cwd;
  if(Array.isArray(raw.packages))n.packages=raw.packages.map(s=>cleanText(s));
  if(raw.v6!==undefined)n.v6=Net.validate6(n,raw.v6);
  if(raw.advanced!==undefined){n.advanced=raw.advanced;Net.validate(n)}
  if(first&&raw.startup)n.startup=snapshot(restore(raw.startup,device(n.type,n.id,n.name,n.x,n.y),legacy,index,false));
  return n;
}
function decode(data){
  check(dict(data)&&[1,2].includes(data.version)&&Array.isArray(data.nodes)&&Array.isArray(data.links),'Ouvre un projet JSON Network Lab (v1 ou v2).');
  check(data.nodes.length<=200&&data.links.length<=1600,'Limite de 200 équipements ou 1 600 liaisons.');
  let names=new Map(),legacy=data.version===1;
  let nodes=data.nodes.map(d=>{
    check(dict(d)&&typeof d.id==='string'&&/^[a-zA-Z0-9_-]{1,48}$/.test(d.id)&&!names.has(d.id)&&Number.isFinite(d.x)&&Number.isFinite(d.y));
    let n=device(d.type,d.id,'',Math.max(0,Math.min(1,d.x)),Math.max(0,Math.min(1,d.y)));
    names.set(d.id,{n,index:Object.create(null)});return n;
  });
  const links=data.links.map(l=>{
    check(legacy?Array.isArray(l)&&l.length===2:dict(l),'Câble invalide.');
    let {a,ap,b,bp}=legacy?{a:l[0],b:l[1]}:l;check(a!==b&&names.has(a)&&names.has(b),'Câble sans extrémité valide.');
    function assign(id,other,p){
      let {n,index}=names.get(id);
      if(legacy)p=ports(n).find(v=>!index[v]);
      check(ports(n).includes(p)&&!index[p],'Port occupé ou absent sur '+id+'.');
      index[p]=other;return p;
    }
    return {a,ap:assign(a,b,ap),b,bp:assign(b,a,bp),...(l.disabled===true?{disabled:true}:{})};
  });
  nodes.forEach((n,i)=>restore(data.nodes[i],n,legacy,names.get(n.id).index));
  return {version:2,name:cleanText(data.name)||'Mon réseau',nodes,links};
}
const blank=()=>({version:2,name:'Mon réseau',nodes:[],links:[]});
const broadcast='ff:ff:ff:ff:ff:ff';
class Lab{
  constructor(data){this.state=data?decode(data):blank();this.nextId=1;this.clear()}
  get nodes(){return this.state.nodes}
  get links(){return this.state.links}
  get(id){return this.nodes.find(n=>n.id===id)}
  clear(){this.ls=null;this.rip=null;this.nd=new Map();this.trees=new Map();this.secureMac=new Map();this.errDisabled??=new Set();this.violations??=new Map();this.leases??=new Map();this.counters=new Map();this.translations=new Map();this.arp=new Map();this.mac=new Map();this.events=[];this.serial=0}
  add(type,x=.5,y=.5){
    check(this.nodes.length<200,'Limite de 200 équipements.');
    let i=this.nextId,j=1;while(this.get('n'+i))i++;this.nextId=i+1;while(this.nodes.some(n=>n.name===stems[type]+j))j++;
    let n=device(type,'n'+i,stems[type]+j,x,y);this.nodes.push(n);this.clear();return n;
  }
  remove(id){this.leases.delete(id);for(let key of this.errDisabled)if(key.startsWith(id+'/'))this.errDisabled.delete(key);
    for(let key of this.violations.keys())if(key.startsWith(id+'/'))this.violations.delete(key);
    this.state.links=this.links.filter(l=>l.a!==id&&l.b!==id);this.state.nodes=this.nodes.filter(n=>n.id!==id);this.clear()}
  wire(n,p){
    for(let l of this.links){
      if(l.a===n.id&&l.ap===p)return {n:this.get(l.b),p:l.bp,l};
      if(l.b===n.id&&l.bp===p)return {n:this.get(l.a),p:l.ap,l};
    }
  }
  free(n){return ports(n).filter(p=>!this.wire(n,p))}
  connect(a,b,ap=this.free(a)[0],bp=this.free(b)[0]){
    check(a!==b&&this.free(a).includes(ap)&&this.free(b).includes(bp),'Choisis deux ports libres sur deux équipements distincts.');
    let l={a:a.id,ap,b:b.id,bp};this.links.push(l);this.clear();return l;
  }
  up(n,p){let w=this.wire(n,p);return !!(n.power&&w?.n.power&&!w.l.disabled&&!this.errDisabled.has(n.id+'/'+p)&&!this.errDisabled.has(w.n.id+'/'+w.p)&&!n.ifaces[p].down&&!w.n.ifaces[w.p].down)}
  macOf(n,p){
    let x=0;for(let c of n.id)x=(Math.imul(x,31)+c.charCodeAt(0))>>>0;
    return '02:'+[(x>>>24),(x>>>16)&255,(x>>>8)&255,x&255,ports(n).indexOf(p)+1].map(k=>k.toString(16).padStart(2,'0')).join(':');
  }
  table(map,n){if(!map.has(n.id))map.set(n.id,new Map());return map.get(n.id)}
  sviUp(n,v){
    return !!(n.power&&n.vlans[v]&&n.svis[v]&&!n.svis[v].down&&ports(n).some(p=>{
      let c=n.ifaces[p];
      if(c.mode==='routed'||Net.blocked(this,n,p,v)||(n.mirror.src&&n.mirror.dst===p)||!this.up(n,p))return false;
      return c.mode==='trunk'?(!c.allowed.length||c.allowed.includes(+v)):c.vlan===+v;
    }));
  }
  endpoints(n,includeEmpty=false){
    if(n.type==='hub'||!n.power)return [];
    let list=router(n)?ports(n).filter(p=>!n.ifaces[p].down).map(p=>({p,ip:n.ifaces[p].ip})):
      n.type==='switch'?(n.sviDown||!n.vlans[n.svi]?[]:[{p:'Vlan'+n.svi,ip:n.ip}]):[{p:ports(n)[0],ip:n.ip}];
    if(n.type==='l3'){
      list=Object.entries(n.svis).filter(([v])=>this.sviUp(n,v)).map(([v,e])=>({p:'Vlan'+v,ip:e.ip}));
      for(let p of ports(n))if(n.ifaces[p].mode==='routed'&&this.up(n,p))list.push({p,ip:n.ifaces[p].ip});
    }
    if(Net.capable(n))list.push(...Net.virtual(n,this));
    return list.filter(e=>includeEmpty||e.ip).map(e=>({...e,n,mac:this.macOf(n,e.parent||e.p)}));
  }
  route(n,dest){
    let ends=this.endpoints(n).sort((a,b)=>bits(b.ip)-bits(a.ip));
    check(ends.length,n.name+' n’a pas d’interface IPv4 active.');
    if(Net.capable(n)&&routesOn(n)){
      const row=Net.routes(this,n).find(r=>has(r.net,dest));
      check(row,n.name+' • Aucune route vers '+dest+'.');
      const out=ends.find(e=>e.p===row.p);
      check(out&&addr(out.ip)!==row.via,'Prochain saut incorrect.');
      return {out,next:row.via||dest};
    }
    let direct=ends.find(e=>has(e.ip,dest));
    let r=routesOn(n)?n.routes.filter(r=>has(r.net,dest)).sort((a,b)=>bits(b.net)-bits(a.net))[0]:null;
    if(direct&&(!r||bits(direct.ip)>=bits(r.net)))return {out:direct,next:dest};
    let next=routesOn(n)?r?.via:n.gw;
    check(next,n.name+(routesOn(n)?' • Aucune route vers ':' • Aucune passerelle pour ')+dest+'.');
    let out=ends.find(e=>has(e.ip,next));check(out&&addr(out.ip)!==next,n.name+' • Passerelle hors du réseau local ou identique à la source.');
    return {out,next};
  }
  /* Un événement représente une traversée de câble, y compris les copies de diffusion. */
  send(src,dmac,info){
    let hits=[],seen=new Set(),queue=[],dest=dmac===broadcast||dmac.startsWith('33:33:')||dmac.startsWith('01:00:5e:'),lab=this;
    function transmit(n,p,tag=null,copy=false){
      let w=lab.wire(n,p);
      if(!w||!lab.up(n,p)||seen.has(w.l))return;
      seen.add(w.l);
      if(!info.quiet)lab.events.push({...info,id:++lab.serial,from:n.id,fp:p,to:w.n.id,tp:w.p,smac:src.mac,dmac,tag,copy});
      if(lab.events.length>1200)lab.events.splice(0,200);
      if(!copy)queue.push({n:w.n,p:w.p,tag});
    }
    function bridge(n,incoming,v){
      if(!n.vlans[v])return;
      let table=lab.table(lab.mac,n);
      if(incoming&&!info.quiet)table.set(v+' '+src.mac,incoming);
      let local=(info.v6?Net.ends6(lab,n):lab.endpoints(n)).find(e=>e.p==='Vlan'+v&&(dest||e.mac===dmac));
      if(incoming&&local){hits.push(local);if(!dest)return}
      let learned=dest?null:table.get(v+' '+dmac),mirror=n.mirror;
      let copying=!!(mirror.src&&mirror.dst&&mirror.src!==mirror.dst);
      if(copying&&incoming===mirror.src)transmit(n,mirror.dst,null,true);
      for(let p of ports(n)){
        if(n.ifaces[p].mode==='routed'||Net.blocked(lab,n,p,v)||p===incoming||(copying&&p===mirror.dst)||(learned&&learned!==p))continue;
        let c=n.ifaces[p],trunk=c.mode==='trunk';
        if(trunk?(c.allowed.length&&!c.allowed.includes(v)):c.vlan!==v)continue;
        transmit(n,p,trunk&&v!==(Net.cfg(n,p).nativeVlan||1)?v:null);
        if(copying&&p===mirror.src&&lab.up(n,p))transmit(n,mirror.dst,null,true);
      }
    }
    if(src.p.startsWith('Vlan'))bridge(src.n,null,+src.p.slice(4));else if(!src.p.startsWith('Loopback'))transmit(src.n,src.parent||src.p,src.tag||null);
    for(let {n,p,tag} of queue){
      if(n.type==='hub'){for(let q of ports(n))if(q!==p)transmit(n,q,tag);continue}
      if(switching(n)&&n.ifaces[p].mode!=='routed'){
        let c=n.ifaces[p],trunk=c.mode==='trunk',v=trunk?(tag||Net.cfg(n,p).nativeVlan||1):c.vlan;
        if((!trunk&&tag)||(trunk&&c.allowed.length&&!c.allowed.includes(v))||(n.mirror.src&&p===n.mirror.dst))continue;
        if(Net.blocked(lab,n,p,v)||(!info.quiet&&!Net.secure(lab,n,p,src.mac)))continue;
        bridge(n,p,v);continue;
      }
      let ends=info.v6?Net.ends6(this,n):this.endpoints(n,true);
      let e=ends.find(e=>e.parent===p&&(e.tag||null)===tag)||(!tag&&ends.find(e=>e.p===p));
      if(e&&(dest||dmac===e.mac))hits.push(e);
    }
    return hits;
  }
  resolve(out,next){
    let table=this.table(this.arp,out.n),key=out.p+' '+next;
    if(table.has(key))return table.get(key);
    let sip=addr(out.ip),q=this.send(out,broadcast,{proto:'ARP',kind:'Requête',sip,dip:next});
    let peers=q.filter(e=>addr(e.ip)===next||(Net.cfg(e.n,e.p).nat==='outside'&&Net.settings(e.n).nat.some(t=>t.global===next)));
    check(peers.length,'ARP sans réponse pour '+next+' depuis '+out.n.name+'. Vérifie les ports, le VLAN et l’adresse.');
    check(peers.length===1,'Conflit IPv4 sur '+next+'.');
    let peer=peers[0];this.table(this.arp,peer.n).set(peer.p+' '+sip,out.mac);
    let back=this.send(peer,out.mac,{proto:'ARP',kind:'Réponse',sip:next,dip:sip});
    check(back.some(e=>e.mac===out.mac),'Réponse ARP perdue au retour.');
    table.set(key,peer.mac);return peer.mac;
  }
  packet(src,sip,dip,proto,kind,size,returning,session){
    let n=src,ingress='',path=[n.name],visited=new Set([n.id]),ttl=n.type==='pc'?128:64;
    for(let i=0;i<32;i++){
      [sip,dip]=Net.incoming(this,n,ingress,sip,dip,proto,returning,session);
      if(this.endpoints(n).some(e=>addr(e.ip)===dip))return {n,path,ttl,sip,dip};
      if(i){
        check(routesOn(n),n.type==='l3'?n.name+' • Active ip routing pour le routage inter-VLAN.':'Le prochain saut ne route pas les paquets.');
        if(n.type==='firewall'&&!(returning&&session.has(n.id))){
          const rule=n.policy.find(([a,s,d,p])=>has(s,sip)&&has(d,dip)&&(p==='ANY'||p===proto||(p==='TCP'&&['SSH','HTTP','HTTPS'].includes(proto))||(p==='UDP'&&['DNS','TFTP','DHCP'].includes(proto))));
          check(rule?.[0]==='allow',n.name+' • '+proto+' bloqué par le pare-feu.');session.add(n.id);
        }
        ttl--;
      }
      let {out,next}=this.route(n,dip);
      sip=Net.outgoing(this,n,ingress,out.p,sip,dip,proto,returning,session);
      let mac=this.resolve(out,next);
      let e=this.send(out,mac,{proto,kind,sip,dip,size,ttl}).find(e=>e.mac===mac);
      check(e,'Aucune réponse de '+next+'.');n=e.n;ingress=e.p;
      check(!visited.has(n.id),'Boucle de routage.');visited.add(n.id);
      path.push(n.name);
    }
    throw Error('Trop de sauts.');
  }
  test(n,dest,proto='ICMP',size=32){
    if(typeof dest==='string'&&dest.includes(':')&&proto==='ICMP')return Net.ping6(this,n,dest);
    let before=this.serial;
    try{
      check(n?.power,'Équipement éteint.');check(ip(dest),'Adresse IPv4 invalide.');
      if(host(n)&&proto==='ICMP'&&dest.startsWith('127.')){
        let ttl=n.type==='pc'?128:64;
        return {ok:true,peer:n,ttl,path:[n.name],frames:0,text:'Réponse locale de '+dest+' • '+size+' octets • TTL='+ttl};
      }
      let self=this.endpoints(n).some(e=>addr(e.ip)===dest);
      let sip=self?dest:addr(this.route(n,dest).out.ip),session=new Set();
      let out=this.packet(n,sip,dest,proto,proto==='ICMP'?'Echo Request':'Requête',size,false,session);
      if(proto==='ICMP')check(out.n.icmp,'Réponse ICMP désactivée sur '+out.n.name+'.');
      else check(out.n.services[proto==='HTTPS'?'http':proto.toLowerCase()],'Service '+proto+' inactif sur '+out.n.name+'.');
      let back=this.packet(out.n,out.dip,out.sip,proto,proto==='ICMP'?'Echo Reply':'Réponse',size,true,session);
      check(back.n===n,'Réponse reçue par un autre équipement. Vérifie les adresses.');
      return {ok:true,peer:out.n,ttl:back.ttl,path:out.path,frames:this.serial-before,text:'Réponse de '+dest+' • '+size+' octets • TTL='+back.ttl};
    }catch(error){return {ok:false,text:error.message,frames:this.serial-before}}
  }
  lookup(n,s){
    if(ip(s))return s;check(ip(n.dns),'Définis un serveur DNS pour résoudre ce nom.');
    let r=this.test(n,n.dns,'DNS',0);check(r.ok,r.text);
    let name=s.toLowerCase(),v=r.peer.records;check(Object.hasOwn(v,name),'Nom DNS introuvable.');return v[name];
  }
  dhcp(n){
    check(host(n)&&n.power,'Choisis un poste ou un serveur allumé.');
    return Net.discover(this,this.endpoints(n,true)[0]);
  }
}
globalThis.Net={Lab,switching,routesOn,kinds,ports,host,router,ip,addr,bits,cidr,mask,prefix,address,network,idVlan,vlanList,portName,check,cleanText,snapshot,clone,device};
})();
