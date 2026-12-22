import {useEffect,useState} from 'react'
import {useTranslation} from 'react-i18next'
import {Chess} from 'chess.js'
import Board from './Board'
import Explore,{Free} from './Explore'
import {Head} from './ui'
import {botMove} from './engine'
import type {Key} from '@lichess-org/chessground/types'

type Puzzle=[id:string,fen:string,moves:string,rating:number]
const play=(fen:string,m:string)=>{const g=new Chess(fen);g.move({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]});return g}

export default function Puzzles({back}:{back:()=>void}){
  const {t}=useTranslation()
  const [index,setIndex]=useState<Record<string,number>>()
  const [key,setKey]=useState('')
  const [list,setList]=useState<Puzzle[]>([])
  const [n,setN]=useState(0)
  const [fen,setFen]=useState('')
  const [step,setStep]=useState(0)
  const [bad,setBad]=useState<[Key,Key]|null>(null)
  const [reply,setReply]=useState<[Key,Key]|null>(null)
  const [right,setRight]=useState<Key|null>(null)
  const wrong=bad!==null
  const [free,setFree]=useState<Free|null>(null)
  const clear=()=>{setBad(null);setReply(null);setRight(null)}
  const [missing,setMissing]=useState(false)
  const get=(name:string)=>fetch(`/data/puzzles/${name}.json`).then(r=>r.json())
  useEffect(()=>{get('index').then(i=>{setIndex(i);setKey(Object.keys(i).sort()[0])}).catch(()=>setMissing(true))},[])
  useEffect(()=>{if(key){setList([]);get(key).then((l:Puzzle[])=>{setList(l);setN(Math.floor(Math.random()*l.length))}).catch(()=>setMissing(true))}},[key])
  const p=list[n],moves=p?.[2].split(' ')??[]
  useEffect(()=>{if(p){setFen(p[1]);setStep(0);clear()}},[p])
  // langkah genap = lawan, dimainkan otomatis
  useEffect(()=>{
    if(!p||!fen||step%2||step>=moves.length)return
    const id=setTimeout(()=>{setFen(play(fen,moves[step]).fen());setStep(step+1)},600)
    return()=>clearTimeout(id)
  },[fen,step,p])
  // langkah salah: Stockfish menunjukkan balasan lawan
  useEffect(()=>{
    if(!bad||new Chess(fen).isGameOver())return
    const bot=botMove(fen,9999);let timer:number|undefined
    bot.result.then(m=>{timer=window.setTimeout(()=>{setFen(play(fen,m).fen());setReply([m.slice(0,2) as Key,m.slice(2,4) as Key])},700)}).catch(()=>{})
    return()=>{bot.stop();clearTimeout(timer)}
  },[bad])
  if(free)return <Explore {...free} back={()=>setFree(null)}/>
  if(missing)return <><Head title={t('puzzle')} back={back}/><p>{t('nodata')}</p></>
  if(!p||!fen)return <><Head title={t('puzzle')} back={back}/><p>{t('load')}</p></>
  const side=p[1].split(' ')[1]==='w'?'black':'white'
  const solved=step>=moves.length
  function onMove(from:string,to:string){
    const want=moves[step],m=from+to+(want[4]??''),next=play(fen,m)
    setFen(next.fen())
    const dest=to as Key;setRight(null)
    if(next.isCheckmate()){setRight(dest);setStep(moves.length)}
    else if(m===want){setRight(dest);setStep(step+1)}
    else setBad([from as Key,dest])
  }
  const retry=()=>{let f=p[1];for(const m of moves.slice(0,step))f=play(f,m).fen();setFen(f);clear()}
  return <>
    <Head title={t('puzzle')} back={back}/>
    <Board fen={fen} side={side} last={reply??bad??undefined}
      mark={bad&&reply?.[1]!==bad[1]?[bad[1],'bad']:!bad&&right?[right,'good']:undefined} locked={wrong||solved||step%2===0} onMove={onMove}/>
    <div role="status" className={`panel ${wrong?'bad':right?'good':''}`}>
      <b>{wrong?`✕ ${t('wrong')}`:solved?`✓ ${t('solved')}`:right?`✓ ${t('correct')}`:t('find')}</b>
      <p>{reply?t('refute'):wrong?t('think'):`Rating ${p[3]}`}</p></div>
    <div className="row">
      <button className="btn" onClick={()=>{let f=p[1];for(const m of moves.slice(0,step))f=play(f,m).fen();setFree({start:f,first:bad?bad[0]+bad[1]:undefined,side})}}>{t('free')}</button>
      {wrong&&<button className="btn main" onClick={retry}>{t('retry')}</button>}
      <button className="btn" onClick={()=>{setFen('');setN((n+1)%list.length)}}>{t('next')}</button>
      <select value={key} onChange={e=>{setFen('');setKey(e.target.value)}}>
        {Object.keys(index!).sort().map(k=><option key={k} value={k}>{k.replace('_',' ')}+</option>)}
      </select>
    </div>
  </>
}
