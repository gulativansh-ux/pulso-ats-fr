import type { RatingColorVariant } from "./candidateDetailApi";

export const RATING_STAR_COLORS = {
  light: "#ffeab2",
  dark: "#ffb800",
  default: "#fbbf24",
} as const;

export function getRatingStarColor(
  colorVariant?: RatingColorVariant,
): string {
  if (colorVariant === "light") return RATING_STAR_COLORS.light;
  if (colorVariant === "dark") return RATING_STAR_COLORS.dark;
  return RATING_STAR_COLORS.default;
}
