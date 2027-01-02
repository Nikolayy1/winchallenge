const $ = id => document.getElementById(id)
const app = $('app'), box = $('box')
const online = config.url && config.key
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const numbers = Array.from({length:24},(_,i)=>i+1)
const num = n=>String(n).padStart(2,'0')
const initial = {name:'Win Challenge',teams:['Team Orange','Team Blue'],tiles:numbers.map(id=>({id,status:'hidden'}))}
let session = online && JSON.parse(localStorage.getItem('wq-pages-session'))
let game = !online && JSON.parse(localStorage.getItem('localBoard'))
let side=0, editing=false, pending=false, draft
function modal(title,content,action,submit){
 box.innerHTML='<form><h2>'+esc(title)+'</h2>'+content+'<output></output>'+(action?'<button class="primary">'+action+'</button>':'')+'<button type="button" class="link">Close</button></form>'
 box.querySelector('.link').onclick=()=>box.close()
 box.querySelector('form').onsubmit=async e=>{
  e.preventDefault()
  if(pending)return
  pending=true
  try{await submit(Object.fromEntries(new FormData(e.target)));box.close();render()}
  catch(err){box.querySelector('output').textContent=err.message}
  finally{pending=false}
 }
 box.showModal()
}
$('rules').onclick=()=>modal('How to play','<p>Both teams pick from the same 24 tiles. Reveal one and play until you finish it. Your team can then pick another.</p><p>Mark a win to earn the points. Once all 24 are complete, the higher score wins. Equal scores mean a draw.</p><p>On one device, switch teams before making a move. Online, share the room code with your friends.</p>')
async function rpc(payload){
 if(!online)throw Error('Online rooms need Supabase. The host can follow the setup in the repository README.')
 const response=await fetch(config.url.replace(/\/$/,'')+'/rest/v1/rpc/wq_room',{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:JSON.stringify({payload,session_token:session?.token||''})})
 const data=await response.json()
 if(!response.ok)throw Error(data.message||'Could not connect.')
 return data
}
function lobby(create=false){
 const teams=create?draft.teams:['Team 1','Team 2']
 modal(create?'Create room':'Join room',(create?'':'<label>Room code<input name="code" required maxlength="8" pattern="[a-fA-F0-9]{8}" value="'+esc(new URLSearchParams(location.search).get('code')||'')+'"></label>')+
 '<label>Your name<input name="player" required maxlength="30"></label><label>Team<select name="team">'+teams.map((t,i)=>'<option value="'+i+'">'+esc(t)+'</option>').join('')+'</select></label>',create?'Create room':'Join',async fields=>{
 const data=await rpc({...create?draft:{},...fields,action:create?'create':'join'})
 game=data.game
 session={code:game.code,token:data.token}
 localStorage.setItem('wq-pages-session',JSON.stringify(session))
 history.replaceState(null,'',location.pathname)
 editing=false
 })
}
function render(){
 if(editing)return
 const g=game||initial
 const score=g.teams.map((_,i)=>g.tiles.reduce((sum,t)=>sum+(t.team===i&&t.status==='done'?t.points:0),0))
 const done=g.tiles.filter(t=>t.status==='done').length
 const current=g.me?.team??side
 const active=g.tiles.find(t=>t.team===current&&t.status==='active')
 const message=done===24?(score[0]===score[1]?'Draw':g.teams[Number(score[1]>score[0])]+' wins!'):!game?'Two teams. 24 hidden challenges. 80 points.':g.teams[current]+' · '+(active?'Finish #'+num(active.id)+' · '+active.game:'Pick a tile')
 app.innerHTML=`<div class="row hero"><div><h1>${esc(g.name)}</h1><p>${esc(message)}</p></div>
 <div class="row">${game?online?'<button id="copy">Copy invite · '+g.code+'</button>':'<button id="switch">Switch teams</button>':'<button id="join">Join room</button>'}
 <button class="primary" id="new">+ New challenge</button></div></div>
 <div class="scores">${g.teams.map((t,i)=>`<article class="${i?'b':'a'}"><b>${esc(t)}</b><div><strong>${score[i]}</strong> <small>pts</small></div></article>`).join('')}</div>
 <div class="row"><b>Board</b><small>${done} / 24 complete</small></div>
 <div class="grid">${g.tiles.map(t=>`<button class="tile ${t.team===0?'a':t.team===1?'b':''}">${num(t.id)}${t.status==='hidden'?'':'<small>'+ (t.status==='active'?'In play':'✓ +'+t.points)+' · '+(t.team+1)+'</small>'}</button>`).join('')}</div>
 <footer class="row">4 × 1 pt &nbsp; · &nbsp; 16 × 3 pts &nbsp; · &nbsp; 4 × 7 pts <span id="state">${online?'Online rooms':'Shared device'}</span>${game?'<button class="link" id="leave">Leave board</button>':''}</footer>`
 $('new').onclick=editor
 if($('join'))$('join').onclick=()=>lobby()
 if($('switch'))$('switch').onclick=()=>{side=1-side;render()}
 if($('copy'))$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+location.pathname+'?code='+g.code);$('copy').textContent='Copied'}catch{modal('Room code',g.code)}}
 if($('leave'))$('leave').onclick=()=>modal('Leave board?',online?'You can rejoin with the room code.':'This clears the saved game on this device.','Leave',()=>{session=game=null;localStorage.removeItem(online?'wq-pages-session':'localBoard')})
 document.querySelectorAll('.tile').forEach((el,i)=>el.onclick=()=>{
 if(!game)return editor()
 const t=g.tiles[i],hidden=t.status==='hidden'
 if(hidden&&active)return modal('Finish tile '+num(active.id),'<p>'+esc(active.description)+'</p>')
 const action=hidden?'reveal':t.team===current&&t.status==='active'?'complete':null
 modal(hidden?'Reveal tile '+num(t.id)+'?':t.game,hidden?'This commits '+esc(g.teams[current])+' to the challenge.':'<p>'+esc(t.description)+'</p><p>'+esc(g.teams[t.team])+' · '+t.points+' pts · '+t.status+'</p>',action==='reveal'?'Reveal':action?'Mark complete':'',async()=>{
 if(online)game=(await rpc({code:g.code,id:t.id,action})).game
 else{t.team=current;t.status=hidden?'active':'done';localStorage.setItem('localBoard',JSON.stringify(g))}
 })
 })
}
function editor(){
 editing=true
 app.innerHTML=`<form id="creator"><div class="row"><h1>New challenge</h1><button type="button" id="cancel">Cancel</button></div>
 <label>Challenge name<input required maxlength="80" name="name" value="Game night"></label>
 <div class="scores">${initial.teams.map((t,i)=>`<label>Team ${i+1}<input required maxlength="30" name="team${i}" value="${t}"></label>`).join('')}</div>
 <div class="row tools"><small id="counts"></small><button class="primary">Start ${online?'room':'on this device'}</button></div>
 ${numbers.map(n=>`<div class="fields">${num(n)}<input aria-label="Game ${n}" required maxlength="60" placeholder="Game" name="g${n}"><input aria-label="Challenge ${n}" required maxlength="1500" placeholder="What counts as a win?" name="r${n}"><select aria-label="Points ${n}" name="p${n}">${[1,3,7].map(p=>`<option value="${p}" ${p===(n<=4?1:n>20?7:3)?'selected':''}>${p} pt</option>`).join('')}</select></div>`).join('')}</form>`
 $('cancel').onclick=()=>{editing=false;render()}
 const form=$('creator')
 function count(){
 const counts=[1,3,7].map(p=>[...form.querySelectorAll('select')].filter(s=>+s.value===p).length)
 $('counts').textContent=counts.map((n,i)=>n+'/'+[4,16,4][i]+' × '+[1,3,7][i]+' pt').join('   ·   ')
 return counts.join()==='4,16,4'
 }
 form.onchange=count
 count()
 form.onsubmit=e=>{
 e.preventDefault()
 const f=Object.fromEntries(new FormData(form))
 if(Object.values(f).some(v=>!v.trim())||f.team0.trim().toLowerCase()===f.team1.trim().toLowerCase())return modal('Check the names','Fill all fields and choose different team names.')
 if(!count())return modal('Check points','Use four 1-point, sixteen 3-point and four 7-point tiles.')
 draft={name:f.name,teams:[f.team0,f.team1],tiles:numbers.map(id=>({id,game:f['g'+id],title:f['g'+id],description:f['r'+id],points:+f['p'+id],status:'hidden'}))}
 if(online)return lobby(true)
 modal('Shared device',game?'Starting replaces the saved board.':'Both teams play on this device. Use Switch teams to change sides.','Start',()=>{game=draft;side=0;editing=false;localStorage.setItem('localBoard',JSON.stringify(game));scrollTo(0,0)})
 }
}
async function refresh(){
 if(session&&!pending&&!editing&&!box.open){
 const before=game,old=session
 try{
 const result=await rpc({action:'read',code:session.code})
 if(old===session&&before===game&&!pending&&!box.open&&!editing&&JSON.stringify(game)!==JSON.stringify(result.game)){game=result.game;render()}
 if($('state'))$('state').textContent='Online rooms'
 }catch{if($('state'))$('state').textContent='Sync failed · retrying'}
 }
 setTimeout(refresh,3000)
}
render()
if(location.search.includes('code='))lobby()
refresh()

