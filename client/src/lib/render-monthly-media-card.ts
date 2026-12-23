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
const HEIGHT = 1350;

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
  ctx.font = `700 ${w > 140 ? 22 : 14}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  const lines = wrapLines(ctx, item.title, w - 36, w > 140 ? 4 : 2);
  let textY = y + 24;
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

  // Warm cream background
  ctx.fillStyle = "#fcfaf2";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Subtle decorative top lavender wash
  const bgWash = ctx.createLinearGradient(0, 0, 0, 420);
  bgWash.addColorStop(0, "rgba(111, 88, 201, 0.12)");
  bgWash.addColorStop(1, "rgba(252, 250, 242, 0)");
  ctx.fillStyle = bgWash;
  ctx.fillRect(0, 0, WIDTH, 420);

  // Outer card frame with Consumed midnight-ink offset shadow
  const cardX = 56;
  const cardY = 56;
  const cardW = WIDTH - 112;
  const cardH = HEIGHT - 112;

  ctx.fillStyle = "#1d1135";
  roundedRect(ctx, cardX + 8, cardY + 10, cardW, cardH, 40);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  roundedRect(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.fill();
  ctx.strokeStyle = "#1d1135";
  ctx.lineWidth = 4;
  ctx.stroke();

  // Consumed logo top-left
  const logoImg = await loadCorsImage(consumedLogo, false);
  if (logoImg) {
    const logoH = 42;
    const logoW = (logoImg.naturalWidth / logoImg.naturalHeight) * logoH;
    ctx.drawImage(logoImg, cardX + 44, cardY + 38, logoW, logoH);
  } else {
    ctx.fillStyle = "#55217f";
    ctx.font = "800 32px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("consumed", cardX + 44, cardY + 40);
  }

  // Right-side summary pill (count + optional avg rating)
  const pillText = summary.averageRating
    ? `${summary.totalCount} ${summary.totalCount === 1 ? "title" : "titles"}  ·  ★ ${summary.averageRating}`
    : `${summary.totalCount} ${summary.totalCount === 1 ? "title" : "titles"}`;
  ctx.font = "700 22px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
  const pillW = ctx.measureText(pillText).width + 44;
  const pillX = cardX + cardW - 44 - pillW;
  const pillY = cardY + 36;
  ctx.fillStyle = "#f3effa";
  roundedRect(ctx, pillX, pillY, pillW, 46, 23);
  ctx.fill();
  ctx.strokeStyle = "#d9cdf2";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#55217f";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(pillText, pillX + pillW / 2, pillY + 24);

  // Period heading
  ctx.fillStyle = "#19112b";
  ctx.font = "700 58px Georgia, 'Times New Roman', serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(summary.heading, cardX + 44, cardY + 104);

  // Subtitle (name · active filters)
  if (summary.subtitle) {
    ctx.fillStyle = "#6d647c";
    ctx.font = "500 24px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
    const subLines = wrapLines(ctx, summary.subtitle, cardW - 88, 1);
    if (subLines[0]) {
      ctx.fillText(subLines[0], cardX + 44, cardY + 174);
    }
  }

  // Divider line
  const contentTop = cardY + 224;
  ctx.strokeStyle = "#ece6f4";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cardX + 44, contentTop - 12);
  ctx.lineTo(cardX + cardW - 44, contentTop - 12);
  ctx.stroke();

  const footerY = cardY + cardH - 64;
  const contentHeight = footerY - contentTop - 20;

  if (format === "posters") {
    const items = summary.posterItems;
    const cols = items.length <= 4 ? 2 : 3;
    const rows = Math.max(1, Math.ceil(items.length / cols));
    const gap = cols === 2 ? 26 : 20;
    const gridW = cardW - 88;
    const cellW = Math.floor((gridW - gap * (cols - 1)) / cols);
    const maxCellH = Math.floor((contentHeight - gap * (rows - 1)) / rows);
    const posterH = Math.min(Math.round(cellW * 1.42), maxCellH - 36);
    const actualRowH = posterH + 34;
    const totalGridH = rows * actualRowH + (rows - 1) * gap;
    const startY = contentTop + Math.max(0, Math.floor((contentHeight - totalGridH) / 2));

    const loadedImages = await Promise.all(
      items.map((item) => (item.imageUrl ? loadCorsImage(item.imageUrl, true) : Promise.resolve(null))),
    );

    items.forEach((item, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = cardX + 44 + col * (cellW + gap);
      const y = startY + row * (actualRowH + gap);

      drawCoverImage(ctx, loadedImages[index], item, x, y, cellW, posterH, 16);

      // Subtle border around poster
      roundedRect(ctx, x, y, cellW, posterH, 16);
      ctx.strokeStyle = "rgba(29, 17, 53, 0.12)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Star rating pill on bottom-right corner of poster
      const ratingStr = formatRecapRating(item.rating);
      if (ratingStr) {
        const badgeText = `★ ${ratingStr}`;
        ctx.font = "700 18px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
        const bw = ctx.measureText(badgeText).width + 20;
        const bh = 30;
        const bx = x + cellW - bw - 10;
        const by = y + posterH - bh - 10;
        ctx.fillStyle = "rgba(25, 17, 43, 0.84)";
        roundedRect(ctx, bx, by, bw, bh, 15);
        ctx.fill();
        ctx.fillStyle = "#facc15";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(badgeText, bx + bw / 2, by + bh / 2 + 1);
      }

      // Overflow badge on the final tile when more items exist
      if (index === items.length - 1 && summary.posterOverflow > 0) {
        const overText = `+${summary.posterOverflow} more`;
        ctx.font = "700 20px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
        const ow = ctx.measureText(overText).width + 26;
        const oh = 36;
        const ox = x + 10;
        const oy = y + 10;
        ctx.fillStyle = "rgba(85, 33, 127, 0.92)";
        roundedRect(ctx, ox, oy, ow, oh, 18);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(overText, ox + ow / 2, oy + oh / 2 + 1);
      }

      // Title beneath poster
      ctx.fillStyle = "#19112b";
      ctx.font = "600 19px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const titleLines = wrapLines(ctx, item.title, cellW - 4, 1);
      if (titleLines[0]) {
        ctx.fillText(titleLines[0], x + 2, y + posterH + 8);
      }
    });
  } else {
    const items = summary.listItems;
    const loadedImages = await Promise.all(
      items.map((item) => (item.imageUrl ? loadCorsImage(item.imageUrl, true) : Promise.resolve(null))),
    );
    const rowGap = 12;
    const reservedOverflow = summary.listOverflow > 0 ? 44 : 0;
    const rowH = Math.min(82, Math.floor((contentHeight - reservedOverflow - rowGap * Math.max(0, items.length - 1)) / Math.max(1, items.length)));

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
      ctx.font = "600 23px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const titleLines = wrapLines(ctx, item.title, textMaxW, 1);
      if (titleLines[0]) {
        ctx.fillText(titleLines[0], textX, y + Math.round(rowH * 0.18));
      }

      const sub = [formatRecapMediaType(item.mediaType), item.creator].filter(Boolean).join(" · ");
      ctx.fillStyle = "#6d647c";
      ctx.font = "500 18px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
      const subLines = wrapLines(ctx, sub, textMaxW, 1);
      if (subLines[0]) {
        ctx.fillText(subLines[0], textX, y + Math.round(rowH * 0.56));
      }

      if (ratingStr) {
        ctx.fillStyle = "#d97706";
        ctx.font = "700 22px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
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

  // Footer
  ctx.fillStyle = "#8a7f99";
  ctx.font = "600 20px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("Track what you watch, read & play", cardX + 44, footerY + 12);

  ctx.fillStyle = "#55217f";
  ctx.font = "700 22px 'Poppins', -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("consumedapp.com", cardX + cardW - 44, footerY + 12);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Could not generate share image"));
      },
      "image/png",
      0.95,
    );
  });
}
