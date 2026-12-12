"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Search, Tag, X } from "lucide-react";
import type { AppTagSummary } from "@/lib/ecosystem-apps";

interface AppTagComboboxProps {
  value: string;
  onChange: (next: string) => void;
  options: AppTagSummary[];
  onCreateTag?: (newTag: string) => void;
  maxLength?: number;
  placeholder?: string;
}

export function AppTagCombobox({
  value,
  onChange,
  options,
  onCreateTag,
  maxLength = 32,
  placeholder = "Search existing tags or type a new one...",
}: AppTagComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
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
  }, [open]);

  // Merge DB tags with the currently selected value so it always appears in the list
  const mergedOptions = useMemo(() => {
    const map = new Map<string, AppTagSummary>();
    for (const opt of options) {
      const clean = opt.name.trim().replace(/\s+/g, " ");
      if (!clean) continue;
      const key = clean.toLowerCase();
      const prev = map.get(key);
      if (!prev) {
        map.set(key, { name: clean, count: opt.count });
      } else {
        map.set(key, { name: prev.name, count: prev.count + opt.count });
      }
    }
    const cleanVal = value.trim().replace(/\s+/g, " ");
    if (cleanVal && !map.has(cleanVal.toLowerCase())) {
      map.set(cleanVal.toLowerCase(), { name: cleanVal, count: 0 });
    }
    return Array.from(map.values()).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name)
    );
  }, [options, value]);

  const trimmedQuery = query.trim().replace(/\s+/g, " ");
  const queryLower = trimmedQuery.toLowerCase();

  const filtered = useMemo(() => {
    if (!queryLower) return mergedOptions;
    return mergedOptions.filter((opt) =>
      opt.name.toLowerCase().includes(queryLower)
    );
  }, [mergedOptions, queryLower]);

  const exactMatch = useMemo(
    () => mergedOptions.find((opt) => opt.name.toLowerCase() === queryLower),
    [mergedOptions, queryLower]
  );

  const canCreate =
    trimmedQuery.length > 0 &&
    trimmedQuery.length <= maxLength &&
    !exactMatch;

  function selectTag(tagName: string) {
    onChange(tagName);
    setQuery("");
    setOpen(false);
  }

  function handleCreate(tagName: string) {
    const clean = tagName.trim().replace(/\s+/g, " ").slice(0, maxLength);
    if (!clean) return;
    onCreateTag?.(clean);
    onChange(clean);
    setQuery("");
    setOpen(false);
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (exactMatch) {
      selectTag(exactMatch.name);
    } else if (canCreate) {
      handleCreate(trimmedQuery);
    } else if (filtered.length === 1) {
      selectTag(filtered[0].name);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-left text-xs text-white transition hover:border-indigo-500"
      >
        <span className="flex min-w-0 items-center gap-2">
          <Tag className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
          {value.trim() ? (
            <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-lg border border-indigo-500/35 bg-indigo-500/15 px-2 py-0.5 text-[11px] font-semibold text-indigo-200">
              <span className="truncate">{value.trim()}</span>
            </span>
          ) : (
            <span className="truncate text-slate-400">
              Select or create a tag...
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="animate-popover-in sse-popover-shadow absolute left-0 right-0 z-40 mt-2 overflow-hidden rounded-2xl border border-slate-700 bg-[#0b1120]">
          {/* Search / Create Input */}
          <div className="border-b border-slate-800 p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                type="text"
                maxLength={maxLength}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder={placeholder}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-7 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear tag search"
                  className="absolute right-2 top-2 rounded text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-64 space-y-1 overflow-y-auto p-1.5">
            {/* Creatable Option (Shown immediately when typed tag doesn't exist yet) */}
            {canCreate && (
              <button
                type="button"
                onClick={() => handleCreate(trimmedQuery)}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-3 py-2 text-left text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Plus className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                  <span className="truncate">
                    Create &ldquo;{trimmedQuery}&rdquo;
                  </span>
                </span>
                <span className="shrink-0 rounded-md bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  Create
                </span>
              </button>
            )}

            {/* Existing Tags List */}
            {filtered.length > 0 ? (
              <>
                <div className="flex items-center justify-between px-2.5 pb-0.5 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <span>Existing App Tags</span>
                  <span>{filtered.length}</span>
                </div>
                {filtered.map((opt) => {
                  const active =
                    value.trim().toLowerCase() === opt.name.toLowerCase();
                  return (
                    <button
                      key={opt.name.toLowerCase()}
                      type="button"
                      onClick={() => selectTag(opt.name)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
                        active
                          ? "bg-indigo-600/20 font-semibold text-white"
                          : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Tag
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active ? "text-indigo-400" : "text-slate-500"
                          }`}
                        />
                        <span className="truncate">{opt.name}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                          {opt.count > 0
                            ? `${opt.count} ${opt.count === 1 ? "app" : "apps"}`
                            : "New"}
                        </span>
                        {active && (
                          <Check className="h-3.5 w-3.5 text-indigo-400" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </>
            ) : !canCreate ? (
              <div className="px-3 py-5 text-center text-[11px] text-slate-400">
                No tags found yet. Type a tag name (e.g.{" "}
                <strong className="text-slate-200">Discord App</strong>,{" "}
                <strong className="text-slate-200">Study</strong>) and click{" "}
                <strong className="text-indigo-300">Create</strong>.
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
