import { useState } from "react";
import { Link } from "wouter";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Image, X } from "lucide-react";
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
      className="aspect-[2/3] w-full object-cover transition duration-200 group-hover:scale-[1.02] motion-reduce:transition-none"
    />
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
      className={`relative min-w-0 ${isDragging ? "z-20 opacity-75" : ""}`}
    >
      <div className="relative">
        <Link
          href={topFiveMediaPath(pick)}
          aria-label={`Open ${pick.title} details`}
          className="group block overflow-hidden rounded-lg border border-stone-200 bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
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
      <p className="mt-1.5 truncate text-[11px] font-medium leading-4 text-slate-800 sm:text-xs" title={pick.title}>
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
          className="mt-0.5 flex h-8 w-full touch-none items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-violet-100 hover:text-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
        >
          <GripVertical size={15} strokeWidth={1.9} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
