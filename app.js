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
  if(pending||!action)return
  pending=true
  try{await submit(Object.fromEntries(new FormData(e.target)));box.close();render()}
  catch(err){box.querySelector('output').textContent=err.message}
  finally{pending=false}
 }
 box.showModal()
}
$('rules').onclick=()=>modal('How to play','<p>Both teams pick from the same 24 tiles. Reveal one and play until you finish it. Your team can then pick another.</p><p>Skipped tiles stay open to either team for a fresh attempt. Each skip earns zero. Team matches pause regular timers until you pick the winner. Undo the latest result before the next move. Mark a win to earn the points. Once both boards are complete, the higher score wins. Equal scores mean a draw.</p><p>On one device, switch teams before making a move. Online, share the room code with your friends.</p>')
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
 const done=g.tiles.filter(t=>t.status==='done').length
 const current=g.me?.team??side
 const active=g.tiles.find(t=>t.team===current&&t.status==='active')
 const message=match(g)?'Team match · '+match(g).game+' · Regular play paused':done===g.tiles.length?(score[0]===score[1]?'Draw':g.teams[Number(score[1]>score[0])]+' wins!'):!game?'Two teams. 24 hidden challenges.':g.teams[current]+' · '+(active?'Finish #'+num(active.id)+' · '+active.game:'Pick a tile')
 app.innerHTML=`<div class="row hero"><div><h1>${esc(g.name)}</h1><p>${esc(message)}</p><small id="state"></small></div>
 <div class="row">${game?online?'<button id="copy">Copy invite · '+g.code+'</button>':'<button id="switch">Switch teams</button>':'<button id="join">Join room</button>'}
 <button class="primary" id="new">+ New challenge</button></div></div>
 <div class="scores">${g.teams.map((t,i)=>`<article class="${i?'b':'a'}"><div class="team"><b>${esc(t)}</b>${roster(g,i)}</div><div><strong>${score[i]}</strong> <small>pts</small></div></article>`).join('')}</div>
 ${board(g,g.tiles.slice(0,24),'Board')}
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
 button.disabled=!!match(g)||!t||Boolean(online&&i!==current)
 if(!button.disabled)button.onclick=()=>modal('Skip '+t.game+'?',esc(name)+' will earn 0 points. Either team can retry this tile.','Skip for 0 points',()=>move(g,t,'skip',i))
 })
 if($('undo'))$('undo').onclick=()=>modal('Restore this attempt?','The tile will reopen with its original timer. Any points awarded will be removed.','Undo',()=>move(g,g.tiles[g.undoId-1],'undo',current))
 document.querySelectorAll('.tile').forEach((el,i)=>el.onclick=()=>game?openTile(g,g.tiles[i],current,active):editor())
}
const label=t=>t.id>24?'T'+num(t.id-24):num(t.id)
const match=g=>g.tiles.find(t=>t.id>24&&t.status==='active')
function tile(g,t){
 if(t.status==='hidden')return '<button class="tile">'+label(t)+'</button>'
 const neutral=t.status==='skipped'||t.team==null
 const team=t.team==null?'Both teams':esc(g.teams[t.team])
 const result=t.status==='active'?clock(t):t.status==='skipped'?'Skipped':'+'+t.points
 return '<button class="tile '+(neutral?'neutral':t.team?'b':'a')+'"><small>'+label(t)+'</small><span>'+esc(t.game)+'</span><small>'+team+' · '+result+'</small></button>'
}
function board(g,tiles,title){
 return '<div class="row"><b>'+title+'</b><small>'+tiles.filter(t=>t.status==='done').length+' / '+tiles.length+' finished</small></div><div class="grid">'+tiles.map(t=>tile(g,t)).join('')+'</div>'
}
function openTile(g,t,current,active){
 const duel=match(g),shared=t.id>24
 const details='<p>'+esc(t.description||'')+'</p><p>'+t.points+' pts</p>'
 if(duel&&duel!==t)return modal('Regular play paused','Finish '+esc(duel.game)+' on the team board first.')
 if(t.status==='done')return modal(t.game,details+'<p>Won by '+esc(g.teams[t.team])+'</p>')
 if(t.status==='active'){
  if(shared)return modal(t.game,details+'<label>Winner<select name="winner" required><option value="">Select a team</option>'+g.teams.map((n,i)=>'<option value="'+i+'">'+esc(n)+'</option>').join('')+'</select></label>','Confirm winner',f=>move(g,t,'complete',current,+f.winner))
  return modal(t.game,details+'<p>'+esc(g.teams[t.team])+' · '+clock(t)+'</p>',t.team===current?'Mark complete':null,()=>move(g,t,'complete',current))
 }
 if(!shared&&active)return modal('Finish or skip '+active.game+' first',t.status==='skipped'?details:'You can play one regular challenge at a time.')
 const retry=t.status==='skipped'
 modal(retry?t.game:'Reveal '+label(t)+'?',shared?'Both teams will compete. Regular timers will pause.':(retry?details:'')+'<p>'+esc(g.teams[current])+' will start this challenge.</p>',retry?'Try again':'Reveal',()=>move(g,t,'reveal',current))
}
async function move(g,t,action,team,winner){
 if(online){
  game=(await rpc({action,id:t.id,code:g.code,revision:g.revision||0,winner})).game
 }else{
  const next=structuredClone(g)
  const target=next.tiles[t.id-1],now=Date.now()
  if(action==='undo'){
   next.tiles=g.backup
   delete next.undoId
   delete next.backup
  }else if(action==='reveal'){
   delete next.undoId
   delete next.backup
   if(t.status==='skipped'){
    const {attempts=[],...previous}=t
    target.attempts=[...attempts,previous]
   }
   Object.assign(target,{team:t.id>24?null:team,status:'active',startedAt:now,paused:0,endedAt:null})
  }else{
   next.backup=g.tiles
   next.undoId=t.id
   if(t.id>24){
    if(![0,1].includes(winner))throw Error('Choose a winner.')
    target.team=winner
    for(const v of next.tiles.slice(0,24))if(v.status==='active')v.paused=(v.paused||0)+now-t.startedAt
   }
   target.status=action==='skip'?'skipped':'done'
   target.endedAt=now
  }
  localStorage.setItem('localBoard',JSON.stringify(next))
  game=next
 }
 if(action==='reveal')setTimeout(()=>{if(game&&!box.open)openTile(game,game.tiles[t.id-1],team)},0)
}
function duration(start,end){
 const seconds=Math.max(0,Math.floor((end-start)/1000))
 return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(num).join(':')
}
function clock(t){
 if(!t.startedAt)return '—'
 const start=t.startedAt+(t.paused||0)
 if(t.endedAt)return duration(start,t.endedAt)
 const duel=match(game)
 if(t.id<=24&&duel)return duration(start,duel.startedAt)+' · Paused'
 return '<time data-start="'+start+'">'+duration(start,Date.now())+'</time>'
}
setInterval(()=>{
 for(const el of document.querySelectorAll('time[data-start]'))el.textContent=duration(Number(el.dataset.start),Date.now())
},1000)
function summary(g){
 const rows=g.tiles.flatMap(t=>t.status==='hidden'?[]:[...(t.attempts||[]),t]).sort((a,b)=>a.startedAt-b.startedAt)
 const last=g.tiles[g.undoId-1]
 const canUndo=last&&(!online||last.id>24||last.team===g.me.team)
 return '<div class="skip">'+g.teams.map((name,i)=>'<button id="skip'+i+'">Skip · '+esc(name)+'</button>').join('')+'</div>'+
 (g.tiles.length>24?'<section>'+board(g,g.tiles.slice(24),'Team challenges')+'</section>':'')+
 (canUndo?'<button id="undo">Undo '+(last.status==='done'?'result':'skip')+' · '+label(last)+' '+esc(last.game)+'</button>':'')+
 '<div class="history"><table><caption>Challenge times</caption><thead><tr><th>Game</th><th>Team</th><th>Result</th><th>Time</th></tr></thead><tbody>'+
 (rows.map(t=>'<tr><td>'+label(t)+' · '+esc(t.game)+'</td><td>'+(t.team==null?'Both teams':esc(g.teams[t.team]))+'</td><td>'+
 (t.status==='done'?'Won · +'+t.points:t.status==='skipped'?'Skipped · 0':'In play')+'</td><td>'+clock(t)+'</td></tr>').join('')||'<tr><td colspan="4">Reveal a tile to start its timer.</td></tr>')+'</tbody></table></div>'
}
function parseList(text,json){
 text=text.replace(/^\uFEFF/,'').trim()
 let rows
 if(json)rows=JSON.parse(text)
 else{
  const sep=text.split(/\r?\n/)[0].includes(';')?';':','
  const lines=[]
  let row=[],value='',quoted=false
  for(let i=0;i<text.length;i++){
   const c=text[i]
   if(c==='"'){
    if(quoted&&text[i+1]==='"'){value+='"';i++}
    else quoted=!quoted
   }else if(!quoted&&c===sep){row.push(value);value=''}
   else if(!quoted&&c==='\n'){lines.push([...row,value]);row=[];value=''}
   else if(c!=='\r')value+=c
  }
  if(quoted)throw Error('Unclosed quote in CSV.')
  lines.push([...row,value])
  const headers=lines.shift()
  rows=lines.filter(r=>r.some(v=>v.trim())).map(r=>{
   if(r.length!==headers.length)throw Error('Check CSV columns. Quote values containing commas.')
   return Object.fromEntries(headers.map((h,i)=>[h,r[i]]))
  })
 }
 if(!Array.isArray(rows)||!rows.length||rows.length>36)throw Error('Use 1–36 rows with Name, Description (optional), Points.')
 return rows.map((r,i)=>{
  const fields=Object.fromEntries(Object.entries(r||{}).map(([k,v])=>[k.trim().toLowerCase(),v]))
  const {name,description='',points}=fields
  if(typeof name!=='string'||!name.trim()||name.trim().length>60||typeof (description??'')!=='string'||description?.length>1500||!['string','number'].includes(typeof points)||!/^\d+$/.test(String(points).trim())||+points>2147483647)throw Error('Check row '+(i+1)+'. Use a name up to 60 characters, optional description up to 1500 characters and whole points.')
  return [name.trim(),(description||'').replace(/[\r\n]+/g,' '),+points]
 })
}
function arrangeTiles(tiles){
 const ranked=shuffle(tiles.slice(0,24)).sort((a,b)=>a.points-b.points)
 return [ranked.slice(0,8),ranked.slice(8,20),ranked.slice(20),tiles.slice(24)]
  .flatMap(shuffle).map((t,i)=>({...t,id:i+1}))
}
function shuffle(list){
 for(let i=list.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1))
  ;[list[i],list[j]]=[list[j],list[i]]
 }
 return list
}
function importControls(form,updateTotal){
 const size=$('size')
 function resize(){
  for(const row of $('extras').children){
   row.hidden=+row.dataset.index>+size.value
   for(const input of row.querySelectorAll('input'))input.disabled=row.hidden
  }
  updateTotal()
 }
 size.onchange=resize
 resize()
 for(const id of ['regularFile','teamFile'])$(id).onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  try{
   const list=parseList(await file.text(),/\.json$/i.test(file.name))
   const team=id==='teamFile'
   if(team&&list.length>12)throw Error('Use at most 12 team challenges.')
   if(team||list.length>=24)size.value=team?list.length:list.length-24
   resize()
   list.forEach((values,i)=>values.forEach((v,j)=>form.elements[['g','r','p'][j]+(i+1+(team?24:0))].value=v))
   updateTotal()
   $('notice').textContent=list.length+' rows loaded. Review before starting.'
  }catch(err){$('notice').textContent=err.message}
  e.target.value=''
 }
}
function editor(){
 const field=n=>`<div class="fields" data-index="${n-24}">${label({id:n})}<input aria-label="Game ${n}" required maxlength="60" placeholder="Game" name="g${n}"><input aria-label="Challenge ${n}" maxlength="1500" placeholder="Description (optional)" name="r${n}"><div class="points"><input type="number" min="0" max="2147483647" step="1" required aria-label="Points ${n}" name="p${n}" value="${n<=4?1:n>20&&n<=24?7:3}"><small>pts</small></div></div>`
 editing=true
 $('leave').hidden=true
 app.innerHTML=`<form id="creator"><div class="row"><h1>New challenge</h1><button type="button" id="cancel">Cancel</button></div>
 <label>Challenge name<input required maxlength="80" name="name" value="Game night"></label>
 <div class="scores">${initial.teams.map((t,i)=>`<label>Team ${i+1}<input required maxlength="30" name="team${i}" value="${t}"></label>`).join('')}</div>
 <div class="row tools"><small id="counts"></small><button class="primary">Start ${online?'room':'on this device'}</button></div>
 <p>Import CSV or JSON with Name, optional Description and Points. Rows after 24 become team challenges. Download a template in <a href="./example.csv" download>CSV</a> or <a href="./example.json" download>JSON</a>.</p>
 <p>Tiles 1–8 get the lowest scores, 9–20 the middle scores and 21–24 the highest. Each group shuffles separately. Team challenges shuffle together.</p>
 <label>Import challenges<input id="regularFile" type="file" accept=".csv,.json"></label><output id="notice"></output>
 ${numbers.map(field).join('')}
 <section><h2>Team challenges</h2><label>Number of matches<select id="size">${Array.from({length:13},(_,i)=>'<option '+(i===4?'selected':'')+'>'+i+'</option>').join('')}</select></label>
 <label>Import team challenges<input id="teamFile" type="file" accept=".csv,.json"></label>
 <div id="extras">${numbers.slice(0,12).map(n=>field(n+24)).join('')}</div></section></form>`
 $('cancel').onclick=()=>{editing=false;render()}
 const form=$('creator')
 function updateTotal(){
  const fields=[...form.querySelectorAll('input[type=number]:enabled')]
  $('counts').textContent=fields.every(field=>field.validity.valid)
   ? fields.reduce((sum,field)=>sum+field.valueAsNumber,0)+' total points'
   : 'Enter whole points of 0 or more.'
 }
 importControls(form,updateTotal)
 form.oninput=updateTotal
 updateTotal()
 form.onsubmit=e=>{
 e.preventDefault()
 const f=Object.fromEntries(new FormData(form))
 const ids=Array.from({length:24+Number($('size').value)},(_,i)=>i+1)
 if([f.name,f.team0,f.team1,...ids.map(n=>f["g"+n])].some(v=>!v.trim())||f.team0.trim().toLowerCase()===f.team1.trim().toLowerCase())return modal('Check the names','Fill in all names and choose different team names.')
 draft={name:f.name,teams:[f.team0,f.team1],tiles:ids.map(id=>({id,game:f['g'+id],title:f['g'+id],description:f['r'+id].trim(),points:+f['p'+id],status:'hidden'}))}
 draft.tiles=arrangeTiles(draft.tiles)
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

