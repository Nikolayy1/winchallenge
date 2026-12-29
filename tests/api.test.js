import {test} from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/room.js';
function response(){return {headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.statusCode=n;return this},json(body){this.body=body;return this}}}
test('API returns useful setup error instead of pretending multiplayer is available',async()=>{const old=process.env.DATABASE_URL;delete process.env.DATABASE_URL;try{const res=response();await handler({method:'GET',headers:{},query:{}},res);assert.equal(res.statusCode,503);assert.match(res.body.error,/Connect Neon/);assert.equal(res.headers['Cache-Control'],'no-store')}finally{if(old!==undefined)process.env.DATABASE_URL=old}});
test('API rejects unsupported methods',async()=>{const res=response();await handler({method:'DELETE'},res);assert.equal(res.statusCode,405)});
