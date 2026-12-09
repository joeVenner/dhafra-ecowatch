"use client";

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Icon } from "@/components/nav/icons";

/** Widest the note gets, and its distance from the screen edges and the button. */
const TIP_MAX_WIDTH = 256;
const EDGE_GAP = 8;
const BUTTON_GAP = 6;

/**
 * A small (i) button with a short note. The note opens on mouse hover, keyboard focus or tap
 * (phones have no hover), and closes on a second tap, a tap anywhere else, moving away, or
 * Escape. Screen readers get the note as the button's description without opening it.
 * The visible note is fixed-positioned and clamped to the screen, so it never causes sideways
 * scrolling (code review 2026-12-09).
 */
export function InfoTip({ label, text }: { readonly label: string; readonly text: string }) {
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();
  const isOpen = !isDismissed && (isPinned || isHovered || isFocused);

  const close = useCallback(() => {
    setIsPinned(false);
    setIsHovered(false);
    setIsDismissed(true);
  }, []);

  const place = useCallback(() => {
    const button = buttonRef.current;
    if (!button) {
      return;
    }
    const rect = button.getBoundingClientRect();
    const viewport = document.documentElement.clientWidth;
    const width = Math.min(TIP_MAX_WIDTH, viewport - 2 * EDGE_GAP);
    const centred = rect.left + rect.width / 2 - width / 2;
    const left = Math.min(Math.max(EDGE_GAP, centred), viewport - width - EDGE_GAP);
    setPosition({ top: rect.bottom + BUTTON_GAP, left, width });
  }, []);

  // While open: follow scrolling and resizing, close on a tap outside or on Escape from anywhere.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    place();
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !wrapperRef.current?.contains(event.target)) {
        close();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
      }
    };
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, place, close]);

  return (
    <span
      ref={wrapperRef}
      className="relative inline-flex align-middle"
      // Mouse only: a tap also fires a "hover" that would otherwise keep the note open.
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") {
          setIsHovered(true);
          setIsDismissed(false);
        }
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") {
          setIsHovered(false);
        }
      }}
    >
      {/* A 44 px target around a small circle; the negative margin keeps the line height. */}
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-describedby={descriptionId}
        onClick={() => {
          setIsPinned((value) => !(value && !isDismissed));
          setIsDismissed(false);
        }}
        onFocus={(event) => {
          // Only keyboard focus opens it; a tap is handled by the click.
          if (event.currentTarget.matches(":focus-visible")) {
            setIsFocused(true);
            setIsDismissed(false);
          }
        }}
        onBlur={() => {
          setIsFocused(false);
          setIsPinned(false);
        }}
        className="relative -m-2.5 inline-flex h-11 w-11 items-center justify-center rounded-full text-muted outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-focus"
      >
        <Icon name="info" className="h-[18px] w-[18px]" />
      </button>
      {/* Always present for screen readers; the visible copy below appears only when open. */}
      <span id={descriptionId} className="sr-only">
        {text}
      </span>
      {isOpen && position && (
        <span
          role="tooltip"
          style={position}
          className="fixed z-20 rounded-xl bg-ink px-3 py-2 text-start text-sm font-normal leading-snug text-sand shadow-lg"
        >
          {text}
        </span>
      )}
    </span>
  );
}
