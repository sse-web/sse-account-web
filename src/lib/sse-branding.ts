export type SseBrandingRequestStatus = "pending" | "approved" | "rejected";

export type RestrictedBrandingField = "name" | "username" | "bio";

export interface SseBrandingRequestDTO {
  id: string;
  userId: string;
  userEmail: string;
  currentName: string;
  currentUsername: string | null;
  requestedName: string | null;
  requestedUsername: string | null;
  requestedBio: string | null;
  reason: string;
  status: SseBrandingRequestStatus;
  reviewedBy: string | null;
  reviewerName: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/**
 * Benign English words and common personal names that legitimately contain the
 * lowercase substring "sse" so everyday bios/names are not falsely rejected.
 */
const SAFE_LOWERCASE_SSE_WORDS = new Set<string>([
  "asset",
  "assets",
  "assess",
  "assessed",
  "assesses",
  "assessing",
  "assessment",
  "assessments",
  "assessor",
  "lesson",
  "lessons",
  "lesser",
  "blessed",
  "blesses",
  "blessing",
  "message",
  "messages",
  "messaged",
  "messaging",
  "messenger",
  "messengers",
  "essential",
  "essentials",
  "essentially",
  "nonessential",
  "dessert",
  "desserts",
  "vessel",
  "vessels",
  "cassette",
  "cassettes",
  "casserole",
  "casseroles",
  "possess",
  "possessed",
  "possesses",
  "possessing",
  "possession",
  "possessions",
  "possessive",
  "obsess",
  "obsessed",
  "obsesses",
  "obsessing",
  "obsession",
  "obsessions",
  "obsessive",
  "express",
  "expressed",
  "expresses",
  "expressing",
  "expression",
  "expressions",
  "expressive",
  "impress",
  "impressed",
  "impresses",
  "impressing",
  "impression",
  "impressions",
  "impressive",
  "depress",
  "depressed",
  "depresses",
  "depressing",
  "depression",
  "depressive",
  "compress",
  "compressed",
  "compresses",
  "compressing",
  "compression",
  "compressor",
  "suppress",
  "suppressed",
  "suppresses",
  "suppressing",
  "suppression",
  "suppressor",
  "address",
  "addressed",
  "addresses",
  "addressing",
  "unaddressed",
  "progress",
  "progressed",
  "progresses",
  "progressing",
  "progression",
  "progressive",
  "process",
  "processed",
  "processes",
  "processing",
  "processor",
  "processors",
  "access",
  "accessed",
  "accesses",
  "accessing",
  "accessible",
  "accessibility",
  "success",
  "successes",
  "successful",
  "successfully",
  "successor",
  "witness",
  "witnessed",
  "witnesses",
  "witnessing",
  "harness",
  "harnessed",
  "harnesses",
  "harnessing",
  "dissent",
  "dissented",
  "dissenting",
  "dissect",
  "dissected",
  "dissecting",
  "dissection",
  "disseminate",
  "dress",
  "dressed",
  "dresses",
  "dressing",
  "dresser",
  "undressed",
  "redressed",
  "press",
  "pressed",
  "presses",
  "pressing",
  "pressure",
  "stress",
  "stressed",
  "stresses",
  "stressing",
  "stressful",
  "distressed",
  "guess",
  "guessed",
  "guesses",
  "guessing",
  "class",
  "classed",
  "classes",
  "classic",
  "classical",
  "classified",
  "classroom",
  "glass",
  "glasses",
  "sunglasses",
  "eyeglasses",
  "hourglass",
  "grass",
  "grasses",
  "grassland",
  "pass",
  "passed",
  "passes",
  "passing",
  "passenger",
  "passport",
  "password",
  "bypassed",
  "surpassed",
  "mass",
  "masses",
  "massed",
  "massive",
  "boss",
  "bosses",
  "bossed",
  "loss",
  "losses",
  "cross",
  "crossed",
  "crosses",
  "toss",
  "tossed",
  "tosses",
  "miss",
  "missed",
  "misses",
  "missing",
  "kiss",
  "kissed",
  "kisses",
  "hiss",
  "hissed",
  "hisses",
  "mess",
  "messed",
  "messes",
  "messy",
  "recess",
  "recessed",
  "recesses",
  "excess",
  "excesses",
  "excessive",
  "princess",
  "princesses",
  "goddess",
  "goddesses",
  "actress",
  "actresses",
  "waitress",
  "waitresses",
  "hostess",
  "hostesses",
  "fortress",
  "fortresses",
  "mattress",
  "mattresses",
  "mistress",
  "mistresses",
  "odyssey",
  "colosseum",
  "posse",
  "mussel",
  "mussels",
  "tussle",
  "tassel",
  "tassels",
  "vassal",
  "vassals",
  "russell",
  "nasser",
  "hussain",
  "hussein",
  "jesse",
  "tessa",
  "vanessa",
  "melissa",
  "alyssa",
  "larissa",
  "marissa",
  "clarissa",
  "carissa",
  "nerissa",
  "odessa",
  "trussell",
  "cassell",
  "hassel",
  "basse",
  "mousse",
  "finesse",
  "finessed",
  "lacrosse",
  "espresso",
]);

function normalizeForCheck(raw: string): string {
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Returns true if the input uses the reserved "SSE" brand term (including
 * uppercase/mixed-case variants, spaced/punctuated forms like "S.S.E", "s_s_e",
 * "s s e", Unicode lookalikes, or embedded tokens like "sseworld" / "rohansse").
 */
export function containsRestrictedSseTerm(
  raw: string | null | undefined
): boolean {
  if (!raw || !raw.trim()) return false;
  const norm = normalizeForCheck(raw);

  // 1. Any explicit capitalized/mixed-case SSE variant anywhere
  if (/(?:SSE|Sse|sSe|ssE|SSe|sSE|SsE)/.test(norm)) {
    return true;
  }

  const lower = norm.toLowerCase();

  // 2. Spaced or punctuated S.S.E / S_S_E / S-S-E / S S E
  if (
    /(?:^|[^a-z0-9])s[\s._/\\|\-~*]+s[\s._/\\|\-~*]+e(?:$|[^a-z0-9])/.test(
      lower
    )
  ) {
    return true;
  }

  // 3. Check each alphanumeric token containing "sse"
  const tokens = lower.match(/[a-z0-9]+/g) || [];
  for (const token of tokens) {
    if (!token.includes("sse")) continue;
    if (SAFE_LOWERCASE_SSE_WORDS.has(token)) continue;
    const alphaOnly = token.replace(/^[0-9]+|[0-9]+$/g, "");
    if (alphaOnly && SAFE_LOWERCASE_SSE_WORDS.has(alphaOnly)) continue;
    return true;
  }

  return false;
}

const FIELD_LABELS: Record<RestrictedBrandingField, string> = {
  name: "Display Name",
  username: "Username",
  bio: "Bio",
};

export function validateSseBrandingFields(fields: {
  name?: string | null;
  username?: string | null;
  bio?: string | null;
}):
  | { ok: true; blockedFields: [] }
  | { ok: false; blockedFields: RestrictedBrandingField[]; message: string } {
  const blockedFields: RestrictedBrandingField[] = [];
  if (containsRestrictedSseTerm(fields.name)) blockedFields.push("name");
  if (containsRestrictedSseTerm(fields.username)) blockedFields.push("username");
  if (containsRestrictedSseTerm(fields.bio)) blockedFields.push("bio");

  if (blockedFields.length === 0) {
    return { ok: true, blockedFields: [] };
  }

  const labels = blockedFields.map((f) => FIELD_LABELS[f]).join(", ");
  return {
    ok: false,
    blockedFields,
    message: `"SSE" is reserved for official SSE accounts and cannot be used in ${labels} without Owner approval. Submit a request to the Owner from Account Settings.`,
  };
}

/**
 * Strips reserved "SSE" tags from initial social OAuth display names (Discord / GitHub)
 * for non-owner sign-ups so users are not locked out of signing up, while still keeping
 * unauthorized "SSE" branding out of profiles.
 */
export function sanitizeInitialSocialName(
  rawName: string,
  fallback: string
): string {
  if (!containsRestrictedSseTerm(rawName)) return rawName;
  const cleaned = normalizeForCheck(rawName)
    .replace(/(?:^|[^a-z0-9])s[\s._/\\|\-~*]*s[\s._/\\|\-~*]*e(?:$|[^a-z0-9])/gi, " ")
    .replace(/sse/gi, "")
    .replace(/[\[\](){}|·•\-_:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length >= 2 && !containsRestrictedSseTerm(cleaned)) {
    return cleaned.slice(0, 64);
  }
  return fallback.slice(0, 64);
}
