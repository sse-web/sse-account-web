"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { SVG_PAGE_TARGETS, type SvgPageTarget } from "@/lib/svg-constants";

export function ExcludePagesCombobox({
  value,
  onChange,
}: {
  value: SvgPageTarget[];
  onChange: (next: SvgPageTarget[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SVG_PAGE_TARGETS;
    return SVG_PAGE_TARGETS.filter(
      (p) =>
        p.label.toLowerCase().includes(q) ||
        p.value.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
    );
  }, [query]);

  function toggle(target: SvgPageTarget) {
    if (value.includes(target)) {
      onChange(value.filter((v) => v !== target));
    } else {
      onChange([...value, target]);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-left text-xs text-white transition hover:border-indigo-500"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {value.length === 0 ? (
            <span className="text-slate-400">
              Available on all pages (click to select excluded pages)...
            </span>
          ) : (
            value.map((slug) => {
              const meta = SVG_PAGE_TARGETS.find((p) => p.value === slug);
              return (
                <span
                  key={slug}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-200"
                >
                  {meta?.label || slug}
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(slug);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        toggle(slug);
                      }
                    }}
                    className="rounded hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </span>
                </span>
              );
            })
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-40 mt-2 overflow-hidden rounded-2xl border border-slate-700 bg-[#0b1120] shadow-2xl">
          <div className="border-b border-slate-800 p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search pages to exclude..."
                className="w-full rounded-lg border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-3 text-xs text-white"
              />
            </div>
          </div>

          <div className="max-h-60 divide-y divide-slate-800/70 overflow-y-auto p-1.5">
            {filtered.map((item) => {
              const checked = value.includes(item.value);
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => toggle(item.value)}
                  className={`flex w-full items-start justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                    checked ? "bg-rose-500/10" : "hover:bg-slate-900"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {item.description}
                    </div>
                  </div>
                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? "border-rose-400 bg-rose-500 text-white"
                        : "border-slate-700"
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" />}
                  </span>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="px-3 py-4 text-center text-xs text-slate-500">
                No matching pages.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
