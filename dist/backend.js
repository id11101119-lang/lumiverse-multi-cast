const flags=['focus','knowledge','voice','entrance']
function normalize(value){
  return Object.fromEntries(flags.map(k=>[k,value?.[k]!==false]))
}
function direction(settings){
  const f=normalize(settings)
  return [
    '[공통 연출] 진행 중인 장면을 이어 하나의 소설로 쓴다. 카드의 도입부를 반복하거나 인물마다 발언 순서를 배정하지 않는다. 당신의 행동·대사·생각을 대신 정하지 않는다.',
    f.focus?'[장면 중심] 기본 시점은 원래 채팅 인물이다. 현재 당신과 직접 상호작용하는 인물을 따라간다. 대면이나 통화 상대가 바뀌면 그 인물의 내면으로 자연스럽게 옮길 수 있다. 추가 인물과 단둘이라면 그 인물의 시점만으로 응답을 끝낸다. 자리를 떠난 인물의 근황·회상·반응으로 전환하거나 마무리하지 않는다. 재회하면 다시 자연스럽게 초점을 옮긴다.':'[기본 시점] 원래 채팅 인물을 중심으로 서술한다.',
    f.knowledge&&'[인물별 지식] 각자의 직접 경험, 보고 들은 범위, 전달받은 사실만 대사와 행동의 근거로 삼는다. 서술된 타인의 속내와 부재중 사건은 공유되지 않는다. 통화 중 상대의 표정이나 주변 상황은 보이지 않는다. 근거 있는 추측도 확신과 구분하며 오해는 해소될 계기까지 유지한다.',
    f.voice?'[개별 문체] 각 카드의 시점·인칭·문체 지시는 그 인물이 시점 인물인 구간에만 적용한다. 시점이 옮겨가면 새 인물의 카드에 맞춰 서술하고 말투와 사고방식을 구별한다.':'[공통 문체] 시점 인물이 바뀌어도 기존 채팅의 서술 문체를 유지한다. 대사는 각자의 말투로 쓴다.',
    f.entrance&&'[등장 제한] 카드 등록이나 이름 언급만으로 등장시키지 않는다. 원래 채팅 인물도 예외 없이, 장면상 근거 없는 방문·연락·우연한 마주침으로 끼어들지 않는다.'
  ].filter(Boolean).join('\n')
}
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
      await spindle.storage.write(key(chat.id),JSON.stringify({user,ids,settings:normalize(p.settings),enabled:!!p.enabled,world:String(p.world),style:String(p.style)}))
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
    direction(cfg.settings),cfg.style].filter(Boolean).join('\n\n')
    const out=messages.slice()
    const pos=out.findIndex(m=>m.role!=='system'&&m.role!=='developer')
    out.splice(pos<0?out.length:pos,0,{role:'system',content})
    return out
  }catch{spindle.log.warn('Multi-Cast skipped');return messages}
},100)
