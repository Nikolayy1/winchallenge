const $ = id => document.getElementById(id)
const app = $('app'), box = $('box')
const online = config.url && config.key
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const numbers = Array.from({length:24},(_,i)=>i+1)
const num = n=>String(n).padStart(2,'0')
const initial = {name:'Win Challenge',teams:['Team Orange','Team Blue'],tiles:numbers.map(id=>({id,status:'hidden'}))}
let session = online && JSON.parse(localStorage.getItem('wq-pages-session'))
let game = !online && !localStorage.getItem('boardPaused') && JSON.parse(localStorage.getItem('localBoard'))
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
$('rules').onclick=()=>modal('How to play','<p>Both teams pick from the same 24 tiles. Reveal one and play until you finish it. Your team can then pick another.</p><p>Skipping closes the tile for zero points. Mark a win to earn the points. Once all 24 are complete, the higher score wins. Equal scores mean a draw.</p><p>On one device, switch teams before making a move. Online, share the room code with your friends.</p>')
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
function exitBoard(){
 session=null
 game=null
 side=0
 history.replaceState(null,'',location.pathname)
 if(box.open)box.close()
 render()
}
$('leave').onclick=()=>modal('Leave challenge?',online
 ? 'You’ll sign out of this room in this browser. Your team keeps its progress. Rejoin with code <b>'+esc(session.code)+'</b>'
 : 'Your board will stay saved on this device. Timers keep running until a tile is completed or skipped.',
 'Leave challenge',async()=>{
  if(online){
   if(game?.canLeave)await rpc({action:'leave',code:session.code})
   localStorage.removeItem('wq-pages-session')
  }
  else localStorage.setItem('boardPaused','1')
  exitBoard()
 })
window.addEventListener('storage',event=>{
 if((online&&event.key==='wq-pages-session'&&!event.newValue)||
    (!online&&event.key==='boardPaused'&&event.newValue))exitBoard()
})
function roster(g,team){
 if(!g.members)return ''
 const players=g.members.filter(m=>m.team===team)
 if(!players.length)return '<small class="roster">No players yet</small>'
 const self=players.findIndex(m=>m.isMe)===-1
  ? players.findIndex(m=>g.me?.team===team&&m.name===g.me.name)
  : players.findIndex(m=>m.isMe)
 const names=players.map((m,i)=>esc(m.name)+(i===self?' <em>(you)</em>':''))
 return '<small class="roster">'+players.length+(players.length===1?' player':' players')+' · '+names.join(', ')+'</small>'
}
function render(){
 $('leave').hidden=editing||!(session||game)
 if(editing)return
 const g=game||initial
 const score=g.teams.map((_,i)=>g.tiles.reduce((sum,t)=>sum+(t.team===i&&t.status==='done'?t.points:0),0))
 const done=g.tiles.filter(t=>['done','skipped'].includes(t.status)).length
 const current=g.me?.team??side
 const active=g.tiles.find(t=>t.team===current&&t.status==='active')
 const message=done===24?(score[0]===score[1]?'Draw':g.teams[Number(score[1]>score[0])]+' wins!'):!game?'Two teams. 24 hidden challenges.':g.teams[current]+' · '+(active?'Finish #'+num(active.id)+' · '+active.game:'Pick a tile')
 app.innerHTML=`<div class="row hero"><div><h1>${esc(g.name)}</h1><p>${esc(message)}</p><small id="state"></small></div>
 <div class="row">${game?online?'<button id="copy">Copy invite · '+g.code+'</button>':'<button id="switch">Switch teams</button>':'<button id="join">Join room</button>'}
 <button class="primary" id="new">+ New challenge</button></div></div>
 <div class="scores">${g.teams.map((t,i)=>`<article class="${i?'b':'a'}"><div class="team"><b>${esc(t)}</b>${roster(g,i)}</div><div><strong>${score[i]}</strong> <small>pts</small></div></article>`).join('')}</div>
 <div class="row"><b>Board</b><small>${done} / 24 finished</small></div>
 <div class="grid">${g.tiles.map(t=>`<button class="tile ${t.team===0?'a':t.team===1?'b':''}">${t.game?'<small>'+num(t.id)+'</small><span>'+esc(t.game)+'</span>':num(t.id)}${t.status==='hidden'?'':'<small>'+ esc(g.teams[t.team])+' · '+(t.status==='active'?clock(t):t.status==='skipped'?'Skipped':'+'+t.points)+'</small>'}</button>`).join('')}</div>
 ${game?summary(g):""}`
 $('new').onclick=editor
 if($('join')&&!online&&localStorage.getItem('boardPaused')){
  $('join').textContent='Resume challenge'
  $('join').onclick=()=>{
   game=JSON.parse(localStorage.getItem('localBoard'))
   localStorage.removeItem('boardPaused')
   render()
  }
 }else if($('join'))$('join').onclick=()=>lobby()
 if($('switch'))$('switch').onclick=()=>{side=1-side;render()}
 if($('copy'))$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+location.pathname+'?code='+g.code);$('copy').textContent='Copied'}catch{modal('Room code',g.code)}}
 if(game)g.teams.forEach((name,i)=>{
 const t=g.tiles.find(t=>t.team===i&&t.status==='active')
 const button=$('skip'+i)
 button.disabled=!t||Boolean(online&&i!==current)
 if(!button.disabled)button.onclick=()=>modal('Skip '+t.game+'?',esc(name)+' will earn 0 points. This tile will close permanently.','Skip for 0 points',()=>move(g,t,'skip',i))
 })
 document.querySelectorAll('.tile').forEach((el,i)=>el.onclick=()=>{
 if(!game)return editor()
 const t=g.tiles[i],hidden=t.status==='hidden'
 if(hidden&&active)return modal('Finish tile '+num(active.id),'<p>'+esc(active.description||active.game)+'</p>')
 const action=hidden?'reveal':t.team===current&&t.status==='active'?'complete':null
 modal(hidden?'Reveal tile '+num(t.id)+'?':t.game,hidden?'This commits '+esc(g.teams[current])+' to the challenge.' : (t.description?'<p>'+esc(t.description)+'</p>':'')+'<p>'+esc(g.teams[t.team])+' · '+(t.status==='skipped'?0:t.points)+' pts · '+t.status+'</p>',action==='reveal'?'Reveal':action?'Mark complete':'',async()=>{
 await move(g,t,action,current)

 })
 })
}
async function move(g,t,action,team){
 if(online){game=(await rpc({code:g.code,id:t.id,action})).game;return}
 t.team=team
 if(action==='reveal'){t.status='active';t.startedAt=Date.now()}
 else{t.status=action==='skip'?'skipped':'done';t.endedAt=Date.now()}
 localStorage.setItem('localBoard',JSON.stringify(g))
}
function duration(start,end){
 const seconds=Math.max(0,Math.floor((end-start)/1000))
 return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(num).join(':')
}
function clock(t){
 if(!t.startedAt)return '—'
 if(t.endedAt)return duration(t.startedAt,t.endedAt)
 return '<time data-start="'+Number(t.startedAt)+'">'+duration(t.startedAt,Date.now())+'</time>'
}
setInterval(()=>{
 for(const el of document.querySelectorAll('time[data-start]'))el.textContent=duration(Number(el.dataset.start),Date.now())
},1000)
function summary(g){
 const rows=g.tiles.filter(t=>t.status!=='hidden').sort((a,b)=>a.startedAt-b.startedAt)
 return '<div class="skip">'+g.teams.map((name,i)=>'<button id="skip'+i+'">Skip · '+esc(name)+'</button>').join('')+
 '</div><div class="history"><table><caption>Challenge times</caption><thead><tr><th>Game</th><th>Team</th><th>Result</th><th>Time</th></tr></thead><tbody>'+
 (rows.map(t=>'<tr><td>'+num(t.id)+' · '+esc(t.game)+'</td><td>'+esc(g.teams[t.team])+'</td><td>'+
 (t.status==='done'?'Won · +'+t.points:t.status==='skipped'?'Skipped · 0':'In play')+'</td><td>'+clock(t)+'</td></tr>').join('')||'<tr><td colspan="4">Reveal a tile to start its timer.</td></tr>')+'</tbody></table></div>'
}
function editor(){
 editing=true
 $('leave').hidden=true
 app.innerHTML=`<form id="creator"><div class="row"><h1>New challenge</h1><button type="button" id="cancel">Cancel</button></div>
 <label>Challenge name<input required maxlength="80" name="name" value="Game night"></label>
 <div class="scores">${initial.teams.map((t,i)=>`<label>Team ${i+1}<input required maxlength="30" name="team${i}" value="${t}"></label>`).join('')}</div>
 <div class="row tools"><small id="counts"></small><button class="primary">Start ${online?'room':'on this device'}</button></div>
 ${numbers.map(n=>`<div class="fields">${num(n)}<input aria-label="Game ${n}" required maxlength="60" placeholder="Game" name="g${n}"><input aria-label="Challenge ${n}" maxlength="1500" placeholder="Description (optional)" name="r${n}"><div class="points"><input type="number" min="0" max="2147483647" step="1" required aria-label="Points ${n}" name="p${n}" value="${n<=4?1:n>20?7:3}"><small>pts</small></div></div>`).join('')}</form>`
 $('cancel').onclick=()=>{editing=false;render()}
 const form=$('creator')
 function updateTotal(){
  const fields=[...form.querySelectorAll('input[type=number]')]
  $('counts').textContent=fields.every(field=>field.validity.valid)
   ? fields.reduce((sum,field)=>sum+field.valueAsNumber,0)+' total points'
   : 'Enter whole points of 0 or more.'
 }
 form.oninput=updateTotal
 updateTotal()
 form.onsubmit=e=>{
 e.preventDefault()
 const f=Object.fromEntries(new FormData(form))
 if([f.name,f.team0,f.team1,...numbers.map(n=>f["g"+n])].some(v=>!v.trim())||f.team0.trim().toLowerCase()===f.team1.trim().toLowerCase())return modal('Check the names','Fill in all names and choose different team names.')
 draft={name:f.name,teams:[f.team0,f.team1],tiles:numbers.map(id=>({id,game:f['g'+id],title:f['g'+id],description:f['r'+id].trim(),points:+f['p'+id],status:'hidden'}))}
 if(online)return lobby(true)
 modal('Shared device',localStorage.getItem('localBoard')?'Starting replaces the saved board.':'Both teams play on this device. Use Switch teams to change sides.','Start',()=>{game=draft;side=0;editing=false;localStorage.setItem('localBoard',JSON.stringify(game));localStorage.removeItem('boardPaused');scrollTo(0,0)})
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

