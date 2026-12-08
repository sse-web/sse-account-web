"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Image as ImageIcon,
  Loader2,
  Lock,
  Save,
} from "lucide-react";
import { BadgeArtwork } from "@/components/BadgeArtwork";
import { SvgPickerCombobox } from "@/components/studio/SvgPickerCombobox";
import { ColorPickerField } from "@/components/ColorPickerField";
import type { BadgeCategory, BadgeRarity } from "@/lib/badges";

interface BadgeRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  howToEarn: string;
  icon: string;
  imageUrl: string | null;
  color: string;
  rarity: BadgeRarity;
  category: BadgeCategory;
  isAuto: boolean;
  isSystem: boolean;
  isLegacy: boolean;
}

const BADGE_SWATCHES = [
  "#10b981",
  "#06b6d4",
  "#3b82f6",
  "#6366f1",
  "#a855f7",
  "#ec4899",
  "#f43f5e",
  "#f59e0b",
  "#84cc16",
  "#f97316",
];

export function BadgeForm({ editSlug }: { editSlug?: string }) {
  const router = useRouter();
  const isEdit = Boolean(editSlug);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [iconOptions, setIconOptions] = useState<string[]>([
    "award",
    "shield-check",
    "crown",
    "sparkles",
    "code",
    "trophy",
    "flame",
    "star",
  ]);
  const [isSystem, setIsSystem] = useState(false);

  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [howToEarn, setHowToEarn] = useState("");
  const [icon, setIcon] = useState("award");
  const [imageUrl, setImageUrl] = useState("");
  const [color, setColor] = useState("#6366f1");
  const [rarity, setRarity] = useState<BadgeRarity>("rare");
  const [category, setCategory] = useState<BadgeCategory>("achievement");
  const [isLegacy, setIsLegacy] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    fetch("/api/admin/badges", { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.iconOptions) && d.iconOptions.length > 0) {
          setIconOptions(d.iconOptions);
        }
        if (editSlug) {
          const list = (d?.badges || []) as BadgeRow[];
          const found = list.find(
            (b) => b.slug.toLowerCase() === editSlug.toLowerCase()
          );
          if (!found) {
            setNotFound(true);
            return;
          }
          setSlug(found.slug);
          setName(found.name);
          setDescription(found.description || "");
          setHowToEarn(found.howToEarn || "");
          setIcon(found.icon || "award");
          setImageUrl(found.imageUrl || "");
          setColor(found.color || "#6366f1");
          setRarity(found.rarity || "rare");
          setCategory(found.category || "achievement");
          setIsLegacy(Boolean(found.isLegacy));
          setIsSystem(Boolean(found.isSystem));
        }
      })
      .catch(() => setError("Could not load badge metadata."))
      .finally(() => setLoading(false));
  }, [editSlug]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/admin/badges", {
        method: isEdit ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEdit
            ? {
                slug: editSlug,
                name: name.trim(),
                description: description.trim(),
                howToEarn: howToEarn.trim(),
                icon,
                imageUrl: imageUrl.trim(),
                color,
                rarity,
                category,
                isLegacy,
              }
            : {
                name: name.trim(),
                slug: slug.trim() || undefined,
                description: description.trim(),
                howToEarn: howToEarn.trim(),
                icon,
                imageUrl: imageUrl.trim(),
                color,
                rarity,
                category,
                isLegacy,
              }
        ),
      });
      const j = await res.json();
      if (!res.ok) {
        setError(j.error || "Could not save badge.");
        return;
      }
      router.push("/studio/badges");
      router.refresh();
    } catch {
      setError("Network error while saving badge.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 py-8">
        <div className="h-10 w-48 animate-pulse rounded-xl bg-slate-800/70" />
        <div className="h-96 animate-pulse rounded-3xl bg-slate-900/70" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-center">
        <AlertTriangle className="mx-auto mb-3 h-9 w-9 text-amber-400" />
        <h2 className="text-lg font-extrabold text-white">Badge Not Found</h2>
        <Link
          href="/studio/badges"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Badges Studio
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/studio/badges"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Badges Studio
        </Link>
        <h2 className="mt-1 text-xl font-extrabold text-white">
          {isEdit ? `Edit Badge · ${name || slug}` : "Create Achievement Badge"}
        </h2>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        <div className="space-y-5 lg:col-span-8">
          <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="text-sm font-extrabold text-white">
              1. Badge Details
            </h3>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Badge Name *
                </label>
                <input
                  required
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Tournament Champion"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Slug {isEdit ? "(locked)" : "(auto if blank)"}
                </label>
                <input
                  disabled={isEdit}
                  maxLength={40}
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="e.g. tournament_champion"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Description
              </label>
              <textarea
                rows={2}
                maxLength={180}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Shown on profile badge tooltips and /account/badges."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                How to Earn
              </label>
              <input
                maxLength={200}
                value={howToEarn}
                onChange={(e) => setHowToEarn(e.target.value)}
                placeholder="e.g. Win 1st place in an official SSE Tournament."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Rarity
                </label>
                <select
                  value={rarity}
                  onChange={(e) => setRarity(e.target.value as BadgeRarity)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white"
                >
                  <option value="common">Common</option>
                  <option value="rare">Rare</option>
                  <option value="epic">Epic</option>
                  <option value="legendary">Legendary</option>
                  <option value="staff">Staff</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-300">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as BadgeCategory)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white"
                >
                  <option value="achievement">Achievement</option>
                  <option value="highlight">Highlight</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={isLegacy}
                onChange={(e) => setIsLegacy(e.target.checked)}
                className="h-4 w-4 shrink-0 accent-amber-500"
              />
              Mark as Legacy / Retired badge
            </label>
          </section>

          <section className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
            <h3 className="text-sm font-extrabold text-white">
              2. Artwork, Icon &amp; Colour
            </h3>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                <ImageIcon className="h-3.5 w-3.5 text-indigo-400" />
                Custom Artwork Image URL (optional, overrides vector icon)
              </label>
              <input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://.../badge.png"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-300">
                Vector Icon (Search SVG Studio &amp; Built-In Icons)
              </label>
              <SvgPickerCombobox
                page="badges"
                value={icon}
                onChange={setIcon}
                builtinOptions={iconOptions}
                builtinKind="badge"
                placeholder="Search SVG Studio or built-in badge icons..."
              />
            </div>

            <ColorPickerField
              label="Badge Accent Colour"
              value={color}
              onChange={setColor}
              presets={BADGE_SWATCHES}
            />
          </section>

          <div className="flex flex-wrap justify-end gap-2.5">
            <Link
              href="/studio/badges"
              className="rounded-xl border border-slate-700 px-5 py-2.5 text-xs font-semibold text-slate-300 hover:text-white"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-xs font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {isEdit ? "Save Badge Changes" : "Create Badge"}
            </button>
          </div>
        </div>

        <aside className="lg:col-span-4">
          <div className="sticky top-6 space-y-3 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Live Badge Preview
            </div>
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-800 bg-slate-950/90 p-6 text-center">
              <BadgeArtwork
                slug={slug || "preview"}
                name={name || "New Badge"}
                icon={icon}
                imageUrl={imageUrl.trim() || null}
                color={color}
                size="lg"
              />
              <div>
                <div className="text-sm font-extrabold text-white">
                  {name || "Badge Name"}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {description || "Badge description preview."}
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase">
                <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-slate-300">
                  {rarity}
                </span>
                <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-indigo-300">
                  {category}
                </span>
              </div>
            </div>
            {isSystem && (
              <div className="flex items-start gap-2 rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-[11px] text-slate-400">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>
                  System badge slug is protected, while artwork, icon, colour,
                  and wording can be customized freely.
                </span>
              </div>
            )}
          </div>
        </aside>
      </form>
    </div>
  );
}
