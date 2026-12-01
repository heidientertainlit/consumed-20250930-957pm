import { useEffect, useId, useRef, useState } from "react";
import {
  BookOpen,
  Film,
  Gamepad2,
  Music2,
  Plus,
  Podcast,
  RefreshCw,
  Tv,
  Youtube,
} from "lucide-react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { Link } from "wouter";
import {
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  SortableContext,
} from "@dnd-kit/sortable";
import { useProfileTopFives } from "@/hooks/use-profile-top-fives";
import {
  topFiveMediaPath,
  topFivePickFromSearch,
  TOP_FIVE_CATEGORIES,
  type TopFivePick,
  type TopFiveType,
} from "@/lib/profile-top-five";
import { ProfileTopFivePicker } from "@/components/profile-top-five-picker";
import {
  ProfileTopFivePosterArtwork,
  ProfileTopFivePosterDetails,
  ProfileTopFiveSortablePick,
} from "@/components/profile-top-five-sortable-pick";

type ProfileTopFiveProps = {
  userId: string;
  isOwnProfile: boolean;
  hasDnaProfile?: boolean;
  onDnaUpdated?: (profile: Record<string, unknown>) => void;
};

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

const CATEGORY_ICONS = {
  movie: Film,
  tv: Tv,
  book: BookOpen,
  music: Music2,
  podcast: Podcast,
  game: Gamepad2,
  youtube: Youtube,
} as const;

function CategoryIcon({ category }: { category: TopFiveType }) {
  const Icon = CATEGORY_ICONS[category];
  return <Icon size={16} strokeWidth={1.8} aria-hidden="true" />;
}

function pickSortableId(pick: TopFivePick) {
  return JSON.stringify([pick.external_source, pick.external_id]);
}

export function ProfileTopFive({ userId, isOwnProfile, hasDnaProfile, onDnaUpdated }: ProfileTopFiveProps) {
  const { query, save, dnaRefresh } = useProfileTopFives(userId, Boolean(userId), { hasDnaProfile, onDnaUpdated });
  const dragInstructionsId = useId();
  const [chosenCategory, setChosenCategory] = useState<"all" | TopFiveType>("all");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isReorderSaving, setIsReorderSaving] = useState(false);
  const suppressPosterClick = useRef(false);
  useEffect(() => {
    // Dnd-kit stops clicks at document level, before React can prevent the
    // anchor's browser-default navigation. Cancel that default at window level.
    const preventDragNavigation = (event: MouseEvent) => {
      if (suppressPosterClick.current) event.preventDefault();
    };
    window.addEventListener("click", preventDragNavigation, true);
    return () => window.removeEventListener("click", preventDragNavigation, true);
  }, []);

  const rows = query.data;
  const category = chosenCategory === "all" ? null : chosenCategory;
  const activeRow = category ? rows?.find((row) => row.media_type === category) : undefined;
  const picks = activeRow?.picks ?? [];
  const categoryLabel = category
    ? TOP_FIVE_CATEGORIES.find((item) => item.type === category)?.label ?? ""
    : "All";
  const summaryPicks = TOP_FIVE_CATEGORIES.flatMap((item) => {
    const pick = rows?.find((row) => row.media_type === item.type)?.picks[0];
    return pick ? [{ category: item.type, label: item.label, pick }] : [];
  });
  const isMutationPending = save.isPending || Boolean(dnaRefresh?.isPending);
  const interactionLocked = isMutationPending || isReorderSaving;
  const isPending = interactionLocked || isDragging;

  const openPicker = () => {
    if (!isOwnProfile || !category || isPending || picks.length >= 5) return;
    setPickerOpen(true);
  };

  const savePicks = async (nextPicks: TopFivePick[], completedDrag = false): Promise<string | null> => {
    if (!category || !rows || !query.isSuccess) return "Top 5 is not ready to save yet.";
    if (isMutationPending || isReorderSaving || (isDragging && !completedDrag)) {
      return "A save is already in progress.";
    }
    setSaveError(null);
    try {
      await save.mutateAsync({
        category,
        picks: nextPicks,
        revision: activeRow?.revision ?? 0,
      });
      return null;
    } catch (error) {
      const message = errorMessage(error, "Your Top 5 couldn't be saved. Please try again.");
      setSaveError(message);
      return message;
    }
  };

  const chooseResult = async (result: any): Promise<string | null> => {
    if (!isOwnProfile) return "Only the profile owner can add a pick.";
    if (isPending) return "A save is already in progress.";
    if (!category) return "Choose a media category before selecting a title.";
    if (picks.length >= 5) return "Each media type can have up to five picks.";
    let pick: TopFivePick;
    try {
      pick = topFivePickFromSearch(result, category);
    } catch (error) {
      return errorMessage(error, "Choose a valid title from this media type.");
    }
    const duplicate = picks.some((current) =>
      current.external_source === pick.external_source && current.external_id === pick.external_id
    );
    if (duplicate) return "That title is already in this Top 5.";
    return savePicks([...picks, pick]);
  };

  const handleRemove = (index: number) => {
    if (!isOwnProfile || isPending) return;
    void savePicks(picks.filter((_, pickIndex) => pickIndex !== index));
  };

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    setIsDragging(false);
    window.setTimeout(() => {
      suppressPosterClick.current = false;
    }, 0);
    if (!isOwnProfile || isMutationPending || isReorderSaving || !event.over) return;
    const from = picks.findIndex((pick) => pickSortableId(pick) === String(event.active.id));
    const to = picks.findIndex((pick) => pickSortableId(pick) === String(event.over?.id));
    if (from < 0 || to < 0 || from === to) return;
    const reordered = arrayMove(picks, from, to);
    setIsReorderSaving(true);
    void savePicks(reordered, true).finally(() => setIsReorderSaving(false));
  };
  return (
    <section className="relative mb-2 min-w-0 rounded-[24px] bg-white px-5 pb-2 pt-3 shadow-[0_2px_6px_rgba(26,18,43,0.05)] sm:px-9 sm:pt-3" aria-labelledby="profile-top-five-heading" data-testid="profile-top-five-card">
      <div className="mb-2">
        <div className="relative flex min-h-7 items-center justify-between gap-2">
        <h2 id="profile-top-five-heading" className="shrink-0 font-sans text-[22px] font-semibold leading-[1.12] tracking-[-0.045em] text-[#201c29] sm:text-[26px]" style={{ fontFamily: "Poppins, sans-serif" }}>
          My Top 5
        </h2>
        </div>
        {query.isSuccess && (
          <div className="scrollbar-hide -mx-1 mt-2 overflow-x-auto px-1" role="group" aria-label="Top 5 media type">
            <div className="flex w-max items-center gap-1.5">
              {([
                ["all", "All"],
                ...TOP_FIVE_CATEGORIES.map(({ type, label }) => [type, label] as const),
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`Show ${label} Top 5`}
                  aria-pressed={chosenCategory === value}
                  data-top-five-category={value}
                  disabled={isPending}
                  onClick={() => {
                    setChosenCategory(value);
                    setPickerOpen(false);
                    setSaveError(null);
                  }}
                  className={`shrink-0 rounded-full px-2.5 py-1.5 text-[12px] font-medium leading-none transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none sm:px-3 sm:text-[13px] ${chosenCategory === value ? "bg-[#68458c] text-white hover:bg-[#583778]" : "bg-[#f7f5f8] text-[#514b5c] hover:bg-[#eeebf3]"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {isOwnProfile && dnaRefresh?.isPending && (
        <p className="mb-3 text-xs text-violet-700" role="status">Picks saved. Updating your DNA…</p>
      )}
      {isOwnProfile && dnaRefresh?.isSuccess && (
        <p className="mb-3 text-xs text-violet-700" role="status">
          {dnaRefresh.data?.state === "profile_updated" ? "Your DNA now reflects your Top 5." : "Your picks will help shape your DNA when you finish setup."}
        </p>
      )}
      {isOwnProfile && dnaRefresh?.isError && (
        <div className="mb-3 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2">
          <p className="text-xs leading-relaxed text-violet-900" role="status">
            {errorMessage(dnaRefresh.error, "Your picks are saved, but DNA couldn't update.")}
          </p>
          <button type="button" onClick={() => dnaRefresh.mutate()} disabled={save.isPending}
            className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-xs font-semibold text-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:opacity-50">
            <RefreshCw size={13} aria-hidden="true" /> Retry DNA update
          </button>
        </div>
      )}

      {query.isPending && (
        <div className="mt-2 flex gap-4 overflow-hidden px-3 pb-0" aria-label="Loading Top 5">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="w-[126px] shrink-0 animate-pulse sm:w-[144px]">
                <div className="ml-7 aspect-[2/3] w-[92px] rounded-[12px] bg-[#e9e5ed] sm:ml-8 sm:w-[112px]" />
                <div className="ml-7 mt-2 h-4 w-[92px] rounded bg-[#e9e5ed] sm:ml-8 sm:w-[112px]" />
                <div className="ml-7 mt-1.5 h-3 w-3/5 rounded bg-[#e9e5ed] sm:ml-8" />
              </div>
            ))}
        </div>
      )}

      {query.isError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3" role="alert">
          <p className="text-sm font-medium text-rose-900">Top 5 is unavailable</p>
          <p className="mt-1 text-xs leading-relaxed text-rose-700">
            {errorMessage(query.error, "Your picks couldn't be loaded.")}
          </p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg bg-white px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <RefreshCw size={13} aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {query.isSuccess && category && (
        <>
          {saveError && (
            <p className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800" role="alert">
              {saveError}
            </p>
          )}
        </>
      )}
      {query.isSuccess && chosenCategory === "all" && (
        summaryPicks.length > 0 ? (
          <div className="scrollbar-hide -mx-1 mt-2 flex snap-x snap-mandatory gap-1 overflow-x-auto px-1 pb-0 touch-pan-x sm:gap-3" data-testid="profile-top-five-carousel">
            <ol className="flex w-max gap-2 sm:gap-3" aria-label="Top pick from each media type">
              {summaryPicks.map((entry) => (
                <li key={`${entry.category}:${pickSortableId(entry.pick)}`} className="relative w-[126px] shrink-0 snap-start sm:w-[144px]" data-testid="profile-top-five-carousel-item">
                  <div className="relative">
                    <ProfileTopFivePosterDetails pick={entry.pick} rank={1} />
                  <Link
                    href={topFiveMediaPath(entry.pick)}
                    aria-label={`Open ${entry.pick.title} details`}
                    className="group relative z-[1] ml-7 block w-[92px] overflow-hidden rounded-[12px] bg-[#eeebf3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 sm:ml-8 sm:w-[112px] sm:rounded-[15px]"
                  >
                    <ProfileTopFivePosterArtwork pick={entry.pick} />
                  </Link>
                  </div>
                  <p className="ml-7 mt-1.5 w-[92px] truncate text-[13px] font-semibold leading-snug text-[#201c29] sm:ml-8 sm:w-[112px] sm:text-[15px]" title={entry.pick.title}>
                    {entry.pick.title}
                  </p>
                  <span className="ml-7 mt-0.5 inline-flex max-w-[92px] items-center gap-1 truncate text-[10px] leading-4 text-[#7656cb] sm:ml-8 sm:max-w-[112px] sm:text-[11px]" aria-label={entry.label}>
                    <CategoryIcon category={entry.category} />
                    <span className="truncate">{entry.label}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <p className="py-2 text-sm text-slate-600" role="status">
            {isOwnProfile ? "Choose a media type to start your Top 5." : "No Top 5 picks yet."}
          </p>
        )
      )}
      {query.isSuccess && category && (
        <>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={() => {
              suppressPosterClick.current = true;
              setIsDragging(true);
            }}
            onDragEnd={handleDragEnd}
            onDragCancel={() => {
              setIsDragging(false);
              window.setTimeout(() => {
                suppressPosterClick.current = false;
              }, 0);
            }}
            accessibility={{
              screenReaderInstructions: {
                draggable: "To reorder a pick, press Space to lift it, use the arrow keys to move it, press Space to drop, or press Escape to cancel.",
              },
              announcements: {
                onDragStart: ({ active }) => {
                  const pick = picks.find((item) => pickSortableId(item) === String(active.id));
                  return `Picked up ${pick?.title ?? "pick"}. Use the arrow keys to choose its position.`;
                },
                onDragOver: ({ active, over }) => {
                  const pick = picks.find((item) => pickSortableId(item) === String(active.id));
                  const target = over ? picks.findIndex((item) => pickSortableId(item) === String(over.id)) : -1;
                  return over && target >= 0
                    ? `Moving ${pick?.title ?? "pick"} to position ${target + 1} of ${picks.length}.`
                    : undefined;
                },
                onDragEnd: ({ active, over }) => {
                  const pick = picks.find((item) => pickSortableId(item) === String(active.id));
                  const target = over ? picks.findIndex((item) => pickSortableId(item) === String(over.id)) : -1;
                  return target >= 0
                    ? `Dropped ${pick?.title ?? "pick"} at position ${target + 1} of ${picks.length}.`
                    : `Reordering ${pick?.title ?? "pick"} canceled.`;
                },
                onDragCancel: ({ active }) => {
                  const pick = picks.find((item) => pickSortableId(item) === String(active.id));
                  return `Reordering ${pick?.title ?? "pick"} canceled.`;
                },
              },
            }}
          >
            <p id={dragInstructionsId} className="sr-only">
              To reorder a pick, press Space to lift it, use the arrow keys to move it, press Space to drop, or press Escape to cancel.
            </p>
            <SortableContext items={picks.map(pickSortableId)} strategy={horizontalListSortingStrategy}>
              <ol className={`scrollbar-hide -mx-1 mt-2 flex gap-1 overflow-x-auto px-1 pb-0 touch-pan-x sm:gap-2 ${isDragging ? "snap-none" : "snap-x snap-mandatory"}`} aria-label={`${categoryLabel} Top 5`} data-testid="profile-top-five-carousel">
                {[0, 1, 2, 3, 4].map((index) => {
                  const pick = picks[index];
                  if (pick) {
                    return (
                      <ProfileTopFiveSortablePick
                        key={pickSortableId(pick)}
                        id={pickSortableId(pick)}
                        pick={pick}
                        index={index}
                        totalPicks={picks.length}
                        isOwnProfile={isOwnProfile}
                        isDragActive={isDragging}
                        disabled={interactionLocked}
                        instructionsId={dragInstructionsId}
                        onRemove={handleRemove}
                        onPosterClick={(event) => {
                          if (!suppressPosterClick.current) return;
                          event.preventDefault();
                          suppressPosterClick.current = false;
                        }}
                      />
                    );
                  }
                  return (
                    <li key={`empty-${category}-${index}`} className="relative w-[126px] shrink-0 snap-start sm:w-[144px]" data-testid="profile-top-five-carousel-item">
                      {isOwnProfile ? (
                        <button
                          type="button"
                          aria-label={`Add pick ${index + 1}`}
                          disabled={isPending || picks.length >= 5}
                          onClick={openPicker}
                           className="ml-7 flex aspect-[2/3] w-[92px] flex-col items-center justify-center gap-1 rounded-[12px] border border-dashed border-violet-300 bg-violet-50/50 text-violet-600 transition-colors hover:border-violet-500 hover:bg-violet-100 hover:text-violet-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none sm:ml-8 sm:w-[112px] sm:rounded-[15px]"
                        >
                          <Plus size={17} strokeWidth={1.8} aria-hidden="true" />
                          <span className="text-xs">{index + 1}</span>
                        </button>
                      ) : (
                        <div
                          aria-label={`Empty Top 5 slot ${index + 1}`}
                           className="ml-7 flex aspect-[2/3] w-[92px] flex-col items-center justify-center gap-1 rounded-[12px] border border-dashed border-stone-300 bg-stone-100/50 text-slate-600 sm:ml-8 sm:w-[112px] sm:rounded-[15px]"
                        >
                          <span className="text-xs">{index + 1}</span>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </SortableContext>
          </DndContext>
        </>
      )}

      {category && (
        <ProfileTopFivePicker
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          category={category}
          categoryLabel={categoryLabel}
          replaceIndex={null}
          isPending={isPending}
          onChoose={chooseResult}
        />
      )}
    </section>
  );
}

export default ProfileTopFive;
