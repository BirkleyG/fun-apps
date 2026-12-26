/* Turns any emoji into a die-cut sticker: thick white border, soft edge.
   Drawn once per emoji and reused by both the page and the battle canvas. */
const SIZE = 208;
const FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
const canvases = new Map();
const urls = new Map();

const blank = () => { const c = document.createElement("canvas"); c.width = SIZE; c.height = SIZE; return c; };

function tint(src, color) {
  const c = blank();
  const g = c.getContext("2d");
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = color;
  g.fillRect(0, 0, SIZE, SIZE);
  return c;
}

export function stickerCanvas(e) {
  if (canvases.has(e)) return canvases.get(e);
  const raw = blank();
  const g = raw.getContext("2d", { willReadFrequently: true });
  g.font = `136px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  const m = g.measureText(e);
  const up = m.actualBoundingBoxAscent;
  const down = m.actualBoundingBoxDescent;
  g.fillText(e, SIZE / 2, SIZE / 2 + (up - down) / 2);

  // Stand everything on roughly the same ground line, whatever its shape.
  const px = g.getImageData(0, 0, SIZE, SIZE).data;
  let foot = SIZE - 1;
  while (foot > SIZE / 2 && !px.subarray(foot * SIZE * 4, (foot + 1) * SIZE * 4).some((v, i) => i % 4 === 3 && v > 40)) foot -= 1;
  const glyph = blank();
  glyph.getContext("2d").drawImage(raw, 0, Math.min(40, SIZE - 34 - foot) * 0.8);

  const out = blank();
  const o = out.getContext("2d");
  const ring = (img, r, dy) => { for (let i = 0; i < 28; i += 1) { const a = (i / 28) * Math.PI * 2; o.drawImage(img, Math.cos(a) * r, Math.sin(a) * r + dy); } };
  ring(tint(glyph, "#1c1440"), 13, 3);
  // The dark layer is laid down solid, then faded as one, so overlaps stay even.
  o.globalCompositeOperation = "source-in";
  o.fillStyle = "rgba(28,20,64,0.26)";
  o.fillRect(0, 0, SIZE, SIZE);
  o.globalCompositeOperation = "source-over";
  ring(tint(glyph, "#ffffff"), 10, 0);
  o.drawImage(glyph, 0, 0);
  canvases.set(e, out);
  return out;
}

export function stickerUrl(e) {
  if (!urls.has(e)) urls.set(e, stickerCanvas(e).toDataURL());
  return urls.get(e);
}
