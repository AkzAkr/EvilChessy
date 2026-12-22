let cache:Promise<Set<string>>|undefined
export const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export function loadBook(){
  cache??=fetch('/data/openings.json').then(r=>r.json()).then((all:{pgn:string}[])=>{
    const s=new Set<string>()
    for(const e of all){const m=e.pgn.split(/\s+/).filter(x=>x&&!/^\d+\./.test(x));m.forEach((_,i)=>s.add(m.slice(0,i+1).join(' ')))}
    return s}).catch(()=>new Set<string>())
  return cache
}
