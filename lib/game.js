export function check(value, message) { if (!value) throw new Error(message); }
export function text(value, max=120) { return typeof value === 'string' ? value.trim().slice(0,max) : ''; }
export function createGame(input, code) {
  check(Array.isArray(input.tiles) && input.tiles.length === 24, 'Exactly 24 challenges are required.');
  const tiles = input.tiles.map((t,i)=>({id:i+1,title:text(t.title),game:text(t.game,60),description:text(t.description,1500),points:Number(t.points),status:'hidden',team:null}));
  check(tiles.every(t=>t.title && t.game && t.description), 'Give every challenge a game, title, and completion rule.');
  check(tiles.filter(t=>t.points===1).length===4 && tiles.filter(t=>t.points===3).length===16 && tiles.filter(t=>t.points===7).length===4, 'Use four 1-point, sixteen 3-point, and four 7-point challenges.');
  const teams=[text(input.teams?.[0],30),text(input.teams?.[1],30)];
  check(teams.every(Boolean) && teams[0].toLowerCase()!==teams[1].toLowerCase(), 'Choose two different team names.');
  check(text(input.name,80), 'Give your challenge a name.');
  return {code,name:text(input.name,80),teams,tiles,members:[],createdAt:new Date().toISOString()};
}
export function joinGame(game, name, team, token) {
  check(text(name,30), 'Enter your name.'); check(team===0 || team===1,'Choose a team.');
  check(game.members.length<100,'This room is full.');
  game.members.push({name:text(name,30),team,token});
}
export function act(game, member, action, id) {
  check(member,'Join a team first.');
  const tile=game.tiles.find(t=>t.id===Number(id)); check(tile,'Tile not found.');
  if(action==='reveal') {
    check(!game.tiles.some(t=>t.team===member.team && t.status==='active'),'Finish your current challenge first.');
    check(tile.status==='hidden','This tile has already been claimed.');
    tile.status='active'; tile.team=member.team;
  } else if(action==='complete') {
    check(tile.status==='active' && tile.team===member.team,'Only your team can complete its active challenge.');
    tile.status='done';
  } else throw new Error('Unknown action.');
}
export function publicGame(game, token) {
  const me=game.members.find(m=>m.token===token);
  return {...game,members:game.members.map(({name,team})=>({name,team})),me:me?{name:me.name,team:me.team}:null,tiles:game.tiles.map(t=>t.status==='hidden'?{id:t.id,status:'hidden',team:null}:t)};
}
