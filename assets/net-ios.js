/* Scripts de configuration IPv4 pour équipements IOS simulés. */
(()=>{
'use strict';
const {ports,addr,bits,mask,switching}=Net;
const iosDevice=n=>switching(n)||n.type==='router';
const slug=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9-]+/g,'-').replace(/^-+|-+$/g,'');
const iosName=n=>((/^[A-Za-z]/.test(slug(n.name))?'':'Lab-')+(slug(n.name)||'Device')).slice(0,40).replace(/-+$/,'');
const ipCommand=v=>' ip address '+addr(v)+' '+mask(bits(v));
const full=p=>p.replace(/^Fa/,'FastEthernet').replace(/^Gi/,'GigabitEthernet');
function ranges(ids){
  let a=[...new Set(ids)].sort((a,b)=>a-b),parts=[];
  for(let i=0;i<a.length;i++){let start=a[i];while(a[i+1]===a[i]+1)i++;parts.push(start+(start===a[i]?'':'-'+a[i]))}
  return parts;
}
function ios(n,lab){
  if(!iosDevice(n))throw Error('Choisis un switch ou un routeur.');
  let sw=switching(n),l3=n.type==='l3',a=['enable','configure terminal','hostname '+iosName(n)];
  if(n.dns)a.push('ip name-server '+n.dns);
  if(l3)a.push(n.routing?'ip routing':'no ip routing');
  if(sw){
    for(let [v,name] of Object.entries(n.vlans)){
      if(v==='1')continue;
      a.push('vlan '+v,' name '+(slug(name).slice(0,32)||'VLAN'+v),' exit');
    }
    if(n.gw&&!n.routing)a.push('ip default-gateway '+n.gw);
  }
  for(const p of ports(n)){
    const c=n.ifaces[p];
    if(lab&&!lab.wire(n,p)&&!c.down&&!c.description&&!c.ip&&c.mode==='access'&&c.vlan===1)continue;
    a.push('interface '+full(p));
    if(c.description)a.push(' description '+c.description.replace(/[\x00-\x1f?\u2028\u2029]/g,' '));
    if(sw&&c.mode!=='routed'){
      a.push(' switchport mode '+c.mode);
      if(c.mode==='access')a.push(' switchport access vlan '+c.vlan);
      else{
        let lines=[''];
        for(let v of ranges(c.allowed)){
          if(lines.at(-1).length>135)lines.push('');
          let i=lines.length-1;lines[i]+=(lines[i]?',':'')+v;
        }
        lines.forEach((s,i)=>a.push(' switchport trunk allowed vlan '+(i?'add ':'')+(s||'all')));
      }
    }else{
      if(l3)a.push(' no switchport');
      if(c.ip)a.push(ipCommand(c.ip));
    }
    a.push(c.down?' shutdown':' no shutdown',' exit');
  }
  if(sw){
    const interfaces=l3?n.svis:(n.ip||n.sviDown?{[n.svi]:{ip:n.ip,down:n.sviDown}}:{});
    for(const [v,e] of Object.entries(interfaces)){
      a.push('interface Vlan'+v);
      if(e.ip)a.push(ipCommand(e.ip));
      a.push(e.down?' shutdown':' no shutdown',' exit');
    }
    if(n.mirror.src&&n.mirror.dst)a.push('monitor session 1 source interface '+full(n.mirror.src),'monitor session 1 destination interface '+full(n.mirror.dst));
  }
  for(let r of n.routes)a.push('ip route '+addr(r.net)+' '+mask(bits(r.net))+' '+r.via);
  a.push(...(n.advanced||[]),...Net.v6Config(n),'end');return a.join('\r\n')+'\r\n';
}
function plan(lab){
  const rows=[['Équipement','Interface','Adresse IPv4','Préfixe','Masque','Passerelle','VLAN','IPv6 / préfixe','Passerelle IPv6']];
  for(let n of lab.nodes){
    function row(p,v,tag=''){if(v)rows.push([n.name,p,addr(v),bits(v),mask(bits(v)),n.gw,tag,'',''])}
    row(n.type==='switch'?'Vlan'+n.svi:ports(n)[0],n.ip,n.type==='switch'?n.svi:'');
    for(let [p,e] of Object.entries(n.ifaces))row(p,e.ip);
    for(let [p,e] of Object.entries(Net.settings(n).ifaces))if(e.ip)row(p,e.ip,e.tag||'');
    for(let [p,ip6] of Object.entries(n.v6?.addresses||{}))rows.push([n.name,p,'','','','','',ip6,n.v6.gw]);
    for(let [v,e] of Object.entries(n.svis||{}))row('Vlan'+v,e.ip,v);
  }
  return '\ufeff'+rows.map(r=>r.map(v=>'"'+String(v).replace(/^\s*[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"').join(';')).join('\r\n');
}
function iosFiles(lab){
  let files=lab.nodes.filter(iosDevice).map((n,i)=>[String(i+1).padStart(2,'0')+'-'+iosName(n)+'.cfg',ios(n,lab)]);
  files.push(['plan-IP.csv',plan(lab)]);return files;
}
Object.assign(Net,{ios,iosDevice,iosName,iosFiles});
})();
