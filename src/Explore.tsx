import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Chess, Move } from "chess.js";
import type { Key } from "@lichess-org/chessground/types";
import Board from "./Board";
import { analyse, Line, REVIEW_DEPTH } from "./engine";
import { win, grade, explain, gameAccuracy } from "./scoring";
import type { G } from "./scoring";
import { loadBook, START } from "./book";
import { toText, toPng, toPgn, download } from "./share";
import type { Report } from "./share";
import { Head, Icon, Badge, Avatar, cap } from "./ui";

// sisakan 1 inti untuk tampilan; maksimal 4 supaya memori HP tidak habis
const WORKERS = Math.max(
  1,
  Math.min(4, (navigator.hardwareConcurrency || 2) - 1),
);
import { AV } from "./players";
import type { Player } from "./players";

const DEBUG = new URLSearchParams(location.search).has("debug");
const play = (fen: string, u: string) =>
  new Chess(fen).move({
    from: u.slice(0, 2),
    to: u.slice(2, 4),
    promotion: u[4] || "q",
  });
// urutan baris ringkasan, mengikuti Chess.com
const ORDER: G[] = [
  "brilliant",
  "great",
  "book",
  "best",
  "excellent",
  "good",
  "inaccuracy",
  "mistake",
  "miss",
  "blunder",
];
export type Free = {
  start: string;
  game?: Move[];
  first?: string;
  side: "white" | "black";
  players?: { w: Player; b: Player };
};
export default function Explore({
  start,
  game = [],
  first,
  side,
  players,
  back,
}: Free & { back: () => void }) {
  const { t } = useTranslation();
  const [line, setLine] = useState<Move[]>(() =>
    first ? [play(start, first)] : game,
  );
  const [ply, setPly] = useState(first ? 1 : 0);
  const [cache, setCache] = useState<Record<string, Line[]>>({});
  const [book, setBook] = useState<Set<string>>();
  const [bot, setBot] = useState(!game.length);
  const [best, setBest] = useState(false);
  const [flip, setFlip] = useState(side === "black");
  const [phase, setPhase] = useState<"sum" | "rev">(
    game.length ? "sum" : "rev",
  ); // ringkasan dulu, baru ulasan langkah
  const last = ply ? line[ply - 1] : undefined,
    fen = last?.after ?? start,
    g = new Chess(fen);
  const mine = (g.turn() === "w") === !flip;
  useEffect(() => {
    loadBook().then(setBook);
  }, []);
  // antrean analisis: posisi sekarang dulu, lalu seluruh partai
  const queue = [
    fen,
    last?.before,
    start,
    ...game.map((m) => m.after),
    ...line.map((m) => m.after),
  ];
  // beberapa engine sekaligus; tiap posisi tetap dapat worker baru, jadi hasilnya sama
  const need = [
    ...new Set(
      queue.filter(
        (f): f is string => !!f && !cache[f] && !new Chess(f).isGameOver(),
      ),
    ),
  ].slice(0, WORKERS);
  const running = useRef(new Map<string, () => void>());
  useEffect(() => {
    const run = running.current;
    for (const [f, stop] of run)
      if (!need.includes(f)) {
        stop();
        run.delete(f);
      }
    for (const f of need) {
      if (run.has(f)) continue;
      const a = analyse(f, REVIEW_DEPTH);
      run.set(f, a.stop);
      a.result
        .then((r) => {
          run.delete(f);
          setCache((c) => ({ ...c, [f]: r.lines.filter(Boolean) }));
        })
        .catch(() => {});
    }
  }, [need.join("|")]);
  useEffect(
    () => () => {
      running.current.forEach((stop) => stop());
      running.current.clear();
    },
    [],
  );
  const topMove = cache[fen]?.[0]?.move;
  useEffect(() => {
    if (!bot || mine || !topMove || ply !== line.length || g.isGameOver())
      return;
    const id = setTimeout(() => push(play(fen, topMove)), 900);
    return () => clearTimeout(id);
  }, [fen, topMove, bot, ply, line.length]);
  const whiteWin = (f: string) => {
    const p = new Chess(f);
    if (p.isGameOver())
      return p.isCheckmate() ? (p.turn() === "w" ? 0 : 100) : 50;
    const l = cache[f]?.[0];
    return l ? (p.turn() === "w" ? win(l.cp) : 100 - win(l.cp)) : undefined;
  };
  const mover = (f: string, c: "w" | "b") => {
    const w = whiteWin(f);
    return w === undefined ? undefined : c === "w" ? w : 100 - w;
  };
  const lossOf = (m: Move) => {
    const a = mover(m.before, m.color),
      b = mover(m.after, m.color),
      top = cache[m.before]?.[0];
    return a === undefined || b === undefined || !top
      ? undefined
      : m.lan === top.move
        ? 0
        : Math.max(0, a - b);
  };
  function judge(i: number, prevLabel?: G) {
    const m = line[i],
      a = mover(m.before, m.color),
      b = mover(m.after, m.color),
      l = lossOf(m),
      ls = cache[m.before];
    if (a === undefined || b === undefined || l === undefined || !ls?.[0])
      return;
    const prev = i > 0 ? lossOf(line[i - 1]) : undefined;
    const key = line
      .slice(0, i + 1)
      .map((x) => x.san)
      .join(" ");
    const t1 = cache[m.after]?.[0],
      ma = new Chess(m.after).isCheckmate()
        ? 0
        : t1?.mate != null
          ? -t1.mate
          : null; // mate sesudah langkah, dari sisi pemain yang melangkah
    const inp = {
      m,
      isBest: m.lan === ls[0].move,
      loss: l,
      before: a,
      after: b,
      prevLoss: prev ?? 0,
      prevLabel,
      mateBefore: ls[0].mate ?? null,
      mateAfter: ma,
      recap: i > 0 && !!m.captured && line[i - 1].to === m.to,
      pv: [m.lan, ...(cache[m.after]?.[0]?.pv ?? [])],
      gap: ls[1] ? win(ls[0].cp) - win(ls[1].cp) : 0,
      book: start === START && !!book?.has(key),
    };
    return {
      g: grade(inp),
      best: play(m.before, ls[0].move).san,
      dbg: DEBUG ? explain(inp) : undefined,
    };
  }
  const grades: ReturnType<typeof judge>[] = []; // berurutan: label 'miss'/'great' butuh label langkah lawan sebelumnya
  line.forEach((_, i) => grades.push(judge(i, grades[i - 1]?.g)));
  function push(m: Move) {
    setBest(false);
    if (line[ply]?.lan === m.lan) return setPly(ply + 1);
    setLine([...line.slice(0, ply), m]);
    setPly(ply + 1);
  }
  const step = (d: number) => {
    setBest(false);
    setPly((p) => Math.min(line.length, Math.max(0, p + d)));
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (phase !== "rev") return;
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [line.length, phase]);
  useEffect(() => {
    document.querySelector(".side")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, [phase]);
  useEffect(() => {
    // geser isi tabel saja; scrollIntoView ikut menggeser seluruh halaman
    const box = document.querySelector<HTMLElement>(".mt");
    if (!box) return;
    const on = box.querySelector<HTMLElement>(".on");
    if (!on) {
      box.scrollTop = 0;
      return;
    }
    const b = box.getBoundingClientRect(),
      r = on.getBoundingClientRect();
    if (r.top < b.top) box.scrollTop -= b.top - r.top;
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
  }, [ply, phase]);
  const split = line.findIndex((m, i) => m.lan !== game[i]?.lan);
  const branched = game.length > 0 && split >= 0;
  const cur = ply ? grades[ply - 1] : undefined;
  const w = whiteWin(fen) ?? 50;
  const startFull = +start.split(" ")[5] || 1,
    off = start.split(" ")[1] === "b" ? 1 : 0;
  const done =
    game.length > 0
      ? game
          .map((m) => m.after)
          .concat(start)
          .filter((f) => cache[f] || new Chess(f).isGameOver()).length
      : 0;
  const total = game.length + 1,
    ready = game.length > 0 && done >= total;
  const wins = ready
    ? [start, ...game.map((m) => m.after)].map((f) => whiteWin(f) ?? 50)
    : [];

  // ----- pemain -----
  const meC: "w" | "b" = side === "black" ? "b" : "w",
    oppC: "w" | "b" = meC === "w" ? "b" : "w";
  const pl = (c: "w" | "b"): Player =>
    players?.[c] ?? { name: t(c === "w" ? "whiteName" : "blackName") };
  const pic = (p: Player) => p.avatar || AV[p.name.toLowerCase()];
  const strip = (c: "w" | "b") => {
    if (!players) return null;
    const p = pl(c),
      a = cap(fen, c),
      b = cap(fen, c === "w" ? "b" : "w"),
      d = a.sc - b.sc;
    return (
      <div className="pl pl2">
        <Avatar name={p.name} url={pic(p)} />
        <div>
          <b>{p.name}</b>
          {p.rating !== undefined && <span className="mut"> ({p.rating})</span>}
          <span className="cp">
            {a.h}
            {d > 0 && <em>+{d}</em>}
          </span>
        </div>
      </div>
    );
  };
  const acc = (c: "w" | "b") =>
    gameAccuracy(wins, ((c === "w" ? 0 : 1) ^ off) as 0 | 1).toFixed(1);
  const count = (c: "w" | "b", k: G) =>
    branched
      ? 0
      : grades.filter((x, i) => x?.g === k && line[i].color === c).length;

  // ----- bagikan ulasan (hanya partai asli, bukan variasi) -----
  const [copied, setCopied] = useState(false);
  const report = (): Report => ({
    white: pl("w").name,
    black: pl("b").name,
    acc: [acc("w"), acc("b")],
    order: ORDER,
    start: start === START ? undefined : start,
    // hasil hanya bisa dipastikan dari papan (skakmat/remis); menyerah atau waktu habis tidak diketahui
    result: (() => {
      const e = new Chess(line[line.length - 1].after);
      if (e.isCheckmate()) return e.turn() === "w" ? "0-1" : "1-0";
      return e.isDraw() ? "1/2-1/2" : undefined;
    })(),
    moves: line.map((m, i) => ({
      no: startFull + Math.floor((off + i) / 2),
      color: m.color,
      san: m.san,
      g: grades[i]!.g,
      best: grades[i]!.best,
      before: mover(m.before, m.color)!,
      after: mover(m.after, m.color)!,
    })),
  });
  const fileName = () =>
    `ulasan_${pl("w").name}_vs_${pl("b").name}`.replace(/[^\p{L}\p{N}_-]+/gu, "_");
  const copyText = async () => {
    const s = toText(report(), t);
    try {
      await navigator.clipboard.writeText(s);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard tidak tersedia (mis. dibuka lewat http di HP): simpan sebagai file
      download(new Blob([s], { type: "text/plain" }), fileName() + ".txt");
    }
  };
  const savePng = async () =>
    download(await toPng(report(), t), fileName() + ".png");

  const savePgn = () =>
    download(
      new Blob([toPgn(report())], { type: "application/x-chess-pgn" }),
      fileName() + ".pgn",
    );

  // ----- komentar & evaluasi -----
  const evText = (() => {
    const l = cache[fen]?.[0];
    if (!l) return "";
    const c = g.turn() === "w" ? l.cp : -l.cp;
    return Math.abs(c) >= 10000
      ? `${c > 0 ? "+" : "−"}#`
      : `${c > 0 ? "+" : c < 0 ? "−" : ""}${Math.abs(c / 100).toFixed(2)}`;
  })();
  const seek = (e: React.MouseEvent<SVGSVGElement>) => {
    if (branched) return;
    const r = e.currentTarget.getBoundingClientRect();
    setPly(Math.round(((e.clientX - r.left) / r.width) * (wins.length - 1)));
  };
  // baris tabel langkah: [putih, hitam] berisi indeks ke `line`
  const rows: { no: number; c: (number | null)[] }[] = [];
  line.forEach((_, i) => {
    const o = off + i,
      col = o % 2;
    if (col === 0 || !rows.length)
      rows.push({ no: startFull + Math.floor(o / 2), c: [null, null] });
    rows[rows.length - 1].c[col] = i;
  });

  const board = (
    <div className="bw">
      <div className="ev-v">
        <b style={{ height: `${w}%` }} />
      </div>
      <div>
        <Board
          free
          fen={fen}
          side={flip ? "black" : "white"}
          locked={phase === "sum" || g.isGameOver() || (bot && !mine)}
          last={last && [last.from, last.to]}
          badge={
            phase === "rev" && cur ? { sq: last!.to, g: cur.g } : undefined
          }
          arrows={
            best && topMove
              ? [
                  {
                    orig: topMove.slice(0, 2) as Key,
                    dest: topMove.slice(2, 4) as Key,
                    brush: "green",
                  },
                ]
              : []
          }
          onMove={(f, to) => push(play(fen, f + to))}
        />
      </div>
    </div>
  );

  const nav = (cls: string) => (
    <div className={`nav4 ${cls}`}>
      <button
        className="btn"
        aria-label={t("toStart")}
        disabled={!ply}
        onClick={() => setPly(0)}
      >
        ⏮
      </button>
      <button
        className="btn"
        aria-label={t("prev")}
        disabled={!ply}
        onClick={() => step(-1)}
      >
        ◀
      </button>
      <button
        className="btn"
        aria-label={t("nextMove")}
        disabled={ply >= line.length}
        onClick={() => step(1)}
      >
        ▶
      </button>
      <button
        className="btn"
        aria-label={t("toEnd")}
        disabled={ply >= line.length}
        onClick={() => setPly(line.length)}
      >
        ⏭
      </button>
    </div>
  );

  const summary = (
    <>
      {!ready ? (
        <div className="panel">
          <b>
            {t("analysing")} {done}/{total}
          </b>
          <progress max={total} value={done} />
        </div>
      ) : (
        <div className="panel sum">
          <div className="sg">
            <span>{t("player")}</span>
            {[meC, oppC].map((c, i) => {
              const p = pl(c);
              return (
                <div key={c} className="sgp" style={{ gridColumn: i ? 4 : 2 }}>
                  <Avatar name={p.name} url={pic(p)} size={52} />
                  <small>{p.name}</small>
                </div>
              );
            })}
          </div>
          <div className="sg">
            <span>{t("accLabel")}</span>
            {[meC, oppC].map((c, i) => (
              <b
                key={c}
                className={`acc ${c}`}
                style={{ gridColumn: i ? 4 : 2 }}
              >
                {acc(c)}
              </b>
            ))}
          </div>
          <hr />
          {ORDER.map((k) => {
            const a = count(meC, k),
              b = count(oppC, k);
            return (
              <div className="sg row" key={k}>
                <span>{t("g_" + k)}</span>
                <b className={a ? "" : "z"}>{a}</b>
                <Badge g={k} />
                <b className={b ? "" : "z"}>{b}</b>
              </div>
            );
          })}
          {!branched && grades.every(Boolean) && (
            <div className="row" style={{ flexWrap: "wrap" }}>
              <button className="btn" style={{ flex: 1, background: "var(--bg)" }} onClick={savePgn}>
                {t("savePgn")}
              </button>
              <button className="btn" style={{ flex: 1, background: "var(--bg)" }} onClick={copyText}>
                {t(copied ? "copied" : "copyText")}
              </button>
              <button className="btn" style={{ flex: 1, background: "var(--bg)" }} onClick={savePng}>
                {t("savePng")}
              </button>
            </div>
          )}
        </div>
      )}
      <button
        className="cta"
        disabled={!ready}
        onClick={() => {
          setPhase("rev");
          setPly(0);
        }}
      >
        {t("startReview")}
      </button>
    </>
  );

  const review = (
    <div className="rv">
      <div className="coach" role="status">
        <div className="cbub">
          {cur ? (
            <>
              <b>
                <Badge g={cur.g} /> {last!.san}
              </b>{" "}
              <span>{t("g_" + cur.g)}</span>
              <span className="ev">{evText}</span>
            </>
          ) : ply ? (
            <b>{t("checking")}</b>
          ) : (
            <b>{game.length ? t("pressNext") : t("freeHint")}</b>
          )}
          {cur && !["best", "brilliant", "great", "book"].includes(cur.g) && (
            <p>
              {t("bestWas")} <b>{cur.best}</b>
            </p>
          )}
          {g.isGameOver() && <p>{t("over")}</p>}
          {DEBUG && cur?.dbg && (
            <pre style={{ fontSize: 11, whiteSpace: "pre-wrap" }}>
              {JSON.stringify(cur.dbg, null, 1)}
            </pre>
          )}
        </div>
      </div>
      <div className="row">
        <button className="btn" onClick={() => setBest(!best)}>
          <Icon k="bulb" />
          {t("showBest")}
        </button>
        <button
          className="btn"
          disabled={
            !cur || ["best", "brilliant", "great", "book"].includes(cur.g)
          }
          onClick={() => step(-1)}
        >
          {t("retry")}
        </button>
        <button
          className="btn main"
          disabled={ply >= line.length}
          onClick={() => step(1)}
        >
          <Icon k="next" />
          {t("nextMove")}
        </button>
      </div>
      <div className="panel table mt">
        {rows.map((r, k) => (
          <div className="mr" key={k}>
            <span className="no">{r.no}.</span>
            {[0, 1].map((col) => {
              const i = r.c[col];
              return i == null ? (
                <span key={col} />
              ) : (
                <button
                  key={col}
                  className={i === ply - 1 ? "on" : ""}
                  onClick={() => setPly(i + 1)}
                >
                  {grades[i] && <Badge g={grades[i]!.g} />}
                  {line[i].san}
                </button>
              );
            })}
          </div>
        ))}
        {!line.length && <p>{t("freeHint")}</p>}
      </div>
      {ready && (
        <svg
          className="rvg"
          viewBox="0 0 100 30"
          preserveAspectRatio="none"
          role="img"
          aria-label={t("graph")}
          onClick={seek}
          style={{ cursor: branched ? "default" : "pointer" }}
        >
          <rect width="100" height="30" fill="#343c4a" />
          <polygon
            fill="#fff"
            points={`0,30 ${wins.map((v, i) => `${(i / (wins.length - 1)) * 100},${30 - v * 0.3}`).join(" ")} 100,30`}
          />
          {!branched && (
            <line
              x1={(ply / (wins.length - 1)) * 100}
              x2={(ply / (wins.length - 1)) * 100}
              y1="0"
              y2="30"
              stroke="#2952e3"
            />
          )}
        </svg>
      )}
      <div className="row">
        <button className="btn" onClick={() => setFlip(!flip)}>
          {t("flip")}
        </button>
        <button
          className={`btn ${bot ? "main" : ""}`}
          aria-pressed={bot}
          onClick={() => setBot(!bot)}
        >
          {t("botReply")}
        </button>
        {game.length > 0 && (
          <button
            className="btn"
            onClick={() => {
              setPhase("sum");
              setPly(0);
            }}
          >
            {t("summary")}
          </button>
        )}
        {branched && (
          <button
            className="btn main"
            onClick={() => {
              setLine(game);
              setPly(Math.min(split, game.length));
            }}
          >
            {t("backGame")}
          </button>
        )}
      </div>
      {nav("ns")}
    </div>
  );

  return (
    <>
      <Head title={t("analysis")} back={back} />
      <div className="split">
        <div className="left">
          {strip(flip ? "w" : "b")}
          {board}
          {strip(flip ? "b" : "w")}
          {phase === "rev" && nav("nl")}
        </div>
        <div className="side">{phase === "sum" ? summary : review}</div>
      </div>
    </>
  );
}
