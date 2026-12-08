import { BookOpen, Film, Mic, Music, Plus, Tv, Youtube } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "wouter";
import { BookArtworkImage, isBookArtworkType } from "@/components/book-artwork-image";

export type SimilarMediaItem = {
  title: string;
  type: string;
  poster_url: string;
  external_id: string;
  external_source: string;
  creator?: string;
};

type MoreLikeThisSlot = {
  key: string;
  status: "pending" | "ready" | "unavailable";
  item?: SimilarMediaItem;
};

type MoreLikeThisProps = {
  slots: MoreLikeThisSlot[];
  isGenerating: boolean;
  hasError?: boolean;
  onAdd?: (item: SimilarMediaItem) => void;
  onInteraction?: () => void;
  appearance?: "default" | "inverse";
  heading?: string;
  slotLimit?: number;
  appendedItems?: SimilarMediaItem[];
  trailingCard?: ReactNode;
  automaticLabel?: string;
};

function getMediaType(type: string): {
  label: string;
  icon: typeof Film;
} {
  const normalizedType = type.toLowerCase();

  if (normalizedType.includes("book")) return { label: "Book", icon: BookOpen };
  if (normalizedType.includes("tv") || normalizedType.includes("series")) {
    return { label: "TV", icon: Tv };
  }
  if (
    normalizedType.includes("music") ||
    normalizedType.includes("album") ||
    normalizedType.includes("song")
  ) {
    return { label: "Music", icon: Music };
  }
  if (normalizedType.includes("podcast")) return { label: "Podcast", icon: Mic };
  if (normalizedType.includes("youtube")) {
    return { label: "YouTube", icon: Youtube };
  }
  return { label: "Film", icon: Film };
}

function getTypeIcon(type: string) {
  const Icon = getMediaType(type).icon;
  return <Icon className="h-3 w-3" aria-hidden="true" />;
}

function getMediaHref(item: SimilarMediaItem) {
  const encodedId = item.external_id
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  return `/media/${encodeURIComponent(item.type)}/${encodeURIComponent(item.external_source)}/${encodedId}`;
}

function PosterFallback({ type }: { type: string }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-purple-200 to-blue-200">
      <div className="scale-150 text-purple-600 opacity-60">{getTypeIcon(type)}</div>
    </div>
  );
}

function PosterCard({
  item,
  slotIndex,
  onAdd,
  inverse,
  automaticLabel,
}: {
  item: SimilarMediaItem;
  slotIndex: number;
  onAdd?: (item: SimilarMediaItem) => void;
  inverse: boolean;
  automaticLabel?: string;
}) {
  const isVerified =
    Boolean(item.title.trim()) &&
    Boolean(item.type.trim()) &&
    Boolean(item.external_id.trim()) &&
    Boolean(item.external_source.trim());

  const mediaType = getMediaType(item.type);
  const TypeIcon = mediaType.icon;
  const poster = (
    <div className="relative mb-2 aspect-[2/3] overflow-hidden rounded-xl bg-gradient-to-br from-purple-100 to-blue-100 shadow-sm transition-shadow group-hover:shadow-md">
      <PosterFallback type={item.type} />
      {item.poster_url || isBookArtworkType(item.type) ? (
        <BookArtworkImage
          key={item.poster_url}
          src={item.poster_url}
          alt=""
          coverTitle={item.title}
          coverAuthor={item.creator}
          fallbackWhenMissing={isBookArtworkType(item.type)}
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
          onError={(event) => {
            event.currentTarget.style.display = "none";
          }}
        />
      ) : null}
      <span
        className="absolute left-1.5 top-1.5 inline-flex items-center justify-center rounded-lg bg-black/55 p-1.5 text-white shadow-sm backdrop-blur-sm"
        aria-label={`Media type: ${mediaType.label}`}
      >
        <TypeIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
      </span>
    </div>
  );
  const title = (
    <>
      <p className={`truncate text-xs font-semibold leading-snug transition-colors ${inverse ? "text-white group-hover:text-violet-200" : "text-[#1d1528] group-hover:text-purple-700"}`}>
        {item.title}
      </p>
      <span className={`mt-0.5 flex items-center gap-1 text-[11px] font-medium leading-4 ${inverse ? "text-violet-300" : "text-[#7b5ea7]"}`}>
        <TypeIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span className="truncate">{mediaType.label}</span>
      </span>
    </>
  );

  if (!isVerified) {
    return (
      <div
        className="w-[5.75rem] flex-shrink-0 text-left"
        data-testid={`similar-media-${slotIndex}`}
      >
        {poster}
        {title}
      </div>
    );
  }

  return (
    <div
      className="group relative w-[5.75rem] flex-shrink-0"
      data-testid={`similar-media-${slotIndex}`}
    >
      <div className="relative">
        <Link
          href={getMediaHref(item)}
          className={`block rounded-md text-left outline-none focus-visible:ring-2 ${inverse ? "focus-visible:ring-violet-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#21183a]" : "focus-visible:ring-purple-500 focus-visible:ring-offset-2"}`}
          aria-label={`View ${item.title}`}
        >
          {poster}
        </Link>
        {onAdd ? (
          <button
            type="button"
            aria-label={`Add ${item.title} to list`}
            onClick={() => onAdd(item)}
            className="absolute bottom-2 right-1.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white shadow-sm backdrop-blur-sm transition-colors hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black/60"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <Link
        href={getMediaHref(item)}
        className={`block rounded-md text-left outline-none focus-visible:ring-2 ${inverse ? "focus-visible:ring-violet-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#21183a]" : "focus-visible:ring-purple-500 focus-visible:ring-offset-2"}`}
        aria-label={`View ${item.title}`}
      >
        {title}
        {automaticLabel ? (
          <span className={`mt-1 block text-[9px] font-medium uppercase tracking-[0.12em] ${inverse ? "text-violet-300" : "text-purple-600"}`}>
            {automaticLabel}
          </span>
        ) : null}
      </Link>
    </div>
  );
}

function PendingPoster({ slotIndex }: { slotIndex: number }) {
  return (
    <div
      className="w-[5.75rem] flex-shrink-0 animate-pulse"
      aria-label="Recommendation loading"
      data-testid={`similar-media-pending-${slotIndex}`}
    >
      <div className="mb-2 aspect-[2/3] rounded-xl bg-purple-100/80" />
      <div className="h-2.5 w-4/5 rounded bg-purple-100/80" />
      <div className="mt-1.5 h-2.5 w-3/5 rounded bg-purple-100/60" />
    </div>
  );
}

export default function MoreLikeThis({
  slots,
  isGenerating,
  hasError = false,
  onAdd,
  onInteraction,
  appearance = "default",
  heading = "More like this",
  slotLimit,
  appendedItems = [],
  trailingCard,
  automaticLabel,
}: MoreLikeThisProps) {
  const inverse = appearance === "inverse";
  const visibleSlots = slotLimit === undefined ? slots : slots.filter(slot => slot.status !== "unavailable").slice(0, slotLimit);
  const hasAvailableSlots = visibleSlots.some((slot) => slot.status !== "unavailable");
  const showInitialSkeletons = isGenerating && !hasAvailableSlots;
  const hasRecommendations = visibleSlots.some(
    slot => slot.status === "ready" && slot.item,
  );
  const hasPendingSlots = visibleSlots.some((slot) => slot.status === "pending");
  const showEmptyState =
    !hasRecommendations &&
    appendedItems.length === 0 &&
    !hasPendingSlots &&
    !showInitialSkeletons;

  return (
    <section
      className={
        inverse
          ? "min-w-0 mb-5"
          : "min-w-0 rounded-[24px] border border-[#efe8f5] bg-white px-4 pt-4 pb-3.5 shadow-[0_2px_12px_rgba(31,18,54,0.06)]"
      }
      aria-label={heading}
      data-testid="more-like-this"
      onPointerDownCapture={onInteraction}
      onKeyDownCapture={onInteraction}
    >
      <h2
        className={
          inverse
            ? "mb-3.5 font-sans text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-white sm:text-[26px]"
            : "mb-3.5 font-sans text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-[#201c29] sm:text-[26px]"
        }
        style={{ fontFamily: "Poppins, sans-serif" }}
      >
        {heading}
      </h2>
      <div
        className="-mx-4 overflow-x-auto overscroll-x-contain px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        data-testid="more-like-this-scroll"
        onScroll={onInteraction}
        style={{ touchAction: "pan-x pan-y" }}
      >
        <div className="flex w-max items-start gap-3">
          {showInitialSkeletons
            ? Array.from({ length: slotLimit ?? 4 }, (_, index) => (
                <PendingPoster key={`initial-${index}`} slotIndex={index} />
              ))
            : visibleSlots.map((slot, index) => {
                if (slot.status === "unavailable") return null;
                if (slot.status === "pending") {
                  return <PendingPoster key={slot.key} slotIndex={index} />;
                }
                if (!slot.item) return null;
                return (
                  <PosterCard
                    key={slot.key}
                    item={slot.item}
                    slotIndex={index}
                    onAdd={onAdd}
                    inverse={inverse}
                    automaticLabel={automaticLabel}
                  />
                );
              })}
          {appendedItems.map((item, index) => (
            <PosterCard
              key={`appended-${item.external_source}-${item.type}-${item.external_id}`}
              item={item}
              slotIndex={visibleSlots.length + index}
              onAdd={onAdd}
              inverse={inverse}
            />
          ))}
          {trailingCard}
        </div>
      </div>

      {showEmptyState ? (
        <p
          className={`py-2 text-xs ${inverse ? "text-violet-200" : "text-gray-500"}`}
          data-testid="more-like-this-empty"
          role="status"
        >
          {hasError ? "Similar titles are unavailable right now." : "No similar titles found."}
        </p>
      ) : null}
    </section>
  );
}
