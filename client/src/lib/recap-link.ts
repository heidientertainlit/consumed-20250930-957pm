import { supabase } from "@/lib/supabase";
import { APP_BASE } from "@/lib/share";
import { RECAP_BUCKET } from "../../../shared/recap-share";

async function toJpeg(png: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(png);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not prepare image"))), "image/jpeg", 0.9),
  );
}

/** Publishes a snapshot of the card the member chose to share and returns its link. */
export async function createRecapLink(card: Blob): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const ownerId = data.session?.user.id;
  if (!ownerId) throw new Error("Please sign in to share.");
  const shareId = crypto.randomUUID();
  const { error } = await supabase.storage
    .from(RECAP_BUCKET)
    .upload(`${ownerId}/${shareId}.jpg`, await toJpeg(card), { contentType: "image/jpeg" });
  if (error) throw error;
  return `${APP_BASE}/recap/${ownerId}/${shareId}`;
}

/** "retry" means the browser wants a fresh tap before opening its share sheet. */
export async function sendRecapLink(url: string, title: string): Promise<"shared" | "copied" | "cancelled" | "retry"> {
  if (navigator.share) {
    try {
      await navigator.share({ url, title });
      return "shared";
    } catch (error: any) {
      if (error?.name === "AbortError") return "cancelled";
      if (error?.name === "NotAllowedError") return "retry";
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "retry";
  }
}
