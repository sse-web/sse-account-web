"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Loader2,
  Save,
  Upload,
} from "lucide-react";
import { ExcludePagesCombobox } from "@/components/studio/ExcludePagesCombobox";
import { useSvgRegistry } from "@/components/SvgRegistryProvider";
import type { SvgAssetDefinition, SvgPageTarget } from "@/lib/svg-constants";

export function SvgForm({ editSlug }: { editSlug?: string }) {
  const router = useRouter();
  const { refresh } = useSvgRegistry();
  const isEdit = Boolean(editSlug);

  const [loading, setLoading] = useState(isEdit);
  const [notFound, setNotFound] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [svg, setSvg] = useState(
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 12l2 2 4-4"/></svg>'
  );
  const [tagsRaw, setTagsRaw] = useState("");
  const [excludedPages, setExcludedPages] = useState<SvgPageTarget[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editSlug) return;
    setLoading(true);
    fetch("/api/admin/svgs", { cache: "no-store", credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = (d?.svgs || []) as SvgAssetDefinition[];
        const found = list.find(
          (item) => item.slug.toLowerCase() === editSlug.toLowerCase()
        );
        if (!found) {
          setNotFound(true);
          return;
        }
        setName(found.name);
        setSlug(found.slug);
        setSvg(found.svg);
        setTagsRaw((found.tags || []).join(", "));
        setExcludedPages(found.excludedPages || []);
      })
      .catch(() => setError("Could not load SVG asset."))
      .finally(() => setLoading(false));
  }, [editSlug]);

  function handleSvgFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setSvg(reader.result);
        if (!name.trim()) {
          setName(file.name.replace(/\.svg$/i, "").replace(/[-_]+/g, " "));
        }
      }
    };
    reader.readAsText(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const tags = tagsRaw
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await fetch("/api/admin/svgs", {
        method: isEdit ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isEdit
            ? { slug: editSlug, name: name.trim(), svg, tags, excludedPages }
            : {
                name: name.trim(),
                slug: slug.trim() || undefined,
                svg,
                tags,
                excludedPages,
              }
        ),
      });
      const j = await res.json();
      if (!res.ok) {
        setError(j.error || "Could not save SVG.");
        return;
      }
      await refresh();
      router.push("/studio/svgs");
      router.refresh();
    } catch {
      setError("Network error while saving SVG.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 py-8">
        <div className="h-10 w-48 animate-pulse rounded-xl bg-slate-800/70" />
        <div className="h-80 animate-pulse rounded-3xl bg-slate-900/70" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-md rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-center">
        <AlertTriangle className="mx-auto mb-3 h-9 w-9 text-amber-400" />
        <h2 className="text-lg font-extrabold text-white">SVG Not Found</h2>
        <Link
          href="/studio/svgs"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to SVG Studio
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/studio/svgs"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-400 hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to SVG Studio
        </Link>
        <h2 className="mt-1 text-xl font-extrabold text-white">
          {isEdit ? `Edit SVG · ${name || slug}` : "Add SVG to Database"}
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
        <div className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5 lg:col-span-8">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                SVG Name *
              </label>
              <input
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. SSE Shield"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Slug {isEdit ? "(locked)" : "(auto if blank)"}
              </label>
              <input
                disabled={isEdit}
                maxLength={64}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="e.g. sse-shield"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-300">
                Raw SVG Markup *
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-semibold text-indigo-300 hover:border-indigo-500">
                <Upload className="h-3 w-3" />
                Upload .svg File
                <input
                  type="file"
                  accept=".svg,image/svg+xml"
                  onChange={handleSvgFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <textarea
              required
              rows={7}
              value={svg}
              onChange={(e) => setSvg(e.target.value)}
              placeholder='<svg viewBox="0 0 24 24">...</svg>'
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-emerald-300"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Tip: Use <code>currentColor</code> for stroke/fill so the icon inherits accent colours automatically.
            </p>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Search Tags (comma-separated)
            </label>
            <input
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="shield, security, vault, brand"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-300">
              Exclude Pages (Checklist Dropdown)
            </label>
            <ExcludePagesCombobox
              value={excludedPages}
              onChange={setExcludedPages}
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Any page checked here will automatically hide this SVG from its searchable icon picker.
            </p>
          </div>

          <div className="flex flex-wrap justify-end gap-2.5 pt-2">
            <Link
              href="/studio/svgs"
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
              {isEdit ? "Save SVG Changes" : "Add SVG to Database"}
            </button>
          </div>
        </div>

        <aside className="lg:col-span-4">
          <div className="sticky top-6 space-y-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Live Vector Preview
            </div>
            <div className="flex flex-col items-center gap-4 rounded-2xl border border-slate-800 bg-slate-950 p-6">
              <div
                className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/15 p-3 text-indigo-300 [&>svg]:h-full [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: svg }}
              />
              <div className="flex items-center gap-4">
                {[
                  { px: 16, color: "#10b981" },
                  { px: 22, color: "#f59e0b" },
                  { px: 30, color: "#f8fafc" },
                ].map((sample) => (
                  <div
                    key={sample.px}
                    style={{ width: sample.px, height: sample.px, color: sample.color }}
                    className="[&>svg]:h-full [&>svg]:w-full"
                    dangerouslySetInnerHTML={{ __html: svg }}
                  />
                ))}
              </div>
              <div className="text-center">
                <div className="text-xs font-bold text-white">
                  {name || "SVG Preview"}
                </div>
                <code className="text-[10px] text-slate-400">
                  svg:{slug || "auto-slug"}
                </code>
              </div>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
