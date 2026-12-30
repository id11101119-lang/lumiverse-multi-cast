export function setup(ctx){
 const tab=ctx.ui.registerDrawerTab({id:'cast',title:'Multi-Cast · 등장인물',shortName:'캐스팅',headerTitle:'등장인물',iconSvg:'<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="7" cy="7" r="3"/><path d="M1 17a6 6 0 0 1 12 0M13 5a3 3 0 0 1 0 6M14 12q5 0 5 5"/></svg>'})
 function el(parent,tag,label='',css=''){
   const n=document.createElement(tag)
   n.textContent=label
   n.style.cssText='box-sizing:border-box;color:inherit;font:inherit;'+css
   parent.appendChild(n)
   return n
 }
 const box=el(tab.root,'div','','height:100%;overflow:auto;padding:16px;line-height:1.55')
 const field='display:block;width:100%;padding:10px;margin:6px 0 12px;border:1px solid #9996;border-radius:12px;background:#8881;font-size:16px;'
 const button=(parent,label,fn)=>{const b=el(parent,'button',label,field+'cursor:pointer;font-weight:600');b.type='button';b.onclick=fn;return b}
 const status=el(box,'div','채팅을 열고 불러오세요.')
 const body=el(box,'div')
 let ticket,timer
 function request(data){
   ticket=Date.now()+'-'+Math.random()
   clearTimeout(timer)
   status.textContent='처리 중…'
   timer=setTimeout(()=>{status.textContent='응답 지연 · 다시 불러오세요.'},12000)
   ctx.sendToBackend({...data,ticket})
 }
 function load(){body.replaceChildren();request({op:'load'})}
 button(box,'현재 채팅 다시 불러오기',load)
 const off=ctx.onBackendMessage(p=>{
   if(!ticket||p?.ticket!==ticket)return
   clearTimeout(timer)
   if(p.error){status.textContent=p.error;return}
   if(p.saved){status.textContent='저장 완료 · 다음 생성부터 적용돼요.';return}
   status.textContent='채팅별 설정'
   body.replaceChildren()
   const cfg=p.config, ids=new Set(cfg.ids.filter(id=>p.options.some(c=>c.id===id)))
   el(body,'strong',[p.main,p.title].filter(Boolean).join(' · '),'display:block;overflow-wrap:anywhere')
   function check(parent,name,value,fn){
     const row=el(parent,'label','','display:flex;align-items:center;padding:10px 0;gap:10px;cursor:pointer;border-bottom:1px solid #8883')
     const input=el(row,'input','','width:20px;height:20px;accent-color:#8d79df')
     input.type='checkbox';input.checked=value;input.onchange=()=>fn(input.checked)
     el(row,'span',name,'overflow-wrap:anywhere')
     return input
   }
   const on=check(body,'다인물 서술 사용',cfg.enabled,()=>{})
   const panel=el(body,'details','','margin:12px 0;border:1px solid #8884;border-radius:12px;padding:10px')
   panel.open=true
   el(panel,'summary','장면 연출 · 채팅별 설정','cursor:pointer;font-weight:600')
   const toggles={}
   for(const [key,title,hint] of [
     ['focus','장면 중심 시점 전환','단둘이 만나면 그 인물의 시점으로 한 턴을 마칠 수 있어요.'],
     ['knowledge','인물별 정보 격리','각자가 직접 알게 된 범위에서만 반응하도록 요청해요.'],
     ['voice','개별 문체 유지','시점 인물의 카드에 적힌 인칭과 문체를 따라요.'],
     ['entrance','무리한 등장 방지','장면과 무관한 난입이나 연락을 줄여요.']
   ]){
     toggles[key]=check(panel,title,cfg.settings?.[key]!==false,()=>{})
     el(panel,'small',hint,'display:block;opacity:.8;margin:5px 0')
   }
   const count=el(body,'div','','margin-top:14px;font-weight:600')
   const search=el(body,'input','',field);search.placeholder='기존 카드 이름 검색'
   const list=el(body,'div','','max-height:32vh;overflow:auto')
   function update(){count.textContent='추가 인물 '+ids.size+'명'}
   function render(){
     update();list.replaceChildren()
     const options=p.options.filter(c=>c.name.toLowerCase().includes(search.value.trim().toLowerCase()))
     options.sort((a,b)=>Number(ids.has(b.id))-Number(ids.has(a.id)))
     for(const c of options)check(list,c.name+(p.options.some(x=>x.id!==c.id&&x.name===c.name)?' · '+c.id.slice(-6):''),ids.has(c.id),v=>{
       if(v){ids.add(c.id);on.checked=true}else ids.delete(c.id)
       update()
     })
     if(!options.length)el(list,'small','일치하는 카드가 없어요.')
   }
   search.oninput=render;render()
   function note(label,value){
     const wrap=el(body,'label',label,'display:block;margin-top:12px')
     const n=el(wrap,'textarea','',field);n.rows=2;n.value=value;return n
   }
   const world=note('공통 배경 (선택)',cfg.world),style=note('서술 지침 (선택)',cfg.style)
   const save=button(body,'이 채팅에 저장',()=>request({op:'save',id:p.id,enabled:on.checked,settings:Object.fromEntries(Object.entries(toggles).map(([k,n])=>[k,n.checked])),ids:[...ids],world:world.value,style:style.value}))
   save.style.background='#6752b7';save.style.color='white'
   body.oninput=()=>{status.textContent='변경 후 저장해 주세요.'}
   el(body,'small','선택한 카드의 설명·성격·시나리오가 매번 모델에 전달됩니다. 채팅을 옮기면 다시 불러오세요.')
 })
 const unsub=tab.onActivate(load)
 return ()=>{clearTimeout(timer);off?.();unsub?.();tab.destroy?.()}
}
