import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X, Dna, Download, Share2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";
import { shareImageBlob } from "@/lib/share-image-blob";
import { renderDnaShareCard } from "@/lib/render-dna-share-card";
import { useLocation } from "wouter";
import consumedPurpleLogo from "@/assets/consumed_logo_purple_trimmed.png";
import arthurSticker from "@/assets/dna-share/arthur-conan-doyle-sticker.png";
import sarahSticker from "@/assets/dna-share/sarah-bernhardt-sticker.png";
import bubbleDevastating from "@/assets/dna-share/bubble-need-something-equally-devastating.png";
import bubbleHype from "@/assets/dna-share/bubble-someone-explain-the-hype.png";

interface InitialDnaShareProfile {
  label?: string;
  tagline?: string;
  flavor_notes?: string[];
  profile_text?: string;
}

interface DnaShareExperienceProps {
  userId: string;
  onClose: () => void;
  initialProfile?: InitialDnaShareProfile | null;
}

interface ProfileBits {
  title: string;
  description: string;
  superpowers: string[];
  meaning: string;
}

/**
 * The exact post-survey "share your DNA" experience, reusable anywhere.
 * Full-screen overlay with the Instagram-story style card,
 * Save to Photos + Share buttons, and the in-app share sheet fallback.
 */
export function DnaShareExperience({ userId, onClose, initialProfile }: DnaShareExperienceProps) {
  const [, setLocation] = useLocation();
  const cardRef = useRef<HTMLDivElement>(null);
  const initialBits: ProfileBits | null = initialProfile?.label
    ? {
        title: initialProfile.label,
        description: initialProfile.tagline || "",
        superpowers: initialProfile.flavor_notes || [],
        meaning: initialProfile.profile_text || "",
      }
    : null;
  const [profile, setProfile] = useState<ProfileBits | null>(initialBits);
  const [loading, setLoading] = useState(!initialBits);
  const [loadError, setLoadError] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSharing, setIsSharing] = useState(false);

  useEffect(() => {
    if (initialBits) {
      setProfile(initialBits);
      setLoading(false);
      setLoadError(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from("dna_profiles")
          .select("label, tagline, flavor_notes, profile_text")
          .eq("user_id", userId)
          .maybeSingle();
        if (cancelled) return;
        if (error) {
          console.error("Error loading DNA share profile:", error);
          setLoadError(true);
        } else if (data?.label) {
          setProfile({
            title: data.label,
            description: data.tagline || "",
            superpowers: data.flavor_notes || [],
            meaning: data.profile_text || "",
          });
        }
      } catch (error) {
        if (cancelled) return;
        console.error("Error loading DNA share profile:", error);
        setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [userId, initialProfile?.label, initialProfile?.tagline, initialProfile?.profile_text]);

  useEffect(() => {
    const scrollY = window.scrollY;
    const previous = {
      overflow: document.body.style.overflow,
      position: document.body.style.position,
      top: document.body.style.top,
      width: document.body.style.width,
    };
    document.body.style.overflow = "hidden";
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.width = "100%";
    return () => {
      document.body.style.overflow = previous.overflow;
      document.body.style.position = previous.position;
      document.body.style.top = previous.top;
      document.body.style.width = previous.width;
      window.scrollTo(0, scrollY);
    };
  }, []);

  const handleDownload = async () => {
    if (!profile) return;
    setIsDownloading(true);
    try {
      const blob = await renderDnaShareCard(profile);
      if (!blob) throw new Error("Could not generate DNA share image");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.download = "my-entertainment-dna.png";
      link.href = url;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (error) {
      console.error("Error downloading image:", error);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleShare = async () => {
    if (isSharing || !profile) return;
    setIsSharing(true);
    try {
      const blob = await renderDnaShareCard(profile);
      if (!blob) throw new Error("Could not generate DNA share image");
      await shareImageBlob(blob, {
        fileName: "my-entertainment-dna.png",
        title: `I'm ${profile.title} — what's your Entertainment DNA? (via Consumed)`,
      });
    } catch (error) {
      console.error("Error sharing DNA image:", error);
    } finally {
      setIsSharing(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100000] overflow-y-auto overscroll-contain bg-black/45 px-3 backdrop-blur-md" onClick={onClose}>
      <div
        className="mx-auto my-4 w-full max-w-sm pb-4 sm:my-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <p className="text-white font-semibold text-[15px]">Share your DNA</p>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"
            aria-label="Close"
          >
            <X size={14} className="text-white" />
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="animate-spin text-white/80" size={24} />
          </div>
        ) : !profile ? (
          <div className="py-3 text-center">
            <p className="text-white font-semibold">
              {loadError ? "We couldn’t load your Entertainment DNA." : "Finish your Entertainment DNA before sharing it."}
            </p>
            <p className="mt-1.5 text-sm text-white/65">
              {loadError ? "Close this sheet and try again." : "Complete setup to unlock your archetype and share card."}
            </p>
            {!loadError && (
              <Button
                onClick={() => {
                  onClose();
                  setLocation("/onboarding?resume=dna");
                }}
                className="mt-5 w-full rounded-full bg-white text-purple-900 hover:bg-white/90"
              >
                Continue setup
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="mx-auto mb-5 flex justify-center">
            <div
              ref={cardRef}
              className="w-[320px] max-w-full shrink-0 bg-[#fcfaf2] rounded-3xl border-2 border-[#1d1135] shadow-[4px_5px_0_#1d1135] overflow-hidden"
            >
              <div className="px-4 pt-4 pb-0 flex flex-col">
                <div className="text-center mb-2">
                  <img src={consumedPurpleLogo} alt="Consumed" className="mx-auto mb-2.5 h-auto w-[104px]" />
                  <div className="w-11 h-11 rounded-full bg-[#eae3fc] border-2 border-[#1d1135] shadow-[2px_2px_0_#1d1135] flex items-center justify-center mx-auto mb-1.5">
                    <Dna className="text-[#6f58c9]" size={20} />
                  </div>
                </div>

                <div className="text-center mb-2.5">
                  <p className="mb-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#6f58c9]">
                    Your Entertainment DNA
                  </p>
                  <h2
                    className="pb-0.5 text-[22px] font-extrabold leading-[1.15] tracking-[-0.025em] text-[#19112b]"
                    style={{ fontFamily: "Poppins, sans-serif" }}
                  >
                    {profile.title}
                  </h2>
                </div>

                {profile.superpowers.length > 0 && (
                  <div className="mb-3 flex flex-wrap justify-center gap-1.5">
                    {profile.superpowers.slice(0, 3).map((power, index) => (
                      <span
                        key={index}
                        className="rounded-full border-[1.5px] border-[#1d1135] bg-[#eae3fc] px-2.5 py-0.5 text-[11px] font-semibold leading-tight text-[#19112b]"
                      >
                        {power}
                      </span>
                    ))}
                  </div>
                )}

                {profile.meaning && (
                  <div className="bg-white rounded-2xl border-[1.5px] border-[#1d1135] shadow-[2px_3px_0_#1d1135] p-3.5">
                    <h3 className="text-[13px] font-bold text-[#19112b] mb-1">Your Entertainment DNA Profile</h3>
                    <p className="text-[#374151] text-[11.5px] leading-relaxed">{profile.meaning}</p>
                  </div>
                )}

                {/* Vintage character cutouts + speech bubbles framing @consumedapp */}
                <div className="relative mt-3 -mx-4 h-[148px] select-none pointer-events-none">
                  <img
                    src={bubbleDevastating}
                    alt=""
                    aria-hidden="true"
                    className="absolute left-2 top-0 w-[112px] h-auto z-10"
                  />
                  <img
                    src={arthurSticker}
                    alt=""
                    aria-hidden="true"
                    className="absolute -left-1 -bottom-1 w-[112px] h-auto"
                  />
                  <img
                    src={bubbleHype}
                    alt=""
                    aria-hidden="true"
                    className="absolute right-2 top-[2px] w-[106px] h-auto z-10"
                  />
                  <img
                    src={sarahSticker}
                    alt=""
                    aria-hidden="true"
                    className="absolute -right-1 -bottom-1 w-[112px] h-auto"
                  />
                  <p className="absolute inset-x-0 bottom-3 text-center text-[#6f58c9] text-[11px] font-bold z-10">
                    @consumedapp
                  </p>
                </div>
              </div>
            </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-3 px-1">
              <Button
                onClick={handleDownload}
                disabled={isDownloading}
                className="w-full h-auto rounded-full border-2 border-[#1d1135] bg-[#fcfaf2] px-6 py-3 text-[15px] font-bold text-[#1d1135] shadow-[2px_4px_0_#1d1135] hover:bg-[#f3effa] active:translate-x-[2px] active:translate-y-[3px] active:shadow-none flex items-center justify-center gap-2 transition-all"
                data-testid="download-dna-button"
              >
                <Download size={18} strokeWidth={2.3} />
                {isDownloading ? "Saving..." : "Save to Photos"}
              </Button>

              <Button
                onClick={handleShare}
                disabled={isSharing}
                className="w-full h-auto rounded-full border-2 border-[#1d1135] bg-[#f3effa] px-6 py-3 text-[15px] font-bold text-[#1d1135] shadow-[2px_4px_0_#1d1135] hover:bg-[#eae3fc] active:translate-x-[2px] active:translate-y-[3px] active:shadow-none flex items-center justify-center gap-2 transition-all"
                data-testid="share-dna-button"
              >
                <Share2 size={18} strokeWidth={2.3} />
                {isSharing ? "Preparing..." : "Share with a Friend"}
              </Button>
            </div>

          </>
        )}
      </div>
    </div>,
    document.body
  );
}
