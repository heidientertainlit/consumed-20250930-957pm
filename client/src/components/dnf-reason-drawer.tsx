import { useState } from "react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Check, Clock, HeartCrack, Pencil, SlidersHorizontal, TrendingDown, createLucideIcon } from "lucide-react";

interface DnfReasonDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (reason: string, otherReason?: string) => void;
  mediaTitle?: string;
}

// Drawn to match the lucide line style; the library has no equivalents.
const SleepingMoon = createLucideIcon("SleepingMoon", [
  ["path", { d: "M10 4a8 8 0 1 0 10 10 6.5 6.5 0 0 1-10-10Z", key: "moon" }],
  ["path", { d: "M13 7h3l-3 4h3", key: "z-small" }],
  ["path", { d: "M17.5 2H22l-4.500 5H22", key: "z-large" }],
]);
const Knot = createLucideIcon("Knot", [
  ["path", { d: "M12 14C9 11 8 9.500 8 7.500a4 4 0 0 1 8 0c0 2-1 3.500-4 6.500-3 3-5 4.500-7 4.500a3 3 0 0 1 0-6c4 0 10 6 14 6a3 3 0 0 0 0-6c-2 0-4 1.500-7 4.500", key: "knot" }],
]);

const DNF_REASONS = [
  { id: "got_bored", label: "Got bored", icon: SleepingMoon },
  { id: "didnt_love_it", label: "Didn't love it", icon: HeartCrack },
  { id: "too_long", label: "Too long", icon: Clock },
  { id: "confusing", label: "Too confusing", icon: Knot },
  { id: "lost_interest", label: "Lost interest", icon: TrendingDown },
  { id: "not_my_taste", label: "Not my taste", icon: SlidersHorizontal },
  { id: "other", label: "Other", icon: Pencil },
];

export function DnfReasonDrawer({ isOpen, onClose, onSubmit, mediaTitle }: DnfReasonDrawerProps) {
  const [selectedReason, setSelectedReason] = useState<string | null>(null);
  const [otherText, setOtherText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!selectedReason) return;
    
    setIsSubmitting(true);
    try {
      await onSubmit(selectedReason, selectedReason === "other" ? otherText : undefined);
      setSelectedReason(null);
      setOtherText("");
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkip = () => {
    onSubmit("skipped");
    setSelectedReason(null);
    setOtherText("");
    onClose();
  };

  return (
    <Drawer layered open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent className="bg-white rounded-t-2xl">
        <DrawerHeader className="text-center pb-2 border-b border-gray-100">
          <DrawerTitle className="text-lg font-semibold text-gray-900">
            Why didn't you finish?
          </DrawerTitle>
          {mediaTitle && (
            <p className="text-sm text-gray-500 mt-1 truncate px-4">{mediaTitle}</p>
          )}
        </DrawerHeader>
        
        <div className="px-4 py-4 max-h-[60vh] overflow-y-auto space-y-2">
          {DNF_REASONS.map((reason) => (
            <button
              key={reason.id}
              onClick={() => setSelectedReason(reason.id)}
              className={`w-full p-4 text-left rounded-lg flex items-center gap-3 transition-colors ${
                selectedReason === reason.id 
                  ? "bg-purple-50 border-2 border-purple-400" 
                  : "hover:bg-gray-50 border-2 border-transparent"
              }`}
              data-testid={`dnf-reason-${reason.id}`}
            >
              <reason.icon size={22} strokeWidth={1.75} className="shrink-0 text-purple-700" aria-hidden="true" />
              <span className="flex-1 font-medium text-gray-900">{reason.label}</span>
              {selectedReason === reason.id && (
                <Check size={20} className="text-purple-600" />
              )}
            </button>
          ))}
          
          {selectedReason === "other" && (
            <div className="mt-3 px-2">
              <Textarea
                placeholder="Tell us more (optional)..."
                value={otherText}
                onChange={(e) => setOtherText(e.target.value)}
                className="min-h-[80px] resize-none bg-white text-gray-900 border-gray-300 placeholder:text-gray-400"
                data-testid="dnf-other-reason-input"
              />
            </div>
          )}
        </div>

        <div className="p-4 border-t border-gray-100 space-y-2">
          <Button
            onClick={handleSubmit}
            disabled={!selectedReason || isSubmitting}
            className="w-full bg-purple-600 hover:bg-purple-700 text-white"
            data-testid="dnf-submit-button"
          >
            {isSubmitting ? "Saving..." : "Done"}
          </Button>
          <Button
            onClick={handleSkip}
            variant="ghost"
            className="w-full text-gray-500"
            data-testid="dnf-skip-button"
          >
            Skip
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
