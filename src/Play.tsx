import {useEffect,useRef,useState} from 'react'
import {useTranslation} from 'react-i18next'
import {Chess} from 'chess.js'
import type {Key} from '@lichess-org/chessground/types'
import Board from './Board'
import {analyse,botMove,Line} from './engine'
import {BOT} from './botConfig'
import {Head,Icon,Strip} from './ui'
import {useClock,fmt,Tc} from './clock'

const win=(cp:number)=>100/(1+Math.exp(-0.00368208*cp))
export default function Play({elo,me,coach,tc,bot,level,onResult,back,review}:{elo:number,me:'w'|'b',coach:number,tc:Tc,bot:string,level:string,onResult:(r:'win'|'loss'|'draw')=>void,back:()=>void,review:(pgn:string)=>void}){
  const {t}=useTranslation()
  const g=useRef(new Chess()).current,token=useRef(0)
  const [fen,setFen]=useState(g.fen())
  const [status,setStatus]=useState<'check'|'warn'|null>(null)
  const [info,setInfo]=useState<{fen:string,lines:Line[]}>()
  const [hint,setHint]=useState(false)
  const [error,setError]=useState(false)
  const [flag,setFlag]=useState<'w'|'b'|null>(null)
  const over=g.isGameOver()||!!flag,mine=g.turn()===me,fail=()=>setError(true)
  const clk=useClock(tc,g.history().length&&!over?g.turn():null,setFlag)
  useEffect(()=>{
    if(!mine||over)return
    const a=analyse(fen);a.result.then(r=>setInfo({fen,lines:r.lines})).catch(fail)
    return a.stop
  },[fen])
  useEffect(()=>{
    if(mine||over||status)return
    const b=botMove(fen,elo)
    b.result.then(m=>{g.move({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]});clk.bump(me==='w'?'b':'w');setFen(g.fen())}).catch(fail)
    return b.stop
  },[fen,status])
  async function onMove(from:string,to:string){
    const before=fen,k=++token.current
    g.move({from,to,promotion:'q'});clk.bump(me);setFen(g.fen());setHint(false)
    if(coach!==0||g.isGameOver())return
    setStatus('check')
    try{
      const old=info?.fen===before?info.lines:(await analyse(before).result).lines
      const now=(await analyse(g.fen()).result).lines
      if(k===token.current)setStatus(win(old[0].cp)-win(-now[0].cp)>BOT.blunderLoss?'warn':null)
    }catch{fail()}
  }
  const reset=(fn:()=>void)=>{token.current++;fn();setStatus(null);setHint(false);setFen(g.fen())}
  const undo=()=>reset(()=>{if(g.turn()!==me)g.undo();else{g.undo();g.undo()}})
  const reported=useRef(false)
  useEffect(()=>{
    if(!over||reported.current)return
    reported.current=true
    onResult(flag?(flag===me?'loss':'win'):g.isCheckmate()?(g.turn()===me?'loss':'win'):'draw')
  },[over])
  const history=g.history(),last=g.history({verbose:true}).at(-1)
  const lines=info?.fen===fen?info.lines:[]
  const cp0=info?.lines[0]?.cp??0,cp=info&&info.fen.split(' ')[1]==='b'?-cp0:cp0
  const arrows=hint?lines.map((l,i)=>({orig:l.move.slice(0,2) as Key,dest:l.move.slice(2,4) as Key,brush:['green','blue','yellow'][i]})):[]
  const result=flag?t(flag===me?'lost':'won'):g.isCheckmate()?t(mine?'lost':'won'):t('draw')
  const msg=error?t('engine'):over?result:status==='warn'?t('blunder'):status==='check'?t('checking'):hint?(lines.length?t('hints'):t('load')):t(['santai','serius','galak'][coach]+'Msg')
  const player=(icon:string,name:string,sub:string,c:'w'|'b')=><Strip name={name} sub={sub} fen={fen} side={c} on={!over&&g.turn()===c&&g.history().length>0} clock={clk.on?fmt(clk.t[c]):null} av={<Icon k={icon}/>}/>
  return <>
    <Head title={t('play')} back={back}/>
    <div className="split"><div className="left">
    {player('bolt',bot,`Elo ${elo>3000?'Max':elo} · ${level}${!mine&&!over&&!status?' · '+t('think'):''}`,me==='w'?'b':'w')}
    {coach!==2&&<div className="eval"><div className="track"><b style={{width:`${win(cp)}%`}}/></div>{Math.abs(cp)>=10000?'#':(cp/100).toFixed(1)}</div>}
    <Board fen={fen} side={me==='w'?'white':'black'} locked={!mine||over} last={last&&[last.from,last.to]} arrows={arrows} onMove={onMove}/>
    {player('users',t('you'),mine&&!over?t('yourTurn'):'',me)}
    </div><div className="side">
    <div className={`panel ${status==='warn'?'bad':''}`} role="status"><b>{t(['santai','serius','galak'][coach])}</b><p>{msg}</p>
      {status==='warn'&&<div className="row"><button className="btn" onClick={undo}>{t('undo')}</button><button className="btn" onClick={()=>setStatus(null)}>{t('keep')}</button></div>}
    </div>
    <div className="row">
      <button className="btn" disabled={history.length<(me==='w'?2:3)&&mine} onClick={undo}><Icon k="undo"/>{t('undo')}</button>
      <button className="btn" disabled={coach===2||!mine||over} onClick={()=>setHint(!hint)}><Icon k="bulb"/>Hint</button>
      <button className="btn" onClick={()=>{reset(()=>g.reset());clk.reset();setFlag(null);reported.current=false}}>{t('new')}</button>
    </div>
    {history.length>1&&<button className="cta" onClick={()=>review(g.pgn())}>{t('reviewThis')}</button>}
    <h2>{t('moves')}</h2>
    <div className="panel table">{history.length===0?<p>{t('noMoves')}</p>:
      <table><tbody>{Array.from({length:Math.ceil(history.length/2)},(_,i)=><tr key={i}><th>{i+1}.</th><td>{history[i*2]}</td><td>{history[i*2+1]}</td></tr>)}</tbody></table>}
    </div>
    </div></div>
  </>
}
