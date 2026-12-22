import {useEffect,useRef,useState} from 'react'
import {useTranslation} from 'react-i18next'
export const TC=['0','1+0','3+0','3+2','5+0','10+0','15+10','C']
export type Tc={base:number,inc:number}|null
export const parseTc=(k:string,c:[number,number]):Tc=>k==='0'?null:k==='C'?{base:c[0]*60,inc:c[1]}:{base:+k.split('+')[0]*60,inc:+k.split('+')[1]}
export const fmt=(ms:number)=>{const s=Math.ceil(ms/1000);return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`}
export function useClock(tc:Tc,active:'w'|'b'|null,onFlag:(c:'w'|'b')=>void){
  const init=()=>({w:(tc?.base??0)*1000,b:(tc?.base??0)*1000})
  const [t,setT]=useState(init),ref=useRef(active);ref.current=active
  useEffect(()=>{
    if(!tc)return
    let last=Date.now()
    const id=setInterval(()=>{const now=Date.now(),d=now-last;last=now;const a=ref.current;if(a)setT(x=>({...x,[a]:Math.max(0,x[a]-d)}))},250)
    return()=>clearInterval(id)
  },[tc])
  useEffect(()=>{if(tc&&active&&t[active]<=0)onFlag(active)},[t,active])
  return {t,on:!!tc,bump:(c:'w'|'b')=>setT(x=>({...x,[c]:x[c]+(tc?.inc??0)*1000})),reset:()=>setT(init())}
}
export function TimeBlock({k,setK,c,setC}:{k:string,setK:(k:string)=>void,c:[number,number],setC:(c:[number,number])=>void}){
  const {t}=useTranslation()
  return <>
    <h2>{t('time')}</h2>
    <div className="chips">{TC.map(x=><button key={x} className={`chip ${k===x?'on':''}`} onClick={()=>setK(x)}>{x==='0'?t('noClock'):x==='C'?t('custom'):x}</button>)}</div>
    {k==='C'&&<div className="row"><label className="mut">{t('minutes')}<input className="field" type="number" min="1" max="180" value={c[0]} onChange={e=>setC([Math.max(1,+e.target.value||1),c[1]])}/></label>
      <label className="mut">{t('increment')}<input className="field" type="number" min="0" max="60" value={c[1]} onChange={e=>setC([c[0],Math.max(0,+e.target.value||0)])}/></label></div>}
    <p className="mut">{t('incNote')}</p>
  </>
}
