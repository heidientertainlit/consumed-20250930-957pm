import { createHmac, timingSafeEqual } from "crypto";
import fs from "fs";
import path from "path";
import sharp from "sharp";

export type ShareCardKind =
  | "invite"
  | "profile"
  | "challenge"
  | "post"
  | "media"
  | "tribe"
  | "list"
  | "ranking"
  | "dna"
  | "leaderboard"
  | "play"
  | "general";

type ShareCardPayload = {
  version: 1;
  kind: ShareCardKind;
  eyebrow: string;
  title: string;
  description: string;
  authorName?: string;
  creator?: string;
  mediaTitle?: string;
  mediaType?: string;
  rating?: number;
  quote?: string;
  posterUrl?: string;
};

type ArtworkAssets = {
  logo: string;
  purpleLogo: string | null;
  regular: string;
  semibold: string;
  bold: string;
  fraunces: string;
};

let artworkAssets: ArtworkAssets | null = null;
let fontconfigInitialized = false;

function ensureFontconfig(): void {
  if (fontconfigInitialized) return;
  fontconfigInitialized = true;
  try {
    const assetsDir = path.resolve(process.cwd(), "server", "assets");
    const confPath = "/tmp/consumed-share-fonts.conf";
    const cacheDir = "/tmp/consumed-fc-cache";
    const xml = `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${assetsDir}</dir>
  <cachedir>${cacheDir}</cachedir>
</fontconfig>
`;
    fs.writeFileSync(confPath, xml, "utf8");
    if (!process.env.FONTCONFIG_FILE) {
      process.env.FONTCONFIG_FILE = confPath;
    }
  } catch {
    // Non-fatal: falls back to system fonts if /tmp is unavailable.
  }
}

ensureFontconfig();

function signingSecret(): string {
  return process.env.SESSION_SECRET || "";
}

function sign(encodedPayload: string): string {
  return createHmac("sha256", signingSecret()).update(encodedPayload).digest("base64url");
}

function compact(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/\s+/g, " ").trim();
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 1).trimEnd()}…`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function fileData(...segments: string[]): string {
  return fs.readFileSync(path.resolve(process.cwd(), ...segments)).toString("base64");
}

function optionalFileData(...segments: string[]): string | null {
  try {
    return fs.readFileSync(path.resolve(process.cwd(), ...segments)).toString("base64");
  } catch {
    return null;
  }
}

function loadArtworkAssets(): ArtworkAssets {
  if (artworkAssets) return artworkAssets;
  artworkAssets = {
    logo: fileData("client", "public", "consumed-logo-white.png"),
    purpleLogo: optionalFileData("client", "src", "assets", "consumed_logo_purple_trimmed.png"),
    regular: fileData("server", "assets", "Poppins-Regular.ttf"),
    semibold: fileData("server", "assets", "Poppins-SemiBold.ttf"),
    bold: fileData("server", "assets", "Poppins-Bold.ttf"),
    fraunces: fileData("server", "assets", "Fraunces.ttf"),
  };
  return artworkAssets;
}

function wrapText(value: string, maxCharacters: number, maxLines: number): string[] {
  const words = value.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  for (const word of words) {
    const current = lines[lines.length - 1];
    if (!current) {
      lines.push(word);
    } else if (`${current} ${word}`.length <= maxCharacters) {
      lines[lines.length - 1] = `${current} ${word}`;
    } else if (lines.length < maxLines) {
      lines.push(word);
    } else {
      lines[maxLines - 1] = compact(`${lines[maxLines - 1]} ${word}`, maxCharacters);
    }
  }
  return lines.slice(0, maxLines);
}

function visualSvg(kind: ShareCardKind): string {
  if (kind === "play" || kind === "challenge") {
    return `
      <circle cx="930" cy="243" r="104" fill="none" stroke="#c084fc" stroke-width="5"/>
      <path d="M878 226q16-18 32 0M950 226q16-18 32 0M880 270q50 44 100 0" fill="none" stroke="#d8b4fe" stroke-width="14" stroke-linecap="round"/>`;
  }
  if (kind === "dna" || kind === "profile") {
    return `
      <path d="M862 150c104 45 104 141 0 186M998 150c-104 45-104 141 0 186M879 178h102M862 242h136M879 307h102" fill="none" stroke="#c084fc" stroke-width="8" stroke-linecap="round" opacity=".9"/>`;
  }
  if (kind === "tribe" || kind === "invite") {
    return `
      <circle cx="930" cy="205" r="46" fill="none" stroke="#c084fc" stroke-width="8"/>
      <circle cx="855" cy="233" r="32" fill="none" stroke="#8b5cf6" stroke-width="7"/>
      <circle cx="1005" cy="233" r="32" fill="none" stroke="#8b5cf6" stroke-width="7"/>
      <path d="M856 323c8-42 35-64 74-64s66 22 74 64M803 318c6-30 24-47 52-47M1005 271c28 0 46 17 52 47" fill="none" stroke="#c084fc" stroke-width="8" stroke-linecap="round"/>`;
  }
  if (kind === "media" || kind === "post" || kind === "list" || kind === "ranking") {
    return `
      <rect x="839" y="152" width="126" height="176" rx="17" fill="none" stroke="#8b5cf6" stroke-width="8" transform="rotate(-9 902 240)"/>
      <rect x="899" y="151" width="126" height="176" rx="17" fill="#28105b" stroke="#c084fc" stroke-width="8" transform="rotate(8 962 239)"/>
      <path d="M927 279l27-31 22 21 21-26" fill="none" stroke="#60a5fa" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return "";
}

function renderShareCardSvg(payload: ShareCardPayload): string {
  const assets = loadArtworkAssets();
  const titleLines = wrapText(payload.title, 25, 3);
  const titleFontSize = titleLines.length === 3 ? 46 : 52;
  const titleLineHeight = titleFontSize + 10;
  const isPlayCard = payload.kind === "play";
  const titleY = isPlayCard ? 184 : 220;
  const titleTspans = titleLines
    .map((line, index) => `<tspan x="58" dy="${index === 0 ? 0 : titleLineHeight}">${escapeXml(line)}</tspan>`)
    .join("");
  const descriptionY = titleY + (titleLines.length - 1) * titleLineHeight + 58;
  const showVisual = payload.kind !== "leaderboard" && titleLines.join(" ").length < 55;
  const description = compact(payload.description, showVisual ? 46 : 66);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <defs>
      <style>
        @font-face { font-family: "Poppins"; src: url(data:font/ttf;base64,${assets.regular}) format("truetype"); font-weight: 400; }
        @font-face { font-family: "Poppins"; src: url(data:font/ttf;base64,${assets.semibold}) format("truetype"); font-weight: 600; }
        @font-face { font-family: "Poppins"; src: url(data:font/ttf;base64,${assets.bold}) format("truetype"); font-weight: 700; }
        @font-face { font-family: "Fraunces"; src: url(data:font/ttf;base64,${assets.fraunces}) format("truetype"); font-weight: 100 900; }
      </style>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#070817"/>
        <stop offset=".66" stop-color="#11112a"/>
        <stop offset="1" stop-color="#1d103a"/>
      </linearGradient>
      <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#a855f7"/>
        <stop offset="1" stop-color="#3b82f6"/>
      </linearGradient>
      <radialGradient id="glow">
        <stop offset="0" stop-color="#7c3aed" stop-opacity=".24"/>
        <stop offset="1" stop-color="#7c3aed" stop-opacity="0"/>
      </radialGradient>
    </defs>

    <rect width="1200" height="630" rx="30" fill="url(#bg)"/>
    <circle cx="940" cy="220" r="330" fill="url(#glow)"/>
    <image href="data:image/png;base64,${assets.logo}" x="58" y="42" width="285" height="66" preserveAspectRatio="xMinYMid meet"/>

    ${isPlayCard ? "" : `
      <rect x="58" y="124" width="${Math.max(180, payload.eyebrow.length * 13 + 52)}" height="42" rx="21" fill="#7c3aed" fill-opacity=".14" stroke="#a855f7" stroke-opacity=".18"/>
      <circle cx="82" cy="145" r="9" fill="url(#accent)"/>
      <text x="102" y="152" fill="#d8b4fe" font-family="Poppins" font-size="17" font-weight="600" letter-spacing=".5">${escapeXml(payload.eyebrow)}</text>
    `}

    <text x="58" y="${titleY}" fill="#fff" font-family="${isPlayCard ? "Fraunces" : "Poppins"}" font-size="${titleFontSize}" font-weight="${isPlayCard ? "600" : "700"}" letter-spacing="-1.8">${titleTspans}</text>
    ${isPlayCard ? "" : `<text x="58" y="${descriptionY}" fill="#d7d2de" font-family="Poppins" font-size="24" font-weight="400">${escapeXml(description)}</text>`}
    ${showVisual ? visualSvg(payload.kind) : ""}

    <g transform="translate(64 399)" fill="none" stroke="#d8d0e3" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".8">
      <g transform="translate(0 0)">
        <rect x="0" y="4" width="38" height="28" rx="5"/>
        <path d="M5 4l6 8 7-8 7 8 7-8M8 20h22"/>
      </g>
      <g transform="translate(78 0)">
        <rect x="0" y="6" width="38" height="25" rx="5"/>
        <path d="M13 1l6 5 6-5M13 36h12"/>
      </g>
      <g transform="translate(156 0)">
        <path d="M2 5c9-3 16-1 18 3v27c-3-4-10-6-18-3V5ZM38 5c-9-3-16-1-18 3v27c3-4 10-6 18-3V5Z"/>
      </g>
      <g transform="translate(238 0)">
        <path d="M27 3v23a9 9 0 1 1-6-8V8l17-4v18a9 9 0 1 1-6-8"/>
      </g>
    </g>

    <path d="M36 476h1128" stroke="#7c3aed" stroke-width="2" opacity=".72"/>
    <text x="58" y="535" fill="#fff" font-family="Poppins" font-size="28" font-weight="600">See what everyone’s consuming.</text>
    <text x="58" y="579" fill="#d7d2de" font-family="Poppins" font-size="22" font-weight="400">Discover your Entertainment DNA. Find your people.</text>
    <path d="M1081 548h44m-16-16 16 16-16 16" fill="none" stroke="#a855f7" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

function formatPostRating(rating: number): string {
  return Number.isInteger(rating) ? String(rating) : rating.toFixed(2).replace(/0$/, "");
}

function starPolygonPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${(cx + Math.cos(angle) * rad).toFixed(1)},${(cy + Math.sin(angle) * rad).toFixed(1)}`);
  }
  return pts.join(" ");
}

function renderPostShareCardSvg(payload: ShareCardPayload, hasPoster: boolean): string {
  const assets = loadArtworkAssets();
  const W = 900;
  const H = 1120;
  const CX = W / 2;
  const posterW = 352;
  const posterH = 528;
  const posterX = (W - posterW) / 2;
  const posterY = 148;

  const author = compact(payload.authorName || "Someone", 32);
  const mediaTitle = compact(payload.mediaTitle || payload.title, 70);
  const titleLines = wrapText(mediaTitle, 24, 2);
  const quoteText = compact(payload.quote || "", 120);
  const quoteLines = quoteText ? wrapText(`“${quoteText}”`, 38, 2) : [];
  const rawType = (payload.mediaType || "").trim();
  const typeLabel = rawType
    ? (rawType.toLowerCase() === "tv" ? "TV" : rawType.charAt(0).toUpperCase() + rawType.slice(1).toLowerCase())
    : "";
  const ratingVal = typeof payload.rating === "number" && Number.isFinite(payload.rating) && payload.rating > 0
    ? Math.min(5, Math.max(0, payload.rating))
    : null;

  const titleStartY = posterY + posterH + 58;
  const titleLineHeight = 46;
  const titleTspans = titleLines
    .map((line, i) => `<tspan x="${CX}" dy="${i === 0 ? 0 : titleLineHeight}">${escapeXml(line)}</tspan>`)
    .join("");
  let cursorY = titleStartY + (titleLines.length - 1) * titleLineHeight;

  let starsSvg = "";
  if (ratingVal !== null) {
    const starsY = cursorY + 46;
    const starR = 21;
    const starGap = 52;
    const totalStarsW = (5 - 1) * starGap;
    const firstStarCx = CX - totalStarsW / 2;
    const starClips: string[] = [];
    const starShapes: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const cx = firstStarCx + (i - 1) * starGap;
      const pts = starPolygonPoints(cx, starsY, starR);
      starShapes.push(`<polygon points="${pts}" fill="#e5e1f0"/>`);
      const fillPct = Math.max(0, Math.min(1, ratingVal - (i - 1)));
      if (fillPct > 0) {
        const clipId = `sc-${i}`;
        starClips.push(`<clipPath id="${clipId}"><rect x="${cx - starR}" y="${starsY - starR}" width="${(starR * 2 * fillPct).toFixed(1)}" height="${starR * 2}"/></clipPath>`);
        starShapes.push(`<polygon points="${pts}" fill="#facc15" clip-path="url(#${clipId})"/>`);
      }
    }
    starsSvg = `
      <defs>${starClips.join("")}</defs>
      ${starShapes.join("")}
      <text x="${CX}" y="${starsY + 52}" text-anchor="middle" fill="#b45309" font-family="Poppins" font-size="25" font-weight="700">${escapeXml(formatPostRating(ratingVal))} / 5</text>
    `;
    cursorY = starsY + 86;
  } else {
    cursorY += 44;
  }

  let quoteAndAuthorSvg = "";
  if (quoteLines.length > 0) {
    const quoteTspans = quoteLines
      .map((line, i) => `<tspan x="${CX}" dy="${i === 0 ? 0 : 32}">${escapeXml(line)}</tspan>`)
      .join("");
    const attrY = Math.min(cursorY + quoteLines.length * 32 + 12, 976);
    quoteAndAuthorSvg = `
      <text x="${CX}" y="${cursorY}" text-anchor="middle" fill="#3f3a52" font-family="Poppins" font-size="22" font-weight="400">${quoteTspans}</text>
      <text x="${CX}" y="${attrY}" text-anchor="middle" fill="#6b6580" font-family="Poppins" font-size="21" font-weight="600">— ${escapeXml(author)}</text>
    `;
  } else {
    quoteAndAuthorSvg = `
      <text x="${CX}" y="${Math.min(cursorY + 6, 976)}" text-anchor="middle" fill="#6b6580" font-family="Poppins" font-size="21" font-weight="600">— ${escapeXml(author)}</text>
    `;
  }

  const pillW = typeLabel ? Math.max(96, typeLabel.length * 14 + 42) : 0;
  const pillX = W - 52 - pillW;

  const posterFallback = hasPoster ? "" : `
    <rect x="${posterX}" y="${posterY}" width="${posterW}" height="${posterH}" rx="24" fill="#ede9f8"/>
    ${wrapText(mediaTitle, 14, 4).map((line, idx, arr) => {
      const y = posterY + posterH / 2 - ((arr.length - 1) * 20) + idx * 40;
      return `<text x="${CX}" y="${y}" text-anchor="middle" fill="#7c6bb0" font-family="Poppins" font-size="28" font-weight="600">${escapeXml(line)}</text>`;
    }).join("")}
  `;

  const logoSvg = assets.purpleLogo
    ? `<image href="data:image/png;base64,${assets.purpleLogo}" x="${CX - 110}" y="1020" width="220" height="50" preserveAspectRatio="xMidYMid meet"/>`
    : `<text x="${CX}" y="1056" text-anchor="middle" fill="#5b21b6" font-family="Poppins" font-size="38" font-weight="700">consumed</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" fill="#ffffff"/>
    <rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="34" fill="#ffffff" stroke="#ede9f5" stroke-width="2"/>

    <!-- Centered author + shared on @consumed header -->
    <text x="${CX}" y="76" text-anchor="middle" fill="#1f1b2e" font-family="Poppins" font-size="26" font-weight="600">${escapeXml(author)}</text>
    <text x="${CX}" y="108" text-anchor="middle" fill="#8b84a0" font-family="Poppins" font-size="20" font-weight="400">shared on @consumed</text>

    ${typeLabel ? `
      <rect x="${pillX}" y="48" width="${pillW}" height="42" rx="21" fill="#f3effc"/>
      <text x="${pillX + pillW / 2}" y="76" text-anchor="middle" fill="#7c3aed" font-family="Poppins" font-size="19" font-weight="600">${escapeXml(typeLabel)}</text>
    ` : ""}

    <!-- Soft drop shadow behind centered poster -->
    <rect x="${posterX}" y="${posterY + 14}" width="${posterW}" height="${posterH}" rx="24" fill="#1f1b2e" opacity="0.14"/>
    ${posterFallback}

    <text x="${CX}" y="${titleStartY}" text-anchor="middle" fill="#1f1b2e" font-family="Poppins" font-size="38" font-weight="600" letter-spacing="-0.6">${titleTspans}</text>

    ${starsSvg}
    ${quoteAndAuthorSvg}
    ${logoSvg}
  </svg>`;
}

function renderMediaShareCardSvg(payload: ShareCardPayload, hasPoster: boolean): string {
  const assets = loadArtworkAssets();
  const W = 900;
  const H = 1120;
  const CX = W / 2;
  const posterW = 352;
  const posterH = 528;
  const posterX = (W - posterW) / 2;
  const posterY = 148;

  const mediaTitle = compact(payload.mediaTitle || payload.title, 70);
  const titleLines = wrapText(mediaTitle, 24, 2);
  const creator = compact(payload.creator || "", 50);
  const rawType = (payload.mediaType || "").trim();
  const typeLabel = rawType
    ? (rawType.toLowerCase() === "tv" ? "TV" : rawType.charAt(0).toUpperCase() + rawType.slice(1).toLowerCase())
    : "";
  const ratingVal = typeof payload.rating === "number" && Number.isFinite(payload.rating) && payload.rating > 0
    ? Math.min(5, Math.max(0, payload.rating))
    : null;

  const titleStartY = posterY + posterH + 58;
  const titleLineHeight = 46;
  const titleTspans = titleLines
    .map((line, i) => `<tspan x="${CX}" dy="${i === 0 ? 0 : titleLineHeight}">${escapeXml(line)}</tspan>`)
    .join("");
  let cursorY = titleStartY + (titleLines.length - 1) * titleLineHeight;

  let creatorSvg = "";
  if (creator) {
    cursorY += 40;
    creatorSvg = `<text x="${CX}" y="${cursorY}" text-anchor="middle" fill="#6b6580" font-family="Poppins" font-size="24" font-weight="500">by ${escapeXml(creator)}</text>`;
  }

  let starsSvg = "";
  if (ratingVal !== null) {
    const starsY = cursorY + 48;
    const starR = 21;
    const starGap = 52;
    const totalStarsW = (5 - 1) * starGap;
    const firstStarCx = CX - totalStarsW / 2;
    const starClips: string[] = [];
    const starShapes: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const cx = firstStarCx + (i - 1) * starGap;
      const pts = starPolygonPoints(cx, starsY, starR);
      starShapes.push(`<polygon points="${pts}" fill="#e5e1f0"/>`);
      const fillPct = Math.max(0, Math.min(1, ratingVal - (i - 1)));
      if (fillPct > 0) {
        const clipId = `mc-${i}`;
        starClips.push(`<clipPath id="${clipId}"><rect x="${cx - starR}" y="${starsY - starR}" width="${(starR * 2 * fillPct).toFixed(1)}" height="${starR * 2}"/></clipPath>`);
        starShapes.push(`<polygon points="${pts}" fill="#facc15" clip-path="url(#${clipId})"/>`);
      }
    }
    starsSvg = `
      <defs>${starClips.join("")}</defs>
      ${starShapes.join("")}
      <text x="${CX}" y="${starsY + 52}" text-anchor="middle" fill="#b45309" font-family="Poppins" font-size="25" font-weight="700">${escapeXml(formatPostRating(ratingVal))} / 5</text>
    `;
    cursorY = starsY + 86;
  } else {
    cursorY += 48;
  }

  const subtitleY = Math.min(cursorY + 6, 976);

  const pillW = typeLabel ? Math.max(96, typeLabel.length * 14 + 42) : 0;
  const pillX = W - 52 - pillW;

  const posterFallback = hasPoster ? "" : `
    <rect x="${posterX}" y="${posterY}" width="${posterW}" height="${posterH}" rx="24" fill="#ede9f8"/>
    ${wrapText(mediaTitle, 14, 4).map((line, idx, arr) => {
      const y = posterY + posterH / 2 - ((arr.length - 1) * 20) + idx * 40;
      return `<text x="${CX}" y="${y}" text-anchor="middle" fill="#7c6bb0" font-family="Poppins" font-size="28" font-weight="600">${escapeXml(line)}</text>`;
    }).join("")}
  `;

  const logoSvg = assets.purpleLogo
    ? `<image href="data:image/png;base64,${assets.purpleLogo}" x="${CX - 110}" y="1020" width="220" height="50" preserveAspectRatio="xMidYMid meet"/>`
    : `<text x="${CX}" y="1056" text-anchor="middle" fill="#5b21b6" font-family="Poppins" font-size="38" font-weight="700">consumed</text>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" fill="#ffffff"/>
    <rect x="10" y="10" width="${W - 20}" height="${H - 20}" rx="34" fill="#ffffff" stroke="#ede9f5" stroke-width="2"/>

    <!-- Centered shared on @consumed header -->
    <text x="${CX}" y="88" text-anchor="middle" fill="#8b84a0" font-family="Poppins" font-size="21" font-weight="500">shared on @consumed</text>

    ${typeLabel ? `
      <rect x="${pillX}" y="58" width="${pillW}" height="42" rx="21" fill="#f3effc"/>
      <text x="${pillX + pillW / 2}" y="86" text-anchor="middle" fill="#7c3aed" font-family="Poppins" font-size="19" font-weight="600">${escapeXml(typeLabel)}</text>
    ` : ""}

    <!-- Soft drop shadow behind centered poster -->
    <rect x="${posterX}" y="${posterY + 14}" width="${posterW}" height="${posterH}" rx="24" fill="#1f1b2e" opacity="0.14"/>
    ${posterFallback}

    <text x="${CX}" y="${titleStartY}" text-anchor="middle" fill="#1f1b2e" font-family="Poppins" font-size="38" font-weight="600" letter-spacing="-0.6">${titleTspans}</text>

    ${creatorSvg}
    ${starsSvg}

    <text x="${CX}" y="${subtitleY}" text-anchor="middle" fill="#8b84a0" font-family="Poppins" font-size="21" font-weight="400">See ratings &amp; takes on Consumed</text>

    ${logoSvg}
  </svg>`;
}

async function fetchRoundedPosterBuffer(posterUrl: string, width = 352, height = 528, radius = 24): Promise<Buffer | null> {
  try {
    const parsed = new URL(posterUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host === "127.0.0.1" || host.startsWith("10.") || host.startsWith("192.168.") || host.endsWith(".internal")) {
      return null;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    try {
      const response = await fetch(parsed.toString(), {
        signal: controller.signal,
        headers: { "User-Agent": "ConsumedShareCard/1.0" },
      });
      if (!response.ok) return null;
      const buf = Buffer.from(await response.arrayBuffer());
      const mask = Buffer.from(
        `<svg width="${width}" height="${height}"><rect x="0" y="0" width="${width}" height="${height}" rx="${radius}" ry="${radius}" fill="#fff"/></svg>`
      );
      return await sharp(buf)
        .resize(width, height, { fit: "cover", position: "center" })
        .composite([{ input: mask, blend: "dest-in" }])
        .png()
        .toBuffer();
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export function createShareCardToken(input: Omit<ShareCardPayload, "version">): string | null {
  if (!signingSecret()) return null;
  const payload: ShareCardPayload = {
    version: 1,
    kind: input.kind,
    eyebrow: compact(input.eyebrow, 28),
    title: compact(input.title, 90),
    description: compact(input.description, 120),
    ...(input.authorName ? { authorName: compact(input.authorName, 40) } : {}),
    ...(input.creator ? { creator: compact(input.creator, 60) } : {}),
    ...(input.mediaTitle ? { mediaTitle: compact(input.mediaTitle, 80) } : {}),
    ...(input.mediaType ? { mediaType: compact(input.mediaType, 24) } : {}),
    ...(typeof input.rating === "number" && Number.isFinite(input.rating) && input.rating > 0 ? { rating: input.rating } : {}),
    ...(input.quote ? { quote: compact(input.quote, 180) } : {}),
    ...(input.posterUrl ? { posterUrl: input.posterUrl.slice(0, 500) } : {}),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encodedPayload}.${sign(encodedPayload)}`;
}

function verifyShareCardToken(token: string): ShareCardPayload | null {
  if (!signingSecret()) return null;
  const [encodedPayload, suppliedSignature, extra] = token.split(".");
  if (!encodedPayload || !suppliedSignature || extra) return null;
  const expectedSignature = sign(encodedPayload);
  const supplied = Buffer.from(suppliedSignature);
  const expected = Buffer.from(expectedSignature);
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8"));
    if (
      payload?.version !== 1
      || typeof payload?.kind !== "string"
      || typeof payload?.eyebrow !== "string"
      || typeof payload?.title !== "string"
      || typeof payload?.description !== "string"
    ) return null;
    return payload as ShareCardPayload;
  } catch {
    return null;
  }
}

export async function handleShareCardImageRequest(req: any, res: any) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).end();
  }
  const token = typeof req.query?.token === "string" ? req.query.token : "";
  const payload = verifyShareCardToken(token);
  if (!payload) return res.status(400).json({ error: "Invalid share card" });

  ensureFontconfig();
  let png: Buffer;
  if (payload.kind === "post" && payload.mediaTitle) {
    const posterBuf = payload.posterUrl ? await fetchRoundedPosterBuffer(payload.posterUrl, 352, 528, 24) : null;
    const base = sharp(Buffer.from(renderPostShareCardSvg(payload, Boolean(posterBuf))));
    png = await (posterBuf
      ? base.composite([{ input: posterBuf, left: 274, top: 148 }])
      : base
    ).png({ compressionLevel: 9 }).toBuffer();
  } else if (payload.kind === "media" && payload.mediaTitle) {
    const posterBuf = payload.posterUrl ? await fetchRoundedPosterBuffer(payload.posterUrl, 352, 528, 24) : null;
    const base = sharp(Buffer.from(renderMediaShareCardSvg(payload, Boolean(posterBuf))));
    png = await (posterBuf
      ? base.composite([{ input: posterBuf, left: 274, top: 148 }])
      : base
    ).png({ compressionLevel: 9 }).toBuffer();
  } else {
    png = await sharp(Buffer.from(renderShareCardSvg(payload)))
      .png({ compressionLevel: 9 })
      .toBuffer();
  }
  res.setHeader("Content-Type", "image/png");
  res.setHeader("Content-Length", String(png.length));
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  return res.status(200).send(png);
}