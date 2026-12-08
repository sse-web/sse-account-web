export type SvgPageTarget = "scopes" | "badges" | "roles" | "apps" | "oauth";

export const SVG_PAGE_TARGETS: Array<{
  value: SvgPageTarget;
  label: string;
  description: string;
}> = [
  {
    value: "scopes",
    label: "Scope Studio & Scopes",
    description: "Hide from OAuth scope icon pickers and scope pages.",
  },
  {
    value: "badges",
    label: "Badges Studio & Profiles",
    description: "Hide from achievement badge pickers and badge cards.",
  },
  {
    value: "roles",
    label: "Roles Studio",
    description: "Hide from role icon selectors.",
  },
  {
    value: "apps",
    label: "Apps Studio & Launcher",
    description: "Hide from Studio Apps and the App Launcher.",
  },
  {
    value: "oauth",
    label: "OAuth Consent Screen",
    description: "Hide from OAuth consent screen selectors.",
  },
];

export interface SvgAssetDefinition {
  id: string;
  slug: string;
  name: string;
  svg: string;
  tags: string[];
  excludedPages: SvgPageTarget[];
  createdAt: string | null;
  updatedAt: string | null;
}
