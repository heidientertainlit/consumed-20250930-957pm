import { useEffect, useRef, useState, type ImgHTMLAttributes } from "react";
import { googlePosterReference, prepareBookArtwork, queueVisibleBookArtwork } from "@/lib/book-artwork";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "@/lib/supabase";

/** A normal image with visible-only recovery for nonempty Google book posters.
 * All validation, provider lookups and same-work decisions stay in the existing
 * server resolver. The original object/record is never mutated or saved.
 */
export function BookArtworkImage({ src, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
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
  const image = choice && choice.original === src ? choice.image : src;
  return <img {...props} ref={element} src={image || undefined}
    style={image === "" ? { ...props.style, visibility: "hidden" } : props.style} />;
}
