"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  EyeOff,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { CopyButton } from "@/components/CopyButton";
import { useSvgRegistry } from "@/components/SvgRegistryProvider";
import { SVG_PAGE_TARGETS, type SvgAssetDefinition } from "@/lib/svg-constants";

export default function SvgStudioListPage() {
  const { refresh } = useSvgRegistry();
  const [svgs, setSvgs] = useState<SvgAssetDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/svgs", {
        cache: "no-store",
        credentials: "include",
      });
      if (res.ok) {
        const j = await res.json();
        setSvgs(j.svgs || []);
      } else {
        const j = await res.json().catch(() => ({}));
        setError(j.error || "Could not load SVGs.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function deleteSvg(item: SvgAssetDefinition) {
    if (!confirm(`Delete SVG "${item.name}" (${item.slug}) from the database?`)) {
      return;
    }
    setBusySlug(item.slug);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/svgs?slug=${encodeURIComponent(item.slug)}`,
        { method: "DELETE", credentials: "include" }
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(j.error || "Could not delete SVG.");
        return;
      }
      setToast(`Deleted SVG "${item.name}".`);
      window.setTimeout(() => setToast(null), 3000);
      await Promise.all([load(), refresh()]);
    } finally {
      setBusySlug(null);
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return svgs;
    return svgs.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [svgs, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-white">
            <Sparkles className="h-5 w-5 text-cyan-400" />
            SVG Studio ({svgs.length})
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Store custom SVG vectors in MongoDB and pick them directly inside
            Scopes, Badges, Apps, and OAuth consent screens.
          </p>
        </div>

        <Link
          href="/studio/svgs/new"
          className="inline-flex items-center gap-1.5 self-start rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500 sm:self-center"
        >
          <Plus className="h-4 w-4" />
          Add New SVG
        </Link>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {toast}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="relative sm:max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search SVGs by name, slug, or tag..."
          className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2 pl-8 pr-3 text-xs text-white"
        />
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-3xl bg-slate-900/70"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-10 text-center">
          <Sparkles className="mx-auto mb-3 h-9 w-9 text-cyan-400" />
          <div className="text-sm font-extrabold text-white">
            {svgs.length === 0 ? "No Custom SVGs Yet" : "No Matching SVGs"}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Built-in icons remain available everywhere. Add custom SVGs here to
            expand your searchable library.
          </p>
          {svgs.length === 0 && (
            <Link
              href="/studio/svgs/new"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              Add First SVG
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <div
              key={item.slug}
              className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-800 bg-slate-900/70 p-5"
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <div
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-800 bg-slate-950 p-2.5 text-cyan-300 [&>svg]:h-full [&>svg]:w-full"
                    dangerouslySetInnerHTML={{ __html: item.svg }}
                  />
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-extrabold text-white">
                      {item.name}
                    </h3>
                    <div className="mt-1 flex items-center gap-1.5">
                      <code className="truncate rounded bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-indigo-300">
                        svg:{item.slug}
                      </code>
                      <CopyButton value={`svg:${item.slug}`} label="" />
                    </div>
                  </div>
                </div>

                {item.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {item.tags.map((t) => (
                      <span
                        key={t}
                        className="rounded-md bg-slate-950 px-2 py-0.5 text-[10px] text-slate-400"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                )}

                {item.excludedPages.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-300">
                      <EyeOff className="h-3 w-3" />
                      Excluded:
                    </span>
                    {item.excludedPages.map((p) => {
                      const meta = SVG_PAGE_TARGETS.find((t) => t.value === p);
                      return (
                        <span
                          key={p}
                          className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold text-rose-200"
                        >
                          {meta?.label || p}
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-[10px] font-semibold text-emerald-400">
                    Available on all pages
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-800/80 pt-3">
                <Link
                  href={`/studio/svgs/${encodeURIComponent(item.slug)}/edit`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-indigo-500 hover:text-white"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </Link>
                <button
                  type="button"
                  disabled={busySlug === item.slug}
                  onClick={() => void deleteSvg(item)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
