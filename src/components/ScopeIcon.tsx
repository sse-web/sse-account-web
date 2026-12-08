"use client";

import {
  Bell,
  Bot,
  Code2,
  Database,
  Globe,
  KeyRound,
  Layers,
  Lock,
  Mail,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Tag,
  Trophy,
  User,
} from "lucide-react";
import { useSvgRegistry } from "@/components/SvgRegistryProvider";

export function ScopeIcon({
  icon,
  className = "h-4 w-4",
}: {
  icon?: string | null;
  className?: string;
}) {
  const { svgMap } = useSvgRegistry();
  const customSvg = icon ? svgMap[icon] : undefined;

  if (customSvg?.svg) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center [&>svg]:h-full [&>svg]:w-full ${className}`}
        dangerouslySetInnerHTML={{ __html: customSvg.svg }}
      />
    );
  }

  switch (icon) {
    case "user":
      return <User className={className} />;
    case "mail":
      return <Mail className={className} />;
    case "refresh-cw":
      return <RefreshCw className={className} />;
    case "server":
      return <Server className={className} />;
    case "key-round":
      return <KeyRound className={className} />;
    case "tag":
      return <Tag className={className} />;
    case "globe":
      return <Globe className={className} />;
    case "lock":
      return <Lock className={className} />;
    case "bot":
      return <Bot className={className} />;
    case "trophy":
      return <Trophy className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    case "database":
      return <Database className={className} />;
    case "code":
      return <Code2 className={className} />;
    case "bell":
      return <Bell className={className} />;
    case "layers":
      return <Layers className={className} />;
    default:
      return <ShieldCheck className={className} />;
  }
}
