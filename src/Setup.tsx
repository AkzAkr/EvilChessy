import {useTranslation} from 'react-i18next'
import {Head,Icon} from './ui'
import {TimeBlock} from './clock'

export type Cfg={elo:number,max:boolean,col:number,mode:number,coach:number,adW:number,adL:number,adOn:boolean,done:number[],tk:string,tc:[number,number]}
export const initCfg:Cfg={elo:400,max:false,col:0,mode:0,coach:0,adW:0,adL:0,adOn:true,done:[],tk:'0',tc:[10,0]}
export const RUNGS:[number,string][]=[[400,'Kancil'],[800,'Bekantan'],[1200,'Rusa'],[1600,'Macan'],[2000,'Harimau'],[3050,'Garuda']]
export const botIndex=(c:Cfg)=>c.max?5:c.elo<600?0:c.elo<1000?1:c.elo<1400?2:c.elo<1800?3:c.elo<2200?4:5
export const botName=(c:Cfg)=>RUNGS[botIndex(c)][1]
export const levelKey=(c:Cfg)=>c.max?'lvMax':c.elo<600?'lv1':c.elo<1000?'lv2':c.elo<1400?'lv3':c.elo<1800?'lv4':c.elo<2200?'lv5':'lv6'

export default function Setup({c,up,back,start}:{c:Cfg,up:(p:Partial<Cfg>)=>void,back:()=>void,start:()=>void}){
  const {t}=useTranslation()
  const setElo=(x:number)=>up({max:false,elo:Math.max(100,Math.min(3000,Math.round(x||100)))})
  const seg=(items:string[],cur:number,key:'col'|'mode')=><div className="seg">{items.map((x,i)=><button key={x} className={cur===i?'on':''} onClick={()=>up({[key]:i})}>{x}</button>)}</div>
  return <>
    <Head title={t('choose')} back={back}/>
    <div className="panel" style={{margin:0}}>
      <div className="big">{c.max?'Max':c.elo}</div>
      <div className="center mut">{t(levelKey(c))}</div>
      <input type="range" aria-label="Elo" min="100" max="3000" step="50" value={c.elo} onChange={e=>setElo(+e.target.value)}/>
      <label className="numl mut">Elo<input key={`${c.elo}${c.max}`} className="field" type="number" min="100" max="3000" placeholder="Max" aria-label="Elo" defaultValue={c.max?'':c.elo}
        onBlur={e=>setElo(+e.target.value)} onKeyDown={e=>e.key==='Enter'&&e.currentTarget.blur()}/></label>
      <div className="row" style={{marginTop:6}}>{[200,700,1300,2000,'Max'].map(x=><button key={x} className="btn" style={{background:'var(--bg)',padding:'9px 2px'}} onClick={()=>x==='Max'?up({max:true}):setElo(+x)}>{x}</button>)}</div>
    </div>
    <h2>{t('playAs')}</h2>{seg([t('whiteName'),t('blackName'),t('random')],c.col,'col')}
    <h2>Mode</h2>{seg(['Manual',t('adaptive'),t('challenge')],c.mode,'mode')}
    {c.mode===1&&<div className="panel">
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline'}}><span className="mut">{t('curElo')}</span><b style={{fontSize:22}}>{c.max?'Max':c.elo}</b></div>
      <div className="pips" role="img" aria-label={`${c.adW}/3`}>{[0,1,2].map(i=><i key={i} className={i<c.adW?'on':''}/>)}</div>
      <p className="mut" style={{margin:0}}>{t('adaptNote',{n:c.adW})}</p>
      <button className="li" style={{marginTop:12}} onClick={()=>up({adOn:!c.adOn})}><div>{t('autoAdjust')}<small>{c.adOn?t('on'):t('offFixed')}</small></div><span className={`sw-t ${c.adOn?'on':''}`}/></button>
    </div>}
    {c.mode===2&&<div className="panel"><b>{t('ladder')}</b><p className="mut" style={{margin:'4px 0 0'}}>{t('ladderNote')}</p>
      <div className="ladder">{RUNGS.map(([e,n],i)=><button key={n} className={`rung ${c.done.includes(i)?'done':''} ${botIndex(c)===i?'cur':''}`} onClick={()=>i===5?up({max:true}):up({max:false,elo:e})}>
        <i><Icon k={c.done.includes(i)?'check':'target'}/></i>{n}<small>{i===5?'Max':`Elo ${e}`}</small></button>)}</div></div>}
    <h2>{t('coach')}</h2>
    <div className="list">{[['leaf','santai'],['target','serius'],['flame','galak']].map(([ic,k],i)=><button key={k} className={`li ${c.coach===i?'on':''}`} aria-pressed={c.coach===i} onClick={()=>up({coach:i})}>
      <span className="ic"><Icon k={ic}/></span><div>{t(k)}<small>{t(k+'Msg')}</small></div><span className="radio"/></button>)}</div>
    <TimeBlock k={c.tk} setK={tk=>up({tk})} c={c.tc} setC={tc=>up({tc})}/>
    <button className="cta" onClick={start}>{t('start')}</button>
  </>
}
