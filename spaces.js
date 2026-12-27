'use strict';
/* Espaços pessoais: rituais, conquistas, pendências, casa, momentos, lista de vida, futuro, foco, personalização */

/* ---------- imagens (IndexedDB) ---------- */
const IMG={};
const idb=()=>new Promise((ok,no)=>{const r=indexedDB.open('meuplanner-img',1);r.onupgradeneeded=()=>r.result.createObjectStore('img');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function idbRun(mode,fn){const d=await idb();return new Promise((ok,no)=>{const t=d.transaction('img',mode),out=fn(t.objectStore('img'));t.oncomplete=()=>{d.close();ok(out)};t.onerror=t.onabort=()=>{d.close();no(t.error)}})}
async function putImg(id,data){IMG[id]=data;try{await idbRun('readwrite',s=>s.put(data,id))}catch(e){toast('A foto não pôde ser guardada neste aparelho.')}}
function dropImg(id){if(!id)return;delete IMG[id];idbRun('readwrite',s=>s.delete(id)).catch(()=>{})}
const imgsReady=idbRun('readonly',s=>{s.openCursor().onsuccess=e=>{const c=e.target.result;if(c){IMG[c.key]=c.value;c.continue()}}}).then(()=>{if(views.hoje&&$('#sheet').hidden)render()}).catch(()=>{});
const usedImgs=()=>Object.fromEntries([...db.wishes,...db.board].filter(x=>x.img&&IMG[x.img]).map(x=>[x.img,IMG[x.img]]));
const shrink=file=>new Promise((ok,no)=>{const r=new FileReader();r.onerror=no;r.onload=()=>{const i=new Image();i.onerror=no;i.onload=()=>{const k=Math.min(1,900/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*k);c.height=Math.round(i.height*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);ok(c.toDataURL('image/jpeg',.72))};i.src=r.result};r.readAsDataURL(file)});
const pic=(id,alt)=>id&&IMG[id]?`<img class="pic" src="${esc(IMG[id])}" alt="${esc(alt)}">`:'';

/* ---------- categorias personalizáveis ---------- */
const CATS={
  pend:['Categorias de pendências',['Estou esperando','Preciso resolver','Preciso pesquisar','Estou planejando']],
  wish:['Tipos da lista de vida',['Experiência','Viagem','Lugar','Restaurante','Livro','Filme','Habilidade','Sonho']],
  room:['Ambientes da casa',['Geral','Quarto','Sala','Cozinha','Banheiro','Área de serviço']]};
const cats=k=>db.settings.cats?.[k]?.length?db.settings.cats[k]:CATS[k][1];
const opts=(list,cur)=>Object.fromEntries([...new Set([...list,...(cur?[cur]:[])])].map(x=>[x,x]));
const restDay=d=>(db.settings.restDays||[]).includes(toDate(d).getDay());
const hidden=k=>!!db.settings.hidden?.[k];

/* ---------- registros: um formulário para todos ---------- */
const CHORE={rotina:'Tarefa da casa',manutencao:'Manutenção',organizacao:'Organização'};
const MOMENT={aniversario:'Aniversário',data:'Data comemorativa',passeio:'Passeio',viagem:'Viagem',evento:'Evento'};
const WSTATUS={quero:'Quero',planejando:'Planejando',feito:'Realizado'};
const RECS={
  pend:{one:'pendência',fields:(x,p)=>[
    {name:'title',label:'O que é',required:true,value:x?.title??p?.title},
    {name:'cat',label:'Situação',type:'select',options:opts(cats('pend'),x?.cat),value:x?.cat??p?.cat},
    {name:'date',label:'Prazo ou lembrete (opcional)',type:'date',value:x?.date},
    {name:'notes',label:'Observações',type:'textarea',value:x?.notes}]},
  chores:{one:'cuidado da casa',fields:x=>[
    {name:'title',label:'O que fazer',required:true,value:x?.title},
    {name:'kind',label:'Tipo',type:'select',options:CHORE,value:x?.kind},
    {name:'room',label:'Ambiente',type:'select',options:opts(cats('room'),x?.room),value:x?.room},
    {name:'every',label:'Repetir',type:'select',options:{0:'Não repete',1:'Todo dia',7:'Toda semana',15:'A cada 15 dias',30:'A cada mês',90:'A cada 3 meses',180:'A cada 6 meses',365:'A cada ano'},value:x?x.every:7},
    {name:'date',label:'Próxima vez',type:'date',required:true,value:x?.date||today()}]},
  bills:{one:'conta da casa',fields:x=>[
    {name:'title',label:'Conta',required:true,value:x?.title},
    {name:'cents',label:'Valor habitual (R$, opcional)',type:'money',value:moneyInput(x?.cents)},
    {name:'dueDay',label:'Dia do vencimento (1 a 31)',type:'number',required:true,value:x?.dueDay}],
    check:d=>Number.isInteger(d.dueDay)&&d.dueDay<=31?'':'O dia deve ser um número de 1 a 31.',
    extra:{since:()=>today().slice(0,7)}},
  moments:{one:'momento',ics:true,fields:(x,p)=>[
    {name:'title',label:'Nome',required:true,value:x?.title},
    {name:'kind',label:'Tipo',type:'select',options:MOMENT,value:x?.kind},
    {name:'date',label:'Data',type:'date',required:true,value:x?.date||p?.date||today()},
    {name:'yearly',label:'Repete todo ano?',type:'select',options:{'':'Não',sim:'Sim'},value:x?.yearly},
    {name:'remind',label:'Avisar na tela Hoje',type:'select',options:{1:'1 dia antes',7:'1 semana antes',15:'15 dias antes',30:'1 mês antes'},value:x?x.remind:7},
    {name:'cents',label:'Orçamento (R$, opcional)',type:'money',value:moneyInput(x?.cents)},
    {name:'ideas',label:'Ideias (presente, lugar, tema)',type:'textarea',value:x?.ideas},
    {name:'prep',label:'Preparativos (um por linha; comece com ✓ o que já fez)',type:'textarea',value:x?.prep}]},
  wishes:{one:'item da lista',fields:(x,p)=>[
    {name:'title',label:'O que você quer viver',required:true,value:x?.title??p?.title},
    {name:'kind',label:'Tipo',type:'select',options:opts(cats('wish'),x?.kind),value:x?.kind},
    {name:'status',label:'Status',type:'select',options:WSTATUS,value:x?.status},
    {name:'prio',label:'Prioridade',type:'select',options:{'2':'Média','1':'Alta','3':'Um dia'},value:x?.prio},
    {name:'cents',label:'Custo estimado (R$, opcional)',type:'money',value:moneyInput(x?.cents)},
    {name:'notes',label:'Observações',type:'textarea',value:x?.notes},
    {name:'img',label:'Imagem (opcional)',type:'image',value:x?.img}]},
  board:{one:'inspiração',fields:x=>[
    {name:'title',label:'Palavra, frase ou sonho',required:true,value:x?.title},
    {name:'img',label:'Imagem (opcional)',type:'image',value:x?.img}]},
  wins:{one:'conquista',fields:x=>[
    {name:'title',label:'O que você conquistou',required:true,value:x?.title},
    {name:'date',label:'Quando',type:'date',required:true,value:x?.date||today()},
    {name:'size',label:'Tamanho',type:'select',options:{pequena:'Pequena',grande:'Grande'},value:x?.size},
    {name:'notes',label:'Como foi',type:'textarea',value:x?.notes}]},
  sessions:{one:'sessão',fields:x=>[
    {name:'title',label:'No que focou',required:true,value:x?.title},
    {name:'kind',label:'Tipo',type:'select',options:FOCUS,value:x?.kind},
    {name:'min',label:'Minutos',type:'number',required:true,value:x?.min},
    {name:'date',label:'Data',type:'date',required:true,value:x?.date||today()}]}
};
function recForm(list,x,preset){
  const def=RECS[list];
  openForm({title:(x?'Editar ':'Adicionar ')+def.one,fields:def.fields(x,preset),
    extra:x?`<div class="btns"><button type="button" class="btn" data-act="recArchive" data-l="${list}" data-id="${esc(x.id)}">${x.archived?'Desarquivar':'Arquivar'}</button>${def.ics?`<button type="button" class="btn" data-act="recIcs" data-id="${esc(x.id)}">Calendário do iPhone</button>`:''}</div>`:'',
    onSave:(d,fail)=>{
      const bad=def.check?.(d);if(bad){fail(bad);return false}
      if('every' in d)d.every=Number(d.every);
      if('img' in d){ // string nova = foto escolhida; vazio = mantém
        if(d.img){const id=uid();putImg(id,d.img);dropImg(x?.img);d.img=id}else d.img=x?.img||''}
      if(list==='wishes')d.doneAt=d.status==='feito'?(x?.doneAt||today()):'';
      const added=x?{}:Object.fromEntries(Object.entries(def.extra||{}).map(([k,f])=>[k,f()]));
      upsert(list,x,{...d,...added});
    },
    onDelete:x&&(()=>{dropImg(x.img);remove(list,x.id)})});
}
const live=l=>db[l].filter(x=>!x.archived);
const archivedBlock=(l,label)=>{const old=db[l].filter(x=>x.archived);return old.length?`<h2>Arquivados</h2>`+card(old.map(x=>line(l,x,label?label(x):''))):''};
const line=(l,x,sub,side='')=>`<div class="row"><button class="grow" data-act="rec" data-l="${l}" data-id="${esc(x.id)}">${esc(x.title)}<small>${esc(sub)}</small></button>${side}</div>`;

/* ---------- datas ---------- */
function nextDate(m,from=today()){
  if(!m.yearly) return m.date;
  const at=y=>{const [,mo,d]=m.date.split('-').map(Number),last=new Date(y,mo,0).getDate();return y+'-'+pad(mo)+'-'+pad(Math.min(d,last))};
  const y=Number(from.slice(0,4));return at(y)>=from?at(y):at(y+1);
}
const momentOn=d=>live('moments').filter(m=>d>=m.date&&nextDate(m,d)===d);
const daysTo=d=>Math.round((toDate(d)-toDate(today()))/864e5);
const when=d=>{const n=daysTo(d);return n===0?'hoje':n===1?'amanhã':n<0?'passou em '+fmtDate(d):'em '+n+' dias'};
const momentRow=m=>{const lines=String(m.prep||'').split('\n').filter(l=>l.trim()),done=lines.filter(l=>l.trim().startsWith('✓')).length;
  return line('moments',m,[MOMENT[m.kind],fmtDate(nextDate(m)),when(nextDate(m)),m.cents?'orçamento '+brl(m.cents):'',lines.length?done+' de '+lines.length+' preparativos':''].filter(Boolean).join(' · '))};

/* ---------- contas da casa: pagas quando há a despesa no financeiro ---------- */
const billPaid=(b,m)=>db.tx.some(t=>t.bill===b.id&&t.billMonth===m);
function billDue(b){ // primeiro mês em aberto
  let m=b.since||today().slice(0,7);
  for(let i=0;i<60&&billPaid(b,m);i++){const d=toDate(m+'-01');d.setMonth(d.getMonth()+1);m=iso(d).slice(0,7)}
  const [y,mo]=m.split('-').map(Number);
  return {month:m,date:m+'-'+pad(Math.min(b.dueDay,new Date(y,mo,0).getDate()))};
}
const billRow=b=>{const d=billDue(b);return line('bills',b,`${d.date<today()?'venceu':'vence'} ${fmtDate(d.date)}${b.cents?' · '+brl(b.cents):''}`,`<button class="btn" data-act="billPay" data-id="${esc(b.id)}">Pagar</button>`)};
const choreRow=c=>line('chores',c,`${CHORE[c.kind]||''} · ${c.room} · ${c.date?when(c.date):'feito'}`,c.date?`<button class="btn" data-act="choreDone" data-id="${esc(c.id)}">Feito</button>`:'');
const pendRow=x=>line('pend',x,[x.cat,x.date?'prazo '+fmtDate(x.date)+(x.date<today()?' (passou)':''):'',x.notes].filter(Boolean).join(' · '),`<button class="btn" data-act="recArchive" data-l="pend" data-id="${esc(x.id)}">Resolvido</button>`);
const shopping=()=>db.inbox.filter(n=>n.kind==='compra'&&!n.archived);
const shoppingBlock=title=>`<h2>${title}</h2>`+card(shopping().map(noteRow),'Nada para comprar.')+'<div class="btns"><button class="btn" data-act="buyAdd">+ Compra</button></div>';

/* avisos que aparecem na tela Hoje */
function reminders(short){
  const d=today(),lim=addDays(d,short?1:3),rows=[];
  live('bills').filter(b=>billDue(b).date<=lim).forEach(b=>rows.push(billRow(b)));
  live('pend').filter(x=>x.date&&x.date<=lim).sort(by('date')).forEach(x=>rows.push(pendRow(x)));
  live('moments').filter(m=>{const n=daysTo(nextDate(m));return n>=0&&n<=(short?1:Number(m.remind)||7)}).forEach(m=>rows.push(momentRow(m)));
  if(!short) live('chores').filter(c=>c.date&&c.date<=d).forEach(c=>rows.push(choreRow(c)));
  return rows.length?'<h2>Lembretes</h2>'+card(rows):'';
}

/* ---------- rituais ---------- */
const FEEL={'':'Prefiro não marcar',tranquila:'Tranquila',animada:'Animada',bem:'Bem',cansada:'Cansada',ansiosa:'Ansiosa',triste:'Triste',sobrecarregada:'Sobrecarregada'};
const RITUAL={morning:['Meu começo de dia',[['feel','Como estou chegando'],['intent','O que importa hoje'],['grateful','Algo pelo que sou grata']]],
  evening:['Meu encerramento',[['feel','Como estou agora'],['happened','O que aconteceu'],['grateful','Gratidão'],['reflect','Reflexão ou o que deixo para amanhã']]]};
function ritualForm(k,d){
  const [title,f]=RITUAL[k],cur=dayData(d)[k];
  openForm({title,fields:f.map(([name,label])=>name==='feel'?{name,label,type:'select',options:FEEL,value:cur?.feel}:{name,label,type:'textarea',value:cur?.[name]}),
    extra:k==='morning'&&d===today()?'<div class="stack"><button type="button" class="btn" data-act="prios">Escolher as prioridades do dia</button></div>':'',
    onSave:v=>{if(Object.values(v).some(Boolean))setDay(d,{[k]:v});else delete db.days[d]?.[k]},
    onDelete:cur&&(()=>delete db.days[d][k])});
}

/* ---------- conquistas: as automáticas são lidas dos outros módulos ---------- */
function timeline(){
  const l=live('wins').map(w=>({date:w.date,title:w.title,sub:(w.size==='grande'?'Grande conquista':'Conquista')+(w.notes?' · '+w.notes:''),id:w.id}));
  if(!ui.onlyMine){
    db.tasks.filter(t=>t.done&&t.doneAt).forEach(t=>l.push({date:t.doneAt,title:t.title,sub:'Tarefa concluída'}));
    db.debts.filter(x=>x.total&&paid(x)>=x.total&&x.payments.length).forEach(x=>l.push({date:x.payments.map(p=>p.date).sort().pop(),title:x.name,sub:'Dívida quitada'}));
    db.goals.filter(g=>g.reachedAt).forEach(g=>l.push({date:g.reachedAt,title:g.title,sub:'Meta alcançada'}));
    db.plan.filter(p=>p.freq==='once'&&doneCount(p)>=p.times).forEach(p=>l.push({date:[...p.checks].sort().pop(),title:p.text,sub:'Projeto 2027'}));
    live('wishes').filter(w=>w.doneAt).forEach(w=>l.push({date:w.doneAt,title:w.title,sub:'Da minha lista de vida'}));
  }
  return l.sort((a,b)=>b.date.localeCompare(a.date));
}

/* ---------- foco ---------- */
const FOCUS={estudo:'Estudos',trabalho:'Trabalho',pessoal:'Pessoal'};
const left=()=>{const t=db.timer;return t?Math.max(0,t.end?Math.round((t.end-Date.now())/1000):t.left):0};
const clock=s=>pad(Math.floor(s/60))+':'+pad(s%60);
function logSession(min){const t=db.timer;if(min>=1)db.sessions.push({id:uid(),title:t.title,kind:t.kind,min,date:today()});db.timer=null}
let audio;
function beep(){try{const o=audio.createOscillator(),g=audio.createGain();o.connect(g);g.connect(audio.destination);g.gain.value=.2;o.frequency.value=660;o.start();o.stop(audio.currentTime+.8)}catch(e){}}
function tick(){
  const t=db.timer;if(!t||!t.end)return;
  if(left()<=0){logSession(t.total);beep();commit('Tempo concluído. Sessão registrada.');return}
  const el=$('#clock');if(el)el.textContent=clock(left());
}
setInterval(()=>{if($('#sheet').hidden)tick()},1000);

/* ---------- páginas ---------- */
const backBtn='<div class="btns"><button class="btn" data-act="go" data-to="hoje">‹ Hoje</button></div>';
const ritualRows=()=>Object.keys(db.days).sort().reverse().flatMap(d=>['morning','evening'].filter(k=>db.days[d][k]).map(k=>{const v=db.days[d][k];return `<div class="row"><button class="grow" data-act="ritual" data-k="${k}" data-d="${d}">${RITUAL[k][0]}<small>${fmtDate(d)}${v.feel?' · '+FEEL[v.feel]:''}</small><small>${esc(v.intent||v.happened||v.grateful||v.reflect||'')}</small></button></div>`})).slice(0,60);
const PAGES={
  rituais:{title:'Meus rituais',icon:'☀',add:()=>ritualForm(new Date().getHours()<15?'morning':'evening',today()),view:()=>
    `<div class="btns"><button class="btn primary" data-act="ritual" data-k="morning">Meu começo de dia</button><button class="btn primary" data-act="ritual" data-k="evening">Meu encerramento</button></div><p class="empty">Opcional. Escreva só o que quiser.</p><h2>Registros</h2>`+card(ritualRows(),'Seus registros aparecem aqui.')},
  andamento:{title:'Em andamento',icon:'⏳',add:()=>recForm('pend'),view:()=>
    cats('pend').concat([...new Set(live('pend').map(x=>x.cat))].filter(c=>!cats('pend').includes(c))).map(c=>`<h2>${esc(c)}</h2>`+card(live('pend').filter(x=>x.cat===c).sort(by('date')).map(pendRow),'Nada aqui.')).join('')+shoppingBlock('Preciso comprar')+archivedBlock('pend',x=>x.cat)},
  casa:{title:'Minha casa',icon:'⌂',add:()=>recForm('chores'),view:()=>
    '<h2>Contas da casa</h2>'+card(live('bills').sort((a,b)=>billDue(a).date.localeCompare(billDue(b).date)).map(billRow),'Cadastre água, luz, internet…')+'<div class="btns"><button class="btn" data-act="recNew" data-l="bills">+ Conta</button></div>'+
    shoppingBlock('Compras')+'<h2>Cuidados e manutenção</h2>'+card(live('chores').sort((a,b)=>String(a.date||'9').localeCompare(String(b.date||'9'))).map(choreRow),'Toque no + para cadastrar.')+archivedBlock('chores')+archivedBlock('bills')},
  momentos:{title:'Momentos especiais',icon:'♡',add:()=>recForm('moments'),view:()=>{
    const all=live('moments').sort((a,b)=>nextDate(a).localeCompare(nextDate(b))),next=all.filter(m=>nextDate(m)>=today()),past=all.filter(m=>nextDate(m)<today());
    return '<h2>Próximos</h2>'+card(next.map(momentRow),'Toque no + para planejar um aniversário, passeio ou viagem.')+(past.length?'<h2>Já vividos</h2>'+card(past.reverse().map(momentRow)):'')+archivedBlock('moments')}},
  lista:{title:'Minha lista de vida',icon:'★',add:()=>recForm('wishes'),view:()=>{
    const f=ui.wish||'',l=live('wishes').filter(w=>!f||w.kind===f).sort((a,b)=>(a.status==='feito')-(b.status==='feito')||String(a.prio).localeCompare(String(b.prio)));
    return `<label>Mostrar<select id="wishFilter"><option value="">Tudo</option>${cats('wish').map(k=>`<option ${k===f?'selected':''}>${esc(k)}</option>`).join('')}</select></label><br>`+
      (l.map(w=>`<div class="card pad">${pic(w.img,w.title)}<button class="grow" data-act="rec" data-l="wishes" data-id="${esc(w.id)}"><strong>${esc(w.title)}</strong><small>${esc([w.kind,WSTATUS[w.status],w.prio==='1'?'prioridade alta':'',w.cents?brl(w.cents):''].filter(Boolean).join(' · '))}</small></button></div>`).join('')||card([],'Toque no + para começar sua lista.'))+archivedBlock('wishes')}},
  futuro:{title:'Meu futuro',icon:'✦',add:()=>recForm('board'),view:()=>{
    const open=today()>='2027-12-01',L=db.letter;
    const tiles=[...live('board').map(x=>['board',x]),...live('wishes').filter(w=>w.img&&w.kind==='Sonho').map(x=>['wishes',x])];
    const letter=L?(open?`<p>Escrita em ${fmtDate(L.savedAt)}.</p><p class="letter">${esc(L.text)}</p>`:`<p>Sua carta está guardada desde ${fmtDate(L.savedAt)}. Ela abre em 1º de dezembro de 2027.</p>`)+'<div class="btns"><button class="btn" data-act="letter">'+(open?'Editar':'Escrever outra no lugar')+'</button><button class="btn danger" data-act="letterDel">Excluir carta</button></div>'
      :`<p>Escreva para você mesma. ${open?'':'O texto fica escondido até 1º de dezembro de 2027.'}</p><div class="stack"><button class="btn primary" data-act="letter">Escrever minha carta</button></div>`;
    return `<div class="card pad"><strong>Carta para meu eu do futuro</strong>${letter}</div><h2>Mural</h2>`+(tiles.length?'<div class="mural">'+tiles.map(([l,x])=>`<button data-act="rec" data-l="${l}" data-id="${esc(x.id)}">${pic(x.img,x.title)}<span>${esc(x.title)}</span></button>`).join('')+'</div>':card([],'Toque no + para colocar uma imagem ou um sonho.'))+archivedBlock('board')}},
  conquistas:{title:'Minhas conquistas',icon:'✓',add:()=>recForm('wins'),view:()=>{
    let month='',h=`<div class="btns"><button class="btn primary" data-act="recNew" data-l="wins">+ Conquista</button><button class="btn" data-act="mine">${ui.onlyMine?'Incluir automáticas':'Só as que registrei'}</button></div>`;
    const l=timeline().slice(0,200);
    for(const x of l){const m=x.date.slice(0,7);if(m!==month){month=m;h+=`<h2 class="cap">${toDate(m+'-01').toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</h2>`}
      h+=`<div class="card"><div class="row"><${x.id?`button data-act="rec" data-l="wins" data-id="${esc(x.id)}"`:'div'} class="grow">${esc(x.title)}<small>${fmtDate(x.date)} · ${esc(x.sub)}</small></${x.id?'button':'div'}></div></div>`}
    return h+(l.length?'':card([],'Pequenas também contam. Toque no + para registrar.'))+archivedBlock('wins')}},
  foco:{title:'Modo de foco',icon:'◔',view:()=>{
    const t=db.timer,week=addDays(today(),-6),min=sum(live('sessions').filter(s=>s.date>=week),s=>s.min);
    const box=t?`<div class="card pad center"><p>${esc(t.title)}</p><p class="clock" id="clock">${clock(left())}</p><div class="btns"><button class="btn primary" data-act="focusPause">${t.end?'Pausar':'Continuar'}</button><button class="btn" data-act="focusStop">Encerrar e registrar</button><button class="btn danger" data-act="focusCancel">Descartar</button></div></div>`
      :`<div class="card pad"><label>No que vai focar<input id="ftitle" autocomplete="off" list="ftasks"></label><datalist id="ftasks">${db.tasks.filter(x=>!x.done).map(x=>`<option value="${esc(x.title)}">`).join('')}</datalist><label>Tipo<select id="fkind">${Object.entries(FOCUS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label><label>Minutos<input id="fmin" inputmode="numeric" value="${db.settings.focusMin||25}"></label><div class="stack"><button class="btn primary" data-act="focusStart">Começar</button></div></div>`;
    return box+`<p class="empty">O aviso sonoro só toca com o app aberto. O tempo continua contando se você sair.</p><h2>Histórico · ${min} min nos últimos 7 dias</h2>`+card(live('sessions').sort(by('date')).reverse().slice(0,40).map(s=>line('sessions',s,`${fmtDate(s.date)} · ${FOCUS[s.kind]||''} · ${s.min} min`)),'Nenhuma sessão ainda.')+archivedBlock('sessions')}},
  pessoal:{title:'Personalizar',icon:'⚙',view:()=>{
    const fav=favs(),check=(on,act,v,label)=>`<div class="row"><button class="check ${on?'on':''}" data-act="${act}" data-v="${v}" aria-pressed="${on}" aria-label="${label}">${on?'✓':''}</button><div class="grow">${label}</div>`;
    return '<h2>Atalhos na tela Hoje</h2>'+card(fav.concat(SHORT.filter(k=>!fav.includes(k))).map(k=>check(fav.includes(k),'fav',k,PAGES[k].title)+(fav.indexOf(k)>0?`<button class="btn" data-act="favUp" data-v="${k}" aria-label="Subir ${PAGES[k].title}">↑</button>`:'')+'</div>'))+
      '<h2>Mostrar na tela Hoje</h2>'+card(Object.entries({frase:'Frase do dia',tempo:'Previsão do tempo',cuidado:'Sugestão de cuidado',habitos:'Hábitos',metas:'Metas 2027'}).map(([k,l])=>check(!hidden(k),'show',k,l)+'</div>'))+
      '<h2>Dias de descanso</h2><p class="empty">Nesses dias o Hoje fica enxuto e os hábitos não perdem a sequência.</p>'+card(['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'].map((l,i)=>check((db.settings.restDays||[]).includes(i),'rest',i,l)+'</div>'))+
      '<h2>Categorias</h2><div class="stack">'+Object.entries(CATS).map(([k,[l]])=>`<button class="btn" data-act="cats" data-v="${k}">${l}</button>`).join('')+'</div>'}}
};
const SHORT=Object.keys(PAGES).filter(k=>k!=='pessoal');
const favs=()=>Array.isArray(db.settings.favs)?db.settings.favs.filter(k=>SHORT.includes(k)):['rituais','foco','andamento','casa'];
function spacesBlock(){
  const tile=k=>`<button data-act="go" data-to="${k}"><i aria-hidden="true">${PAGES[k].icon}</i>${PAGES[k].title}</button>`,fav=favs(),rest=SHORT.filter(k=>!fav.includes(k));
  return `<h2>Meus espaços</h2><div class="tiles">${fav.map(tile).join('')}${ui.allSpaces?rest.map(tile).join('')+tile('pessoal'):''}</div><div class="btns"><button class="btn" data-act="allSpaces">${ui.allSpaces?'Mostrar menos':'Ver todos os espaços'}</button></div>`;
}
for(const [k,p] of Object.entries(PAGES)) views[k]=()=>backBtn+p.view();

Object.assign(actions,{
  rec:b=>{const x=find(b.dataset.l,b.dataset.id);if(x)recForm(b.dataset.l,x)},
  recNew:b=>recForm(b.dataset.l),
  recArchive:b=>{const x=find(b.dataset.l,b.dataset.id);x.archived=!x.archived;closeSheet();commit(x.archived?'Arquivado':'Desarquivado')},
  recIcs:async b=>{const m=find('moments',b.dataset.id);await shareFile(ics({id:m.id,title:m.title,date:nextDate(m),notes:m.ideas}),'momento.ics','text/calendar')},
  choreDone:b=>{const c=find('chores',b.dataset.id);c.last=today();if(c.every)c.date=addDays(today(),c.every);else{c.date='';c.archived=true}commit('Feito')},
  billPay:b=>{const x=find('bills',b.dataset.id),d=billDue(x);forms.tx(null,'out',{desc:x.title,cents:x.cents,cat:'Casa',account:'pessoal',link:{bill:x.id,billMonth:d.month}})},
  buyAdd:()=>openForm({title:'Nova compra',fields:[{name:'text',label:'O que comprar',required:true}],onSave:v=>{db.inbox.push({id:uid(),text:v.text,kind:'compra',created:today()})}}),
  ritual:b=>ritualForm(b.dataset.k,b.dataset.d||today()),
  mine:()=>{ui.onlyMine=!ui.onlyMine;render()},
  letter:()=>openForm({title:'Carta para meu eu do futuro',fields:[{name:'text',label:'Sua carta',type:'textarea',required:true,value:today()>='2027-12-01'?db.letter?.text:''}],onSave:v=>{db.letter={text:v.text,savedAt:today()};return 'Carta guardada'}}),
  letterDel:b=>{if(!b.dataset.armed){b.dataset.armed=1;b.textContent='Toque de novo';return}db.letter=null;commit('Carta excluída')},
  focusStart:()=>{const min=Math.round(Number($('#fmin').value));if(!(min>=1&&min<=600))return toast('Escolha de 1 a 600 minutos.');
    try{audio=audio||new (window.AudioContext||window.webkitAudioContext)();audio.resume()}catch(e){}
    db.settings.focusMin=min;db.timer={title:$('#ftitle').value.trim()||'Foco',kind:$('#fkind').value,total:min,end:Date.now()+min*60000,left:min*60};commit('Começou')},
  focusPause:()=>{const t=db.timer;if(t.end){t.left=left();t.end=0}else t.end=Date.now()+t.left*1000;commit(t.end?'Continuando':'Pausado')},
  focusStop:()=>{const min=Math.round((db.timer.total*60-left())/60);logSession(min);commit(min?'Sessão registrada':'Menos de um minuto: nada registrado')},
  focusCancel:()=>{db.timer=null;commit('Descartado')},
  allSpaces:()=>{ui.allSpaces=!ui.allSpaces;render()},
  fav:b=>{const k=b.dataset.v,l=favs();db.settings.favs=l.includes(k)?l.filter(x=>x!==k):[...l,k];commit()},
  favUp:b=>{const l=favs(),i=l.indexOf(b.dataset.v);[l[i-1],l[i]]=[l[i],l[i-1]];db.settings.favs=l;commit()},
  show:b=>{const k=b.dataset.v;db.settings.hidden={...db.settings.hidden,[k]:!hidden(k)};commit()},
  rest:b=>{const i=Number(b.dataset.v),l=db.settings.restDays||[];db.settings.restDays=l.includes(i)?l.filter(x=>x!==i):[...l,i];commit()},
  cats:b=>{const k=b.dataset.v;openForm({title:CATS[k][0],fields:[{name:'t',label:'Uma por linha (vazio volta ao padrão)',type:'textarea',value:cats(k).join('\n')}],
    onSave:v=>{db.settings.cats={...db.settings.cats,[k]:[...new Set(v.t.split('\n').map(x=>x.trim()).filter(Boolean))]}}})}
});
document.addEventListener('change',e=>{if(e.target.id==='wishFilter'){ui.wish=e.target.value;render()}});
