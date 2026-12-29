import { neon } from '@neondatabase/serverless';
import { randomBytes, createHash } from 'node:crypto';
import { createGame, joinGame, act, publicGame, check } from '../lib/game.js';
const hash = t => createHash('sha256').update(t || '').digest('hex');
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(!['GET','POST'].includes(req.method)) return res.status(405).json({error:'Method not allowed.'});
  if(!process.env.DATABASE_URL) return res.status(503).json({error:'Multiplayer needs a database. Connect Neon in Vercel and set DATABASE_URL. You can try the local demo now.'});
  const sql=neon(process.env.DATABASE_URL);
  try {
    await sql`CREATE TABLE IF NOT EXISTS winquest_rooms (code text PRIMARY KEY, data jsonb NOT NULL, version integer NOT NULL DEFAULT 0)`;
    const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
    const token=req.headers.authorization?.replace(/^Bearer /,'')||'';
    const digest=hash(token);
    if(req.method==='POST' && body.action==='create') {
      const session=randomBytes(32).toString('hex');
      for(let attempt=0;attempt<5;attempt++) {
        const code=randomBytes(4).toString('hex').toUpperCase();
        const game=createGame(body,code); joinGame(game,body.player,Number(body.team),hash(session));
        const rows=await sql`INSERT INTO winquest_rooms (code,data) VALUES (${code},${JSON.stringify(game)}::jsonb) ON CONFLICT DO NOTHING RETURNING code`;
        if(rows.length) return res.json({game:publicGame(game,hash(session)),token:session});
      }
      throw new Error('Could not generate a room code. Try again.');
    }
    const code=String(req.query.code||body.code||'').toUpperCase();
    check(/^[A-F0-9]{8}$/.test(code),'Enter an 8-character room code.');
    for(let attempt=0;attempt<6;attempt++) {
      const [row]=await sql`SELECT data,version FROM winquest_rooms WHERE code=${code}`;
      check(row,'Room not found. Check your code.');
      const game=row.data;
      if(req.method==='GET') { check(game.members.some(m=>m.token===digest),'Join this room first.'); return res.json({game:publicGame(game,digest)}); }
      let session;
      if(body.action==='join') { session=randomBytes(32).toString('hex'); joinGame(game,body.player,Number(body.team),hash(session)); }
      else act(game,game.members.find(m=>m.token===digest),body.action,body.id);
      const updated=await sql`UPDATE winquest_rooms SET data=${JSON.stringify(game)}::jsonb,version=version+1 WHERE code=${code} AND version=${row.version} RETURNING code`;
      if(updated.length) return res.json({game:publicGame(game,session?hash(session):digest),...(session?{token:session}:{})});
    }
    return res.status(409).json({error:'Another team just made a move. Try again.'});
  } catch(error) {
    const expected=/required|challenge|team|name|room|Room|code|tile|Tile|Choose|Enter|Give|Use |Finish|Only|Join|Unknown|full|claimed/.test(error.message);
    if(!expected) console.error('Room API failed:',error.name);
    return res.status(expected?400:500).json({error:expected?error.message:'Could not connect to the database. Please try again.'});
  }
}
