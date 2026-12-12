// ロードマップの丸に入れるアイコン。16×16 のドット絵で、1文字が1ドット（. は空白）。
// 文字列は固定なので、innerHTML で入れて安全。

const PALETTE = {
  k: "#05080a", // 輪郭
  w: "#dad6c8", // 骨色
  g: "#8a948f", // 灰
  d: "#46524f", // 暗い灰
  r: "#d9473b", // 赤
  R: "#7d2420", // 暗い赤
  G: "#62e8a4", // 緑
  H: "#2a8a62", // 暗い緑
  y: "#e0b24a", // 黄
  Y: "#8a6a22", // 暗い黄
  c: "#6fc1d9", // 青緑
  C: "#3a6a80", // 暗い青緑
};

const SPRITES = {
  // 生命維持装置（緑に光るカプセル）
  core: [
    "................",
    "....dddddddd....",
    "...dggggggggd...",
    "..dgkkkkkkkkgd..",
    "..dgkGGGGGGkgd..",
    "..dgkGHHHHGkgd..",
    "..dgkGHGGHGkgd..",
    "..dgkGHHHHGkgd..",
    "..dgkGGGGGGkgd..",
    "..dgkkkkkkkkgd..",
    "..dggggggggggd..",
    "..dgrggggggygd..",
    "..dddddddddddd..",
    ".dkkkkkkkkkkkkd.",
    ".dkddddddddddkd.",
    ".kkkkkkkkkkkkkk.",
  ],
  // スパナ（赤いグリップ）
  tool: [
    "........kkk..kk.",
    ".......kwwwkkwwk",
    "......kwwwwwwwwk",
    "......kwwwkkkkk.",
    ".......kwwwk....",
    ".......kwwgk....",
    "......kwwgk.....",
    ".....kwwgk......",
    "....kwwgk.......",
    "...krrgk........",
    "..krrrk.........",
    ".krrrk..........",
    ".krrk...........",
    "..kk............",
    "................",
    "................",
  ],
  // 通信アンテナ（赤い警告灯と電波）
  antenna: [
    "................",
    ".c..c..rr..c..c.",
    "c..c..rrrr..c..c",
    "c..c...rr...c..c",
    ".c..c..kk..c..c.",
    ".......kwk......",
    "......kwwwk.....",
    ".......kwk......",
    "......kwwwk.....",
    ".......kwk......",
    "......kwwwk.....",
    ".....kwwwwwk....",
    ".....kwkkkwk....",
    "....kwk...kwk...",
    "...kkk.....kkk..",
    "................",
  ],
  // 扉（青緑の窓と、黄色い取っ手）
  door: [
    "................",
    ".kkkkkkkkkkkkkk.",
    ".kddddddddddddk.",
    ".kdggggggggggdk.",
    ".kdgkkkkkkkkgdk.",
    ".kdgkccccccCgdk.",
    ".kdgkccccccCgdk.",
    ".kdgkkkkkkkkgdk.",
    ".kdggggggggggdk.",
    ".kdgggggggggydk.",
    ".kdggggggggggdk.",
    ".kdgyryryryrgdk.",
    ".kddddddddddddk.",
    ".kkkkkkkkkkkkkk.",
    "................",
    "................",
  ],
  // 人影（青緑のバイザーのヘルメット）
  figure: [
    "................",
    ".....kkkkkk.....",
    "....kwwwwwwk....",
    "...kwwwwwwwwk...",
    "...kwkkkkkkwk...",
    "...kwkccccCkwk..",
    "...kwkkkkkkwk...",
    "....kwwwwwwk....",
    ".....kkggkk.....",
    "....kkwwwwkk....",
    "...kwwwwwwwwk...",
    "..kwwrwwwwrwwk..",
    "..kwwwwwwwwwwk..",
    "..kwwwwwwwwwwk..",
    "..kkkkkkkkkkkk..",
    "................",
  ],
  // 端末（緑の文字と赤いカーソル）
  terminal: [
    "................",
    ".kkkkkkkkkkkkkk.",
    ".kddddddddddddk.",
    ".kdkkkkkkkkkkdk.",
    ".kdkGGGGGkkkkdk.",
    ".kdkkkkkkkkkkdk.",
    ".kdkGGGGGGGkkdk.",
    ".kdkkkkkkkkkkdk.",
    ".kdkGGGGkrrkkdk.",
    ".kdkkkkkkkkkkdk.",
    ".kddddddddddddk.",
    ".kkkkkkkkkkkkkk.",
    "......kddk......",
    ".....kddddk.....",
    "....kkkkkkkk....",
    "................",
  ],
  // 血
  blood: [
    ".......kk.......",
    ".......kr.......",
    "......krrk......",
    "......krrk......",
    ".....krrrrk.....",
    "....krrrrrrk....",
    "...krrrwrrrrk...",
    "...krrwrrrrrk...",
    "...krrrrrrrRk...",
    "...krrrrrrRRk...",
    "....krrrrRRk....",
    ".....krRRRk.....",
    "......kkkk......",
    ".r..........r...",
    "..R.......rr....",
    "................",
  ],
  // ナイフ（刃に血、黄色い鍔）
  knife: [
    ".......kk.......",
    "......kwwk......",
    "......kwwk......",
    ".....kwwwgk.....",
    ".....kwwwgk.....",
    ".....kwwwgk.....",
    ".....kwwrgk.....",
    ".....kwrrgk.....",
    ".....kwrrgk.....",
    ".....kwwwgk.....",
    "....kkkkkkkk....",
    "...kyyyyyyyyk...",
    "....kkkkkkkk....",
    ".....kddddk.....",
    ".....kddddk.....",
    ".....kkkkkk.....",
  ],
  // 小型艇（赤い翼、黄色い噴射）
  ship: [
    ".......kk.......",
    "......kwwk......",
    ".....kwwwwk.....",
    ".....kwwwwk.....",
    "....kwwccwwk....",
    "....kwwccwwk....",
    "....kwwwwwwk....",
    "...kwwwwwwwwk...",
    "..krkwwwwwwkrk..",
    ".krrkwwwwwwkrrk.",
    ".krrkwwwwwwkrrk.",
    ".kkkkkkkkkkkkkk.",
    "......kyyk......",
    ".....kyyyyk.....",
    "......kyyk......",
    ".......kk.......",
  ],
  // 緑のランプ
  lamp: [
    "................",
    "......kkkk......",
    ".....kddddk.....",
    "....kddddddk....",
    "...kGGGGGGGGk...",
    "..kGGwwGGGGGGk..",
    "..kGwGGGGGGGHk..",
    "..kGGGGGGGGGHk..",
    "..kGGGGGGGGHHk..",
    "..kGGGGGGGHHHk..",
    "...kGGGGGHHHk...",
    "....kkkkkkkk....",
    "...kddddddddk...",
    "...kgggggggdk...",
    "...kkkkkkkkkk...",
    "................",
  ],
};

// 同じ色が横に続く部分を1つの四角にまとめて、色ごとの path にする
function toPaths(rows) {
  const byColor = {};
  rows.forEach((row, y) => {
    for (const m of row.matchAll(/([^.])\1*/g)) (byColor[m[1]] ??= []).push(`M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`);
  });
  return Object.entries(byColor)
    .map(([key, d]) => `<path d="${d.join("")}" fill="${PALETTE[key]}"/>`)
    .join("");
}

export const iconSvg = (name) =>
  `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">${toPaths(SPRITES[name] ?? SPRITES.core)}</svg>`;
