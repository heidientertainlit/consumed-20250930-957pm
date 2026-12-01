import {
  ChevronRight,
  Flag,
  MoreHorizontal,
  Forward,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface RatingCardHeaderControlsProps {
  onReport?: () => void;
  onDelete?: () => void;
}

export default function RatingCardHeaderControls({
  onReport,
  onDelete,
}: RatingCardHeaderControlsProps) {
  const hasModerationActions = Boolean(onReport || onDelete);
  if (!hasModerationActions) return null;

  return (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Review options"
              onClick={(event) => event.stopPropagation()}
              className="-my-1 flex h-6 w-6 shrink-0 items-center justify-center text-gray-400 transition-colors hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
            >
              <MoreHorizontal size={16} aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            sideOffset={5}
            onClick={(event) => event.stopPropagation()}
            className="min-w-40 border-[#e8e1eb] bg-white text-[#362c3c]"
          >
            {onReport && (
              <DropdownMenuItem
                aria-label="Report review"
                onSelect={() => onReport()}
                className="min-h-11 cursor-pointer focus:bg-[#f5eff9] focus:text-[#56217d]"
              >
                <Flag size={16} aria-hidden="true" />
                <span>Report</span>
              </DropdownMenuItem>
            )}
            {onDelete && (
              <DropdownMenuItem
                aria-label="Delete post"
                onSelect={() => onDelete()}
                className="min-h-11 cursor-pointer text-[#a33d50] focus:bg-[#fff1f2] focus:text-[#942d42]"
              >
                <Trash2 size={16} aria-hidden="true" />
                <span>Delete</span>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
  );
}

export function RatingCardFooterControls({ onShare, onNext }: {
  onShare: () => void;
  onNext?: () => void;
}) {
  return (
      <div className="ml-auto flex shrink-0 items-center" data-testid="rating-card-footer-controls">
        <button
          type="button"
          aria-label="Share review"
          onClick={(event) => {
            event.stopPropagation();
            onShare();
          }}
          className="flex h-11 w-9 shrink-0 items-center justify-center text-[#89909D] transition-colors hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 min-[360px]:w-10"
        >
          <Forward size={17} strokeWidth={1.75} aria-hidden="true" />
        </button>
        {onNext && (
          <button
            type="button"
            aria-label="Show another review"
            data-guest-allowed
            onClick={(event) => {
              event.stopPropagation();
              onNext();
            }}
            className="flex h-11 w-9 shrink-0 items-center justify-center text-[#89909D] transition-colors hover:text-violet-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 min-[360px]:w-10"
          >
            <ChevronRight size={19} strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}
      </div>
  );
}
