import { StarRatingControl } from "./star-rating-control";

export function StarRater({ value, onChange, label = "Add Rating", size = 36 }: {
  value: number; onChange: (value: number) => void; label?: string; size?: number;
}) {
  return <div>
    <p className="mb-1.5 text-[12px] font-semibold text-gray-400">{label} <span className="font-normal">(optional)</span></p>
    <StarRatingControl value={value} onChange={onChange} size={size} />
  </div>;
}
