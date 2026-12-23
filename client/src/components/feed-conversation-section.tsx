import React, { useId, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, ChevronUp, Flag, Heart, MoreHorizontal, Star, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { FeedSpoilerText } from "./feed-spoiler-text";
import { FeedSpoilerDiscussion } from "./feed-spoiler-discussion";

export type FeedConversationEntry = {
  id: string;
  userId: string;
  name: string;
  avatar?: string;
  rating?: number;
  content?: string;
  containsSpoilers?: boolean;
  likes: number;
  isLiked: boolean;
  upVoteCount?: number;
  downVoteCount?: number;
  currentUserVote?: "up" | "down" | null;
  kind: "rating" | "comment";
  postId?: string;
  threadPostId?: string;
  children?: FeedConversationEntry[];
  isOwnRating?: boolean;
};

export interface MoreChatterFooterConfig {
  title: string;
  count: number;
  avatars?: Array<{ name: string; avatar?: string }>;
  onOpen: () => void;
}

export interface FeedConversationSectionProps {
  entries: FeedConversationEntry[];
  expanded: boolean;
  onExpand: () => void;
  onCollapse?: () => void;
  onVote: (entry: FeedConversationEntry, direction: "up" | "down") => void;
  votePending?: boolean;
  canInteract: boolean;
  currentUserId?: string;
  onReply: (entry: FeedConversationEntry) => void;
  onDelete: (entry: FeedConversationEntry) => void;
  onReport: (entry: FeedConversationEntry) => void;
  renderReply?: (entry: FeedConversationEntry) => React.ReactNode;
  loading?: boolean;
  scopeKey?: string | number;
  ratingsExpanded?: boolean;
  onRatingsExpandedChange?: (expanded: boolean) => void;
  pilotUniversal?: boolean;
  moreChatter?: MoreChatterFooterConfig;
}

function RatingStars({ rating }: { rating: number }) {
  const normalized = Math.max(0, Math.min(5, rating));

  return (
    <span className="inline-flex shrink-0 items-center gap-[2px]" aria-label={`${normalized} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((value) => {
        const fill = Math.max(0, Math.min(1, normalized - value + 1));
        return (
          <span key={value} className="relative inline-flex h-[14px] w-[14px]" aria-hidden="true">
            <Star size={14} className="absolute inset-0 text-[#d8d6dd]" strokeWidth={1.8} />
            {fill > 0 && (
              <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star size={14} className="max-w-none fill-[#eebc38] text-[#eebc38]" strokeWidth={1.8} />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

function Avatar({ entry }: { entry: FeedConversationEntry }) {
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-100 text-[10px] font-semibold text-violet-700 ring-2 ring-white">
      {entry.avatar ? (
        <img src={entry.avatar} alt="" className="h-full w-full object-cover" />
      ) : (
        entry.name.trim().charAt(0).toUpperCase() || "?"
      )}
    </span>
  );
}

function EntryRow({
  entry,
  canInteract,
  currentUserId,
  onVote,
  votePending,
  onReply,
  onDelete,
  onReport,
  renderReply,
  expanded,
  nested = false,
  depth = 0,
}: {
  entry: FeedConversationEntry;
  canInteract: boolean;
  currentUserId?: string;
  onVote: (entry: FeedConversationEntry, direction: "up" | "down") => void;
  votePending: boolean;
  onReply: (entry: FeedConversationEntry) => void;
  onDelete: (entry: FeedConversationEntry) => void;
  onReport: (entry: FeedConversationEntry) => void;
  renderReply?: (entry: FeedConversationEntry) => React.ReactNode;
  expanded: boolean;
  nested?: boolean;
  depth?: number;
}) {
  const isOwn = Boolean(entry.isOwnRating || (currentUserId && entry.userId === currentUserId));
  const hasReactionTarget = entry.kind === "comment" || Boolean(entry.postId);
  const canVote = hasReactionTarget && canInteract && !votePending;
  const contentLabel = entry.kind === "rating" ? "review" : "comment";

  const hasBodyText = Boolean(entry.content?.trim());

  const row = (
    <div className={nested && depth < 3 ? "ml-3 border-l border-violet-200 pl-3" : ""}>
      <div className={`group flex min-w-0 gap-2.5 py-1.5 ${hasBodyText ? "items-start" : "items-center"}`}>
        <Avatar entry={entry} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="max-w-full truncate text-[12px] font-semibold leading-4 text-slate-800">
              {entry.isOwnRating ? "You" : entry.name}
            </span>
            {entry.rating !== undefined && entry.rating > 0 && <RatingStars rating={entry.rating} />}
            </div>
            {hasReactionTarget && canInteract && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    onClick={(event) => event.stopPropagation()}
                    aria-label={`Options for ${isOwn ? "your" : entry.name + "'s"} ${contentLabel}`}
                    className="-my-1 -mr-1 inline-flex h-6 w-6 shrink-0 items-center justify-center text-gray-400 hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a979d2]"
                  >
                    <MoreHorizontal size={15} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
                  {isOwn ? (
                    <DropdownMenuItem
                      aria-label={`Delete your ${contentLabel}`}
                      onSelect={() => onDelete(entry)}
                      className="min-h-11 cursor-pointer text-red-600 focus:text-red-700"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                      <span>Delete</span>
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      aria-label={`Flag ${entry.name}'s ${contentLabel}`}
                      onSelect={() => onReport(entry)}
                      className="min-h-11 cursor-pointer"
                    >
                      <Flag size={16} aria-hidden="true" />
                      <span>Flag</span>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          {entry.content?.trim() && (
            <FeedSpoilerText
              contentId={entry.postId || entry.id}
              text={entry.kind === "rating" ? `“${entry.content}”` : entry.content}
              containsSpoilers={entry.containsSpoilers}
              className="mt-1 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-slate-800"
            />
          )}
          {hasReactionTarget && (
          <div className="mt-1 flex flex-wrap items-center gap-3" aria-label="Comment actions">
            {(() => {
              const selected = entry.currentUserVote === "up";
              const count = entry.upVoteCount ?? 0;
              return (
                <button
                  type="button"
                  disabled={votePending || !hasReactionTarget}
                  onClick={() => { if (canVote) onVote(entry, "up"); }}
                  aria-label={`${selected ? "Remove like" : "Like"} ${isOwn ? "on your" : "on " + entry.name + "'s"} ${contentLabel}`}
                  aria-pressed={selected}
                  className={`inline-flex min-h-6 items-center justify-start gap-1 rounded-full py-0.5 text-[11px] tabular-nums text-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a979d2] ${
                    votePending ? "cursor-not-allowed opacity-70" : "hover:text-rose-500"
                  }`}
                >
                  <Heart size={13} strokeWidth={1.75} className={selected ? "fill-rose-500 text-rose-500" : ""} />
                  {count > 0 && <span>{count}</span>}
                </button>
              );
            })()}
            <button
              type="button"
              onClick={() => onReply(entry)}
              aria-label={`Reply to ${isOwn ? "your" : entry.name + "'s"} ${contentLabel}`}
              title="Reply"
              className="inline-flex min-h-6 items-center justify-start py-0.5 text-[11px] font-semibold text-slate-500 hover:text-violet-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a979d2]"
            >
              Reply
            </button>
          </div>
          )}
          {renderReply?.(entry)}
        </div>
      </div>
      {expanded && expandedChildren(entry).map((child) => (
        <EntryRow
          key={child.id}
          entry={child}
          canInteract={canInteract}
          currentUserId={currentUserId}
          onVote={onVote}
          votePending={votePending}
          onReply={onReply}
          onDelete={onDelete}
          onReport={onReport}
          renderReply={renderReply}
          expanded={expanded}
          nested
          depth={depth + 1}
        />
      ))}
    </div>
  );

  // Additional reviews are independent discussions, even on a marked card.
  // Their real descendants inherit that review's own spoiler protection.
  return entry.kind === "rating" ? (
    <FeedSpoilerDiscussion
      discussionId={entry.postId || entry.id}
      content={entry.content}
      containsSpoilers={entry.containsSpoilers}
    >
      {row}
    </FeedSpoilerDiscussion>
  ) : row;
}

function expandedChildren(entry: FeedConversationEntry): FeedConversationEntry[] {
  return entry.children ?? [];
}

function countDescendants(entry: FeedConversationEntry): number {
  return (entry.children ?? []).reduce((total, child) => total + 1 + countDescendants(child), 0);
}

function RelatedRatingsDisclosure({
  entries,
  canInteract,
  currentUserId,
  onVote,
  votePending,
  onReply,
  onDelete,
  onReport,
  renderReply,
  expanded: controlledExpanded,
  onExpandedChange,
}: {
  entries: FeedConversationEntry[];
  canInteract: boolean;
  currentUserId?: string;
  onVote: (entry: FeedConversationEntry, direction: "up" | "down") => void;
  votePending: boolean;
  onReply: (entry: FeedConversationEntry) => void;
  onDelete: (entry: FeedConversationEntry) => void;
  onReport: (entry: FeedConversationEntry) => void;
  renderReply?: (entry: FeedConversationEntry) => React.ReactNode;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const [localExpanded, setLocalExpanded] = useState(false);
  const listId = useId();
  const isControlled = controlledExpanded !== undefined;
  const isExpanded = isControlled ? controlledExpanded : localExpanded;

  const validRatings = useMemo(() => {
    const seen = new Set<string>();
    return entries.filter((entry) => {
      if (entry.kind !== "rating" || !entry.userId || !Number.isFinite(entry.rating) || (entry.rating ?? 0) <= 0 || (entry.rating ?? 0) > 5 || seen.has(entry.userId)) {
        return false;
      }
      seen.add(entry.userId);
      return true;
    });
  }, [entries]);
  const average = validRatings.length
    ? (validRatings.reduce((total, entry) => total + (entry.rating ?? 0), 0) / validRatings.length).toFixed(1)
    : null;
  const toggle = () => {
    const next = !isExpanded;
    if (!isControlled) setLocalExpanded(next);
    onExpandedChange?.(next);
  };

  if (!entries.length) return null;

  return (
    <div className="py-2">
      <button
        type="button"
        data-guest-allowed
        data-testid="related-ratings-toggle"
        aria-expanded={isExpanded}
        aria-controls={listId}
        aria-label={average
          ? `Ratings and reviews for this title. Average of these additional ratings: ${average} out of 5 from ${validRatings.length} ${validRatings.length === 1 ? "rating" : "ratings"}. ${isExpanded ? "Hide" : "Show"} ratings and reviews.`
          : `Ratings and reviews for this title. ${entries.length} ${entries.length === 1 ? "review" : "reviews"}. ${isExpanded ? "Hide" : "Show"} ratings and reviews.`}
        onClick={toggle}
        className="group inline-flex min-h-12 max-w-full items-center gap-3 rounded-full px-1.5 text-left transition-colors hover:bg-[#faf8fc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a979d2]"
      >
        {validRatings.length > 0 && (
          <span className="flex items-center -space-x-1.5" aria-hidden="true">
            {validRatings.slice(0, 3).map((entry) => (
              <span
                key={entry.userId}
                className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-[#faf9fb] bg-[#eee7f5] text-[13px] font-semibold text-[#7950a8]"
              >
                {entry.avatar
                  ? <img src={entry.avatar} alt="" className="h-full w-full object-cover" />
                  : entry.name.trim().charAt(0).toUpperCase() || "?"}
              </span>
            ))}
            {validRatings.length > 3 && (
              <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#faf9fb] bg-[#eeeaf1] text-[13px] font-semibold text-[#51465d]">
                +{validRatings.length - 3}
              </span>
            )}
          </span>
        )}
        {average && (
          <>
            <span className="h-9 w-px shrink-0 bg-[#e4dfe8]" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5 text-[16px] font-bold tabular-nums tracking-[-0.02em] text-[#30243d]">
              <Star size={21} strokeWidth={1.8} className="text-[#49365e]" aria-hidden="true" />
              {average}
            </span>
            <span className="sr-only">Average of these additional ratings</span>
          </>
        )}
        {!average && (
          <span className="text-[14px] font-semibold text-[#7040aa]">
            Ratings &amp; reviews <span className="font-normal text-[#756d7d]">({entries.length})</span>
          </span>
        )}
        <ChevronRight
          size={17}
          strokeWidth={2}
          aria-hidden="true"
          className={`ml-0.5 shrink-0 text-[#9a8ca5] transition-transform ${isExpanded ? "rotate-90" : ""}`}
        />
      </button>
      <div id={listId} data-testid="related-ratings-list" className="mt-1" hidden={!isExpanded}>
        {isExpanded && (
          <>
            {entries.map((entry) => (
              <EntryRow
                key={entry.id}
                entry={entry}
                canInteract={canInteract}
                currentUserId={currentUserId}
                onVote={onVote}
                votePending={votePending}
                onReply={onReply}
                onDelete={onDelete}
                onReport={onReport}
                renderReply={renderReply}
                expanded
              />
            ))}
          </>
        )}
      </div>
    </div>
  );
}

export function FeedConversationSection({
  entries,
  expanded,
  onExpand,
  onCollapse,
  onVote,
  votePending = false,
  canInteract,
  currentUserId,
  onReply,
  onDelete,
  onReport,
  renderReply,
  loading = false,
  scopeKey,
  ratingsExpanded,
  onRatingsExpandedChange,
  pilotUniversal = false,
  moreChatter,
}: FeedConversationSectionProps) {
  const orderedEntries = useMemo(() => {
    const isOwnRating = (entry: FeedConversationEntry) =>
      Boolean(entry.isOwnRating || (entry.kind === "rating" && currentUserId && entry.userId === currentUserId));
    const own = entries.filter(isOwnRating);
    const others = entries.filter((entry) => !own.includes(entry));
    return [...own, ...others];
  }, [entries, currentUserId]);

  const ratingEntries = orderedEntries.filter((entry) => entry.kind === "rating");
  const commentEntries = orderedEntries.filter((entry) => entry.kind === "comment");
  const streamEntries = pilotUniversal ? orderedEntries : commentEntries;
  const totalStreamCount = streamEntries.reduce((total, entry) => total + 1 + countDescendants(entry), 0);
  const firstEntry = streamEntries[0];
  const isFirstEntryLong = Boolean(firstEntry?.content && firstEntry.content.trim().length > 95);
  const useCompactPreview = !expanded && streamEntries.length > 0 && (totalStreamCount > 1 || isFirstEntryLong);
  const visibleEntries = expanded
    ? streamEntries
    : useCompactPreview
      ? streamEntries.slice(0, 1)
      : streamEntries;

  return (
    <section
      className="mx-3 border-t border-[#ece8f0] px-1 pt-2 sm:mx-4 sm:px-1"
      aria-label="Conversation"
      data-universal-conversation-pilot={pilotUniversal ? "true" : undefined}
    >
      {loading ? (
        <div className="space-y-3 py-3" aria-label="Loading conversation" aria-busy="true">
          {[0, 1].map((item) => (
            <div key={item} className="flex animate-pulse items-center gap-3">
              <span className="h-10 w-10 shrink-0 rounded-full bg-[#eeeaf0]" />
              <span className="h-3 w-2/5 rounded-full bg-[#eeeaf0]" />
              <span className="h-3 flex-1 rounded-full bg-[#f3f0f4]" />
            </div>
          ))}
        </div>
      ) : (
        <>
          {!pilotUniversal && ratingEntries.length > 0 && (
            <RelatedRatingsDisclosure
              key={scopeKey}
              entries={ratingEntries}
              canInteract={canInteract}
              currentUserId={currentUserId}
              onVote={onVote}
              votePending={votePending}
              onReply={onReply}
              onDelete={onDelete}
              onReport={onReport}
              renderReply={renderReply}
              expanded={ratingsExpanded}
              onExpandedChange={onRatingsExpandedChange}
            />
          )}
          {!pilotUniversal && commentEntries.length > 0 && ratingEntries.length > 0 && (
            <div data-testid="conversation-comments-label" className="pb-1 pt-1 text-[12px] font-medium text-[#827987]">
              Comments
            </div>
          )}
          {useCompactPreview && firstEntry ? (
            <div className="py-1" data-testid="compact-comment-preview">
              <div
                className="flex min-w-0 cursor-pointer items-start gap-2.5"
                data-guest-allowed
                onClick={onExpand}
              >
                <Avatar entry={firstEntry} />
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="max-w-full truncate text-[13px] font-semibold leading-4 text-slate-900">
                      {firstEntry.isOwnRating ? "You" : firstEntry.name}
                    </span>
                    {firstEntry.rating !== undefined && firstEntry.rating > 0 && (
                      <RatingStars rating={firstEntry.rating} />
                    )}
                  </div>
                  {firstEntry.content?.trim() && (
                    <FeedSpoilerText
                      contentId={firstEntry.postId || firstEntry.id}
                      text={firstEntry.kind === "rating" ? `“${firstEntry.content}”` : firstEntry.content}
                      containsSpoilers={firstEntry.containsSpoilers}
                      className="mt-0.5 line-clamp-2 break-words text-[13px] leading-[1.4] text-slate-700"
                    />
                  )}
                </div>
              </div>
              <button
                type="button"
                data-guest-allowed
                onClick={onExpand}
                aria-label={totalStreamCount > 1 ? `View all ${totalStreamCount} comments` : "View full comment"}
                className="mt-1.5 ml-9 inline-flex items-center gap-1 py-0.5 text-[13px] font-medium text-[#6d4fc2] transition-colors hover:text-[#5839ad] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a979d2]"
              >
                {totalStreamCount > 1 ? `View all ${totalStreamCount} comments` : "Read more"}
                <ChevronDown size={15} strokeWidth={2} className="mt-px" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              {visibleEntries.length > 0 && (
                <div className={pilotUniversal && expanded ? "mb-1.5 space-y-0.5" : undefined}>
                  {visibleEntries.map((entry) => (
                    <EntryRow
                      key={entry.id}
                      entry={entry}
                      canInteract={canInteract}
                      currentUserId={currentUserId}
                      onVote={onVote}
                      votePending={votePending}
                      onReply={onReply}
                      onDelete={onDelete}
                      onReport={onReport}
                      renderReply={renderReply}
                      expanded={expanded}
                    />
                  ))}
                </div>
              )}
              {expanded && onCollapse && (totalStreamCount > 1 || isFirstEntryLong) && (
                <button
                  type="button"
                  data-guest-allowed
                  onClick={onCollapse}
                  className="mb-1.5 ml-9 inline-flex items-center gap-1 py-0.5 text-[13px] font-medium text-[#6d4fc2] transition-colors hover:text-[#5839ad] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a979d2]"
                >
                  Hide comments
                  <ChevronUp size={15} strokeWidth={2} className="mt-px" aria-hidden="true" />
                </button>
              )}
            </>
          )}
          {pilotUniversal && moreChatter && moreChatter.count > 0 && (
            <button
              type="button"
              data-guest-allowed
              data-testid="more-chatter-footer"
              onClick={moreChatter.onOpen}
              className={`flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-[#faf8fc] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a979d2] ${
                visibleEntries.length > 0 ? "mt-1 border-t border-[#e9e5eb]" : ""
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold leading-5 text-[#7950a8]">
                  More Chatter about {moreChatter.title}
                </span>
                <span className="mt-1 flex items-center gap-2 text-[13px] leading-4 text-[#5e5669]">
                  {moreChatter.avatars && moreChatter.avatars.length > 0 && (
                    <span className="flex items-center -space-x-1.5" aria-hidden="true">
                      {moreChatter.avatars.slice(0, 3).map((person, index) => (
                        <span
                          key={`${person.name}-${index}`}
                          className="flex h-5 w-5 items-center justify-center overflow-hidden rounded-full border border-white bg-[#eee7f5] text-[9px] font-semibold text-[#7950a8]"
                        >
                          {person.avatar ? (
                            <img src={person.avatar} alt="" className="h-full w-full object-cover" />
                          ) : (
                            person.name.trim().charAt(0).toUpperCase() || "?"
                          )}
                        </span>
                      ))}
                    </span>
                  )}
                  <span>
                    {moreChatter.count} {moreChatter.count === 1 ? "person" : "people"} talking about this
                  </span>
                </span>
              </span>
              <ChevronRight size={18} strokeWidth={2} className="shrink-0 text-[#8a8292]" aria-hidden="true" />
            </button>
          )}
        </>
      )}
    </section>
  );
}
