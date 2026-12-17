export function RitmeiaSymbol({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <img
      src="/ritmeia-mark.svg?v=2"
      width={40}
      height={40}
      alt="Símbolo Ritmeia"
      className={"block shrink-0 " + className}
    />
  );
}

export function RitmeiaBrand({
  compact = false,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <span className={"inline-flex items-center gap-3 " + className}>
      <RitmeiaSymbol className={compact ? "h-8 w-8 shrink-0" : "h-10 w-10 shrink-0"} />
      <span
        className={
          compact
            ? "text-lg leading-none font-extrabold tracking-[-0.04em]"
            : "text-2xl leading-none font-extrabold tracking-[-0.045em]"
        }
      >
        Ritmeia
      </span>
    </span>
  );
}
