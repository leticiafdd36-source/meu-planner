'use strict';
const KEY='meuplanner.v1', KEY_UNDO='meuplanner.antes', KEY_BAD='meuplanner.corrompido';
const LISTS=['tasks','habits','events','tx','debts','goals','orders','inbox','pend','chores','bills','moments','wishes','board','wins','sessions'];
const STATUS={orcamento:'Orçamento',confirmado:'Confirmado',producao:'Em produção',pronto:'Pronto',entregue:'Entregue',cancelado:'Cancelado'};
const ACC={pessoal:'Pessoal',atelier:'Atelier'};
const DOW=['D','S','T','Q','Q','S','S'];

/* ---------- utilidades ---------- */
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const today=()=>iso(new Date());
const toDate=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(s,n)=>{const d=toDate(s);d.setDate(d.getDate()+n);return iso(d)};
const fmtDate=s=>s?toDate(s).toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:s.slice(0,4)===today().slice(0,4)?undefined:'2-digit'}):'sem data';
const brl=c=>(c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const moneyInput=c=>c?(c/100).toFixed(2).replace('.',','):'';
function parseNum(s){
  s=String(s).replace(/R\$|\s/g,'');
  if(s.includes(',')) s=s.replace(/\./g,'').replace(',','.');
  else if(/^\d{1,3}(\.\d{3})+$/.test(s)) s=s.replace(/\./g,'');
  return /^\d+(\.\d+)?$/.test(s)?Number(s):NaN;
}
const sum=(a,f)=>a.reduce((t,x)=>t+f(x),0);
const by=(...ks)=>(a,b)=>{for(const k of ks){const r=String(a[k]||'').localeCompare(String(b[k]||''));if(r)return r}return 0};

/* ---------- armazenamento ---------- */
const blank=()=>({tasks:[],habits:[],events:[],tx:[],debts:[],goals:[],orders:[],inbox:[],days:{},pend:[],chores:[],bills:[],moments:[],wishes:[],board:[],wins:[],sessions:[],letter:null,timer:null,plan:seedPlan(),settings:{lastBackup:''}});
let problem='';
function normalize(d){
  if(!d||typeof d!=='object') throw new Error('formato');
  const out=blank();
  for(const k of LISTS){
    if(d[k]!==undefined&&!Array.isArray(d[k])) throw new Error('formato');
    out[k]=(d[k]||[]).filter(x=>x&&typeof x==='object').map(x=>({...x,id:String(x.id||uid())}));
  }
  out.habits.forEach(h=>{h.days=Array.isArray(h.days)?h.days.map(Number):[0,1,2,3,4,5,6];h.log=h.log&&typeof h.log==='object'?h.log:{}});
  out.debts.forEach(x=>x.payments=Array.isArray(x.payments)?x.payments:[]);
  out.orders.forEach(x=>x.payments=Array.isArray(x.payments)?x.payments:[]);
  const num=v=>Number(v)||0, str=v=>String(v??'');
  [...out.debts,...out.orders].forEach(x=>{x.total=num(x.total);x.payments=x.payments.map(p=>({id:str(p.id||uid()),cents:num(p.cents),date:str(p.date)}))});
  out.tx.forEach(t=>{t.cents=num(t.cents);t.date=str(t.date);t.type=t.type==='in'?'in':'out';t.account=t.account==='atelier'?'atelier':'pessoal'});
  out.goals.forEach(g=>{g.target=num(g.target);g.current=num(g.current)});
  out.events.forEach(e=>{e.date=str(e.date)});
  out.plan=cleanPlan(d.plan);
  out.days=d.days&&typeof d.days==='object'&&!Array.isArray(d.days)?d.days:{};
  ['pend','chores','bills','moments','wishes','board','wins','sessions'].forEach(k=>out[k].forEach(x=>{x.title=str(x.title);if('date' in x)x.date=str(x.date);if('cents' in x)x.cents=num(x.cents)}));
  out.wins.forEach(x=>x.date=str(x.date));out.sessions.forEach(x=>{x.min=num(x.min);x.date=str(x.date)});
  out.letter=d.letter&&d.letter.text?{text:str(d.letter.text),savedAt:str(d.letter.savedAt)}:null;
  out.timer=d.timer&&d.timer.total?d.timer:null;
  out.settings={...out.settings,...(d.settings||{})};
  return out;
}
function load(){
  let raw=null;
  try{raw=localStorage.getItem(KEY)}catch(e){problem='O Safari bloqueou o armazenamento (navegação privada?). Nada será salvo.';return blank()}
  if(!raw) return blank();
  try{return normalize(JSON.parse(raw))}
  catch(e){try{localStorage.setItem(KEY_BAD,raw)}catch(_){}
    problem='Os dados salvos não puderam ser lidos. Uma cópia foi preservada; restaure um backup.';return blank()}
}
let db=load();
function save(){
  db.goals.forEach(g=>{if(g.target&&g.current>=g.target)g.reachedAt=g.reachedAt||today();else delete g.reachedAt});
  try{localStorage.setItem(KEY,JSON.stringify(db));return true}
  catch(e){problem='ATENÇÃO: a última alteração não foi salva. Faça um backup agora.';return false}
}
function commit(msg){const ok=save();render();toast(ok?msg||'Salvo':'Não foi possível salvar')}

/* ---------- cálculos ---------- */
const paid=o=>sum(o.payments,p=>p.cents);
const openOrders=()=>db.orders.filter(o=>o.status!=='entregue'&&o.status!=='cancelado');
function ledger(){
  const list=db.tx.map(t=>({...t,src:'tx'}));
  db.orders.forEach(o=>o.payments.forEach(p=>list.push({id:p.id,src:'order',ref:o.id,type:'in',account:'atelier',desc:o.client==='Venda direta'?'Venda direta: '+o.items:'Pedido de '+o.client,cat:'Vendas',cents:p.cents,date:p.date})));
  db.debts.forEach(d=>d.payments.forEach(p=>list.push({id:p.id,src:'debt',ref:d.id,type:'out',account:d.account||'pessoal',desc:'Pagamento: '+d.name,cat:'Dívidas',cents:p.cents,date:p.date})));
  return list;
}
const habitDue=(h,day)=>h.days.includes(toDate(day).getDay());
function streak(h){
  let n=0,day=today();
  if(!h.log[day]) day=addDays(day,-1);
  for(let i=0;i<730;i++,day=addDays(day,-1)){
    if(h.log[day]) n++; else if(habitDue(h,day)&&!restDay(day)) break;
  }
  return n;
}

/* ---------- formulários ---------- */
function closeSheet(){pending='';const s=$('#sheet');s.hidden=true;s.innerHTML=''}
function openSheet(title,html){
  const s=$('#sheet');
  s.innerHTML=`<div class="panel" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="phead"><h2>${esc(title)}</h2><button type="button" class="btn" data-act="close">Fechar</button></div>${html}</div>`;
  s.hidden=false;
}
function field(f){
  const v=f.value??'', req=f.required?'required':'';
  if(f.type==='select') return `<label>${f.label}<select name="${f.name}">${Object.entries(f.options).map(([k,l])=>`<option value="${esc(k)}" ${String(k)===String(v)?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
  if(f.type==='textarea') return `<label>${f.label}<textarea name="${f.name}" ${req}>${esc(v)}</textarea></label>`;
  if(f.type==='days') return `<fieldset><legend>${f.label}</legend><div class="days">${DOW.map((d,i)=>`<label><input type="checkbox" name="${f.name}" value="${i}" ${v.includes(i)?'checked':''}><span>${d}</span></label>`).join('')}</div></fieldset>`;
  if(f.type==='image') return `<label>${f.label}<input type="file" accept="image/*" data-img="${f.name}"></label>${pic(v,'Imagem atual')}`;
  const money=f.type==='money'||f.type==='number';
  return `<label>${f.label}<input name="${f.name}" type="${money?'text':f.type||'text'}" ${money?'inputmode="decimal" placeholder="0,00"':''} value="${esc(v)}" ${req} autocomplete="off"></label>`;
}
function openForm({title,fields,onSave,onDelete,extra=''}){
  openSheet(title,`<form novalidate>${fields.map(field).join('')}<p class="err" hidden></p><div class="stack"><button class="btn primary">Salvar</button></div></form>${extra}${onDelete?'<div class="stack"><button type="button" class="btn danger" id="del">Excluir</button></div>':''}`);
  const form=$('#sheet form'), err=form.querySelector('.err');
  const fail=m=>{err.textContent=m;err.hidden=false};
  const picked={};let busy=0;
  form.querySelectorAll('[data-img]').forEach(i=>i.onchange=async()=>{if(!i.files[0])return;busy++;
    try{picked[i.dataset.img]=await shrink(i.files[0])}catch(e){fail('Não consegui ler essa imagem.')}busy--});
  form.onsubmit=e=>{
    e.preventDefault();
    if(busy) return fail('Aguarde a imagem carregar e toque em Salvar.');
    const fd=new FormData(form), out={};
    for(const f of fields){
      if(f.type==='image'){out[f.name]=picked[f.name]||'';continue}
      if(f.type==='days'){out[f.name]=fd.getAll(f.name).map(Number);if(!out[f.name].length)return fail('Escolha pelo menos um dia.');continue}
      const raw=String(fd.get(f.name)||'').trim();
      if(f.required&&!raw) return fail('Preencha: '+f.label);
      if(f.type==='money'||f.type==='number'){
        const n=raw?parseNum(raw):0;
        if(Number.isNaN(n)) return fail('Valor inválido em '+f.label+'. Exemplo: 1.250,50');
        if(f.required&&n<=0) return fail(f.label+' precisa ser maior que zero.');
        out[f.name]=f.type==='money'?Math.round(n*100):n;
      } else out[f.name]=raw;
    }
    const msg=onSave(out,fail);
    if(msg===false) return;
    if(pending) remove('inbox',pending); // saiu da caixa de entrada
    closeSheet();commit(msg);
  };
  if(onDelete){
    const b=$('#del');let armed=false;
    b.onclick=()=>{if(!armed){armed=true;b.textContent='Toque de novo para excluir de vez';return}onDelete();closeSheet();commit('Excluído')};
  }
}
function upsert(list,item,data){if(item)Object.assign(item,data);else db[list].push({id:uid(),...data})}
const remove=(list,id)=>db[list]=db[list].filter(x=>x.id!==id);
const find=(list,id)=>db[list].find(x=>x.id===id);

const forms={
  task(t,date,pre){openForm({title:t?'Editar tarefa':'Nova tarefa',fields:[
    {name:'title',label:'Tarefa',required:true,value:t?.title??pre?.title},
    {name:'date',label:'Para quando',type:'date',value:t?t.date:date||today()},
    {name:'prio',label:'Prioridade',type:'select',options:{normal:'Normal',alta:'Alta'},value:t?.prio}],
    onSave:d=>upsert('tasks',t,t?d:{...d,done:false}),onDelete:t&&(()=>remove('tasks',t.id))})},
  habit(h){openForm({title:h?'Editar hábito':'Novo hábito',fields:[
    {name:'name',label:'Hábito',required:true,value:h?.name},
    {name:'days',label:'Em quais dias',type:'days',value:h?h.days:[0,1,2,3,4,5,6]}],
    onSave:d=>upsert('habits',h,h?d:{...d,log:{}}),onDelete:h&&(()=>remove('habits',h.id))})},
  event(ev,date,pre){openForm({title:ev?'Editar compromisso':'Novo compromisso',fields:[
    {name:'title',label:'Compromisso',required:true,value:ev?.title??pre?.title},
    {name:'date',label:'Data',type:'date',required:true,value:ev?.date||date||today()},
    {name:'time',label:'Horário (opcional)',type:'time',value:ev?.time},
    {name:'notes',label:'Observações',type:'textarea',value:ev?.notes}],
    extra:ev?`<div class="stack"><button type="button" class="btn" data-act="ics" data-id="${esc(ev.id)}">Enviar ao Calendário do iPhone</button></div>`:'',
    onSave:d=>upsert('events',ev,d),onDelete:ev&&(()=>remove('events',ev.id))})},
  tx(t,type,pre){const kind=t?.type||type||'out';openForm({title:(t?'Editar ':'Nova ')+(kind==='in'?'receita':'despesa'),fields:[
    {name:'cents',label:'Valor (R$)',type:'money',required:true,value:moneyInput(t?.cents??pre?.cents)},
    {name:'desc',label:'Descrição',required:true,value:t?.desc??pre?.desc},
    {name:'account',label:'De quem é o dinheiro',type:'select',options:ACC,value:t?.account||pre?.account||ui.acc||'pessoal'},
    {name:'cat',label:'Categoria (opcional)',value:t?.cat??pre?.cat},
    {name:'date',label:'Data',type:'date',required:true,value:t?.date||today()}],
    onSave:d=>upsert('tx',t,{...d,type:kind,...pre?.link}),onDelete:t&&(()=>remove('tx',t.id))})},
  debt(x){openForm({title:x?'Editar dívida':'Nova dívida',fields:[
    {name:'name',label:'Para quem ou o quê',required:true,value:x?.name},
    {name:'total',label:'Valor total devido (R$)',type:'money',required:true,value:moneyInput(x?.total)},
    {name:'account',label:'Dívida de',type:'select',options:ACC,value:x?.account},
    {name:'due',label:'Próximo vencimento (opcional)',type:'date',value:x?.due}],
    extra:x&&x.payments.length?'<h2>Pagamentos</h2><div class="card">'+x.payments.map(p=>`<div class="row"><div class="grow">${fmtDate(p.date)}<small>${brl(p.cents)}</small></div><button type="button" class="btn danger" data-act="delpay" data-list="debts" data-id="${esc(x.id)}" data-pay="${esc(p.id)}">Apagar</button></div>`).join('')+'</div>':'',
    onSave:(d,fail)=>{if(x&&d.total<paid(x)){fail('Já foi pago '+brl(paid(x))+'. O total não pode ser menor.');return false}upsert('debts',x,x?d:{...d,payments:[]})},onDelete:x&&(()=>remove('debts',x.id))})},
  pay(list,item){
    const rest=item.total-paid(item);
    openForm({title:list==='debts'?'Registrar pagamento':'Registrar recebimento',fields:[
      {name:'cents',label:'Valor (R$)',type:'money',required:true,value:moneyInput(Math.max(rest,0))},
      {name:'date',label:'Data',type:'date',required:true,value:today()}],
      onSave:(d,fail)=>{if(d.cents>rest){fail('O valor passa do que falta: '+brl(Math.max(rest,0)));return false}item.payments.push({id:uid(),...d})}})},
  goal(g){openForm({title:g?'Editar meta':'Nova meta',fields:[
    {name:'title',label:'Meta',required:true,value:g?.title},
    {name:'unit',label:'Medida',type:'select',options:{brl:'Dinheiro (R$)',num:'Quantidade'},value:g?.unit},
    {name:'target',label:'Alvo',type:'number',required:true,value:g?String(g.target).replace('.',','):''},
    {name:'current',label:'Já alcançado',type:'number',value:g?String(g.current).replace('.',','):''},
    {name:'deadline',label:'Prazo (opcional)',type:'date',value:g?.deadline}],
    onSave:d=>upsert('goals',g,d),onDelete:g&&(()=>remove('goals',g.id))})},
  progress(g){openForm({title:'Somar progresso',fields:[{name:'add',label:'Quanto avançou'+(g.unit==='brl'?' (R$)':''),type:'number',required:true}],
    onSave:d=>{g.current=Math.round((g.current+d.add)*100)/100}})},
  order(o,date){openForm({title:o?'Editar pedido':'Novo pedido',fields:[
    {name:'client',label:'Cliente',required:true,value:o?.client},
    {name:'phone',label:'WhatsApp (opcional)',type:'tel',value:o?.phone},
    {name:'items',label:'Itens do pedido',type:'textarea',required:true,value:o?.items},
    {name:'date',label:'Entrega ou retirada',type:'date',required:true,value:o?.date||date||today()},
    {name:'time',label:'Horário',type:'time',value:o?.time},
    {name:'total',label:'Valor cobrado (R$)',type:'money',required:true,value:moneyInput(o?.total)},
    {name:'cost',label:'Custo estimado: insumos, embalagem, gás, entrega (R$)',type:'money',value:moneyInput(o?.cost)},
    {name:'status',label:'Situação',type:'select',options:STATUS,value:o?.status||'orcamento'}],
    extra:o&&o.payments.length?'<h2>Recebimentos</h2><div class="card">'+o.payments.map(p=>`<div class="row"><div class="grow">${fmtDate(p.date)}<small>${brl(p.cents)}</small></div><button type="button" class="btn danger" data-act="delpay" data-list="orders" data-id="${esc(o.id)}" data-pay="${esc(p.id)}">Apagar</button></div>`).join('')+'</div>':'',
    onSave:(d,fail)=>{if(o&&d.total<paid(o)){fail('Já foi recebido '+brl(paid(o))+'. O valor não pode ser menor.');return false}
      upsert('orders',o,o?d:{...d,payments:[]})},
    onDelete:o&&(()=>remove('orders',o.id))})},
  sale(){openForm({title:'Venda já paga e entregue',fields:[
    {name:'items',label:'O que foi vendido',required:true},
    {name:'total',label:'Valor recebido (R$)',type:'money',required:true},
    {name:'cost',label:'Custo estimado (R$)',type:'money'},
    {name:'client',label:'Cliente (opcional)'},
    {name:'date',label:'Data',type:'date',required:true,value:today()}],
    onSave:d=>{db.orders.push({id:uid(),...d,client:d.client||'Venda direta',status:'entregue',payments:[{id:uid(),cents:d.total,date:d.date}]})}})}
};

/* ---------- telas ---------- */
const ui={area:'',pdate:'',acc:'',month:today().slice(0,7),money:'mov',calMonth:today().slice(0,7),day:today(),routine:'tarefas',atelier:'abertos'};
const empty=t=>`<p class="empty">${t}</p>`;
const card=(rows,none)=>`<div class="card">${rows.join('')||empty(none)}</div>`;
const seg=(key,opts)=>`<div class="seg">${Object.entries(opts).map(([k,l])=>`<button data-act="seg" data-k="${key}" data-v="${k}" class="${ui[key]===k?'on':''}">${l}</button>`).join('')}</div>`;
const stat=(l,v,c='')=>`<div class="stat"><span>${l}</span><div class="big ${c}">${v}</div></div>`;
const stepper=(key,m)=>`<div class="stepper"><button class="btn" data-act="month" data-k="${key}" data-n="-1" aria-label="Mês anterior">‹</button><strong>${toDate(m+'-01').toLocaleDateString('pt-BR',{month:'long',year:'numeric'})}</strong><button class="btn" data-act="month" data-k="${key}" data-n="1" aria-label="Próximo mês">›</button></div>`;

function taskRow(t){return `<div class="row ${t.done?'done':''}"><button class="check ${t.done?'on':''}" data-act="toggleTask" data-id="${esc(t.id)}" aria-label="Concluir ${esc(t.title)}" aria-pressed="${!!t.done}">${t.done?'✓':''}</button><button class="grow" data-act="edit" data-f="task" data-l="tasks" data-id="${esc(t.id)}">${esc(t.title)}<small>${fmtDate(t.date)}${t.prio==='alta'?' · prioridade alta':''}${!t.done&&t.date&&t.date<today()?' · atrasada':''}</small></button></div>`}
function habitRow(h,day=today()){const on=!!h.log[day];return `<div class="row"><button class="check ${on?'on':''}" data-act="toggleHabit" data-id="${esc(h.id)}" aria-label="Marcar ${esc(h.name)}" aria-pressed="${on}">${on?'✓':''}</button><button class="grow" data-act="edit" data-f="habit" data-l="habits" data-id="${esc(h.id)}">${esc(h.name)}<small>Sequência: ${streak(h)} · ${h.days.length===7?'todos os dias':h.days.map(i=>['dom','seg','ter','qua','qui','sex','sáb'][i]).join(', ')}</small></button></div>`}
const eventRow=e=>`<div class="row"><button class="grow" data-act="edit" data-f="event" data-l="events" data-id="${esc(e.id)}">${esc(e.title)}<small>${fmtDate(e.date)}${e.time?' às '+esc(e.time):''}${e.notes?' · '+esc(e.notes):''}</small></button></div>`;
function orderCard(o){
  const p=paid(o),rest=o.total-p,profit=o.total-(o.cost||0),low=o.status!=='orcamento'&&o.status!=='cancelado'&&p<o.total/2;
  const phone=String(o.phone||'').replace(/\D/g,'');
  return `<div class="card pad"><button class="grow" data-act="edit" data-f="order" data-l="orders" data-id="${esc(o.id)}"><strong>${esc(o.client)}</strong> <span class="tag">${STATUS[o.status]||''}</span><small>${fmtDate(o.date)}${o.time?' às '+esc(o.time):''} · ${esc(o.items)}</small><small>Total ${brl(o.total)} · ${rest>0?'falta '+brl(rest):'pago'}</small><small class="${o.cost&&profit<=0?'out':''}">${o.cost?'Lucro estimado '+brl(profit)+' ('+Math.round(profit/o.total*100)+'%)':'Sem custo informado: lucro desconhecido'}</small></button>${low?'<p><span class="tag warn">Sinal de 50% não recebido</span></p>':''}<div class="btns">${rest>0&&o.status!=='cancelado'?`<button class="btn primary" data-act="pay" data-l="orders" data-id="${esc(o.id)}">Receber</button>`:''}${phone.length>=10?`<a class="btn" style="display:flex;align-items:center;justify-content:center;text-decoration:none;flex:1" target="_blank" rel="noopener" href="https://wa.me/${phone.length<=11?'55':''}${phone}">WhatsApp</a>`:''}</div></div>`;
}

const views={
  rotina(){
    let h=seg('routine',{tarefas:'Tarefas',habitos:'Hábitos',metas:'Metas'});
    if(ui.routine==='tarefas'){
      h+='<h2>A fazer</h2>'+card(db.tasks.filter(t=>!t.done).sort(by('date')).map(taskRow),'Toque no + para criar uma tarefa.');
      const done=db.tasks.filter(t=>t.done).sort(by('doneAt')).reverse().slice(0,30);
      if(done.length) h+='<h2>Concluídas</h2>'+card(done.map(taskRow));
    } else if(ui.routine==='habitos'){
      h+=card(db.habits.map(x=>habitRow(x)),'Toque no + para criar um hábito.');
    } else {
      h+=db.goals.map(g=>{const pc=g.target?Math.min(100,Math.round(g.current/g.target*100)):0,f=v=>g.unit==='brl'?brl(Math.round(v*100)):v.toLocaleString('pt-BR');
        return `<div class="card pad"><button class="grow" data-act="edit" data-f="goal" data-l="goals" data-id="${esc(g.id)}"><strong>${esc(g.title)}</strong><small>${f(g.current)} de ${f(g.target)} · ${pc}%${g.deadline?' · até '+fmtDate(g.deadline):''}</small></button><div class="bar"><div style="width:${pc}%"></div></div><button class="btn" data-act="progress" data-id="${esc(g.id)}">Somar progresso</button></div>`}).join('')||card([],'Toque no + para criar uma meta.');
    }
    return h;
  },
  metas:viewPlan,
  agenda(){
    const m=ui.calMonth,first=toDate(m+'-01'),n=new Date(first.getFullYear(),first.getMonth()+1,0).getDate();
    const marks=new Set([...db.events,...openOrders(),...db.tasks.filter(t=>!t.done)].map(x=>x.date));
    let cells=DOW.map(d=>`<b>${d}</b>`).join('')+'<span></span>'.repeat(first.getDay());
    for(let i=1;i<=n;i++){const d=m+'-'+pad(i);cells+=`<button data-act="day" data-d="${d}" class="${d===ui.day?'sel':''} ${d===today()?'today':''}" aria-label="${fmtDate(d)}">${i}<i class="${marks.has(d)?'has':''}"></i></button>`}
    const d=ui.day,orders=db.orders.filter(o=>o.date===d&&o.status!=='cancelado'),tasks=db.tasks.filter(t=>t.date===d);
    for(let i=1;i<=n;i++){const x=m+'-'+pad(i);if(momentOn(x).length)marks.add(x)}
    let h=stepper('calMonth',m)+`<div class="card cal">${cells}</div><h2>${fmtDate(d)}</h2>`;
    h+=card(db.events.filter(e=>e.date===d).sort(by('time')).map(eventRow),'Nenhum compromisso neste dia.');
    if(momentOn(d).length) h+='<h2>Momentos</h2>'+card(momentOn(d).map(momentRow));
    if(tasks.length) h+='<h2>Tarefas</h2>'+card(tasks.map(taskRow));
    if(orders.length) h+='<h2>Pedidos</h2>'+orders.map(orderCard).join('');
    return h;
  },
  dinheiro(){
    let h=seg('money',{mov:'Movimentos',dividas:'Dívidas'});
    if(ui.money==='dividas'){
      const open=sum(db.debts,x=>Math.max(0,x.total-paid(x)));
      h+=`<div class="stats">${stat('Total que falta pagar',brl(open),'out')}${stat('Dívidas em aberto',db.debts.filter(x=>paid(x)<x.total).length)}</div>`;
      h+=db.debts.map(x=>{const p=paid(x),pc=Math.min(100,Math.round(p/x.total*100));return `<div class="card pad"><button class="grow" data-act="edit" data-f="debt" data-l="debts" data-id="${esc(x.id)}"><strong>${esc(x.name)}</strong> <span class="tag">${ACC[x.account]||'Pessoal'}</span><small>Pago ${brl(p)} de ${brl(x.total)} · falta ${brl(Math.max(0,x.total-p))}${x.due&&p<x.total?' · vence '+fmtDate(x.due):''}</small></button><div class="bar"><div style="width:${pc}%"></div></div>${p<x.total?`<button class="btn primary" data-act="pay" data-l="debts" data-id="${esc(x.id)}">Registrar pagamento</button>`:'<span class="tag">Quitada</span>'}</div>`}).join('')||card([],'Toque no + para cadastrar uma dívida.');
      return h;
    }
    const all=ledger().filter(t=>!ui.acc||t.account===ui.acc),list=all.filter(t=>t.date.startsWith(ui.month)).sort(by('date')).reverse();
    const inc=sum(list.filter(t=>t.type==='in'),t=>t.cents),out=sum(list.filter(t=>t.type==='out'),t=>t.cents);
    h+=seg('acc',{'':'Tudo',pessoal:'Pessoal',atelier:'Atelier'})+stepper('month',ui.month);
    h+=`<div class="stats">${stat('Entrou',brl(inc),'in')}${stat('Saiu',brl(out),'out')}</div><div class="stats" style="grid-template-columns:1fr">${stat('Saldo do mês (entradas menos saídas)',brl(inc-out),inc<out?'out':'')}</div>`;
    h+=`<div class="btns"><button class="btn primary" data-act="new" data-f="tx" data-a="in">+ Receita</button><button class="btn primary" data-act="new" data-f="tx" data-a="out">+ Despesa</button></div>`;
    h+=card(list.map(t=>`<div class="row"><button class="grow" data-act="ledger" data-src="${t.src}" data-id="${esc(t.src==='tx'?t.id:t.ref)}">${esc(t.desc)}<small>${fmtDate(t.date)} · ${ACC[t.account]}${t.cat?' · '+esc(t.cat):''}</small></button><span class="val ${t.type}">${t.type==='in'?'+':'−'} ${brl(t.cents)}</span></div>`),'Nenhum lançamento neste mês.');
    return h;
  },
  atelier(){
    const m=today().slice(0,7),book=ledger().filter(t=>t.account==='atelier'&&t.date.startsWith(m));
    const inc=sum(book.filter(t=>t.type==='in'),t=>t.cents),out=sum(book.filter(t=>t.type==='out'),t=>t.cents);
    const open=openOrders().filter(o=>o.status!=='orcamento');
    let h=`<div class="stats">${stat('Recebido no mês',brl(inc),'in')}${stat('Gastos no mês',brl(out),'out')}${stat('A receber (confirmados)',brl(sum(open,o=>o.total-paid(o))))}${stat('Saldo do mês',brl(inc-out),inc<out?'out':'')}</div>`;
    h+=`<div class="btns"><button class="btn primary" data-act="new" data-f="order">+ Pedido</button><button class="btn" data-act="new" data-f="sale">+ Venda direta</button></div>`;
    h+=seg('atelier',{abertos:'Em aberto',entregue:'Entregues',cancelado:'Cancelados'});
    const list=(ui.atelier==='abertos'?openOrders().sort(by('date','time')):db.orders.filter(o=>o.status===ui.atelier).sort(by('date')).reverse());
    h+=list.map(orderCard).join('')||card([],'Nenhum pedido aqui.');
    return h;
  },
  ajustes(){
    let undo=false;try{undo=!!localStorage.getItem(KEY_UNDO)}catch(e){}
    return `<div class="card pad"><strong>Fazer backup</strong><p>Último: ${db.settings.lastBackup?fmtDate(db.settings.lastBackup):'nunca'}. No iPhone, escolha "Salvar em Arquivos" e use o iCloud Drive.</p><div class="stack"><button class="btn primary" data-act="export">Salvar arquivo de backup</button><button class="btn" data-act="copy">Copiar backup como texto</button></div></div>
    <div class="card pad"><strong>Restaurar</strong><p>Substitui tudo o que está neste aparelho pelo conteúdo do backup.</p><div class="stack"><button class="btn" data-act="pick">Escolher arquivo</button><button class="btn" data-act="paste">Colar texto do backup</button>${undo?'<button class="btn" data-act="undo">Desfazer a última restauração</button>':''}</div></div>
    <div class="card pad"><strong>Onde ficam os dados</strong><p>Somente neste aparelho. Não há sincronização entre dispositivos. Apagar o ícone do app ou os dados do Safari apaga o planner, por isso guarde backups.</p></div>`;
  }
};

/* ---------- navegação ---------- */
const TABS={hoje:['Hoje','<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'],
  rotina:['Rotina','<path d="M4 6l2 2 3-3M4 16l2 2 3-3M12 7h8M12 17h8"/>'],
  agenda:['Agenda','<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'],
  dinheiro:['Dinheiro','<rect x="3" y="6" width="18" height="12" rx="3"/><circle cx="12" cy="12" r="2.5"/>'],
  metas:['2027','<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>'],
  atelier:['Atelier','<path d="M4 10h16l-1-6H5zM5 10v10h14V10M10 20v-6h4v6"/>']};
const route=()=>{const h=location.hash.slice(1);return views[h]?h:'hoje'};
function render(){
  const r=route();
  $('#title').textContent=r==='ajustes'?'Backup':r==='atelier'?'Atelier Marina':r==='metas'?'Projeto 2027':r==='notas'?'Anotações':PAGES[r]?PAGES[r].title:TABS[r][0];
  $('#sub').textContent=new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});
  $('#main').innerHTML=views[r]();
  $('#banner').innerHTML=problem?`<p class="warn">${esc(problem)}</p>`:'';
  $('.fab').hidden=r==='ajustes'||r==='notas'||(PAGES[r]&&!PAGES[r].add)||(r==='metas'&&ui.area==='');
  $('.tabs').innerHTML=Object.entries(TABS).map(([k,[l,i]])=>`<button data-act="go" data-to="${k}" class="${k===r?'on':''}" ${k===r?'aria-current="page"':''}><svg viewBox="0 0 24 24" aria-hidden="true">${i}</svg>${l}</button>`).join('');
}
let toastTimer;
function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,2200)}

function menu(items){openSheet('Adicionar','<div class="stack">'+items.map(([l,f,a])=>`<button class="btn" data-act="new" data-f="${f}" data-a="${a||''}">${l}</button>`).join('')+'</div>')}
function newItem(f,a){
  if(f==='tx') forms.tx(null,a);
  else if(f==='task'||f==='event'||f==='order') forms[f](null,route()==='agenda'?ui.day:'');
  else forms[f]();
}
function add(){
  const r=route(),T=['Tarefa','task'],E=['Compromisso','event'],D=['Despesa','tx','out'],I=['Receita','tx','in'],P=['Pedido do Atelier','order'];
  if(PAGES[r]) return PAGES[r].add();
  if(r==='hoje') return capture();
  if(r==='metas') return planForm();
  if(r==='rotina') return newItem({tarefas:'task',habitos:'habit',metas:'goal'}[ui.routine]);
  if(r==='agenda') return menu([E,T,P]);
  if(r==='dinheiro') return ui.money==='dividas'?forms.debt():menu([D,I]);
  if(r==='atelier') return menu([P,['Venda direta','sale'],['Despesa (compra de insumos)','tx','out']]);
  menu([T,E,D,I,P,['Hábito','habit'],['Meta','goal'],['Dívida','debt']]);
}

/* ---------- backup ---------- */
const payload=()=>JSON.stringify({app:'meu-planner',version:1,exportedAt:new Date().toISOString(),data:db,images:usedImgs()});
function marked(){db.settings.lastBackup=today();commit('Backup gerado. Confira se o arquivo foi guardado.')}
async function shareFile(text,name,type){
  const file=new File([text],name,{type});
  if(navigator.canShare&&navigator.canShare({files:[file]})){
    try{await navigator.share({files:[file]});return true}
    catch(e){if(e.name==='AbortError')return false}
  }
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);return true;
}
function showText(text){openSheet('Copie o texto',`<p>Selecione tudo, copie e cole em um lugar seguro, como o app Notas.</p><textarea readonly rows="8">${esc(text)}</textarea><div class="stack"><button class="btn primary" data-act="copied">Já guardei o texto</button></div>`);$('#sheet textarea').onfocus=e=>e.target.select()}
function restore(text){
  let next,images={};
  try{const j=JSON.parse(text);images=j.images||{};if(j.app!=='meu-planner'||!j.data)throw 0;next=normalize(j.data)}
  catch(e){return toast('Isso não é um backup válido do Meu Planner.')}
  const count=sum(LISTS,k=>next[k].length);
  openSheet('Confirmar restauração',`<p>O backup tem ${count} itens. O que está no aparelho agora será substituído.</p><div class="stack"><button class="btn primary" id="yes">Substituir pelos dados do backup</button></div>`);
  $('#yes').onclick=()=>{try{localStorage.setItem(KEY_UNDO,JSON.stringify(db))}catch(e){}for(const [id,v] of Object.entries(images))if(String(v).startsWith('data:image/'))putImg(id,v);db=next;problem='';closeSheet();commit('Backup restaurado')};
}
function ics(e){
  const t=s=>String(s||'').replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&');
  const d=e.date.replace(/-/g,''),start=e.time?`DTSTART:${d}T${e.time.replace(':','')}00`:`DTSTART;VALUE=DATE:${d}`;
  const stamp=new Date().toISOString().replace(/[-:]|\.\d{3}/g,'');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Meu Planner//PT','BEGIN:VEVENT',`UID:${e.id}@meuplanner`,`DTSTAMP:${stamp}`,start,`SUMMARY:${t(e.title)}`,`DESCRIPTION:${t(e.notes)}`,'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}

/* ---------- eventos ---------- */
const actions={
  go:b=>{closeSheet();location.hash=b.dataset.to;render();scrollTo(0,0)},
  close:closeSheet, add,
  new:b=>newItem(b.dataset.f,b.dataset.a),
  edit:b=>{const x=find(b.dataset.l,b.dataset.id);if(x)forms[b.dataset.f](x)},
  pay:b=>{const x=find(b.dataset.l,b.dataset.id);if(x)forms.pay(b.dataset.l,x)},
  delpay:b=>{if(!b.dataset.armed){b.dataset.armed=1;b.textContent='Confirmar';return}const x=find(b.dataset.l,b.dataset.id);x.payments=x.payments.filter(p=>p.id!==b.dataset.pay);closeSheet();commit('Lançamento apagado')},
  progress:b=>forms.progress(find('goals',b.dataset.id)),
  toggleTask:b=>{const t=find('tasks',b.dataset.id);t.done=!t.done;t.doneAt=t.done?today():'';commit(t.done?'Tarefa concluída':'Tarefa reaberta')},
  toggleHabit:b=>{const h=find('habits',b.dataset.id),d=today();if(h.log[d])delete h.log[d];else h.log[d]=1;commit()},
  area:b=>{ui.area=b.dataset.v;ui.pdate='';render();scrollTo(0,0)},
  planCheck:b=>{const p=db.plan.find(x=>x.id===b.dataset.id),d=route()==='hoje'?today():markDate();
    if(inPeriod(p,d)>=p.times) return toast('Já está completo. Use ↺ para desfazer.');
    if(!canCheck(p,d)) return;
    p.checks.push(d);commit('Marcado')},
  planUndo:b=>{const p=db.plan.find(x=>x.id===b.dataset.id),d=route()==='hoje'?today():markDate();
    const i=p.checks.map(c=>p.freq==='once'||periodKey(p.freq,c)===periodKey(p.freq,d)).lastIndexOf(true);
    if(i>=0){p.checks.splice(i,1);commit('Desfeito')}},
  planEdit:b=>planForm(db.plan.find(x=>x.id===b.dataset.id)),
  seg:b=>{ui[b.dataset.k]=b.dataset.v;render()},
  month:b=>{const d=toDate(ui[b.dataset.k]+'-01');d.setMonth(d.getMonth()+Number(b.dataset.n));const m=iso(d).slice(0,7);ui[b.dataset.k]=m;if(b.dataset.k==='calMonth')ui.day=m===today().slice(0,7)?today():m+'-01';render()},
  day:b=>{ui.day=b.dataset.d;render()},
  ledger:b=>{const s=b.dataset.src,list=s==='tx'?'tx':s==='order'?'orders':'debts',x=find(list,b.dataset.id);if(x)forms[s==='tx'?'tx':s==='order'?'order':'debt'](x)},
  ics:async b=>{const e=find('events',b.dataset.id);await shareFile(ics(e),'compromisso.ics','text/calendar')},
  export:async()=>{const prev=db.settings.lastBackup;db.settings.lastBackup=today();const text=payload();db.settings.lastBackup=prev;
    if(window.PREVIEW) return showText(text);
    if(await shareFile(text,'meu-planner-backup-'+today()+'.json','application/json')) marked()},
  copy:async()=>{const text=payload();try{await navigator.clipboard.writeText(text);marked()}catch(e){showText(text)}},
  copied:()=>{closeSheet();marked()},
  pick:()=>$('#file').click(),
  paste:()=>{openSheet('Colar backup','<textarea id="pasted" rows="8" aria-label="Texto do backup"></textarea><div class="stack"><button class="btn primary" data-act="dopaste">Continuar</button></div>')},
  dopaste:()=>restore($('#pasted').value),
  undo:()=>{try{db=normalize(JSON.parse(localStorage.getItem(KEY_UNDO)));localStorage.removeItem(KEY_UNDO);commit('Restauração desfeita')}catch(e){toast('Não há o que desfazer.')}}
};
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]');
  if(b) actions[b.dataset.act](b);
});
document.addEventListener('change',e=>{if(e.target.id!=='pdate')return;const v=e.target.value;ui.pdate=v>='2027-01-01'&&v<=today()&&v<='2027-12-31'?v:'';render()});
$('#file').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(f)restore(await f.text())});
addEventListener('hashchange',render);
addEventListener('storage',e=>{if(e.key===KEY){db=load();render()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&$('#sheet').hidden)render()});
if(!window.PREVIEW){
  navigator.storage?.persist?.().catch(()=>{});
  if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
}
