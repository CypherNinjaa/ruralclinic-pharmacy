import { Card, CardContent } from "../ui/card.jsx";

export function LoadingSkeleton({ rows = 3 }) {
  return (
    <Card>
      <CardContent className="space-y-3 py-5">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-4 animate-pulse rounded bg-muted"
            style={{ width: i === 0 ? "42%" : i === rows - 1 ? "68%" : "100%" }}
          />
        ))}
      </CardContent>
    </Card>
  );
}
