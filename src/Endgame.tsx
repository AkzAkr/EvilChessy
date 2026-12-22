import {useEffect,useState} from 'react'
import {useTranslation} from 'react-i18next'
import {Chess} from 'chess.js'
import type {Key} from '@lichess-org/chessground/types'
import Board from './Board'
import {botMove} from './engine'
import {Head,Icon,Item} from './ui'

type Probe={cat:string,best?:string}
const LESSONS:[string,string,string][]=[
  ['Skakmat dengan menteri|Queen checkmate','4k3/8/8/8/8/8/8/3QK3 w - - 0 1','Persempit ruang raja lawan dengan menteri, dekatkan rajamu, lalu skakmat.|Shrink the enemy king’s space with the queen, bring your king, then mate.'],
  ['Skakmat dengan benteng|Rook checkmate','4k3/8/4K3/8/8/8/8/R7 w - - 0 1','Dorong raja ke tepi dengan benteng dan raja bekerja sama.|Drive the king to the edge with rook and king together.'],
  ['Oposisi: raja dan pion|Opposition: king and pawn','4k3/8/4K3/4P3/8/8/8/8 w - - 0 1','Rajamu di depan pion. Pertahankan oposisi lalu majukan pion.|Keep your king in front of the pawn and hold the opposition.'],
  ['Posisi Lucena|Lucena position','1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1','Buat “jembatan” dengan bentengmu untuk menahan skak, lalu promosikan.|Build a “bridge” with your rook to block checks, then promote.'],
  ['Posisi Philidor|Philidor position','4k3/7R/r7/4PK2/8/8/8/8 b - - 0 1','Kamu bertahan: tahan bentengmu di baris ke-6 untuk remis.|You defend: hold your rook on the 6th rank to draw.']]
const rank:Record<string,number>={win:4,'cursed-win':3,draw:2,'blessed-loss':1,loss:0}
async function probe(fen:string):Promise<Probe>{
  const r=await fetch(`https://tablebase.lichess.ovh/standard?fen=${encodeURIComponent(fen)}`)
  if(!r.ok)throw new Error('tb')
  const d=await r.json();return {cat:d.category,best:d.moves?.[0]?.uci}
}
export default function Endgame({back}:{back:()=>void}){
  const {t,i18n}=useTranslation()
  const [i,setI]=useState<number|null>(null)
  const [hist,setHist]=useState<string[]>([])
  const [probes,setProbes]=useState<Record<string,Probe>>({})
  const [err,setErr]=useState(false)
  const [online,setOnline]=useState(navigator.onLine)
  const [best,setBest]=useState(false)
  useEffect(()=>{const u=()=>setOnline(navigator.onLine);addEventListener('online',u);addEventListener('offline',u);return()=>{removeEventListener('online',u);removeEventListener('offline',u)}},[])
  const lang=i18n.language==='id'?0:1
  const open=(n:number)=>{setI(n);setHist([LESSONS[n][1]]);setErr(false);setBest(false)}
  const fen=hist.at(-1),g=new Chess(fen),mine=i===null?'w':LESSONS[i][1].split(' ')[1]
  const over=g.isGameOver()
  const need=[fen,hist.at(-2)].find(f=>f&&!probes[f]&&!new Chess(f).isGameOver())
  useEffect(()=>{
    if(i===null||!need||err||!online)return
    let alive=true;probe(need).then(p=>alive&&setProbes(x=>({...x,[need]:p}))).catch(()=>alive&&setErr(true))
    return()=>{alive=false}
  },[need,err,online,i])
  useEffect(()=>{
    if(i===null||over||g.turn()===mine)return
    const b=botMove(fen!,3050);let alive=true
    b.result.then(m=>{if(alive){const c=new Chess(fen);c.move({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]||'q'});setHist(h=>[...h,c.fen()])}}).catch(()=>{})
    return()=>{alive=false;b.stop()}
  },[fen,i])
  if(i===null)return <><Head title="Endgame" back={back}/><div className="list">{LESSONS.map((l,n)=><Item key={n} k="book" title={l[0].split('|')[lang]} sub={t('practice')} onClick={()=>open(n)}/>)}</div></>
  const p=probes[fen!],prev=probes[hist.at(-2)??'']
  const user=hist.length>1&&new Chess(hist.at(-2)).turn()===mine
  const slipped=user&&p&&prev&&4-rank[p.cat]<rank[prev.cat]
  const who=(c:string)=>t(c==='w'?'white':'black')
  const tb=!online?t('tbOffline'):err?t('tbError'):over?(g.isCheckmate()?t(g.turn()==='w'?'blackWins':'whiteWins'):t('draw')):!p?t('tbLoad'):
    p.cat.includes('win')?`${who(g.turn())}: ${t('tbWin')}`:p.cat==='draw'?t('tbDraw'):`${who(g.turn()==='w'?'b':'w')}: ${t('tbWin')}`
  const sq=p?.best&&best?[{orig:p.best.slice(0,2) as Key,dest:p.best.slice(2,4) as Key,brush:'green'}]:[]
  return <>
    <Head title={LESSONS[i][0].split('|')[lang]} back={()=>setI(null)}/>
    <div className="split"><div className="left">
      <Board fen={fen!} side={mine==='w'?'white':'black'} locked={over||g.turn()!==mine} arrows={sq} onMove={(f,to)=>{const c=new Chess(fen);c.move({from:f,to,promotion:'q'});setBest(false);setHist([...hist,c.fen()])}}/>
    </div><div className="side">
      <div className="panel"><b>{t('goal')}</b><p>{LESSONS[i][2].split('|')[lang]}</p></div>
      <div className={`panel ${slipped?'bad':''}`} role="status"><b>Tablebase</b><p>{slipped?t('slipped'):tb}</p>
        {err&&online&&<button className="btn main" onClick={()=>setErr(false)}>{t('retry')}</button>}</div>
      <div className="row">
        <button className="btn" disabled={hist.length<2} onClick={()=>setHist(h=>h.slice(0,Math.max(1,h.length-(g.turn()===mine?2:1))))}><Icon k="undo"/>{t('undo')}</button>
        <button className="btn" disabled={!p?.best} onClick={()=>setBest(!best)}><Icon k="bulb"/>{t('showBest')}</button>
        <button className="btn" onClick={()=>open(i)}>{t('restart')}</button>
      </div>
    </div></div>
  </>
}
