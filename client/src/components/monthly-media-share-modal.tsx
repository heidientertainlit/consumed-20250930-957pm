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
  const [actionState, setActionState] = useState<"idle" | "sharing" | "shared" | "saved" | "error">("idle");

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

  const handleShare = async () => {
    if (!blob) return;
    setActionState("sharing");
    const result = await shareImageBlob(blob, {
      fileName,
      title: `${meta.periodHeading} on Consumed`,
      text: `My ${meta.periodHeading} on Consumed`,
    });
    if (result === "shared") setActionState("shared");
    else if (result === "downloaded") setActionState("saved");
    else setActionState("idle");
  };

  const handleDownload = () => {
    if (!blob) return;
    try {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      setActionState("saved");
    } catch {
      setActionState("error");
    }
  };

  // Portaled above the bottom navigation so Share and Save stay reachable.
  return createPortal(
    <div
      className="fixed inset-0 z-[100001] flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={`Share ${meta.periodHeading}`}
      data-testid="monthly-media-share-modal"
    >
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-[#fcfaf2] text-[#19112b] shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-[#ece6f4] px-5 py-4">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#19112b]">Share {meta.periodHeading}</h3>
            <p className="text-xs text-[#6d647c]">
              {meta.items.length} {meta.items.length === 1 ? "title" : "titles"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share preview"
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#6d647c] hover:bg-[#efe9f6] hover:text-[#19112b]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {/* Format toggle */}
          <div className="mb-4 flex rounded-full border border-[#e3d9ee] bg-[#f4eef9] p-1">
            <button
              type="button"
              onClick={() => setFormat("posters")}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold transition ${
                format === "posters" ? "bg-[#68418f] text-white shadow-sm" : "text-[#5b4b6b]"
              }`}
              data-testid="share-format-posters"
            >
              <LayoutGrid size={14} />
              Posters
            </button>
            <button
              type="button"
              onClick={() => setFormat("list")}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold transition ${
                format === "list" ? "bg-[#68418f] text-white shadow-sm" : "text-[#5b4b6b]"
              }`}
              data-testid="share-format-list"
            >
              <List size={14} />
              List
            </button>
          </div>

          {/* Live rendered canvas preview */}
          <div className="relative mx-auto aspect-[4/5] w-full max-w-[320px] overflow-hidden rounded-2xl border border-[#e3d9ee] bg-white shadow-sm">
            {rendering || !previewUrl ? (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-[#6d647c]">
                <Loader2 size={24} className="animate-spin text-[#68418f]" />
                <span className="text-xs font-medium">Creating your card…</span>
              </div>
            ) : (
              <img
                src={previewUrl}
                alt={`${meta.periodHeading} media recap`}
                className="h-full w-full object-contain"
                data-testid="monthly-share-preview-image"
              />
            )}
          </div>

          {actionState === "error" && (
            <p className="mt-3 text-center text-xs font-medium text-red-600">
              Could not generate the share image. Please try again.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2.5 border-t border-[#ece6f4] bg-white px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={handleShare}
            disabled={rendering || !blob || actionState === "sharing"}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#68418f] py-3 text-sm font-semibold text-white transition hover:bg-[#57347a] disabled:opacity-50"
            data-testid="button-share-monthly-recap"
          >
            {actionState === "shared" ? <Check size={16} /> : <Forward size={16} />}
            {actionState === "shared" ? "Shared" : "Share"}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={rendering || !blob}
            className="flex items-center justify-center gap-1.5 rounded-full border border-[#d9cce8] bg-[#f8f5fc] px-4 py-3 text-sm font-semibold text-[#55217f] transition hover:bg-[#efe8f7] disabled:opacity-50"
            data-testid="button-save-monthly-recap"
          >
            {actionState === "saved" ? <Check size={16} /> : <Download size={16} />}
            {actionState === "saved" ? "Saved" : "Save"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
