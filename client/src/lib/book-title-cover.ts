/**
 * Creates a small, deterministic Consumed title card for books without artwork.
 * The SVG is intentionally typographic rather than an imitation of a real jacket.
 */
export function createBookTitleCover(title: string, author?: string): string {
  const palettes = [
    { ground: "#211d36", inset: "#292342", accent: "#b79af3", ink: "#f4f0fb", quiet: "#c6bbd9" },
    { ground: "#30202f", inset: "#3a2838", accent: "#e59cbd", ink: "#fbf0f5", quiet: "#d8bdca" },
    { ground: "#192b35", inset: "#203541", accent: "#89c5cc", ink: "#eef6f4", quiet: "#bfd0d1" },
    { ground: "#302b20", inset: "#3a3426", accent: "#d7bd79", ink: "#f8f3e8", quiet: "#d4cbb4" },
  ] as const;

  const sourceTitle = typeof title === "string" ? title : "";
  const sourceAuthor = typeof author === "string" ? author : "";
  const seed = `${sourceTitle}\u0000${sourceAuthor}`;
  let hash = 2166136261;
  for (const character of seed) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  const palette = palettes[(hash >>> 0) % palettes.length];

  const cleanXmlText = (value: string) =>
    Array.from(value)
      .filter((character) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(character))
      .map((character) => {
        const point = character.codePointAt(0) ?? 0;
        return (point >= 0xd800 && point <= 0xdfff) || point === 0xfffe || point === 0xffff ? "\uFFFD" : character;
      })
      .join("")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");

  // Use a conservative glyph-width estimate, then break oversized words by
  // Unicode code point so even unbroken scripts and identifiers remain bounded.
  const glyphWidth = (character: string) => {
    if (/\s/u.test(character)) return 0.34;
    if (/[ilI.,:;!'|`]/u.test(character)) return 0.32;
    if (/[MW@#%&]/u.test(character)) return 0.9;
    if (/\p{Mark}/u.test(character)) return 0;
    return 0.58;
  };

  const wrap = (value: string, maxUnits: number): string[] => {
    const paragraphs = value.replace(/\r\n?/g, "\n").split("\n");
    const lines: string[] = [];

    for (const paragraph of paragraphs) {
      const words = paragraph.trim().split(/\s+/u).filter(Boolean);
      if (!words.length) {
        if (paragraph.length === 0 && lines.length) lines.push("");
        continue;
      }

      let line = "";
      let units = 0;
      for (const word of words) {
        const pieces: string[] = [];
        let piece = "";
        let pieceUnits = 0;
        for (const character of Array.from(word)) {
          const width = glyphWidth(character);
          if (piece && pieceUnits + width > maxUnits) {
            pieces.push(piece);
            piece = "";
            pieceUnits = 0;
          }
          piece += character;
          pieceUnits += width;
        }
        if (piece) pieces.push(piece);

        for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex += 1) {
          const part = pieces[pieceIndex];
          const partUnits = Array.from(part).reduce((sum, character) => sum + glyphWidth(character), 0);
          const separator = line ? 0.34 : 0;
          if (line && units + separator + partUnits > maxUnits) {
            lines.push(line);
            line = "";
            units = 0;
          }
          if (line) {
            line += " ";
            units += 0.34;
          }
          line += part;
          units += partUnits;
          if (pieceIndex < pieces.length - 1) {
            lines.push(line);
            line = "";
            units = 0;
          }
        }
      }
      if (line) lines.push(line);
    }
    return lines;
  };

  const boundedLines = (value: string, width: number, maximum: number) => {
    const lines = wrap(value, width);
    if (lines.length <= maximum) return lines;
    const last = Array.from(lines[maximum - 1]).slice(0, -1).join("").trimEnd();
    return [...lines.slice(0, maximum - 1), `${last}…`];
  };
  const titleLines = boundedLines(sourceTitle, 6.4, 8);
  const authorLines = sourceAuthor.trim() ? boundedLines(sourceAuthor.trim(), 29, 3) : [];
  const titleLineCount = Math.max(1, titleLines.length);
  const authorLineCount = authorLines.length;

  // Scale the title to the available poster area; the generous side inset also
  // keeps it clear of crops when a portrait is rendered in a narrower frame.
  const titleSize = Math.max(32, Math.min(100, 418 / titleLineCount));
  const titleLeading = titleSize * 1.13;
  const authorSize = authorLineCount > 1 ? 28 : 36;
  const authorLeading = authorSize * 1.25;
  const titleHeight = titleLineCount * titleLeading;
  const authorHeight = authorLineCount ? authorLineCount * authorLeading + 36 : 0;
  const groupHeight = titleHeight + authorHeight;
  const groupTop = Math.max(180, (900 - groupHeight) / 2 + 8);
  const titleY = groupTop + titleSize;
  const authorY = groupTop + titleHeight + (authorLineCount ? 42 : 0);

  const renderLines = (
    lines: string[],
    x: number,
    firstY: number,
    leading: number,
    size: number,
    fill: string,
    weight: number,
  ) =>
    lines
      .map((line, index) => {
        const measuredWidth = Array.from(line).reduce((sum, character) => sum + glyphWidth(character), 0) * size;
        const textWidth = Math.max(size * 0.5, Math.min(380, measuredWidth));
        return `<text x="${x}" y="${firstY + index * leading}" text-anchor="middle" font-size="${size}" font-weight="${weight}" fill="${fill}" textLength="${textWidth.toFixed(1)}" lengthAdjust="spacingAndGlyphs">${cleanXmlText(line) || " "}</text>`;
      })
      .join("");

  const titleMarkup = titleLines.length
    ? renderLines(titleLines, 300, titleY, titleLeading, titleSize, palette.ink, 650)
    : "";
  const authorMarkup = authorLines.length
    ? renderLines(authorLines, 300, authorY, authorLeading, authorSize, palette.quiet, 450)
    : "";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900" font-family="system-ui, sans-serif" role="img" aria-label="${cleanXmlText([sourceTitle, sourceAuthor].filter(Boolean).join(" — ").slice(0, 1400))}" preserveAspectRatio="xMidYMid slice">
<rect width="600" height="900" fill="${palette.ground}"/>
<rect x="30" y="30" width="540" height="840" rx="3" fill="${palette.inset}" stroke="${palette.accent}" stroke-opacity=".24"/>
<path d="M74 88h56M74 88v56M526 812h-56M526 812v-56" fill="none" stroke="${palette.accent}" stroke-opacity=".62" stroke-width="2"/>
<rect x="74" y="173" width="32" height="3" rx="1.5" fill="${palette.accent}"/>
${titleMarkup}
${authorMarkup}
<line x1="74" y1="790" x2="526" y2="790" stroke="${palette.accent}" stroke-opacity=".28"/>
<text x="74" y="823" font-family="'Plus Jakarta Sans', 'Poppins', sans-serif" font-size="12" font-weight="700" letter-spacing="2.1" fill="${palette.quiet}">CONSUMED</text>
<text x="526" y="823" text-anchor="end" font-family="'Plus Jakarta Sans', 'Poppins', sans-serif" font-size="11" font-weight="500" letter-spacing="1.2" fill="${palette.quiet}" fill-opacity=".76">BOOK</text>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
