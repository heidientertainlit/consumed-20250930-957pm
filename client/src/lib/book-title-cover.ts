/**
 * Creates a small, deterministic Consumed title card for books without artwork.
 * The SVG is intentionally typographic rather than an imitation of a real jacket.
 */
export function createBookTitleCover(title: string, author?: string): string {
  const palette = {
    ground: "#241342",
    accent: "#bda5df",
    ink: "#fffaf0",
    quiet: "#c5b1df",
  } as const;

  const sourceTitle = typeof title === "string" ? title : "";
  const sourceAuthor = typeof author === "string" ? author : "";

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
  const titleLines = boundedLines(sourceTitle, 5.6, 8);
  const authorLines = sourceAuthor.trim()
    ? boundedLines(sourceAuthor.trim().toUpperCase(), 26, 3)
    : [];
  const titleLineCount = Math.max(1, titleLines.length);
  const authorLineCount = authorLines.length;

  // Reserve a quiet header above the title and a generous lower margin for
  // the author. Scaling the whole typographic block keeps even long metadata
  // clear of both the inset frame and the BOOK/divider treatment.
  const widestTitle = Math.max(
    1,
    ...titleLines.map((line) => Array.from(line).reduce((sum, character) => sum + glyphWidth(character), 0)),
  );
  const titleSize = Math.max(32, Math.min(100, 460 / widestTitle, 390 / titleLineCount / 1.12));
  const titleLeading = titleSize * 1.12;
  const authorSize = authorLineCount > 1 ? 25 : 35;
  const authorLeading = authorSize * 1.22;
  const titleHeight = titleLineCount * titleLeading;
  const authorHeight = authorLineCount ? authorLineCount * authorLeading + 42 : 0;
  const groupHeight = titleHeight + authorHeight;
  const groupTop = Math.max(248, Math.min(372, 500 - groupHeight / 2));
  const titleY = groupTop + titleSize;
  const authorY = groupTop + titleHeight + (authorLineCount ? 42 + authorSize : 0);

  const renderLines = (
    lines: string[],
    x: number,
    firstY: number,
    leading: number,
    size: number,
    fill: string,
    weight: number,
    letterSpacing = 0,
  ) =>
    lines
      .map((line, index) => {
        const measuredWidth = Array.from(line).reduce((sum, character) => sum + glyphWidth(character), 0) * size +
          Math.max(0, Array.from(line).length - 1) * letterSpacing;
        const textWidth = Math.max(size * 0.5, Math.min(460, measuredWidth));
        return `<text x="${x}" y="${firstY + index * leading}" text-anchor="middle" font-size="${size}" font-weight="${weight}" letter-spacing="${letterSpacing}" fill="${fill}" textLength="${textWidth.toFixed(1)}" lengthAdjust="spacingAndGlyphs">${cleanXmlText(line) || " "}</text>`;
      })
      .join("");

  const titleMarkup = titleLines.length
    ? renderLines(titleLines, 300, titleY, titleLeading, titleSize, palette.ink, 600)
    : "";
  const authorMarkup = authorLines.length
    ? renderLines(authorLines, 300, authorY, authorLeading, authorSize, palette.quiet, 450, 5.5)
    : "";

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900" font-family="ui-serif, Georgia, Cambria, &quot;Times New Roman&quot;, Times, serif" role="img" aria-label="${cleanXmlText([sourceTitle, sourceAuthor].filter(Boolean).join(" — ").slice(0, 1400))}" preserveAspectRatio="xMidYMid slice">
<rect width="600" height="900" fill="${palette.ground}"/>
<rect x="32" y="32" width="536" height="836" rx="14" fill="none" stroke="${palette.accent}" stroke-opacity=".9" stroke-width="2.5"/>
<text x="300" y="126" text-anchor="middle" font-family="system-ui, sans-serif" font-size="25" font-weight="500" letter-spacing="9" fill="${palette.quiet}">BOOK</text>
<line x1="248" y1="220" x2="352" y2="220" stroke="${palette.accent}" stroke-width="2"/>
${titleMarkup}
<g font-family="system-ui, sans-serif">${authorMarkup}</g>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
