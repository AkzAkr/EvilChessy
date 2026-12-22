// Angka kalibrasi. Elo di bawah 1320 hanya perkiraan, belum diukur.
export const BOT={nativeFrom:1320,depth:6,multipv:8,
  noise:(elo:number)=>30+(1320-elo)*0.35,           // makin besar, makin sering pilih langkah lemah (centipawn)
  randomChance:(elo:number)=>Math.max(0,(600-elo)/600*0.6), // peluang langkah acak di bawah 600
  blunderLoss:20}                                    // penurunan peluang menang (%)
