/* Console locale. Les commandes n'utilisent ni le réseau ni le système de la machine hôte. */
(() => {
'use strict';
const {switching,ports,host,router,ip,addr,bits,cidr,mask,prefix,address,network,idVlan,vlanList,portName,check,snapshot,clone}=Net;
function ipv4(v){check(ip(v),'Adresse IPv4 invalide.');return v}
function poolFor(start,end,m,gw,dns){
  let p=prefix(m),a=ipv4(start)+'/'+p,b=ipv4(end)+'/'+p;
  const number=v=>v.split('.').reduce((n,x)=>n*256+Number(x),0);
  check(p>=1&&p<=30&&network(a)===network(b)&&number(end)>=number(start)&&number(end)-number(start)<4096,'Plage DHCP invalide ou supérieure à 4 096 adresses.');
  check(number(start)>number(addr(network(a)))&&number(end)<number(addr(network(a)))+2**(32-p)-1,'Exclus les adresses de réseau et de diffusion de la plage DHCP.');
  if(gw)check(network(ipv4(gw)+'/'+p)===network(a),'Passerelle hors du sous-réseau DHCP.');
  if(dns)ipv4(dns);return {start,end,prefix:p,gw,dns};
}
function config(n){
  const a=['hostname '+n.name];
  if(host(n)){
    if(n.v6)a.push('IPv6 '+(n.v6.addresses[ports(n)[0]]||'—'),'Passerelle IPv6 '+(n.v6.gw||'—'));
    a.push('IPv4 '+(n.ip||'—'),'Passerelle '+(n.gw||'—'),'DNS '+(n.dns||'—'),'ICMP '+(n.icmp?'on':'off'));
    for(let [k,v] of Object.entries(n.services))a.push(k+' '+(v?'on':'off'));
    if(n.pool.start)a.push('dhcp pool '+Object.values(n.pool).join(' '));
    for(let [k,v] of Object.entries(n.records))a.push('dns record '+k+' '+v);
    return a.join('\n');
  }
  if(switching(n)){
    for(let [id,v] of Object.entries(n.vlans))a.push('vlan '+id,' name '+v);
    if(n.type==='l3'){
      a.push(n.routing?'ip routing':'no ip routing');
      for(const [id,e] of Object.entries(n.svis)){
        a.push('interface Vlan'+id);
        if(e.ip)a.push(' ip address '+addr(e.ip)+' '+mask(bits(e.ip)));
        a.push(e.down?' shutdown':' no shutdown');
      }
    }else{
    a.push('interface Vlan'+n.svi);if(n.ip)a.push(' ip address '+addr(n.ip)+' '+mask(bits(n.ip)));
    if(n.sviDown)a.push(' shutdown');
    }
    if(n.gw)a.push('ip default-gateway '+n.gw);
  }
  for(let p of ports(n)){
    let c=n.ifaces[p];a.push('interface '+p);
    if(c.description)a.push(' description '+c.description);
    if(c.mode==='routed')a.push(' no switchport');
    if(c.ip)a.push(' ip address '+addr(c.ip)+' '+mask(bits(c.ip)));
    if(switching(n)&&c.mode!=='routed'){
      a.push(' switchport mode '+c.mode);
      if(c.mode==='access')a.push(' switchport access vlan '+c.vlan);
      else if(c.allowed.length)a.push(' switchport trunk allowed vlan '+c.allowed.join(','));
    }
    if(c.down)a.push(' shutdown');
  }
  if(n.mirror.src)a.push('monitor session 1 source interface '+n.mirror.src);
  if(n.mirror.dst)a.push('monitor session 1 destination interface '+n.mirror.dst);
  for(let r of n.routes)a.push('ip route '+addr(r.net)+' '+mask(bits(r.net))+' '+r.via);
  for(let r of n.policy)a.push('rule '+r.join(' '));
  if(n.dns)a.push('ip name-server '+n.dns);a.push(...(n.advanced||[]),...Net.v6Config(n));return a.join('\n');
}
function help(n){
  let common='ping IP | traceroute IP | arp -a | arp -d *\nhostname NOM | power off | clear';
  if(host(n))return common+'\ntftp IP get|put FICHIER\nipconfig /all | ipconfig /renew | ipconfig /release\nping -n 4 -l 1000 IP | ping -t IP (Ctrl+C)\nip addr add IP/24 dev eth0 | ip route add default via IP\nip addr | ip route | dhclient | ip neigh\ndns server IP | nslookup NOM | dig NOM | curl http://NOM | ssh HÔTE\ndns record NOM IP | dhcp pool DÉBUT FIN PRÉFIXE PASSERELLE DNS\nsystemctl start|stop|status nginx|bind9|isc-dhcp-server|sshd\napt install PAQUET | service list | pwd | ls | cd | mkdir\ntouch | echo TEXTE > FICHIER | cat | cp | mv | rm';
  let base='copy running-config tftp: | copy startup-config tftp:\nenable | configure terminal | exit | end\nshow running-config | show startup-config | show ip interface brief\nshow arp | show interfaces | show cdp neighbors\ninterface '+ports(n)[0]+' | description TEXTE | shutdown | no shutdown\ncopy running-config startup-config | write memory | reload\nip name-server IP | dir nvram: | erase startup-config\n'+common;
  if(switching(n))return base+(n.type==='l3'?'\nip routing | no ip routing | no switchport | switchport\nshow ip route | ip route RÉSEAU MASQUE PASSERELLE\nno interface vlan ID | show interfaces vlan ID':'')+'\nvlan ID | name NOM | show vlan brief\ninterface range Fa0/1 - 4 | switchport mode access|trunk\nswitchport access vlan ID | switchport trunk allowed vlan 10,20\nshow interfaces trunk | show mac address-table | clear mac address-table dynamic\ninterface vlan ID | ip address IP MASQUE | ip default-gateway IP\nmonitor session 1 source interface Fa0/1\nmonitor session 1 destination interface Fa0/2\nshow monitor session 1 | no monitor session 1';
  return base+'\nip address IP MASQUE | no ip address\nip route RÉSEAU MASQUE PASSERELLE | show ip route'+(n.type==='firewall'?'\nrule allow|deny SOURCE DESTINATION ICMP|HTTP|HTTPS|DNS|SSH|ANY\nshow rules | no rule NUMÉRO':'');
}
function path(n,v){
  let parts=[];for(let s of (v.startsWith('/')?v:n.cwd+'/'+v).split('/')){
    if(s==='..')parts.pop();else if(s&&s!=='.')parts.push(s);
  }
  let p='/'+parts.join('/');check(p.length<500&&!/[\\\x00-\x1f]/.test(p),'Chemin invalide.');return p;
}
function linux(n,c){
  let m;
  if(c==='pwd')return n.cwd;
  if(/^ls( -l?a?)?$/.test(c))return [...n.dirs,...Object.keys(n.files)].filter(p=>p!=='/'&&(p.slice(0,p.lastIndexOf('/'))||'/')===n.cwd).map(p=>p.split('/').pop()+(n.dirs.includes(p)?'/':'')).join('  ');
  if(c==='cd')c='cd /home/lab';
  if((m=c.match(/^echo (.*?) (>>?) (\S+)$/))){
    let p=path(n,m[3]);check(!n.dirs.includes(p),'C’est un dossier.');
    n.files[p]=(m[2]==='>>'?n.files[p]||'':'')+m[1].replace(/^(['"])(.*)\1$/,'$2')+'\n';return '';
  }
  if((m=c.match(/^(cd|mkdir|touch|cat|rm|cp|mv) (\S+)(?: (\S+))?$/))){
    let [,op,f,t]=m,p=path(n,f);
    if(op==='cd'){check(n.dirs.includes(p),'Dossier absent.');n.cwd=p;return ''}
    if(op==='mkdir'){if(!n.dirs.includes(p))n.dirs.push(p);return ''}
    if(op==='touch'){n.files[p]??='';return ''}
    check(Object.hasOwn(n.files,p),'Fichier absent.');
    if(op==='cat')return n.files[p];
    if(op!=='rm'){check(t,'Destination manquante.');let dest=path(n,t);check(dest!==p,'Même fichier.');n.files[dest]=n.files[p]}
    if(op!=='cp')delete n.files[p];return '';
  }
  if((m=c.match(/^apt(?:-get)? install (.+)$/))){
    let list=m[1].split(' ').filter(x=>x!=='-y');check(list.every(x=>/^[\w.+-]+$/.test(x)),'Paquet invalide.');
    n.packages=[...new Set([...n.packages,...list])];return 'Installation simulée • '+list.join(', ');
  }
  if((m=c.match(/^systemctl (start|stop|status|enable|restart) ([\w-]+)(?:\.service)?$/))){
    let svc=({nginx:'http',apache2:'http',bind9:'dns',named:'dns','isc-dhcp-server':'dhcp',sshd:'ssh'})[m[2]]||m[2];
    check(Object.hasOwn(n.services,svc),'Service inconnu.');
    if(m[1]!=='status')n.services[svc]=m[1]!=='stop';
    return svc+' • '+(n.services[svc]?'actif':'arrêté');
  }
  if(['service list','show services'].includes(c))return Object.entries(n.services).map(([k,v])=>k+' • '+(v?'actif':'arrêté')).join('\n')+'\nPaquets • '+n.packages.join(', ');
}
function selectPorts(n,s){
  let list=[];
  for(let part of s.split(',')){
    let [first,last,...extra]=part.trim().split('-'),p=portName(n,first);
    check(p&&!extra.length,'Interface inconnue. Utilise show ip interface brief.');
    if(!last){list.push(p);continue}
    let q=portName(n,last)||portName(n,p.replace(/\d+$/,last.trim()));
    check(q&&ports(n).indexOf(q)>=ports(n).indexOf(p),'Plage de ports invalide.');
    list.push(...ports(n).slice(ports(n).indexOf(p),ports(n).indexOf(q)+1));
  }
  return [...new Set(list)];
}
function parsePing(c){
  let v=c.split(' ').slice(1),size=32,count=1,dest='',repeat=false;
  while(v.length){
    let a=v.shift();if(a==='-t'){repeat=true;continue}
    if(['-l','-s','-c','-n'].includes(a)){
      let k=+v.shift();check(Number.isInteger(k)&&k>=1,'Argument de ping invalide.');
      if(['-c','-n'].includes(a))count=k;else size=k;continue;
    }
    check(!dest&&!a.startsWith('-'),'Utilise ping [-n nombre] [-l taille] IP.');dest=a;
  }
  check(dest&&count<=20&&size<=1472,'Indique une cible, 1 à 20 essais et au plus 1 472 octets.');
  return {dest,size,count,repeat};
}
function pushTftp(lab,n,target,name,source){
  check(/^[\w-][\w.-]{0,100}$/.test(name),'Nom de fichier invalide.');
  let r=lab.test(n,target,'TFTP',0);check(r.ok,r.text);
  const from=source==='startup'?{...n,...n.startup}:n;
  r.peer.files['/srv/tftp/'+name]=Net.ios(from,lab);
  for(let d of ['/srv','/srv/tftp'])if(!r.peer.dirs.includes(d))r.peer.dirs.push(d);
  return '[OK] '+name+' enregistré sur '+r.peer.name+' dans /srv/tftp.';
}
class ConsoleLab{
  constructor(lab){this.lab=lab;this.modes=new Map()}
  context(n){if(!this.modes.has(n.id))this.modes.set(n.id,{mode:'exec'});return this.modes.get(n.id)}
  prompt(n){return n.name+(host(n)?(n.type==='pc'?'>':' $'):({exec:'>',enable:'#',config:'(config)#',iface:'(config-if)#',vlan:'(config-vlan)#',svi:'(config-if)#',virtual:'(config-if)#',pool:'(dhcp-config)#',ospf:'(config-router)#',rip:'(config-router)#'})[this.context(n).mode])}
  execute(n,raw){
    try{return {text:this.run(n,raw.trim().replace(/\s+/g,' '))??'',ok:true}}
    catch(e){return {text:e.message,ok:false}}
  }
  run(n,c){
    let lab=this.lab,ctx=this.context(n),m,sw=switching(n),l3=n.type==='l3';
    const clear=()=>{lab.clear();return ''};
    if(/^power (on|off)$/i.test(c)){n.power=c.toLowerCase().endsWith('on');return clear()}
    check(n.power,'Équipement éteint. Saisis power on.');
    if(c==='help'||c==='?')return help(n)+Net.extraHelp(n)+(n.type==='firewall'?'':host(n)?'\nip -6 addr add IP/64 dev eth0 | ip -6 route add default via IP | ping -6 IP':'\nipv6 address IP/64 | ipv6 unicast-routing | ipv6 route PRÉFIXE SAUT\nshow ipv6 route | show ipv6 interface brief | show ipv6 neighbors | ping ipv6 IP');
    if(ctx.transfer){
      const t=ctx.transfer;
      if(c==='cancel'||c==='exit'){delete ctx.transfer;return 'Copie annulée.'}
      if(!t.ip){t.ip=ipv4(c);return 'Nom du fichier de destination ['+t.file+'] ?'}
      delete ctx.transfer;
      return pushTftp(lab,n,t.ip,c||t.file,t.source);
    }
    if(!c||c.startsWith('!')||c==='clear'||c==='cls')return '';
    let low=c.toLowerCase().replace(/^do /,'').replace(/^sh /,'show ');
    if(Net.iosDevice(n)&&(m=c.match(/^copy (running-config|startup-config|run|start) tftp:(?:\/\/([\d.]+)\/([\w.-]+))?$/i))){
      const source=m[1].toLowerCase().startsWith('start')?'startup':'running';
      check(source!=='startup'||n.startup,'Aucune configuration de démarrage.');
      if(m[2])return pushTftp(lab,n,ipv4(m[2]),m[3],source);
      ctx.transfer={source,file:Net.iosName(n)+'.cfg'};return 'Adresse IPv4 du serveur TFTP ? (cancel pour annuler)';
    }
    if(host(n)&&(m=c.match(/^tftp (\S+) (get|put) ([\w.-]+)$/i))){
      const name=m[3];check(/^[\w-][\w.-]{0,100}$/.test(name),'Nom de fichier invalide.');
      let r=lab.test(n,lab.lookup(n,m[1]),'TFTP',0);check(r.ok,r.text);
      let local=path(n,name),remote='/srv/tftp/'+name;
      if(m[2].toLowerCase()==='get'){check(Object.hasOwn(r.peer.files,remote),'Fichier distant absent.');n.files[local]=r.peer.files[remote]}
      else{check(Object.hasOwn(n.files,local),'Fichier local absent.');r.peer.files[remote]=n.files[local]}
      return 'Transfert TFTP terminé • '+name;
    }
    const six=Net.v6Command(lab,n,ctx,low);if(six!==undefined)return six;
    const result=Net.command(lab,n,ctx,low);
    if(result!==undefined)return result;
    if((m=c.match(/^hostname (.{1,40})$/i))){n.name=m[1];return ''}
    if(low==='hostname')return n.name;
    if(/^ping /.test(low)){
      let t=parsePing(low),target=lab.lookup(n,t.dest),lines=[];
      for(let i=0;i<t.count;i++){let r=lab.test(n,target,'ICMP',t.size);lines.push(r.text);if(!r.ok)break}
      return lines.join('\n');
    }
    if((m=low.match(/^(?:traceroute|tracert) (\S+)$/))){
      let r=lab.test(n,lab.lookup(n,m[1]));return r.ok?r.path.slice(1).map((s,i)=>(i+1)+'  '+s).join('\n')||n.name:r.text;
    }
    if(['arp -a','ip neigh','show arp','show ip arp'].includes(low))return [...lab.table(lab.arp,n)].map(([key,v])=>key+'  '+v+'  dynamique').join('\n')||'Cache ARP vide.';
    if(['arp -d *','clear arp-cache','clear ip arp','ip neigh flush all'].includes(low)){lab.arp.delete(n.id);return 'Cache ARP vidé.'}
    if((m=low.match(/^(?:dns server|ip name-server) (\S+)$/))){n.dns=ipv4(m[1]);return ''}
    if((m=low.match(/^(?:dig|nslookup) (\S+)$/)))return m[1]+'  IN A  '+lab.lookup(n,m[1]);
    if((m=low.match(/^(curl|ssh) (?:https?:\/\/)?(?:[\w.-]+@)?([\w.-]+)(?:\/\S*)?$/))){
      let proto=m[1]==='ssh'?'SSH':low.includes('https://')?'HTTPS':'HTTP',r=lab.test(n,lab.lookup(n,m[2]),proto,0);
      check(r.ok,r.text);return proto==='SSH'?'Port SSH accessible en simulation.':r.peer.files['/var/www/html/index.html']??'HTTP 200 OK';
    }
    if(host(n)){
      if(['ipconfig','ipconfig /all','ip addr','ip a','ip addr show','ip addr show eth0','ip address','ifconfig'].includes(low))return ports(n)[0]+' • '+lab.macOf(n,ports(n)[0])+'\nIPv4       '+(n.ip||'—')+'\nMasque     '+(n.ip?mask(bits(n.ip)):'—')+'\nPasserelle '+(n.gw||'—')+'\nDNS        '+(n.dns||'—')+(n.v6?'\nIPv6       '+(n.v6.addresses[ports(n)[0]]||'—')+'\nRouteur v6 '+(n.v6.gw||'—'):'');
      if(['dhclient','dhclient eth0','ipconfig /renew'].includes(low))return lab.dhcp(n);
      if(['ipconfig /release','dhclient -r'].includes(low)){n.ip=n.gw=n.dns='';return clear()}
      if((m=low.match(/^ip (?:addr|address) (?:add|replace) (\S+)(?: dev (?:eth0|fa0))?$/))){n.ip=address(m[1]);return clear()}
      if((m=low.match(/^ip route (?:add|replace) default via (\S+)(?: dev eth0)?$/))){n.gw=ipv4(m[1]);return clear()}
      if(low==='ip route'||low==='route print')return [n.gw?'default via '+n.gw:'',n.ip?network(n.ip)+' dev '+ports(n)[0]:''].filter(Boolean).join('\n')||'Aucune route.';
      if((m=low.match(/^dns record ([\w.-]+) (\S+)$/))){check(m[1]!=='__proto__','Nom réservé.');n.records[m[1]]=ipv4(m[2]);return ''}
      if((m=low.match(/^dhcp pool (\S+) (\S+) (\S+) (\S+) (\S+)$/))){n.pool=poolFor(...m.slice(1).map(x=>x==='-'?'':x));return ''}
      let out=linux(n,c.replace(/^sudo /,''));if(out!==undefined)return out;
    }else{
      if(['en','enable','end'].includes(low)){ctx.mode='enable';return ''}
      if(low==='disable'){ctx.mode='exec';return ''}
      if(['conf t','config t','configure terminal'].includes(low)){ctx.mode='config';return ''}
      if(low==='exit'){ctx.mode=['iface','vlan','svi'].includes(ctx.mode)?'config':ctx.mode==='config'?'enable':'exec';return ''}
      if(/^show run(?:ning-config)?$/.test(low))return config(n);
      if(/^show start(?:up-config)?$/.test(low))return n.startup?config({...n,...n.startup}):'Aucune configuration de démarrage.';
      if(['wr','write','write memory','copy run start','copy running-config startup-config'].includes(low)){n.startup=snapshot(n);return '[OK] Démarrage enregistré dans le projet. Pense à sauvegarder le JSON.'}
      if(low==='dir nvram:')return n.startup?'nvram:/startup-config':'nvram: vide';
      if(low==='erase startup-config'){n.startup=null;return 'Configuration de démarrage effacée.'}
      if(low==='reload'){check(n.startup,'Aucune configuration de démarrage à restaurer.');delete n.advanced;delete n.v6;Object.assign(n,clone(n.startup));ctx.mode='exec';return clear()}
      if(/^show (?:ip int(?:erface)? br(?:ief)?|int(?:erfaces)?(?: status)?)$/.test(low)){
        let a=ports(n).map(p=>p.padEnd(8)+(n.ifaces[p].ip||'unassigned').padEnd(19)+(n.ifaces[p].down?'admin down':lab.up(n,p)?'up':'down')+'  '+(lab.wire(n,p)?.n.name||''));
        if(Net.capable(n))for(let [p,v] of Object.entries(Net.settings(n).ifaces))if(p.includes('.')||p.startsWith('Loopback'))a.push(p.padEnd(13)+(v.ip||'unassigned').padEnd(19)+(v.down?'admin down':Net.virtual(n,lab).some(e=>e.p===p)?'up':'down'));
        if(l3)for(let [v,e] of Object.entries(n.svis))a.push(('Vlan'+v).padEnd(8)+(e.ip||'unassigned').padEnd(19)+(e.down?'admin down':lab.sviUp(n,v)?'up':'down'));
        else if(sw)a.push('Vlan'+n.svi+'  '+(n.ip||'unassigned')+' '+(n.sviDown?'admin down':''));
        return a.join('\n');
      }
      if(/^show cdp neighbors(?: detail)?$/.test(low))return ports(n).filter(p=>lab.up(n,p)&&['switch','l3','router'].includes(lab.wire(n,p).n.type)).map(p=>{let w=lab.wire(n,p);return p+' → '+w.n.name+' '+w.p}).join('\n')||'Aucun voisin Cisco simulé.';
      if(l3){
        if(['ip routing','no ip routing'].includes(low)){n.routing=low==='ip routing';ctx.mode='config';return clear()}
        if((m=low.match(/^no int(?:erface)? vlan\s*(\d+)$/))){delete n.svis[+m[1]];ctx.mode='config';return clear()}
        if((m=low.match(/^show int(?:erface)?s? vlan\s*(\d+)$/))){
          let v=+m[1],e=n.svis[v];check(e,'Interface VLAN absente.');
          return 'Vlan'+v+' '+(e.down?'admin down':lab.sviUp(n,v)?'up':'down')+' • '+(e.ip||'unassigned');
        }
      }
      if(sw){
        if(/^show vlan(?: br(?:ief)?)?$/.test(low))return Object.entries(n.vlans).map(([id,name])=>id+' '+name+'  '+ports(n).filter(p=>n.ifaces[p].mode==='access'&&n.ifaces[p].vlan===+id).join(', ')).join('\n');
        if(/^show int(?:erfaces)? trunk$/.test(low))return ports(n).filter(p=>n.ifaces[p].mode==='trunk').map(p=>p+'  '+(n.ifaces[p].allowed.join(',')||'tous')).join('\n')||'Aucun trunk.';
        if(/^show mac[ -]address-table(?: dynamic)?$/.test(low))return [...lab.table(lab.mac,n)].map(([k,p])=>k+'  '+p).join('\n')||'Table MAC vide.';
        if(/^clear mac[ -]address-table(?: dynamic)?$/.test(low)){lab.mac.delete(n.id);return ''}
        if((m=low.match(/^vlan (\d+)$/))){check(idVlan(m[1]),'VLAN invalide.');ctx.mode='vlan';ctx.vlan=+m[1];n.vlans[ctx.vlan]??='VLAN'+ctx.vlan;return clear()}
        if(ctx.mode==='vlan'&&/^name .+/.test(low)){n.vlans[ctx.vlan]=c.slice(5,37);return ''}
        if((m=low.match(/^int(?:erface)? vlan\s*(\d+)$/))){check(idVlan(m[1]),'VLAN invalide.');if(l3){ctx.svi=+m[1];n.svis[ctx.svi]??={ip:'',down:false}}else n.svi=+m[1];ctx.mode='svi';return clear()}
        if((m=low.match(/^ip default-gateway (\S+)$/))){n.gw=ipv4(m[1]);return clear()}
        if(low==='no monitor session 1'){n.mirror={src:'',dst:''};return clear()}
        if(/^show monitor(?: session 1)?$/.test(low))return (n.mirror.src||'—')+' → '+(n.mirror.dst||'—');
        if((m=low.match(/^monitor session 1 (source|destination) int(?:erface)? (\S+)(?: both)?$/))){
          let p=portName(n,m[2]),k=m[1]==='source'?'src':'dst';check(p&&p!==n.mirror[k==='src'?'dst':'src'],'Ports de copie invalides.');n.mirror[k]=p;return clear();
        }
      }
      if(router(n)||l3){
        if((m=low.match(/^(no )?ip route (\S+) (\S+)(?: (\S+))?$/))){
          let net=m[4]?m[2]+'/'+prefix(m[3]):m[2],via=ipv4(m[4]||m[3]);check(cidr(net),'Réseau invalide.');net=network(net);
          n.routes=n.routes.filter(r=>r.net!==net||r.via!==via);if(!m[1])n.routes.push({net,via});return clear();
        }
        if(low==='show ip route'&&l3&&!n.routing)return 'Routage IP désactivé.';
        if(low==='show ip route')return [...lab.endpoints(n).map(e=>'C  '+network(e.ip)+'  '+e.p),...n.routes.map(r=>'S  '+r.net+' via '+r.via)].join('\n')||'Aucune route.';
        if(n.type==='firewall'){
          if(low==='show rules')return n.policy.map((r,i)=>(i+1)+' '+r.join(' ')).join('\n')+'\nRefus par défaut.';
          if((m=low.match(/^rule (allow|deny) (\S+) (\S+)(?: (icmp|http|https|dns|ssh|tftp|any|tcp|udp))?$/))){
            check(m.slice(2,4).every(x=>x==='any'||cidr(x)),'Utilise un réseau CIDR ou any.');
            n.policy.push([m[1],m[2],m[3],(m[4]||'any').toUpperCase()]);return '';
          }
          if((m=low.match(/^no rule ([1-9]\d*)$/))){n.policy.splice(+m[1]-1,1);return ''}
        }
      }
      if((m=low.match(/^int(?:erface)? (?:range )?(.+)$/))){ctx.ps=selectPorts(n,m[1]);ctx.mode='iface';return ''}
      if(['iface','svi'].includes(ctx.mode)){
        let svi=ctx.mode==='svi',cs=svi?[]:ctx.ps.map(p=>n.ifaces[p]);
        if(svi&&l3)check(n.svis[ctx.svi],'Sélectionne à nouveau l’interface VLAN.');
        if(l3&&!svi&&['switchport','no switchport'].includes(low)){
          for(let p of cs){p.mode=low==='switchport'?'access':'routed';p.ip=''}
          return clear();
        }
        if(/^(no )?shut(?:down)?$/.test(low)){let d=!low.startsWith('no');if(!svi&&!d)for(let p of ctx.ps)lab.errDisabled.delete(n.id+'/'+p);if(svi&&l3)n.svis[ctx.svi].down=d;else if(svi)n.sviDown=d;else cs.forEach(v=>v.down=d);return clear()}
        if(svi||router(n)||(l3&&cs.every(p=>p.mode==='routed'))){
          if((m=low.match(/^(?:ip add(?:ress)? (\S+)(?: (\S+))?|no ip address)$/))){
            let v=m[1]?address(m[1],m[2]||24):'';
            if(svi&&l3)n.svis[ctx.svi].ip=v;else if(svi)n.ip=v;else{check(cs.length===1,'Sélectionne un seul port.');cs[0].ip=v}return clear();
          }
        }
        if(!svi){
          if(/^description /.test(low)){cs.forEach(v=>v.description=c.slice(12,92));return ''}
          if(l3&&low.startsWith('switchport '))check(cs.every(p=>p.mode!=='routed'),'Repasse d’abord le port en mode switchport.');
          if(sw&&(m=low.match(/^switchport mode (access|trunk)$/))){cs.forEach(v=>v.mode=m[1]);return clear()}
          if(sw&&(m=low.match(/^switchport access vlan (\d+)$/))){check(idVlan(m[1]),'VLAN invalide.');n.vlans[+m[1]]??='VLAN'+m[1];cs.forEach(v=>v.vlan=+m[1]);return clear()}
          if(sw&&(m=low.match(/^switchport trunk allowed vlan (add )?(.+)$/))){let v=vlanList(m[2]);cs.forEach(p=>p.allowed=m[1]?[...new Set([...p.allowed,...v])]:v);return clear()}
        }
      }
    }
    throw Error('Commande non simulée ou contexte incorrect. Tape help.');
  }
}
Object.assign(Net,{ConsoleLab,config,poolFor,parsePing});
})();
