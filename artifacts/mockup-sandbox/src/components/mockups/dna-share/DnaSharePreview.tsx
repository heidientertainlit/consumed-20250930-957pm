import { useEffect, useState } from "react";
import { X, Dna, Download, Share2 } from "lucide-react";
import consumedPurpleLogo from "@/assets/dna-share/consumed_logo_purple_trimmed.png";
import arthurSticker from "@/assets/dna-share/arthur-conan-doyle-sticker.png";
import sarahSticker from "@/assets/dna-share/sarah-bernhardt-sticker.png";
import bubbleDevastating from "@/assets/dna-share/bubble-need-something-equally-devastating.png";
import bubbleHype from "@/assets/dna-share/bubble-someone-explain-the-hype.png";

const SAMPLE_PROFILE = {
  title: "The Emotional Binger",
  superpowers: ["Emotionally invested", "Comfort in chaos", "Dark but cozy"],
  meaning:
    "You seek out entertainment that tugs at your heartstrings and transports you to different realities. Whether it's the sharp twists of a psychological thriller or the comforting familiarity of a beloved classic, you love getting lost in the emotional landscapes of your favorite shows and movies. Your love for drama and mystery means you're often on the lookout for stories with depth and intrigue.",
};

const WIDTH = 1080;
const HEIGHT = 1920;

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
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
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawDnaIcon(ctx: CanvasRenderingContext2D, centerX: number, centerY: number) {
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
  paths.forEach((p) => ctx.stroke(new Path2D(p)));
  ctx.restore();
}

function drawCenteredPills(ctx: CanvasRenderingContext2D, labels: string[], startY: number): number {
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

async function renderSampleExport(): Promise<string | null> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#fcfaf2";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const [logo, arthurImg, sarahImg, devastatingBubbleImg, hypeBubbleImg] = await Promise.all([
    loadImage(consumedPurpleLogo),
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
  const titleLines = wrapText(ctx, SAMPLE_PROFILE.title, 880);
  let y = 472;
  titleLines.forEach((line) => {
    ctx.fillText(line, WIDTH / 2, y);
    y += 76;
  });

  y = drawCenteredPills(ctx, SAMPLE_PROFILE.superpowers, y + 6) + 22;

  const panelX = 76;
  const panelWidth = WIDTH - panelX * 2;
  const textX = panelX + 54;
  const textWidth = panelWidth - 108;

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
    paragraphLines = wrapText(ctx, SAMPLE_PROFILE.meaning, textWidth);
    lineHeight = Math.round(bodyFontSize * 1.44);
    if (paragraphLines.length * lineHeight <= maxBodyHeight) break;
    bodyFontSize -= 2;
  }

  const bodyHeight = paragraphLines.length * lineHeight;
  const naturalPanelHeight = headingOffset + headingToBodyGap + bodyHeight + bottomPadding;
  const panelHeight = Math.min(maxPanelBottom - y, Math.max(260, naturalPanelHeight));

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

  return canvas.toDataURL("image/png");
}

export function DnaSharePreview() {
  const [exportedUrl, setExportedUrl] = useState<string | null>(null);

  useEffect(() => {
    renderSampleExport().then(setExportedUrl);
  }, []);

  return (
    <div className="min-h-screen bg-[#150f24] p-6 flex flex-wrap items-start justify-center gap-8">
      {/* Left: In-app Share your DNA modal */}
      <div className="w-[344px]">
        <p className="text-xs font-semibold uppercase tracking-wider text-purple-300/80 mb-2 text-center">
          In-App Modal Preview
        </p>
        <div className="rounded-3xl bg-[#1e1535] p-3 border border-white/10">
          <div className="mb-3 flex items-center justify-between px-1">
            <p className="text-white font-semibold text-[15px]">Share your DNA</p>
            <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
              <X size={14} className="text-white" />
            </div>
          </div>

          <div className="mx-auto mb-4 flex justify-center">
            <div className="w-[320px] max-w-full shrink-0 bg-[#fcfaf2] rounded-3xl border-2 border-[#1d1135] shadow-[4px_5px_0_#1d1135] overflow-hidden">
              <div className="px-4 pt-4 pb-0 flex flex-col">
                <div className="text-center mb-2">
                  <img src={consumedPurpleLogo} alt="Consumed" className="mx-auto mb-2.5 h-auto w-[104px]" />
                  <div className="w-11 h-11 rounded-full bg-[#eae3fc] border-2 border-[#1d1135] shadow-[2px_2px_0_#1d1135] flex items-center justify-center mx-auto mb-1.5">
                    <Dna className="text-[#6f58c9]" size={20} />
                  </div>
                </div>

                <div className="text-center mb-2.5">
                  <p className="mb-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#6f58c9]">
                    Your Entertainment DNA
                  </p>
                  <h2
                    className="pb-0.5 text-[22px] font-extrabold leading-[1.15] tracking-[-0.025em] text-[#19112b]"
                    style={{ fontFamily: "Poppins, sans-serif" }}
                  >
                    {SAMPLE_PROFILE.title}
                  </h2>
                </div>

                <div className="mb-3 flex flex-wrap justify-center gap-1.5">
                  {SAMPLE_PROFILE.superpowers.map((power, index) => (
                    <span
                      key={index}
                      className="rounded-full border-[1.5px] border-[#1d1135] bg-[#eae3fc] px-2.5 py-0.5 text-[11px] font-semibold leading-tight text-[#19112b]"
                    >
                      {power}
                    </span>
                  ))}
                </div>

                <div className="bg-white rounded-2xl border-[1.5px] border-[#1d1135] shadow-[2px_3px_0_#1d1135] p-3.5">
                  <h3 className="text-[13px] font-bold text-[#19112b] mb-1">Your Entertainment DNA Profile</h3>
                  <p className="text-[#374151] text-[11.5px] leading-relaxed">{SAMPLE_PROFILE.meaning}</p>
                </div>

                <div className="relative mt-3 -mx-4 h-[148px] select-none pointer-events-none">
                  <img src={bubbleDevastating} alt="" className="absolute left-2 top-0 w-[112px] h-auto z-10" />
                  <img src={arthurSticker} alt="" className="absolute -left-1 -bottom-1 w-[112px] h-auto" />
                  <img src={bubbleHype} alt="" className="absolute right-2 top-[2px] w-[106px] h-auto z-10" />
                  <img src={sarahSticker} alt="" className="absolute -right-1 -bottom-1 w-[112px] h-auto" />
                  <p className="absolute inset-x-0 bottom-3 text-center text-[#6f58c9] text-[11px] font-bold z-10">
                    @consumedapp
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5 px-1">
            <div className="w-full rounded-full border-2 border-[#1d1135] bg-[#fcfaf2] px-6 py-2.5 text-[15px] font-bold text-[#1d1135] shadow-[2px_4px_0_#1d1135] flex items-center justify-center gap-2">
              <Download size={18} strokeWidth={2.3} />
              Save to Photos
            </div>
            <div className="w-full rounded-full border-2 border-[#1d1135] bg-[#f3effa] px-6 py-2.5 text-[15px] font-bold text-[#1d1135] shadow-[2px_4px_0_#1d1135] flex items-center justify-center gap-2">
              <Share2 size={18} strokeWidth={2.3} />
              Share with a Friend
            </div>
          </div>
        </div>
      </div>

      {/* Right: Saved 9:16 PNG export */}
      <div className="w-[360px]">
        <p className="text-xs font-semibold uppercase tracking-wider text-purple-300/80 mb-2 text-center">
          Saved Image (1080 × 1920)
        </p>
        {exportedUrl ? (
          <img
            src={exportedUrl}
            alt="Saved Entertainment DNA Share Card"
            className="w-full h-auto rounded-2xl shadow-2xl border border-white/15"
          />
        ) : (
          <div className="w-full aspect-[9/16] rounded-2xl bg-white/10 animate-pulse" />
        )}
      </div>
    </div>
  );
}

export default DnaSharePreview;
