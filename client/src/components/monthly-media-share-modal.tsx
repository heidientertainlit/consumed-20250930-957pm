import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Download, Forward, LayoutGrid, List, Loader2, X } from "lucide-react";
import {
  buildRecapFileName,
  type MonthlyRecapFormat,
  type MonthlyRecapMeta,
} from "@/lib/monthly-media-recap";
import { renderMonthlyMediaCard } from "@/lib/render-monthly-media-card";
import { shareImageBlob } from "@/lib/share-image-blob";
import { createRecapLink, sendRecapLink } from "@/lib/recap-link";

interface MonthlyMediaShareModalProps {
  open: boolean;
  onClose: () => void;
  meta: MonthlyRecapMeta | null;
  initialFormat?: MonthlyRecapFormat;
}

export function MonthlyMediaShareModal({
  open,
  onClose,
  meta,
  initialFormat = "posters",
}: MonthlyMediaShareModalProps) {
  const [format, setFormat] = useState<MonthlyRecapFormat>(initialFormat);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [rendering, setRendering] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [actionState, setActionState] = useState<"idle" | "sharing" | "shared" | "copied" | "ready" | "saved" | "error" | "link-error">("idle");

  useEffect(() => {
    if (open) {
      setFormat(initialFormat);
      setActionState("idle");
    }
  }, [open, initialFormat]);

  useEffect(() => {
    if (!open || !meta) return;
    let cancelled = false;
    let objectUrl: string | null = null;

    setRendering(true);
    setLink(null);
    setActionState("idle");
    renderMonthlyMediaCard(meta, format)
      .then((renderedBlob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(renderedBlob);
        setBlob(renderedBlob);
        setPreviewUrl(objectUrl);
      })
      .catch((err) => {
        console.error("Failed to render monthly media recap card:", err);
        if (!cancelled) {
          setBlob(null);
          setPreviewUrl(null);
          setActionState("error");
        }
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, meta, format]);

  if (!open || !meta) return null;

  const fileName = buildRecapFileName(meta.periodHeading, format);

  // Share sends a link; tapping it is the member's choice to make this card viewable.
  const handleShare = async () => {
    if (!blob) return;
    setActionState("sharing");
    try {
      const url = link ?? (await createRecapLink(blob));
      setLink(url);
      const result = await sendRecapLink(url, `${meta.periodHeading} on Consumed`);
      setActionState(result === "cancelled" ? "idle" : result === "retry" ? "ready" : result);
    } catch (error) {
      console.error("Failed to share recap link:", error);
      setActionState("link-error");
    }
  };

  // Save hands over the picture only, so devices can offer "Save Image".
  const handleSave = async () => {
    if (!blob) return;
    const result = await shareImageBlob(blob, { fileName, title: fileName });
    if (result !== "failed") setActionState("saved");
  };

  const formatButton = (value: MonthlyRecapFormat, label: string, Icon: typeof List) => (
    <button
      type="button"
      onClick={() => setFormat(value)}
      aria-pressed={format === value}
      className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-sm font-semibold transition ${
        format === value ? "bg-[#5b21b6] text-white" : "text-[#55217f]"
      }`}
      data-testid={`share-format-${value}`}
    >
      <Icon size={15} />
      {label}
    </button>
  );
  const shareLabel = actionState === "sharing" ? "Creating link" : actionState === "shared" ? "Shared"
    : actionState === "copied" ? "Link copied" : actionState === "ready" ? "Send link" : "Share link";

  // Portaled above the bottom navigation so Share and Save stay reachable.
  return createPortal(
    <div
      className="fixed inset-0 z-[100001] bg-[#fbf8f5] text-[#171129]"
      role="dialog"
      aria-modal="true"
      aria-label={`Share ${meta.periodHeading}`}
      data-testid="monthly-media-share-modal"
    >
      <div className="mx-auto flex h-full w-full max-w-md flex-col px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <div className="flex justify-end">
          <button type="button" onClick={onClose} aria-label="Close share preview" className="flex h-10 w-10 items-center justify-center rounded-full bg-white border border-gray-100 shadow-sm text-[#171129]">
            <X size={20} />
          </button>
        </div>
        <h2 className="mt-1 text-center text-[26px] font-bold tracking-tight">Share Your Recap</h2>

        <div className="relative my-4 min-h-0 flex-1">
          {rendering || !previewUrl ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#756b7d]">
              <Loader2 size={24} className="animate-spin" />
              <span className="text-sm">Creating your card</span>
            </div>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <img
                src={previewUrl}
                alt={`${meta.periodHeading} media recap`}
                className="aspect-[9/16] h-full max-h-full w-auto max-w-full rounded-2xl object-contain shadow-[0_12px_40px_rgba(61,29,99,0.18)]"
                data-testid="monthly-share-preview-image"
              />
            </div>
          )}
        </div>

        <div className="mx-auto mb-3 flex w-52 rounded-full border border-[#e3d9ee] bg-white p-1">
          {formatButton("posters", "Posters", LayoutGrid)}
          {formatButton("list", "List", List)}
        </div>

        {(actionState === "error" || actionState === "link-error") && (
          <p role="alert" className="mb-2 text-center text-xs font-medium text-red-600">
            {actionState === "error" ? "Could not create the image." : "Could not create the link."} Please try again.
          </p>
        )}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleShare}
            disabled={rendering || !blob || actionState === "sharing"}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#5b21b6] py-3.5 text-sm font-bold text-white disabled:opacity-50"
            data-testid="button-share-monthly-recap"
          >
            {actionState === "sharing" ? <Loader2 size={16} className="animate-spin" />
              : actionState === "shared" || actionState === "copied" ? <Check size={16} /> : <Forward size={16} />}
            {shareLabel}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={rendering || !blob}
            className="flex items-center justify-center gap-1.5 rounded-full border border-[#c9b3df] bg-white text-[#55217f] px-5 py-3.5 text-sm font-bold disabled:opacity-50"
            data-testid="button-save-monthly-recap"
          >
            {actionState === "saved" ? <Check size={16} /> : <Download size={16} />}
            {actionState === "saved" ? "Saved" : "Save image"}
          </button>
        </div>
        <p className="mt-2 text-center text-[11px] text-[#756b7d]">Anyone with your link can see this card.</p>
      </div>
    </div>,
    document.body,
  );
}
