/* IPv6 unicast • adressage statique, découverte des voisins et ICMPv6 */
(()=>{
'use strict';
const {check,addr,ports,host,switching,capable,settings,clone,portName}=Net;
const supported=n=>host(n)||capable(n)||n.type==='switch';
function parse(s){
  check(typeof s==='string'&&s.length>1&&s.length<=39&&/^[0-9a-f:]+$/i.test(s),'Adresse IPv6 invalide.');
  const pieces=s.toLowerCase().split('::'),parts=t=>t?t.split(':'):[];
  let hi=parts(pieces[0]),lo=parts(pieces[1]),missing=8-hi.length-lo.length;
  check((pieces.length===1&&missing===0||pieces.length===2&&missing>0)&&hi.concat(lo).every(x=>/^[a-f0-9]{1,4}$/.test(x)),'Adresse IPv6 incorrecte.');
  return hi.concat(Array(missing).fill('0'),lo).reduce((a,v)=>(a<<16n)+BigInt('0x'+v),0n);
}
function format(i){
  let a=Array.from({length:8},(_,k)=>Number((i>>BigInt(112-16*k))&65535n).toString(16)),start=-1,len=1;
  for(let k=0;k<8;){if(a[k]!=='0'){k++;continue}let j=k;while(a[k]==='0')k++;if(k-j>len){len=k-j;start=j}}
  return start<0?a.join(':'):a.slice(0,start).join(':')+'::'+a.slice(start+len).join(':');
}
function unicast(s){
  let v=parse(s);check(v!==0n&&v>>120n!==255n,'Adresse unicast IPv6 attendue.');return format(v);
}
function subnet(s,route=false){
  check(typeof s==='string'&&/\/\d{1,3}$/.test(s)&&s.split('/').length===2,'Précise le préfixe IPv6, par exemple /64.');
  let b=+s.split('/')[1];check(b>=Number(!route)&&b<=128,'Préfixe IPv6 invalide.');
  let k=BigInt(128-b);
  return (route?format(parse(addr(s))>>k<<k):unicast(addr(s)))+'/'+b;
}
function has(net,ip){let k=BigInt(128-Number(net.split('/')[1]));return (parse(addr(net))>>k)===(parse(ip)>>k)}
const empty=()=>({addresses:{},gw:'',routing:false,routes:[]});
function validate6(n,v){
  check(supported(n)&&v&&typeof v==='object'&&v.addresses&&Array.isArray(v.routes)&&v.routes.length<=512,'Configuration IPv6 incorrecte.');
  let a=empty();a.routing=capable(n)&&v.routing===true;
  for(let [p,ip] of Object.entries(v.addresses)){
    check(ports(n).includes(p)||/^Vlan[1-9]\d{0,3}$/.test(p)&&switching(n)||/^(?:Loopback\d+|Gi0\/[0-3]\.\d+)$/.test(p)&&capable(n),'Interface IPv6 inconnue.');
    a.addresses[p]=subnet(ip);
  }
  if(v.gw)a.gw=unicast(v.gw);
  for(let e of v.routes)a.routes.push({net:subnet(e.net,true),via:unicast(e.via)});
  return a;
}
function ends(lab,n){
  if(!n.v6||!n.power)return [];
  let out=[];
  for(let [p,ip] of Object.entries(n.v6.addresses)){
    let parent=p.split('.')[0],c=settings(n).ifaces[p],tag=null;
    if(p.startsWith('Vlan')){
      let v=+p.slice(4);
      if(n.type==='l3'?!lab.sviUp(n,v):n.svi!==v||n.sviDown)continue;
    }else if(p.startsWith('Loopback')){if(!c||c.down)continue}
    else{
      if(!lab.up(n,parent)||n.type==='l3'&&n.ifaces[parent].mode!=='routed')continue;
      if(p.includes('.')){if(!c?.tag||c.down)continue;tag=c.native?null:c.tag}
    }
    out.push({n,p,parent,tag,ip,mac:lab.macOf(n,parent)});
  }
  return out;
}
function routes(lab,n){
  let list=ends(lab,n).map(e=>({code:'C',net:subnet(e.ip,true),e}));
  for(let r of n.v6?.routes||[]){
    let e=ends(lab,n).find(e=>has(e.ip,r.via));if(e)list.push({...r,e,code:'S'});
  }
  if(n.v6?.gw){let e=ends(lab,n).find(e=>has(e.ip,n.v6.gw));if(e)list.push({code:'S',net:'::/0',via:n.v6.gw,e})}
  return list.sort((a,b)=>+b.net.split('/')[1]-Number(a.net.split('/')[1]));
}
function route(lab,n,d){
  let r=routes(lab,n).find(r=>has(r.net,d));check(r,n.name+' • Aucune route IPv6 vers '+d+'.');return r;
}
function hop(lab,e,target){
  const k=e.n.id+' '+e.p+' '+target;
  if(lab.nd.has(k))return lab.nd.get(k);
  let group='33:33:ff:'+parse(target).toString(16).padStart(6,'0').slice(-6).match(/../g).join(':');
  let peers=lab.send(e,group,{proto:'NDP',v6:true,kind:'Neighbor Solicitation',sip:addr(e.ip),dip:target,ttl:255}).filter(x=>addr(x.ip)===target);
  check(peers.length===1,peers.length?'Adresse IPv6 en double.':'NDP sans réponse pour '+target+'.');
  let peer=peers[0];
  let back=lab.send(peer,e.mac,{proto:'NDP',v6:true,kind:'Neighbor Advertisement',sip:target,dip:addr(e.ip),ttl:255});
  check(back.some(x=>x.n===e.n),'Réponse NDP perdue.');
  lab.nd.set(k,peer.mac);lab.nd.set(peer.n.id+' '+peer.p+' '+addr(e.ip),e.mac);return peer.mac;
}
function travel(lab,start,s,d,reply){
  let n=start,path=[],visited=new Set(),ttl=64;
  while(path.length<32){
    check(!visited.has(n),'Boucle de routage IPv6.');visited.add(n);path.push(n.name);
    if(ends(lab,n).some(e=>addr(e.ip)===d))return {n,path,ttl};
    if(n!==start){check(capable(n)&&n.v6?.routing,n.name+' • Active ipv6 unicast-routing.');ttl--}
    let {e,via}=route(lab,n,d),mac=hop(lab,e,via||d);
    let next=lab.send(e,mac,{proto:'ICMPv6',kind:reply?'Echo Reply':'Echo Request',v6:true,sip:s,dip:d,ttl,size:32}).find(x=>x.mac===mac);
    check(next,'Aucun voisin IPv6.');n=next.n;
  }
  throw Error('Trop de sauts IPv6.');
}
function ping6(lab,n,s){
  let before=lab.serial;
  try{
    let d=unicast(s),same=ends(lab,n).some(e=>addr(e.ip)===d),src=same?d:addr(route(lab,n,d).e.ip);
    let out=travel(lab,n,src,d,false);check(out.n.icmp,'Réponse ICMPv6 désactivée.');
    let back=travel(lab,out.n,d,src,true);check(back.n===n,'Retour IPv6 incohérent.');
    return {ok:true,peer:out.n,frames:lab.serial-before,path:out.path,ttl:back.ttl,text:'Réponse de '+d+' • Hop Limit '+back.ttl};
  }catch(e){return {ok:false,text:e.message,frames:lab.serial-before}}
}
function ipv6Table(lab,n){
  return routes(lab,n).map(r=>r.code+'  '+r.net+'  '+(r.via?'via '+r.via+'  ':'')+r.e.p).join('\n')||'Aucune route IPv6.';
}
function v6Config(n){
  let v=n.v6;if(!v)return [];
  let out=[];if(v.routing)out.push('ipv6 unicast-routing');
  for(let [p,x] of Object.entries(v.addresses))out.push('interface '+p.replace(/^Gi/,'GigabitEthernet').replace(/^Fa/,'FastEthernet'),' ipv6 address '+x,' exit');
  if(v.gw)out.push('ipv6 default-gateway '+v.gw);
  for(let r of v.routes)out.push('ipv6 route '+r.net+' '+r.via);
  return out;
}
function v6Command(lab,n,ctx,c){
  if(!supported(n))return;
  let m,del=c.startsWith('no '),line=del?c.slice(3):c;
  if((m=c.match(/^(ping6|ping|traceroute|tracert)(?: -6| ipv6)? ([a-f0-9:]*:[a-f0-9:]*)$/))){
    let r=ping6(lab,n,m[2]);return r.ok&&c.startsWith('tr')?r.path.join(' → '):r.text;
  }
  if(['show ipv6 route','ip -6 route'].includes(c))return ipv6Table(lab,n);
  if(['show ipv6 neighbors','ip -6 neigh'].includes(c))return [...lab.nd].filter(([k])=>k.startsWith(n.id+' ')).map(([k,v])=>k.slice(n.id.length+1)+'  '+v).join('\n')||'Cache NDP vide.';
  if(['show ipv6 interface brief','show ipv6 int br','ip -6 addr','ip -6 a'].includes(c))return Object.entries(n.v6?.addresses||{}).map(([p,v])=>p+'  '+v+'  '+(ends(lab,n).some(e=>e.p===p)?'up':'down')).join('\n')||'Aucune IPv6.';
  if(!/^(ipv6 |ip -6 )/.test(line))return;
  let v=clone(n.v6||empty());
  if(line==='ipv6 unicast-routing'&&capable(n))v.routing=!del;
  else if((m=line.match(/^ipv6 route (\S+) (\S+)$/))&&capable(n)){
    let net=subnet(m[1],true),via=unicast(m[2]);v.routes=v.routes.filter(r=>r.net!==net);if(!del)v.routes.push({net,via});
  }else if((m=line.match(/^(?:ipv6 default-gateway|ip -6 route (?:add|replace) default via) (\S+)$/)))v.gw=del?'':unicast(m[1]);
  else if((m=line.match(/^(?:ipv6 address|ip -6 addr (?:add|replace))(?: (\S+))?(?: dev (?:eth0|fa0))?$/))){
    let p=host(n)?ports(n)[0]:ctx.mode==='virtual'?ctx.virtual:ctx.mode==='svi'?'Vlan'+(n.type==='l3'?ctx.svi:n.svi):ctx.mode==='iface'&&ctx.ps.length===1?ctx.ps[0]:null;
    check(p&&(!switching(n)||p.startsWith('Vlan')||n.ifaces[p]?.mode==='routed'||p.startsWith('Loopback')),'Choisis une interface routée.');
    if(del)delete v.addresses[p];else v.addresses[p]=subnet(m[1]);
  }else return;
  n.v6=validate6(n,v);lab.clear();return '';
}
Object.assign(Net,{ends6:ends,ping6,validate6,v6Command,v6Config,ipv6Table,subnet6:subnet});
})();
