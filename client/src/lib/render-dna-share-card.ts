import consumedLogo from "@/assets/consumed_logo_purple_trimmed.png";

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

  const logo = await loadImage(consumedLogo);
  if (logo) {
    const logoWidth = 360;
    const logoHeight = logoWidth * (logo.height / logo.width);
    ctx.drawImage(logo, (WIDTH - logoWidth) / 2, 95, logoWidth, logoHeight);
  }

  drawDnaIcon(ctx, WIDTH / 2, 330);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#6f58c9";
  ctx.font = "700 26px Poppins, -apple-system, 'Segoe UI', sans-serif";
  ctx.letterSpacing = "5px";
  ctx.fillText("YOUR ENTERTAINMENT DNA", WIDTH / 2, 465);
  ctx.letterSpacing = "0px";

  ctx.fillStyle = "#19112b";
  ctx.font = "800 70px Poppins, -apple-system, 'Segoe UI', sans-serif";
  const titleLines = wrapText(ctx, profile.title, 860);
  let y = 562;
  titleLines.forEach((line) => {
    ctx.fillText(line, WIDTH / 2, y);
    y += 82;
  });

  y = drawCenteredPills(ctx, profile.superpowers, y + 12) + 30;

  const panelX = 80;
  const panelWidth = WIDTH - panelX * 2;
  const panelBottom = HEIGHT - 190;
  const panelHeight = panelBottom - y;

  // Offset ink shadow behind the white profile card
  roundedRect(ctx, panelX + 8, y + 10, panelWidth, panelHeight, 42);
  ctx.fillStyle = "#1d1135";
  ctx.fill();

  roundedRect(ctx, panelX, y, panelWidth, panelHeight, 42);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#1d1135";
  ctx.lineWidth = 4.5;
  ctx.stroke();

  const textX = panelX + 58;
  const textWidth = panelWidth - 116;
  let textY = y + 82;
  ctx.textAlign = "left";
  ctx.fillStyle = "#19112b";
  ctx.font = "700 39px Poppins, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText("Your Entertainment DNA Profile", textX, textY);
  textY += 72;

  ctx.font = "400 34px Poppins, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillStyle = "#374151";
  const paragraphLines = wrapText(ctx, profile.meaning, textWidth);
  const availableHeight = panelBottom - textY - 55;
  const lineHeight = Math.min(52, Math.max(40, availableHeight / Math.max(paragraphLines.length, 1)));
  paragraphLines.forEach((line) => {
    ctx.fillText(line, textX, textY);
    textY += lineHeight;
  });

  ctx.textAlign = "center";
  ctx.fillStyle = "#6f58c9";
  ctx.font = "700 34px Poppins, -apple-system, 'Segoe UI', sans-serif";
  ctx.fillText("@consumedapp", WIDTH / 2, HEIGHT - 88);

  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}