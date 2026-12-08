"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { SvgAssetDefinition } from "@/lib/svg-constants";

interface SvgRegistryContextValue {
  svgs: SvgAssetDefinition[];
  svgMap: Record<string, SvgAssetDefinition>;
  refresh: () => Promise<void>;
}

const SvgRegistryContext = createContext<SvgRegistryContextValue>({
  svgs: [],
  svgMap: {},
  refresh: async () => {},
});

export function SvgRegistryProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [svgs, setSvgs] = useState<SvgAssetDefinition[]>([]);
  const [svgMap, setSvgMap] = useState<Record<string, SvgAssetDefinition>>({});

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/svgs", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { svgs?: SvgAssetDefinition[] };
      if (Array.isArray(data.svgs)) {
        setSvgs(data.svgs);
        const map: Record<string, SvgAssetDefinition> = {};
        for (const item of data.svgs) {
          map[item.slug] = item;
          map[`svg:${item.slug}`] = item;
        }
        setSvgMap(map);
      }
    } catch {
      /* keep built-in fallback icons */
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <SvgRegistryContext.Provider value={{ svgs, svgMap, refresh }}>
      {children}
    </SvgRegistryContext.Provider>
  );
}

export function useSvgRegistry() {
  return useContext(SvgRegistryContext);
}
