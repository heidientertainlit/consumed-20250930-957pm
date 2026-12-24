import { useState, type ReactNode } from "react";
import "./_group.css";

export type Mood = "wink" | "brow" | "love" | "happy";

// Same face as the app's IdentityFace, with a few new expressions.
export function Face({ mood, size }: { mood: Mood; size: number }) {
  const line = { stroke: "#c084fc", strokeWidth: 5, fill: "none", strokeLinecap: "round" as const };
  const heart = (x: number) => <path d={`M${x} 52c-12-7-9-17-3-15 2 .5 3 2 3 3 0-1 1-2.5 3-3 6-2 9 8-3 15z`} fill="#c084fc" />;
  return (
    <div style={{ width: size, height: size, borderRadius: "50%", background: "radial-gradient(circle at 50% 36%,#43306b,#171025)", border: "2px solid #a855f7", boxShadow: "0 8px 22px rgba(88,28,135,.35)" }}>
      <svg viewBox="0 0 100 100" width="100%" height="100%">
        {mood === "love" ? <>{heart(34)}{heart(66)}</> : <>
          <path d="M28 47q7-6 14 0" {...line} />
          {mood === "wink" ? <path d="M59 43h13" {...line} /> : mood === "brow" ? <><circle cx="65" cy="49" r="6" fill="#c084fc" /><path d="M55 31q11-12 23-3" {...line} /></> : <path d="M58 46q7-8 14 0" {...line} />}
        </>}
        <path d={mood === "brow" ? "M37 68q13 3 27-4" : "M33 62q17 16 34 0"} {...line} />
      </svg>
    </div>
  );
}

export const COVER = "https://books.google.com/books/content?id=E-OLEAAAQBAJ&printsec=frontcover&img=1&zoom=1";

export function Phone({ children }: { children: (replay: number) => ReactNode }) {
  const [replay, setReplay] = useState(0);
  return (
    <div className="sm-sans relative mx-auto h-screen w-full max-w-[390px] overflow-hidden bg-[#fbf7f3]" onClick={() => setReplay((n) => n + 1)}>
      <img src="/__mockup/images/feed-bg.jpg" alt="" className="w-full" />
      {children(replay)}
    </div>
  );
}
