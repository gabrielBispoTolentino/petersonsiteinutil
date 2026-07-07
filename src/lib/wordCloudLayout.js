const MIN_FONT = 13;
const MAX_FONT = 68;

function mulberry32(seed) {
  let t = seed >>> 0;
  return function rng() {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function fontSizeFor(count, minCount, maxCount) {
  if (maxCount <= minCount) return (MIN_FONT + MAX_FONT) / 2;
  const t = (Math.sqrt(count) - Math.sqrt(minCount)) / (Math.sqrt(maxCount) - Math.sqrt(minCount));
  return MIN_FONT + t * (MAX_FONT - MIN_FONT);
}

function withinShape(shape, dx, dy, rw, rh) {
  if (rw <= 0 || rh <= 0) return false;
  switch (shape) {
    case 'rectangle':
      return Math.abs(dx) <= rw && Math.abs(dy) <= rh;
    case 'diamond':
      return Math.abs(dx) / rw + Math.abs(dy) / rh <= 1;
    case 'ellipse':
    default:
      return (dx * dx) / (rw * rw) + (dy * dy) / (rh * rh) <= 1;
  }
}

let measureCanvas;
function measureTextWidth(text, fontSize, fontWeight = 800) {
  if (!measureCanvas) measureCanvas = document.createElement('canvas');
  const ctx = measureCanvas.getContext('2d');
  ctx.font = `${fontWeight} ${fontSize}px 'Segoe UI', Arial, sans-serif`;
  return ctx.measureText(text).width;
}

function rotationFor(rng, mode) {
  if (mode === 'horizontal') return 0;
  const r = rng();
  if (r < 0.62) return 0;
  if (r < 0.8) return 90;
  if (r < 0.92) return -90;
  return (rng() < 0.5 ? 1 : -1) * (20 + rng() * 25);
}

export function computeWordCloudLayout({ words, width, height, shape, rotationMode, seed }) {
  if (!words.length) return [];
  const rng = mulberry32(seed);
  const counts = words.map((w) => w.count);
  const maxCount = Math.max(...counts);
  const minCount = Math.min(...counts);

  const cx = width / 2;
  const cy = height / 2;
  const rw = width / 2 - 8;
  const rh = height / 2 - 8;
  const maxRadius = Math.sqrt(rw * rw + rh * rh) * 1.5;

  const placed = [];

  for (const word of words) {
    const fontSize = fontSizeFor(word.count, minCount, maxCount);
    const rotation = rotationFor(rng, rotationMode);
    const textWidth = measureTextWidth(word.label, fontSize) + fontSize * 0.18;
    const textHeight = fontSize * 1.05;
    const rad = (rotation * Math.PI) / 180;
    const halfW = Math.abs((textWidth / 2) * Math.cos(rad)) + Math.abs((textHeight / 2) * Math.sin(rad));
    const halfH = Math.abs((textWidth / 2) * Math.sin(rad)) + Math.abs((textHeight / 2) * Math.cos(rad));

    const startAngle = rng() * Math.PI * 2;
    const angleStep = 0.28;
    let angle = startAngle;
    let radius = 0;
    let x = cx;
    let y = cy;
    let ok = false;

    for (let attempt = 0; attempt < 4000; attempt++) {
      const dx = radius * Math.cos(angle);
      const dy = radius * Math.sin(angle) * 0.72;
      const tx = cx + dx;
      const ty = cy + dy;

      const inShape = withinShape(shape, dx, dy, rw - halfW, rh - halfH);
      const overlaps = placed.some(
        (p) => Math.abs(tx - p.x) < halfW + p.halfW + 2 && Math.abs(ty - p.y) < halfH + p.halfH + 2
      );

      if (inShape && !overlaps) {
        x = tx;
        y = ty;
        ok = true;
        break;
      }

      angle += angleStep;
      radius += (angleStep / (2 * Math.PI)) * 5.5;

      if (radius > maxRadius) {
        const looseOverlap = placed.some(
          (p) => Math.abs(tx - p.x) < (halfW + p.halfW) * 0.85 && Math.abs(ty - p.y) < (halfH + p.halfH) * 0.85
        );
        const insideCanvas = Math.abs(dx) < width / 2 - halfW && Math.abs(dy) < height / 2 - halfH;
        if (!looseOverlap && insideCanvas) {
          x = tx;
          y = ty;
          ok = true;
          break;
        }
      }
    }

    if (!ok) {
      x = cx;
      y = cy;
    }

    placed.push({
      label: word.label,
      count: word.count,
      color: word.color,
      fontSize,
      rotation,
      x,
      y,
      halfW,
      halfH,
    });
  }

  return placed;
}
