import { useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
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
      <span className="flex aspect-[2/3] w-28 items-center justify-center bg-gradient-to-br from-violet-300/20 via-[#38294a] to-[#1e1729] px-2 text-center font-serif text-sm leading-snug text-white/85">
        {pick.title}
      </span>
    );
  }
  return (
    <img
      src={pick.image_url}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className="aspect-[2/3] w-28 object-cover transition duration-200 group-hover:scale-[1.03]"
    />
  );
}

function CreatorLine({ pick }: { pick: TopFivePick }) {
  return (
    <span className="mt-1 block truncate text-[11px] leading-4 text-white/55">
      {pick.creator || pick.media_subtype || pick.external_source}
    </span>
  );
}

export function ProfileTopFive({ userId, isOwnProfile, hasDnaProfile, onDnaUpdated }: ProfileTopFiveProps) {
  const { query, save, dnaRefresh } = useProfileTopFives(userId, Boolean(userId), { hasDnaProfile, onDnaUpdated });
  const [chosenCategory, setChosenCategory] = useState<TopFiveType | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);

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
          Top 5
        </h2>
        {isOwnProfile && query.isSuccess && picks.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={isEditing ? "Finish editing Top 5" : "Edit Top 5"}
              aria-pressed={isEditing}
              onClick={() => setIsEditing((editing) => !editing)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-[11px] font-semibold text-violet-100 transition hover:bg-violet-300/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200"
            >
              {!isEditing && <Pencil size={13} aria-hidden="true" />}
              {isEditing ? "Done" : "Edit"}
            </button>
            {picks.length < 5 && (
              <button
                type="button"
                onClick={() => openPicker(null)}
                disabled={isPending}
                className="group inline-flex min-h-11 items-center rounded-full text-[11px] font-semibold text-violet-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:opacity-50"
              >
                <span className="inline-flex h-7 items-center gap-1.5 rounded-full border border-violet-200/25 bg-violet-300/10 px-3 transition group-hover:bg-violet-300/20">
                  <Plus size={14} aria-hidden="true" />
                  Add pick
                </span>
              </button>
            )}
          </div>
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
          <div className="flex gap-2 overflow-hidden">
            {TOP_FIVE_CATEGORIES.map((item) => (
              <span key={item.type} className="h-6 w-12 shrink-0 animate-pulse rounded-md bg-white/10" />
            ))}
          </div>
          <div className="flex gap-3 overflow-hidden">
            {[0, 1, 2, 3, 4].map((item) => (
              <div key={item} className="h-[168px] w-28 shrink-0 animate-pulse rounded-lg bg-white/10" />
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
          <div className="-mx-1 mb-2 flex gap-0.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" aria-label="Top 5 media types">
            {TOP_FIVE_CATEGORIES.map((item) => {
              const selected = item.type === category;
              return (
                <button
                  key={item.type}
                  type="button"
                  aria-pressed={selected}
                  disabled={isPending}
                  onClick={() => {
                    setChosenCategory(item.type);
                    setIsEditing(false);
                    setSaveError(null);
                  }}
                  className="group inline-flex min-h-11 shrink-0 items-center rounded-md px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    selected
                      ? "bg-white/10 text-violet-100"
                      : "text-white/65 group-hover:bg-white/[0.04] group-hover:text-white"
                  }`}>
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>

          {saveError && (
            <p className="mb-3 rounded-lg border border-rose-200/20 bg-rose-950/30 px-3 py-2 text-xs text-rose-100" role="alert">
              {saveError}
            </p>
          )}

          {picks.length > 0 ? (
            <div className="-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,.22)_transparent]">
              <ol className="flex min-w-max gap-3">
                {picks.map((pick, index) => (
                  <li key={`${pick.external_source}:${pick.external_id}`} className="w-28 shrink-0">
                    <div className="relative">
                      <span className="absolute -left-1.5 -top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-white/25 bg-[#302044] text-[10px] font-bold text-white shadow">
                        {index + 1}
                      </span>
                      <Link
                        href={topFiveMediaPath(pick)}
                        aria-label={`Open ${pick.title} details`}
                        className="group block overflow-hidden rounded-lg border border-white/10 bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200"
                      >
                        <PosterArtwork pick={pick} />
                      </Link>
                    </div>
                    <p className="mt-2 truncate text-xs font-semibold text-white" title={pick.title}>{pick.title}</p>
                    <CreatorLine pick={pick} />
                    {isOwnProfile && isEditing && (
                      <div className="mt-2 grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          aria-label={`Move ${pick.title} earlier`}
                          disabled={isPending || index === 0}
                          onClick={() => handleMove(index, -1)}
                          className="inline-flex h-11 min-w-0 items-center justify-center rounded-md border border-white/10 text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:opacity-35"
                        >
                          <ArrowUp size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${pick.title} later`}
                          disabled={isPending || index === picks.length - 1}
                          onClick={() => handleMove(index, 1)}
                          className="inline-flex h-11 min-w-0 items-center justify-center rounded-md border border-white/10 text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:opacity-35"
                        >
                          <ArrowDown size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Replace ${pick.title}`}
                          disabled={isPending}
                          onClick={() => openPicker(index)}
                          className="inline-flex h-11 min-w-0 items-center justify-center rounded-md border border-white/10 text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:opacity-35"
                        >
                          <Pencil size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${pick.title}`}
                          disabled={isPending}
                          onClick={() => handleRemove(index)}
                          className="inline-flex h-11 min-w-0 items-center justify-center rounded-md border border-white/10 text-white/65 hover:border-rose-200/30 hover:bg-rose-300/10 hover:text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 disabled:opacity-35"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <div className="flex min-h-[112px] items-center justify-between gap-4 rounded-xl border border-dashed border-white/15 bg-white/[0.025] px-4 py-3">
              <div>
                <p className="text-sm font-medium text-white/90">{isOwnProfile ? "Add your Top 5" : `No ${categoryLabel.toLowerCase()} picks yet`}</p>
                <p className="mt-1 text-xs text-white/50">
                  {isOwnProfile ? "Start with one title. You can add up to five." : "This list is still waiting to take shape."}
                </p>
              </div>
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => openPicker(null)}
                  disabled={isPending}
                  aria-label={`Add a ${categoryLabel} pick`}
                  className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-violet-200 text-[#241533] transition hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-200 focus-visible:ring-offset-2 focus-visible:ring-offset-[#241533] disabled:opacity-50"
                >
                  <Plus size={18} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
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
