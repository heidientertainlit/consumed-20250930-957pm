import { useState } from "react";
import { Link } from "wouter";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { BookOpen, Film, Gamepad2, GripVertical, Image, Music2, Podcast, Tv, X, Youtube } from "lucide-react";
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
};

export function ProfileTopFivePosterArtwork({ pick }: { pick: TopFivePick }) {
  const [failed, setFailed] = useState(false);
  if (!pick.image_url || failed) {
    return (
      <span className="flex aspect-[2/3] w-full items-center justify-center bg-stone-200 text-stone-500">
        <Image size={19} strokeWidth={1.7} aria-hidden="true" />
      </span>
    );
  }
  return (
    <img
      src={pick.image_url}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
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
          className={`pointer-events-none absolute -bottom-2 -left-1 select-none font-sans text-[140px] font-black leading-[0.85] tracking-[-0.1em] ${rank === 1 ? "text-[#d5c4fa]" : "text-[#e2ddeb]"} sm:text-[190px]`}
        >
          {rank}
        </span>
      )}
      <span
        className="pointer-events-none absolute left-8 top-2 z-[2] rounded-md bg-[#171322]/70 p-1 backdrop-blur-sm sm:left-10"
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
      className={`relative w-[142px] shrink-0 snap-start sm:w-[168px] ${isDragging ? "z-20 opacity-75" : ""}`}
    >
      <div className="relative">
        <ProfileTopFivePosterDetails pick={pick} rank={index + 1} />
        <Link
          href={topFiveMediaPath(pick)}
          aria-label={`Open ${pick.title} details`}
          className={`group relative z-[1] ml-8 block w-[104px] overflow-hidden rounded-[13px] bg-[#eeebf3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 sm:ml-10 sm:w-[128px] sm:rounded-[18px]`}
        >
          <ProfileTopFivePosterArtwork pick={pick} />
        </Link>
        {isOwnProfile && (
          <>
            <button
              type="button"
              aria-label={`Remove ${pick.title}`}
              disabled={disabled || isDragActive}
              onClick={() => onRemove(index)}
              className="absolute right-1 top-1 z-10 inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-[#251b30]/90 text-white/90 shadow-sm transition-colors hover:bg-rose-950/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
            >
              <X size={14} strokeWidth={2} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      <p className="ml-8 mt-2 w-[104px] truncate text-[14px] font-semibold leading-snug text-[#201c29] sm:ml-10 sm:w-[128px] sm:text-base" title={pick.title}>
        {pick.title}
      </p>
      {isOwnProfile && totalPicks > 1 && (
        <button
          ref={setActivatorNodeRef}
          type="button"
          aria-label={`Reorder ${pick.title}`}
          disabled={disabled}
          {...attributes}
          {...listeners}
          aria-describedby={describedBy ? `${describedBy} ${instructionsId}` : instructionsId}
          className="ml-8 mt-1 flex h-8 w-[104px] touch-none items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-violet-100 hover:text-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none sm:ml-10 sm:w-[128px]"
        >
          <GripVertical size={15} strokeWidth={1.9} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
