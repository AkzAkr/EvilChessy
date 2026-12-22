import { Chess, Move, Square } from "chess.js";

// ───────── Akurasi (mengikuti lila AccuracyPercent) ─────────
// Dikalibrasi di 0.0028 agar selisih 100-200 cp (1-2 pion) masuk rentang inaccuracy/mistake
// dan mendekati kurva expected points Chess.com.
export const WIN_K = 0.0028;
export const win = (cp: number) =>
  50 + 50 * (2 / (1 + Math.exp(-WIN_K * cp)) - 1);
export const moveAccuracy = (loss: number) =>
  Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));
// Ambang kerugian win% (WIN_K = 0.0028). Dikalibrasi pada 3 partai berlabel chess.com (6 sisi): jumlah langkah buruk
// (kesalahan+terlewat+blunder) 80 di chess.com ~ kerugian > 5.5-6.5; tidak akurat + buruk 103 ~ kerugian > 3.
// Sebelumnya 5 dan 10, yang menghasilkan 63 langkah buruk saja.
export const GOOD_MAX = 3;
export const MISTAKE_MIN = 7.5; // sementara (2026-12): dari 1 partai berlabel; sebelumnya 6.5
export const label = (loss: number) =>
  loss <= 2
    ? "best"
    : loss <= GOOD_MAX
      ? "good"
      : loss <= MISTAKE_MIN
        ? "inaccuracy"
        : loss <= 20
          ? "mistake"
          : "blunderTag";

// wins = peluang menang putih di setiap posisi.
// Akurasi = 100 * exp(-ACC_B * rata-rata kerugian win% per langkah).
// Dikalibrasi pada 43 partai chess.com (rating 150-250, ~800, dan 2700+): RMSE 5.9 poin dibanding 9.3 untuk rumus lila
// (validasi silang 6.2). ACC_B dan WIN_K disetel bersama; ubah salah satunya hanya setelah kalibrasi ulang.
export const ACC_B = 0.103; // sementara: disetel bersama ACC_CAP pada 7 partai (RMSE 6.8 -> 4.6); sebelumnya 0.09
// Kerugian per langkah dibatasi agar beberapa blunder raksasa tidak menjatuhkan akurasi terlalu jauh.
export const ACC_CAP = 40;
export function gameAccuracy(wins: number[], side: 0 | 1) {
  let sum = 0,
    n = 0;
  for (let i = 0; i < wins.length - 1; i++) {
    if (i % 2 !== side) continue;
    const loss = side === 0 ? wins[i] - wins[i + 1] : wins[i + 1] - wins[i];
    sum += Math.min(ACC_CAP, Math.max(0, loss));
    n++;
  }
  return n ? 100 * Math.exp((-ACC_B * sum) / n) : 0;
}

// ───────── Penilaian langkah ─────────
export type G =
  | "brilliant"
  | "great"
  | "best"
  | "excellent"
  | "good"
  | "book"
  | "inaccuracy"
  | "mistake"
  | "miss"
  | "blunder";
export const GRADES: G[] = [
  "brilliant",
  "great",
  "best",
  "excellent",
  "good",
  "book",
  "inaccuracy",
  "mistake",
  "miss",
  "blunder",
];
const V: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

// Ambang brilliant (dikalibrasi untuk WIN_K = 0.0028).
export const BRILLIANT = {
  maxLoss: 2, // selisih expected points <= 0.02 (langkah terbaik / mendekati terbaik)
  maxBefore: 92, // dinaikkan dari 90: engine browser menilai 7.Nxe5 di 90.3 (chess.com ~81), batas 90 terlalu ketat
  minAfter: 45, // sesudah langkah posisi minimal tetap seimbang/unggul
};

// Ambang miss: lawan baru saja mistake/blunder (prevLabel), kamu gagal memaksimalkan (loss) saat sudah unggul (before).
// minAfter = 0: chess.com tetap menyebut 'miss' (bukan blunder) walau posisimu jadi kalah, selama kamu sedang unggul
// besar dan lawan baru salah (17.Qf7+ / 18.Bf4 / 19.e5 pada partai kalibrasi 1).
// before/loss dilonggarkan (72/10 -> 30/5) setelah partai 2: chess.com memberi 9 miss untuk hitam yang rata-rata
// berada di ~40% (8...c6, 9...Qb8, 14...cxd5, 15...f4). Dengan 30/5 hasilnya 2/9 persis sama dengan chess.com.
// Sementara berdasar 2 partai; naikkan lagi kalau data baru menunjukkan terlalu banyak miss.
export const MISS = { prev: 8, loss: 5, before: 30, minAfter: 0 };

// Mate: chess.com menilai jarak mate, bukan hanya win%. Mate dalam <= n langkah dihitung.
// Bukti: 9...Ke8 (kalah -13 -> mate 2), 10.Nxh8+ (melewatkan mate 2), 12...cxb4, 13.cxb4 (melewatkan mate 3).
export const MATE_N = 4;
export const GREAT_PREV = 7.5; // sementara: dari 1 partai; sebelumnya 8 // 'great' = langkah terbaik tepat setelah lawan mistake/blunder (bukan rebut-balik biasa)

// Total nilai material (tanpa raja) untuk satu warna, dikurangi milik lawan.
const material = (fen: string, c: "w" | "b") => {
  let s = 0;
  for (const ch of fen.split(" ")[0]) {
    const l = ch.toLowerCase();
    if (!V[l] || l === "k") continue;
    s += ((ch === ch.toUpperCase() ? "w" : "b") === c ? 1 : -1) * V[l];
  }
  return s;
};

/**
 * Apakah pemain mengorbankan material setara satu bidak ringan (selisih >= 2, mis. kuda ditukar satu pion) yang TIDAK kembali di ujung PV?
 * pv = UCI, DIMULAI dari langkah yang dimainkan, lalu lanjutan terbaik engine.
 * Dinilai di ply ganjil TERAKHIR dalam jendela (sesudah balasan lawan).
 */
export function sacrificed(
  fenBefore: string,
  color: "w" | "b",
  pv: string[],
  minDrop = 2,
  maxPly = 6,
) {
  try {
    const n = Math.min(pv.length, maxPly);
    if (n < 4) return false;
    const g = new Chess(fenBefore),
      base = material(fenBefore, color),
      end = n % 2 === 0 ? n - 1 : n - 2; // indeks ply ganjil terakhir
    let last = 0;
    for (let k = 0; k <= end; k++) {
      const u = pv[k];
      g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      if (k === end) last = material(g.fen(), color) - base;
    }
    return last <= -minDrop;
  } catch {}
  return false;
}

/**
 * Apakah setelah langkah ini ada bidak (bukan pion/raja) milik pemain yang melangkah dibiarkan tergantung:
 * diserang lawan dan tidak terlindungi, atau diserang bidak yang lebih murah. Hanya memakai posisi papan,
 * jadi tidak tergantung engine. Bukti: 7.Nxe5 (kuda e4 dibiarkan tergantung) brilliant di chess.com,
 * sedangkan 28...Rd8+ dan 26...Qxh4 tidak meninggalkan bidak tergantung dan bukan brilliant.
 */
export function leavesPieceEnPrise(fenAfter: string, color: "w" | "b") {
  try {
    const p = new Chess(fenAfter),
      opp = color === "w" ? "b" : "w";
    for (const row of p.board())
      for (const c of row) {
        if (!c || c.color !== color || c.type === "p" || c.type === "k")
          continue;
        const att = p.attackers(c.square as Square, opp);
        if (!att.length) continue;
        if (!p.attackers(c.square as Square, color).length) return true;
        const low = Math.min(...att.map((sq) => V[p.get(sq as Square)!.type]));
        if (low < V[c.type]) return true;
      }
  } catch {}
  return false;
}

// Cek lama: bidak yang baru melangkah bisa langsung dimakan di petak tujuan. Dipakai sebagai cadangan.
function hangsOnDestination(m: Move) {
  if (!"nbrq".includes(m.piece) || V[m.piece] - (V[m.captured ?? ""] ?? 0) < 2)
    return false;
  const p = new Chess(m.after),
    defended = p.attackers(m.to, m.color).length > 0;
  return p
    .moves({ verbose: true })
    .some((x) => x.to === m.to && (!defended || V[x.piece] < V[m.piece]));
}

export type In = {
  m: Move;
  isBest: boolean;
  loss: number; // selisih win% dibanding langkah terbaik
  before: number; // peluang menang pemain yang melangkah, sebelum langkah
  after: number; // ... sesudah langkah
  gap: number; // selisih win% langkah terbaik vs terbaik kedua
  prevLoss: number;
  prevLabel?: G; // label langkah lawan sebelumnya
  mateBefore?: number | null; // mate di PV terbaik sebelum langkah (>0 = kamu mematikan lawan)
  mateAfter?: number | null; // mate sesudah langkah, dari sisi kamu (<0 = kamu akan dimatikan, 0 = skakmat)
  recap?: boolean; // langkah ini menangkap balik di petak yang baru dimakan lawan
  book: boolean;
  pv?: string[]; // [langkah yang dimainkan, ...lanjutan engine]; kalau kosong hanya cek lama yang jalan
};

export function grade(i: In): G {
  if (i.book) return "book";
  const m = i.m;
  const mb = i.mateBefore ?? null,
    ma = i.mateAfter ?? null;
  const oppErr = i.prevLabel === "mistake" || i.prevLabel === "blunder";
  const keepsMate = ma !== null && ma >= 0 && ma <= (mb ?? 99) + 2;
  const missedMate =
    mb !== null && mb > 0 && mb <= MATE_N && !i.isBest && !keepsMate;
  const allowsMate =
    ma !== null &&
    ma < 0 &&
    -ma <= MATE_N &&
    !(mb !== null && mb < 0) &&
    !i.isBest;

  if (
    i.loss <= BRILLIANT.maxLoss &&
    i.before < BRILLIANT.maxBefore &&
    i.after >= BRILLIANT.minAfter &&
    !i.recap
  ) {
    if (
      sacrificed(m.before, m.color, i.pv ?? [m.lan]) &&
      leavesPieceEnPrise(m.after, m.color)
    )
      return "brilliant";
  }

  // Jalan ke mate padahal ada langkah lain: blunder kalau tadinya tidak kalah, mistake kalau sudah kalah.
  if (allowsMate) return i.before >= 50 ? "blunder" : "mistake";
  // Melewatkan mate 1 = 'miss', apa pun langkah lawan sebelumnya (sementara: dari partai 22 Des).
  if (mb === 1 && ma !== 0 && !i.isBest) return "miss";
  // Sudah terancam mate lalu mempercepatnya >= 2 langkah sampai tinggal mate 1-2 = tidak akurat (win% sudah mentok, jadi loss ~0).
  if (
    mb !== null &&
    mb < 0 &&
    ma !== null &&
    ma < 0 &&
    ma >= -2 &&
    ma - mb >= 2 &&
    !i.isBest
  )
    return "inaccuracy";
  // Bukan pilihan engine tetapi jarak mate sama optimalnya = 'best' (sementara: dari partai 22 Des).
  if (!i.isBest && mb && ma !== null && ma === (mb > 0 ? mb - 1 : mb))
    return "best";
  // Melewatkan mate paksa tepat setelah lawan salah.
  // Kalau mate paksa masih ada (hanya lebih lambat), bukan miss (23...b3 di chess.com "bagus").
  if (missedMate && oppErr && !(ma !== null && ma > 0)) return "miss";

  if (i.loss <= 2) {
    if (
      i.isBest &&
      !i.recap &&
      i.prevLoss >= GREAT_PREV &&
      (oppErr || i.prevLabel === "miss")
    )
      return "great";
    return i.isBest ? "best" : "excellent";
  }
  if (i.loss <= GOOD_MAX) return "good";

  if (
    oppErr &&
    i.prevLoss >= MISS.prev &&
    i.loss >= MISS.loss &&
    i.before >= MISS.before &&
    i.after >= MISS.minAfter
  )
    return "miss";

  if (i.loss > 20) return "blunder";
  return i.loss > MISTAKE_MIN ? "mistake" : "inaccuracy";
}

// Untuk debug: kenapa sebuah langkah lolos / tidak lolos brilliant. Tampil di panel kalau URL ditambah ?debug
export function explain(i: In) {
  return {
    loss: +i.loss.toFixed(1),
    before: +i.before.toFixed(1),
    after: +i.after.toFixed(1),
    pv: (i.pv ?? []).slice(0, 6).join(" "),
    mate: { sebelum: i.mateBefore ?? null, sesudah: i.mateAfter ?? null },
    prev: i.prevLabel,
    korban_PV: sacrificed(i.m.before, i.m.color, i.pv ?? [i.m.lan]),
    korban_petak: hangsOnDestination(i.m),
    bidak_tergantung: leavesPieceEnPrise(i.m.after, i.m.color),
    lolos: {
      loss: i.loss <= BRILLIANT.maxLoss,
      before: i.before < BRILLIANT.maxBefore,
      after: i.after >= BRILLIANT.minAfter,
    },
  };
}
