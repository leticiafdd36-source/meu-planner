'use strict';
/* Hoje (centro de comando) e Captura rápida */
let pending=''; // item da caixa de entrada que está sendo organizado
const ENERGY={baixa:['Pouca',1],media:['Média',2],alta:['Boa',3]};
const CARE={
  baixa:['Feche os olhos e respire devagar por um minuto.','Beba um copo de água sem fazer mais nada ao mesmo tempo.','Deite ou sente confortável por cinco minutos, sem tela.','Escolha uma coisa que pode ficar para outro dia.','Lave o rosto com calma.'],
  media:['Alongue pescoço e ombros por três minutos.','Ouça uma música de que você gosta, do começo ao fim.','Abra a janela e observe o céu por um instante.','Mande um oi para alguém querido.','Passe um hidratante nas mãos, sem pressa.'],
  alta:['Faça uma caminhada curta.','Arrume um cantinho que te incomoda por dez minutos.','Dance uma música inteira.','Separe um momento para algo que você faz só por prazer.','Cuide das unhas ou do cabelo.']};
const INBOX={inbox:'Sem categoria',ideia:'Ideia',compra:'Compra'};
const dayData=d=>db.days[d]||{};
const setDay=(d,data)=>db.days[d]={...dayData(d),...data};
const greeting=()=>{const h=new Date().getHours();return (h<5?'Boa noite':h<12?'Bom dia':h<18?'Boa tarde':'Boa noite')+(db.settings.name?', '+db.settings.name:'')};
const prioTasks=d=>(dayData(d).prios||[]).map(id=>find('tasks',id)).filter(Boolean);
const loose=()=>db.inbox.filter(n=>n.kind==='inbox'&&!n.archived);
function careText(d,energy){
  const l=CARE[energy||'media'],base=Math.floor(toDate(d).getTime()/864e5);
  return l[(base+(dayData(d).care||0))%l.length];
}

views.hoje=()=>{
  const d=today(),data=dayData(d),e=data.energy,rest=restDay(d)&&!data.full,short=(data.possible&&e)||rest;
  const prios=prioTasks(d),limit=short?(data.possible&&e?ENERGY[e][1]:1):3,ids=new Set(prios.map(t=>t.id));
  const tasks=db.tasks.filter(t=>!ids.has(t.id)&&(t.date?(t.date<=d&&(!t.done||t.doneAt===d||t.date===d)):!t.done)).sort(by('date'));
  const habits=db.habits.filter(h=>habitDue(h,d));
  const events=db.events.filter(x=>x.date>=d&&x.date<=addDays(d,short?0:7)).sort(by('date','time'));
  const orders=openOrders().filter(o=>o.date<=addDays(d,short?1:7)).sort(by('date','time'));
  const debts=db.debts.filter(x=>x.due&&x.due<=addDays(d,short?1:7)&&paid(x)<x.total);
  const has=LISTS.some(k=>db[k].length)||db.plan.some(p=>p.checks.length),last=db.settings.lastBackup;
  let h=`<div class="card pad"><strong class="hello">${esc(greeting())}</strong>${hidden('frase')?'':`<p class="frase">${esc(fraseDoDia(d))}</p>`}${restDay(d)?`<p>Hoje é seu dia de descanso. <button class="btn" data-act="full">${data.full?'Voltar ao modo descanso':'Ver tudo'}</button></p>`:''}<p class="q">Como está sua energia hoje?</p><div class="seg">${Object.entries(ENERGY).map(([k,[l]])=>`<button data-act="energy" data-v="${k}" class="${e===k?'on':''}" aria-pressed="${e===k}">${l}</button>`).join('')}</div>${e&&!rest?`<button class="btn wide ${short?'primary':''}" data-act="possible" aria-pressed="${!!short}">${short?'Mostrar o dia completo':'Meu dia possível'}</button>`:e?'':'<small>Opcional. Se marcar, posso enxugar o seu dia.</small>'}${short&&!rest?`<p><small>Ficam à vista até ${limit} ${limit>1?'prioridades':'prioridade'}, os compromissos de hoje e o que vence até amanhã. O restante pode esperar.</small></p>`:''}</div>`;
  if(!hidden('tempo')) h+=weatherCard();
  const hr=new Date().getHours(),rk=hr<15?'morning':'evening';
  h+=`<div class="btns"><button class="btn" data-act="ritual" data-k="${rk}">${RITUAL[rk][0]}</button><button class="btn" data-act="go" data-to="foco">${db.timer?'Foco em andamento':'Modo de foco'}</button></div>`;
  if(has&&(!last||last<addDays(d,-7))) h+=`<p class="warn inline">${last?'Seu último backup foi em '+fmtDate(last):'Você ainda não fez backup'}. <button class="btn" data-act="go" data-to="ajustes">Fazer agora</button></p>`;
  if(debts.length) h+='<h2>Vencimentos</h2>'+card(debts.map(x=>`<div class="row"><div class="grow">${esc(x.name)}<small>${x.due<d?'venceu':'vence'} ${fmtDate(x.due)} · falta ${brl(x.total-paid(x))}</small></div><button class="btn" data-act="pay" data-l="debts" data-id="${esc(x.id)}">Pagar</button></div>`));
  if(orders.length) h+=`<h2>${short?'Entregas até amanhã':'Entregas em 7 dias'}</h2>`+orders.map(orderCard).join('');
  h+=reminders(short);
  h+=`<h2>${limit===1?'Uma prioridade':'Prioridades do dia'}</h2>`+card(prios.slice(0,limit).map(taskRow),'O que mais importa hoje? Escolha se quiser.');
  h+=`<div class="btns"><button class="btn" data-act="prios">${prios.length?'Ajustar prioridades':'Escolher prioridades'}</button></div>`;
  h+=`<h2>${short?'Compromissos de hoje':'Próximos compromissos'}</h2>`+card(events.map(eventRow),short?'Nenhum compromisso hoje.':'Agenda livre nos próximos 7 dias.');
  if(!hidden('cuidado')) h+=`<h2>Um cuidado para você</h2><div class="card pad"><p class="care">${careText(d,e)}</p><button class="btn" data-act="care">Outra sugestão</button></div>`;
  if(!short){
    if(!hidden('habitos')) h+='<h2>Hábitos</h2>'+card(habits.map(x=>habitRow(x)),'Nenhum hábito para hoje.');
    h+='<h2>Outras tarefas</h2>'+card(tasks.map(taskRow),'Nada além disso.');
    if(!hidden('metas')) h+=todayPlan();
  }
  h+=spacesBlock();
  const n=loose().length;
  h+=`<h2>Anotações</h2><div class="btns"><button class="btn primary" data-act="capture">Anotar algo</button><button class="btn" data-act="go" data-to="notas">Abrir anotações${n?' ('+n+' para organizar)':''}</button></div>`;
  return h;
};

const noteRow=n=>`<div class="row ${n.done?'done':''}">${n.kind==='compra'&&!n.archived?`<button class="check ${n.done?'on':''}" data-act="bought" data-id="${esc(n.id)}" aria-label="Comprado" aria-pressed="${!!n.done}">${n.done?'✓':''}</button>`:''}<button class="grow" data-act="note" data-id="${esc(n.id)}">${esc(n.text)}<small>${INBOX[n.kind]||''} · ${fmtDate(n.created)}</small></button></div>`;
views.notas=()=>{
  const all=[...db.inbox].reverse(),live=all.filter(n=>!n.archived),old=all.filter(n=>n.archived);
  let h=`<div class="btns"><button class="btn" data-act="go" data-to="hoje">‹ Hoje</button><button class="btn primary" data-act="capture">Anotar algo</button></div>`;
  h+='<h2>Para organizar</h2>'+card(live.filter(n=>n.kind==='inbox').map(noteRow),'Nada esperando. Anote quando surgir algo.');
  for(const [k,t] of [['compra','Compras'],['ideia','Ideias']]){const l=live.filter(n=>n.kind===k);if(l.length)h+=`<h2>${t}</h2>`+card(l.map(noteRow))}
  if(old.length) h+=`<div class="btns"><button class="btn" data-act="archived">${ui.archived?'Esconder':'Ver'} arquivadas (${old.length})</button></div>`+(ui.archived?card(old.map(noteRow)):'');
  return h;
};

function capture(){
  openSheet('Anotar',`<form novalidate><label>O que está na sua cabeça?<textarea name="text" rows="3"></textarea></label><p class="err" hidden></p><div class="stack"><button class="btn primary">Guardar para organizar depois</button></div></form><h2>Ou cadastrar direto</h2><div class="btns">${[['Tarefa','task'],['Compromisso','event'],['Despesa','tx','out'],['Receita','tx','in'],['Pedido do Atelier','order'],['Hábito','habit'],['Meta','goal'],['Dívida','debt']].map(([l,f,a])=>`<button class="btn" data-act="new" data-f="${f}" data-a="${a||''}">${l}</button>`).join('')}</div>`);
  const form=$('#sheet form');
  form.onsubmit=ev=>{ev.preventDefault();const text=form.text.value.trim(),err=form.querySelector('.err');
    if(!text){err.textContent='Escreva alguma coisa antes de guardar.';err.hidden=false;return}
    db.inbox.push({id:uid(),text,kind:'inbox',created:today()});closeSheet();commit('Guardado')};
  form.text.focus();
}
/* organizar: o registro muda de lugar, nunca fica em dois */
function noteSheet(n){
  const id=esc(n.id);
  openSheet('Anotação',`<form novalidate><label>Texto<textarea name="text" rows="3">${esc(n.text)}</textarea></label><p class="err" hidden></p><div class="stack"><button class="btn primary">Salvar texto</button></div></form>
  <h2>Mover para</h2><div class="btns">${[['task','Tarefa ou lembrete'],['event','Compromisso'],['tx','Despesa'],['compra','Compra'],['ideia','Ideia'],['pend','Pendência'],['wish','Lista de vida']].map(([k,l])=>`<button class="btn" data-act="move" data-to="${k}" data-id="${id}">${l}</button>`).join('')}</div>
  <div class="btns"><button class="btn" data-act="archive" data-id="${id}">${n.archived?'Desarquivar':'Arquivar'}</button><button class="btn danger" data-act="delnote" data-id="${id}">Excluir</button></div>`);
  const form=$('#sheet form');
  form.onsubmit=ev=>{ev.preventDefault();const text=form.text.value.trim();if(!text){const r=form.querySelector('.err');r.textContent='O texto não pode ficar vazio.';r.hidden=false;return}n.text=text;closeSheet();commit()};
}
function priosSheet(){
  const d=today(),chosen=prioTasks(d).map(t=>t.id);
  const options=db.tasks.filter(t=>!t.done||chosen.includes(t.id)).sort(by('date'));
  openSheet('Três prioridades',`<form novalidate>${options.length?'<p>Toque nas tarefas que importam hoje.</p>'+options.map(t=>`<label class="pick"><input type="checkbox" name="p" value="${esc(t.id)}" ${chosen.includes(t.id)?'checked':''}><span>${esc(t.title)}</span></label>`).join(''):''}<label>Ou escreva uma nova<input name="novo" autocomplete="off"></label><p class="err" hidden></p><div class="stack"><button class="btn primary">Salvar</button></div></form>`);
  const form=$('#sheet form');
  form.onsubmit=ev=>{ev.preventDefault();const fd=new FormData(form),list=fd.getAll('p'),novo=String(fd.get('novo')||'').trim();
    if(list.length+(novo?1:0)>3){const r=form.querySelector('.err');r.textContent='Escolha no máximo três.';r.hidden=false;return}
    if(novo){const t={id:uid(),title:novo,date:d,prio:'normal',done:false};db.tasks.push(t);list.push(t.id)}
    setDay(d,{prios:list});closeSheet();commit()};
}

Object.assign(actions,{
  capture,
  energy:b=>{const d=today(),v=b.dataset.v,same=dayData(d).energy===v;setDay(d,same?{energy:'',possible:false}:{energy:v});commit()},
  possible:()=>{const d=today();setDay(d,{possible:!dayData(d).possible});commit()},
  full:()=>{const d=today();setDay(d,{full:!dayData(d).full});commit()},
  care:()=>{const d=today();setDay(d,{care:(dayData(d).care||0)+1});save();render()},
  prios:priosSheet,
  note:b=>noteSheet(find('inbox',b.dataset.id)),
  bought:b=>{const n=find('inbox',b.dataset.id);n.done=!n.done;commit()},
  archive:b=>{const n=find('inbox',b.dataset.id);n.archived=!n.archived;closeSheet();commit(n.archived?'Arquivada':'Desarquivada')},
  archived:()=>{ui.archived=!ui.archived;render()},
  delnote:b=>{if(!b.dataset.armed){b.dataset.armed=1;b.textContent='Toque de novo';return}remove('inbox',b.dataset.id);closeSheet();commit('Excluída')},
  move:b=>{const n=find('inbox',b.dataset.id),to=b.dataset.to;
    if(to==='compra'||to==='ideia'){n.kind=to;n.archived=false;closeSheet();return commit('Movida')}
    closeSheet();
    if(to==='pend'||to==='wish') recForm(to==='pend'?'pend':'wishes',null,{title:n.text});
    else if(to==='tx') forms.tx(null,'out',{desc:n.text});
    else forms[to](null,'',{title:n.text});
    pending=n.id;},
  name:()=>openForm({title:'Como chamar você',fields:[{name:'name',label:'Nome ou apelido',value:db.settings.name}],onSave:v=>{db.settings.name=v.name}})
});
const baseSettings=views.ajustes;
views.ajustes=()=>`<div class="card pad"><strong>Personalizar</strong><div class="stack"><button class="btn" data-act="go" data-to="pessoal">Atalhos, descanso e categorias</button></div></div><div class="card pad"><strong>Frases do dia</strong><p>Uma por dia, ${frases().length} no total antes de repetir.</p><div class="stack"><button class="btn" data-act="addFrase">Adicionar a minha</button></div></div><div class="card pad"><strong>Saudação</strong><div class="stack"><button class="btn" data-act="name">${db.settings.name?'Mudar nome: '+esc(db.settings.name):'Dizer meu nome'}</button></div></div>`+baseSettings();
render();
