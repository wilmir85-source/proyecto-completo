export const ResinTag = ({ resina, compact = false }) => {
  if (!resina) return null;
  const castable = resina === "castable";
  return (
    <div data-testid={`resin-tag-${resina}`} role="note"
      className={`rounded-xl border-2 font-bold tracking-wide text-center ${compact ? "text-xs px-2.5 py-1.5" : "text-base px-4 py-3"} ${castable
        ? "border-red-500 bg-red-500/15 text-red-300"
        : "border-blue-500 bg-blue-500/15 text-blue-300"}`}>
      {castable ? "🟥 RESINA CASTABLE (para fundición)" : "🟦 RESINA STANDARD (para molde/cera)"}
    </div>
  );
};
