import {useEffect,useRef} from 'react'
import {Chessground} from '@lichess-org/chessground'
import type {Api} from '@lichess-org/chessground/api'
import type {Key} from '@lichess-org/chessground/types'
import {Chess} from 'chess.js'
import {Badge} from './ui'
import type {G} from './scoring'

type Props={fen:string,side:'white'|'black',last?:Key[],locked?:boolean,mark?:[Key,string],badge?:{sq:string,g:G},free?:boolean,arrows?:{orig:Key,dest:Key,brush:string}[],onMove:(from:string,to:string)=>void}
export default function Board({fen,side,last,locked,mark,arrows,badge,free,onMove}:Props){
  const el=useRef<HTMLDivElement>(null),api=useRef<Api>(null)
  useEffect(()=>{api.current=Chessground(el.current!,{coordinates:false});return()=>api.current?.destroy()},[])
  useEffect(()=>{
    const g=new Chess(fen),dests=new Map<Key,Key[]>()
    for(const m of g.moves({verbose:true})) dests.set(m.from,[...(dests.get(m.from)??[]),m.to])
    const turn=g.turn()==='w'?'white':'black'
    api.current!.set({highlight:{lastMove:true,check:true,custom:new Map(mark?[mark]:[])},fen,turnColor:turn,orientation:side,lastMove:last,check:g.inCheck(),
      movable:{free:false,color:locked?undefined:free?'both':side,dests,showDests:true,events:{after:onMove}},
      draggable:{enabled:true,showGhost:true},selectable:{enabled:true},drawable:{enabled:true,autoShapes:arrows??[]}})
  })
  const x=badge?badge.sq.charCodeAt(0)-97:0,y=badge?+badge.sq[1]-1:0,white=side==='white'
  return <div className="bx"><div ref={el} className="cg"/>
    {badge&&<Badge pin g={badge.g} style={{left:`${((white?x:7-x)+1)*12.5}%`,top:`${(white?7-y:y)*12.5}%`}}/>}
  </div>
}
