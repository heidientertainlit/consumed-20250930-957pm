import { Star } from "lucide-react";
import { formatRating, starFillPercent } from "@/lib/rating";

export function RatingStar({ value, star, size = 16 }: { value: number; star: number; size?: number }) {
  return (
    <span className="relative inline-block shrink-0 align-middle" style={{ width: size, height: size, maxWidth: "100%" }} aria-hidden="true">
      <Star size={size} className="absolute inset-0 h-full w-full text-gray-300" />
      <Star size={size} className="absolute inset-0 h-full w-full fill-yellow-400 text-yellow-400"
        style={{ clipPath: `inset(0 ${100 - starFillPercent(value, star)}% 0 0)` }} />
    </span>
  );
}

export function RatingStars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5" role="img" aria-label={`${formatRating(value)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map(star => <RatingStar key={star} value={value} star={star} size={size} />)}
    </span>
  );
}
