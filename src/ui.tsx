import {useTranslation} from 'react-i18next'
import {I} from './icons'
import i18n from './i18n'
export const Icon=({k,c=''}:{k:string,c?:string})=><svg className={`i ${c}`} viewBox="0 0 24 24"><path d={I[k]}/></svg>
export function Head({title,back}:{title:string,back?:()=>void}){
  const {t}=useTranslation()
  return <header>
    {back&&<button className="ib" aria-label={t('back')} onClick={back}><Icon k="back"/></button>}
    <h1>{title}</h1>
    <button className="ib" aria-label={t('theme')} onClick={()=>{const d=document.documentElement;d.dataset.t=d.dataset.t==='dark'?'light':'dark'}}><Icon k="moon"/></button>
    <button className="ib" onClick={()=>i18n.changeLanguage(i18n.language==='id'?'en':'id')}>{i18n.language.toUpperCase()}</button>
  </header>
}
export function Item({k,title,sub,onClick}:{k:string,title:string,sub:string,onClick?:()=>void}){
  return <button className="li" disabled={!onClick} onClick={onClick}><span className="ic"><Icon k={k}/></span><div>{title}<small>{sub}</small></div><Icon k="chev" c="chev"/></button>
}

import type {G} from './scoring'
export const COL:Record<G,string>={brilliant:'#1baca6',great:'#5c8bb0',best:'#81b64c',excellent:'#81b64c',good:'#96af8b',book:'#a88865',inaccuracy:'#f7c631',mistake:'#e58f2b',miss:'#ff7769',blunder:'#ca3431'}
export const TXT:Partial<Record<G,string>>={brilliant:'!!',great:'!',inaccuracy:'?!',mistake:'?',blunder:'??'}
const SHAPE:Partial<Record<G,[string,boolean]>>={
  best:['M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',true],
  excellent:['M2 10h4v11H2zM8 10l4-7c1.5 0 2.5 1 2 3l-.6 3H20c1.3 0 2.3 1.2 2 2.5l-1.5 7c-.2 1-1 1.5-2 1.5H8z',true],
  book:['M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1z',true],
  good:['M5 12.5l4.5 4.5L19 7',false],miss:['M7 7l10 10M17 7L7 17',false]}
export const Badge=({g,pin,style}:{g:G,pin?:boolean,style?:React.CSSProperties})=>{
  const sh=SHAPE[g]
  return <i className={`dot ${pin?'pin':''}`} style={{background:COL[g],...style}} aria-hidden="true">{TXT[g]??(sh&&<svg viewBox="0 0 24 24" fill={sh[1]?'#fff':'none'} stroke="#fff" strokeWidth={sh[1]?0:3.2} strokeLinecap="round" strokeLinejoin="round"><path d={sh[0]}/></svg>)}</i>}

const PV:Record<string,number>={p:1,n:3,b:3,r:5,q:9},GB:Record<string,string>={p:'♟',n:'♞',b:'♝',r:'♜',q:'♛'},GW:Record<string,string>={p:'♙',n:'♘',b:'♗',r:'♖',q:'♕'}
export function cap(fen:string,side:'w'|'b'){
  const cnt:Record<string,number>={};for(const ch of fen.split(' ')[0])cnt[ch]=(cnt[ch]||0)+1
  let h='',sc=0
  for(const k of 'qrbnp'){const m=Math.max(0,({p:8,n:2,b:2,r:2,q:1} as Record<string,number>)[k]-(cnt[side==='w'?k:k.toUpperCase()]||0));h+=(side==='w'?GB:GW)[k].repeat(m);sc+=m*PV[k]}
  return {h,sc}
}
// side = warna yang kehilangan buah di baris ini; bidak yang termakan ditampilkan di baris lawannya
export function Strip({name,sub,clock,on,av,side,fen}:{name:string,sub?:string,clock?:string|null,on?:boolean,av:React.ReactNode,side:'w'|'b',fen:string}){
  const a=cap(fen,side),b=cap(fen,side==='w'?'b':'w'),d=a.sc-b.sc
  return <div className="pl"><span className="av">{av}</span><div>{name}<small>{sub}</small><span className="cp">{a.h}{d>0&&<em>+{d}</em>}</span></div>{clock&&<span className={`clk ${on?'on':''}`}>{clock}</span>}</div>
}

export const Avatar=({name,url,size}:{name:string,url?:string,size?:number})=>
  <span className="pav" style={size?{width:size,height:size,fontSize:size*.4,borderRadius:size*.3}:undefined}>{(name[0]||'?').toUpperCase()}
    {url&&<img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.style.display='none'}}/>}</span>
