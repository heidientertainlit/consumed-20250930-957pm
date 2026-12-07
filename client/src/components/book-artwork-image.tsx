import { useEffect, useMemo, useRef, useState, type ImgHTMLAttributes } from "react";
import { cachedGooglePosterArtwork, googlePosterReference, prepareBookArtwork, queueVisibleBookArtwork } from "@/lib/book-artwork";
import { createBookTitleCover } from "@/lib/book-title-cover";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "@/lib/supabase";

interface BookArtworkImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  coverTitle?: string;
  coverAuthor?: string;
  /** Explicit opt-in from a known book slot; does not trigger catalog lookups. */
  fallbackWhenMissing?: boolean;
}

/** Display classification only; never resolves or changes a media identity. */
export function isBookArtworkType(type: unknown): boolean {
  return typeof type === "string" && /^books?$/i.test(type.trim());
}

/** A normal image with visible-only recovery for nonempty Google book posters.
 * All validation, provider lookups and same-work decisions stay in the existing
 * server resolver. The original object/record is never mutated or saved.
 */
export function BookArtworkImage({ src: suppliedSrc, coverTitle, coverAuthor, fallbackWhenMissing = false, ...props }: BookArtworkImageProps) {
  // Older list view models substitute this stock photo for missing artwork.
  // Ignore it only in an explicitly identified book slot; never alter the model.
  const src = fallbackWhenMissing && suppliedSrc === "https://images.unsplash.com/photo-1481627834876-b7833e8f5570?w=80&h=80&fit=crop"
    ? "" : suppliedSrc;
  const element = useRef<HTMLImageElement>(null);
  const [choice, setChoice] = useState<{ original: string; image: string | null } | null>(null);
  const googlePoster = useMemo(() => googlePosterReference(src), [src]);
  useEffect(() => {
    const media = googlePosterReference(src);
    if (!media || !element.current) return;
    let active = true;
    let started = false;
    const recover = () => {
      if (started || !active) return;
      started = true;
      void queueVisibleBookArtwork(async () => {
        if (!active) return;
        const result: Record<string, unknown> = await prepareBookArtwork(media, {
          supabaseUrl: SUPABASE_URL, accessToken: SUPABASE_ANON_KEY, display: true,
        });
        if (active) setChoice({ original: media.image,
          image: result.artwork_resolution_version === 1 && typeof result.image === "string" ? result.image : null });
      }).catch(() => {
        // Unknown artwork stays behind the title cover; never expose an unchecked
        // Google default just because validation was unavailable.
        if (active) setChoice({ original: media.image, image: null });
      });
    };
    const observer = typeof IntersectionObserver === "undefined" ? null :
      new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          observer?.disconnect();
          recover();
        }
      });
    if (observer) observer.observe(element.current); else recover();
    return () => { active = false; observer?.disconnect(); };
  }, [src]);
  const resolved = choice && choice.original === src ? choice : cachedGooglePosterArtwork(src, SUPABASE_URL);
  // Unchecked Google URLs may themselves be "image not available" posters.
  // Show the title cover while checking, then reveal only verified real art.
  // This URI never enters media objects, saving endpoints or resolver inputs.
  const generated = (!!googlePoster || (fallbackWhenMissing && !src)) && !resolved?.image;
  const title = coverTitle?.trim() || props.alt?.trim() || "Book";
  const titleCover = useMemo(() => generated ? createBookTitleCover(title, coverAuthor) : "",
    [generated, title, coverAuthor]);
  const image = generated ? titleCover : resolved?.image ?? src;
  return <img {...props} ref={element} src={image || undefined}
    srcSet={googlePoster ? undefined : props.srcSet}
    alt={generated ? `${title}${coverAuthor ? ` by ${coverAuthor}` : ""} — standard title cover` : props.alt}
    data-book-artwork={generated ? !googlePoster || resolved?.image === "" ? "generated" :
      resolved ? "unavailable" : "checking" : resolved ? "resolved" : "original"}
    style={image === "" ? { ...props.style, visibility: "hidden" } : props.style} />;
}
