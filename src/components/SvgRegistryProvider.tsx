"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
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
  const inflightRef = useRef<Promise<void> | null>(null);

  const loadSvgs = useCallback(async (bypassCache: boolean) => {
    if (!bypassCache && inflightRef.current) {
      return inflightRef.current;
    }
    const promise = (async () => {
      try {
        const res = await fetch(
          "/api/svgs",
          bypassCache ? { cache: "no-store" } : undefined
        );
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
      } finally {
        inflightRef.current = null;
      }
    })();
    inflightRef.current = promise;
    return promise;
  }, []);

  const refresh = useCallback(async () => {
    await loadSvgs(true);
  }, [loadSvgs]);

  useEffect(() => {
    void loadSvgs(false);
  }, [loadSvgs]);

  return (
    <SvgRegistryContext.Provider value={{ svgs, svgMap, refresh }}>
      {children}
    </SvgRegistryContext.Provider>
  );
}

export function useSvgRegistry() {
  return useContext(SvgRegistryContext);
}
