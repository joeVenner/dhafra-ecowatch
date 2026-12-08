import { ICON_PATHS } from "@/lib/ui/icon-paths";
import type { MarkerStyle } from "@/lib/public/marker";

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Builds one round map marker with DOM APIs (never HTML strings): colour plus a text or icon
 * mark, so status and priority never depend on colour alone. `isSelected` adds a ring.
 */
export function markerElement(style: MarkerStyle, size: number, isSelected = false): HTMLDivElement {
  const element = document.createElement("div");
  // Property by property through the CSSOM: a malformed colour is dropped, never parsed as CSS.
  Object.assign(element.style, {
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    font: `700 ${Math.round(size * 0.5)}px/1 system-ui`,
    background: style.background,
    color: style.foreground,
    border: `2px solid ${isSelected ? "#1d4ed8" : "#1c1917"}`,
    boxShadow: `${isSelected ? "0 0 0 4px rgba(29,78,216,.35)," : ""}0 2px 6px rgba(60,40,10,.35)`,
  } satisfies Partial<CSSStyleDeclaration>);
  if ("text" in style.mark) {
    element.textContent = style.mark.text;
    return element;
  }
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(Math.round(size * 0.6)));
  svg.setAttribute("height", String(Math.round(size * 0.6)));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.5");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", ICON_PATHS[style.mark.icon]);
  svg.append(path);
  element.append(svg);
  return element;
}
