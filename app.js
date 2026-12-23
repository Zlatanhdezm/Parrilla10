(() => {'use strict';
const $=s=>document.querySelector(s), points=[25,18,15,12,10,8,6,4,2,1];
const cfg=window.PARRILLA_CONFIG||{};
if(!cfg.supabaseUrl||cfg.supabaseUrl.includes('TU-PROYECTO')||!cfg.supabaseKey||cfg.supabaseKey.includes('TU_CLAVE')){$('#alert').textContent='Falta configurar config.js con la URL y la clave publicable de Supabase.';return;}
if(!window.supabase){$('#alert').textContent='No se cargó la biblioteca de Supabase. Comprueba tu conexión.';return;}
const db=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseKey);
let user=null,me=null,players=[],drivers=[],races=[],predictions=[],results=[];
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const message=t=>{$('#alert').textContent=t;};
const show=(sel,on)=>$(sel).classList.toggle('hidden',!on);
const name=id=>drivers.find(d=>String(d.id)===String(id))?.name||'Piloto desconocido';
const race=id=>races.find(r=>String(r.id)===String(id));
const before=r=>r&&Date.now()<new Date(r.starts_at).getTime();
const top10=a=>Array.isArray(a)&&a.length===10&&a.every(x=>Number.isSafeInteger(Number(x))&&drivers.some(d=>d.id===Number(x)))&&new Set(a.map(Number)).size===10;
function slotHtml(vals=[],disabled=false){return points.map((p,i)=>`<div class="slot"><b>${i+1}</b><select aria-label="Posición ${i+1}" ${disabled?'disabled':''}><option value="">Elige piloto</option>${drivers.map(d=>`<option value="${d.id}" ${Number(vals[i])===d.id?'selected':''}>${esc(d.name)}</option>`).join('')}</select><small>${p} pt</small></div>`).join('');}
function collect(sel){return [...$(sel).querySelectorAll('select')].map(s=>Number(s.value));}
function optRaces(sel){let v=$(sel).value;$(sel).innerHTML=races.map(r=>`<option value="${r.id}">${esc(r.name)}</option>`).join('');if(races.some(r=>String(r.id)===v))$(sel).value=v;}
async function query(fn){const {data,error}=await fn;if(error)throw error;return data||[];}
async function reload(){try{
 me=(await query(db.from('players').select('*').eq('id',user.id).limit(1)))[0]||null;
 const approved=!!me?.approved;show('#login',false);show('#waiting',!approved);show('#app',approved);show('#logout',true);if(!approved)return;
 [players,drivers,races,predictions,results]=await Promise.all([
 query(db.from('players').select('id,name,approved').eq('approved',true)),query(db.from('drivers').select('*').order('name')),
 query(db.from('races').select('*').order('starts_at')),
 query(db.from('predictions').select('*')),
 query(db.from('results').select('*'))]);
 for(const s of ['#raceP','#raceD','#raceA'])optRaces(s);
 show('#adminTab',!!me.admin);if(!me.admin&& !$('#admin').classList.contains('hidden'))setTab('pronostico');
 renderPick();renderStandings();renderDetails();if(me.admin)await renderAdmin();
 }catch(e){message('Error cargando datos: '+e.message);}}
function renderPick(){const r=race($('#raceP').value),locked=!before(r);const mine=predictions.find(p=>p.race_id===r?.id&&p.player_id===user.id);$('#picker').innerHTML=slotHtml(mine?.top10||[],locked);$('#saveP').disabled=locked||drivers.length<10;$('#deadline').textContent=r?(locked?'Pronósticos cerrados desde el inicio de la carrera.':'Cambios permitidos hasta: '+new Date(r.starts_at).toLocaleString('es-ES',{dateStyle:'full',timeStyle:'short'})):'El organizador aún no ha añadido carreras.';}
function scoresFor(p,r){const a=predictions.find(x=>x.player_id===p.id&&x.race_id===r.id)?.top10;const b=results.find(x=>x.race_id===r.id)?.top10;return a&&b?points.reduce((v,pt,i)=>v+(Number(a[i])===Number(b[i])?pt:0),0):0;}
function renderStandings(){const ranking=players.map(p=>({...p,score:races.reduce((v,r)=>v+scoresFor(p,r),0)})).sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));$('#standings').innerHTML=ranking.length?`<div class="scroll"><table><thead><tr><th>Pos.</th><th>Amigo</th><th>Puntos</th></tr></thead><tbody>${ranking.map((p,i)=>`<tr><td>${i+1}</td><td>${esc(p.name)}</td><td><strong>${p.score}</strong></td></tr>`).join('')}</tbody></table></div>`:'Aún no hay participantes aprobados.';}
function renderDetails(){const r=race($('#raceD').value);if(!r){$('#details').textContent='Aún no hay carreras.';return;}if(before(r)){$('#details').innerHTML='<p class="muted">Los pronósticos de tus rivales estarán disponibles al comenzar la carrera.</p>';return;}
const result=results.find(x=>x.race_id===r.id)?.top10;const blocks=players.map(p=>{const pred=predictions.find(x=>x.player_id===p.id&&x.race_id===r.id)?.top10;return `<div class="panel"><h3>${esc(p.name)} · ${scoresFor(p,r)} puntos</h3>${pred?`<ol>${pred.map((id,i)=>`<li>${esc(name(id))} ${result&&Number(id)===Number(result[i])?'✓':''}</li>`).join('')}</ol>`:'<p>Sin pronóstico.</p>'}</div>`}).join('');$('#details').innerHTML=(result?`<h3>Resultado oficial registrado</h3><ol>${result.map(id=>`<li>${esc(name(id))}</li>`).join('')}</ol>`:'<p>Aún no hay resultado oficial registrado.</p>')+blocks;}
async function renderAdmin(){const all=await query(db.from('players').select('id,name,approved').order('name'));
$('#pending').innerHTML=all.filter(p=>!p.approved).map(p=>`<div class="row"><span>${esc(p.name)} (${esc(p.id.slice(0,8))})</span><button data-approve="${p.id}">Aprobar</button></div>`).join('')||'<p class="muted">No hay solicitudes pendientes.</p>';
$('#allDrivers').innerHTML='<p class="muted">'+drivers.map(d=>esc(d.name)).join(' · ')+'</p>';renderResultPicker();}
function renderResultPicker(){const r=race($('#raceA').value),current=results.find(x=>x.race_id===r?.id);$('#resultPicker').innerHTML=slotHtml(current?.top10||[],!r||before(r));$('#saveR').disabled=!r||before(r)||drivers.length<10;}
function setTab(tab){document.querySelectorAll('.tab').forEach(s=>s.classList.toggle('hidden',s.id!==tab));document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));if(tab==='tabla')renderStandings();if(tab==='carrera')renderDetails();if(tab==='pronostico')renderPick();}
$('nav').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)setTab(b.dataset.tab);});
$('#loginForm').addEventListener('submit',async e=>{e.preventDefault();try{const {error}=await db.auth.signInWithOtp({email:$('#email').value.trim(),options:{emailRedirectTo:location.origin+location.pathname}});if(error)throw error;message('Te hemos enviado un enlace de acceso a tu correo.');}catch(err){message(err.message);}});
$('#logout').addEventListener('click',async()=>{await db.auth.signOut();location.reload();});
$('#raceP').addEventListener('change',renderPick);$('#raceD').addEventListener('change',renderDetails);$('#raceA').addEventListener('change',renderResultPicker);
$('#saveP').addEventListener('click',async()=>{const r=race($('#raceP').value),a=collect('#picker');if(!before(r))return message('La carrera ya ha comenzado.');if(!top10(a))return message('Debes elegir 10 pilotos diferentes.');try{await query(db.from('predictions').upsert({race_id:r.id,player_id:user.id,top10:a},{onConflict:'race_id,player_id'}).select());message('Pronóstico guardado.');await reload();}catch(e){message('No se ha guardado: '+e.message);}});
$('#pending').addEventListener('click',async e=>{const b=e.target.closest('[data-approve]');if(!b)return;try{await query(db.from('players').update({approved:true}).eq('id',b.dataset.approve).select());message('Participante aprobado.');await reload();}catch(err){message(err.message);}});
$('#driverForm').addEventListener('submit',async e=>{e.preventDefault();try{await query(db.from('drivers').insert({name:$('#driverName').value.trim()}).select());$('#driverName').value='';message('Piloto añadido.');await reload();}catch(err){message(err.message);}});
$('#raceForm').addEventListener('submit',async e=>{e.preventDefault();let dt=new Date($('#raceTime').value);if(!Number.isFinite(dt.getTime()))return message('Introduce una fecha válida.');try{await query(db.from('races').insert({name:$('#raceName').value.trim(),starts_at:dt.toISOString()}).select());$('#raceName').value='';$('#raceTime').value='';message('GP añadido.');await reload();}catch(err){message(err.message);}});
$('#saveR').addEventListener('click',async()=>{let r=race($('#raceA').value),a=collect('#resultPicker');if(!r||before(r))return message('Solo se puede publicar después del inicio.');if(!top10(a))return message('Introduce 10 pilotos diferentes.');try{await query(db.from('results').upsert({race_id:r.id,top10:a},{onConflict:'race_id'}).select());message('Resultado registrado y clasificación actualizada.');await reload();}catch(err){message(err.message);}});
async function boot(){try{let {data:{user:u},error}=await db.auth.getUser();if(error)throw error;if(!u){show('#login',true);return;}user=u;await reload();}catch(e){message(e.message);show('#login',true);}}
db.auth.onAuthStateChange((_event,session)=>{if(session?.user?.id!==user?.id){user=session?.user||null;if(user)void reload();else{show('#app',false);show('#waiting',false);show('#login',true);show('#logout',false);}}});
setInterval(()=>{if(!user||!me?.approved)return;const r=race($('#raceP').value);if(r&&!before(r)&&!$('#saveP').disabled){void reload();}},15000);
boot();
})();
