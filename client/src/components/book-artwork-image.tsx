import { useEffect, useMemo, useRef, useState, type ImgHTMLAttributes } from "react";
import { googlePosterReference, prepareBookArtwork, queueVisibleBookArtwork } from "@/lib/book-artwork";
import { createBookTitleCover } from "@/lib/book-title-cover";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "@/lib/supabase";

interface BookArtworkImageProps extends ImgHTMLAttributes<HTMLImageElement> {
  coverTitle?: string;
  coverAuthor?: string;
}

/** A normal image with visible-only recovery for nonempty Google book posters.
 * All validation, provider lookups and same-work decisions stay in the existing
 * server resolver. The original object/record is never mutated or saved.
 */
export function BookArtworkImage({ src, coverTitle, coverAuthor, ...props }: BookArtworkImageProps) {
  const element = useRef<HTMLImageElement>(null);
  const [choice, setChoice] = useState<{ original: string; image: string } | null>(null);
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
        if (active && result.artwork_resolution_version === 1 && typeof result.image === "string") {
          setChoice({ original: media.image, image: result.image });
        }
      }).catch(() => { /* Leave the existing image on unavailable checks. */ });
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
  const resolved = choice && choice.original === src ? choice : null;
  // Only a completed Google-book recovery may replace rejected artwork with a
  // generated display cover. Never feed this data URI back into media objects,
  // selected-media callbacks, saving endpoints, or the artwork resolver.
  const generated = resolved?.image === "";
  const title = coverTitle?.trim() || props.alt?.trim() || "Book";
  const titleCover = useMemo(() => generated ? createBookTitleCover(title, coverAuthor) : "",
    [generated, title, coverAuthor]);
  const image = generated ? titleCover : resolved ? resolved.image : src;
  return <img {...props} ref={element} src={image || undefined}
    srcSet={generated ? undefined : props.srcSet}
    alt={generated ? `${title}${coverAuthor ? ` by ${coverAuthor}` : ""} — standard title cover` : props.alt}
    data-book-artwork={generated ? "generated" : resolved ? "resolved" : "original"}
    style={image === "" ? { ...props.style, visibility: "hidden" } : props.style} />;
}
