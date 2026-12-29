import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roomRequest,roomLink} from '../src/multiplayer.js';
test('invite links preserve GitHub Pages repository paths',()=>{
 assert.equal(roomLink('https://nikolayy1.github.io/winchallenge/?old=1#test','1234ABCD'),'https://nikolayy1.github.io/winchallenge/?code=1234ABCD');
 assert.equal(roomLink('https://example.com/','1234ABCD'),'https://example.com/?code=1234ABCD');
});
test('uses public key and RPC session payload without Vercel endpoints',async()=>{
 let call;const config={url:'https://test.supabase.co/',key:'sb_publishable_test'};
 const result=await roomRequest(config,null,{code:'1234ABCD',token:'session'},async(...args)=>{call=args;return {ok:true,json:async()=>({game:{code:'1234ABCD'}})}});
 assert.equal(call[0],'https://test.supabase.co/rest/v1/rpc/wq_room');assert.equal(call[1].headers.apikey,config.key);assert.deepEqual(JSON.parse(call[1].body),{payload:{action:'read',code:'1234ABCD'},session_token:'session'});assert.equal(result.game.code,'1234ABCD');
});
test('missing configuration and server rule errors are actionable',async()=>{
 await assert.rejects(roomRequest({},null,null),/not connected/);
 await assert.rejects(roomRequest({url:'https://test.supabase.co',key:'key'},{action:'reveal'},null,async()=>({ok:false,json:async()=>({message:'Finish your current challenge first.'})})),/Finish/);
});
