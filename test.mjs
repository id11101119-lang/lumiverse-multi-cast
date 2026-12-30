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
