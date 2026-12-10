import consumedLogo from "@/assets/consumed_logo_purple_trimmed.png";
import arthurSticker from "@/assets/dna-share/arthur-conan-doyle-sticker.png";
import sarahSticker from "@/assets/dna-share/sarah-bernhardt-sticker.png";
import bubbleDevastating from "@/assets/dna-share/bubble-need-something-equally-devastating.png";
import bubbleHype from "@/assets/dna-share/bubble-someone-explain-the-hype.png";

export interface DnaShareCardProfile {
  title: string;
  superpowers: string[];
  meaning: string;
}

const WIDTH = 1080;
const HEIGHT = 1920;

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function drawDnaIcon(ctx: CanvasRenderingContext2D, centerX: number, centerY: number) {
  // Subtle midnight-ink offset shadow matching the website badge
  ctx.fillStyle = "#1d1135";
  ctx.beginPath();
  ctx.arc(centerX + 5, centerY + 6, 70, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#eae3fc";
  ctx.beginPath();
  ctx.arc(centerX, centerY, 70, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#1d1135";
  ctx.lineWidth = 5;
  ctx.stroke();

  const paths = [
    "m10 16 1.5 1.5",
    "m14 8-1.5-1.5",
    "M15 2c-1.798 1.998-2.518 3.995-2.807 5.993",
    "m16.5 10.5 1 1",
    "m17 6-2.891-2.891",
    "M2 15c6.667-6 13.333 0 20-6",
    "m20 9 .891.891",
    "M3.109 14.109 4 15",
    "m6.5 12.5 1 1",
    "m7 18 2.891 2.891",
    "M9 22c1.798-1.998 2.518-3.995 2.807-5.993",
  ];

  ctx.save();
  ctx.translate(centerX - 44, centerY - 44);
  ctx.scale(3.66, 3.66);
  ctx.strokeStyle = "#6f58c9";
  ctx.lineWidth = 2.1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  paths.forEach((path) => ctx.stroke(new Path2D(path)));
  ctx.restore();
}

function drawCenteredPills(
  ctx: CanvasRenderingContext2D,
  labels: string[],
  startY: number,
): number {
  const pills = labels.slice(0, 3);
  if (!pills.length) return startY;

  ctx.font = "600 31px Poppins, -apple-system, 'Segoe UI', sans-serif";
  const horizontalPadding = 30;
  const gap = 18;
  const pillHeight = 66;
  const widths = pills.map((label) => ctx.measureText(label).width + horizontalPadding * 2);
  const rows: { label: string; width: number }[][] = [[]];
  let rowWidth = 0;

  pills.forEach((label, index) => {
    const width = widths[index];
    if (rowWidth && rowWidth + gap + width > 880) {
      rows.push([]);
      rowWidth = 0;
    }
    rows[rows.length - 1].push({ label, width });
    rowWidth += (rowWidth ? gap : 0) + width;
  });

  rows.forEach((row, rowIndex) => {
    const totalWidth = row.reduce((sum, pill) => sum + pill.width, 0) + gap * (row.length - 1);
    let x = (WIDTH - totalWidth) / 2;
    const y = startY + rowIndex * (pillHeight + 16);
    row.forEach((pill) => {
      roundedRect(ctx, x, y, pill.width, pillHeight, pillHeight / 2);
      ctx.fillStyle = "#eae3fc";
      ctx.fill();
      ctx.strokeStyle = "#1d1135";
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.fillStyle = "#19112b";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pill.label, x + pill.width / 2, y + pillHeight / 2 + 1);
      x += pill.width + gap;
    });
  });

  return startY + rows.length * (pillHeight + 16);
}

export async function renderDnaShareCard(profile: DnaShareCardProfile): Promise<Blob | null> {
  const scale = 2;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * scale;
  canvas.height = HEIGHT * scale;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  try {
    await Promise.all([
      document.fonts.load("600 31px Poppins"),
      document.fonts.load("500 38px Poppins"),
      document.fonts.load("700 42px Poppins"),
      document.fonts.load("800 72px Poppins"),
    ]);
  } catch {
    // System fonts remain a safe fallback.
  }

  ctx.fillStyle = "#fcfaf2";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const [logo, arthurImg, sarahImg, devastatingBubbleImg, hypeBubbleImg] = await Promise.all([
    loadImage(consumedLogo),
    loadImage(arthurSticker),
    loadImage(sarahSticker),
    loadImage(bubbleDevastating),
    loadImage(bubbleHype),
  ]);

  if (logo) {
    const logoWidth = 336;
    const logoHeight = logoWidth * (logo.height / logo.width);
    ctx.drawImage(logo, (WIDTH - logoWidth) / 2, 72, logoWidth, logoHeight);
  }

  drawDnaIcon(ctx, WIDTH / 2, 266);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#6f58c9";
  ctx.font = "700 24px Poppins, -apple-system, 'Segoe UI', sans-serif";
  ctx.letterSpacing = "5px";
  ctx.fillText("YOUR ENTERTAINMENT DNA", WIDTH / 2, 386);
  ctx.letterSpacing = "0px";

  ctx.fillStyle = "#19112b";
  ctx.font = "800 66px Poppins, -apple-system, 'Segoe UI', sans-serif";
  const titleLines = wrapText(ctx, profile.title, 880);
  let y = 472;
  titleLines.forEach((line) => {
    ctx.fillText(line, WIDTH / 2, y);
    y += 76;
  });

  y = drawCenteredPills(ctx, profile.superpowers, y + 6) + 22;

  const panelX = 76;
  const panelWidth = WIDTH - panelX * 2;
  const textX = panelX + 54;
  const textWidth = panelWidth - 108;

  // Reserve the lower stage (y = 1400..1920) for the vintage characters, bubbles, and handle.
  const maxPanelBottom = 1390;
  const headingOffset = 76;
  const headingToBodyGap = 62;
  const bottomPadding = 48;
  const maxBodyHeight = Math.max(220, maxPanelBottom - y - headingOffset - headingToBodyGap - bottomPadding);

  let bodyFontSize = 33;
  let paragraphLines: string[] = [];
  let lineHeight = 48;

  while (bodyFontSize >= 24) {
    ctx.font = `400 ${bodyFontSize}px Poppins, -apple-system, 'Segoe UI', sans-serif`;
    paragraphLines = wrapText(ctx, profile.meaning, textWidth);
    lineHeight = Math.round(bodyFontSize * 1.44);
    if (paragraphLines.length * lineHeight <= maxBodyHeight) {
      break;
    }
    bodyFontSize -= 2;
  }

  const bodyHeight = paragraphLines.length * lineHeight;
  const naturalPanelHeight = headingOffset + headingToBodyGap + bodyHeight + bottomPadding;
  const panelHeight = Math.min(maxPanelBottom - y, Math.max(260, naturalPanelHeight));

  // Offset ink shadow behind the white profile card
  roundedRect(ctx, panelX + 8, y + 10, panelWidth, panelHeight, 40);
  ctx.fillStyle = "#1d1135";
  ctx.fill();

  roundedRect(ctx, panelX, y, panelWidth, panelHeight, 40);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#1d1135";
  ctx.lineWidth = 4.5;
  ctx.stroke();

  let textY = y + headingOffset;
  ctx.textAlign = "left";
  ctx.fillStyle = "#19112b";
  ctx.font = "700 37px Poppins, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText("Your Entertainment DNA Profile", textX, textY);
  textY += headingToBodyGap;

  ctx.font = `400 ${bodyFontSize}px Poppins, -apple-system, 'Segoe UI', sans-serif`;
  ctx.fillStyle = "#374151";
  const maxTextBottom = y + panelHeight - bottomPadding + 10;
  paragraphLines.forEach((line) => {
    if (textY <= maxTextBottom) {
      ctx.fillText(line, textX, textY);
      textY += lineHeight;
    }
  });

  // Bottom vintage character cutouts + speech bubbles framing @consumedapp
  if (arthurImg) {
    const arthurW = 376;
    const arthurH = arthurW * (arthurImg.height / arthurImg.width);
    ctx.drawImage(arthurImg, -6, HEIGHT - arthurH + 8, arthurW, arthurH);
  }

  if (devastatingBubbleImg) {
    const bubbleW = 372;
    const bubbleH = bubbleW * (devastatingBubbleImg.height / devastatingBubbleImg.width);
    ctx.drawImage(devastatingBubbleImg, 28, 1412, bubbleW, bubbleH);
  }

  if (sarahImg) {
    const sarahW = 376;
    const sarahH = sarahW * (sarahImg.height / sarahImg.width);
    ctx.drawImage(sarahImg, WIDTH - sarahW + 10, HEIGHT - sarahH + 8, sarahW, sarahH);
  }

  if (hypeBubbleImg) {
    const bubbleW = 354;
    const bubbleH = bubbleW * (hypeBubbleImg.height / hypeBubbleImg.width);
    ctx.drawImage(hypeBubbleImg, WIDTH - bubbleW - 28, 1418, bubbleW, bubbleH);
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#6f58c9";
  ctx.font = "700 31px Poppins, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText("@consumedapp", WIDTH / 2, HEIGHT - 54);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}