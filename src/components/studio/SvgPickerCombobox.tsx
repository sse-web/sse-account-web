"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Search, Sparkles } from "lucide-react";
import { ScopeIcon } from "@/components/ScopeIcon";
import { BadgeIcon } from "@/components/BadgeIcon";
import type { SvgAssetDefinition, SvgPageTarget } from "@/lib/svg-constants";

interface SvgPickerComboboxProps {
  page: SvgPageTarget;
  value: string;
  onChange: (next: string) => void;
  builtinOptions?: readonly string[];
  builtinKind?: "scope" | "badge";
  placeholder?: string;
}

export function SvgPickerCombobox({
  page,
  value,
  onChange,
  builtinOptions = [],
  builtinKind = "scope",
  placeholder = "Search SVGs or built-in icons...",
}: SvgPickerComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [dbSvgs, setDbSvgs] = useState<SvgAssetDefinition[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`/api/svgs?page=${encodeURIComponent(page)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.svgs)) setDbSvgs(d.svgs);
      })
      .catch(() => {});
  }, [page]);

  useEffect(() => {
    function onOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const options = useMemo(() => {
    const custom = dbSvgs.map((item) => ({
      value: `svg:${item.slug}`,
      slug: item.slug,
      label: item.name,
      tags: item.tags,
      source: "studio" as const,
      svg: item.svg,
    }));

    const builtins = builtinOptions.map((id) => ({
      value: id,
      slug: id,
      label: id.replace(/-/g, " "),
      tags: ["built-in", "previous", id],
      source: "builtin" as const,
      svg: null as string | null,
    }));

    const all = [...custom, ...builtins];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.slug.toLowerCase().includes(q) ||
        opt.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [dbSvgs, builtinOptions, query]);

  const selectedCustom = dbSvgs.find(
    (s) => `svg:${s.slug}` === value || s.slug === value
  );

  function renderPreview(val: string, svgMarkup?: string | null) {
    if (svgMarkup) {
      return (
        <span
          className="inline-flex h-4 w-4 shrink-0 items-center justify-center [&>svg]:h-full [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      );
    }
    return builtinKind === "badge" ? (
      <BadgeIcon name={val} className="h-4 w-4" />
    ) : (
      <ScopeIcon icon={val} className="h-4 w-4" />
    );
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white transition hover:border-indigo-500"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-indigo-300">
            {renderPreview(value, selectedCustom?.svg)}
          </span>
          <div className="min-w-0 text-left">
            <div className="truncate font-semibold text-white">
              {selectedCustom
                ? selectedCustom.name
                : value
                  ? value.replace(/^svg:/, "").replace(/-/g, " ")
                  : "Select an icon"}
            </div>
            <div className="truncate font-mono text-[10px] text-slate-400">
              {selectedCustom
                ? `SVG Studio · ${selectedCustom.slug}`
                : value
                  ? `Built-in · ${value}`
                  : "Search SVG Studio & built-in icons"}
            </div>
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-2 overflow-hidden rounded-2xl border border-slate-700 bg-[#0b1120] shadow-2xl">
          <div className="flex items-center gap-2 border-b border-slate-800 p-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={placeholder}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white"
              />
            </div>
            <Link
              href="/studio/svgs/new"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-300 hover:bg-indigo-500/25"
            >
              <Sparkles className="h-3 w-3" />
              New SVG
            </Link>
          </div>

          <div className="max-h-64 space-y-1 overflow-y-auto p-1.5">
            {options.map((opt) => {
              const active = value === opt.value || value === opt.slug;
              return (
                <button
                  key={`${opt.source}-${opt.value}`}
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition ${
                    active
                      ? "bg-indigo-600/20 text-white"
                      : "text-slate-300 hover:bg-slate-900 hover:text-white"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-indigo-300">
                      {renderPreview(opt.value, opt.svg)}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-semibold capitalize">
                        {opt.label}
                      </div>
                      <div className="truncate font-mono text-[10px] text-slate-500">
                        {opt.slug}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${
                        opt.source === "studio"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {opt.source === "studio" ? "SVG Studio" : "Built-in"}
                    </span>
                    {active && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                  </div>
                </button>
              );
            })}
            {options.length === 0 && (
              <div className="px-3 py-5 text-center text-xs text-slate-500">
                No matching icons found for &ldquo;{query}&rdquo;.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
