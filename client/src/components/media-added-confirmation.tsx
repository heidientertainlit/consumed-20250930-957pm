import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useLocation } from "wouter";
import {
  dismissMediaAdded,
  getMediaAddedNotice,
  getServerMediaAddedNotice,
  subscribeMediaAdded,
  type MediaAddedNotice,
} from "@/lib/media-added-confirmation";
import "./media-added-confirmation.css";
import { playMediaAddedImpact } from "@/lib/media-added-haptics";
import {
  compareWithFriends, loadFriendRatings, pickSaveMomentLine, saveMomentKind, type FriendMoment,
} from "@/lib/save-moment";
import { supabase } from "@/lib/supabase";
import { BookArtworkImage, isBookArtworkType } from "./book-artwork-image";
import { SaveMomentFace } from "./save-moment-face";

export const MEDIA_ADDED_IMPACT_MS = 190;
export const MEDIA_ADDED_DURATION_MS = 3400;
/** A slow friend lookup never holds up the card for longer than this. */
const FRIEND_WAIT_MS = 1200;

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
const getReducedMotion = () => window.matchMedia(reducedMotionQuery).matches;
const getServerReducedMotion = () => true;
function subscribeReducedMotion(listener: () => void) {
  const query = window.matchMedia(reducedMotionQuery);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

interface Moment { id: number; line: string; friend: FriendMoment | null }

async function findFriendMoment(notice: MediaAddedNotice): Promise<FriendMoment | null> {
  const { media, rating } = notice;
  if (!rating || !media?.externalId || !media.externalSource) return null;
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user?.id;
  if (!userId) return null;
  return compareWithFriends(rating, await loadFriendRatings(supabase, userId, media));
}

function Cover({ notice, className }: { notice: MediaAddedNotice; className: string }) {
  const media = notice.media;
  const [failed, setFailed] = useState(false);
  if (media && isBookArtworkType(media.type)) {
    return <BookArtworkImage src={media.image} coverTitle={notice.title} fallbackWhenMissing alt="" className={className} />;
  }
  if (!media?.image || failed) return null;
  return <img src={media.image} alt="" className={className} onError={() => setFailed(true)} />;
}

function Stars({ value }: { value: number }) {
  return (
    <span className="consumed-moment-stars" role="img" aria-label={`${value} out of 5 stars`}>
      ★★★★★<span style={{ width: `${(value / 5) * 100}%` }}>★★★★★</span>
    </span>
  );
}

export function MediaAddedConfirmation() {
  const notice = useSyncExternalStore(
    subscribeMediaAdded,
    getMediaAddedNotice,
    getServerMediaAddedNotice,
  );
  // The animation library snapshots this preference at mount; this global
  // component must also respond when the OS setting changes while it is open.
  const reduceMotion = useSyncExternalStore(
    subscribeReducedMotion, getReducedMotion, getServerReducedMotion,
  );
  const [moment, setMoment] = useState<Moment | null>(null);
  const [, navigate] = useLocation();

  useEffect(() => {
    if (!notice) return;
    let settled = false;
    const show = (friend: FriendMoment | null) => {
      if (settled) return;
      settled = true;
      const line = friend ? friend.line
        : notice.count > 1 ? `${notice.count} items added.`
        : pickSaveMomentLine(saveMomentKind(notice.listName, notice.rating));
      setMoment({ id: notice.id, line, friend });
    };
    if (!notice.rating || notice.count > 1) {
      show(null);
      return;
    }
    const wait = window.setTimeout(() => show(null), FRIEND_WAIT_MS);
    findFriendMoment(notice).then(show, () => show(null));
    return () => { settled = true; window.clearTimeout(wait); };
  }, [notice?.id]);

  const current = notice && moment?.id === notice.id ? moment : null;
  const friend = current?.friend ?? null;

  useEffect(() => {
    // A friend card has a button, so it stays until the person closes it.
    if (!current || friend) return;
    const timer = window.setTimeout(() => dismissMediaAdded(current.id), MEDIA_ADDED_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [current?.id, friend]);

  useEffect(() => {
    if (!notice) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") dismissMediaAdded(notice.id); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [notice?.id]);

  useEffect(() => {
    if (!notice || reduceMotion) return;
    const timer = window.setTimeout(() => {
      if (!getReducedMotion() && getMediaAddedNotice()?.id === notice.id) void playMediaAddedImpact();
    }, MEDIA_ADDED_IMPACT_MS);
    return () => window.clearTimeout(timer);
  }, [notice?.id, reduceMotion]);

  if (typeof document === "undefined") return null;

  const destination = notice?.listName || "your media";
  const saved = notice
    ? notice.listName === "Posted" ? "Posted"
    : notice.count > 1 ? `${notice.count} items added to ${destination}` : `Added to ${destination}`
    : "";

  return createPortal(
    <div className="consumed-added-layer">
      <span className="sr-only" aria-live="polite" aria-atomic="true" role="status">
        {notice ? `${saved}${notice.title ? `: ${notice.title}` : ""}${current ? `. ${current.line}` : ""}` : ""}
      </span>
      <AnimatePresence initial={false}>
        {notice && current && (
          <motion.div
            key={notice.id}
            data-testid="media-added-confirmation"
            className="consumed-moment"
            initial={reduceMotion ? { opacity: 1 } : { y: "100%" }}
            animate={reduceMotion ? { opacity: 1 } : { y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { y: "100%" }}
            transition={{ duration: reduceMotion ? 0 : 0.34, ease: [0.2, 0.8, 0.25, 1] }}
            drag={reduceMotion ? false : "y"}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_event, info) => { if (info.offset.y > 50) dismissMediaAdded(notice.id); }}
          >
            <div className="consumed-moment-handle" aria-hidden="true" />
            <button type="button" className="consumed-moment-close" aria-label="Close"
              onClick={() => dismissMediaAdded(notice.id)}>
              <X size={16} aria-hidden="true" />
            </button>
            {friend ? (
              <>
                <div className="consumed-moment-friend">
                  <Cover notice={notice} className="consumed-moment-poster" />
                  <div className="consumed-moment-friend-copy">
                    <SaveMomentFace size={48} />
                    <p className="consumed-moment-line">{current.line}</p>
                    <p className="consumed-moment-row"><span>You</span><Stars value={notice.rating!} /></p>
                    <p className="consumed-moment-row"><span>{friend.friend.name}</span><Stars value={friend.friend.rating} /></p>
                  </div>
                </div>
                <button type="button" className="consumed-moment-action"
                  onClick={() => { dismissMediaAdded(notice.id); navigate(`/post/${friend.friend.postId}`); }}>
                  Start a conversation
                </button>
              </>
            ) : (
              <div className="consumed-moment-comment">
                <SaveMomentFace />
                <div className="consumed-moment-bubble">
                  <svg className="consumed-moment-tail" viewBox="0 0 26 36" aria-hidden="true">
                    <path d="M26 0C22 10 12 17 0 19c11 2 21 7 26 17z" />
                  </svg>
                  <p className="consumed-moment-line">{current.line}</p>
                  <div className="consumed-moment-media">
                    {notice.count === 1 && <Cover notice={notice} className="consumed-moment-thumb" />}
                    <p>
                      {notice.title && <strong>{notice.title}</strong>}
                      {notice.rating && notice.count === 1
                        ? <>You gave it<Stars value={notice.rating} /></>
                        : saved}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
