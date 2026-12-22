import {copyFileSync,mkdirSync,readdirSync} from 'node:fs'
const from='node_modules/stockfish/bin'
mkdirSync('public/engine',{recursive:true})
for(const f of readdirSync(from)) if(/lite-single\.(js|wasm)$/.test(f)) copyFileSync(`${from}/${f}`,`public/engine/${f.replace(/stockfish.*lite-single/,'stockfish')}`)
