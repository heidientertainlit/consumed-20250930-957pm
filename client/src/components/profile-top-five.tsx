import { useId, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  Film,
  Gamepad2,
  Layers,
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
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { Link } from "wouter";
import {
  arrayMove,
  rectSortingStrategy,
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

function CategoryChoiceIcon({ category }: { category: "all" | TopFiveType }) {
  return category === "all"
    ? <Layers size={16} strokeWidth={1.8} aria-hidden="true" />
    : <CategoryIcon category={category} />;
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
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = (event: DragEndEvent) => {
    setIsDragging(false);
    if (!isOwnProfile || isMutationPending || isReorderSaving || !event.over) return;
    const from = picks.findIndex((pick) => pickSortableId(pick) === String(event.active.id));
    const to = picks.findIndex((pick) => pickSortableId(pick) === String(event.over?.id));
    if (from < 0 || to < 0 || from === to) return;
    const reordered = arrayMove(picks, from, to);
    setIsReorderSaving(true);
    void savePicks(reordered, true).finally(() => setIsReorderSaving(false));
  };
  return (
    <section className="relative mt-4 min-w-0" aria-labelledby="profile-top-five-heading">
      <div className="mb-3 flex min-h-11 min-w-0 items-center justify-between gap-2">
        <h2 id="profile-top-five-heading" className="shrink-0 font-serif text-[20px] leading-none tracking-[-0.03em] text-white">
          My Top 5
        </h2>
        {query.isSuccess && (
          <label className="relative flex h-10 min-w-0 max-w-[64%] items-center gap-2 rounded-xl bg-white/[0.10] px-2.5 text-sm text-violet-50 transition-colors hover:bg-white/[0.13] focus-within:ring-2 focus-within:ring-violet-200 motion-reduce:transition-none">
            <CategoryChoiceIcon category={chosenCategory} />
            <span className="sr-only">Top 5 media type</span>
            <select
              aria-label="Top 5 media type"
              value={chosenCategory}
              disabled={isPending}
              onChange={(event) => {
                const next = event.target.value;
                setChosenCategory(next === "all" ? "all" : next as TopFiveType);
                setPickerOpen(false);
                setSaveError(null);
              }}
              className="min-w-0 flex-1 appearance-none bg-transparent pr-5 text-sm font-medium text-violet-50 outline-none disabled:cursor-not-allowed disabled:opacity-50 [&>option]:bg-[#2a2036] [&>option]:text-white"
            >
              <option value="all">All</option>
              {TOP_FIVE_CATEGORIES.map((item) => (
                <option key={item.type} value={item.type}>{item.label}</option>
              ))}
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute right-2.5 text-violet-100/75" aria-hidden="true" />
          </label>
        )}
      </div>

      {isOwnProfile && dnaRefresh?.isPending && (
        <p className="mb-3 text-xs text-violet-100/80" role="status">Picks saved. Updating your DNA…</p>
      )}
      {isOwnProfile && dnaRefresh?.isSuccess && (
        <p className="mb-3 text-xs text-violet-100/80" role="status">
          {dnaRefresh.data?.state === "profile_updated" ? "Your DNA now reflects your Top 5." : "Your picks will help shape your DNA when you finish setup."}
        </p>
      )}
      {isOwnProfile && dnaRefresh?.isError && (
        <div className="mb-3 rounded-lg border border-violet-200/20 bg-white/5 px-3 py-2">
          <p className="text-xs leading-relaxed text-violet-100" role="status">
            {errorMessage(dnaRefresh.error, "Your picks are saved, but DNA couldn't update.")}
          </p>
          <button type="button" onClick={() => dnaRefresh.mutate()} disabled={save.isPending}
            className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-xs font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:opacity-50">
            <RefreshCw size={13} aria-hidden="true" /> Retry DNA update
          </button>
        </div>
      )}

      {query.isPending && (
        <div className="space-y-3" aria-label="Loading Top 5">
          <div className="h-11 w-36 animate-pulse rounded-xl bg-white/10" />
          <div className="grid grid-cols-5 gap-2">
            {[0, 1, 2, 3, 4].map((item) => (
              <div key={item} className="aspect-[2/3] animate-pulse rounded-lg bg-white/10" />
            ))}
          </div>
        </div>
      )}

      {query.isError && (
        <div className="rounded-xl border border-rose-200/20 bg-rose-950/30 p-3" role="alert">
          <p className="text-sm font-medium text-white">Top 5 is unavailable</p>
          <p className="mt-1 text-xs leading-relaxed text-white/65">
            {errorMessage(query.error, "Your picks couldn't be loaded.")}
          </p>
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200"
          >
            <RefreshCw size={13} aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {query.isSuccess && category && (
        <>
          {saveError && (
            <p className="mb-3 rounded-lg border border-rose-200/20 bg-rose-950/30 px-3 py-2 text-xs text-rose-100" role="alert">
              {saveError}
            </p>
          )}
        </>
      )}
      {query.isSuccess && chosenCategory === "all" && (
        summaryPicks.length > 0 ? (
          <div className="-mx-1 max-w-full overflow-x-auto px-1 pb-1 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,.22)_transparent]">
            <ol className="flex w-max gap-3" aria-label="Top pick from each media type">
              {summaryPicks.map((entry) => (
                <li key={`${entry.category}:${pickSortableId(entry.pick)}`} className="w-20 shrink-0">
                  <Link
                    href={topFiveMediaPath(entry.pick)}
                    aria-label={`Open ${entry.pick.title} details`}
                    className="group block overflow-hidden rounded-lg border border-white/10 bg-white/[0.035] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200"
                  >
                    <ProfileTopFivePosterArtwork pick={entry.pick} />
                  </Link>
                  <p className="mt-1.5 truncate text-[11px] font-medium leading-4 text-white/90" title={entry.pick.title}>
                    {entry.pick.title}
                  </p>
                  <span className="mt-0.5 inline-flex max-w-full items-center gap-1 text-[10px] leading-4 text-violet-100/60" aria-label={entry.label}>
                    <CategoryIcon category={entry.category} />
                    <span className="truncate">{entry.label}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <p className="py-2 text-sm text-violet-100/70" role="status">
            {isOwnProfile ? "Choose a media type to start your Top 5." : "No Top 5 picks yet."}
          </p>
        )
      )}
      {query.isSuccess && category && (
        <>
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={() => setIsDragging(true)}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setIsDragging(false)}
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
            <SortableContext items={picks.map(pickSortableId)} strategy={rectSortingStrategy}>
              <ol className="grid grid-cols-5 gap-2 sm:gap-3" aria-label={`${categoryLabel} Top 5`}>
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
                      />
                    );
                  }
                  return (
                    <li key={`empty-${category}-${index}`} className="relative min-w-0">
                      {isOwnProfile ? (
                        <button
                          type="button"
                          aria-label={`Add pick ${index + 1}`}
                          disabled={isPending || picks.length >= 5}
                          onClick={openPicker}
                          className="flex aspect-[2/3] w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-white/[0.14] bg-white/[0.025] text-violet-100/65 transition-colors hover:border-violet-100/35 hover:bg-white/[0.055] hover:text-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
                        >
                          <Plus size={17} strokeWidth={1.8} aria-hidden="true" />
                          <span className="text-xs">{index + 1}</span>
                        </button>
                      ) : (
                        <div
                          aria-label={`Empty Top 5 slot ${index + 1}`}
                          className="flex aspect-[2/3] w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-white/[0.14] bg-white/[0.025] text-violet-100/55"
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
