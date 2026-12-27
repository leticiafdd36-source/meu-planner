'use strict';
/* Projeto de Vida 2027: tarefas por área e progresso */
const AREAS=['Saúde mental e emocional','Vida financeira','Carreira e profissão','Atelier Marina','Saúde física','Beleza e autocuidado','Estudos','Família','Amizades e vida social','Relacionamento amoroso','Espiritualidade','Lazer e experiências','Organização e produtividade','Casa e ambiente','Crescimento pessoal','Sonhos e conquistas'];
const FREQ={d:'Por dia',w:'Por semana',m:'Por mês',q:'Por trimestre',once:'No ano (total)'};
const PER={d:'hoje',w:'na semana',m:'no mês',q:'no trimestre',once:'no ano'};
const MESES=['janeiro','fevereiro','março','abril','maio','junho','julho','agosto','setembro','outubro','novembro','dezembro'];
/* [área, tarefa, frequência, vezes, mês de início] */
const SEED=[
[0,'15 minutos de algo que me traga tranquilidade','d',1,1],[0,'Um momento de descanso de verdade','w',1,1],[0,'Avaliar como estou me sentindo','m',1,1],[0,'Buscar ou manter acompanhamento psicológico','m',1,1],
[1,'Registrar todas as entradas e saídas','d',1,1],[1,'Listar dívidas, juros, parcelas e vencimentos','once',1,1],[1,'Revisão financeira do mês','m',1,1],[1,'Guardar algo na reserva (R$ 20 já vale)','m',1,2],[1,'Montar o plano para a casa própria','once',1,7],
[2,'Atualizar currículo e LinkedIn','once',1,1],[2,'Enviar candidaturas qualificadas (se estiver procurando)','w',1,1],[2,'Concluir curso de administração ou finanças','once',2,2],[2,'Escrever meu plano profissional de médio prazo','once',1,4],
[3,'Fazer ficha técnica e custo dos salgados','once',1,1],[3,'Separar o dinheiro do Atelier do pessoal','once',1,1],[3,'Publicar no Instagram (se houver conteúdo)','w',2,2],[3,'Balanço do Atelier no mês','m',1,1],[3,'Falar com clientes antigos para nova encomenda','m',1,2],[3,'Criar um combo ou produto sazonal','q',1,4],
[4,'Atividade física','w',2,1],[4,'Consultas e exames preventivos em dia','once',1,3],[4,'Acompanhar evolução, sem obsessão com balança','m',1,2],
[5,'Momento de autocuidado','w',1,1],[5,'Montar rotina simples de skincare e cabelo','once',1,2],[5,'Organizar produtos e guarda-roupa','once',1,3],
[6,'Sessão de estudos da faculdade','w',2,2],[6,'Inglês por 15 minutos','w',3,3],[6,'Concluir um curso','once',4,2],[6,'Ler um livro','once',6,1],
[7,'Um momento especial em família','m',1,1],[7,'Uma conversa sobre limites e responsabilidades','q',1,4],
[8,'Encontrar amigos','m',1,1],[8,'Mandar mensagem para alguém querido','w',1,1],
[9,'Um programa diferente a dois','m',1,1],[9,'Conversar sobre planos do casal','q',1,1],[9,'Viagem ou experiência especial juntos','once',1,7],
[10,'Oração, meditação ou gratidão','w',3,1],[10,'Reflexão do mês','m',1,1],
[11,'Um dia de lazer','m',1,1],[11,'Conhecer um lugar novo','once',6,1],[11,'Viagem ou passeio especial','once',1,4],
[12,'Planejar a semana (até 3 prioridades por dia)','w',1,1],[12,'Revisar as metas do mês','m',1,1],[12,'Organizar documentos e arquivos digitais','q',1,1],
[13,'Organização semanal do meu espaço','w',1,1],[13,'Pequena melhoria na decoração','q',1,1],[13,'Criar um cantinho de estudo e trabalho','once',1,2],
[14,'Registrar conquistas e aprendizados','m',1,1],[14,'Fazer uma atividade nova','q',1,1],
[15,'Criar meu planejamento de cinco anos','once',1,3],[15,'Realizar um sonho pessoal importante','once',1,6],[15,'Retrospectiva de 2027 e metas de 2028','once',1,12]];
const seedPlan=()=>SEED.map(([area,text,freq,times,from],i)=>({id:'s'+i,area,text,freq,times,from,checks:[]}));
function cleanPlan(p){
  if(!Array.isArray(p)) return seedPlan();
  return p.filter(x=>x&&typeof x==='object').map(x=>({id:String(x.id||uid()),text:String(x.text||''),
    area:AREAS[x.area]?Number(x.area):0,freq:FREQ[x.freq]?x.freq:'once',
    times:Math.max(1,Math.round(Number(x.times))||1),from:Math.min(12,Math.max(1,Math.round(Number(x.from))||1)),
    checks:Array.isArray(x.checks)?x.checks.map(String):[]}));
}
function periodKey(freq,d){
  if(freq==='d') return d;
  if(freq==='w') return addDays(d,-((toDate(d).getDay()+6)%7));
  if(freq==='m') return d.slice(0,7);
  if(freq==='q') return d.slice(0,4)+'-T'+Math.ceil(Number(d.slice(5,7))/3);
  return 'ano';
}
const startOf=p=>'2027-'+pad(p.from)+'-01';
function yearTotal(p){
  if(p.freq==='once') return p.times;
  if(p.freq==='m') return (13-p.from)*p.times;
  if(p.freq==='q') return (4-Math.floor((p.from-1)/3))*p.times;
  const days=Math.round((toDate('2027-12-31')-toDate(startOf(p)))/864e5)+1;
  return (p.freq==='d'?days:Math.floor(days/7))*p.times;
}
/* cada período conta no máximo "times" vezes */
function doneCount(p){
  if(p.freq==='once') return Math.min(p.checks.length,p.times);
  const n={};p.checks.forEach(d=>{const k=periodKey(p.freq,d);n[k]=Math.min(p.times,(n[k]||0)+1)});
  return Math.min(yearTotal(p),sum(Object.values(n),v=>v));
}
const inPeriod=(p,d)=>p.freq==='once'?doneCount(p):p.checks.filter(c=>periodKey(p.freq,c)===periodKey(p.freq,d)).length;
const fraction=p=>doneCount(p)/yearTotal(p);
const progressOf=list=>list.length?sum(list,fraction)/list.length:0;
const pctText=f=>{const v=f*100;return (v>0&&v<10?v.toFixed(1).replace('.',','):Math.floor(v+1e-9))+'%'};
/* Tarefas únicas podem ser adiantadas; as repetidas só valem dentro de 2027 */
const canCheck=(p,d)=>p.freq==='once'||(d>=startOf(p)&&d<='2027-12-31'&&d<=today());
const markDate=()=>ui.pdate||(today()>'2027-12-31'?'2027-12-31':today());

function planRow(p,d){
  const n=inPeriod(p,d),full=n>=p.times,ok=canCheck(p,d),total=yearTotal(p),done=doneCount(p);
  const when=!ok&&!full?(today()<startOf(p)?' · começa em '+MESES[p.from-1]:' · não vale nesta data'):'';
  return `<div class="row"><button class="check ${full?'on':''}" data-act="planCheck" data-id="${esc(p.id)}" aria-label="Marcar ${esc(p.text)}" ${!full&&!ok?'disabled':''}>${full?'✓':'+'}</button><button class="grow" data-act="planEdit" data-id="${esc(p.id)}">${esc(p.text)}<small>${n} de ${p.times} ${p.freq==='d'&&d!==today()?'no dia':PER[p.freq]}${when}</small><small>${done} de ${total} no ano · ${done>=total?'concluída':'faltam '+(total-done)}</small></button>${n>0?`<button class="btn" data-act="planUndo" data-id="${esc(p.id)}" aria-label="Desfazer">↺</button>`:''}</div>`;
}
const bar=f=>`<div class="bar"><div style="width:${f*100}%"></div></div>`;
function viewPlan(){
  const total=progressOf(db.plan);
  if(ui.area===''){
    let h=`<div class="card pad"><strong>Ano de 2027: ${pctText(total)} concluído</strong>${bar(total)}<small>Faltam ${pctText(1-total)}. Toque em uma área para marcar as tarefas.</small></div>`;
    h+=AREAS.map((name,i)=>{const l=db.plan.filter(p=>p.area===i),f=progressOf(l);
      return `<div class="card pad"><button class="grow" data-act="area" data-v="${i}"><strong>${name}</strong>${i<2?' <span class="tag">Prioridade</span>':''}<small>${l.length?pctText(f)+' feito · faltam '+pctText(1-f):'Sem tarefas'}</small>${bar(f)}</button></div>`}).join('');
    return h;
  }
  const i=Number(ui.area),l=db.plan.filter(p=>p.area===i),f=progressOf(l),d=markDate();
  let h=`<div class="btns"><button class="btn" data-act="area" data-v="">‹ Todas as áreas</button></div><div class="card pad"><strong>${AREAS[i]}: ${pctText(f)}</strong>${bar(f)}<small>Faltam ${pctText(1-f)} para concluir no ano.</small></div>`;
  if(today()>='2027-01-01') h+=`<label>Marcar no dia (para lançar o que ficou para trás)<input type="date" id="pdate" min="2027-01-01" max="${today()<'2027-12-31'?today():'2027-12-31'}" value="${d}"></label><br>`;
  return h+card(l.map(p=>planRow(p,d)),'Toque no + para criar uma tarefa nesta área.');
}
/* resumo na tela Hoje */
function todayPlan(){
  const d=today();
  if(d>'2027-12-31') return '';
  const daily=db.plan.filter(p=>p.freq==='d'&&d>=startOf(p));
  const body=daily.length?card(daily.map(p=>planRow(p,d))):`<p class="empty">${d<'2027-01-01'?'As tarefas diárias começam em 1º de janeiro. As tarefas únicas já podem ser adiantadas.':'Nenhuma tarefa diária por aqui.'}</p>`;
  return `<h2>Metas 2027 · ${pctText(progressOf(db.plan))}</h2>${body}<div class="btns"><button class="btn" data-act="go" data-to="metas">Ver as 16 áreas</button></div>`;
}
function planForm(p){
  openForm({title:p?'Editar tarefa de 2027':'Nova tarefa de 2027',fields:[
    {name:'text',label:'Tarefa',required:true,value:p?.text},
    {name:'area',label:'Área',type:'select',options:Object.fromEntries(AREAS.map((a,i)=>[i,a])),value:p?p.area:ui.area||0},
    {name:'freq',label:'Frequência',type:'select',options:FREQ,value:p?.freq||'w'},
    {name:'times',label:'Quantas vezes',type:'number',required:true,value:p?p.times:1},
    {name:'from',label:'Começa em',type:'select',options:Object.fromEntries(MESES.map((m,i)=>[i+1,m])),value:p?.from||1}],
    onSave:(v,fail)=>{
      if(!Number.isInteger(v.times)||v.times>366){fail('Use um número inteiro de 1 a 366.');return false}
      const data={...v,area:Number(v.area),from:Number(v.from)};
      if(p)Object.assign(p,data);else db.plan.push({id:uid(),checks:[],...data});
    },
    onDelete:p&&(()=>{db.plan=db.plan.filter(x=>x.id!==p.id)})});
}
