'use strict';
/* ---------- Fechas (hora local, como AAAA-MM-DD) ---------- */
const DIAS=['lunes','martes','miércoles','jueves','viernes','sábado','domingo'];
const dos=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${dos(d.getMonth()+1)}-${dos(d.getDate())}`;
const fecha=s=>{const[a,m,d]=s.split('-').map(Number);return new Date(a,m-1,d,12)};
const sumar=(s,n)=>{const d=fecha(s);d.setDate(d.getDate()+n);return iso(d)};
const diaSemana=s=>fecha(s).getDay()||7;
const entre=(a,b)=>Math.round((fecha(b)-fecha(a))/864e5);
const bonita=(s,o={weekday:'long',day:'numeric',month:'long'})=>fecha(s).toLocaleDateString('es-ES',o).replace(',','');
const hoy=()=>iso(new Date());
const min=x=>{const[a,b]=x.split(':').map(Number);return a*60+b};
const deMin=n=>`${dos(Math.floor(n/60))}:${dos(n%60)}`;
const masHora=x=>deMin(Math.min(min(x)+60,1439));

/* ---------- Copia en este dispositivo ----------
   datos: lo que se ve · base: lo último que se sabe que hay en GitHub · rev: su número de versión */
const CAJA='mi-dia',CLAVE='mi-dia-clave',VACIO=()=>({listas:[],tareas:[]});
const leerCaja=()=>{try{const c=JSON.parse(localStorage.getItem(CAJA));if(c&&Array.isArray(c.datos?.tareas)&&Array.isArray(c.datos?.listas))return c}catch{}return{datos:VACIO(),base:VACIO(),rev:0}};
let caja=leerCaja(),datos=caja.datos;
const plano=x=>JSON.parse(JSON.stringify({listas:x.listas,tareas:x.tareas}));
const anotar=()=>localStorage.setItem(CAJA,JSON.stringify({...caja,datos}));
const guardar=()=>{anotar();programar()};
const nuevoId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const COLORES=[['Azul','#5b7cf0'],['Verde','#58b368'],['Turquesa','#2fb5ab'],['Naranja','#ee9440'],['Rosa','#ec6a94'],['Morado','#9a72e0']];
const tarea=(titulo,tipo,mas={})=>({id:nuevoId(),titulo,nota:'',lista:'',prioridad:0,tipo,dias:[],desde:hoy(),diaMes:1,ini:'',fin:'',subs:[],hechas:{},borrada:false,...mas});

/* ---------- Reglas ---------- */
const unica=t=>t.tipo==='una'||t.tipo==='nada';
function tocaSinFestivos(t,d){
  if(t.tipo==='nada')return false;
  if(t.tipo==='una')return d===t.desde;
  if(d<t.desde)return false;
  if(t.tipo==='dias')return t.dias.includes(diaSemana(d));
  if(t.tipo==='quincena')return entre(t.desde,d)%14===0;
  if(t.tipo==='anio')return d.slice(5)===(t.desde.slice(5)==='02-29'&&new Date(+d.slice(0,4),1,29).getMonth()!==1?'02-28':t.desde.slice(5));
  const f=fecha(d);return f.getDate()===Math.min(t.diaMes,new Date(f.getFullYear(),f.getMonth()+1,0).getDate());
}
/* Horario de trabajo: vive dentro de su lista (lista.jornada). Solo afecta a las tareas fijas de esa lista. */
const deTrabajo=()=>datos.listas.find(l=>l.jornada);
const cacheF={};
function nacionales(a){ // festivos de toda España; el Viernes Santo depende de la Pascua
  if(cacheF[a])return cacheF[a];
  const x=a%19,b=Math.floor(a/100),c=a%100,e=(19*x+b-Math.floor(b/4)-Math.floor((b-Math.floor((b+8)/25)+1)/3)+15)%30,f=(32+2*(b%4)+2*Math.floor(c/4)-e-c%4)%7,g=e+f-7*Math.floor((x+11*e+22*f)/451)+114;
  const pascua=`${a}-${dos(Math.floor(g/31))}-${dos(g%31+1)}`;
  return cacheF[a]={[a+'-01-01']:'Año Nuevo',[a+'-01-06']:'Reyes',[sumar(pascua,-2)]:'Viernes Santo',[a+'-05-01']:'Día del Trabajo',[a+'-08-15']:'La Asunción',[a+'-10-12']:'Fiesta Nacional',[a+'-11-01']:'Todos los Santos',[a+'-12-06']:'La Constitución',[a+'-12-08']:'La Inmaculada',[a+'-12-25']:'Navidad'};
}
const libre=(j,d,tipo)=>j.libres.find(x=>x.tipo===tipo&&x.desde<=d&&d<=x.hasta);
const vacaciones=(j,d)=>!!libre(j,d,'vacaciones');
const festivo=(j,d)=>nacionales(+d.slice(0,4))[d]||libre(j,d,'festivo')?.nombre||'';
const laborable=(j,d)=>diaSemana(d)<6&&!festivo(j,d);
// Si una tarea fija de trabajo cae en festivo, pasa al último día laborable de antes. En vacaciones no sale.
function adelantada(t,d){
  const j=!unica(t)&&deLista(t.lista)?.jornada;if(!j||!laborable(j,d)||vacaciones(j,d))return'';
  for(let x=sumar(d,1),i=0;i<14&&!laborable(j,x);i++,x=sumar(x,1))if(festivo(j,x)&&!vacaciones(j,x)&&tocaSinFestivos(t,x))return festivo(j,x);
  return'';
}
function toca(t,d){
  const j=!unica(t)&&deLista(t.lista)?.jornada;if(!j)return tocaSinFestivos(t,d);
  return!vacaciones(j,d)&&!festivo(j,d)&&(tocaSinFestivos(t,d)||!!adelantada(t,d));
}
const lista_=(x,t,d)=>unica(t)?Object.keys(x.hechas).length>0:!!x.hechas[d];
const hecha=(t,d)=>lista_(t,t,d);
const vivas=()=>datos.tareas.filter(t=>!t.borrada);
// Las de una sola vez y las anuales no se pierden: siguen saliendo hoy hasta hacerlas. Devuelve desde qué día.
function vencida(t,d){
  if(d!==hoy())return'';
  if(t.tipo==='una')return t.desde<d&&(!hecha(t,d)||t.hechas[d])?t.desde:'';
  if(t.tipo!=='anio'||toca(t,d))return'';
  for(let i=1,x=sumar(d,-1);i<330&&x>=sumar(t.desde,-14);i++,x=sumar(x,-1))if(toca(t,x))return t.hechas[d]||!Object.keys(t.hechas).some(k=>k>=x)?x:'';
  return'';
}
const atrasada=(t,d)=>!!vencida(t,d);
// Lo hecho se tacha sin moverse de su sitio.
const orden=(a,b)=>(a.ini||'99').localeCompare(b.ini||'99')||b.prioridad-a.prioridad;
const delDia=(d,ts=vivas())=>ts.filter(t=>toca(t,d)||atrasada(t,d)).sort(orden);
function proxima(t){if(t.tipo==='nada')return'';if(t.tipo==='una')return t.desde;if(vencida(t,hoy()))return hoy();for(let i=0,d=hoy();i<430;i++,d=sumar(d,1))if(toca(t,d))return d;return t.desde}
const deLista=id=>datos.listas.find(l=>l.id===id);
const colorDe=t=>{const c=deLista(t.lista)?.color;return/^#[0-9a-f]{6}$/i.test(c)?c:''};
const conEmoji=t=>[deLista(t.lista)?.emoji&&h('span',{class:'emol'},deLista(t.lista).emoji+' '),t.titulo];
function cambiarHecha(x,t,d){
  if(lista_(x,t,d))unica(t)?x.hechas={}:delete x.hechas[d];else x.hechas[unica(t)?hoy():d]=true;
}
/* Entiende "Regar cada lunes y jueves a las 19:00", "Dentista mañana a las 9"… */
function entender(txt){
  const r={};let s=' '+txt+' ';const quitar=(re,f)=>{const m=s.match(re);if(m&&f(m)!==false)s=s.replace(m[0],' ')};
  quitar(/\sa las? (\d{1,2})(?:[:.](\d{2}))?(?: de la (mañana|tarde|noche))?(?=[\s,.])/i,m=>{let x=+m[1],y=+(m[2]||0);if(/tarde|noche/i.test(m[3]||'')&&x<12)x+=12;if(x>23||y>59)return false;r.ini=deMin(x*60+y);r.fin=masHora(r.ini)});
  quitar(/\s(?:todos los d[ií]as|cada d[ií]a)(?=[\s,.])/i,()=>{r.tipo='dias';r.dias=[1,2,3,4,5,6,7]});
  const D='lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?',num=x=>['lu','ma','mi','ju','vi','s','d'].findIndex(p=>x.toLowerCase().startsWith(p))+1;
  if(!r.tipo)quitar(new RegExp(`\\s(?:cada|todos los|los) ((?:${D})(?:(?:,| y|, y) (?:${D}))*)(?=[\\s,.])`,'i'),m=>{r.tipo='dias';r.dias=[...new Set(m[1].match(new RegExp(D,'gi')).map(num))].sort()});
  // "el 1 de diciembre", "cada 1 de diciembre", "el 3 de mayo cada año"
  const M=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  if(!r.tipo)quitar(new RegExp(`\\s(el|cada) (?:d[ií]a )?(\\d{1,2}) de (${M.join('|')})(?: de (\\d{4}))?(?=[\\s,.])`,'i'),m=>{
    const de=a=>`${a}-${dos(M.indexOf(m[3].toLowerCase())+1)}-${dos(+m[2])}`,vale=x=>iso(fecha(x))===x;let a=m[4]?+m[4]:+hoy().slice(0,4);
    if(!m[4]&&de(a)<hoy())a++;if(!vale(de(a)))return false;r.tipo=/cada/i.test(m[1])?'anio':'una';r.desde=de(a)});
  if(!r.tipo||r.tipo==='una')quitar(/\s(?:cada año|todos los años)(?=[\s,.])/i,()=>{r.tipo='anio';r.desde??=hoy()});
  if(!r.tipo)quitar(/\spasado mañana(?=[\s,.])/i,()=>{r.tipo='una';r.desde=sumar(hoy(),2)});
  if(!r.tipo)quitar(/(?<!\sla|\scada|\suna)\smañana(?=[\s,.])/i,()=>{r.tipo='una';r.desde=sumar(hoy(),1)});
  if(!r.tipo)quitar(/\shoy(?=[\s,.])/i,()=>{r.tipo='una';r.desde=hoy()});
  r.titulo=s.replace(/\s+/g,' ').replace(/[\s,.]+$/,'').trim();return r;
}

/* ---------- Utilidades de pantalla ---------- */
function h(etq,props={},...hijos){
  const e=document.createElement(etq);
  for(const[k,v]of Object.entries(props)){
    if(k.startsWith('on'))e.addEventListener(k.slice(2),v);
    else if(k==='class')e.className=v;
    else if(k==='value')e.value=v;
    else if(v===true)e.setAttribute(k,'');
    else if(v!==false&&v!=null)e.setAttribute(k,v);
  }
  e.append(...limpios(hijos));
  return e;
}
const limpios=xs=>xs.flat(3).filter(x=>x!=null&&x!==false&&x!=='');
const poner=(e,...hijos)=>e.replaceChildren(...limpios(hijos));
const TRAZOS={hoy:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M12 13v4',manana:'M4 18h16M7 18a5 5 0 0 1 10 0M12 5v4M5 9l2 2M19 9l-2 2',siete:'M4 6h16v14H4zM4 10h16M9 10v10M15 10v10',bandeja:'M4 13l3-8h10l3 8v6H4zM4 13h5l1 3h4l1-3h5',calendario:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h3M13 17h3',hechas:'M4 4h16v16H4zM8 12l3 3 5-6',papelera:'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',monitor:'M3 5h18v12H3zM9 21h6M12 17v4',menu:'M4 7h16M4 12h16M4 17h16',mas:'M12 5v14M5 12h14',cerrar:'M6 6l12 12M18 6L6 18',flecha:'M6 9l6 6 6-6',editar:'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4',reloj:'M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16zM12 8v4l3 2',luna:'M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z'};
function icono(n){const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS('http://www.w3.org/2000/svg','path');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');p.setAttribute('d',TRAZOS[n]);s.append(p);return s}
const raiz=document.getElementById('raiz'),dialogo=document.getElementById('dialogo'),aviso=document.getElementById('deshacer');
const NOMBRES={hoy:'Hoy',manana:'Mañana',siete:'Próximos 7 días',bandeja:'Bandeja',hechas:'Hechas',papelera:'Papelera',calendario:'Calendario',monitor:'Monitor'};
function vista(){const v=decodeURIComponent(location.hash.slice(1));return NOMBRES[v]||(v.startsWith('lista-')&&deLista(v.slice(6)))?v:'hoy'}
const ir=v=>{busca='';raiz.firstChild?.classList.remove('menuabierto');if(vista()===v)pintar();else location.hash=v};
let sel=null,busca='',cerrados=new Set(),calMueve=0,calScroll=null,diaPintado=hoy();
const hora=()=>new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
const ultimo=()=>datos.tareas.find(t=>sel&&t.id===sel.id&&!t.borrada);
const movil=()=>innerWidth<=760;

function pintar(){
  diaPintado=hoy();
  if(!clave){raiz.replaceChildren(conectar());return}
  if(vista()==='monitor'){raiz.replaceChildren(monitor(diaPintado));encajar();return}
  const v=vista(),abajo=(id,n,txt)=>h('button',{'aria-current':(id===v||(id==='hoy'&&!['calendario'].includes(v)))?'page':null,onclick:()=>ir(id)},icono(n),txt);
  const app=h('div',{class:'app'},h('nav',{class:'menu','aria-label':'Menú'}),h('main',{class:'centro'}),h('aside',{class:'ficha','aria-label':'Detalle de la tarea',hidden:true}),
    h('button',{class:'velo','aria-label':'Cerrar menú',onclick:()=>app.classList.remove('menuabierto')}),
    h('div',{class:'abajo'},abajo('hoy','hechas','Tareas'),abajo('calendario','calendario','Calendario'),abajo('monitor','monitor','Monitor'),h('button',{onclick:()=>app.classList.add('menuabierto')},icono('menu'),'Listas')),
    h('button',{class:'mas','aria-label':'Añadir tarea',onclick:()=>crear(porDefecto())},icono('mas')));
  raiz.replaceChildren(app);pintarMenu();pintarCentro();pintarFicha();
}
const $=s=>raiz.querySelector(s);
const refrescar=()=>{guardar();pintarMenu();pintarCentro()};
function pintarMenu(){
  const m=$('.menu');if(!m)return;const y=m.scrollTop,v=vista(),h0=hoy();
  const pend=(d)=>delDia(d).filter(t=>!hecha(t,d)).length;
  const cuantas=id=>vivas().filter(t=>t.lista===id&&!hecha(t,proxima(t))).length;
  const fila=(id,ic,txt,n)=>h('button',{class:'ir','aria-current':id===v&&!busca?'page':null,onclick:()=>ir(id)},ic,h('span',{},txt),n?h('span',{class:'n'},String(n)):null);
  let siete=0;for(let i=0;i<7;i++)siete+=pend(sumar(h0,i));
  poner(m,
    h('input',{type:'search',placeholder:'Buscar','aria-label':'Buscar tareas',value:busca,oninput:e=>{busca=e.target.value;if(['calendario'].includes(vista()))$('.centro').classList.remove('cal');pintarCentro()}}),
    fila('hoy',icono('hoy'),'Hoy',pend(h0)),fila('manana',icono('manana'),'Mañana',pend(sumar(h0,1))),fila('siete',icono('siete'),'Próximos 7 días',siete),fila('bandeja',icono('bandeja'),'Bandeja',cuantas('')),fila('calendario',icono('calendario'),'Calendario'),
    h('div',{class:'sep'}),h('div',{class:'cabl'},h('h2',{},'Listas'),h('button',{class:'cuad','aria-label':'Crear lista',onclick:()=>editarLista()},icono('mas'))),
    datos.listas.map(l=>fila('lista-'+l.id,h('span',{class:'emo','aria-hidden':'true'},l.emoji||'•'),l.nombre,cuantas(l.id))),
    h('div',{class:'sep'}),fila('hechas',icono('hechas'),'Hechas'),fila('papelera',icono('papelera'),'Papelera'),fila('monitor',icono('monitor'),'Monitor'),
    h('button',{class:'ir',onclick:editarJornada},icono('reloj'),h('span',{},'Horario de trabajo')),
    h('button',{class:'ir',onclick:()=>{ponerTema(document.documentElement.dataset.tema==='oscuro'?'claro':'oscuro');pintarMenu()}},icono('luna'),h('span',{},document.documentElement.dataset.tema==='oscuro'?'Modo claro':'Modo oscuro')),
    h('div',{class:'prueba'},h('p',{id:'estado'},estadoTxt()),h('button',{class:'enlace',onclick:desconectar},'Desconectar este dispositivo')));
  m.scrollTop=y;
}
function cuandoTxt(t,d,conDia){
  if(!d)return'';
  const v=!hecha(t,d)&&vencida(t,hoy());if(v&&(d===hoy()||t.tipo==='una'))return bonita(v,{day:'numeric',month:'short'});
  if(conDia&&d>sumar(hoy(),1))return d<=sumar(hoy(),6)?bonita(d,{weekday:'short'})+(t.ini?' '+t.ini:''):bonita(d,{day:'numeric',month:'short'});
  return t.ini;
}
function fila(t,d,{conDia=false,mon=false}={}){
  const si=hecha(t,d),n=t.subs.length,k=t.subs.filter(s=>lista_(s,t,d)).length,l=deLista(t.lista);
  const tarde=!si&&(d===hoy()||t.tipo==='una')&&!!vencida(t,hoy());
  const ad=d&&!tocaSinFestivos(t,d)&&adelantada(t,d),pasa=ad&&`Adelantada por festivo: ${ad}`;
  const resumen=mon?[pasa,t.nota,n&&t.subs.map(s=>(lista_(s,t,d)?'✓ ':'')+s.txt).join(' · ')].filter(Boolean).join('\n'):[l&&vista()!=='lista-'+l.id&&`${l.emoji} ${l.nombre}`,pasa,n&&`${k} de ${n}`,t.nota.split('\n')[0]].filter(Boolean).join(' · ');
  const dentro=[h('span',{},h('span',{class:'tit'},mon?conEmoji(t):t.titulo),resumen&&!(mon&&si)&&h('span',{class:'sub'},resumen)),h('span',{class:'cuando'+(tarde?' tarde':'')},mon&&t.tipo==='nada'?'Sin fecha':(tarde&&mon?'Desde el ':'')+cuandoTxt(t,d,conDia))];
  return h('li',{class:`fila p${t.prioridad}${si?' hecha':''}${!mon&&sel&&sel.id===t.id&&(!sel.d||sel.d===d)?' sel':''}`,style:colorDe(t)&&`--c:${colorDe(t)}`},
    h('button',{class:'marca',role:'checkbox','aria-checked':String(si),'aria-label':t.titulo,'data-marca':t.id+d,onclick:()=>{cambiarHecha(t,t,d);guardar();if(mon)pintar();else{refrescar();pintarFicha()}raiz.querySelector(`[data-marca="${t.id+d}"]`)?.focus()}},h('span',{class:'caja','aria-hidden':'true'},'✓')),
    mon?h('div',{class:'abre'},dentro):h('button',{class:'abre',onclick:()=>abrir(t.id,d)},dentro));
}
function grupos(v){
  const h0=hoy(),par=d=>delDia(d).map(t=>[t,d]);
  if(!busca){
    if(v==='hoy'){const x=par(h0);return[['Atrasadas',x.filter(([t])=>vencida(t,h0))],['Hoy',x.filter(([t])=>!vencida(t,h0))]]}
    if(v==='manana')return[['Mañana',par(sumar(h0,1))]];
    if(v==='siete')return Array.from({length:7},(_,i)=>{const d=sumar(h0,i);return[i===0?'Hoy':i===1?'Mañana':bonita(d,{weekday:'long',day:'numeric'}),par(d)]});
  }
  const q=busca.trim().toLowerCase(),id=v.startsWith('lista-')?v.slice(6):'';
  const ts=vivas().filter(t=>q?[t.titulo,t.nota,...t.subs.map(s=>s.txt)].join(' ').toLowerCase().includes(q):t.lista===id);
  const g={Atrasadas:[],Hoy:[],Mañana:[],'Próximos 7 días':[],'Más adelante':[],'Sin fecha':[],Terminadas:[]};
  for(const t of ts){const d=proxima(t),n=d&&entre(h0,d);
    g[unica(t)&&hecha(t,d)&&!t.hechas[h0]?'Terminadas':!d?'Sin fecha':n<0||vencida(t,h0)?'Atrasadas':n===0?'Hoy':n===1?'Mañana':n<7?'Próximos 7 días':'Más adelante'].push([t,n<0?h0:d])}
  for(const x of Object.values(g))x.sort((a,b)=>(a[1]||'').localeCompare(b[1]||'')||orden(a[0],b[0]));
  return Object.entries(g);
}
function porDefecto(){const v=vista();
  if(v==='manana')return{tipo:'una',desde:sumar(hoy(),1)};
  if(v.startsWith('lista-'))return{tipo:'nada',lista:v.slice(6)};
  return v==='bandeja'?{tipo:'nada'}:{tipo:'una',desde:hoy()};
}
function pintarCentro(){
  const c=$('.centro');if(!c)return;const v=vista(),y=c.scrollTop,l=v.startsWith('lista-')&&deLista(v.slice(6));
  c.classList.toggle('cal',v==='calendario'&&!busca);
  if(v==='calendario'&&!busca)return calendario(c);
  const titulo=busca?'Resultados':l?`${l.emoji} ${l.nombre}`.trim():NOMBRES[v];
  const barra=h('div',{class:'barra'},h('h1',{},titulo),!busca&&l&&h('button',{class:'cuad','aria-label':'Editar lista',onclick:()=>editarLista(l)},icono('editar')));
  if(!busca&&v==='papelera'){
    const ts=datos.tareas.filter(t=>t.borrada);
    if(ts.length)barra.append(h('button',{class:'enlace',onclick:()=>{const q=datos.tareas.filter(t=>t.borrada);datos.tareas=vivas();refrescar();ofrecer('Papelera vaciada',()=>datos.tareas.push(...q))}},'Vaciar'));
    c.replaceChildren(barra,ts.length?h('ul',{},ts.map(t=>h('li',{class:'fila'},h('div',{class:'abre',style:'padding-left:10px'},h('span',{},t.titulo),h('button',{class:'enlace',onclick:()=>{t.borrada=false;refrescar()}},'Recuperar'))))):h('p',{class:'vacio'},'La papelera está vacía.'));return}
  if(!busca&&v==='hechas'){
    const por={};for(const t of vivas())for(const d of Object.keys(t.hechas))(por[d]??=[]).push(t);
    const ds=Object.keys(por).sort().reverse().slice(0,30);
    c.replaceChildren(barra,...(ds.length?ds.flatMap(d=>[h('div',{class:'grupo'},d===hoy()?'Hoy':bonita(d),h('small',{},String(por[d].length))),h('ul',{},por[d].map(t=>fila(t,d)))]):[h('p',{class:'vacio'},'Aquí saldrá lo que vayas terminando.')]));return}
  const entrada=h('input',{'aria-label':'Añadir tarea',placeholder:'+ Añadir tarea',maxlength:160,autocomplete:'off',enterkeyhint:'done'});
  const gs=grupos(v).filter(g=>g[1].length);
  poner(c,barra,alarma(),
    !busca&&h('form',{class:'rapida',onsubmit:e=>{e.preventDefault();const r=entender(entrada.value);if(!r.titulo)return entrada.focus();const b=porDefecto();if(r.ini&&!r.tipo&&b.tipo==='nada'){r.tipo='una';r.desde=hoy()}
      const t=tarea(r.titulo,'una',{...b,...r});datos.tareas.push(t);refrescar();$('.rapida input').focus()}},entrada,h('button',{class:'boton'},'Añadir')),
    !busca&&h('p',{class:'ayuda'},'Puedes escribir: Regar cada lunes a las 19:00'),
    ...gs.flatMap(([n,xs])=>{const k=v+n,ab=!cerrados.has(k);return[
      h('button',{class:'grupo','aria-expanded':String(ab),onclick:()=>{ab?cerrados.add(k):cerrados.delete(k);pintarCentro()}},icono('flecha'),h('span',{},n[0].toUpperCase()+n.slice(1)),h('small',{},String(xs.length))),
      ab&&h('ul',{},xs.map(([t,d])=>fila(t,d,{conDia:!['hoy','manana','siete'].includes(v)||!!busca})))]}).filter(Boolean),
    gs.length?'':h('p',{class:'vacio'},busca?'No hay ninguna tarea con ese texto.':'No hay nada aquí. Escribe arriba la primera tarea.'));
  c.scrollTop=y;
}

/* ---------- Calendario por horas ---------- */
function repartir(ts){ // las que coinciden se ponen una al lado de otra
  const p=ts.filter(t=>t.ini).map(t=>{const a=min(t.ini);return{t,a,b:Math.max(t.fin?min(t.fin):a+60,a+30)}}).sort((x,y)=>x.a-y.a||y.b-x.b);
  let g=[],fin=-1;const cerrar=()=>{const n=Math.max(0,...g.map(x=>x.c+1));g.forEach(x=>x.n=n);g=[]};
  for(const x of p){if(x.a>=fin){cerrar();fin=-1}let c=0;while(g.some(y=>y.c===c&&y.b>x.a))c++;x.c=c;g.push(x);fin=Math.max(fin,x.b)}
  cerrar();return p;
}
function calendario(c){
  const n=movil()?3:7,h0=hoy(),ini=n===7?sumar(h0,1-diaSemana(h0)+calMueve*7):sumar(h0,calMueve*3),ds=Array.from({length:n},(_,i)=>sumar(ini,i));
  const pieza=(t,d,est,cl='')=>h('button',{class:`pieza ${cl}${hecha(t,d)?' hecha':''}${sel&&sel.id===t.id&&sel.d===d?' sel':''}`,style:`--c:${colorDe(t)||'#8a93a6'};${est}`,title:t.titulo,onclick:e=>{e.stopPropagation();abrir(t.id,d)}},h('span',{},t.titulo));
  const lt=deTrabajo(),j=lt?.jornada;
  const nombreLibre=d=>!j?'':vacaciones(j,d)?'Vacaciones':festivo(j,d);
  const franjas=d=>!j||!laborable(j,d)||vacaciones(j,d)?[]:(j.desIni&&j.desFin?[[j.ini,j.desIni],[j.desFin,j.fin]]:[[j.ini,j.fin]]).map(([a,b])=>h('div',{class:'jornada',style:`--c:${colorDe({lista:lt.id})||'#8a93a6'};top:${min(a)*.8}px;height:${(min(b)-min(a))*.8}px`}));
  const mover=k=>()=>{calMueve=k?calMueve+k:0;pintarCentro()};
  const m1=bonita(ds[0],{month:'long',year:'numeric'}),m2=bonita(ds[n-1],{month:'long',year:'numeric'});
  const rej=h('div',{class:'rejilla',style:`--n:${n}`},
    h('div',{class:'cabecera'},h('div',{},'Sin hora'),ds.map(d=>h('div',{class:d===h0?'hoy':''},h('h2',{},bonita(d,{weekday:'short',day:'numeric'})),nombreLibre(d)&&h('p',{class:'libre',title:nombreLibre(d)},nombreLibre(d)),h('div',{class:'sinhora'},delDia(d).filter(t=>!t.ini).map(t=>pieza(t,d,'')))))),
    h('div',{class:'horas'},h('div',{class:'regla'},Array.from({length:23},(_,i)=>h('span',{style:`top:${(i+1)*48}px`},dos(i+1)))),
      ds.map(d=>{const ahora=new Date();return h('div',{class:'col','data-dia':d,onclick:e=>{const m=Math.min(1380,Math.floor((e.clientY-e.currentTarget.getBoundingClientRect().top)/24)*30);crear({tipo:'una',desde:d,ini:deMin(m),fin:masHora(deMin(m))})}},
        franjas(d),d===h0&&h('div',{class:'ahora',style:`top:${(ahora.getHours()*60+ahora.getMinutes())*.8}px`}),
        repartir(delDia(d)).map(x=>{const p=pieza(x.t,d,`top:${x.a*.8}px;height:${(x.b-x.a)*.8}px;left:${x.c/x.n*100}%;width:${100/x.n}%`);if(x.b-x.a>=45)p.append(h('small',{},x.t.ini+(x.t.fin?'–'+x.t.fin:'')));return p}))})));
  rej.addEventListener('scroll',()=>calScroll=rej.scrollTop);
  poner(c,alarma(),h('div',{class:'barra'},h('h1',{},m1===m2?m1:`${bonita(ds[0],{month:'short'})} – ${bonita(ds[n-1],{month:'short',year:'numeric'})}`),h('button',{'aria-label':'Anterior',onclick:mover(-1)},'←'),h('button',{onclick:mover(0)},'Hoy'),h('button',{'aria-label':'Siguiente',onclick:mover(1)},'→')),rej);
  rej.scrollTop=calScroll??8*48;
}

/* ---------- Detalle de la tarea ---------- */
function abrir(id,d){sel={id,d};pintarCentro();pintarFicha()}
function crear(mas){const t=tarea('Tarea nueva','una',mas);datos.tareas.push(t);sel={id:t.id,d:proxima(t)};refrescar();pintarFicha();const i=$('#fTitulo');i.focus();i.select()}
function cerrar(){sel=null;pintarCentro();pintarFicha()}
function pintarFicha(){
  const f=$('.ficha');if(!f)return;const t=ultimo();f.hidden=!t;$('.app').classList.toggle('conficha',!!t);if(!t)return f.replaceChildren();
  const d=sel.d||proxima(t)||hoy(),y=f.scrollTop;
  const campo=(id,txt,ctrl)=>h('div',{class:'campo'},h('label',{for:id},txt),ctrl);
  const pon=(k,re)=>e=>{t[k]=e.target.value;refrescar();if(re)pintarFicha()};
  const opciones=(xs,v)=>{return xs.map(([a,b])=>h('option',{value:a,selected:String(a)===String(v)},b))};
  const fallo=h('p',{class:'fallo',role:'alert',hidden:true});
  const cambiaTipo=e=>{const antes=unica(t);t.tipo=e.target.value;if(antes!==unica(t)){t.hechas={};t.subs.forEach(s=>s.hechas={})}
    if(t.tipo==='dias'&&!t.dias.length)t.dias=[diaSemana(d)];if(t.tipo==='mes')t.diaMes=fecha(d).getDate();if(t.tipo==='nada')t.ini=t.fin='';if(antes&&['dias','mes'].includes(t.tipo))t.desde=hoy();
    sel.d=proxima(t);refrescar();pintarFicha();$('#fTipo').focus()};
  const nuevaSub=h('input',{'aria-label':'Añadir subtarea',placeholder:'+ Añadir subtarea',onkeydown:e=>{if(e.key==='Enter')e.target.blur(),$('.subs+input').focus()},onchange:e=>{const x=e.target.value.trim();if(!x)return;t.subs.push({id:nuevoId(),txt:x,hechas:{}});refrescar();pintarFicha()}});
  poner(f,
    h('div',{class:'barra'},h('button',{class:'marca',role:'checkbox','aria-checked':String(hecha(t,d)),'aria-label':'Marcar como hecha',onclick:()=>{cambiarHecha(t,t,d);refrescar();pintarFicha()}},h('span',{class:'caja','aria-hidden':'true'},'✓')),
      h('span',{class:'cuando'},t.tipo==='nada'?'Sin fecha':bonita(d,{weekday:'long',day:'numeric',month:'short'})),h('button',{class:'cuad','aria-label':'Cerrar detalle',onclick:cerrar},icono('cerrar'))),
    campo('fTitulo','Tarea',h('input',{id:'fTitulo',class:'grande',maxlength:160,autocomplete:'off',value:t.titulo,oninput:e=>{const x=e.target.value.trim();if(x){t.titulo=x;refrescar()}},onblur:e=>e.target.value=t.titulo,onkeydown:e=>{if(e.key==='Enter')e.target.blur()}})),
    campo('fNota','Notas',h('textarea',{id:'fNota',placeholder:'Lo que tengas que tener en cuenta',value:t.nota,oninput:pon('nota')})),
    h('div',{class:'campo'},h('label',{},'Subtareas'),h('ul',{class:'subs'},t.subs.map(s=>h('li',{class:lista_(s,t,d)?'hecha':''},
      h('button',{class:'marca',role:'checkbox','aria-checked':String(lista_(s,t,d)),'aria-label':s.txt,onclick:()=>{cambiarHecha(s,t,d);refrescar();pintarFicha()}},h('span',{class:'caja','aria-hidden':'true'},'✓')),
      h('input',{'aria-label':'Subtarea',value:s.txt,onchange:e=>{const x=e.target.value.trim();if(x)s.txt=x;else t.subs=t.subs.filter(y=>y!==s);refrescar();pintarFicha()}}),
      h('button',{class:'cuad','aria-label':'Quitar '+s.txt,onclick:()=>{t.subs=t.subs.filter(y=>y!==s);refrescar();pintarFicha()}},icono('cerrar'))))),nuevaSub),
    campo('fTipo','Se repite',h('select',{id:'fTipo',onchange:cambiaTipo},opciones([['nada','Sin fecha'],['una','Solo una vez'],['dias','Cada semana'],...(t.tipo==='quincena'?[['quincena','Cada 2 semanas']]:[]),['mes','Cada mes'],['anio','Cada año']],t.tipo))),
    t.tipo==='dias'&&h('fieldset',{class:'campo'},h('legend',{},'Qué días'),h('div',{class:'dias'},['L','M','X','J','V','S','D'].map((l,i)=>h('button',{type:'button','aria-label':DIAS[i],'aria-pressed':String(t.dias.includes(i+1)),onclick:e=>{
      const q=t.dias.includes(i+1);if(q&&t.dias.length===1)return;t.dias=q?t.dias.filter(x=>x!==i+1):[...t.dias,i+1].sort();e.currentTarget.setAttribute('aria-pressed',String(!q));refrescar()}},l)))),
    ['una','quincena','anio'].includes(t.tipo)&&campo('fDesde',t.tipo==='una'?'Qué día':t.tipo==='anio'?'Primera vez (después, el mismo día cada año)':'Primer día',h('input',{id:'fDesde',type:'date',value:t.desde,onchange:e=>{if(!e.target.value)return e.target.value=t.desde;t.desde=e.target.value;sel.d=proxima(t);refrescar();pintarFicha()}})),
    t.tipo==='mes'&&campo('fMes','Qué día del mes (si no existe, el último)',h('input',{id:'fMes',type:'number',min:1,max:31,value:t.diaMes,onchange:e=>{t.diaMes=Math.min(31,Math.max(1,Math.round(+e.target.value)||1));sel.d=proxima(t);refrescar();pintarFicha()}})),
    t.tipo!=='nada'&&h('div',{class:'dos'},
      campo('fIni','Empieza',h('input',{id:'fIni',type:'time',value:t.ini,onchange:e=>{t.ini=e.target.value;if(!t.ini)t.fin='';else if(!t.fin||t.fin<=t.ini)t.fin=masHora(t.ini);$('#fFin').value=t.fin;fallo.hidden=true;refrescar()}})),
      campo('fFin','Termina',h('input',{id:'fFin',type:'time',value:t.fin,onchange:e=>{const x=e.target.value;if(x&&(!t.ini||x<=t.ini)){fallo.textContent=t.ini?'Tiene que terminar después de empezar.':'Pon antes a qué hora empieza.';fallo.hidden=false;e.target.value=t.fin;return}fallo.hidden=true;t.fin=x;refrescar()}}))),fallo,
    h('div',{class:'dos'},campo('fLista','Lista',h('select',{id:'fLista',onchange:pon('lista')},opciones([['','Bandeja'],...datos.listas.map(l=>[l.id,`${l.emoji} ${l.nombre}`])],t.lista))),
      campo('fPri','Prioridad',h('select',{id:'fPri',onchange:e=>{t.prioridad=+e.target.value;refrescar()}},opciones([[0,'Ninguna'],[1,'Baja'],[2,'Media'],[3,'Alta']],t.prioridad)))),
    h('button',{class:'borrar',onclick:()=>{t.borrada=true;sel=null;refrescar();pintarFicha();ofrecer('Tarea en la papelera',()=>{const x=datos.tareas.find(y=>y.id===t.id);if(x)x.borrada=false})}},'Borrar tarea'));
  f.scrollTop=y;
}
function editarLista(l){
  let color=l?.color||COLORES[0][1];
  const nom=h('input',{id:'lNombre',maxlength:40,required:true,value:l?.nombre||''}),emo=h('input',{id:'lEmoji',maxlength:8,value:l?.emoji||''});
  const bs=COLORES.map(([n,c])=>h('button',{type:'button','aria-label':n,'aria-pressed':String(c===color),style:`--c:${c}`,onclick:e=>{color=c;bs.forEach(b=>b.setAttribute('aria-pressed',String(b===e.currentTarget)))}}));
  dialogo.replaceChildren(h('form',{onsubmit:e=>{e.preventDefault();const n=nom.value.trim();if(!n)return nom.focus();const x={id:l?.id||nuevoId(),nombre:n,emoji:emo.value.trim(),color};if(l)Object.assign(l,x);else datos.listas.push(x);guardar();dialogo.close();ir('lista-'+x.id);pintar()}},
    h('h2',{id:'dTitulo'},l?'Editar lista':'Crear lista'),h('div',{class:'campo'},h('label',{for:'lNombre'},'Nombre'),nom),h('div',{class:'campo'},h('label',{for:'lEmoji'},'Emoji (si quieres)'),emo),
    h('fieldset',{class:'campo'},h('legend',{},'Color en el calendario'),h('div',{class:'colores'},bs)),
    h('div',{class:'pie'},l&&h('button',{type:'button',class:'borrar',onclick:()=>{const ids=datos.tareas.filter(t=>t.lista===l.id).map(t=>t.id);datos.listas=datos.listas.filter(x=>x.id!==l.id);datos.tareas.forEach(t=>{if(ids.includes(t.id))t.lista=''});guardar();dialogo.close();ir('bandeja');pintar();ofrecer('Lista borrada. Sus tareas están en la Bandeja',()=>{datos.listas.push(l);datos.tareas.forEach(t=>{if(ids.includes(t.id))t.lista=l.id})})}},'Borrar lista'),
      h('span',{style:'flex:1'}),h('button',{type:'button',style:'min-height:44px',onclick:()=>dialogo.close()},'Cancelar'),h('button',{class:'boton'},'Guardar'))));
  dialogo.showModal();nom.focus();
}
function editarJornada(){
  const l0=deTrabajo(),j0=l0?.jornada||{ini:'08:00',fin:'17:30',desIni:'14:00',desFin:'15:00',libres:[]};
  if(!datos.listas.length)return ofrecer('Crea antes una lista para el trabajo',()=>{});
  let libres=structuredClone(j0.libres);
  const campo=(id,txt,c)=>h('div',{class:'campo'},h('label',{for:id},txt),c),t=(id,v)=>h('input',{id,type:'time',value:v});
  const cual=h('select',{id:'jLista'},datos.listas.map(l=>h('option',{value:l.id,selected:l.id===(l0?.id||'trabajo')},`${l.emoji} ${l.nombre}`)));
  const a=t('jIni',j0.ini),b=t('jFin',j0.fin),c=t('jDi',j0.desIni),d=t('jDf',j0.desFin),fallo=h('p',{class:'fallo',role:'alert',hidden:true}),ul=h('ul',{class:'libres'});
  const tipo=h('select',{id:'jTipo'},h('option',{value:'festivo'},'Festivo'),h('option',{value:'vacaciones'},'Vacaciones')),nom=h('input',{id:'jNom',maxlength:40,placeholder:'Por ejemplo: fiesta del pueblo'}),de=h('input',{id:'jDe',type:'date'}),ha=h('input',{id:'jHa',type:'date'});
  const mal=(x,e)=>{fallo.textContent=x;fallo.hidden=false;e.focus();return false};
  const corta=x=>bonita(x,{day:'numeric',month:'short',year:'numeric'});
  const pinta=()=>poner(ul,libres.sort((x,y)=>x.desde.localeCompare(y.desde)).map(x=>h('li',{},h('span',{},x.nombre,h('small',{},x.desde===x.hasta?corta(x.desde):`${corta(x.desde)} – ${corta(x.hasta)}`)),h('button',{type:'button',class:'cuad','aria-label':'Quitar '+x.nombre,onclick:()=>{libres=libres.filter(y=>y!==x);pinta()}},icono('cerrar')))));
  const anadir=()=>{if(!de.value)return mal('Elige el día.',de);const hasta=ha.value||de.value;if(hasta<de.value)return mal('El último día va después del primero.',ha);
    libres.push({id:nuevoId(),tipo:tipo.value,nombre:nom.value.trim()||(tipo.value==='festivo'?'Festivo':'Vacaciones'),desde:de.value,hasta});nom.value=de.value=ha.value='';fallo.hidden=true;pinta();return true};
  pinta();
  dialogo.replaceChildren(h('form',{novalidate:true,onsubmit:e=>{e.preventDefault();
      if(de.value&&!anadir())return;
      if(!a.value||!b.value||b.value<=a.value)return mal('La salida tiene que ser después de la entrada.',b);
      if(!!c.value!==!!d.value||(c.value&&!(a.value<c.value&&c.value<d.value&&d.value<b.value)))return mal('El descanso tiene que quedar dentro del horario. Si no tienes, deja los dos huecos vacíos.',c);
      datos.listas.forEach(l=>{if(l.id===cual.value)l.jornada={ini:a.value,fin:b.value,desIni:c.value,desFin:d.value,libres};else delete l.jornada});
      guardar();dialogo.close();pintar()}},
    h('h2',{id:'dTitulo'},'Horario de trabajo'),
    h('div',{class:'dos'},campo('jIni','Entrada',a),campo('jFin','Salida',b),campo('jDi','Descanso desde',c),campo('jDf','Descanso hasta',d)),campo('jLista','Lista del trabajo',cual),
    h('h3',{},'Vacaciones y festivos de tu zona'),h('p',{class:'ayuda'},'Los festivos nacionales ya están puestos.'),ul,
    h('div',{class:'dos'},campo('jTipo','Tipo',tipo),campo('jNom','Nombre',nom),campo('jDe','Primer día',de),campo('jHa','Último día',ha)),
    h('button',{type:'button',class:'enlace',style:'min-height:44px',onclick:anadir},'Añadir días libres'),fallo,
    h('div',{class:'pie'},h('span',{style:'flex:1'}),h('button',{type:'button',style:'min-height:44px',onclick:()=>dialogo.close()},'Cancelar'),h('button',{class:'boton'},'Guardar'))));
  dialogo.showModal();
}
function monitor(d){
  const m=sumar(d,1),ts=delDia(d).filter(t=>toca(t,d)),tm=delDia(m),n=ts.filter(t=>!hecha(t,d)).length;
  // Pendiente: atrasadas y sin fecha. Lo que se tacha hoy se queda, tachado, hasta mañana.
  const pend=[...delDia(d).filter(t=>!toca(t,d)),...vivas().filter(t=>t.tipo==='nada'&&(!hecha(t,d)||t.hechas[d]))],np=pend.filter(t=>!hecha(t,d)).length;
  const panel=(cl,tit,der,cont)=>h('section',{class:'panel '+cl},h('div',{class:'cabp'},h('h2',{},tit),h('span',{},der)),cont);
  return h('main',{class:'monitor'},h('header',{},h('h1',{},bonita(d)),h('span',{id:'estadoMon'},estado==='bien'?'':estadoTxt()),h('div',{class:'reloj',id:'reloj'},hora())),
    panel('dehoy','Hoy',!ts.length?'':n===0?'Todo hecho':n===1?'Queda 1 tarea':`Quedan ${n} tareas`,ts.length?h('ul',{},ts.map(t=>fila(t,d,{mon:true}))):h('p',{class:'nada'},'Hoy no toca nada. Día libre.')),
    panel('luego','Mañana',bonita(m,{weekday:'long',day:'numeric'}),tm.length?h('ul',{},tm.map(t=>h('li',{style:colorDe(t)&&`--c:${colorDe(t)}`},h('span',{},conEmoji(t)),h('span',{class:'cuando'},t.ini)))):h('p',{class:'nada'},'Nada apuntado.')),
    panel('pend','Pendiente',np?String(np):'',pend.length?h('ul',{},pend.map(t=>fila(t,d,{mon:true}))):h('p',{class:'nada'},'Nada pendiente.')),
    h('div',{class:'controles'},document.documentElement.requestFullscreen&&h('button',{onclick:()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()},'Pantalla completa'),h('button',{onclick:()=>ir('hoy')},'Salir')));
}
// En el monitor nadie se desplaza: si un panel no cabe, encoge un poco la letra y, si aún sobra, quita primero lo hecho y luego el final.
function encajar(){
  if(movil())return;
  raiz.querySelectorAll('.panel').forEach(p=>{
    const sobra=()=>p.scrollHeight>p.clientHeight;let k=1,n=0;
    while(sobra()&&k>.72){k-=.04;p.style.setProperty('--k',k)}
    if(!sobra())return;
    const mas=h('p',{class:'nada'},'y más');p.append(mas);
    while(sobra()&&p.querySelectorAll('li').length>1){([...p.querySelectorAll('li.hecha')].at(-1)||[...p.querySelectorAll('li')].at(-1)).remove();n++}
    mas.textContent=`y ${n} más`;
  });
}
addEventListener('resize',()=>{if(vista()==='monitor')pintar()});
let relojAviso;
function ofrecer(txt,volver){clearTimeout(relojAviso);aviso.replaceChildren(h('span',{},txt),h('button',{onclick:()=>{volver();guardar();pintar();aviso.hidden=true}},'Deshacer'));aviso.hidden=false;relojAviso=setTimeout(()=>aviso.hidden=true,8000)}
function ponerTema(x){document.documentElement.dataset.tema=x;localStorage.setItem('mi-dia-tema',x)}
if(localStorage.getItem('mi-dia-tema')==='oscuro')document.documentElement.dataset.tema='oscuro';

addEventListener('hashchange',()=>{sel=null;busca='';calMueve=0;pintar()});
addEventListener('storage',e=>{if(e.key===CLAVE)return location.reload();if(e.key!==CAJA)return;caja=leerCaja();datos=caja.datos;pintar()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialogo.open){$('.app')?.classList.remove('menuabierto');if(sel)cerrar()}});
matchMedia('(max-width:760px)').addEventListener('change',()=>{calMueve=0;pintar()});
setInterval(()=>{if(hoy()!==diaPintado)pintar();const r=document.getElementById('reloj');if(r)r.textContent=hora();const a=$('.ahora');if(a){const x=new Date();a.style.top=(x.getHours()*60+x.getMinutes())*.8+'px'}},5000);

/* ---------- Mezcla a tres bandas: base, lo de aquí y lo de GitHub ---------- */
const esObj=x=>x&&typeof x==='object'&&!Array.isArray(x);
function igual(a,b){
  if(a===b)return true;
  if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((x,i)=>igual(x,b[i]));
  if(!esObj(a)||!esObj(b))return false;
  const k=Object.keys(a);return k.length===Object.keys(b).length&&k.every(x=>igual(a[x],b[x]));
}
const conId=x=>Array.isArray(x)&&x.every(y=>esObj(y)&&y.id);
function mezclar(b,l,r){ // si solo cambió un lado, gana ese; si cambiaron los dos, campo a campo, y en empate, lo de aquí
  if(igual(l,r)||igual(r,b))return l;
  if(igual(l,b))return r;
  if(l===undefined)return r;if(r===undefined)return l; // borrado en un lado y cambiado en el otro: se conserva
  if(conId(l)&&conId(r)){
    const de=(xs,id)=>(conId(xs)?xs:[]).find(x=>x.id===id);
    return[...new Set([...r,...l].map(x=>x.id))].map(id=>mezclar(de(b,id),de(l,id),de(r,id))).filter(x=>x!==undefined);
  }
  if(esObj(l)&&esObj(r)){const o={};for(const k of new Set([...Object.keys(r),...Object.keys(l)])){const v=mezclar(b?.[k],l[k],r[k]);if(v!==undefined)o[k]=v}return o}
  return l;
}

/* ---------- GitHub: un archivo datos.json en el repositorio privado ---------- */
const DUENO=location.hostname.endsWith('.github.io')?location.hostname.split('.')[0]:'prueba',ALMACEN='mi-dia-datos';
const API=`https://api.github.com/repos/${DUENO}/${ALMACEN}/contents/datos.json`;
let clave=localStorage.getItem(CLAVE)||'',estado='empezando',ultima='';
const aB64=t=>{let s='';for(const b of new TextEncoder().encode(t))s+=String.fromCharCode(b);return btoa(s)};
const deB64=t=>new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g,'')),c=>c.charCodeAt(0)));
class Fallo extends Error{constructor(tipo){super(tipo);this.tipo=tipo}}
async function pedir(cuerpo,llave=clave){
  let r;
  try{r=await fetch(API,{method:cuerpo?'PUT':'GET',cache:'no-store',signal:AbortSignal.timeout(20000),headers:{Authorization:'Bearer '+llave,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},body:cuerpo&&JSON.stringify(cuerpo)})}catch{throw new Fallo('sinred')}
  if(r.status===409||r.status===422)return null; // alguien guardó antes: se vuelve a leer y mezclar
  if(r.status===401)throw new Fallo('clave');
  if(r.status===429||(r.status===403&&(r.headers.get('x-ratelimit-remaining')==='0'||r.headers.get('retry-after'))))throw new Fallo('sinred');
  if(r.status===403||r.status===404)throw new Fallo('permiso');
  if(!r.ok)throw new Fallo('sinred');
  try{return await r.json()}catch{throw new Fallo('sinred')}
}
async function leer(llave){
  const j=await pedir(null,llave);
  try{const d=JSON.parse(deB64(j.content));if(!Array.isArray(d.tareas)||!Array.isArray(d.listas))throw 0;return{sha:j.sha,rev:d.rev||0,datos:plano(d)}}catch{throw new Fallo('archivo')}
}
const espera=ms=>new Promise(f=>setTimeout(f,ms));
let enCurso=false,otra=false,aplazado=false,reloj,tecla=0;
const programar=()=>{clearTimeout(reloj);reloj=setTimeout(sincronizar,2500)};
function ocupado(){ // no se repinta debajo de quien está escribiendo
  if(dialogo.open)return true;
  const e=document.activeElement;
  return!!e?.matches('input,textarea,select')&&Date.now()-tecla<60000&&(!!e.closest('.ficha')||!!e.value);
}
async function sincronizar(){
  clearTimeout(reloj);if(!clave)return;if(enCurso){otra=true;return}
  enCurso=true;aplazado=false;
  try{
    for(let i=0;i<5;i++){
      const g=await leer();
      if(g.rev<caja.rev&&i<4){await espera(1500);continue} // GitHub aún sirve una copia vieja
      const junto=mezclar(caja.base,plano(datos),g.datos);
      if(!igual(junto,plano(datos))){
        if(ocupado()){aplazado=true;break}
        datos=structuredClone(junto);caja={base:g.datos,rev:g.rev};anotar();repintar();
      }else{caja={base:g.datos,rev:g.rev};anotar()}
      if(igual(junto,g.datos))break;
      const p=await pedir({message:'Mi día: cambios',sha:g.sha,content:aB64(JSON.stringify({rev:g.rev+1,...junto},null,1))});
      if(!p){await espera(300+Math.random()*900);continue}
      caja={base:structuredClone(junto),rev:g.rev+1};anotar();break;
    }
    ponerEstado('bien');
    if(!aplazado&&!igual(plano(datos),caja.base))otra=true;
  }catch(e){if(!(e instanceof Fallo))console.error(e);ponerEstado(e.tipo||'sinred')}
  finally{enCurso=false;if(otra){otra=false;programar()}}
}
function repintar(){
  if(sel&&!ultimo())sel=null;
  const y=$('.centro')?.scrollTop,rap=document.activeElement?.closest('.rapida');pintar();
  if($('.centro'))$('.centro').scrollTop=y;if(rap)$('.rapida input')?.focus();
}
const TEXTOS={empezando:'Conectando…',sinred:'Sin conexión con GitHub. Lo que cambies se guarda aquí y se enviará después.',clave:'La clave ha caducado o ya no vale.',permiso:'La clave no tiene permiso para guardar en mi-dia-datos.',archivo:'El archivo datos.json de GitHub no se puede leer. Tus cambios siguen guardados aquí.'};
function estadoTxt(){return estado==='bien'?`Sincronizado a las ${ultima}`:TEXTOS[estado]}
function ponerEstado(x){
  const cambia=x!==estado;estado=x;if(x==='bien')ultima=hora();
  const e=document.getElementById('estado');if(e)e.textContent=estadoTxt();
  const m=document.getElementById('estadoMon');if(m)m.textContent=x==='bien'?'':estadoTxt();
  if(cambia&&!ocupado()&&vista()!=='monitor'&&clave)repintar();
}
const alarma=()=>['clave','permiso','archivo'].includes(estado)&&h('div',{class:'alarma',role:'alert'},h('span',{},estadoTxt()),estado!=='archivo'&&h('button',{class:'enlace',onclick:()=>{localStorage.removeItem(CLAVE);clave='';pintar()}},'Poner una clave nueva'));
function conectar(){
  const i=h('input',{id:'cClave',type:'password',autocomplete:'off',autocapitalize:'off',spellcheck:'false',placeholder:'github_pat_…'}),fallo=h('p',{class:'fallo',role:'alert',hidden:true}),b=h('button',{class:'boton'},'Conectar');
  return h('main',{class:'conectar'},h('h1',{},'Mi día'),h('p',{},'Pega aquí tu clave de GitHub para ver tus tareas en este dispositivo. Solo hace falta una vez.'),
    h('form',{onsubmit:async e=>{e.preventDefault();const k=i.value.trim();if(!k)return i.focus();b.disabled=true;b.textContent='Conectando…';fallo.hidden=true;
      try{await leer(k);clave=k;localStorage.setItem(CLAVE,k);estado='empezando';pintar();sincronizar()}
      catch(x){fallo.textContent={clave:'GitHub no reconoce esta clave. Cópiala otra vez entera.',permiso:'La clave no puede ver mi-dia-datos. Revisa que elegiste ese repositorio y el permiso Contents.',archivo:TEXTOS.archivo}[x.tipo]||'No hay conexión con GitHub. Inténtalo otra vez.';fallo.hidden=false;b.disabled=false;b.textContent='Conectar'}}},
      h('div',{class:'campo'},h('label',{for:'cClave'},'Clave de GitHub'),i),fallo,b),
    h('p',{class:'ayuda'},'La clave se queda en este dispositivo. No la pegues en ningún chat.'));
}
function desconectar(){
  const falta=!igual(plano(datos),caja.base);
  dialogo.replaceChildren(h('h2',{id:'dTitulo'},'¿Desconectar este dispositivo?'),
    h('p',{},falta?'Hay cambios que todavía no han llegado a GitHub y se perderían.':'Tus tareas siguen en GitHub. Aquí se borran la clave y la copia.'),
    h('div',{class:'pie'},h('span',{style:'flex:1'}),h('button',{style:'min-height:44px',onclick:()=>dialogo.close()},'Cancelar'),h('button',{class:'borrar',onclick:()=>{localStorage.removeItem(CLAVE);localStorage.removeItem(CAJA);location.reload()}},'Desconectar')));
  dialogo.showModal();
}
addEventListener('input',()=>tecla=Date.now(),true);
addEventListener('focusin',()=>tecla=Date.now());
const retomar=()=>{if(aplazado)setTimeout(()=>{if(!ocupado()){aplazado=false;sincronizar()}},300)};
addEventListener('focusout',retomar);dialogo.addEventListener('close',retomar);
addEventListener('online',sincronizar);
document.addEventListener('visibilitychange',()=>{aplazado=false;sincronizar()});
setInterval(()=>{if(!document.hidden){aplazado=false;sincronizar()}},60000);
pintar();sincronizar();
navigator.storage?.persist?.();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
