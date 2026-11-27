import React from "react";

interface BrandMarkProps {
  compact?: boolean;
}

export function BrandMark({ compact = false }: BrandMarkProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M16 3L27 7.2V15.4C27 22.1 22.2 27.6 16 29.5C9.8 27.6 5 22.1 5 15.4V7.2L16 3Z"
          className="fill-emerald-soft stroke-emerald-brand"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M11.5 16.2L14.8 19.5L21 12.8"
          className="stroke-emerald-brand"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="text-[17px] font-bold tracking-tight text-ink">
            AnTín
          </span>
        </span>
      )}
    </span>
  );
}
