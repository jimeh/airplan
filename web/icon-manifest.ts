export interface IconDefinition {
  octicon: string;
  classes?: readonly string[];
  attributes?: Readonly<Record<string, string>>;
}

// Semantic names keep template and browser code independent of upstream names.
// Updating an Octicon mapping remains an explicit, reviewable source change.
export const iconManifest = {
  back: { octicon: "arrow-left" },
  bundle: { octicon: "stack" },
  file: { octicon: "file" },
  pages: { octicon: "list-unordered" },
  directory: { octicon: "file-directory" },
  copy: { octicon: "copy", classes: ["icon-copy"] },
  copied: { octicon: "check", classes: ["icon-check"] },
  failed: { octicon: "x", classes: ["icon-x"] },
  download: { octicon: "download" },
  open: { octicon: "link-external" },
  repository: { octicon: "repo" },
  source: { octicon: "code" },
  rendered: { octicon: "eye" },
  changes: { octicon: "diff" },
  toc: { octicon: "list-unordered" },
  close: { octicon: "x" },
  upload: { octicon: "upload" },
  delete: { octicon: "trash" },
  protect: { octicon: "lock" },
  unprotect: { octicon: "unlock" },
  sync: { octicon: "sync" },
  search: { octicon: "search" },
  terminal: { octicon: "terminal" },
  connect: { octicon: "plug" },
  shield: { octicon: "shield" },
  warning: { octicon: "alert" },
  info: { octicon: "info" },
  plus: { octicon: "plus" },
  signOut: { octicon: "sign-out" },
  key: { octicon: "key" },
  themeResolvedLight: {
    octicon: "sun",
    classes: ["appearance-resolved-icon"],
    attributes: { "data-airplan-resolved-icon": "light" },
  },
  themeResolvedDark: {
    octicon: "moon",
    classes: ["appearance-resolved-icon"],
    attributes: { "data-airplan-resolved-icon": "dark" },
  },
  themeSystem: { octicon: "device-desktop" },
  themeLight: { octicon: "sun" },
  themeDark: { octicon: "moon" },
  select: {
    octicon: "chevron-down",
    classes: ["appearance-select-icon"],
    attributes: { "data-airplan-select-icon": "" },
  },
  diagramOpen: { octicon: "screen-full" },
  diagramClose: { octicon: "x" },
} as const satisfies Record<string, IconDefinition>;

export type IconName = keyof typeof iconManifest;
