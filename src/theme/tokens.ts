export const color = {
  forest: "#04342C",
  forest2: "#0A4A3E",
  teal: "#1D9E75",
  teal2: "#0F7251",
  sage: "#5DCAA5",
  pale: "#E1F5EE",

  ink: "#1C1C1E",
  gray: "#888780",
  screen: "#F5F5F5",
  surface: "#FFFFFF",
  danger: "#C0492F",

  // Supplements: a warm honey tone so they read apart from teal medications.
  honey: "#9A6B12",
  honeyPale: "#FBF1D6",

  hairline: "rgba(0,0,0,0.07)",
  inputBorder: "#D3D1C7",

  whiteAlpha: {
    a05: "rgba(255,255,255,0.05)",
    a10: "rgba(255,255,255,0.10)",
    a14: "rgba(255,255,255,0.14)",
    a16: "rgba(255,255,255,0.16)",
    a22: "rgba(255,255,255,0.22)",
    a25: "rgba(255,255,255,0.25)",
    a30: "rgba(255,255,255,0.30)",
    a34: "rgba(255,255,255,0.34)",
    a60: "rgba(255,255,255,0.60)",
    a66: "rgba(255,255,255,0.66)",
    a70: "rgba(255,255,255,0.70)",
    a72: "rgba(255,255,255,0.72)",
    a80: "rgba(255,255,255,0.80)",
  },

  tealFocusRing: "rgba(29,158,117,0.14)",
  forestScrim: "rgba(4,52,44,0.35)",
} as const;

export const radius = {
  input: 14,
  card: 22,
  sm: 14,
  pill: 999,
  icon: 16,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 40,
} as const;

export const font = {
  serif: "InstrumentSerif_400Regular",
  serifItalic: "InstrumentSerif_400Regular_Italic",
  light: "Inter_300Light",
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
} as const;

type TypeStyle = {
  fontFamily: string;
  fontSize: number;
  lineHeight?: number;
  letterSpacing?: number;
  color?: string;
};

export const type: Record<
  "hero" | "greet" | "h2" | "serif20" | "body" | "label" | "cap" | "section" | "button",
  TypeStyle
> = {
  hero: { fontFamily: font.serif, fontSize: 38, lineHeight: 40 },
  greet: { fontFamily: font.serif, fontSize: 30, lineHeight: 33 },
  h2: { fontFamily: font.serif, fontSize: 26, lineHeight: 29 },
  serif20: { fontFamily: font.serif, fontSize: 20, lineHeight: 24 },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: font.regular, fontSize: 13, color: color.gray },
  cap: { fontFamily: font.regular, fontSize: 12, color: color.gray },
  section: {
    fontFamily: font.medium,
    fontSize: 11,
    letterSpacing: 1,
    color: color.gray,
  },
  button: { fontFamily: font.medium, fontSize: 16 },
};

export const shadow = {
  glass: {
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  glassLight: {
    shadowColor: color.forest,
    shadowOpacity: 0.12,
    shadowRadius: 34,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  card: {
    shadowColor: color.forest,
    shadowOpacity: 0.04,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  fab: {
    shadowColor: color.teal,
    shadowOpacity: 0.42,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
} as const;
