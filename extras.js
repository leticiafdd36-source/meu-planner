'use strict';
/* Frase do dia e previsão do tempo (Open-Meteo, gratuito, sem chave) */
const FRASES=['Eu posso começar pequeno e ainda assim avançar.','Meu ritmo também é válido.','Eu não preciso resolver tudo hoje.','Mereço cuidado, inclusive o meu.','Cada passo que dou conta.','Posso descansar sem me justificar.','Eu aprendo enquanto caminho.','Sou mais do que a minha lista de tarefas.','Tenho o direito de dizer não com gentileza.','Hoje eu escolho o que é essencial.',
'Minha história não se resume aos dias difíceis.','Posso pedir ajuda, e isso é força.','Eu confio um pouco mais em mim hoje.','O que fiz até aqui importa.','Posso recomeçar a qualquer hora.','Meu valor não depende da minha produtividade.','Eu me trato como trataria uma amiga.','Há espaço para alegria no meu dia.','Sou capaz de aprender o que ainda não sei.','Uma coisa de cada vez é suficiente.',
'Eu cuido do meu dinheiro com calma e atenção.','Meu trabalho tem valor, e posso cobrar por ele.','Posso crescer sem me esgotar.','Meus sonhos merecem um plano.','Eu permito que as coisas levem tempo.','Errar faz parte de quem está tentando.','Posso mudar de ideia quando aprendo algo novo.','Eu reconheço o meu progresso.','Minha paz é uma prioridade.','Posso ser firme e acolhedora ao mesmo tempo.',
'Eu não preciso me comparar para saber o meu valor.','Hoje vale fazer o possível.','Meus limites merecem respeito.','Eu escolho palavras gentis para mim.','Pequenas alegrias também são conquistas.','Posso estar em construção e já ser suficiente.','Eu tenho coragem para tentar de novo.','O futuro pode ser construído sem pressa.','Posso celebrar antes de chegar ao fim.','Minha vida acontece agora, e eu quero estar presente.',
'Eu mereço viver enquanto construo minhas metas.','Posso soltar o que não está nas minhas mãos.','Sou uma boa companhia para mim.','Eu dou a mim o tempo de respirar.','O que sinto hoje não define o ano inteiro.','Posso fazer escolhas alinhadas com o que valorizo.','Eu honro o caminho que já percorri.','Há força na minha delicadeza.','Posso receber carinho e apoio.','Eu não preciso ser perfeita para ser admirável.',
'Meu corpo merece respeito e cuidado.','Eu posso simplificar.','Organizar um cantinho já muda o meu dia.','Minha curiosidade me leva adiante.','Posso estudar no meu tempo e chegar longe.','Eu construo estabilidade uma decisão por vez.','Posso dividir responsabilidades.','Hoje eu me dou crédito.','Algo bom pode surgir deste dia.','Eu sigo, do meu jeito.'];
const dayNumber=d=>{const [y,m,x]=d.split('-').map(Number);return Math.floor(Date.UTC(y,m-1,x)/864e5)};
const frases=()=>[...FRASES,...(db.settings.frases||[])];
const fraseDoDia=d=>{const l=frases();return l[dayNumber(d)%l.length]};

/* O local e a previsão ficam só neste aparelho e fora do backup */
const WKEY='meuplanner.tempo';
let wx={},wxBusy=false,wxError='',wxTried=0;
try{wx=JSON.parse(localStorage.getItem(WKEY))||{}}catch(e){}
const saveWx=()=>{try{localStorage.setItem(WKEY,JSON.stringify(wx))}catch(e){}};
const SKY=c=>c===0?'Céu limpo':c<=2?'Poucas nuvens':c===3?'Nublado':c<=48?'Neblina':c<=57?'Garoa':c<=67?'Chuva':c<=77?'Neve':c<=82?'Pancadas de chuva':c<=86?'Neve':'Tempestade';
const redraw=()=>{if($('#sheet').hidden&&route()==='hoje')render()};
async function getJson(url){const c=new AbortController(),t=setTimeout(()=>c.abort(),10000);
  try{const r=await fetch(url,{signal:c.signal});if(!r.ok)throw new Error(r.status);return await r.json()}finally{clearTimeout(t)}}
async function loadWx(){
  if(wxBusy||wx.lat===undefined) return;
  wxBusy=true;wxTried=Date.now();wxError='';
  const {lat,lon}=wx;
  try{
    const j=await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`);
    if(wx.lat===lat&&wx.lon===lon){
      wx.data={temp:Math.round(j.current.temperature_2m),code:j.current.weather_code,max:Math.round(j.daily.temperature_2m_max[0]),min:Math.round(j.daily.temperature_2m_min[0]),rain:j.daily.precipitation_probability_max[0],day:today()};
      wx.at=Date.now();saveWx();
    }
  }catch(e){wxError='Não consegui atualizar a previsão. Verifique a internet.'}
  wxBusy=false;redraw();
}
function setPlace(lat,lon,label){wx={lat:Math.round(lat*100)/100,lon:Math.round(lon*100)/100,label};saveWx();wxTried=0;wxError='';render();loadWx()}
function weatherCard(){
  if(window.PREVIEW) return '<div class="card pad"><strong>Previsão do tempo</strong><p><small>Aparece no app instalado. A versão de teste não acessa sua localização nem a internet.</small></p></div>';
  if(wx.lat===undefined) return `<div class="card pad"><strong>Previsão do tempo</strong><p><small>Sua localização aproximada é enviada ao serviço Open-Meteo só para buscar a previsão.</small></p><div class="btns"><button class="btn primary" data-act="locate">Usar minha localização</button><button class="btn" data-act="city">Informar cidade</button></div>${wxError?`<p class="err">${esc(wxError)}</p>`:''}</div>`;
  const w=wx.data&&wx.data.day===today()?wx.data:null;
  if((!w||Date.now()-wx.at>18e5)&&Date.now()-wxTried>6e4) setTimeout(loadWx);
  const hour=w?new Date(wx.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';
  return `<div class="card pad"><strong>${esc(wx.label)}</strong>${w?`<p class="big">${w.temp}° · ${SKY(w.code)}</p><p>Mín. ${w.min}° · Máx. ${w.max}° · Chuva ${w.rain??'?'}%${w.rain>=50?'. Leve guarda-chuva.':''}</p>`:`<p>${wxBusy||!wxError?'Buscando previsão…':''}</p>`}${wxError?`<p class="err">${esc(wxError)}</p>`:''}<small>${w?'Atualizado às '+hour+' · ':''}Dados: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0)</small><div class="btns"><button class="btn" data-act="wxRefresh">Atualizar</button><button class="btn" data-act="wxChange">Mudar local</button></div></div>`;
}
Object.assign(actions,{
  locate:()=>{
    if(!navigator.geolocation){wxError='Este navegador não informa a localização. Informe a cidade.';return render()}
    closeSheet();toast('Buscando sua localização…');
    navigator.geolocation.getCurrentPosition(p=>setPlace(p.coords.latitude,p.coords.longitude,'Minha localização'),
      ()=>{wxError='Não recebi a localização. Autorize nos Ajustes do iPhone ou informe a cidade.';toast(wxError);render()},{timeout:15000,maximumAge:6e5});
  },
  city:()=>{openSheet('Sua cidade','<form novalidate><label>Cidade ou bairro<input name="q" autocomplete="off"></label><p class="err" hidden></p><div class="stack"><button class="btn primary">Buscar</button></div></form>');
    const form=$('#sheet form'),err=form.querySelector('.err'),say=m=>{err.textContent=m;err.hidden=false};
    form.onsubmit=async e=>{e.preventDefault();const q=form.q.value.trim();if(!q)return say('Digite o nome.');
      try{const j=await getJson('https://geocoding-api.open-meteo.com/v1/search?count=1&language=pt&name='+encodeURIComponent(q)),r=j.results&&j.results[0];
        if(!r) return say('Não encontrei. Tente o nome da cidade.');
        closeSheet();setPlace(r.latitude,r.longitude,r.name+(r.admin1?', '+r.admin1:''))}
      catch(x){say('Sem conexão com o serviço. Tente de novo.')}};},
  wxRefresh:()=>{wxTried=0;loadWx();render()},
  wxChange:()=>openSheet('Mudar local','<div class="stack"><button class="btn primary" data-act="locate">Usar minha localização atual</button><button class="btn" data-act="city">Informar cidade</button></div>'),
  addFrase:()=>openForm({title:'Minha afirmação',fields:[{name:'t',label:'Frase',required:true}],onSave:v=>{db.settings.frases=[...(db.settings.frases||[]),v.t]}})
});
