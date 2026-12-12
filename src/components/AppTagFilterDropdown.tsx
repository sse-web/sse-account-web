"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, Tag, X } from "lucide-react";
import type { AppTagSummary } from "@/lib/ecosystem-apps";

interface AppTagFilterDropdownProps {
  value: string;
  onChange: (next: string) => void;
  options: AppTagSummary[];
  totalCount: number;
  className?: string;
}

export function AppTagFilterDropdown({
  value,
  onChange,
  options,
  totalCount,
  className = "",
}: AppTagFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 224), window.innerWidth - 24);
    const left = Math.max(
      12,
      Math.min(rect.left, window.innerWidth - width - 12)
    );
    const top = Math.min(rect.bottom + 8, window.innerHeight - 180);
    const maxHeight = Math.max(200, Math.min(340, window.innerHeight - top - 16));
    setCoords({ top, left, width, maxHeight });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    function onOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        panelRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, updatePosition]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.name.toLowerCase().includes(q));
  }, [options, query]);

  const activeOption = useMemo(() => {
    if (value === "all") return null;
    return (
      options.find((opt) => opt.name.toLowerCase() === value.toLowerCase()) ||
      null
    );
  }, [options, value]);

  const showSearch = options.length > 5;

  function pick(nextVal: string) {
    onChange(nextVal);
    setQuery("");
    setOpen(false);
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label="Filter apps by tag"
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border bg-slate-950 px-3 py-2 text-left text-xs transition ${
          open
            ? "border-indigo-500 ring-2 ring-indigo-400/25"
            : "border-slate-800 hover:border-indigo-500/60"
        } ${className}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Tag className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
          {activeOption ? (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span className="truncate font-bold text-indigo-300">
                {activeOption.name}
              </span>
              <span className="shrink-0 rounded-md bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-300">
                {activeOption.count}
              </span>
            </span>
          ) : (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span className="truncate font-semibold text-white">
                All Tags
              </span>
              <span className="shrink-0 rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
                {totalCount}
              </span>
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[1190] bg-black/25 lg:hidden"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              ref={panelRef}
              role="listbox"
              style={{
                position: "fixed",
                top: coords.top,
                left: coords.left,
                width: coords.width,
              }}
              className="animate-popover-in sse-popover-shadow z-[1200] overflow-hidden rounded-2xl border border-slate-700/90 bg-[#0b1120] text-slate-100"
            >
              {showSearch && (
                <div className="border-b border-slate-800 p-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Filter tags..."
                      className="w-full rounded-lg border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-7 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => setQuery("")}
                        aria-label="Clear filter"
                        className="absolute right-2 top-1.5 text-slate-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div
                style={{ maxHeight: coords.maxHeight }}
                className="space-y-0.5 overflow-y-auto p-1.5"
              >
                {!query.trim() && (
                  <button
                    type="button"
                    role="option"
                    aria-selected={value === "all"}
                    onClick={() => pick("all")}
                    className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
                      value === "all"
                        ? "bg-indigo-600/20 font-bold text-indigo-300"
                        : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                    }`}
                  >
                    <span className="truncate">All Tags</span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="rounded-md bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                        {totalCount}
                      </span>
                      {value === "all" && (
                        <Check className="h-3.5 w-3.5 text-indigo-400" />
                      )}
                    </span>
                  </button>
                )}

                {filtered.map((opt) => {
                  const active =
                    value !== "all" &&
                    value.toLowerCase() === opt.name.toLowerCase();
                  return (
                    <button
                      key={opt.name.toLowerCase()}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => pick(opt.name)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition ${
                        active
                          ? "bg-indigo-600/20 font-bold text-indigo-300"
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
                          {opt.count}
                        </span>
                        {active && (
                          <Check className="h-3.5 w-3.5 text-indigo-400" />
                        )}
                      </span>
                    </button>
                  );
                })}

                {filtered.length === 0 && (
                  <div className="px-3 py-4 text-center text-[11px] text-slate-400">
                    No matching tags.
                  </div>
                )}
              </div>
            </div>
          </>,
          document.body
        )}
    </>
  );
}
