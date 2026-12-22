import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Chess } from "chess.js";
import Explore, { Free } from "./Explore";
import { Head, Icon, Avatar } from "./ui";
import { AV } from "./players";
import type { Player } from "./players";

const API = "https://api.chess.com/pub/";
const LIMIT = 30; // jumlah partai terakhir yang diambil
const DRAW = [
  "agreed",
  "repetition",
  "stalemate",
  "insufficient",
  "50move",
  "timevsinsufficient",
];
type Row = {
  pgn: string;
  w: string;
  wr: number;
  b: string;
  br: number;
  ws: number;
  bs: number;
  me: "w" | "b";
  tc: string;
  cls: string;
  acc?: { white?: number; black?: number };
  n: number;
  d: number;
};
type Status = "idle" | "load" | "ok" | "empty" | "nouser" | "limit" | "network";
const score = (r: string) => (r === "win" ? 1 : DRAW.includes(r) ? 0.5 : 0);
const get = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok)
    throw new Error(
      r.status === 429 ? "limit" : r.status === 404 ? "nouser" : "network",
    );
  return r.json();
};

export default function Review({
  initial,
  back,
}: {
  initial: string;
  back: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [pgn, setPgn] = useState(initial);
  const [user, setUser] = useState("");
  const [games, setGames] = useState<Row[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [av, setAv] = useState<Record<string, string>>({ ...AV });
  const [error, setError] = useState("");
  const [free, setFree] = useState<Free | null>(null);
  const req = useRef(0);

  function tcText(x: any) {
    const tc = String(x.time_control);
    if (tc.includes("/")) return t("tcDaily");
    const [b, inc] = tc.split("+"),
      m = +b / 60;
    return m >= 1
      ? `${Number.isInteger(m) ? m : m.toFixed(1)}${inc ? "+" + inc : " " + t("tcMin")}`
      : `${b} ${t("tcSec")}`;
  }
  function norm(x: any, u: string): Row {
    let n = 0;
    try {
      const c = new Chess();
      c.loadPgn(x.pgn);
      n = Math.ceil(c.history().length / 2);
    } catch {}
    return {
      pgn: x.pgn,
      w: x.white.username,
      wr: x.white.rating,
      b: x.black.username,
      br: x.black.rating,
      ws: score(x.white.result),
      bs: score(x.black.result),
      me: x.white.username.toLowerCase() === u ? "w" : "b",
      tc: tcText(x),
      cls: x.time_class || "",
      acc: x.accuracies,
      n,
      d: (x.end_time || 0) * 1000,
    };
  }
  async function fetchGames() {
    const u = user.trim().toLowerCase();
    if (!u) return;
    const id = ++req.current;
    setError("");
    setGames([]);
    setStatus("load");
    try {
      const { archives } = await get(
        `${API}player/${encodeURIComponent(u)}/games/archives`,
      );
      let gs: any[] = [];
      for (let i = archives.length - 1; i >= 0 && gs.length < LIMIT; i--) {
        const data = await get(archives[i]);
        gs = gs.concat(
          data.games
            .filter(
              (x: any) => x.pgn && x.rules === "chess" && x.white && x.black,
            )
            .reverse(),
        );
      }
      if (id !== req.current) return;
      gs = gs.slice(0, LIMIT);
      if (!gs.length) return setStatus("empty");
      setGames(gs.map((x) => norm(x, u)));
      setStatus("ok");
      // daftar tampil dulu; foto profil menyusul
      const names = [
        ...new Set(gs.flatMap((x) => [x.white.username, x.black.username])),
      ] as string[];
      names
        .filter((n) => !(n.toLowerCase() in AV))
        .forEach((n) => {
          const k = n.toLowerCase();
          get(`${API}player/${encodeURIComponent(k)}`)
            .then((p) => {
              AV[k] = p.avatar || "";
              setAv({ ...AV });
            })
            .catch(() => {});
        });
    } catch (e) {
      if (id !== req.current) return;
      const m = (e as Error).message;
      setStatus(
        m === "nouser" ? "nouser" : m === "limit" ? "limit" : "network",
      );
    }
  }
  function open(
    text: string,
    me: "w" | "b" = "w",
    players?: { w: Player; b: Player },
  ) {
    const g = new Chess();
    try {
      g.loadPgn(text);
    } catch {
      return setError(t("badpgn"));
    }
    const game = g.history({ verbose: true });
    if (!game.length) return setError(t("badpgn"));
    if (!players) {
      // PGN tempel: ambil nama, rating dan foto dari header kalau ada
      const h = g.getHeaders(),
        nm = (v: string | undefined, k: string) => (v && v !== "?" ? v : t(k));
      const url = (v?: string) =>
        v && !v.includes("noavatar") ? v : undefined;
      players = {
        w: {
          name: nm(h.White, "whiteName"),
          rating: +(h.WhiteElo || 0) || undefined,
          avatar: url(h.WhiteUrl),
        },
        b: {
          name: nm(h.Black, "blackName"),
          rating: +(h.BlackElo || 0) || undefined,
          avatar: url(h.BlackUrl),
        },
      };
    }
    setError("");
    setFree({
      start: game[0].before,
      game,
      side: me === "b" ? "black" : "white",
      players,
    });
  }
  // Ekspor partai yang punya angka akurasi chess.com (dari API) untuk dipakai kalibrasi
  const withAcc = games.filter(
    (x) => x.acc && (x.acc.white != null || x.acc.black != null),
  );
  function exportCal() {
    const rows = withAcc.map((x) => ({
      white: x.w,
      black: x.b,
      whiteElo: x.wr,
      blackElo: x.br,
      timeClass: x.cls,
      acc: x.acc,
      pgn: x.pgn,
    }));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(rows, null, 1)], { type: "application/json" }),
    );
    a.download = "kalibrasi.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  if (free) return <Explore {...free} back={() => setFree(null)} />;

  const lang = i18n.language === "id" ? "id-ID" : "en-US";
  const player = (c: "w" | "b", name: string, rating: number) => (
    <div className="gp">
      <i className={`sqc ${c}`} />
      <Avatar name={name} url={av[name.toLowerCase()]} />
      <b>{name}</b>
      <span className="mut">({rating})</span>
    </div>
  );
  const row = (x: Row, i: number) => {
    const mine = x.me === "w" ? x.ws : x.bs,
      k = mine === 1 ? "ok" : mine === 0.5 ? "dr" : "bad",
      sym = mine === 1 ? "+" : mine === 0.5 ? "=" : "−";
    const sc = (c: "w" | "b", v: number) => (
      <div>
        <span className="sc">{v === 0.5 ? "½" : v}</span>
        <i className={`rb ${x.me === c ? k : "hid"}`}>
          {x.me === c ? sym : ""}
        </i>
      </div>
    );
    return (
      <button
        className="gc"
        key={i}
        onClick={() =>
          open(x.pgn, x.me, {
            w: { name: x.w, rating: x.wr },
            b: { name: x.b, rating: x.br },
          })
        }
        aria-label={`${x.w} vs ${x.b}`}
      >
        <span className={`gtc ${x.cls}`}>
          <Icon k="clock" />
          {x.tc}
        </span>
        <div className="gmid">
          {player("w", x.w, x.wr)}
          {player("b", x.b, x.br)}
          <div className="gmeta">
            {x.n > 0 && `${x.n} ${t("movesUnit")} · `}
            {x.d > 0 &&
              new Date(x.d).toLocaleDateString(lang, {
                day: "numeric",
                month: "short",
              })}
            {x.acc &&
              ` · ${t("accLabel")} ${x.acc.white ?? "–"} / ${x.acc.black ?? "–"}`}
          </div>
        </div>
        <div className="gres">
          {sc("w", x.ws)}
          {sc("b", x.bs)}
        </div>
      </button>
    );
  };

  return (
    <>
      <Head title={t("review")} back={back} />
      <div className="sr">
        <input
          className="field"
          placeholder={t("username")}
          value={user}
          autoCapitalize="off"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setUser(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") fetchGames();
          }}
        />
        <button
          className="btn main"
          disabled={!user.trim() || status === "load"}
          onClick={fetchGames}
        >
          {t("fetch")}
        </button>
      </div>
      {status === "load" && (
        <>
          <div className="banner" role="status" style={{ marginTop: 14 }}>
            <span className="spin" />
            <div>
              {t("fetching")}
              <small>{user.trim()}</small>
            </div>
          </div>
          <div className="list">
            {[0, 1, 2].map((i) => (
              <div className="gc" key={i}>
                <div className="sk" style={{ width: "100%", height: 64 }} />
              </div>
            ))}
          </div>
        </>
      )}
      {(status === "nouser" || status === "limit" || status === "network") && (
        <div className="banner err" role="alert" style={{ marginTop: 14 }}>
          <Icon k="alert" />
          <div>{t(status)}</div>
          {status !== "nouser" && (
            <button
              className="btn"
              style={{ padding: "8px 16px" }}
              onClick={fetchGames}
            >
              {t("retry")}
            </button>
          )}
        </div>
      )}
      {status === "empty" && (
        <div className="empty">
          <span className="av">
            <Icon k="clock" />
          </span>
          <b>{t("nogames")}</b>
        </div>
      )}
      {status === "ok" && (
        <>
          <h2>
            {t("gameHistory")} <span className="mut">({games.length})</span>
          </h2>
          <div className="list">{games.map(row)}</div>
          {withAcc.length > 0 && (
            <button
              className="btn"
              style={{ display: "block", margin: "10px auto 0" }}
              onClick={exportCal}
            >
              {t("exportCal")} ({withAcc.length})
            </button>
          )}
        </>
      )}
      <h2>PGN</h2>
      <textarea
        className="field"
        rows={6}
        value={pgn}
        onChange={(e) => setPgn(e.target.value)}
        placeholder="1. e4 e5 2. Nf3 …"
      />
      <button className="cta" disabled={!pgn.trim()} onClick={() => open(pgn)}>
        {t("openGame")}
      </button>
      <label
        className="btn"
        style={{
          display: "block",
          textAlign: "center",
          marginTop: 10,
          cursor: "pointer",
        }}
      >
        {t("uploadPgn")}
        <input
          type="file"
          accept=".pgn,.txt,text/plain"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            const text = await f.text();
            setPgn(text);
            open(text);
          }}
        />
      </label>
      {error && (
        <div className="panel bad" role="alert">
          {error}
        </div>
      )}
    </>
  );
}
