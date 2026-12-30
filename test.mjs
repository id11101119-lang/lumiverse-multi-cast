import assert from 'node:assert/strict'
let handler,generate,result,chat='a'
const db={},cards=[{id:'1',name:'은지수'},{id:'2',name:'유진',description:'{{char}}와 {{user}}'}]
globalThis.spindle={
 storage:{exists:k=>k in db,read:k=>db[k],write:(k,v)=>db[k]=v},
 characters:{list:()=>({data:cards,total:2}),get:async id=>cards.find(c=>c.id===id)},
 chats:{getActive:()=>({id:chat,character_id:'1'})},
 onFrontendMessage:f=>handler=f,sendToFrontend:p=>result=p,registerInterceptor:f=>generate=f
}
await import('./dist/backend.js')
await handler({op:'load'})
assert.deepEqual(result.options,[{id:'2',name:'유진'}])
const save={op:'save',id:'a',enabled:true,ids:['2'],style:'',world:''}
await handler(save)
const input=[{role:'user',content:'hi'}]
const run=(chatId='a',generationType='normal')=>generate(input,{chatId,generationType})
const out=await run()
assert.equal(out.length,2)
assert.match(out[0].content,/유진와 당신/)
assert.equal(input.length,1)
assert.equal(await run('b'),input)
assert.equal(await run('a','quiet'),input)
cards[1].description='new'
assert.match((await run())[0].content,/new/)
chat='b'
await handler(save)
assert.ok(result.error)
chat='a'
await handler({...save,enabled:false})
assert.equal(await run(),input)
console.log('PASS')
spindle.chats.getActive=user=>{assert.equal(user,'owner');return {id:chat,character_id:'1'}}
spindle.characters.list=({userId})=>{assert.equal(userId,'owner');return {data:cards,total:2}}
await handler({op:'load'},'owner')
assert.equal(result.id,'a')
await handler(save,'owner')
spindle.characters.get=async (id,user)=>user==='owner'?cards[1]:null
assert.equal((await run()).length,2)
spindle.log={warn:()=>{}}
spindle.chats.getActive=()=>{throw Error('userId required')}
await handler({op:'load'},'owner')
assert.match(result.error,/현재 채팅 조회 실패/)
console.log('scope mock PASS')
spindle.chats.getActive=()=>({id:'a',character_id:'1'})
db['cast-a.json']=JSON.stringify({...save,user:'owner',world:'old world',style:'old style'})
const legacy=(await run())[0].content
for(const text of ['old world','old style','[장면 중심]','[인물별 지식]','[개별 문체]','[등장 제한]'])assert.ok(legacy.includes(text))
const keys=['focus','knowledge','voice','entrance']
for(let i=0;i<16;i++){
 const settings=Object.fromEntries(keys.map((k,j)=>[k,!!(i&(1<<j))]))
 await handler({...save,settings},'owner')
 await handler({op:'load'},'owner')
 assert.deepEqual(result.config.settings,settings)
 const s=(await run())[0].content
 ;['[장면 중심]','[인물별 지식]','[개별 문체]','[등장 제한]'].forEach((tag,j)=>assert.equal(s.includes(tag),settings[keys[j]]))
 assert.equal(s.includes('[기본 시점]'),!settings.focus)
 assert.equal(s.includes('[공통 문체]'),!settings.voice)
 assert.equal(await run('other'),input)
}
console.log('legacy + 16 combinations PASS')
