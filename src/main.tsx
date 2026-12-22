import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { useTranslation } from "react-i18next";
import "./i18n";
import Play from "./Play";
import Puzzles from "./Puzzles";
import Board from "./Board";
import Opening from "./Opening";
import Review from "./Review";
import Friend from "./Friend";
import { parseTc } from "./clock";
import Setup, { Cfg, initCfg, botName, botIndex, levelKey } from "./Setup";
import Endgame from "./Endgame";
import { Head, Icon, Item } from "./ui";
import "@lichess-org/chessground/assets/chessground.base.css";
import "@lichess-org/chessground/assets/chessground.brown.css";
import "@lichess-org/chessground/assets/chessground.cburnett.css";
import "./mockup.css";
import "./style.css";

document.documentElement.dataset.t = matchMedia("(prefers-color-scheme: dark)")
  .matches
  ? "dark"
  : "light";
type Screen =
  | "home"
  | "setup"
  | "game"
  | "puzzle"
  | "review"
  | "opening"
  | "friend"
  | "endgame"
  | "main"
  | "learn";

function App() {
  const { t } = useTranslation();
  const [s, go] = useState<Screen>("home");
  const [cfg, setCfg] = useState<Cfg>(initCfg),
    [me, setMe] = useState<"w" | "b">("w");
  const up = (p: Partial<Cfg>) => setCfg((c) => ({ ...c, ...p }));
  const result = (r: "win" | "loss" | "draw") =>
    setCfg((c) => {
      let { adW, adL, elo, done } = c;
      if (c.mode === 2 && r === "win" && !done.includes(botIndex(c)))
        done = [...done, botIndex(c)];
      if (c.mode === 1 && c.adOn && !c.max) {
        if (r === "win") {
          adW++;
          adL = 0;
          if (adW >= 3) {
            elo = Math.min(3000, elo + 50);
            adW = 0;
          }
        } else if (r === "loss") {
          adL++;
          adW = 0;
          if (adL >= 3) {
            elo = Math.max(100, elo - 50);
            adL = 0;
          }
        } else {
          adW = 0;
          adL = 0;
        }
      }
      return { ...c, adW, adL, elo, done };
    });
  const [pgn, setPgn] = useState("");
  const home = () => go("home");
  return (
    <>
      <main data-s={s}>
        {s === "home" && (
          <>
            <Head title="EvilChessy" />
            <div className="hero">
              <Board
                fen="r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1"
                side="white"
                locked
                onMove={() => {}}
              />
              <h3>{t("daily")}</h3>
              <p>{t("dailySub")}</p>
              <button className="cta" onClick={() => go("puzzle")}>
                {t("solve")}
              </button>
            </div>
            <h2>{t("what")}</h2>
            <div className="list">
              <Item
                k="play"
                title={t("play")}
                sub={t("playSub")}
                onClick={() => go("setup")}
              />
              <Item
                k="book"
                title={t("puzzle")}
                sub={t("puzzleSub")}
                onClick={() => go("puzzle")}
              />
              <Item
                k="book"
                title="Opening"
                sub={t("openingSub")}
                onClick={() => go("opening")}
              />
              <Item
                k="search"
                title={t("review")}
                sub={t("reviewSub")}
                onClick={() => {
                  setPgn("");
                  go("review");
                }}
              />
              <Item
                k="book"
                title="Endgame"
                sub={t("endgameSub")}
                onClick={() => go("endgame")}
              />
              <Item
                k="users"
                title={t("friend")}
                sub={t("friendSub")}
                onClick={() => go("friend")}
              />
            </div>
          </>
        )}
        {s === "main" && (
          <>
            <Head title={t("playTab")} back={home} />
            <div className="list">
              <Item
                k="play"
                title={t("play")}
                sub={t("playSub")}
                onClick={() => go("setup")}
              />
              <Item
                k="users"
                title={t("friend")}
                sub={t("friendSub")}
                onClick={() => go("friend")}
              />
            </div>
          </>
        )}
        {s === "learn" && (
          <>
            <Head title={t("learnTab")} back={home} />
            <div className="list">
              <Item
                k="bolt"
                title={t("puzzle")}
                sub={t("puzzleSub")}
                onClick={() => go("puzzle")}
              />
              <Item
                k="book"
                title="Opening"
                sub={t("openingSub")}
                onClick={() => go("opening")}
              />
              <Item
                k="book"
                title="Endgame"
                sub={t("endgameSub")}
                onClick={() => go("endgame")}
              />
            </div>
          </>
        )}
        {s === "setup" && (
          <Setup
            c={cfg}
            up={up}
            back={() => go("main")}
            start={() => {
              setMe(
                cfg.col === 0
                  ? "w"
                  : cfg.col === 1
                    ? "b"
                    : Math.random() < 0.5
                      ? "w"
                      : "b",
              );
              go("game");
            }}
          />
        )}
        {s === "game" && (
          <Play
            elo={cfg.max ? 3050 : cfg.elo}
            me={me}
            coach={cfg.coach}
            tc={parseTc(cfg.tk, cfg.tc)}
            bot={botName(cfg)}
            level={t(levelKey(cfg))}
            onResult={result}
            back={() => go("setup")}
            review={(x) => {
              setPgn(x);
              go("review");
            }}
          />
        )}
        {s === "review" && <Review initial={pgn} back={home} />}
        {s === "friend" && (
          <Friend
            back={() => go("main")}
            review={(x) => {
              setPgn(x);
              go("review");
            }}
          />
        )}
        {s === "endgame" && <Endgame back={() => go("learn")} />}
        {s === "opening" && <Opening back={() => go("learn")} />}
        {s === "puzzle" && <Puzzles back={() => go("learn")} />}
      </main>
      <nav>
        {(
          [
            ["home", "home", "home", ["home"]],
            ["main", "play", "playTab", ["main", "setup", "game", "friend"]],
            ["review", "search", "reviewTab", ["review"]],
            [
              "learn",
              "book",
              "learnTab",
              ["learn", "puzzle", "opening", "endgame"],
            ],
          ] as const
        ).map(([to, icon, label, on]) => (
          <button
            key={to}
            className={(on as readonly string[]).includes(s) ? "on" : ""}
            onClick={() => go(to)}
          >
            <Icon k={icon} />
            {t(label)}
          </button>
        ))}
      </nav>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
