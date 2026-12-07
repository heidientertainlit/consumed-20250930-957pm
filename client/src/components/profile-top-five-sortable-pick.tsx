import { BookArtworkImage, isBookArtworkType } from "@/components/book-artwork-image";
import { useState, type MouseEvent } from "react";
import { Link } from "wouter";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { BookOpen, Film, Gamepad2, Image, Music2, Podcast, Tv, X, Youtube } from "lucide-react";
import { topFiveMediaPath, type TopFivePick } from "@/lib/profile-top-five";

type ProfileTopFiveSortablePickProps = {
  pick: TopFivePick;
  id: string;
  index: number;
  totalPicks: number;
  isOwnProfile: boolean;
  isDragActive: boolean;
  disabled: boolean;
  instructionsId: string;
  onRemove: (index: number) => void;
  onPosterClick: (event: MouseEvent<HTMLAnchorElement>) => void;
};

export function ProfileTopFivePosterArtwork({ pick }: { pick: TopFivePick }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = !!pick.image_url && failedSrc === pick.image_url;
  const isBook = isBookArtworkType(pick.media_type);
  if ((!pick.image_url || failed) && !isBook) {
    return (
      <span className="flex aspect-[2/3] w-full items-center justify-center bg-stone-200 text-stone-500">
        <Image size={19} strokeWidth={1.7} aria-hidden="true" />
      </span>
    );
  }
  return (
    <BookArtworkImage
      src={failed ? "" : pick.image_url || ""}
      alt=""
      coverTitle={pick.title}
      coverAuthor={pick.creator || undefined}
      fallbackWhenMissing={isBook}
      loading="lazy"
      draggable={false}
      onError={() => setFailedSrc(pick.image_url || "")}
      className={`aspect-[2/3] w-full object-cover transition duration-200 group-hover:scale-[1.02] motion-reduce:transition-none ${pick.media_type === "music" || pick.media_type === "podcast" ? "object-contain" : ""}`}
    />
  );
}

const MEDIA_ICONS = {
  movie: Film,
  tv: Tv,
  book: BookOpen,
  music: Music2,
  podcast: Podcast,
  game: Gamepad2,
  youtube: Youtube,
} as const;

export function ProfileTopFiveMediaIcon({ category }: { category: TopFivePick["media_type"] }) {
  const Icon = MEDIA_ICONS[category];
  return <Icon className="h-4 w-4 text-[#d8d0e4]" strokeWidth={1.8} aria-hidden="true" />;
}

export function ProfileTopFivePosterDetails({
  pick,
  rank,
}: {
  pick: TopFivePick;
  rank?: number;
}) {
  return (
    <>
      {rank !== undefined && (
        <span
          aria-hidden="true"
          data-testid="profile-top-five-rank"
          className={`pointer-events-none absolute -bottom-2 -left-1 select-none font-sans text-[124px] font-black leading-[0.85] tracking-[-0.1em] ${rank === 1 ? "text-[#d5c4fa]" : "text-[#e2ddeb]"} sm:text-[154px]`}
        >
          {rank}
        </span>
      )}
      <span
        className="pointer-events-none absolute left-7 top-2 z-[2] rounded-md bg-[#171322]/70 p-1 backdrop-blur-sm sm:left-8"
        title={pick.media_type}
        data-testid="profile-top-five-media-icon"
        data-media-type={pick.media_type}
        aria-hidden="true"
      >
        <ProfileTopFiveMediaIcon category={pick.media_type} />
      </span>
    </>
  );
}

export function ProfileTopFiveSortablePick({
  pick,
  id,
  index,
  totalPicks,
  isOwnProfile,
  isDragActive,
  disabled,
  instructionsId,
  onRemove,
  onPosterClick,
}: ProfileTopFiveSortablePickProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    isDragging,
  } = useSortable({
    id,
    disabled: !isOwnProfile || disabled || totalPicks < 2,
  });
  const describedBy = attributes["aria-describedby"];

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform) }}
      data-testid="profile-top-five-carousel-item"
      className={`relative w-[126px] shrink-0 snap-start sm:w-[144px] ${isDragging ? "z-20 opacity-75" : ""}`}
    >
      <div
        className={`relative rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${isOwnProfile && totalPicks > 1 && !disabled ? "cursor-grab active:cursor-grabbing" : ""}`}
        ref={isOwnProfile && totalPicks > 1 ? setActivatorNodeRef : undefined}
        {...(isOwnProfile && totalPicks > 1 ? attributes : {})}
        {...(isOwnProfile && totalPicks > 1 ? listeners : {})}
        role={isOwnProfile && totalPicks > 1 ? "button" : undefined}
        tabIndex={isOwnProfile && totalPicks > 1 ? 0 : undefined}
        aria-label={isOwnProfile && totalPicks > 1 ? `Reorder ${pick.title}` : undefined}
        aria-describedby={isOwnProfile && totalPicks > 1 && describedBy ? `${describedBy} ${instructionsId}` : undefined}
      >
        <ProfileTopFivePosterDetails pick={pick} rank={index + 1} />
        <Link
          href={topFiveMediaPath(pick)}
          aria-label={`Open ${pick.title} details`}
          draggable={false}
          onClick={onPosterClick}
          className="group relative z-[1] ml-7 block w-[92px] overflow-hidden rounded-[12px] bg-[#eeebf3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 sm:ml-8 sm:w-[112px] sm:rounded-[15px]"
        >
          <ProfileTopFivePosterArtwork pick={pick} />
        </Link>
        {isOwnProfile && (
          <>
            <button
              type="button"
              aria-label={`Remove ${pick.title}`}
              disabled={disabled || isDragActive}
              onMouseDown={(event) => event.stopPropagation()}
              onTouchStart={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
              onClick={() => onRemove(index)}
              className="absolute right-1 top-1 z-10 inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#251b30]/90 text-white/90 shadow-sm transition-colors hover:bg-rose-950/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
            >
              <X size={14} strokeWidth={2} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      <p className="ml-7 mt-1.5 w-[92px] truncate text-[13px] font-semibold leading-snug text-[#201c29] sm:ml-8 sm:w-[112px] sm:text-[15px]" title={pick.title}>
        {pick.title}
      </p>
    </li>
  );
}
