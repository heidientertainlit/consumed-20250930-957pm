import { useState } from "react";
import { Link, useRoute } from "wouter";
import { recapImageUrl } from "../../../shared/recap-share";

export default function PublicRecapPage() {
  const [, params] = useRoute("/recap/:ownerId/:shareId");
  const [failed, setFailed] = useState(false);
  const image = recapImageUrl(import.meta.env.VITE_SUPABASE_URL || "https://mahpgcogwpawvviapqza.supabase.co", params?.ownerId ?? "", params?.shareId ?? "");

  return (
    <main className="min-h-screen bg-[#fbf8f5] px-4 py-6">
      <div className="mx-auto flex max-w-md flex-col items-center gap-5">
        {image && !failed ? (
          <img src={image} alt="A shared entertainment recap on Consumed" onError={() => setFailed(true)} className="w-full rounded-3xl shadow-xl" />
        ) : (
          <p className="py-24 text-center text-[#51475b]">This recap isn't available.</p>
        )}
        <Link href="/" className="w-full rounded-full bg-[#5b21b6] py-3.5 text-center text-sm font-bold text-white">
          See what people are watching on Consumed
        </Link>
      </div>
    </main>
  );
}
