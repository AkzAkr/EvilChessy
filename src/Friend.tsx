import {useState} from 'react'
import {useTranslation} from 'react-i18next'
import {Chess} from 'chess.js'
import Board from './Board'
import {Head,Icon,Strip} from './ui'
import {TimeBlock,parseTc,useClock,fmt,Tc} from './clock'

const KEY='friend-pgn'
const saved=()=>{const g=new Chess();try{const s=localStorage.getItem(KEY);if(s)g.loadPgn(s)}catch{}return g}
export default function Friend({back,review}:{back:()=>void,review:(pgn:string)=>void}){
  const {t}=useTranslation()
  const [k,setK]=useState('5+0'),[c,setC]=useState<[number,number]>([10,0])
  const [run,setRun]=useState<{n:number,resume:boolean}|null>(null)
  const resumable=saved().history().length>0
  if(run)return <Game key={run.n} tc={parseTc(k,c)} resume={run.resume} back={()=>setRun(null)} review={review}/>
  return <>
    <Head title={t('friend')} back={back}/>
    <TimeBlock k={k} setK={setK} c={c} setC={setC}/>
    <h2>{t('mode')}</h2>
    <div className="list">
      <button className="li" onClick={()=>{try{localStorage.removeItem(KEY)}catch{};setRun({n:Date.now(),resume:false})}}><span className="ic"><Icon k="play"/></span><div>{t('offline')}<small>{t('offlineSub')}</small></div><Icon k="chev" c="chev"/></button>
      <button className="li" disabled><span className="ic"><Icon k="users"/></span><div>Online<small>{t('onlineSub')}</small></div><span className="tag info">Coming soon</span></button>
      {resumable&&<button className="li" onClick={()=>setRun({n:Date.now(),resume:true})}><span className="ic"><Icon k="undo"/></span><div>{t('resume')}<small>{t('resumeSub')}</small></div><Icon k="chev" c="chev"/></button>}
    </div>
  </>
}
function Game({tc,resume,back,review}:{tc:Tc,resume:boolean,back:()=>void,review:(pgn:string)=>void}){
  const {t}=useTranslation()
  const [g]=useState(()=>resume?saved():new Chess())
  const [,tick]=useState(0)
  const [promo,setPromo]=useState<{from:string,to:string}|null>(null)
  const [auto,setAuto]=useState(false),[flip,setFlip]=useState(false)
  const [result,setResult]=useState<string|null>(null)
  const [ask,setAsk]=useState<'resign'|'draw'|null>(null)
  const who=(c:string)=>t(c==='w'?'whiteName':'blackName'),mover=(c:string)=>t(c==='w'?'white':'black'),turn=g.turn(),over=g.isGameOver()||!!result
  const clk=useClock(tc,g.history().length&&!over?turn:null,c=>setResult(`${who(c)} ${t('outOfTime')}. ${t(c==='w'?'winsBlack':'winsWhite')}`))
  const commit=()=>{try{localStorage.setItem(KEY,g.pgn())}catch{};tick(n=>n+1)}
  function onMove(from:string,to:string){
    if(g.get(from as never)?.type==='p'&&(to[1]==='8'||to[1]==='1'))return setPromo({from,to})
    const c=g.turn();g.move({from,to});clk.bump(c);commit()
  }
  const choose=(piece:string)=>{const c=g.turn();g.move({...promo!,promotion:piece});clk.bump(c);setPromo(null);commit()}
  const last=g.history({verbose:true}).at(-1),hist=g.history(),fen=g.fen()
  const bottom:'w'|'b'=(auto?turn==='w':!flip)?'w':'b',top=bottom==='w'?'b':'w'
  const status=result??(g.isCheckmate()?t(turn==='w'?'blackWins':'whiteWins'):g.isStalemate()?t('stalemate'):over?t('draw'):`${mover(turn)}${g.inCheck()?` · ${t('check')}`:''}`)
  const row=(c:'w'|'b')=><Strip name={who(c)} sub={!over&&turn===c?t('turnNow'):''} fen={fen} side={c} on={!over&&turn===c&&hist.length>0} clock={clk.on?fmt(clk.t[c]):null} av={c==='w'?'P':'H'}/>
  return <>
    <Head title={t('friend')} back={back}/>
    <div className="split"><div className="left">
      {row(top)}
      <Board free fen={fen} side={bottom==='w'?'white':'black'} locked={over||!!promo} last={last&&[last.from,last.to]} onMove={onMove}/>
      {row(bottom)}
    </div><div className="side">
      <div className={`panel ${over?'good':''}`} role="status"><b>{status}</b><p>{t('friendHint')}</p>
        {promo&&<div className="row">{['q','r','b','n'].map(x=><button key={x} className="btn main" onClick={()=>choose(x)}>{t('promo_'+x)}</button>)}</div>}</div>
      <div className="row">
        <button className="btn" disabled={!hist.length||over} onClick={()=>{g.undo();setPromo(null);commit()}}><Icon k="undo"/>{t('undo')}</button>
        <button className="btn" onClick={()=>setFlip(!flip)}>{t('flip')}</button>
        <button className={`btn ${auto?'main':''}`} aria-pressed={auto} onClick={()=>setAuto(!auto)}>{t('flipEach')}</button>
        <button className="btn" disabled={over} onClick={()=>setAsk('resign')}>{t('resign')}</button>
        <button className="btn" disabled={over} onClick={()=>setAsk('draw')}>{t('offerDraw')}</button>
      </div>
      {hist.length>1&&<button className="cta" onClick={()=>review(g.pgn())}>{t('reviewThis')}</button>}
      <div className="panel table"><table><tbody>{Array.from({length:Math.ceil(hist.length/2)},(_,i)=><tr key={i}><th>{i+1}.</th><td>{hist[i*2]}</td><td>{hist[i*2+1]}</td></tr>)}</tbody></table></div>
    </div></div>
    {ask&&<><div className="bd" onClick={()=>setAsk(null)}/><div className="sh" role="dialog" aria-modal="true">
      <b className="sh-t">{t(ask==='resign'?'resignQ':'drawQ')}</b><p className="mut">{t(ask==='resign'?'resignNote':'drawNote')}</p>
      <div className="row"><button className="btn" onClick={()=>setAsk(null)}>{t('cancel')}</button>
        <button className="btn act" onClick={()=>{setResult(ask==='resign'?`${who(turn)} ${t('resigns')}. ${t(turn==='w'?'winsBlack':'winsWhite')}`:t('drawAgreed'));setAsk(null)}}>{t('confirm')}</button></div></div></>}
  </>
}
