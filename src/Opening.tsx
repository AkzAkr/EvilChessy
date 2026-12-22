import {useEffect,useMemo,useState} from 'react'
import {useTranslation} from 'react-i18next'
import {Chess} from 'chess.js'
import type {Key} from '@lichess-org/chessground/types'
import Board from './Board'
import Explore,{Free} from './Explore'
import {Head,Icon} from './ui'

type Entry={eco:string,name:string,pgn:string}
const sans=(pgn:string)=>pgn.split(/\s+/).filter(x=>x&&!/^\d+\./.test(x))
// Penjelasan tulisan sendiri (draf), hanya untuk awal Italian Game.
const IDEAS:Record<string,[string,string]>={
  'e4':['Pion mengisi pusat dan membuka jalan menteri serta gajah.','The pawn takes the centre and frees the queen and bishop.'],
  'e4 e5':['Hitam ikut merebut pusat.','Black claims the centre too.'],
  'e4 e5 Nf3':['Kuda berkembang sambil menyerang pion e5.','The knight develops and attacks e5.'],
  'e4 e5 Nf3 Nc6':['Kuda membela pion e5.','The knight defends e5.'],
  'e4 e5 Nf3 Nc6 Bc4':['Gajah mengincar f7, titik lemah hitam di awal.','The bishop eyes f7, Black’s early weak spot.'],
  'e4 e5 Nf3 Nc6 Bc4 Bc5':['Hitam berkembang dan mengincar f2.','Black develops and eyes f2.']}

export default function Opening({back}:{back:()=>void}){
  const {t,i18n}=useTranslation()
  const [all,setAll]=useState<Entry[]>()
  const [missing,setMissing]=useState(false)
  const [q,setQ]=useState('Italian Game')
  const [line,setLine]=useState<{e:Entry,moves:string[]}>()
  const [quiz,setQuiz]=useState(false)
  const [me,setMe]=useState<'w'|'b'>('w')
  const [show,setShow]=useState(false)
  const [miss,setMiss]=useState(0)
  const [free,setFree]=useState<Free|null>(null)
  const [k,setK]=useState(0)
  const [out,setOut]=useState<{fen:string,note:string,uci:string}>()
  useEffect(()=>{fetch('/data/openings.json').then(r=>r.json()).then(setAll).catch(()=>setMissing(true))},[])
  // semua awalan urutan langkah di dataset -> nama pembukaan
  const book=useMemo(()=>{const m=new Map<string,string>();for(const e of all??[]){const s=sans(e.pgn);s.forEach((_,i)=>{const key=s.slice(0,i+1).join(' ');if(i===s.length-1)m.set(key,e.name);else if(!m.has(key))m.set(key,'')})}return m},[all])
  const restart=(n=0)=>{setK(n);setOut(undefined);setShow(false);if(!n)setMiss(0)}
  // lawan melangkah otomatis
  useEffect(()=>{
    if(!line||out||k>=line.moves.length||(k%2===0?'w':'b')===me)return
    const id=setTimeout(()=>setK(k+1),700);return()=>clearTimeout(id)
  },[line,k,me,out])
  if(!line){
    const found=(all??[]).filter(e=>e.name.toLowerCase().includes(q.toLowerCase())).slice(0,40)
    return <>
      <Head title="Opening" back={back}/>
      {missing?<p>{t('nodata')}</p>:!all?<p>{t('load')}</p>:<>
        <input className="field" aria-label={t('search')} placeholder={t('search')} value={q} onChange={e=>setQ(e.target.value)}/>
        <h2>{found.length?t('pick'):t('nomatch')}</h2>
        {found.length>0&&<div className="list">{found.map(e=><button className="li" key={e.eco+e.pgn} onClick={()=>{setLine({e,moves:sans(e.pgn)});restart()}}><div>{e.name}<small>{e.eco} · {e.pgn}</small></div></button>)}</div>}
      </>}
    </>
  }
  if(free)return <Explore {...free} back={()=>setFree(null)}/>
  const {moves,e}=line,g=new Chess()
  moves.slice(0,k).forEach(m=>g.move(m))
  const done=k>=moves.length,mine=g.turn()===me
  let hint:{orig:Key,dest:Key,brush:string}[]=[]
  if((!quiz||show)&&!done&&mine&&!out){const m=new Chess(g.fen()).move(moves[k]);hint=[{orig:m.from,dest:m.to,brush:'blue'}]}
  const last=g.history({verbose:true}).at(-1)
  const lang=i18n.language==='id'?0:1
  // penjelasan: tulisan sendiri bila ada, kalau tidak dibuat dari fakta langkahnya
  function explain(n:number){
    if(!n)return t('startLine')
    const own=IDEAS[moves.slice(0,n).join(' ')];if(own)return own[lang]
    const c=new Chess();moves.slice(0,n).forEach(m=>c.move(m))
    const m=c.history({verbose:true}).at(-1)!
    const facts=[m.san.startsWith('O-O')&&t('fCastle'),m.captured&&t('fCapture'),c.inCheck()&&t('fCheck'),'nb'.includes(m.piece)&&'18'.includes(m.from[1])&&t('fDevelop'),['d4','e4','d5','e5'].includes(m.to)&&t('fCentre')].filter(Boolean)
    return `${m.san}: ${facts.join(', ')||`${m.from} → ${m.to}`}.`
  }
  function onMove(from:string,to:string){
    const p=new Chess(g.fen()),m=p.move({from,to,promotion:'q'})
    if(m.san===moves[k])return restart(k+1)
    setMiss(miss+1)
    const key=[...moves.slice(0,k),m.san].join(' ')
    setOut({fen:p.fen(),uci:from+to,note:book.has(key)?`${t('otherLine')} ${book.get(key)??''}`:t('outBook')})
  }
  return <>
    <Head title={e.name} back={()=>setLine(undefined)}/>
    <div className="split"><div className="left">
    <Board fen={out?.fen??g.fen()} side={me==='w'?'white':'black'} locked={!mine||done||!!out} last={out?undefined:last&&[last.from,last.to]} arrows={hint} onMove={onMove}/>
    </div><div className="side">
    <div className="seg">{[false,true].map(v=><button key={String(v)} className={quiz===v?'on':''} onClick={()=>{setQuiz(v);restart()}}>{t(v?'quiz':'learn')}</button>)}</div>
    <div className="seg">{(['w','b'] as const).map(c=><button key={c} className={me===c?'on':''} onClick={()=>{setMe(c);restart()}}>{t(c==='w'?'asWhite':'asBlack')}</button>)}</div>
    <div className={`panel ${out?'bad':done?'good':''}`} role="status">
      <b>{k}/{moves.length} · {done?t('lineDone'):mine?t('yourTurn'):t('oppTurn')}</b>
      <progress max={moves.length} value={k}/>
      <p>{out?out.note:done?`${t('mistakes')}: ${miss}`:quiz?(k?`${t('oppPlayed')} ${last?.san}. `:'')+t('whatNext'):explain(k)}</p>
      {!quiz&&mine&&!done&&!out&&<p><b>{t('yourMove')} {moves[k]}</b><br/>{explain(k+1)}</p>}
    </div>
    <div className="row">
      {out&&<button className="btn main" onClick={()=>restart(k)}>{t('retry')}</button>}
      {quiz&&!done&&!out&&<button className="btn" disabled={!mine} onClick={()=>{setShow(true);setMiss(miss+1)}}><Icon k="bulb"/>Hint</button>}
      <button className="btn" onClick={()=>setFree({start:g.fen(),first:out?.uci,side:me==='w'?'white':'black'})}>{t('free')}</button>
      <button className="btn" onClick={()=>restart()}>{t('restart')}</button>
    </div>
    </div></div>
  </>
}
