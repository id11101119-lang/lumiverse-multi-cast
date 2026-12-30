const key = id => {
  if(typeof id!=='string'||!/^[-a-z0-9_]+$/i.test(id)) throw Error('채팅 ID 확인 필요')
  return 'cast-'+id+'.json'
}
async function read(id){
  const raw=await spindle.storage.exists(key(id)) ? await spindle.storage.read(key(id)) : null
  return raw?JSON.parse(raw):{ids:[],enabled:false,world:'',style:''}
}
async function list(userId){
  const cards=[]
  do {
    const {data,total}=await spindle.characters.list({userId,limit:100,offset:cards.length})
    if(!data.length)break
    cards.push(...data.map(({id,name})=>({id,name})))
    if(cards.length>=total||total==null)break
  }while(true)
  return cards
}
spindle.onFrontendMessage(async (p,user,frontendSessionId)=>{
  if(!['load','save'].includes(p?.op))return
  const reply=data=>spindle.sendToFrontend({ticket:p.ticket,...data},user,{frontendSessionId})
  let stage='현재 채팅 조회'
  try{
    const chat=await spindle.chats.getActive(user)
    if(!chat?.character_id||chat.is_group||chat.group_id)return reply({error:'일반 1대1 채팅을 열고 다시 불러오세요.'})
    stage='캐릭터 목록 조회'
    const cards=await list(user)
    stage='채팅 설정 읽기'
    const options=cards.filter(c=>c.id!==chat.character_id)
    if(p.op==='save'){
      if(p.id!==chat.id)return reply({error:'채팅이 바뀌었어요. 다시 불러오세요.'})
      const ids=[...new Set(p.ids.filter(id=>options.some(c=>c.id===id)))]
      if(ids.length!==p.ids.length)return reply({error:'카드 목록이 바뀌었어요. 다시 불러오세요.'})
      stage='설정 저장'
      await spindle.storage.write(key(chat.id),JSON.stringify({user,ids,enabled:!!p.enabled,world:String(p.world),style:String(p.style)}))
      return reply({saved:true})
    }
    reply({id:chat.id,title:chat.name||chat.id,main:cards.find(c=>c.id===chat.character_id)?.name,
      options,config:await read(chat.id)})
   }catch(e){
    const message=String(e?.message||e)
    const reason=/user.?id|user context/i.test(message)?'사용자 확인 필요':/permission|denied/i.test(message)?'접근 권한 확인':/not a function/i.test(message)?'API 버전 확인':e?.name||'오류'
    spindle.log.warn('Multi-Cast: '+stage+' / '+reason)
    reply({error:stage+' 실패 · '+reason})
  }
})
spindle.registerInterceptor(async (messages,ctx)=>{
  if(!ctx.chatId||!['normal','continue','regenerate','swipe'].includes(ctx.generationType))return messages
  try{
    const cfg=await read(ctx.chatId)
    if(!cfg.enabled||!cfg.ids.length)return messages
    const cast=(await Promise.all(cfg.ids.map(id=>spindle.characters.get(id,cfg.user).catch(()=>null)))).filter(Boolean)
    if(!cast.length)return messages
    const blocks=cast.map(c=>['[추가 인물 · '+c.name+']',c.description,c.personality,c.scenario]
      .filter(Boolean).join('\n').replace(/{{\s*char\s*}}/gi,()=>c.name).replace(/{{\s*user\s*}}/gi,'당신'))
    const content=['[Multi-Cast | 추가 배역 자료]',cfg.world,...blocks,
    '[공통 연출] 추가 카드의 서술 지시는 해당 인물의 묘사에만 적용한다. 기존 채팅의 문체와 장면 시점을 유지한다. 인물별 관계와 지식을 구별하고 카드 속 도입 상황으로 장면을 초기화하지 않는다. 현재 장소와 대화에 맞는 인물만 등장시키고 그들의 대사와 행동을 한 편의 연속된 소설 장면으로 쓴다. 순번제 발화나 전원 출연은 필요 없다. 당신의 대사, 행동, 생각을 대신 정하지 않는다.',cfg.style].filter(Boolean).join('\n\n')
    const out=messages.slice()
    const pos=out.findIndex(m=>m.role!=='system'&&m.role!=='developer')
    out.splice(pos<0?out.length:pos,0,{role:'system',content})
    return out
  }catch{spindle.log.warn('Multi-Cast skipped');return messages}
},100)
