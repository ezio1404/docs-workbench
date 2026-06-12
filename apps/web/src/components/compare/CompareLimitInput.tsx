import { useRef } from "react";

import { Input } from "@/components/ui/input";
import { normalizeCompareLimit } from "@/lib/workbench";

// Buffers partial input so empty or mid-edit values do not immediately clamp
// and slice the current comparison selection.
export function CompareLimitInput({
  className,
  value,
  onCommit,
}: {
  className?: string;
  value: number;
  onCommit: (next: number) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const commit = () => {
    const raw = inputRef.current?.value ?? String(value);
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed)) {
      const normalized = normalizeCompareLimit(parsed);
      if (normalized !== value) {
        onCommit(normalized);
      }
      if (inputRef.current) {
        inputRef.current.value = String(normalized);
      }
      return;
    }
    if (inputRef.current) {
      inputRef.current.value = String(value);
    }
  };

  return (
    <Input
      key={value}
      ref={inputRef}
      className={className}
      min={2}
      max={12}
      type="number"
      defaultValue={String(value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
          (event.currentTarget as HTMLInputElement).blur();
        }
      }}
    />
  );
}
