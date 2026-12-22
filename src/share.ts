// Bagikan hasil ulasan sebagai teks (salin) atau gambar PNG.
import type { G } from "./scoring";
import { COL, TXT } from "./ui";

export type ReportMove = {
  no: number;
  color: "w" | "b";
  san: string;
  g: G;
  best: string; // langkah terbaik menurut engine
  before: number; // peluang menang pemain yang melangkah (%)
  after: number;
};
export type Report = {
  white: string;
  black: string;
  acc: [string, string]; // [putih, hitam]
  order: G[];
  moves: ReportMove[];
  start?: string; // FEN awal, hanya kalau bukan posisi standar
  result?: string;
};
type Tr = (key: string) => string;

const count = (r: Report, c: "w" | "b", g: G) =>
  r.moves.filter((m) => m.color === c && m.g === g).length;
const num = (m: ReportMove) => `${m.no}${m.color === "w" ? "." : "..."}`;

export function toText(r: Report, t: Tr) {
  return [
    `${r.white} vs ${r.black}`,
    `${t("accLabel")}: ${r.acc[0]} - ${r.acc[1]}`,
    "",
    ...r.order.map(
      (g) => `${t("g_" + g)}: ${count(r, "w", g)} - ${count(r, "b", g)}`,
    ),
    "",
    // label memakai kode tetap (blunder, miss, ...) supaya bisa dibaca ulang oleh skrip kalibrasi
    "no san | label | best | win% before>after",
    ...r.moves.map(
      (m) =>
        `${num(m)} ${m.san} | ${m.g} | ${m.best} | ${m.before.toFixed(1)}>${m.after.toFixed(1)}`,
    ),
  ].join("\n");
}

export function toPng(r: Report, t: Tr) {
  const W = 720,
    pad = 32,
    rowH = 30;
  // pasangan langkah [putih, hitam] per nomor
  const rows: { no: number; w?: ReportMove; b?: ReportMove }[] = [];
  for (const m of r.moves) {
    let row = rows[rows.length - 1];
    if (!row || row.no !== m.no) rows.push((row = { no: m.no }));
    row[m.color] = m;
  }
  const H = 150 + r.order.length * rowH + 40 + rows.length * rowH + pad;
  const cv = document.createElement("canvas"),
    scale = 2;
  cv.width = W * scale;
  cv.height = H * scale;
  const x = cv.getContext("2d")!;
  x.scale(scale, scale);
  x.fillStyle = "#fff";
  x.fillRect(0, 0, W, H);
  x.textBaseline = "middle";

  const text = (
    s: string,
    px: number,
    py: number,
    o: { size?: number; bold?: boolean; color?: string; align?: CanvasTextAlign; max?: number } = {},
  ) => {
    x.font = `${o.bold ? 700 : 400} ${o.size ?? 15}px system-ui, sans-serif`;
    x.fillStyle = o.color ?? "#121722";
    x.textAlign = o.align ?? "left";
    x.fillText(s, px, py, o.max);
  };
  const dot = (g: G, px: number, py: number) => {
    x.beginPath();
    x.arc(px, py, 11, 0, Math.PI * 2);
    x.fillStyle = COL[g];
    x.fill();
    const icon: Partial<Record<G, string>> = { best: "★", excellent: "👍", good: "✓", book: "B", miss: "✕" };
    text(TXT[g] ?? icon[g] ?? "", px, py + 1, { size: 12, bold: true, color: "#fff", align: "center" });
  };

  const cw = 430,
    cb = 590;
  text(r.white, cw, 36, { bold: true, align: "center", max: 150 });
  text(r.black, cb, 36, { bold: true, align: "center", max: 150 });
  text(t("accLabel"), pad, 84, { bold: true, color: "#667085" });
  text(r.acc[0], cw, 84, { size: 28, bold: true, align: "center" });
  text(r.acc[1], cb, 84, { size: 28, bold: true, align: "center" });

  let y = 135;
  for (const g of r.order) {
    text(t("g_" + g), pad, y, { color: "#667085" });
    text(String(count(r, "w", g)), cw, y, { bold: true, align: "center" });
    dot(g, (cw + cb) / 2, y);
    text(String(count(r, "b", g)), cb, y, { bold: true, align: "center" });
    y += rowH;
  }
  x.fillStyle = "#e4e8ee";
  x.fillRect(pad, y, W - pad * 2, 1);
  y += 30;

  const move = (m: ReportMove, px: number) => {
    dot(m.g, px + 11, y);
    text(m.san, px + 30, y, { bold: true, max: 80 });
    text(t("g_" + m.g), px + 115, y, { size: 13, color: "#667085", max: 175 });
  };
  for (const row of rows) {
    text(`${row.no}.`, pad, y, { color: "#667085" });
    if (row.w) move(row.w, 75);
    if (row.b) move(row.b, 390);
    y += rowH;
  }
  return new Promise<Blob>((res, rej) =>
    cv.toBlob((b) => (b ? res(b) : rej(new Error("png"))), "image/png"),
  );
}

export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Kode NAG sama seperti PGN ulasan chess.com. Label lain cukup ditulis di komentar.
const NAG: Partial<Record<G, number>> = {
  great: 1,
  mistake: 2,
  brilliant: 3,
  blunder: 4,
  inaccuracy: 6,
  miss: 9,
};

export function toPgn(r: Report) {
  const esc = (s: string) => s.replace(/["\\]/g, "\\$&");
  const head = [
    `[White "${esc(r.white)}"]`,
    `[Black "${esc(r.black)}"]`,
    `[WhiteAccuracy "${r.acc[0]}"]`,
    `[BlackAccuracy "${r.acc[1]}"]`,
    ...(r.start ? [`[SetUp "1"]`, `[FEN "${r.start}"]`] : []),
    ...(r.result ? [`[Result "${r.result}"]`] : []),
  ];
  const body = r.moves.map((m) => {
    const nag = NAG[m.g] ? ` $${NAG[m.g]}` : "";
    return `${num(m)} ${m.san}${nag} {${m.g}; best ${m.best}; ${m.before.toFixed(1)}>${m.after.toFixed(1)}}`;
  });
  return `${head.join("\n")}\n\n${body.join("\n")} ${r.result ?? "*"}\n`;
}
