import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronDown,
  Film,
  Gamepad2,
  Image,
  Music2,
  Pencil,
  Plus,
  Podcast,
  RefreshCw,
  Trash2,
  Tv,
  Youtube,
} from "lucide-react";
import { Link } from "wouter";
import { useProfileTopFives } from "@/hooks/use-profile-top-fives";
import {
  firstPopulatedTopFive,
  moveTopFivePick,
  topFiveMediaPath,
  topFivePickFromSearch,
  TOP_FIVE_CATEGORIES,
  type TopFivePick,
  type TopFiveType,
} from "@/lib/profile-top-five";
import { ProfileTopFivePicker } from "@/components/profile-top-five-picker";

type ProfileTopFiveProps = {
  userId: string;
  isOwnProfile: boolean;
  hasDnaProfile?: boolean;
  onDnaUpdated?: (profile: Record<string, unknown>) => void;
};

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function PosterArtwork({ pick }: { pick: TopFivePick }) {
  const [failed, setFailed] = useState(false);
  if (!pick.image_url || failed) {
    return (
      <span className="flex aspect-[2/3] w-full items-center justify-center bg-[#282033] text-white/50">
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
      className="aspect-[2/3] w-full object-cover transition duration-200 group-hover:scale-[1.02]"
    />
  );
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

export function ProfileTopFive({ userId, isOwnProfile, hasDnaProfile, onDnaUpdated }: ProfileTopFiveProps) {
  const { query, save, dnaRefresh } = useProfileTopFives(userId, Boolean(userId), { hasDnaProfile, onDnaUpdated });
  const [chosenCategory, setChosenCategory] = useState<TopFiveType | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [actionIndex, setActionIndex] = useState<number | null>(null);

  const rows = query.data;
  const category = chosenCategory ?? (rows ? firstPopulatedTopFive(rows) : null);
  const activeRow = rows?.find((row) => row.media_type === category);
  const picks = activeRow?.picks ?? [];
  const categoryLabel = TOP_FIVE_CATEGORIES.find((item) => item.type === category)?.label ?? "";
  const isPending = save.isPending || Boolean(dnaRefresh?.isPending);

  const openPicker = (index: number | null) => {
    setReplaceIndex(index);
    setPickerOpen(true);
  };

  const savePicks = async (nextPicks: TopFivePick[]): Promise<string | null> => {
    if (!category || !rows || !query.isSuccess) return "Top 5 is not ready to save yet.";
    if (isPending) return "A save is already in progress.";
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
    if (!category) return "Choose a media category before selecting a title.";
    let pick: TopFivePick;
    try {
      pick = topFivePickFromSearch(result, category);
    } catch (error) {
      return errorMessage(error, "Choose a valid title from this media type.");
    }
    const duplicate = picks.some((current, index) =>
      index !== replaceIndex
      && current.external_source === pick.external_source
      && current.external_id === pick.external_id
    );
    if (duplicate) return "That title is already in this Top 5.";
    const next = [...picks];
    if (replaceIndex === null) next.push(pick);
    else next[replaceIndex] = pick;
    return savePicks(next);
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    void savePicks(moveTopFivePick(picks, index, index + direction));
  };

  const handleRemove = (index: number) => {
    void savePicks(picks.filter((_, pickIndex) => pickIndex !== index));
  };

  return (
    <section className="relative mt-4 min-w-0" aria-labelledby="profile-top-five-heading">
      <div className="mb-3 flex min-h-11 items-center justify-between gap-3">
        <h2 id="profile-top-five-heading" className="font-serif text-[20px] leading-none tracking-[-0.03em] text-white">
          My Top 5
        </h2>
        {isOwnProfile && query.isSuccess && (
            <button
              type="button"
              aria-label={isEditing ? "Finish editing Top 5" : "Edit Top 5"}
              aria-pressed={isEditing}
              disabled={isPending}
              onClick={() => {
                setIsEditing((editing) => !editing);
                setActionIndex(null);
              }}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-violet-100/80 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
            >
              {isEditing ? <span className="text-xs font-semibold">Done</span> : <Pencil size={15} aria-hidden="true" />}
            </button>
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
          <div className="mb-3 flex min-w-0 items-center justify-between gap-3">
            <label className="relative flex h-11 min-w-0 max-w-[65%] items-center gap-2.5 rounded-xl bg-white/[0.10] px-3 text-sm text-violet-50 transition-colors hover:bg-white/[0.13] focus-within:ring-2 focus-within:ring-violet-200 motion-reduce:transition-none">
              <CategoryIcon category={category} />
              <span className="sr-only">Top 5 media type</span>
              <select
                aria-label="Top 5 media type"
                value={category}
                disabled={isPending}
                onChange={(event) => {
                  setChosenCategory(event.target.value as TopFiveType);
                  setIsEditing(false);
                  setActionIndex(null);
                  setPickerOpen(false);
                  setReplaceIndex(null);
                  setSaveError(null);
                }}
                className="min-w-0 flex-1 appearance-none bg-transparent pr-5 text-sm font-medium text-violet-50 outline-none disabled:cursor-not-allowed disabled:opacity-50 [&>option]:bg-[#2a2036] [&>option]:text-white"
              >
                {TOP_FIVE_CATEGORIES.map((item) => (
                  <option key={item.type} value={item.type}>{item.label}</option>
                ))}
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-3 text-violet-100/75" aria-hidden="true" />
            </label>
            <p className="shrink-0 text-xs text-violet-100/70" aria-live="polite">
              {picks.length} of 5 picks
            </p>
          </div>

          {saveError && (
            <p className="mb-3 rounded-lg border border-rose-200/20 bg-rose-950/30 px-3 py-2 text-xs text-rose-100" role="alert">
              {saveError}
            </p>
          )}

          <ol className="grid grid-cols-5 gap-2 sm:gap-3" aria-label={`${categoryLabel} Top 5`}>
            {[0, 1, 2, 3, 4].map((index) => {
              const pick = picks[index];
              return (
                <li key={pick ? `${pick.external_source}:${pick.external_id}` : `empty-${index}`} className="relative min-w-0">
                  {pick ? (
                    <>
                      <Link
                        href={topFiveMediaPath(pick)}
                        aria-label={`Open ${pick.title} details`}
                        className="group block overflow-hidden rounded-lg border border-white/10 bg-white/[0.035] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200"
                      >
                        <PosterArtwork pick={pick} />
                      </Link>
                      <p className="mt-1.5 truncate text-[11px] font-medium leading-4 text-white/90 sm:text-xs" title={pick.title}>
                        {pick.title}
                      </p>
                      {isOwnProfile && isEditing && (
                        <div
                          className="relative"
                          onBlur={(event) => {
                            if (!event.currentTarget.contains(event.relatedTarget)) setActionIndex(null);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Escape") {
                              event.stopPropagation();
                              event.currentTarget.querySelector("button")?.focus();
                              setActionIndex(null);
                            }
                          }}
                        >
                          <button
                            type="button"
                            aria-label={`Actions for ${pick.title}`}
                            aria-expanded={actionIndex === index}
                            disabled={isPending}
                            onClick={() => setActionIndex(actionIndex === index ? null : index)}
                            className="mt-1 inline-flex h-9 w-9 items-center justify-center rounded-md text-violet-100/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:opacity-35 motion-reduce:transition-none"
                          >
                            <Pencil size={14} aria-hidden="true" />
                          </button>
                          {actionIndex === index && (
                            <div className={`absolute top-full z-30 mt-1 grid w-36 grid-cols-2 gap-1 rounded-xl border border-white/15 bg-[#30263b] p-1.5 shadow-xl ${index > 2 ? "right-0" : "left-0"}`}>
                              <button type="button" aria-label={`Move ${pick.title} earlier`} disabled={isPending || index === 0}
                                onClick={() => { setActionIndex(null); handleMove(index, -1); }}
                                className="inline-flex min-h-10 items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:opacity-30 motion-reduce:transition-none">
                                <ArrowUp size={15} aria-hidden="true" />
                              </button>
                              <button type="button" aria-label={`Move ${pick.title} later`} disabled={isPending || index === picks.length - 1}
                                onClick={() => { setActionIndex(null); handleMove(index, 1); }}
                                className="inline-flex min-h-10 items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:opacity-30 motion-reduce:transition-none">
                                <ArrowDown size={15} aria-hidden="true" />
                              </button>
                              <button type="button" aria-label={`Replace ${pick.title}`} disabled={isPending}
                                onClick={() => { setActionIndex(null); openPicker(index); }}
                                className="inline-flex min-h-10 items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:opacity-30 motion-reduce:transition-none">
                                <Pencil size={14} aria-hidden="true" />
                              </button>
                              <button type="button" aria-label={`Remove ${pick.title}`} disabled={isPending}
                                onClick={() => { setActionIndex(null); handleRemove(index); }}
                                className="inline-flex min-h-10 items-center justify-center rounded-lg text-white/70 transition-colors hover:bg-rose-300/10 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:opacity-30 motion-reduce:transition-none">
                                <Trash2 size={14} aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    isOwnProfile ? (
                      <button
                        type="button"
                        aria-label={`Add pick ${index + 1}`}
                        disabled={isPending || picks.length >= 5}
                        onClick={() => {
                          if (!isPending && picks.length < 5) openPicker(null);
                        }}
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
                    )
                  )}
                </li>
              );
            })}
          </ol>
        </>
      )}

      {category && (
        <ProfileTopFivePicker
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          category={category}
          categoryLabel={categoryLabel}
          replaceIndex={replaceIndex}
          isPending={isPending}
          onChoose={chooseResult}
        />
      )}
    </section>
  );
}

export default ProfileTopFive;
