import { Chess } from "chess.js";
import { BOT } from "./botConfig";
export type Line = {
  move: string;
  cp: number;
  mate: number | null;
  pv: string[];
}; // mate: >0 = yang jalan akan mematikan lawan dalam n langkah, <0 = akan dimatikan
export const REVIEW_DEPTH = 16; // ulasan partai; turunkan ke 14 kalau terlalu lambat di HP
// Satu worker per pencarian: opsi bot tidak bisa bocor ke hint, dan batal = terminate.
export function search(fen: string, options: string[], go: string) {
  const w = new Worker("/engine/stockfish.js"),
    lines: Line[] = [];
  const result = new Promise<{ best: string; lines: Line[] }>((res, rej) => {
    w.onerror = () => rej(new Error("engine"));
    w.onmessage = (e) => {
      const s = String(e.data),
        m = s.match(/ multipv (\d+) .*?score (cp|mate) (-?\d+).* pv (.+)$/);
      if (m) {
        const pv = m[4].trim().split(/\s+/);
        lines[+m[1] - 1] = {
          move: pv[0],
          cp: m[2] === "cp" ? +m[3] : +m[3] > 0 ? 10000 : -10000,
          mate: m[2] === "mate" ? +m[3] : null,
          pv,
        };
      }
      if (s.startsWith("bestmove")) {
        res({ best: s.split(" ")[1], lines });
        w.terminate();
      }
    };
  });
  for (const c of ["uci", ...options, `position fen ${fen}`, go])
    w.postMessage(c);
  return { result, stop: () => w.terminate() };
}
export const analyse = (fen: string, depth = 12) =>
  search(fen, ["setoption name MultiPV value 3"], `go depth ${depth}`);
export function botMove(fen: string, elo: number) {
  if (elo >= BOT.nativeFrom) {
    const opts =
      elo > 3000
        ? []
        : [
            "setoption name UCI_LimitStrength value true",
            `setoption name UCI_Elo value ${elo}`,
          ];
    const s = search(fen, opts, "go movetime 800");
    return { result: s.result.then((r) => r.best), stop: s.stop };
  }
  const s = search(
    fen,
    [`setoption name MultiPV value ${BOT.multipv}`],
    `go depth ${BOT.depth}`,
  );
  return {
    stop: s.stop,
    result: s.result.then(({ best, lines }) => {
      if (Math.random() < BOT.randomChance(elo)) {
        const all = new Chess(fen).moves({ verbose: true }),
          m = all[Math.floor(Math.random() * all.length)];
        return m.from + m.to + (m.promotion ?? "");
      }
      const top = Math.max(...lines.map((l) => l.cp)),
        w = lines.map((l) => Math.exp((l.cp - top) / BOT.noise(elo)));
      let r = Math.random() * w.reduce((a, b) => a + b, 0);
      return lines.find((_, i) => (r -= w[i]) <= 0)?.move ?? best;
    }),
  };
}
