import { iconCopied, iconCopy, iconFailed } from "../../airplan/assets/generated/icons.ts";
import { safeExternalURL, sanitizeDownloadFilename } from "./ui-logic.ts";

const iconCache = new Map<string, Element>();
const svgParser = new DOMParser();
const copyTimers = new WeakMap<HTMLButtonElement, number>();

export function createIcon(svgMarkup: string): Element {
  let template = iconCache.get(svgMarkup);
  if (!template) {
    const parsed = svgParser.parseFromString(svgMarkup, "image/svg+xml");
    template = parsed.documentElement;
    iconCache.set(svgMarkup, template);
  }
  return document.importNode(template, true);
}

export function clearElement(container: HTMLElement): void {
  container.replaceChildren();
}

export function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

export interface ButtonOptions {
  className?: string;
  label?: string;
  icon?: string;
  type?: "button" | "submit" | "reset";
  title?: string;
  ariaLabel?: string;
  disabled?: boolean;
  onClick?: (event: MouseEvent) => void;
}

export function createButton(options: ButtonOptions): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = options.type ?? "button";
  if (options.className) {
    button.className = options.className;
  }
  if (options.title) {
    button.title = options.title;
  }
  if (options.ariaLabel) {
    button.setAttribute("aria-label", options.ariaLabel);
  }
  if (options.disabled) {
    button.disabled = true;
  }
  if (options.icon) {
    button.append(createIcon(options.icon));
  }
  if (options.label !== undefined) {
    const span = createEl("span", "btn-label", options.label);
    button.append(span);
  }
  if (options.onClick) {
    button.addEventListener("click", options.onClick);
  }
  return button;
}

export function createCopyButton(
  getText: () => string,
  label = "Copy",
  copiedLabel = "Copied",
  className = "btn btn-ghost btn-sm",
): HTMLButtonElement {
  const button = createEl("button", className);
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.append(createIcon(iconCopy), createIcon(iconCopied), createIcon(iconFailed));
  const labelSpan = createEl("span", "btn-label", label);
  button.append(labelSpan);

  button.addEventListener("click", () => {
    void copyToClipboard(button, labelSpan, getText(), label, copiedLabel);
  });
  return button;
}

async function copyToClipboard(
  button: HTMLButtonElement,
  labelSpan: HTMLElement,
  text: string,
  defaultLabel: string,
  copiedLabel: string,
): Promise<void> {
  const existingTimer = copyTimers.get(button);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
  }
  let ok = false;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = false;
    }
  }
  button.classList.remove("is-copied", "is-failed");
  if (ok) {
    button.classList.add("is-copied");
    labelSpan.textContent = copiedLabel;
  } else {
    button.classList.add("is-failed");
    labelSpan.textContent = "Copy failed";
  }
  const timer = window.setTimeout(() => {
    button.classList.remove("is-copied", "is-failed");
    labelSpan.textContent = defaultLabel;
    copyTimers.delete(button);
  }, 1500);
  copyTimers.set(button, timer);
}

export function createBadge(text: string, variant = "neutral", icon?: string): HTMLSpanElement {
  const badge = createEl("span", `badge badge--${variant}`);
  if (icon) {
    badge.append(createIcon(icon));
  }
  badge.append(createEl("span", undefined, text));
  return badge;
}

export function createAlert(
  kind: "info" | "success" | "warning" | "danger",
  message: string,
  icon?: string,
): HTMLDivElement {
  const box = createEl("div", `alert alert--${kind}`);
  box.setAttribute("role", kind === "danger" ? "alert" : "status");
  if (icon) {
    box.append(createIcon(icon));
  }
  const body = createEl("div", "alert-body", message);
  box.append(body);
  return box;
}

export function createExternalLink(
  rawUrl: string | undefined | null,
  label: string,
  className = "btn btn-ghost btn-sm",
  icon?: string,
): HTMLAnchorElement | null {
  const safe = safeExternalURL(rawUrl);
  if (!safe) {
    return null;
  }
  const anchor = document.createElement("a");
  anchor.href = safe;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.className = className;
  if (icon) {
    anchor.append(createIcon(icon));
  }
  anchor.append(createEl("span", undefined, label));
  return anchor;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const safeName = sanitizeDownloadFilename(filename);
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = safeName;
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
}
