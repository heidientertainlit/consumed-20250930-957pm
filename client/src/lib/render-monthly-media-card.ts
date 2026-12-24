import { googlePosterReference, prepareBookArtwork } from "./book-artwork";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./supabase";
import consumedLogo from "@/assets/consumed_logo_purple_trimmed.png";
import {
  buildMonthlyRecapSummary,
  formatRecapMediaType,
  formatRecapRating,
  type MonthlyRecapFormat,
  type MonthlyRecapItem,
  type MonthlyRecapMeta,
} from "./monthly-media-recap";

const WIDTH = 1080;
const HEIGHT = 1920; // 9:16, the size of a story
const FONT = "Poppins, -apple-system, BlinkMacSystemFont, sans-serif";

const TYPE_NAMES: Record<string, [string, string]> = {
  movie: ["Movie", "Movies"], tv: ["TV show", "TV shows"], book: ["Book", "Books"],
};

// Line icons matching the badges on the on-screen recap (24px grid).
const TYPE_ICONS: Record<string, string> = {
  movie: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM7 3v18M17 3v18M3 12h18M3 7.5h4M3 16.5h4M17 7.5h4M17 16.5h4",
  tv: "M4 7h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM17 2l-5 5-5-5",
  book: "M12 7v14M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z",
  music: "M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  other: "M6 3l14 9-14 9z",
};

function drawTypeBadge(ctx: CanvasRenderingContext2D, type: string, x: number, y: number) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  roundedRect(ctx, x, y, 50, 50, 12);
  ctx.fill();
  ctx.translate(x + 10, y + 10);
  ctx.scale(1.25, 1.25);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(new Path2D(TYPE_ICONS[type === "book_series" ? "book" : type] || TYPE_ICONS.other));
  ctx.restore();
}

function drawPill(
  ctx: CanvasRenderingContext2D, text: string, x: number, y: number,
  background: string, color: string, alignRight = false,
) {
  ctx.save();
  ctx.font = `700 24px ${FONT}`;
  const width = ctx.measureText(text).width + 32;
  const left = alignRight ? x - width : x;
  ctx.fillStyle = background;
  roundedRect(ctx, left, y, width, 46, 23);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + width / 2, y + 24);
  ctx.restore();
}

/** The DNA stats row, on white: icon + serif number over a spaced label. Returns the bottom edge. */
function drawTypeCounts(ctx: CanvasRenderingContext2D, items: MonthlyRecapItem[], y: number): number {
  const counts = items.reduce((all: Record<string, number>, item) => {
    all[item.mediaType] = (all[item.mediaType] || 0) + 1;
    return all;
  }, {});
  const entries = Object.entries(counts);
  if (!entries.length) return y;
  const width = Math.min(236, (WIDTH - 120) / entries.length);
  const left = (WIDTH - width * entries.length) / 2;
  const height = 146;
  ctx.save();
  ctx.fillStyle = "#ece9ef";
  ctx.fillRect(60, y + 4, WIDTH - 120, 2);
  ctx.textBaseline = "middle";
  entries.forEach(([type, count], index) => {
    const x = left + index * width;
    const middle = x + width / 2;
    if (index > 0) {
      ctx.fillStyle = "#ece9ef";
      ctx.fillRect(x, y + 36, 2, 92);
    }
    ctx.font = "500 56px ui-serif, Georgia, Cambria, 'Times New Roman', serif";
    const numberWidth = ctx.measureText(String(count)).width;
    const start = middle - (38 + 12 + numberWidth) / 2;
    ctx.save();
    ctx.translate(start, y + 50);
    ctx.scale(38 / 24, 38 / 24);
    ctx.strokeStyle = "#5b21b6";
    ctx.lineWidth = 1.7;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke(new Path2D(TYPE_ICONS[type === "book_series" ? "book" : type] || TYPE_ICONS.other));
    ctx.restore();
    ctx.fillStyle = "#171129";
    ctx.textAlign = "left";
    ctx.fillText(String(count), start + 50, y + 70);
    const names = TYPE_NAMES[type];
    const label = (names ? names[count === 1 ? 0 : 1] : formatRecapMediaType(type)).toUpperCase();
    ctx.fillStyle = "#756b7d";
    ctx.textAlign = "center";
    ctx.font = `700 22px ${FONT}`;
    ctx.letterSpacing = "2px";
    ctx.fillText(label, middle, y + 118, width - 16);
    ctx.letterSpacing = "0px";
  });
  ctx.restore();
  return y + height;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function loadCorsImage(src: string, useCors = true): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (useCors) img.crossOrigin = "anonymous";
    const timer = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

/** Some cover hosts block canvas use; retry those through the app's image relay. */
async function loadPoster(src?: string | null): Promise<HTMLImageElement | null> {
  if (!src) return null;
  // Same check as the on-screen covers: unverified Google art may be the
  // "image not available" picture, so use the title cover instead.
  const google = googlePosterReference(src);
  if (google) {
    try {
      const result: Record<string, unknown> = await prepareBookArtwork(google, {
        supabaseUrl: SUPABASE_URL, accessToken: SUPABASE_ANON_KEY, display: true,
      });
      if (result.artwork_resolution_version !== 1 || typeof result.image !== "string" || !result.image) return null;
      src = result.image;
    } catch {
      return null;
    }
  }
  const secure = src.replace(/^http:\/\//, "https://");
  return (await loadCorsImage(secure))
    ?? loadCorsImage(`/api/image-proxy?url=${encodeURIComponent(secure)}`);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(candidate).width > maxWidth) {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    } else {
      current = candidate;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines) {
    const lastIdx = maxLines - 1;
    let last = lines[lastIdx];
    while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    if (words.join(" ").length > lines.join(" ").length) {
      lines[lastIdx] = `${last.replace(/[.,;:\s]+$/, "")}…`;
    }
  }
  return lines;
}

function drawCoverFallback(
  ctx: CanvasRenderingContext2D,
  item: MonthlyRecapItem,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
) {
  ctx.save();
  roundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, "#4c1d95");
  grad.addColorStop(1, "#261248");
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Subtle lavender inset border
  roundedRect(ctx, x + 10, y + 10, w - 20, h - 20, Math.max(8, radius - 6));
  ctx.strokeStyle = "rgba(216, 196, 255, 0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#fcfaf2";
  ctx.font = `700 ${w > 140 ? 22 : 14}px Poppins, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const lines = wrapLines(ctx, item.title, w - 36, w > 140 ? 4 : 2);
  let textY = y + (w > 140 ? 90 : 24); // below the type badge
  for (const line of lines) {
    ctx.fillText(line, x + 18, textY);
    textY += w > 140 ? 28 : 18;
  }

  if (w > 140 && item.creator) {
    ctx.fillStyle = "#d8c4ff";
    ctx.font = "600 13px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
    const creatorLines = wrapLines(ctx, item.creator.toUpperCase(), w - 36, 1);
    if (creatorLines[0]) {
      ctx.fillText(creatorLines[0], x + 18, y + h - 34);
    }
  }
  ctx.restore();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  item: MonthlyRecapItem,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
) {
  if (!img || !img.naturalWidth || !img.naturalHeight) {
    drawCoverFallback(ctx, item, x, y, w, h, radius);
    return;
  }
  ctx.save();
  roundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  let drawX = x;
  let drawY = y;

  if (imgRatio > boxRatio) {
    drawW = h * imgRatio;
    drawX = x - (drawW - w) / 2;
  } else {
    drawH = w / imgRatio;
    drawY = y - (drawH - h) / 2;
  }

  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();
}

export async function renderMonthlyMediaCard(
  meta: MonthlyRecapMeta,
  format: MonthlyRecapFormat,
): Promise<Blob> {
  const summary = buildMonthlyRecapSummary(meta);
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  await Promise.all(
    ["500", "600", "700"].map((weight) => document.fonts.load(`${weight} 32px Poppins`)),
  ).catch(() => {});

  // The image itself is the card: no frame or shadow inside it.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const cardX = 0;
  const cardW = WIDTH;

  const logoImg = await loadCorsImage(consumedLogo, false);
  const logoH = 40;
  const logoW = logoImg ? (logoImg.naturalWidth / logoImg.naturalHeight) * logoH : 0;
  if (logoImg) ctx.drawImage(logoImg, WIDTH - 60 - logoW, 72, logoW, logoH);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#171129";
  const headingWidth = WIDTH - 150 - logoW;
  let headingSize = 68;
  do {
    ctx.font = `700 ${headingSize}px ${FONT}`;
    headingSize -= 2;
  } while (ctx.measureText(summary.heading).width > headingWidth && headingSize > 32);
  ctx.fillText(summary.heading, 60, 56);

  const subtitle = [summary.subtitle, summary.averageRating && `${summary.averageRating} average rating`]
    .filter(Boolean).join(" · ");
  ctx.fillStyle = "#756b7d";
  ctx.font = `500 28px ${FONT}`;
  wrapLines(ctx, subtitle, WIDTH - 120, 2).forEach((line, i) => ctx.fillText(line, 60, 146 + i * 36));

  const contentTop = 236;
  const footerY = HEIGHT - 110;
  const contentHeight = footerY - contentTop - 230;
  let contentBottom = contentTop;

  if (format === "posters") {
    const items = summary.posterItems;
    const gap = 24;
    const cellW = (WIDTH - 120 - gap * 2) / 3;
    const posterH = 404;
    const startY = contentTop + 6;

    const loadedImages = await Promise.all(
      items.map((item) => loadPoster(item.imageUrl)),
    );

    items.forEach((item, index) => {
      const x = 60 + (index % 3) * (cellW + gap);
      const y = startY + Math.floor(index / 3) * (posterH + gap);
      drawCoverImage(ctx, loadedImages[index], item, x, y, cellW, posterH, 30);
      drawTypeBadge(ctx, item.mediaType, x + 16, y + 16);

      if (item.inProgress) drawPill(ctx, "Now", x + 16, y + posterH - 62, "#5b21b6", "#ffffff");
      const rating = formatRecapRating(item.rating);
      if (rating) drawPill(ctx, `★ ${rating}`, x + cellW - 16, y + posterH - 62, "rgba(0,0,0,0.72)", "#fcd34d", true);
    });

    // Like the on-screen card: what else there is, then counts by type.
    let y = startY + Math.ceil(items.length / 3) * (posterH + gap) + 2;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    if (summary.posterOverflow > 0) {
      ctx.fillStyle = "#68418f";
      ctx.font = `600 28px ${FONT}`;
      ctx.fillText(`+ ${summary.posterOverflow} more`, WIDTH / 2, y);
      y += 52;
    }
    contentBottom = drawTypeCounts(ctx, meta.items, y);
  } else {
    const items = summary.listItems;
    const loadedImages = await Promise.all(
      items.map((item) => loadPoster(item.imageUrl)),
    );
    const rowGap = 12;
    const reservedOverflow = summary.listOverflow > 0 ? 44 : 0;
    const rowH = Math.min(116, Math.floor((contentHeight - reservedOverflow - rowGap * Math.max(0, items.length - 1)) / Math.max(1, items.length)));

    items.forEach((item, index) => {
      const x = cardX + 44;
      const y = contentTop + index * (rowH + rowGap);
      const w = cardW - 88;

      ctx.fillStyle = "#faf8fc";
      roundedRect(ctx, x, y, w, rowH, 16);
      ctx.fill();
      ctx.strokeStyle = "#ece6f4";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const thumbH = rowH - 16;
      const thumbW = Math.round(thumbH * 0.68);
      drawCoverImage(ctx, loadedImages[index], item, x + 10, y + 8, thumbW, thumbH, 8);

      const textX = x + 24 + thumbW;
      const ratingStr = formatRecapRating(item.rating);
      const rightReserve = ratingStr ? 105 : 20;
      const textMaxW = w - (textX - x) - rightReserve;

      ctx.fillStyle = "#19112b";
      ctx.font = "600 32px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const titleLines = wrapLines(ctx, item.title, textMaxW, 1);
      if (titleLines[0]) {
        ctx.fillText(titleLines[0], textX, y + Math.round(rowH * 0.18));
      }

      const sub = [formatRecapMediaType(item.mediaType), item.creator].filter(Boolean).join(" · ");
      ctx.fillStyle = "#6d647c";
      ctx.font = "500 25px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
      const subLines = wrapLines(ctx, sub, textMaxW, 1);
      if (subLines[0]) {
        ctx.fillText(subLines[0], textX, y + Math.round(rowH * 0.6));
      }

      if (ratingStr) {
        ctx.fillStyle = "#d97706";
        ctx.font = "700 30px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(`★ ${ratingStr}`, x + w - 20, y + rowH / 2);
      }
    });

    if (summary.listOverflow > 0) {
      ctx.fillStyle = "#6d647c";
      ctx.font = "600 20px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(
        `+ ${summary.listOverflow} more ${summary.listOverflow === 1 ? "title" : "titles"} on Consumed`,
        cardX + cardW / 2,
        contentTop + items.length * (rowH + rowGap) + 6,
      );
    }
  }

  if (format === "list") {
    const rowH = Math.min(116, Math.floor((contentHeight - (summary.listOverflow > 0 ? 44 : 0)
      - 12 * Math.max(0, summary.listItems.length - 1)) / Math.max(1, summary.listItems.length)));
    contentBottom = drawTypeCounts(ctx, meta.items,
      contentTop + summary.listItems.length * (rowH + 12) + (summary.listOverflow > 0 ? 48 : 8));
  }

  // Centre the recap in the story frame so short months don't sit at the top.
  const story = document.createElement("canvas");
  story.width = WIDTH;
  story.height = HEIGHT;
  const out = story.getContext("2d");
  if (!out) throw new Error("Canvas context unavailable");
  out.fillStyle = "#ffffff";
  out.fillRect(0, 0, WIDTH, HEIGHT);
  out.drawImage(canvas, 0, Math.max(0, Math.round((footerY - contentBottom - 56) / 2)));

  out.fillStyle = "#5b21b6";
  out.font = `700 32px ${FONT}`;
  out.textAlign = "center";
  out.textBaseline = "middle";
  out.fillText("See more on consumedapp.com", WIDTH / 2, footerY + 22);

  return new Promise<Blob>((resolve, reject) => {
    story.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not generate share image"));
      },
      "image/png",
      0.95,
    );
  });
}
