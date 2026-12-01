import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { formatRating, ratingFromPosition, RATING_ENTRY_MIN, RATING_ENTRY_STEP } from "@/lib/rating";
import { RatingStar } from "./rating-stars";

interface Props {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  size?: number;
  allowClear?: boolean;
  label?: string;
}

/** Stable star geometry, touch identifier tracking, and no pointer capture. */
export function StarRatingControl({ value, onChange, disabled = false, size = 32, allowClear = true, label = "Rating" }: Props) {
  const [preview, setPreview] = useState(0);
  const stars = useRef<HTMLDivElement>(null);
  const touchId = useRef<number | null>(null);
  const mouseDown = useRef(false);
  const ignoreClickUntil = useRef(0);
  const display = preview || value;
  const at = (x: number) => ratingFromPosition(x,
    Array.from(stars.current?.children || []).map(el => el.getBoundingClientRect()));
  const commit = (next: number) => { if (!disabled && next > 0) onChange(next); setPreview(0); };

  useEffect(() => {
    if (disabled) { mouseDown.current = false; touchId.current = null; setPreview(0); }
    const move = (event: MouseEvent) => {
      if (mouseDown.current && !disabled) setPreview(at(event.clientX));
    };
    const up = (event: MouseEvent) => {
      if (!mouseDown.current) return;
      mouseDown.current = false;
      ignoreClickUntil.current = performance.now() + 500;
      commit(at(event.clientX));
    };
    const cancel = () => { mouseDown.current = false; touchId.current = null; setPreview(0); };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("blur", cancel);
    };
  }, [disabled, onChange]);

  return (
    <div className="flex max-w-full flex-wrap items-center gap-2" role="group" aria-label={label}
      aria-busy={disabled} onClick={event => event.stopPropagation()}>
      <div ref={stars} className="flex min-w-0 touch-none select-none gap-1"
        style={{ width: size * 5 + 16, maxWidth: "100%" }}
        onMouseLeave={() => { if (!mouseDown.current && touchId.current === null) setPreview(0); }}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setPreview(0); }}
        onMouseDown={event => {
          if (disabled || event.button !== 0 || performance.now() < ignoreClickUntil.current) return;
          event.stopPropagation();
          mouseDown.current = true;
          setPreview(at(event.clientX));
        }}
        onTouchStart={event => {
          event.stopPropagation();
          ignoreClickUntil.current = performance.now() + 800;
          if (disabled || event.touches.length !== 1) { touchId.current = null; setPreview(0); return; }
          touchId.current = event.touches[0].identifier;
          setPreview(at(event.touches[0].clientX));
        }}
        onTouchMove={event => {
          event.stopPropagation();
          if (event.touches.length !== 1) { touchId.current = null; setPreview(0); return; }
          const touch = Array.from(event.touches).find(t => t.identifier === touchId.current);
          if (touch && !disabled) setPreview(at(touch.clientX));
        }}
        onTouchEnd={event => {
          event.stopPropagation();
          event.preventDefault();
          ignoreClickUntil.current = performance.now() + 800;
          const touch = Array.from(event.changedTouches).find(t => t.identifier === touchId.current);
          touchId.current = null;
          if (touch) commit(at(touch.clientX));
          else setPreview(0);
        }}
        onTouchCancel={event => {
          event.stopPropagation(); touchId.current = null; setPreview(0);
          ignoreClickUntil.current = performance.now() + 800;
        }}>
        {[1, 2, 3, 4, 5].map(star => (
          <div key={star} className="relative min-w-0 flex-1" style={{ height: size }}>
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              <div className="absolute inset-0 flex items-center justify-center"><RatingStar value={display} star={star} size={size} /></div>
            </div>
            {Array.from({ length: 1 / RATING_ENTRY_STEP }, (_, index) => {
              const next = star - 1 + (index + 1) * RATING_ENTRY_STEP;
              return <button key={next} type="button" disabled={disabled} aria-label={`Rate ${next} out of 5`}
                aria-pressed={value === next}
                className="absolute inset-y-0 z-10 rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-600 disabled:cursor-not-allowed"
                style={{ left: `${index * RATING_ENTRY_STEP * 100}%`, width: `${RATING_ENTRY_STEP * 100}%` }}
                onMouseEnter={() => { if (!disabled && performance.now() >= ignoreClickUntil.current) setPreview(next); }}
                onFocus={() => { if (!disabled) setPreview(next); }}
                onClick={event => {
                  event.stopPropagation();
                  if (event.detail !== 0 && performance.now() < ignoreClickUntil.current) return;
                  commit(next);
                }} />;
            })}
          </div>
        ))}
      </div>
      <span className="inline-flex max-w-full shrink-0 items-center gap-1">
        <button type="button" aria-label="Decrease rating" disabled={disabled || value <= RATING_ENTRY_MIN}
          onClick={() => commit(Math.max(RATING_ENTRY_MIN, value - RATING_ENTRY_STEP))}
          className="grid h-9 w-8 place-items-center rounded-full border border-purple-200 text-purple-700 focus-visible:ring-2 focus-visible:ring-purple-500 disabled:opacity-40"><Minus size={14} /></button>
        <output className="w-10 text-center text-xs font-semibold tabular-nums text-gray-600" aria-live="polite">{display > 0 ? `${formatRating(display)}/5` : "—/5"}</output>
        <button type="button" aria-label="Increase rating" disabled={disabled || value >= 5}
          onClick={() => commit(Math.min(5, value ? value + RATING_ENTRY_STEP : RATING_ENTRY_MIN))}
          className="grid h-9 w-8 place-items-center rounded-full border border-purple-200 text-purple-700 focus-visible:ring-2 focus-visible:ring-purple-500 disabled:opacity-40"><Plus size={14} /></button>
      </span>
      {allowClear && value > 0 && <button type="button" disabled={disabled}
        onClick={() => { if (!disabled) onChange(0); setPreview(0); }}
        className="rounded px-2 py-1 text-xs text-gray-500 underline focus-visible:ring-2 focus-visible:ring-purple-500">Clear</button>}
    </div>
  );
}
