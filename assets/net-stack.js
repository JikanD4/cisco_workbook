/* Network Lab · protocoles IPv4. Calcul local, aucun accès au réseau de l'hôte. */
(()=>{
'use strict';
const {Lab,ports,ip,addr,bits,cidr,network,mask,prefix,check,host,router,switching,routesOn,portName,idVlan,clone,iosDevice}=Net;
const number=s=>addr(s).split('.').reduce((a,b)=>a*256+Number(b),0);
const dot=n=>[24,16,8,0].map(i=>(n>>>i)&255).join('.');
const match=(v,base,wild)=>!((number(v)^number(base))&~number(wild));
const inside=(v,net)=>network(addr(v)+'/'+bits(net))===network(net);
const wildcard=net=>dot(~number(mask(bits(net))));
const ipv=v=>{check(ip(v),'Adresse IPv4 invalide.');return v};
function integer(v,min=1,max=65535){check(/^\d+$/.test(v)&&+v>=min&&+v<=max,'Valeur attendue de '+min+' à '+max+'.');return +v}
const zone=x=>String(ip(x)?number(x):integer(x,0,4294967295));
const capable=n=>n.type==='l3'||n.type==='router';
const showPort=p=>p.replace(/^Gi/,'GigabitEthernet').replace(/^Fa/,'FastEthernet');
function iface(n,s){
  s=s.toLowerCase().replace(/\s/g,'');let m;
  if((m=s.match(/^(?:lo|loopback)(\d+)$/)))return 'Loopback'+integer(m[1],0,2147483647);
  if((m=s.match(/^vlan(\d+)$/))&&switching(n))return 'Vlan'+integer(m[1],1,4094);
  if((m=s.match(/^([a-z0-9/]+)\.(\d+)$/))&&n.type==='router'){
    let p=portName(n,m[1]);check(p,'Port parent inconnu.');return p+'.'+integer(m[2],1,4094);
  }
  let p=portName(n,s);check(p,'Interface inconnue • '+s);return p;
}
const isVirt=p=>p.includes('.')||p.startsWith('Loopback');
const key=s=>{check(/^[a-z0-9][a-z0-9_-]{0,39}$/i.test(s)&&!Object.hasOwn(Object.prototype,s),'Identifiant invalide.');return s};
const fresh=()=>({rip:null,ospf:null,ifaces:{},acl:{},pool:{},exclude:[],stp:{},nat:[],overload:null});
const newOspf=pid=>({pid,rid:'',nets:[],passive:false,overrides:{},defaultRoute:''});
const refs=new WeakMap();
function settings(n){
  let ref=refs.get(n);
  if(ref&&ref.source===n.advanced)return ref.a;
  const a=fresh();
  if(n.advanced){
    check(Array.isArray(n.advanced)&&n.advanced.length<=4096,'Trop de réglages avancés.');
    let ctx={mode:'config'};
    for(let line of n.advanced){
      check(typeof line==='string'&&line.length<=512&&!/[\x00-\x1f]/.test(line),'Paramètre avancé invalide.');
      let c=line.trim().toLowerCase();
      if(c==='exit'){ctx={mode:'config'};continue}
      if(c.startsWith('interface ')){
        let p=iface(n,c.slice(10));ctx={mode:'iface',ps:[p]};
        if(isVirt(p)){ctx.mode='virtual';ctx.virtual=p;a.ifaces[p]??={}}
        continue;
      }
      check(edit(n,a,ctx,c),'Réglage avancé inconnu • '+c);
    }
  }
  refs.set(n,{source:n.advanced,a});return a;
}
function save(n,a){
  let lines=emit(a);
  check(lines.length<=4096,'Configuration avancée trop longue.');
  n.advanced=lines;refs.set(n,{source:lines,a});
}
function emit(a){
  const out=[],block=(head,body)=>out.push(head,...body.map(x=>' '+x),' exit');
  for(let [v,k] of Object.entries(a.stp))out.push('spanning-tree vlan '+v+' priority '+k);
  for(let [name,rules] of Object.entries(a.acl))for(let rule of rules)out.push('access-list '+name+' '+rule.text);
  for(let r of a.exclude)out.push('ip dhcp excluded-address '+r[0]+(r[1]===r[0]?'':' '+r[1]));
  for(let [name,p] of Object.entries(a.pool)){
    let b=[];if(p.net)b.push('network '+addr(p.net)+' '+mask(bits(p.net)));
    if(p.gw)b.push('default-router '+p.gw);if(p.dns)b.push('dns-server '+p.dns);
    block('ip dhcp pool '+name,b);
  }
  for(let [p,c] of Object.entries(a.ifaces)){
    let b=[];
    if(c.tag)b.push('encapsulation dot1Q '+c.tag+(c.native?' native':''));
    if(c.ip)b.push('ip address '+addr(c.ip)+' '+mask(bits(c.ip)));
    if(c.cost)b.push('ip ospf cost '+c.cost);
    if(c.area!=null)b.push('ip ospf '+c.pid+' area '+c.area);
    if(c.helper)b.push('ip helper-address '+c.helper);
    if(c.nat)b.push('ip nat '+c.nat);
    for(let dir of ['in','out'])if(c[dir])b.push('ip access-group '+c[dir]+' '+dir);
    if(c.nativeVlan)b.push('switchport trunk native vlan '+c.nativeVlan);
    if(c.pathCost)b.push('spanning-tree cost '+c.pathCost);
    if(c.security){
      b.push('switchport port-security');
      if(c.max)b.push('switchport port-security maximum '+c.max);
      if(c.violation)b.push('switchport port-security violation '+c.violation);
      if(c.sticky)b.push('switchport port-security mac-address sticky');
      for(let mac of c.macs||[])b.push('switchport port-security mac-address '+(c.sticky?'sticky ':'')+mac.replaceAll(':','').match(/.{4}/g).join('.'));
    }
    if(isVirt(p))b.push(c.down?'shutdown':'no shutdown');
    if(b.length)block('interface '+showPort(p),b);
  }
  if(a.rip){
    const r=a.rip,b=['version 2','no auto-summary',...r.nets.map(v=>'network '+v)];
    if(r.passive)b.push('passive-interface default');
    for(let [p,v] of Object.entries(r.overrides))b.push((v?'':'no ')+'passive-interface '+showPort(p));
    block('router rip',b);
  }
  const o=a.ospf;
  if(o){
    let b=[];if(o.rid)b.push('router-id '+o.rid);
    for(let e of o.nets)b.push('network '+e.net+' '+e.wild+' area '+e.area);
    if(o.passive)b.push('passive-interface default');
    for(let [p,x] of Object.entries(o.overrides))b.push((x?'':'no ')+'passive-interface '+showPort(p));
    if(o.defaultRoute)b.push('default-information originate'+(o.defaultRoute==='always'?' always':''));
    block('router ospf '+o.pid,b);
  }
  for(let r of a.nat)out.push('ip nat inside source static '+r.local+' '+r.global);
  if(a.overload)out.push('ip nat inside source list '+a.overload.list+' interface '+showPort(a.overload.p)+' overload');
  return out;
}
const services={http:80,www:80,https:443,ssh:22,domain:53,dns:53,tftp:69,ftp:21,telnet:23};
function parseACL(id,text){
  let ext=(id>=100&&id<=199)||(id>=2000&&id<=2699);
  check(ext||(id>=1&&id<=99)||(id>=1300&&id<=1999),'Numéro ACL standard ou étendue attendu.');
  let tokens=text.split(' '),act=tokens.shift(),proto=ext?tokens.shift():'ip';
  check(['permit','deny'].includes(act)&&['ip','icmp','udp','tcp','ospf'].includes(proto),'Règle ACL invalide.');
  function range(){
    let x=tokens.shift();
    if(x==='any')return ['0.0.0.0','255.255.255.255'];
    if(x==='host')return [ipv(tokens.shift()),'0.0.0.0'];
    return [ipv(x),ip(tokens[0])?tokens.shift():'0.0.0.0'];
  }
  function port(){
    if(tokens[0]!=='eq')return 0;
    tokens.shift();let k=tokens.shift();return Object.hasOwn(services,k)?services[k]:integer(k);
  }
  let src=range(),sp=port(),dst=ext?range():null,dp=port();
  if(tokens[0]==='log')tokens.shift();
  check(!tokens.length,'Syntaxe ACL non simulée. Utilise any, host, un masque générique ou eq.');
  return {act,proto,src,dst,sp,dp,text};
}
function allowed(n,id,s,d,proto,reply,lab){
  const rules=settings(n).acl[id];if(!rules)return false;
  const port=services[proto.toLowerCase()]||0,type=proto==='ICMP'?'icmp':proto==='OSPF'?'ospf':proto==='DNS'||proto==='DHCP'?'udp':'tcp';
  for(let [i,r] of rules.entries()){
    if(r.proto!=='ip'&&r.proto!==type)continue;
    if(!match(s,...r.src)||(r.dst&&!match(d,...r.dst)))continue;
    if((r.sp&&r.sp!==(reply?port:0))||(r.dp&&r.dp!==(reply?0:port)))continue;
    if(lab){let k=n.id+':'+id+':'+i;lab.counters.set(k,(lab.counters.get(k)||0)+1)}
    return r.act==='permit';
  }
  return false;
}
function selected(ctx){
  if(ctx.mode==='iface')return ctx.ps;
  if(ctx.mode==='svi')return ['Vlan'+ctx.svi];
  if(ctx.mode==='virtual')return [ctx.virtual];
  return [];
}
function edit(n,a,ctx,c){
  let m,del=c.startsWith('no '),cmd=del?c.slice(3):c;
  if(switching(n)&&(m=cmd.match(/^spanning-tree vlan (\d+) (?:priority (\d+)|root (primary|secondary))$/))){
    let v=integer(m[1],1,4094),prio=m[2]?integer(m[2],0,61440):m[3]==='primary'?24576:28672;
    check(prio%4096===0,'Priorité multiple de 4096 attendue.');
    if(del)delete a.stp[v];else a.stp[v]=prio;return true;
  }
  if(capable(n)){
    if((m=cmd.match(/^router ospf (\d+)$/))){
      let pid=integer(m[1]);check(!a.ospf||a.ospf.pid===pid,'Un processus OSPF par équipement. Supprime l’ancien avec no router ospf ID.');
      if(del){a.ospf=null;for(let x of Object.values(a.ifaces)){delete x.area;delete x.pid}ctx.mode='config'}
      else{a.ospf??=newOspf(pid);ctx.mode='ospf'}
      return true;
    }
    if(cmd==='router rip'){
      if(del){a.rip=null;ctx.mode='config'}
      else{a.rip??={nets:[],overrides:{},passive:false};ctx.mode='rip'}
      return true;
    }
    if(ctx.mode==='rip'&&a.rip){
      let r=a.rip;
      if(c==='version 2'||c==='no auto-summary')return true;
      if((m=cmd.match(/^network (\S+)$/))){
        let v=major(ipv(m[1]));r.nets=r.nets.filter(t=>t!==v);if(!del)r.nets.push(v);return true;
      }
      if((m=cmd.match(/^passive-interface (.+)$/))){
        if(m[1]==='default'){r.passive=!del;r.overrides={}}else r.overrides[iface(n,m[1])]=!del;return true;
      }
    }
    if(ctx.mode==='ospf'&&a.ospf){
      let o=a.ospf;
      if((m=cmd.match(/^router-id(?: (\S+))?$/))){o.rid=del?'':ipv(m[1]);return true}
      if((m=cmd.match(/^network (\S+) (\S+) area (\S+)$/))){
        let e={net:ipv(m[1]),wild:ipv(m[2]),area:zone(m[3])};
        o.nets=o.nets.filter(t=>t.net!==e.net||t.wild!==e.wild);if(!del)o.nets.push(e);return true;
      }
      if((m=cmd.match(/^passive-interface (.+)$/))){
        if(m[1]==='default'){o.passive=!del;o.overrides={}}else o.overrides[iface(n,m[1])]=!del;return true;
      }
      if(/^default-information originate( always)?$/.test(cmd)){o.defaultRoute=del?'':cmd.endsWith('always')?'always':'auto';return true}
    }
    if((m=cmd.match(/^ip dhcp pool (\S+)$/))){
      let name=key(m[1]);if(del){delete a.pool[name];ctx.mode='config'}else{a.pool[name]??={};ctx.mode='pool';ctx.pool=name}return true;
    }
    if((m=cmd.match(/^ip dhcp excluded-address (\S+)(?: (\S+))?$/))){
      let x=ipv(m[1]),y=ipv(m[2]||x);check(number(x)<=number(y),'Plage inversée.');
      a.exclude=a.exclude.filter(z=>z[0]!==x||z[1]!==y);if(!del)a.exclude.push([x,y]);return true;
    }
    if(ctx.mode==='pool'&&a.pool[ctx.pool]){
      let p=a.pool[ctx.pool];
      if((m=cmd.match(/^network (\S+)(?: (\S+))?$/))){
        let v=m[2]?ipv(m[1])+'/'+prefix(m[2]):m[1];check(cidr(v)&&bits(v)>0&&bits(v)<=30,'Réseau DHCP invalide.');p.net=network(v);return true;
      }
      if((m=cmd.match(/^(default-router|dns-server) (\S+)$/))){p[m[1]==='default-router'?'gw':'dns']=del?'':ipv(m[2]);return true}
    }
    if((m=cmd.match(/^access-list (\d+)(?: (.+))?$/))){
      let id=integer(m[1]);if(del)delete a.acl[id];else{check(m[2],'Règle manquante.');let r=parseACL(id,m[2]);(a.acl[id]??=[]).push(r)}return true;
    }
    if(n.type==='router'&&(m=cmd.match(/^ip nat inside source static (\S+) (\S+)$/))){
      let local=ipv(m[1]),global=ipv(m[2]);a.nat=a.nat.filter(r=>r.local!==local&&r.global!==global);if(!del)a.nat.push({local,global});return true;
    }
    if(n.type==='router'&&(m=cmd.match(/^ip nat inside source list (\d+) interface (.+) overload$/))){
      a.overload=del?null:{list:integer(m[1]),p:iface(n,m[2])};return true;
    }
    if((m=cmd.match(/^int(?:erface)? ((?:lo(?:opback)?\s*\d+)|(?:[a-z]+[\d/ ]+\.\d+))$/))){
      let p=iface(n,m[1]);check(isVirt(p),'Interface virtuelle attendue.');
      if(del){delete a.ifaces[p];ctx.mode='config'}else{a.ifaces[p]??={};ctx.virtual=p;ctx.mode='virtual'}return true;
    }
  }
  let ps=selected(ctx);if(!ps.length)return false;
  for(let p of ps){
    const x=a.ifaces[p]??={};
    if(isVirt(p)&&/^shut(?:down)?$/.test(cmd)){x.down=!del;continue}
    if(isVirt(p)&&(m=cmd.match(/^ip add(?:ress)?(?: (\S+)(?: (\S+))?)?$/))){
      check(del||m[1],'Adresse requise.');x.ip=del?'':Net.address(m[1],m[2]||24);continue;
    }
    if(p.includes('.')&&(m=cmd.match(/^encapsulation dot1q (\d+)( native)?$/))){
      let tag=integer(m[1],1,4094);
      check(!Object.entries(a.ifaces).some(([q,v])=>q!==p&&q.split('.')[0]===p.split('.')[0]&&(v.tag===tag||(m[2]&&v.native))),'Ce VLAN ou ce VLAN natif est déjà présent sur ce port.');
      x.tag=del?0:tag;x.native=!!m[2]&&!del;continue;
    }
    if(capable(n)){
      if((m=cmd.match(/^ip ospf cost(?: (\d+))?$/))){x.cost=del?0:integer(m[1]);continue}
      if((m=cmd.match(/^ip ospf (\d+) area (\S+)$/))){
        let pid=integer(m[1]);check(!a.ospf||a.ospf.pid===pid,'Identifiant de processus différent.');
        if(del){delete x.area;delete x.pid}else{x.pid=pid;x.area=zone(m[2]);a.ospf??=newOspf(pid)}continue;
      }
      if((m=cmd.match(/^ip helper-address (\S+)$/))){x.helper=del?'':ipv(m[1]);continue}
      if((m=cmd.match(/^ip access-group (\d+) (in|out)$/))){x[m[2]]=del?0:integer(m[1]);continue}
      if(n.type==='router'&&(m=cmd.match(/^ip nat (inside|outside)$/))){x.nat=del?'':m[1];continue}
    }
    if(switching(n)&&ports(n).includes(p)){
      if((m=cmd.match(/^switchport trunk native vlan(?: (\d+))?$/))){x.nativeVlan=del?1:integer(m[1],1,4094);continue}
      if((m=cmd.match(/^spanning-tree cost(?: (\d+))?$/))){x.pathCost=del?0:integer(m[1],1,200000000);continue}
      if(cmd==='switchport port-security'){x.security=!del;if(del)x.macs=[];continue}
      if((m=cmd.match(/^switchport port-security maximum (\d+)$/))){x.max=integer(m[1],1,1024);continue}
      if((m=cmd.match(/^switchport port-security violation (shutdown|protect|restrict)$/))){x.violation=m[1];continue}
      if((m=cmd.match(/^switchport port-security mac-address( sticky)?(?: ([0-9a-f.:-]+))?$/))){
        if(m[1])x.sticky=!del;
        if(m[2]){let mac=m[2].replace(/[.:-]/g,'');check(mac.length===12,'MAC invalide.');mac=mac.match(/../g).join(':');x.macs=(x.macs||[]).filter(k=>k!==mac);if(!del)x.macs.push(mac)}
        continue;
      }
    }
    return false;
  }
  return true;
}
/* Arbre par VLAN, convergé à chaque changement de topologie. */
const cfg=(n,p)=>settings(n).ifaces[p]||{};
function admits(n,p,v){
  let c=n.ifaces[p];
  return n.power&&n.vlans[v]&&c.mode!=='routed'&&!(n.mirror.src&&p===n.mirror.dst)&&(c.mode==='access'?c.vlan===+v:!c.allowed.length||c.allowed.includes(+v));
}
function tree(lab,v){
  lab.trees??=new Map();v=+v;if(lab.trees.has(v))return lab.trees.get(v);
  let rows=new Map(),edges=[];
  for(let n of lab.nodes.filter(n=>switching(n)&&n.power&&n.vlans[v])){
    const rank=String(settings(n).stp[v]??32768).padStart(6,'0')+':'+lab.macOf(n,ports(n)[0]);
    rows.set(n,{n,rank,root:n,rootRank:rank,cost:0,port:'',tie:'',blocked:new Set()});
  }
  for(let l of lab.links){
    let a=rows.get(lab.get(l.a)),b=rows.get(lab.get(l.b));
    if(!a||!b||!lab.up(a.n,l.ap)||!admits(a.n,l.ap,v)||!admits(b.n,l.bp,v))continue;
    let tagged=(n,p)=>n.ifaces[p].mode==='trunk'&&(cfg(n,p).nativeVlan||1)!==v;
    if(tagged(a.n,l.ap)!==tagged(b.n,l.bp))continue;
    edges.push([a,b,l.ap,l.bp]);
  }
  function relax(a,b,from,p){
    let cost=a.cost+(cfg(b.n,p).pathCost||(p.startsWith('Gi')?4:19));
    let tie=a.rank+'-'+String(ports(a.n).indexOf(from)).padStart(3,'0')+'-'+p;
    if(a.rootRank<b.rootRank||a.rootRank===b.rootRank&&(cost<b.cost||cost===b.cost&&tie<b.tie)){
      Object.assign(b,{root:a.root,rootRank:a.rootRank,cost,tie,port:p});return true;
    }return false;
  }
  for(let i=0;i<rows.size;i++){
    let changed=false;
    for(let [a,b,p,q] of edges){if(relax(a,b,p,q))changed=true;if(relax(b,a,q,p))changed=true}
    if(!changed)break;
  }
  for(let [a,b,p,q] of edges){
    if(a.port===p||b.port===q)continue;
    if(a.cost<b.cost||a.cost===b.cost&&a.rank<b.rank)b.blocked.add(q);else a.blocked.add(p);
  }
  lab.trees.set(v,rows);return rows;
}
function blocked(lab,n,p,v){return !!tree(lab,v).get(n)?.blocked.has(p)}
function secure(lab,n,p,mac){
  let x=cfg(n,p);if(!x.security)return true;
  let k=n.id+'/'+p,known=lab.secureMac.get(k)||new Set(x.macs||[]);
  if(known.has(mac))return true;
  if(known.size<(x.max||1)){
    known.add(mac);lab.secureMac.set(k,known);
    if(x.sticky){x.macs=[...known];save(n,settings(n))}
    return true;
  }
  lab.violations.set(k,(lab.violations.get(k)||0)+1);
  if(!x.violation||x.violation==='shutdown'){lab.errDisabled.add(k);lab.trees=new Map();lab.ls=null;lab.rip=null}
  return false;
}
function virtual(n,lab){
  let list=[];
  for(let [p,c] of Object.entries(settings(n).ifaces)){
    if(!isVirt(p)||c.down||!c.ip)continue;
    let parent=p.split('.')[0];
    if(p.includes('.')&&(!c.tag||!lab.up(n,parent)))continue;
    list.push({p,ip:c.ip,parent,tag:c.native?null:c.tag});
  }
  return list;
}
const ospfArea=(o,e)=>cfg(e.n,e.p).area??o.nets.find(t=>match(addr(e.ip),t.net,t.wild))?.area;
function topology(lab){
  if(lab.ls)return lab.ls;
  let graph=new Map();
  for(let n of lab.nodes){
    if(!n.power||!capable(n)||!routesOn(n))continue;
    let o=settings(n).ospf;if(!o)continue;
    let ends=lab.endpoints(n).filter(e=>e.p.startsWith('Loopback')||e.p.startsWith('Vlan')||lab.up(n,e.parent||e.p));
    let rid=o.rid||addr([...ends].sort((a,b)=>Number(b.p.startsWith('Loopback'))-Number(a.p.startsWith('Loopback'))||number(b.ip)-number(a.ip))[0]?.ip||'');
    let node={n,o,rid,ports:[],neighbors:[],issues:[],areas:new Set()};
    for(let e of ends){
      let area=ospfArea(o,e);if(area===undefined)continue;
      let loop=e.p.startsWith('Loopback');
      node.ports.push({...e,area,net:loop?addr(e.ip)+'/32':network(e.ip),cost:cfg(n,e.p).cost||1,passive:loop||(o.overrides[e.p]??o.passive)});
      node.areas.add(area);
    }
    graph.set(n,node);
  }
  for(let a of graph.values()){
    if(!a.ports.length)a.issues.push('Aucune interface active ne correspond à la configuration OSPF.');
    if(a.rid&&[...graph.values()].some(b=>a!==b&&b.rid===a.rid)){a.issues.push('Router ID en double • '+a.rid);a.duplicate=true}
    for(let port of a.ports){
      if(port.passive)continue;
      const peers=lab.send(port,'ff:ff:ff:ff:ff:ff',{quiet:true});
      for(let hit of peers){
        let b=graph.get(hit.n);if(!b||a===b)continue;
        let peer=b.ports.find(t=>t.p===hit.p);
        let reason=!peer?'OSPF absent sur le port distant':peer.passive?'interface distante passive':peer.area!==port.area?'zones différentes':peer.net!==port.net?'sous-réseaux ou masques différents':addr(peer.ip)===addr(port.ip)?'adresse dupliquée':'';
        if(!reason){
          for(let e of [port,peer]){
            let id=cfg(e.n,e.p).in;
            if(id&&!allowed(e.n,id,addr(e===port?peer.ip:port.ip),'224.0.0.5','OSPF',false))reason='ACL entrante';
          }
        }
        if(reason)a.issues.push(port.p+' ↔ '+b.n.name+' • '+reason);
        else a.neighbors.push({a,b,port,peer});
      }
    }
  }
  for(let a of graph.values())a.neighbors=a.neighbors.filter(e=>!a.duplicate&&!e.b.duplicate&&e.b.neighbors.some(k=>k.b===a&&k.port.p===e.peer.p&&k.peer.p===e.port.p));
  lab.ls=graph;return graph;
}
/* Plus court chemin par zone. Les transitions inter-zones traversent la zone 0. */
function ospf(lab,n){
  let src=topology(lab).get(n);if(!src)return [];
  if(src.routes)return src.routes;
  let best=new Map(),todo=[],result=new Map(),direct=lab.endpoints(n).map(e=>network(e.ip));
  function offer(a,z,d,first,stage){
    const k=a.n.id+'/'+z+'/'+stage;
    if((best.get(k)??Infinity)<=d)return;
    best.set(k,d);todo.push({a,z,d,first,stage,k});
  }
  for(let z of src.areas)offer(src,z,0,null,z==='0'?1:0);
  while(todo.length){
    todo.sort((x,y)=>y.d-x.d);
    let {a,z,d,first,stage,k}=todo.pop();if(best.get(k)!==d)continue;
    if(first){
      const insert=(net,cost,code,priority)=>{
        if(direct.includes(net))return;
        let old=result.get(net);
        if(!old||priority<old.priority||priority===old.priority&&cost<old.cost)
          result.set(net,{net,cost,code,priority,via:addr(first.peer.ip),p:first.port.p,from:a.rid,area:z});
      };
      for(let e of a.ports)if(e.area===z){
        let same=src.areas.has(z)&&stage!==2;
        if(!same&&src.areas.has(z))continue;
        insert(e.net,d+e.cost,same?'O':'O IA',same?0:1);
      }
      if(a.o.defaultRoute==='always'||a.o.defaultRoute==='auto'&&a.n.routes.some(r=>r.net==='0.0.0.0/0'&&lab.endpoints(a.n).some(e=>inside(r.via,e.ip))))insert('0.0.0.0/0',1,'O*E2',2);
    }
    for(let e of a.neighbors)if(e.port.area===z&&e.b!==src)offer(e.b,z,d+e.port.cost,first||e,stage);
    if(stage===0&&a.areas.has('0'))offer(a,'0',d,first,1);
    if(stage===1)for(let next of a.areas)if(next!=='0'&&!src.areas.has(next))offer(a,next,d,first,2);
  }
  return src.routes=[...result.values()].sort((a,b)=>number(a.net)-number(b.net));
}
/* RIPv2 sans agrégation de classes. Vecteurs à convergence instantanée. */
function major(v){
  let b=+v.split('.')[0];return addr(network(addr(v)+'/'+(b<128?8:b<192?16:24)));
}
function ripGraph(lab){
  if(lab.rip)return lab.rip;
  let map=new Map();
  for(let n of lab.nodes){
    if(!n.power||!capable(n)||!routesOn(n))continue;
    let r=settings(n).rip;if(!r)continue;
    let links=lab.endpoints(n).filter(e=>r.nets.includes(major(e.ip))&&(e.p.startsWith('Loopback')||e.p.startsWith('Vlan')||lab.up(n,e.parent||e.p)));
    let table=new Map(links.map(e=>[network(e.ip),{net:network(e.ip),cost:0}]));
    map.set(n,{n,r,links,table,edges:[]});
  }
  for(let entry of map.values()){
    let r=entry.r;
    for(let e of entry.links){
      if(e.p.startsWith('Loopback')||(r.overrides[e.p]??r.passive))continue;
      for(let hit of lab.send(e,'ff:ff:ff:ff:ff:ff',{quiet:true})){
        let other=map.get(hit.n);
        if(!other||hit.n===entry.n||!other.links.some(x=>x.p===hit.p&&network(x.ip)===network(e.ip)))continue;
        entry.edges.push({peer:other,via:addr(e.ip),p:hit.p});
      }
    }
  }
  for(let i=0;i<15;i++){
    let dirty=false;
    for(let a of map.values())for(let {peer,via,p} of a.edges){
      for(let {net,cost} of a.table.values()){
        if(cost>=15||(peer.table.get(net)?.cost??16)<=cost+1)continue;
        peer.table.set(net,{code:'R',cost:cost+1,net,via,p});dirty=true;
      }
    }
    if(!dirty)break;
  }
  lab.rip=map;return map;
}
function ripText(lab,n){
  let g=ripGraph(lab).get(n);if(!g)return 'RIPv2 inactif.';
  return ['RIPv2 • no auto-summary','Réseaux • '+g.r.nets.join(', '),...g.links.map(e=>e.p+'  '+e.ip+((g.r.overrides[e.p]??g.r.passive)?'  passive':''))].join('\n');
}

function routes(lab,n){
  let direct=lab.endpoints(n).filter(e=>e.p.startsWith('Loopback')||e.p.startsWith('Vlan')||lab.up(n,e.parent||e.p));
  let seen=new Set(),rows=[];
  for(let e of direct){
    let net=network(e.ip);rows.push({net,code:'C',p:e.p});seen.add(net);
  }
  if(routesOn(n)){
    for(let r of n.routes){
      let e=direct.find(e=>inside(r.via,e.ip));if(!e||seen.has(r.net))continue;
      rows.push({...r,p:e.p,code:'S',cost:0});seen.add(r.net);
    }
    if(capable(n)&&settings(n).ospf)for(let r of ospf(lab,n))if(!seen.has(r.net)){rows.push(r);seen.add(r.net)}
    if(capable(n)&&settings(n).rip)for(let r of ripGraph(lab).get(n)?.table.values()||[])if(r.cost&&!seen.has(r.net))rows.push(r);
  }
  return rows.sort((a,b)=>bits(b.net)-bits(a.net));
}
function routeText(lab,n,filter=''){
  if(n.type==='l3'&&!n.routing)return 'Routage IP désactivé.';
  let r=routes(lab,n);
  if(ip(filter))r=r.filter(e=>inside(filter,e.net)).slice(0,1);
  else if(filter)r=r.filter(e=>e.code.startsWith(({static:'S',ospf:'O',rip:'R',connected:'C'})[filter]||'?'));
  return r.map(e=>e.code+'  '+e.net+(e.via?' ['+(e.code==='S'?1:e.code==='R'?120:110)+'/'+e.cost+'] via '+e.via+', ':'  ')+e.p).join('\n')||'Aucune route.';
}
function report(lab,n,cmd){
  const g=topology(lab).get(n);
  if(!g)return 'OSPF inactif. Vérifie le processus, ip routing et les interfaces.';
  let title='OSPF '+g.o.pid+' • ID '+(g.rid||'absent')+' • '+g.neighbors.length+' voisin(s)';
  if(cmd.includes('database'))return [title,...[...topology(lab).values()].filter(a=>a===g||ospf(lab,n).some(r=>r.from===a.rid)||g.neighbors.some(e=>e.b===a)).map(a=>a.rid+' • '+a.n.name+' • '+a.ports.map(e=>e.net+' (zone '+e.area+')').join(', '))].join('\n');
  if(cmd.includes('neighbor'))return [title,...g.neighbors.map(e=>e.b.rid+'  FULL  '+e.b.n.name+'  '+addr(e.peer.ip)+'  '+e.port.p+'  zone '+e.port.area),...g.issues].join('\n');
  if(cmd.includes('interface'))return [title,...g.ports.map(e=>e.p+'  '+e.ip+'  zone '+e.area+'  coût '+e.cost+(e.passive?'  PASSIVE':'  '+g.neighbors.filter(l=>l.port===e).length+' voisin(s)'))].join('\n');
  return [title,'Zones • '+([...g.areas].join(', ')||'—'),...g.issues].join('\n');
}
/* Services, relais et traitement des paquets. */
function poolForServer(n,matchIP){
  let a=settings(n);
  for(let p of Object.values(a.pool))if(p.net&&inside(matchIP,p.net)){
    let start=number(p.net)+1,end=number(p.net)+2**(32-bits(p.net))-2;
    return {start:dot(start),end:dot(end),prefix:bits(p.net),gw:p.gw||'',dns:p.dns||'',exclude:a.exclude};
  }
  if(n.services.dhcp&&ip(n.pool.start)&&inside(matchIP,n.pool.start+'/'+n.pool.prefix))return n.pool;
}
function discover(lab,out){
  let broadcast='ff:ff:ff:ff:ff:ff',info={proto:'DHCP',kind:'Discover',sip:'0.0.0.0',dip:'255.255.255.255'};
  let peers=lab.send(out,broadcast,info).filter(e=>e.ip);
  for(let e of peers){
    let target=e.n,remote=cfg(e.n,e.p).helper,pool=poolForServer(target,addr(e.ip)),relay=false;
    if(!pool&&remote&&routesOn(e.n)){
      try{
        let r=lab.packet(e.n,addr(e.ip),remote,'DHCP','Relais Discover',0,false,new Set());
        target=r.n;pool=poolForServer(target,addr(e.ip));relay=true;
      }catch{continue}
    }
    if(!pool||!ip(pool.start)||!ip(pool.end))continue;
    let used=new Set([pool.gw]);
    for(let n of lab.nodes){
      if(n===out.n)continue;
      for(let v of [n.ip,n.gw,...Object.values(n.ifaces).map(c=>c.ip),...Object.values(n.svis||{}).map(c=>c.ip),...Object.values(settings(n).ifaces).map(c=>c.ip)])if(v)used.add(addr(v));
    }
    for(let i=number(pool.start);i<=number(pool.end);i++){
      let v=dot(i);if(used.has(v))continue;
      let ex=pool.exclude?.find(([a,b])=>number(a)<=i&&i<=number(b));if(ex){i=number(ex[1]);continue}
      let server={...info,sip:relay?remote:addr(e.ip),dip:v,kind:'Offer'};
      if(relay){
        try{lab.packet(target,remote,addr(e.ip),'DHCP','Relais Offer',0,true,new Set())}catch{break}
      }
      if(!lab.send(e,out.mac,server).some(x=>x.n===out.n))break;
      lab.send(out,broadcast,{...info,kind:'Request'});lab.send(e,out.mac,{...server,kind:'ACK'});
      Object.assign(out.n,{ip:v+'/'+pool.prefix,gw:pool.gw||'',dns:pool.dns||''});lab.arp.clear();
      lab.leases.set(out.n.id,{server:target.id,ip:v});return 'DHCP • '+out.n.ip+' attribuée par '+target.name+'.';
    }
  }
  throw Error('DHCP • Vérifie la plage, le VLAN, le relais et le chemin retour.');
}
function checkACL(lab,n,p,dir,sip,dip,proto,reply){
  let k=cfg(n,p)[dir];
  if(k&&settings(n).acl[k])check(allowed(n,k,sip,dip,proto,reply,lab),n.name+' • ACL '+k+' sur '+p+' '+dir+' • '+proto+' refusé.');
}
function incoming(lab,n,p,s,d,proto,reply,session){
  if(!p)return [s,d];
  checkACL(lab,n,p,'in',s,d,proto,reply);
  if(n.type!=='router'||cfg(n,p).nat!=='outside')return [s,d];
  let prev=session.translations?.get(n.id);
  if(reply&&prev?.global===d)d=prev.local;
  else{
    let t=settings(n).nat.find(x=>x.global===d);
    if(t){d=t.local;lab.translations.set(n.id+'/'+proto+'/'+d,{n:n.id,proto,...t})}
  }
  return [s,d];
}
function outgoing(lab,n,inp,out,s,d,proto,reply,session){
  let a=settings(n);
  if(n.type==='router'&&inp&&cfg(n,inp).nat==='inside'&&cfg(n,out).nat==='outside'){
    let t=a.nat.find(x=>x.local===s);
    if(!t&&a.overload&&a.overload.p===out&&allowed(n,a.overload.list,s,d,proto,reply,lab)){
      let e=lab.endpoints(n).find(e=>e.p===out);
      if(e)t={local:s,global:addr(e.ip)};
    }
    if(t){
      session.translations??=new Map();session.translations.set(n.id,t);
      lab.translations.set(n.id+'/'+proto+'/'+s,{n:n.id,proto,...t});s=t.global;
    }
  }
  checkACL(lab,n,out,'out',s,d,proto,reply);return s;
}
function overview(lab,n,kind){
  if(kind==='tree'){
    return Object.keys(n.vlans).map(v=>{
      let row=tree(lab,v).get(n);if(!row)return '';
      let lines=['VLAN '+v+' • Racine '+row.root.name+' • coût '+row.cost];
      for(let p of ports(n))if(lab.up(n,p)&&admits(n,p,v))lines.push(p+'  '+(row.blocked.has(p)?'Altn BLK':row.port===p?'Root FWD':'Desg FWD'));
      return lines.join('\n');
    }).join('\n');
  }
  if(kind==='security')return ports(n).filter(p=>cfg(n,p).security).map(p=>{
    let x=cfg(n,p),k=n.id+'/'+p,macs=[...(lab.secureMac.get(k)||x.macs||[])];
    return p+'  '+(lab.errDisabled.has(k)?'err-disabled':'secure')+'  '+macs.length+'/'+(x.max||1)+'  '+(x.violation||'shutdown')+'  violations '+(lab.violations.get(k)||0)+'\n'+macs.join(' ');
  }).join('\n')||'Aucun port sécurisé.';
  if(kind==='nat')return [...lab.translations.values()].filter(e=>e.n===n.id).map(t=>t.proto+'  '+t.local+' → '+t.global).join('\n')||'Aucune traduction observée.';
  if(kind==='acl')return Object.entries(settings(n).acl).flatMap(([k,rules])=>rules.map((r,i)=>k+' '+r.text+' ('+(lab.counters.get(n.id+':'+k+':'+i)||0)+' correspondances)')).join('\n')||'Aucune ACL.';
  if(kind==='dhcp')return [...lab.leases].filter(([id,x])=>x.server===n.id&&lab.get(id)?.ip&&addr(lab.get(id).ip)===x.ip).map(([id,x])=>x.ip+'  '+lab.get(id).name).join('\n')||'Aucun bail observé.';
}
function extraHelp(n){
  let a=[];
  if(capable(n))a.push('RIPv2 • router rip | version 2 | no auto-summary | network 10.0.0.0 | show ip route rip','OSPFv2 • router ospf 1 | router-id 1.1.1.1','network 10.0.0.0 0.0.0.255 area 0','passive-interface default | no passive-interface Gi0/0','ip ospf cost 10 | ip ospf 1 area 0 | default-information originate','show ip ospf neighbor | show ip ospf interface | show ip ospf database','show ip route ospf | show ip protocols | interface Loopback0','ip dhcp excluded-address DÉBUT FIN | ip dhcp pool NOM','network RÉSEAU MASQUE | default-router IP | dns-server IP','ip helper-address IP | show ip dhcp binding','access-list 10 permit RÉSEAU WILDCARD','access-list 101 permit tcp any host IP eq 80','ip access-group 101 in | show access-lists');
  if(n.type==='router')a.push('interface Gi0/0.10 | encapsulation dot1Q 10','ip nat inside | ip nat outside','ip nat inside source list 10 interface Gi0/1 overload','ip nat inside source static IP_PRIVÉE IP_PUBLIQUE','show ip nat translations');
  if(switching(n))a.push('spanning-tree vlan 1 root primary | spanning-tree cost 10','show spanning-tree | switchport trunk native vlan 99','switchport port-security | switchport port-security maximum 1','switchport port-security mac-address sticky','switchport port-security violation shutdown|restrict|protect','show port-security | show interfaces status');
  return a.length?'\n'+a.join('\n'):'';
}
function command(lab,n,ctx,c){
  if(!iosDevice(n))return;
  let m;
  if(/^show (?:ip )?access-lists?/.test(c))return overview(lab,n,'acl');
  if(c==='show ip nat translations'||c==='show ip nat statistics')return overview(lab,n,'nat');
  if(c==='clear ip nat translation *'){for(let [k,x] of lab.translations)if(x.n===n.id)lab.translations.delete(k);return ''}
  if(c==='show ip dhcp binding')return overview(lab,n,'dhcp');
  if(c==='show ip dhcp pool')return emit(settings(n)).filter(l=>/dhcp|^ network .* \d+\.\d+\.\d+\.\d+$|default-router|dns-server/.test(l)).join('\n')||'Aucune plage.';
  if(switching(n)){
    if(/^show spanning-tree(?: vlan \d+)?$/.test(c)){
      let s=overview(lab,n,'tree');return c==='show spanning-tree'?s:s.split(/\n(?=VLAN )/).find(x=>x.startsWith('VLAN '+c.split(' ').pop()+' '))||'VLAN absent.';
    }
    if(c.startsWith('show port-security'))return overview(lab,n,'security');
    if(/^show int(?:erfaces)? status$/.test(c))return ports(n).map(p=>p.padEnd(8)+(lab.errDisabled.has(n.id+'/'+p)?'err-disabled':n.ifaces[p].down?'disabled':lab.up(n,p)?'connected':'notconnect')+'  '+(n.ifaces[p].mode==='access'?n.ifaces[p].vlan:n.ifaces[p].mode)).join('\n');
    if((m=c.match(/^no vlan (\d+)$/))){let v=integer(m[1],2,4094);delete n.vlans[v];lab.clear();return ''}
  }
  if(capable(n)){
    if(c==='show ip protocols'||c==='show ip rip database'){
      let parts=[];if(c==='show ip protocols'&&settings(n).ospf)parts.push(report(lab,n,c));
      if(settings(n).rip)parts.push(ripText(lab,n),routeText(lab,n,'rip'));
      return parts.join('\n')||'Aucun protocole dynamique actif.';
    }
    if(/^show ip ospf(?: (?:neighbors?|interface|database)(?: .*)?)?$/.test(c)||c==='show ip protocols')return report(lab,n,c);
    if(/^clear ip ospf process$/.test(c)){lab.ls=null;return report(lab,n,c)}
    if((m=c.match(/^show ip (?:route|ro)(?: (\S+))?$/)))return routeText(lab,n,m[1]);
  }
  if(['exit','end'].includes(c)&&['virtual','pool','ospf','rip'].includes(ctx.mode)){ctx.mode=c==='end'?'enable':'config';return ''}
  if(!/^(?:no )?(?:router ospf|router rip|auto-summary|version 2|router-id|network |passive-interface |default-information |ip ospf|ip dhcp |ip helper-|ip access-|ip nat |access-list |default-router |dns-server |int(?:erface)? |encapsulation |spanning-tree |switchport trunk native|switchport port-security|shut|ip add)/.test(c))return;
  let a=clone(settings(n));
  if(edit(n,a,ctx,c)){save(n,a);lab.clear();return ''}
}
function setOspf(n,lines){
  let a=clone(settings(n)),ctx={mode:'config'};
  a.ospf=null;
  for(let t of lines){
    let line=t.trim().toLowerCase().replace(/\s+/g,' ');if(!line)continue;
    check(/^(?:router ospf |router-id |network |(?:no )?passive-interface |default-information originate)/.test(line)&&edit(n,a,ctx,line),'Commande OSPF invalide • '+line);
  }
  for(let x of Object.values(a.ifaces))if(x.pid!==a.ospf?.pid){delete x.area;delete x.pid}
  save(n,a);
}
function getOspf(n){
  let a=settings(n);if(!a.ospf)return '';
  let lines=emit({...fresh(),ospf:a.ospf});return lines.slice(0,-1).map(l=>l.trim()).join('\n');
}
function validate(n){if(n.advanced!=null){check(iosDevice(n),'Réglage IOS incompatible.');save(n,settings(n))}}
Object.assign(Net,{settings,cfg,blocked,tree,secure,virtual,capable,topology,ospf,routes,routeText,report,discover,incoming,outgoing,overview,extraHelp,command,setOspf,getOspf,validate,inside});
})();
