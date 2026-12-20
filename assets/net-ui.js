/* Éditeur Network Lab. Le projet JSON contient les équipements et les câbles, jamais la session de travail. */
(() => {
'use strict';
const {Lab,ConsoleLab,kinds,ports,host,router,ip,addr,bits,address,mask,check,idVlan,vlanList,config,poolFor}=Net;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=k=>`<svg aria-hidden="true"><use href="#i-${k}"/></svg>`;
const option=(v,t,selected=false)=>`<option value="${esc(v)}"${selected?' selected':''}>${esc(t)}</option>`;
const options=(a,v)=>a.map(k=>option(k,k,k===v)).join('');
const input=(title,k,value='',hint='',limit=80)=>`<label>${title}<input id="${k}" maxlength="${limit}" value="${esc(value)}" placeholder="${esc(hint)}" autocomplete="off"></label>`;
const checkbox=(k,t,b)=>`<label class="check"><input type="checkbox" id="${k}" ${b?'checked':''}>${t}</label>`;
const area=(t,k,s,h='')=>`<label>${t}<textarea id="${k}" placeholder="${esc(h)}" spellcheck="false">${esc(s)}</textarea></label>`;
const action=(a,t,cls='')=>`<button type="button" class="${cls}" data-action="${a}">${t}</button>`;
const submit=`<button class="primary" type="submit">Appliquer</button><button type="button" data-action="discard" hidden>Annuler les modifications</button><p class="feedback" aria-live="polite" hidden></p>`;
const val=k=>$(k).value.trim();
const byPath=(a,b)=>a.name.localeCompare(b.name,'fr',{numeric:true});
const dot=up=>`<i class="dot${up?'':' red'}"></i>`;
const status=(s,error=false)=>{$('status').textContent=s;$('status').classList.toggle('error',error)};
let lab=new Lab(),cli=new ConsoleLab(lab),logs=new Map(),history=new Map(),hIndex=0;
let saved=JSON.stringify(lab.state),picked=null,chosen=null,tab='base',socket='',tool='pointer',start=null,zoom=1;
let pending=false;
let frame=null,timer=null,pingTimer=null,drag=null,ignore=null,cacheTimer=null;
const memoryKey='network-lab-v14';
let previous='';
try{previous=localStorage.getItem(memoryKey)||localStorage.getItem('workbook-lab-v9-recovery')||localStorage.getItem('workbook-lab-v6')||''}catch{}
const dirty=()=>pending||saved!==JSON.stringify(lab.state);
function stats(){
  const nn=lab.nodes.length,ll=lab.links.length;
  $('counts').textContent=nn+' équipement'+(nn===1?'':'s')+' · '+ll+' câble'+(ll===1?'':'s');
  $('total').textContent=lab.events.length;
  $('saved').textContent=dirty()?'À enregistrer':nn?'Projet enregistré':'Projet vide';
  $('saved').classList.toggle('changed',dirty());
  document.title=(dirty()?'• ':'')+lab.state.name+' · Network Lab';
}
function changed(){
  remember();
  stats();clearTimeout(cacheTimer);
  if(lab.nodes.length)cacheTimer=setTimeout(()=>{try{localStorage.setItem(memoryKey,JSON.stringify(lab.state))}catch{}},350);
}
function helpHint(){
  $('hint').textContent=tool==='cable'?(start?start.name+' → Choisis le second équipement. Échap pour annuler.':'Choisis les deux équipements à relier.') :
    tool==='ping'?(start?start.name+' → Choisis la destination du ping.':'Choisis la source, puis la destination du ping.') :
    lab.nodes.length?'Glisse un équipement pour le déplacer. Clique sur un câble pour le retirer.':'Sélectionne un équipement ci-dessous pour l’ajouter.';
  $('plane').classList.toggle('target',tool!=='pointer');
  for(let b of $('tools').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.tool===tool));
}
function mode(k){if(k!=='pointer'&&!commit())return;if(k!=='pointer')stopPing();tool=k;start=null;helpHint();marks()}
function marks(){
  for(let b of $('nodes').children){
    b.classList.toggle('active',b.dataset.id===picked?.id);
    b.classList.toggle('mark',b.dataset.id===start?.id);
  }
  for(const g of $('wires').children){
    const l=lab.links[+g.dataset.link];if(!l)continue;
    g.classList.toggle('active',l===chosen);
    g.classList.toggle('frame',!!frame&&((frame.from===l.a&&frame.fp===l.ap)||(frame.from===l.b&&frame.fp===l.bp)));
  }
}
function bounds(){return {w:$('plane').clientWidth,h:$('plane').clientHeight}}
const xy=(n,{w,h}=bounds())=>[55+n.x*(w-110),34+n.y*(h-102)];
const norm=(x,y)=>{let {w,h}=bounds(),clamp=v=>Math.max(0,Math.min(1,v));return [clamp((x-55)/(w-110)),clamp((y-34)/(h-102))]};
function locate(n,b){
  let [x,y]=xy(n);b.style.left=x+'px';b.style.top=y+'px';
}
function wires(){
  let dims=bounds();
  $('wires').innerHTML=lab.links.map((l,i)=>{
    const a=lab.get(l.a),b=lab.get(l.b),[x,y]=xy(a,dims),[u,v]=xy(b,dims);
    let len=Math.hypot(u-x,v-y)||1,dx=(u-x)/len,dy=(v-y)/len;
    let ps=lab.links.filter(w=>(w.a===l.a&&w.b===l.b)||(w.a===l.b&&w.b===l.a));
    let offset=(ps.indexOf(l)-(ps.length-1)/2)*30*(l.a<l.b?1:-1);
    let mx=(x+u)/2-offset*dy,my=(y+v)/2+offset*dx;
    let label=esc(a.name+' '+l.ap+' ↔ '+b.name+' '+l.bp);
    let line=`x1="${x}" y1="${y}" x2="${u}" y2="${v}"`;
    let text=(xx,yy,p)=>`<text x="${xx}" y="${yy}">${p}</text>`;
    let shape=ps.length===1?`<line ${line}/><line class="hit" ${line}/>`:
      `<path d="M${x} ${y} Q${mx} ${my} ${u} ${v}"/><path class="hit" d="M${x} ${y} Q${mx} ${my} ${u} ${v}"/>`;
    return `<g data-link="${i}" class="wire ${lab.up(a,l.ap)?'':'down'}" role="button" tabindex="0" aria-label="${label}"><title>${label}</title>${shape}${len>148&&ps.length===1?text(x+dx*51-dy*12,y+dy*51+dx*12,l.ap)+text(u-dx*51-dy*12,v-dy*51+dx*12,l.bp):''}</g>`;
  }).join('');marks();
}
function resize(){
  let v=$('view'),plane=$('plane'),scale=Math.max(1,Math.sqrt(lab.nodes.length/18));
  let w=Math.max(v.clientWidth,lab.nodes.length>=8?900:lab.nodes.length>=5?640:lab.nodes.length?360:0);
  let h=Math.max(v.clientHeight,lab.nodes.length>=5?380:lab.nodes.length?285:0);
  plane.style.width=Math.max(v.clientWidth,w*scale*zoom)+'px';
  plane.style.height=Math.max(v.clientHeight,h*scale*zoom)+'px';
  for(let b of $('nodes').children)locate(lab.get(b.dataset.id),b);
  wires();animateHop(frame);
}
function draw(){
  $('empty').hidden=!!lab.nodes.length;
  $('nodes').innerHTML=lab.nodes.map(n=>{
    const sub=router(n)?lab.endpoints(n).map(e=>e.ip).join(' · '):n.type==='l3'&&n.routing?'L3 · '+Object.keys(n.svis).length+' SVI':n.ip||Object.values(n.v6?.addresses||{})[0]||'';
    return `<button type="button" class="node ${n.power?'':'off'}" data-id="${n.id}" title="${esc(n.name+' · '+kinds[n.type]+(sub?' · '+sub:''))}"><span class="symbol">${icon(n.type)}</span><strong>${esc(n.name)}</strong>${sub?'<small>'+esc(sub)+'</small>':''}</button>`;
  }).join('');
  resize();helpHint();stats();capture();
}
function add(type,pos){
  if(!commit())return;
  try{
    if(!pos){
      let {w,h}=bounds(),cols=Math.max(2,Math.floor(w/125)),rows=Math.max(2,Math.floor(h/112));
      let best=-Infinity;
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        let x=(i+.5)/cols,y=(j+.5)/rows;
        let d=Math.min(180,...lab.nodes.map(n=>Math.hypot((n.x-x)*(w-110),(n.y-y)*(h-102))));
        let score=d-Math.hypot(x-.5,y-.46)*75;
        if(score>best){pos=[x,y];best=score}
      }
    }
    const n=lab.add(type,...(pos||[.5,.5]));mode('pointer');select(n,false);changed();draw();
    $('nodes').querySelector('[data-id="'+n.id+'"]').scrollIntoView({block:'nearest',inline:'nearest'});
    status(n.name+' ajouté.');
  }catch(e){status(e.message,true)}
}
function choose(n){
  if(!commit())return;
  if(tool==='pointer'){select(n);return}
  if(!start){
    if(tool==='cable'&&!lab.free(n).length)return status(n.name+' • Aucun port libre.',true);
    if(tool==='ping'&&!lab.endpoints(n).length&&!Net.ends6(lab,n).length)return status('Configure d’abord une adresse IP active sur '+n.name+'.',true);
    start=n;marks();helpHint();return;
  }
  if(start===n){start=null;marks();helpHint();return}
  let a=start,connecting=tool==='cable';mode('pointer');
  if(connecting)pair(a,n);
  else{
    let ips=[...(lab.endpoints(a).length?lab.endpoints(n):[]),...(Net.ends6(lab,a).length?Net.ends6(lab,n):[])].map(e=>addr(e.ip));
    if(!ips.length)return status(n.name+' • Aucune adresse active de la même famille IP.',true);
    if(ips.length===1)return ping(a,ips[0]);
    modal('Adresse de destination',`<form class="stack"><label>${esc(n.name)}<select id="target">${options(ips)}</select></label><button class="primary">Envoyer</button></form>`,()=>ping(a,val('target')));
  }
}
function ping(a,target){
  let r=lab.test(a,target);let result=r.ok?r.path.join(' → '):r.text;status(a.name+' → '+target+' · '+result,!r.ok);
  $('hint').textContent=result;changed();
  log(a,cli.prompt(a)+' ping '+target+'\n'+r.text);
  if(tab==='console'&&picked===a)showLog(a);
  if(picked&&tab==='tables')panel();
  if(r.frames){$('protocol').value='';$('observer').value='';toggleCapture(true);
    if($('stepMode').checked)detail(lab.events[Math.max(0,lab.events.length-r.frames)]);
  }
  else capture();
}
function modal(title,html,fn){
  $('modalTitle').textContent=title;
  $('modalBody').innerHTML=html+'<p class="error" id="modalError" role="alert"></p>';
  let f=$('modalBody').querySelector('form');
  if(f)f.onsubmit=e=>{e.preventDefault();try{fn();$('modal').close()}catch(err){$('modalError').textContent=err.message}};
  if(!$('modal').open)$('modal').showModal();
}
function pair(a,b){
  let pa=lab.free(a),pb=lab.free(b);if(!pa.length||!pb.length)return status('Aucun port libre pour cette connexion.',true);
  modal('Câble Ethernet',`<form class="stack">
    <label>${esc(a.name)}<select id="ap">${options(pa)}</select></label>
    <label>${esc(b.name)}<select id="bp">${options(pb)}</select></label>
    <button class="primary">${icon('cable')} Relier</button></form>`,()=>{
    let l=lab.connect(a,b,val('ap'),val('bp'));selectWire(l,false);changed();draw();
    status(lab.up(a,l.ap)?'Câble branché.':'Câble branché, liaison inactive.');
  });
}
function focusPanel(){if(matchMedia('(max-width:880px)').matches)$('panel').scrollIntoView({block:'start',behavior:'smooth'})}
function select(n,focus=true){
  stopPing();picked=n;chosen=null;tab='base';socket=n?ports(n)[0]:'';marks();panel();if(n&&focus)focusPanel();
}
function selectWire(l,focus=true){if(!commit())return;mode('pointer');select(null,false);chosen=l;marks();panel();if(focus)focusPanel()}
function intro(){
  if(!lab.nodes.length)return `<span class="kicker">Espace de travail</span><h2>Réseau libre</h2>
    <ol class="tips">
      <li>${icon('plus')}<div><b>Placer</b><small>Ajoute tes appareils, puis déplace-les sur le plan.</small></div></li>
      <li>${icon('cable')}<div><b>Relier</b><small>Active Câble, clique sur deux appareils et choisis leurs ports.</small></div></li>
      <li>${icon('terminal')}<div><b>Configurer</b><small>Clique sur un appareil pour régler ses interfaces ou ouvrir sa console.</small></div></li>
      <li>${icon('ping')}<div><b>Tester</b><small>Utilise Ping puis sélectionne la source et la destination. Suis les échanges dans Trames.</small></div></li>
    </ol><section class="section"><h3>Reprendre un réseau</h3><p>Ouvre un fichier JSON sauvegardé sur ton ordinateur ou ta clé USB.</p>
    ${action('open',icon('folder')+' Ouvrir un projet') }${previous?action('recover','Restaurer la session précédente'):''}</section>`;
  return `<div class="row"><h2>Équipements</h2><small>${lab.nodes.length} sur le plan</small></div>
    <div class="inventory">${[...lab.nodes].sort(byPath).map(n=>action('select:'+n.id,icon(n.type)+'<span>'+esc(n.name)+'<small>'+esc(n.ip||kinds[n.type])+'</small></span>'+dot(n.power))).join('')}</div>
    <section class="section"><h3>Câbles</h3><div class="inventory">${lab.links.map((l,i)=>action('wire:'+i,dot(lab.up(lab.get(l.a),l.ap))+'<span>'+esc(lab.get(l.a).name+' ↔ '+lab.get(l.b).name)+'<small>'+l.ap+' ↔ '+l.bp+'</small></span>')).join('')||'<p>Aucun câble branché.</p>'}</div></section>`;
}
function cablePanel(l){
  const a=lab.get(l.a),b=lab.get(l.b),up=lab.up(a,l.ap);
  const end=(n,p)=>action('select:'+n.id,icon(n.type)+esc(n.name)+' · '+p);
  return `<div class="row"><h2>Liaison Ethernet</h2>${action('back','×','square')}</div>
    <div class="stack"><b>${dot(up)}${up?'Active':'Inactive'}</b>${end(a,l.ap)}${end(b,l.bp)}
    ${action('cut',l.disabled?'Rétablir la liaison':'Simuler une panne',l.disabled?'primary':'')}
    <p>${l.disabled?'Câble conservé, transmission interrompue. Le routage dynamique a été recalculé.':up?'Le lien physique est actif. La communication dépend des adresses et des VLAN.':'Vérifie l’alimentation et l’état des deux interfaces.'}</p>
    ${action('disconnect',icon('trash')+' Débrancher le câble','danger')}<small>La configuration reste sur les ports.</small></div>`;
}
function ipFields(s){
  return `<div class="pair">${input('Adresse IPv4','ip',addr(s),'192.168.1.10') }${input('Masque ou préfixe','mask',s?mask(bits(s)):'/24','/24')}</div>`;
}
function base(n){
  const sw=Net.switching(n),portList=ports(n),c=n.ifaces[socket];
  const wire=lab.wire(n,socket),state=lab.up(n,socket);
  const detail=`<div class="labelrow"><span>${dot(state)}${wire?esc(wire.n.name)+' · '+wire.p:'Libre'}</span><code>${lab.macOf(n,socket)}</code></div>`;
  let form=`<form class="stack" id="deviceForm">${input('Nom de l’équipement','name',n.name,'',40)}`;
  if(host(n)){
    form+=`<section class="section"><div class="row"><h3>${socket}</h3>${action('dhcp','DHCP')}</div>${detail}
      ${ipFields(n.ip)}${input('Passerelle par défaut','gw',n.gw,'Facultatif') }${input('Serveur DNS','dns',n.dns,'Facultatif')}
      ${checkbox('icmp','Répondre au ping',n.icmp)}</section>
      <details ${n.v6?'open':''}><summary>IPv6 statique</summary><div class="stack">${input('Adresse IPv6 et préfixe','ip6',n.v6?.addresses[socket]||'','2001:db8:10::2/64')}${input('Passerelle IPv6','gw6',n.v6?.gw||'','2001:db8:10::1')}</div></details>`;
  }else{
    form+=`<section class="section"><label>Port<select id="socket">${portList.map(p=>option(p,p+'   ·   '+(lab.wire(n,p)?.n.name||'libre'),socket===p)).join('')}</select></label>
    ${n.type==='hub'?'<small>Le hub répète le trafic sur ses autres ports.</small>':detail}
    ${checkbox('enabled','Port activé',!c.down)}`;
    if(sw)form+=`<div class="pair"><label>Mode<select id="portMode">${options(n.type==='l3'?['access','trunk','routed']:['access','trunk'],c.mode)}</select></label>${input('VLAN d’accès','vlan',c.vlan)}</div>
      ${input('VLAN du trunk','allowed',c.allowed.join(','),'Tous ou 10,20-30')}<small>Crée les VLAN du trunk depuis la console. Le VLAN natif est 1.</small>`;
    if(n.type==='l3')form+=`<div id="routedIP" class="stack" ${c.mode==='routed'?'':'hidden'}>${ipFields(c.ip)}<small>Port routé · no switchport</small></div><small>Pour les passerelles des VLAN, ouvre l’onglet Routage.</small>`;
    if(router(n))form+=ipFields(c.ip);
    if(n.type!=='hub')form+=input('Description','description',c.description,'Facultatif');
    form+='</section>';
    if(n.type==='switch')form+=`<details><summary>Gestion du switch</summary><div class="stack">${input('VLAN de gestion','svi',n.svi)}${ipFields(n.ip)}${input('Passerelle','gw',n.gw)}${checkbox('sviUp','Interface VLAN activée',!n.sviDown)}</div></details>`;
  }
  return form+submit+'</form>';
}
function services(n){
  let checkboxes=Object.entries(n.services).map(([k,b])=>checkbox('svc-'+k,k.toUpperCase(),b)).join('');
  return `<form id="services" class="stack"><div class="pair">${checkboxes}</div>
    <section class="section"><h3>Plage DHCP</h3>
      <div class="pair">${input('Début','first',n.pool.start)}${input('Fin','last',n.pool.end)}</div>
      ${input('Masque ou préfixe','poolPrefix',n.pool.prefix)}
      <div class="pair">${input('Passerelle','poolGw',n.pool.gw)}${input('DNS','poolDns',n.pool.dns)}</div>
    </section>
    ${area('DNS · un nom et une IP par ligne','records',Object.entries(n.records).map(r=>r.join(' ')).join('\n'),'intranet.lab 192.168.1.2')}
    ${area('HTTP · contenu de index.html','web',n.files['/var/www/html/index.html']??'','HTTP 200 OK')}
    <small>TFTP • Les transferts restent dans le projet, dans /srv/tftp.</small>
    ${Object.keys(n.files).some(p=>p.startsWith('/srv/tftp/'))?'<div class="stack">'+Object.keys(n.files).filter(p=>p.startsWith('/srv/tftp/')).map((p,i)=>action('file:'+i,'↓ '+esc(p.split('/').pop()))).join('')+'</div>':''}
    <small>Le service SSH simule uniquement la disponibilité du port.</small>${submit}</form>`;
}
function layer3(n){
  let lines=Object.entries(n.svis).map(([v,e])=>v+' '+(e.ip||'-')+(e.down?' down':'')).join('\n');
  return `${checkbox('routing','Activer le routage IP entre VLAN',n.routing)}
    <section class="section"><h3>Interfaces VLAN (SVI)</h3>
      ${area('Une ligne par VLAN · numéro et IPv4/préfixe','svis',lines,'10 192.168.10.1/24\n20 192.168.20.1/24')}
      <small>Chaque ligne crée le VLAN et sa passerelle. Ajoute « down » pour couper l’interface. Retirer la ligne supprime uniquement l’interface VLAN.</small>
      <div class="svi-state">${Object.keys(n.svis).map(v=>'<span>'+dot(lab.sviUp(n,v))+'Vlan'+v+' · '+(lab.sviUp(n,v)?'up':'down')+'</span>').join('')}</div>
      <small>Une interface monte dès qu’un port actif transporte le VLAN.</small>
      ${input('Passerelle si le routage est désactivé','l3gw',n.gw,'Facultatif')}
    </section>`;
}
function routing(n){
  return `<form id="routesForm" class="stack">${n.type==='l3'?layer3(n):''}${area('Routes statiques · réseau et passerelle','routes',n.routes.map(r=>r.net+' '+r.via).join('\n'),'0.0.0.0/0 192.168.1.1')}
  ${n.type==='firewall'?area('Filtrage · action, source, destination, protocole','rules',n.policy.map(r=>r.join(' ')).join('\n'),'allow 192.168.1.0/24 any ICMP')+'<small>Première règle applicable, puis refus par défaut. Réponses des flux autorisés acceptées. Protocoles disponibles · ICMP, HTTP, HTTPS, SSH, DNS, TFTP, TCP, UDP, ANY.</small>':''}
  <small>Une entrée par ligne. Le champ vide supprime les entrées.</small>${submit}</form>`;
}
function tables(n){
  const sw=Net.switching(n),arp=lab.table(lab.arp,n),mac=lab.table(lab.mac,n);
  const rows=t=>[...t].map(([k,v])=>esc(k+'  '+v)).join('\n')||'Aucune entrée';
  return `<div class="stack">${sw?'<h3>Table MAC</h3><small>VLAN · Adresse MAC · Port</small><pre class="readout">'+rows(mac)+'</pre>'+action('mac','Vider la table MAC'):''}
    <h3>Cache ARP</h3><small>Interface · Adresse IP · Adresse MAC</small><pre class="readout">${rows(arp)}</pre>
    ${action('arp','Vider le cache ARP') }${action('observe','Voir les trames de cet appareil')}</div>
    ${detailRows(n)}<form class="section" id="probe"><h3>Tester un service</h3>${input('Adresse IP ou nom DNS','destination','','Ex. intranet.lab')}
      <label>Protocole<select id="serviceTest">${options(['ICMP','HTTP','HTTPS','SSH','DNS','TFTP'])}</select></label>
      <button class="primary">Envoyer</button><p class="feedback" aria-live="polite" hidden></p></form>`;
}
function terminal(n){
  return `<div class="row">${action('help','Commandes') }${action('stop','Arrêter le ping') }${action('wipe','Effacer')}</div>
    <div class="console"><pre id="output" aria-live="polite"></pre>
    <form id="cmdForm"><span id="prompt"></span><input id="cmd" aria-label="Commande" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="1024"><button title="Exécuter" aria-label="Exécuter">↵</button></form></div>
    <div class="row">${action('expand','Agrandir / réduire') }${Net.iosDevice(n)?action('cfg','Importer .cfg'):''}</div>
    <small>Tab · Compléter &nbsp; ↑ ↓ · Historique &nbsp; Ctrl+C · Arrêt<br>Collage multiligne disponible</small>`;
}
function panel(){
  pending=false;
  let n=picked,box=$('panel');
  if(tab!=='console'||!n)document.body?.classList?.remove('wideLab');
  if(!n){box.innerHTML=chosen?cablePanel(chosen):intro()+action('guide','Guide du simulateur');return}
  let tabs={base:'Config'};
  if(n.type!=='hub')tabs.console='Console';
  if(n.type==='l3')tabs.routes='Routage';if(host(n))tabs.services='Services';if(router(n))tabs.routes=n.type==='firewall'?'Politique':'Routes';
  if(Net.capable(n))tabs.ospf='OSPF';
  if(n.type!=='hub')tabs.tables='Tables';
  let active={base,services,ospf:ospfTab,console:terminal,routes:routing,tables}[tab];
  box.innerHTML=`<div class="row">
    <div class="subhead"><span class="symbol">${icon(n.type)}</span><div><h2>${esc(n.name)}</h2><small>${kinds[n.type]} · ${n.power?'Allumé':'Éteint'}</small></div></div>
    <button data-action="duplicate" class="square" title="Dupliquer l’appareil éteint" aria-label="Dupliquer">⧉</button>
    <button data-action="power" class="square" title="${n.power?'Éteindre':'Allumer'}">${icon('power')}</button>
    <button data-action="remove" class="square danger" title="Supprimer l’équipement">${icon('trash')}</button>
    <button data-action="back" class="square" title="Liste des équipements">×</button></div>
    ${n.type==='hub'?'':`<div class="group tabs">${Object.entries(tabs).map(([k,t])=>`<button data-action="tab:${k}" aria-pressed="${k===tab}">${t}</button>`).join('')}</div>`}
    ${active(n)}`;
  if(n.type==='l3'&&tab==='base'){
    const sync=()=>{
      let m=val('portMode');$('routedIP').hidden=m!=='routed';$('vlan').disabled=m!=='access';$('allowed').disabled=m!=='trunk';
    };
    $('portMode').onchange=sync;sync();
  }
  if($('socket'))$('socket').onchange=()=>{
    let next=val('socket');
    if(!commit()){ $('socket').value=socket;return }
    socket=next;panel();
  };
  if(tab==='console'){
    showLog(n);hIndex=(history.get(n.id)||[]).length;
    $('cmd').onkeydown=keyCommand;$('cmd').onpaste=paste;$('cmd').focus({preventScroll:true});
  }
}

function apply(n,id){
  const c=Net.clone(n),sw=n.type==='switch';
  if(id==='deviceForm'){
    c.name=val('name');check(c.name,'Donne un nom à l’équipement.');
    if(host(n)||sw){
      c.ip=address(val('ip'),val('mask')||24);c.gw=val('gw');
      if(c.gw)check(ip(c.gw),'Passerelle invalide.');
      if(host(n)){
        if(val('ip6')||val('gw6'))c.v6=Net.validate6(c,{addresses:val('ip6')?{[socket]:val('ip6')}:{},gw:val('gw6'),routes:[]});
        else delete c.v6;
        c.dns=val('dns');c.icmp=$('icmp').checked;check(!c.dns||ip(c.dns),'Adresse DNS invalide.')}
    }
    if(!host(n)){
      let p=c.ifaces[socket];p.down=!$('enabled').checked;
      if(n.type!=='hub')p.description=val('description');
      if(router(n))p.ip=address(val('ip'),val('mask')||24);
      if(Net.switching(n)){
        check(idVlan(val('vlan'))&&(n.type==='l3'||idVlan(val('svi'))),'Les VLAN vont de 1 à 4094.');
        p.mode=val('portMode');p.vlan=+val('vlan');p.allowed=vlanList(val('allowed').replace(/\s/g,''));
        if(p.mode==='access')c.vlans[p.vlan]??='VLAN'+p.vlan;
        if(n.type==='l3')p.ip=p.mode==='routed'?address(val('ip'),val('mask')||24):'';
        else{c.svi=+val('svi');c.sviDown=!$('sviUp').checked;}
      }
    }
  }else if(id==='services'){
    for(let k of Object.keys(c.services))c.services[k]=$('svc-'+k).checked;
    if(val('first')||val('last')||c.services.dhcp)c.pool=poolFor(val('first'),val('last'),val('poolPrefix'),val('poolGw'),val('poolDns'));
    else c.pool={start:'',end:'',prefix:24,gw:'',dns:''};
    c.records={};for(let line of val('records').split('\n').filter(x=>x.trim())){
      let [key,v,...other]=line.trim().toLowerCase().split(/\s+/);
      check(key!=='__proto__'&&/^[\w.-]+$/.test(key)&&ip(v)&&!other.length,'Entrée DNS invalide.');c.records[key]=v;
    }
    if($('web').value)c.files['/var/www/html/index.html']=$('web').value;else delete c.files['/var/www/html/index.html'];
  }else if(id==='ospfForm'){
    Net.setOspf(c,val('ospfLines').split(/\r?\n/));cli.modes.delete(n.id);
  }else if(id==='routesForm'){
    if(n.type==='l3'){
      c.routing=$('routing').checked;c.svis={};c.gw=val('l3gw');check(!c.gw||ip(c.gw),'Passerelle invalide.');
      for(let line of val('svis').split('\n').filter(x=>x.trim())){
        let [v,value,state='up',...tail]=line.trim().split(/\s+/);
        check(idVlan(v)&&value&&!tail.length&&['up','down'].includes(state)&&!c.svis[+v],'Ligne SVI invalide ou VLAN en double. Exemple · 10 192.168.10.1/24');
        c.svis[+v]={ip:value==='-'?'':address(value),down:state==='down'};c.vlans[+v]??='VLAN'+v;
      }
    }
    c.routes=[];c.policy=[];
    for(let line of val('routes').split('\n').filter(x=>x.trim()))cli.run(c,'ip route '+line.trim().replace(/\s+/g,' '));
    if(n.type==='firewall')for(let line of val('rules').split('\n').filter(x=>x.trim()))cli.run(c,'rule '+line.trim().replace(/\s+/g,' '));
    cli.modes.delete(n.id);
  }
  if(!c.v6)delete n.v6;Object.assign(n,c);pending=false;lab.clear();changed();panel();draw();status('Configuration appliquée à '+n.name+'.');
}
$('panel').oninput=e=>{
  if(e.target.id!=='socket'&&['deviceForm','services','routesForm','ospfForm'].includes(e.target.form?.id)){
    pending=true;$('panel').querySelector('[data-action="discard"]').hidden=false;stats();$('saved').textContent='Réglages à appliquer';
  }
};
function commit(){
  if(!pending)return true;
  let f=$('panel').querySelector('form');
  if(!f||!picked)return true;
  try{apply(picked,f.id);return true}
  catch(err){
    let text=f.querySelector('.feedback');text.hidden=false;text.classList.add('error');text.textContent=err.message;
    text.scrollIntoView({block:'nearest'});status(err.message,true);return false;
  }
}
$('panel').onsubmit=e=>{
  e.preventDefault();if(!picked)return;
  if(e.target.id==='cmdForm'){runCommand(val('cmd'));return}
  if(e.target.id==='probe'){
    let message,ok=false,dest=val('destination'),p=val('serviceTest');
    try{
      const ip=dest.includes(':')?dest:lab.lookup(picked,dest),r=lab.test(picked,ip,p,p==='ICMP'?32:0);
      ok=r.ok;message=ok?(p==='ICMP'?r.text:p+' accessible • '+r.peer.name):r.text;
    }catch(err){message=err.message}
    panel();$('destination').value=dest;$('serviceTest').value=p;
    let feedback=$('probe').querySelector('.feedback');feedback.hidden=false;feedback.textContent=message;feedback.classList.toggle('error',!ok);
    $('observer').value='';$('protocol').value='';toggleCapture(true);status(message,!ok);return;
  }
  try{apply(picked,e.target.id)}catch(err){let feedback=e.target.querySelector('.feedback');feedback.hidden=false;feedback.textContent=err.message;feedback.classList.add('error')}
};
function log(n,s){logs.set(n.id,((logs.get(n.id)||'')+s+'\n').slice(-40000))}
function showLog(n){
  $('output').textContent=logs.get(n.id)||'Console simulée · help pour les commandes.\n';
  $('output').scrollTop=$('output').scrollHeight;
  $('prompt').textContent=cli.prompt(n);
  $('panel').querySelector('[data-action="stop"]').hidden=!pingTimer;
}
function stopPing(){
  if(!pingTimer)return;
  clearInterval(pingTimer);pingTimer=null;
  if(picked&&tab==='console'&&$('cmd')){log(picked,'^C');showLog(picked)}
}
function runCommand(line,batch=false){
  let n=picked;if(!n||(!line&&!cli.context(n).transfer))return;
  stopPing();let list=history.get(n.id)||[];list.push(line);history.set(n.id,list.slice(-100));hIndex=history.get(n.id).length;
  let once=()=>{
    let r=cli.execute(n,line);if(r.text)log(n,r.text);
    if(!batch){showLog(n);stats();capture()}
    return r;
  };
  if(/^cl(?:ear|s)$/i.test(line))logs.delete(n.id);
  else{
    log(n,cli.prompt(n)+' '+line);const r=once();
    if(!batch&&r.ok&&/^ping\s+/i.test(line)&&/(?:^|\s)-t(?:\s|$)/i.test(line)){
      pingTimer=setInterval(once,1000);
    }
  }
  if(!batch){
    $('cmd').value='';showLog(n);changed();draw();
    $('panel').querySelector('h2').textContent=n.name;
    $('panel').querySelector('.subhead small').textContent=kinds[n.type]+' · '+(n.power?'Allumé':'Éteint');
  }
}
function paste(e){
  let lines=e.clipboardData.getData('text').trim().split(/\r?\n/);
  if(lines.length<2)return;e.preventDefault();
  if(lines.length>200||lines.some(s=>s.length>1024))return status('Maximum 200 lignes de 1 024 caractères par collage.',true);
  for(let line of lines)runCommand(line.trim(),true);
  $('cmd').value='';changed();draw();panel();
}
function keyCommand(e){
  if(e.key==='Tab'){complete(e);return}
  if(e.ctrlKey&&e.key.toLowerCase()==='c'&&cli.context(picked).transfer){e.preventDefault();runCommand('cancel');return}
  if(e.ctrlKey&&e.key.toLowerCase()==='c'&&pingTimer){e.preventDefault();stopPing();return}
  if(!['ArrowUp','ArrowDown'].includes(e.key))return;
  e.preventDefault();let list=history.get(picked.id)||[];
  hIndex=Math.min(list.length,Math.max(0,hIndex+(e.key==='ArrowUp'?-1:1)));$('cmd').value=list[hIndex]||'';
}
function actions(key){
  let [op,param]=key.split(':'),n=picked;
  if(op==='suggestOSPF'){suggestOSPF();return}
  if(op==='wipeOSPF'){$('ospfLines').value='';$('ospfLines').dispatchEvent(new Event('input',{bubbles:true}));return}
  if(op==='discard'){panel();stats();return}
  if(op!=='remove'&&!commit())return;
  switch(op){
    case 'tab':stopPing();tab=param;panel();return;
    case 'remove':return remove();
    case 'power':stopPing();n.power=!n.power;lab.clear();changed();draw();panel();return;
    case 'hello':{
      const g=Net.topology(lab).get(n),startId=lab.serial;
      for(let e of g?.ports||[])if(!e.passive)lab.send(e,'01:00:5e:00:00:05',{proto:'OSPF',kind:'Hello · zone '+e.area,sip:addr(e.ip),dip:'224.0.0.5',ttl:1});
      if(startId===lab.serial){status('Aucune interface OSPF active non passive.',true);return}
      $('protocol').value='OSPF';$('observer').value='';toggleCapture(true);detail(lab.events.find(f=>f.id>startId));status('Hello simulés • les voisinages restent calculés à convergence.');return;
    }
    case 'file':{
      let p=Object.keys(n.files).filter(k=>k.startsWith('/srv/tftp/'))[+param];if(p)download(safe(p.split('/').pop())+'.txt',n.files[p]);return;
    }
    case 'guide':guide();return;
    case 'duplicate':duplicate();return;
    case 'cut':if(chosen.disabled)delete chosen.disabled;else chosen.disabled=true;lab.clear();changed();draw();panel();status(chosen.disabled?'Liaison coupée.':'Liaison rétablie.');return;
    case 'cfg':openConfig();return;
    case 'expand':document.body.classList.toggle('wideLab');resize();$('cmd').focus({preventScroll:true});return;
    case 'disconnect':lab.links.splice(lab.links.indexOf(chosen),1);lab.clear();select(null);changed();draw();status('Câble retiré.');return;
    case 'back':select(null);return;
    case 'select':select(lab.get(param));return;
    case 'wire':selectWire(lab.links[+param]);return;
    case 'dhcp':
      try{let s=lab.dhcp(n);changed();draw();panel();status(s)}
      catch(err){status(err.message,true);capture();let p=$('deviceForm').querySelector('.feedback');p.hidden=false;p.textContent=err.message}
      return;
    case 'help':runCommand('help');return;
    case 'wipe':logs.delete(n.id);showLog(n);return;
    case 'stop':stopPing();return;
    case 'arp':lab.arp.delete(n.id);panel();return;
    case 'mac':lab.mac.delete(n.id);panel();return;
    case 'observe':$('observer').value=n.id;$('protocol').value='';toggleCapture(true);$('events').scrollIntoView({block:'nearest'});return;
    case 'recover':recover();return;
    case 'open':$('file').click();return;
  }
}
function remove(){
  if(chosen)return actions('disconnect');
  if(!picked||!confirm('Supprimer '+picked.name+' et ses câbles ?'))return;
  pending=false;
  let id=picked.id;mode('pointer');select(null);lab.remove(id);logs.delete(id);history.delete(id);cli.modes.delete(id);changed();draw();panel();
}
$('panel').onclick=e=>{let b=e.target.closest('[data-action]');if(b)actions(b.dataset.action)};
const nodeButton=e=>e.target.closest('[data-id]');
const buttons=['pc','linux','switch','l3','router','firewall','hub'];
$('palette').innerHTML=buttons.map(k=>`<button type="button" draggable="true" data-kind="${k}" title="Ajouter · ${kinds[k]}">${icon(k)}${kinds[k]}</button>`).join('');
$('palette').onclick=e=>{let b=e.target.closest('[data-kind]');if(b)add(b.dataset.kind)};
$('palette').ondragstart=e=>{
  let b=e.target.closest('[data-kind]');if(!b)return;
  e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('application/x-lab',b.dataset.kind);
};
$('view').ondragover=e=>{if(e.dataTransfer.types.includes('application/x-lab')){e.preventDefault();e.dataTransfer.dropEffect='copy'}};
$('view').ondrop=e=>{
  e.preventDefault();let kind=e.dataTransfer.getData('application/x-lab'),r=$('plane').getBoundingClientRect();
  if(buttons.includes(kind))add(kind,norm(e.clientX-r.left,e.clientY-r.top));
};
$('tools').onclick=e=>{let b=e.target.closest('[data-tool]');if(b)mode(tool===b.dataset.tool?'pointer':b.dataset.tool)};
$('plane').onclick=e=>{
  if(ignore){let match=nodeButton(e)===ignore;ignore=null;if(match)return}
  let b=nodeButton(e);if(b){choose(lab.get(b.dataset.id));return}
  let w=e.target.closest('[data-link]');if(w){selectWire(lab.links[+w.dataset.link]);return}
  if(commit()){mode('pointer');select(null)}
};
$('wires').onkeydown=e=>{if(['Enter',' '].includes(e.key)){let w=e.target.closest('[data-link]');if(w){e.preventDefault();selectWire(lab.links[+w.dataset.link])}}};
$('nodes').onpointerdown=e=>{
  let b=nodeButton(e);if(!b||tool!=='pointer'||e.button!==0||drag)return;
  let n=lab.get(b.dataset.id);ignore=null;
  drag={n,b,id:e.pointerId,x:e.clientX,y:e.clientY,origin:xy(n),moved:false};b.setPointerCapture(e.pointerId);
};
$('nodes').onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  let d=drag,dx=e.clientX-d.x,dy=e.clientY-d.y;
  if(!d.moved&&Math.hypot(dx,dy)<4)return;
  d.moved=true;[d.n.x,d.n.y]=norm(d.origin[0]+dx,d.origin[1]+dy);locate(d.n,d.b);wires();
};
$('nodes').onpointerup=$('nodes').onpointercancel=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  if(drag.moved){ignore=drag.b;changed();setTimeout(()=>ignore=null,250)}
  drag=null;
};
function setZoom(v){zoom=Math.min(2.5,Math.max(1,v));$('zoom').textContent=Math.round(zoom*100)+' %';$('smaller').disabled=zoom<=1;$('larger').disabled=zoom>=2.5;resize()}
$('zoom').onclick=()=>setZoom(1);$('larger').onclick=()=>setZoom(zoom+.25);$('smaller').onclick=()=>setZoom(zoom-.25);
function stopPlay(){clearInterval(timer);timer=null;$('play').textContent='Lire'}
function filtered(){
  let k=val('observer'),p=val('protocol');
  return lab.events.filter(f=>(!k||f.from===k||f.to===k)&&(!p||f.proto===p));
}
function detail(f){
  frame=f;marks();animateHop(f);
  for(let b of $('list').children){
    let on=+b.dataset.frame===frame?.id;b.setAttribute('aria-pressed',String(on));
    if(on){let l=$('list'),r=b.getBoundingClientRect(),p=l.getBoundingClientRect();if(r.bottom>p.bottom)l.scrollTop+=r.bottom-p.bottom;else if(r.top<p.top)l.scrollTop+=r.top-p.top}
  }
  if(!f){$('detail').innerHTML='<p>Lance un ping ou demande une adresse DHCP pour examiner les échanges.</p>';return}
  let a=lab.get(f.from),b=lab.get(f.to);
  let layer=f.proto==='ARP'?'Résolution IPv4 → MAC':f.proto==='NDP'?'Découverte du voisin IPv6':f.proto==='OSPF'?'Découverte des voisins':f.proto==='DHCP'?'Attribution d’adresse':f.proto.startsWith('ICMP')?'Contrôle de connectivité':'Service applicatif';
  $('detail').innerHTML=`<strong>${f.proto} · ${f.kind} ${f.copy?'· Copie':''}</strong>
    <p>${layer}</p><p>${esc(a.name)} ${f.fp} → ${esc(b.name)} ${f.tp}</p>
    <p>${f.v6?'IPv6':f.proto==='ARP'?'ARP':'IPv4'} · <code>${f.sip} → ${f.dip}</code></p>
    <p>Ethernet · ${f.tag?'VLAN '+f.tag:'sans étiquette'}<br><code>${f.smac}<br>→ ${f.dmac}</code></p>
    <p>${f.ttl?(f.v6?'Hop Limit ':'TTL ')+f.ttl:''}${f.size?' · '+f.size+' octets utiles':''}</p>`;
}
function capture(){
  let o=$('observer'),v=o.value;
  o.innerHTML=option('','Tout le réseau')+lab.nodes.map(n=>option(n.id,n.name,v===n.id)).join('');
  $('total').textContent=lab.events.length;
  if($('events').hidden){frame=null;marks();animateHop(null);return}
  let items=filtered();
  $('list').innerHTML=items.map(f=>`<button data-frame="${f.id}"><span>${f.id}</span><b>${f.proto}</b><span>${esc(lab.get(f.from).name+' → '+lab.get(f.to).name)}</span></button>`).join('')||'<small>Aucune trame pour ce filtre.</small>';
  detail(timer&&items.includes(frame)?frame:items.at(-1));
}
function toggleCapture(on){
  stopPlay();$('events').hidden=!on;$('inspect').setAttribute('aria-expanded',String(on));capture();resize();
}
function next(step){
  let events=filtered(),i=events.indexOf(frame);
  if(!events.length||(timer&&i>=events.length-1))return stopPlay();
  detail(events[(i+step+events.length)%events.length]);
}
$('list').onclick=e=>{let b=e.target.closest('[data-frame]');if(b){stopPlay();detail(lab.events.find(f=>f.id===+b.dataset.frame))}};
$('protocol').onchange=$('observer').onchange=()=>{stopPlay();capture()};
$('previous').onclick=()=>{stopPlay();next(-1)};$('next').onclick=()=>{stopPlay();next(1)};
$('play').onclick=()=>{
  if(timer)return stopPlay();
  let items=filtered();if(!items.length)return;
  if(frame===items.at(-1))detail(items[0]);
  $('play').textContent='Pause';timer=setInterval(()=>next(1),750);
};
$('clear').onclick=()=>{lab.events=[];stopPlay();capture()};
$('inspect').onclick=()=>toggleCapture($('events').hidden);$('closeEvents').onclick=()=>toggleCapture(false);

/* Fichiers portables et récupération locale */
const safe=s=>s.replace(/[^\p{L}\p{N}_. -]/gu,'_').replace(/^\.+|\.+$/g,'').trim().slice(0,90)||'Reseau';
function filename(ext){return safe(lab.state.name)+ext}
function download(name,data,type){
  let a=document.createElement('a');a.download=name;
  let url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:type||'text/plain;charset=utf-8'}));
  a.href=url;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function payload(){
  const s=JSON.stringify(lab.state,null,2);check(new Blob([s]).size<=16*1024*1024,'Projet trop volumineux. Réduis le contenu des fichiers virtuels.');
  return s;
}
async function save(downloadOnly=false){
  if(!commit())return;
  try{
    let s=payload(),name=filename('.json'),baseline=JSON.stringify(lab.state);
    if(!downloadOnly&&window.showSaveFilePicker){
      try{
        let file=await window.showSaveFilePicker({suggestedName:name,types:[{description:'Projet Network Lab',accept:{'application/json':['.json']}}]});
        let out=await file.createWritable();await out.write(s);await out.close();
        saved=baseline;stats();status(file.name+' enregistré.');return;
      }catch(e){if(e.name==='AbortError')return;if(!['SecurityError','NotAllowedError','TypeError','NotSupportedError'].includes(e.name))throw e}
    }
    download(name,s,'application/json');saved=baseline;stats();$('saved').textContent='Export demandé';
    status('Téléchargement de '+name+' demandé. Vérifie le fichier avant de quitter.');
  }catch(e){status(e.message,true)}
}
function openProject(raw,fromDisk=false){
  check(raw===null||!!raw,'Fichier vide.');
  let next=raw?new Lab(JSON.parse(raw)):new Lab();
  if(dirty()&&!confirm('Remplacer le réseau actuel ? Les modifications non enregistrées seront perdues.'))return false;
  clearTimeout(cacheTimer);stopPing();stopPlay();drag=null;ignore=null;frame=null;zoom=1;$('zoom').textContent='100 %';$('smaller').disabled=true;$('larger').disabled=false;
  picked=chosen=start=null;lab=next;cli=new ConsoleLab(lab);logs.clear();history.clear();
  undoStack.length=redoStack.length=0;lastState=JSON.stringify(lab.state);refreshUndo();
  saved=fromDisk||!raw?JSON.stringify(lab.state):'';
  $('project').value=lab.state.name;$('protocol').value='';$('observer').value='';$('events').hidden=true;$('inspect').setAttribute('aria-expanded','false');
  mode('pointer');panel();draw();$('view').scrollTop=$('view').scrollLeft=0;
  status(!raw?'Nouveau projet vide.':fromDisk?'Projet ouvert.':'Copie restaurée. Enregistre le JSON pour le conserver.');return true;
}
function recover(){
  if(!previous)return status('Aucune copie locale antérieure.',true);
  try{openProject(previous)}catch(e){status('Copie incompatible. '+e.message,true)}
}
function svg(){
  let w=Math.max(960,$('plane').clientWidth),h=Math.max(580,$('plane').clientHeight);
  let coords=n=>[80+n.x*(w-160),60+n.y*(h-120)];
  let art=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="sans-serif" text-anchor="middle"><rect width="100%" height="100%" fill="#edf9f3"/><text x="${w/2}" y="24" font-size="17" fill="#115243">${esc(lab.state.name)}</text>`;
  for(let l of lab.links){
    const a=lab.get(l.a),[x,y]=coords(a),[u,v]=coords(lab.get(l.b));
    art+=`<line stroke="${lab.up(a,l.ap)?'#3f846c':'#a94325'}" stroke-width="2.5" x1="${x}" y1="${y}" x2="${u}" y2="${v}"/><text x="${(x+u)/2}" y="${(y+v)/2-5}" font-size="10" fill="#1e423b">${l.ap} ↔ ${l.bp}</text>`;
  }
  for(let n of lab.nodes){
    let [x,y]=coords(n);
    art+=`<g transform="translate(${x},${y})" fill="#193e30"><rect x="-68" y="-30" rx="12" width="136" height="73" fill="#fff" stroke="#90c6ae"/>
      <g transform="translate(-14,-27) scale(.87)" fill="none" stroke="#036d53" stroke-width="2" stroke-linejoin="round">${$('i-'+n.type).innerHTML}</g>
      <text y="15" font-size="13">${esc(n.name.slice(0,16))}</text><text y="32" font-size="11">${esc(n.ip||kinds[n.type])}</text></g>`;
  }
  return art+'</svg>';
}
function showIOS(){
  if(!commit())return;
  const nodes=lab.nodes.filter(Net.iosDevice);
  if(!nodes.length){modal('Configurations IOS','<p>Ajoute un switch L2, un switch L3 ou un routeur, puis configure ses interfaces. Les fichiers sont générés à partir des réglages actuels.</p>');return}
  modal('Configurations IOS',`<div class="stack">
    <label>Équipement<select id="iosDevice">${nodes.map(n=>option(n.id,n.name+' · '+kinds[n.type],picked===n)).join('')}</select></label>
    <pre id="iosPreview" tabindex="0"></pre>
    ${action('iosOne',icon('save')+' Télécharger ce fichier .cfg','primary')}
    ${action('iosAll','Tous les fichiers IOS et le plan IP (.zip)')}
    <small>Configurations IPv4 et IPv6 actuelles pour équipements vierges. Vérifie les noms de ports et les commandes propres au modèle avant toute utilisation. Les ports libres non configurés sont omis.</small>
  </div>`);
  let refresh=()=>{$('iosPreview').textContent=Net.ios(lab.get(val('iosDevice')),lab);$('iosPreview').scrollTop=0};
  $('iosDevice').onchange=refresh;refresh();
}
$('ios').onclick=showIOS;
function exportZip(){
  let files=[['projet.json',payload()],['topologie.svg',svg()]];
  for(let [path,body] of Net.iosFiles(lab))files.push(['IOS/'+path,body]);
  lab.nodes.forEach((n,i)=>{
    let dir='equipements/'+(i+1)+'-'+safe(n.name);
    files.push([dir+'/configuration.txt',config(n)]);
    if(n.startup)files.push([dir+'/demarrage.txt',config({...n,...n.startup})]);
    let j=0;for(let [p,v] of Object.entries(n.files))files.push([dir+'/fichiers/'+(++j)+'-'+safe(p.split('/').pop())+'.txt',v]);
  });
  download(filename('.zip'),zip(files));status('Archive demandée. Pour rouvrir le réseau, extrais projet.json.');
}
function more(){
  if(!commit())return;
  modal('Fichiers et raccourcis',`<div class="stack">
    <p>Pour changer de poste, emporte le simulateur et ton projet JSON. Les équipements et leurs réglages sont regroupés dans ce fichier.</p>
    ${action('json','Télécharger une copie JSON') }
    ${action('zip','Exporter le projet et les configurations (.zip)')}
    ${action('svg','Exporter le plan (.svg)')}
    ${picked?action('txt','Configuration de '+esc(picked.name)+' (.txt)'):''}
    ${previous?action('recover','Restaurer la session précédente'):''}
    ${action('guide','Guide du simulateur')}
    <section class="section"><h3>Raccourcis</h3><p>C · Câble &nbsp; P · Ping &nbsp; Échap · Sélection<br>Ctrl+Z / Y · Annuler / rétablir &nbsp; Ctrl+D · Dupliquer<br>Ctrl+S · Enregistrer &nbsp; Ctrl+O · Ouvrir<br>Suppr · Retirer la sélection</p>
    <small>Simulation IPv4 locale. Les projets .pkt, les systèmes réels et les captures PCAP ne sont pas pris en charge. La copie du navigateur dépend de cet ordinateur et du chemin du fichier.</small></section></div>`);
}
$('modalBody').onclick=e=>{
  let b=e.target.closest('[data-action]');if(!b)return;
  try{
    switch(b.dataset.action){
      case 'guide':guide();return;
      case 'iosOne':{let n=lab.get(val('iosDevice'));download(Net.iosName(n)+'.cfg',Net.ios(n,lab));break}
      case 'iosAll':download(filename('-IOS.zip'),zip(Net.iosFiles(lab)));break;
      case 'json':save(true);break;
      case 'zip':exportZip();break;
      case 'svg':download(filename('.svg'),svg(),'image/svg+xml');break;
      case 'txt':download(safe(picked.name)+'.txt',config(picked));break;
      case 'recover':recover();break;
    }
    $('modal').close();
  }catch(err){$('modalError').textContent=err.message}
};
$('cancel').onclick=()=>$('modal').close();
$('new').onclick=()=>openProject(null);
$('open').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  let f=e.target.files[0];e.target.value='';if(!f)return;
  try{
    check(f.size<=16*1024*1024,'Projet limité à 16 Mo.');check(f.size>0,'Fichier vide.');
    const text=await f.text();openProject(text.replace(/^\uFEFF/,''),true);
  }catch(err){status('Ouverture impossible. '+(err instanceof SyntaxError?'Choisis un fichier JSON Network Lab.':err.message),true)}
};
$('save').onclick=()=>save();$('more').onclick=more;
$('project').oninput=()=>{lab.state.name=val('project')||'Mon réseau';changed();batchName=true};
$('project').onblur=()=>{batchName=false;$('project').value=lab.state.name};
window.addEventListener('keydown',e=>{
  if($('modal').open)return;
  let k=e.key.toLowerCase();
  if((e.metaKey||e.ctrlKey)&&!e.target.matches('input,textarea,select')&&['z','y','d'].includes(k)){
    e.preventDefault();if(k==='d')duplicate();else restoreStep(k==='y'||e.shiftKey);return;
  }
  if((e.metaKey||e.ctrlKey)&&['s','o'].includes(k)){e.preventDefault();if(k==='s')save();else $('file').click();return}
  if(k==='escape'){document.body.classList.remove('wideLab');mode('pointer');stopPing();return}
  if(e.ctrlKey||e.metaKey||e.altKey||e.repeat||e.target.matches('input,textarea,select'))return;
  if(k==='c')mode('cable');else if(k==='p')mode('ping');else if(k==='delete')remove();
});
window.addEventListener('pagehide',()=>{
  if(lab.nodes.length){try{localStorage.setItem(memoryKey,JSON.stringify(lab.state))}catch{}}
});
window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=''}});
if(window.ResizeObserver)new ResizeObserver(resize).observe($('view'));else window.addEventListener('resize',resize);
/* Historique du projet, contrôle des chemins et imports locaux. */
const undoStack=[],redoStack=[];
let lastState=JSON.stringify(lab.state),batchName=false;
function refreshUndo(){
  $('undo').disabled=!undoStack.length;$('redo').disabled=!redoStack.length;
}
function remember(){
  let next=JSON.stringify(lab.state);if(next===lastState)return;
  if(!batchName)undoStack.push(lastState);
  let length=0;for(let i=undoStack.length-1;i>=0;i--){
    length+=undoStack[i].length;
    if(i>0&&(length>10000000||undoStack.length-i>45)){undoStack.splice(0,i+1);break}
  }
  redoStack.length=0;lastState=next;refreshUndo();
}
function restoreStep(redo){
  let from=redo?redoStack:undoStack,to=redo?undoStack:redoStack;
  if(!from.length)return;
  if(pending&&!confirm('Abandonner les champs non appliqués ?'))return;
  let next=new Lab(JSON.parse(from.at(-1)));
  stopPing();stopPlay();pending=false;frame=null;drag=null;to.push(lastState);lastState=from.pop();
  let id=picked?.id;lab=next;cli=new ConsoleLab(lab);logs.clear();history.clear();
  $('project').value=lab.state.name;mode('pointer');select(lab.get(id)||null,false);
  changed();draw();refreshUndo();status(redo?'Modification rétablie.':'Modification annulée.');
}
$('undo').onclick=()=>restoreStep(false);$('redo').onclick=()=>restoreStep(true);
function duplicate(){
  if(!picked||!commit())return;
  const n=picked;
  let copy=lab.add(n.type,n.x>.8?n.x-.16:n.x+.16,n.y>.76?n.y-.16:n.y+.16);
  const fields={id:copy.id,name:copy.name,x:copy.x,y:copy.y};
  Object.assign(copy,Net.clone(n),fields,{startup:null,power:false});
  select(copy,false);changed();draw();status('Copie éteinte • Modifie ses IP et son identifiant de routage avant de la démarrer.');
}
function ospfTab(n){
  let o=Net.settings(n).ospf,neighbors=Net.report(lab,n,'neighbor');
  let ifaces=lab.endpoints(n).map(e=>e.p+'   '+e.ip).join('\n')||'Aucune adresse active.';
  return `<form id="ospfForm" class="stack">
    <div class="row"><h3>OSPFv2</h3><span class="pill">${o?'Processus '+o.pid:'Inactif'}</span></div>
    ${n.type==='l3'&&!n.routing?'<p class="error">Active le routage IP dans Routage pour participer à OSPF.</p>':''}
    <pre class="readout">${esc(ifaces)}</pre>
    ${area('Configuration du processus','ospfLines',Net.getOspf(n),'router ospf 1\nrouter-id 1.1.1.1\nnetwork 10.0.0.0 0.0.0.255 area 0')}
    <div class="pair">${action('suggestOSPF','Préparer la zone 0') }${action('wipeOSPF','Vider le champ')}</div>
    <small>La proposition reprend les réseaux configurés. Ajuste les zones et les interfaces passives, puis applique. Un champ vide supprime le processus. Les coûts se règlent en console avec ip ospf cost.</small>
    ${submit}
    </form>
    <section class="section"><h3>Voisinages</h3><pre class="readout">${esc(neighbors)}</pre>
    ${action('hello','Tracer les Hello OSPF')}
    <h3>Routes apprises</h3><pre class="readout">${esc(Net.routeText(lab,n,'ospf'))}</pre>
    <small>Calcul à convergence immédiate. Les temporisations et l’élection DR/BDR ne sont pas simulées.</small></section>`;
}
function suggestOSPF(){
  const o=Net.settings(picked).ospf;
  let ends=lab.endpoints(picked),nets=[...new Set(ends.map(e=>Net.network(e.ip)))];
  let lines=['router ospf '+(o?.pid||1)];
  if(o?.rid||ends[0])lines.push('router-id '+(o?.rid||addr(ends[0].ip)));
  for(let net of nets)lines.push('network '+addr(net)+' '+mask(bits(net)).split('.').map(v=>255-Number(v)).join('.')+' area 0');
  $('ospfLines').value=lines.join('\n');$('ospfLines').dispatchEvent(new Event('input',{bubbles:true}));
}
function detailRows(n){
  let parts=[];
  if(Net.capable(n))parts.push(['Routes IPv4',Net.routeText(lab,n)],['Baux DHCP',Net.overview(lab,n,'dhcp')],['ACL',Net.overview(lab,n,'acl')]);
  if(n.type==='router')parts.push(['Traductions NAT',Net.overview(lab,n,'nat')]);
  if(Net.switching(n))parts.push(['Spanning Tree',Net.overview(lab,n,'tree')],['Sécurité des ports',Net.overview(lab,n,'security')]);
  if(Net.ipv6Table&&n.type!=='hub')parts.push(['IPv6',Net.ipv6Table(lab,n)]);
  return parts.map(([t,v])=>`<details class="section"><summary>${t}</summary><pre class="readout">${esc(v)}</pre></details>`).join('');
}
function guide(){
  const pages=[
    ['Construire et tester','Place les appareils et branche les ports avec Câble. Dans Config, saisis les IP avec masque et passerelle. Choisis Ping puis les deux appareils. Pas à pas ouvre la capture au premier échange du ping. Les flèches parcourent les traversées de câble déjà calculées. Diagnostic teste les chemins IPv4 sur une copie du réseau.','ipconfig /all\nping 192.168.10.1\narp -a\ntracert intranet.lab'],
    ['Inter-VLAN sur switch L3','Mets les ports des postes en accès sur leur VLAN. Dans Routage, active le routage IP et crée une passerelle par VLAN. Une SVI active nécessite au moins un port actif dans ce VLAN. Le mode routed transforme un port du switch en interface IP.','vlan 10\ninterface Fa0/1\n switchport mode access\n switchport access vlan 10\n exit\ninterface Vlan10\n ip address 192.168.10.1 255.255.255.0\n no shutdown\n exit\nip routing'],
    ['Routage sur trunk 802.1Q','Sur le switch, utilise un trunk autorisant les VLAN du routeur. Crée une sous-interface par VLAN sur le routeur. Le port parent doit être actif.','interface Gi0/0\n no shutdown\n exit\ninterface Gi0/0.10\n encapsulation dot1Q 10\n ip address 192.168.10.1 255.255.255.0\n exit'],
    ['OSPFv2 et panne de lien','L’onglet OSPF définit un processus par routeur ou switch L3. Les identifiants de routeurs doivent être uniques. Les interfaces voisines partagent un sous-réseau et une zone. Mets les LAN sans voisins en passif. Sur un câble, clique sur Simuler une panne, puis consulte la nouvelle route. Les coûts se règlent en mode interface.','router ospf 1\n router-id 1.1.1.1\n network 10.0.0.0 0.255.255.255 area 0\n network 192.168.10.0 0.0.0.255 area 1\n passive-interface Gi0/1\n exit\ninterface Gi0/0\n ip ospf cost 10\n exit\nshow ip ospf neighbor\nshow ip route ospf'],
    ['RIPv2 et routes statiques','Le modèle simplifié de RIPv2 prend en compte les réseaux majeurs, les interfaces passives et une limite de 15 sauts. À préfixe égal, la route connectée est prioritaire, suivie de la route statique, puis d’OSPF et de RIP.','router rip\n version 2\n no auto-summary\n network 10.0.0.0\n network 192.168.10.0\n exit\nshow ip route rip\nip route 0.0.0.0 0.0.0.0 10.0.0.1'],
    ['DHCP, relais et DNS','Configure une plage sur un serveur ou sur un appareil IOS. Pour un serveur distant, utilise ip helper-address sur l’interface de la passerelle côté clients. Vérifie le chemin retour. Sur le PC, active DHCP ou tape ipconfig /renew.','ip dhcp excluded-address 192.168.10.1 192.168.10.99\nip dhcp pool bureau\n network 192.168.10.0 255.255.255.0\n default-router 192.168.10.1\n dns-server 192.168.30.10\n exit\nshow ip dhcp binding'],
    ['IPv6 statique','Sur un PC, ouvre Config puis IPv6 statique. Sur les routeurs et switches L3, active le routage IPv6. Les passerelles et prochains sauts se configurent avec leurs adresses unicast. Les échanges NDP et ICMPv6 sont visibles dans Trames.','ipv6 unicast-routing\ninterface Gi0/0\n ipv6 address 2001:db8:1::1/64\n no shutdown\n exit\nshow ipv6 route\nshow ipv6 neighbors\nping ipv6 2001:db8:1::10'],
    ['Boucles et ports des switches','La simulation élit une racine par VLAN sur les liens directs entre switches. Consulte les ports bloqués avec show spanning-tree. La sécurité de port peut mémoriser les adresses MAC. Corrige la cause d’une violation puis désactive et réactive le port.','spanning-tree vlan 10 root primary\nshow spanning-tree vlan 10\ninterface Fa0/1\n switchport port-security\n switchport port-security maximum 1\n switchport port-security mac-address sticky\n exit\nshow port-security'],
    ['ACL et traduction IPv4','Les ACL numérotées suivent leur ordre de saisie avec refus implicite. La traduction statique et la surcharge PAT sont simulées sur les routeurs. Adapte les ports à ton plan.','access-list 10 permit 192.168.10.0 0.0.0.255\ninterface Gi0/0\n ip nat inside\n exit\ninterface Gi0/1\n ip nat outside\n exit\nip nat inside source list 10 interface Gi0/1 overload\nshow ip nat translations\nshow access-lists'],
    ['Conserver et transférer','Enregistrer crée un JSON portable. IOS produit des scripts pour le projet et un plan IP. Dans Console, Importer .cfg remplace les réglages actifs après validation. Active TFTP dans Services avant de copier une configuration. Le dossier virtuel du serveur est /srv/tftp.','copy running-config startup-config\ncopy running-config tftp://192.168.30.10/SW1.cfg'],
    ['Portée du simulateur','Les commandes et les paquets sont modélisés hors ligne. Les exemples sont à adapter à ta topologie. Les calculs de routage et de Spanning Tree sont instantanés. Il n’y a ni IOS réel, ni système Linux complet, ni connexion à du matériel, ni lecture de fichiers .pkt ou .pka. Tape help dans une console pour consulter les commandes disponibles.','']
  ];
  modal('Guide du simulateur',`<div id="guide">${pages.map(([title,text,sample],i)=>`<details ${i===0?'open':''}><summary>${esc(title)}</summary><p>${esc(text)}</p>${sample?'<pre>'+esc(sample)+'</pre>':''}</details>`).join('')}</div>`);
}

function audit(){
  if(!commit())return;
  const snapshot=new Lab(lab.state),nodes=snapshot.nodes,problems=[],adj=[],seen=new Map();
  snapshot.errDisabled=new Set(lab.errDisabled);
  for(let n of nodes){
    if(!n.power){problems.push(n.name+' est éteint.');continue}
    if(host(n)&&!n.ip)problems.push(n.name+' • IPv4 non attribuée.');
    if(host(n)&&n.ip&&n.gw&&!Net.inside(n.gw,n.ip))problems.push(n.name+' • Passerelle hors du sous-réseau.');
    if(n.type==='l3'&&!n.routing&&Object.keys(n.svis).length>1)problems.push(n.name+' • Routage IP désactivé.');
    for(let e of snapshot.endpoints(n)){
      let k=addr(e.ip);if(seen.has(k))problems.push(k+' • Adresse répétée sur '+seen.get(k)+' et '+n.name+'. Vérifie les segments.');
      seen.set(k,n.name);
    }
    if(Net.capable(n)&&Net.settings(n).ospf){
      let g=Net.topology(snapshot).get(n);
      if(g){adj.push([n.name,g.rid,g.neighbors.map(e=>e.b.n.name+' / '+e.port.area).join(', ')||'—',Net.ospf(snapshot,n).length]);
        for(let msg of g.issues)problems.push(n.name+' • '+msg);
        if(!g.neighbors.length)problems.push(n.name+' • Aucun voisin OSPF.');
      }
    }
  }
  for(let l of snapshot.links){
    let a=snapshot.get(l.a),b=snapshot.get(l.b),title=a.name+' '+l.ap+' ↔ '+b.name+' '+l.bp;
    if(!snapshot.up(a,l.ap))problems.push(title+' • '+(l.disabled?'Panne simulée':'Liaison inactive'));
    else if(Net.switching(a)&&Net.switching(b)){
      let u=a.ifaces[l.ap],v=b.ifaces[l.bp];
      if(u.mode!==v.mode&&[u.mode,v.mode].includes('trunk'))problems.push(title+' • Modes différents.');
      if(u.mode==='trunk'&&v.mode==='trunk'&&(Net.cfg(a,l.ap).nativeVlan||1)!==(Net.cfg(b,l.bp).nativeVlan||1))problems.push(title+' • VLAN natifs différents.');
    }
  }
  let hosts=nodes.filter(n=>host(n)&&n.ip&&n.power),targets=hosts.slice(0,12);
  let pairs=targets.map(a=>targets.map(b=>a===b?null:snapshot.test(a,addr(b.ip))));
  const rows=arr=>arr.map(r=>'<tr>'+r.map(k=>'<td>'+esc(k)+'</td>').join('')+'</tr>').join('');
  let tests=pairs.flat().filter(Boolean),ok=tests.filter(x=>x.ok).length;
  modal('Diagnostic réseau',`<div id="netCheck" class="stack">
    <div class="measures"><div><strong>${ok}/${tests.length}</strong><small>Pings réussis</small></div><div><strong>${adj.length}</strong><small>Équipements OSPF</small></div><div><strong>${problems.length}</strong><small>Points à vérifier</small></div></div>
    <h3>Connectivité IPv4</h3>
    ${tests.length?`<small>Ligne = source, colonne = destination. Sélectionne une case pour voir le chemin ou le motif du refus.</small>
      <div class="scrollTable"><table><thead><tr><th>Depuis ↓</th>${targets.map(n=>'<th>'+esc(n.name)+'</th>').join('')}</tr></thead>
      <tbody>${pairs.map((row,i)=>`<tr><th>${esc(targets[i].name)}</th>${row.map((v,j)=>`<td>${v?`<button data-pair="${i}/${j}" class="${v.ok?'success':'fail'}">${v.ok?'OK':'Échec'}</button>`:'—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="readout" id="checkResult" aria-live="polite"></div>`:'<p>Il faut deux hôtes allumés avec une IPv4 pour lancer la matrice.</p>'}
    ${adj.length?`<h3>OSPFv2</h3><div class="scrollTable"><table><thead><tr><th>Appareil</th><th>Router ID</th><th>Voisin / zone</th><th>Routes</th></tr></thead><tbody>${rows(adj)}</tbody></table></div>`:''}
    ${problems.length?'<h3>À vérifier</h3>'+problems.map(v=>'<p>'+esc(v)+'</p>').join(''):''}
    <small>Calcul isolé sur une copie de la configuration, sans les caches de la session. Les 12 premiers hôtes adressés sont testés. Un refus peut être volontaire.</small></div>`);
  if(!tests.length)return;
  function show(i,j){
    let r=pairs[i][j],a=targets[i],b=targets[j];
    $('checkResult').innerHTML=`<b>${esc(a.name)} → ${esc(b.name)}</b><p>${esc(r.ok?r.path.join(' → '):r.text)}</p><button id="realPing">Envoyer et voir les trames</button>`;
    $('realPing').onclick=()=>{$('modal').close();ping(lab.get(a.id),addr(b.ip))};
  }
  $('netCheck').onclick=e=>{let b=e.target.closest('[data-pair]');if(b)show(...b.dataset.pair.split('/').map(Number))};show(0,1);
}
$('audit').onclick=audit;
function openConfig(){
  let n=picked;
  modal('Importer une configuration',`<form class="stack" id="cfgForm">
    <p>Remplacer la configuration active de <strong>${esc(n.name)}</strong> par un script IOS compatible. Le câblage et la configuration de démarrage sont conservés.</p>
    <input id="cfgFile" type="file" accept=".txt,.cfg,.ios,.conf">
    ${area('Script à vérifier puis appliquer','cfgLines','','Colle ici les commandes ou choisis un fichier…')}
    <small>Seules les commandes simulées sont acceptées. Si une ligne est refusée, l’équipement reste inchangé.</small>
    <button class="primary">Vérifier et appliquer</button></form>`,()=>{
    let text=val('cfgLines');check(text&&text.length<300000,'Script vide ou trop long.');
    const sandbox=new Lab(),d=sandbox.add(n.type),shell=new ConsoleLab(sandbox);d.name=n.name;
    let count=0;
    for(let [i,line] of text.split(/\r?\n/).entries()){
      line=line.trim();if(!line||line.startsWith('!'))continue;
      check(!/^(?:reload|power|erase|show|ping|traceroute|write|wr|copy|clear|ssh|curl|do)\b/i.test(line)&&line.length<=1024,'Ligne '+(i+1)+' • Commande hors configuration.');
      let r=shell.execute(d,line);check(r.ok,'Ligne '+(i+1)+' • '+line+' • '+r.text);count++;
    }
    check(count>0,'Aucune commande.');
    let next=Net.snapshot(d);delete n.advanced;delete n.v6;Object.assign(n,next);cli.modes.delete(n.id);lab.clear();stopPing();changed();panel();draw();status(count+' lignes appliquées à '+n.name+'.');
  });
  const dest=$('cfgLines');$('cfgFile').onchange=async e=>{
    let f=e.target.files[0];if(!f)return;
    try{check(f.size<300000,'Fichier trop volumineux.');dest.value=await f.text()}catch(err){$('modalError').textContent=err.message}
  };
}
function exportFrames(){
  let rows=filtered().map(f=>[f.id,f.proto,f.kind,lab.get(f.from).name,f.fp,lab.get(f.to).name,f.tp,f.smac,f.dmac,f.tag,f.sip,f.dip,f.ttl,f.size]);
  rows.unshift(['N°','Protocole','Message','De','Port','Vers','Port','MAC source','MAC destination','VLAN','Source','Destination','TTL','Octets']);
  download(filename('-trames.csv'),'\ufeff'+rows.map(row=>row.map(v=>'"'+String(v??'').replace(/^\s*[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"').join(';')).join('\r\n'),'text/csv;charset=utf-8');
}
$('csvFrames').onclick=exportFrames;
function animateHop(f){
  let el=$('hop');if(!el)return;
  el.hidden=!f||$('events').hidden;
  if(el.hidden)return;
  const [x,y]=xy(lab.get(f.from)),[tx,ty]=xy(lab.get(f.to));
  el.textContent=f.proto;
  let shift=t=>'translate(-50%,-50%) translate('+(x+(tx-x)*t)+'px,'+(y+(ty-y)*t)+'px)';
  el.style.transform=shift(.5);
  if(el.animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    el.getAnimations().forEach(a=>a.cancel());
    el.animate([{transform:shift(.15)},{transform:shift(.85)}],{duration:timer?660:430,easing:'ease-in-out'});
  }
}
function complete(e){
  let q=val('cmd').toLowerCase();if(!q||e.shiftKey)return;
  const terms=['enable','configure terminal','interface ','interface range ','interface vlan ','ip address ','ip route ','ip routing','ip ospf cost ','ip dhcp pool ','ip helper-address ','router ospf ','router-id ','network ','passive-interface ','no shutdown','show ip route','show ip interface brief','show ip protocols','show ip ospf neighbor','show ip ospf interface','show ip ospf database','show running-config','show startup-config','show vlan brief','show interfaces trunk','show mac address-table','show spanning-tree','show access-lists','show ip nat translations','show port-security','show ip dhcp binding','switchport mode access','switchport mode trunk','switchport access vlan ','switchport trunk allowed vlan ','copy running-config startup-config','traceroute ','ping ','ipconfig /all','ipconfig /renew','ip addr','arp -a','nslookup ','curl http://'];
  let hits=terms.filter(t=>t.startsWith(q));if(!hits.length)return;
  e.preventDefault();if(hits.length===1)$('cmd').value=hits[0];else{log(picked,hits.join('  ·  '));showLog(picked)}
}
refreshUndo();

$('smaller').disabled=true;panel();draw();
})();
