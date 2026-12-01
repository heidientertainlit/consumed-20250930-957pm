import { StarRatingControl } from "./star-rating-control";

export function InlineFeedStarRater({ onRate, disabled = false, value = 0 }: {
  onRate: (rating: number) => void; disabled?: boolean; value?: number;
}) {
  return <div className="mx-3 mb-3 rounded-xl bg-violet-50 px-3 py-3" onClick={event => event.stopPropagation()}>
    <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-violet-600">Your Turn</p>
    <StarRatingControl value={value} onChange={onRate} disabled={disabled} size={28} allowClear={false} label="Choose your star rating" />
  </div>;
}
