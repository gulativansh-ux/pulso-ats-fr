import { Star } from "lucide-react";
import type { RatingColorVariant } from "./candidateDetailApi";
import { cn } from "../ui/cn";
import { getRatingStarColor } from "./ratingStars";

const EMPTY_STAR_CLASS = "rating-star-empty";

type RatingStarsDisplayProps = {
  value: number;
  max?: number;
  slots?: number;
  sizeClass?: string;
  emptyClassName?: string;
  colorVariant?: RatingColorVariant;
  solid?: boolean;
};

export function RatingStarsDisplay({
  value,
  max = 5,
  slots = 5,
  sizeClass = "h-4 w-4",
  emptyClassName,
  colorVariant,
  solid = false,
}: RatingStarsDisplayProps) {
  const normalizedMax = max > 0 ? max : 5;
  const normalizedValue = Math.max(
    0,
    Math.min(normalizedMax, Number.isFinite(value) ? value : 0),
  );
  const filledUnits = (normalizedValue / normalizedMax) * slots;
  const starColor = getRatingStarColor(colorVariant);
  const emptyStarClass = cn(EMPTY_STAR_CLASS, emptyClassName);

  return (
    <>
      {Array.from({ length: slots }, (_, index) => {
        const fill = Math.min(1, Math.max(0, filledUnits - index));
        return (
          <span key={index} className={cn("relative shrink-0", sizeClass)}>
            <Star
              className={cn("absolute inset-0", sizeClass, emptyStarClass)}
              fill={solid ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth={solid ? 0 : 1.25}
            />
            <span
              className="absolute inset-y-0 left-0 overflow-hidden"
              style={{ width: `${fill * 100}%` }}
            >
              <Star
                className={sizeClass}
                fill={starColor}
                color={starColor}
                stroke={starColor}
                strokeWidth={solid ? 0 : 1.25}
                style={{ fill: starColor, color: starColor }}
              />
            </span>
          </span>
        );
      })}
    </>
  );
}
