"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/nav/icons";

/**
 * A small (i) button that shows a short note on hover, keyboard focus or tap (phones have no
 * hover). The note is always the button's accessible description, so screen readers read it
 * without opening it. Escape closes it.
 */
export function InfoTip({ label, text, align = "start" }: { readonly label: string; readonly text: string; readonly align?: "start" | "end" }) {
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const tipId = useId();
  const isOpen = !isDismissed && (isPinned || isHovered || isFocused);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape" && isOpen) {
      event.stopPropagation();
      setIsPinned(false);
      setIsDismissed(true);
    }
  };

  return (
    <span
      className="relative inline-flex align-middle"
      onMouseEnter={() => {
        setIsHovered(true);
        setIsDismissed(false);
      }}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* 44 px target around a small visible circle. */}
      <button
        type="button"
        aria-label={label}
        aria-describedby={tipId}
        aria-expanded={isOpen}
        onClick={() => {
          setIsPinned((value) => !value);
          setIsDismissed(false);
        }}
        onFocus={() => {
          setIsFocused(true);
          setIsDismissed(false);
        }}
        onBlur={() => {
          setIsFocused(false);
          setIsPinned(false);
        }}
        onKeyDown={handleKeyDown}
        className="-m-2.5 inline-flex h-11 w-11 items-center justify-center rounded-full text-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-focus"
      >
        <Icon name="info" className="h-[18px] w-[18px]" />
      </button>
      <span
        id={tipId}
        role="tooltip"
        className={`absolute top-full z-30 mt-1.5 w-64 max-w-[75vw] rounded-xl bg-ink px-3 py-2 text-start text-sm font-normal leading-snug text-sand shadow-lg ${
          align === "end" ? "end-0" : "start-0"
        } ${isOpen ? "visible opacity-100" : "invisible opacity-0"} transition-opacity`}
      >
        {text}
      </span>
    </span>
  );
}
