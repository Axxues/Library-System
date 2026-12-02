import { Badge } from "./badge.jsx";
import { splitGenres } from "../../lib/genres.js";
import { cn } from "../../lib/cn.js";

export function GenreBadges({ genre, className, badgeClassName, fallback = "General" }) {
  const genres = splitGenres(genre);
  const list = genres.length ? genres : fallback ? [fallback] : [];
  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)}>
      {list.map((g) => (
        <Badge key={g} variant="neutral" className={badgeClassName}>
          {g}
        </Badge>
      ))}
    </div>
  );
}
