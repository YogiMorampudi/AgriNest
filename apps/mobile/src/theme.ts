export interface ThemeColors {
  bg: string;
  bgSubtle: string;
  card: string;
  cardGlass: string;
  primary: string;
  primaryDark: string;
  primarySoft: string;
  primaryBorder: string;
  accent: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textLight: string;
  border: string;
  borderStrong: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  info: string;
  infoSoft: string;
  success: string;
  successSoft: string;
  white: string;
  isDark: boolean;
}

export const lightColors: ThemeColors = {
  bg: "#F2F7F3",
  bgSubtle: "#E6F0E8",
  card: "#FFFFFF",
  cardGlass: "rgba(255,255,255,0.88)",
  primary: "#1D603C",
  primaryDark: "#14452B",
  primarySoft: "#E4F1E7",
  primaryBorder: "rgba(29,96,60,0.22)",
  accent: "#2E8B57",
  text: "#143524",
  textSecondary: "#3E5948",
  textMuted: "#687A6F",
  textLight: "#93A399",
  border: "rgba(20,53,36,0.10)",
  borderStrong: "rgba(20,53,36,0.18)",
  danger: "#B33A32",
  dangerSoft: "#FBECEB",
  warning: "#A5660D",
  warningSoft: "#FEF5E6",
  info: "#1E5F8A",
  infoSoft: "#EAF3FA",
  success: "#1D6E43",
  successSoft: "#E6F5EC",
  white: "#FFFFFF",
  isDark: false,
};

export const darkColors: ThemeColors = {
  bg: "#0D1712",
  bgSubtle: "#16261E",
  card: "#14221B",
  cardGlass: "rgba(20,34,27,0.92)",
  primary: "#41A971",
  primaryDark: "#2E8B57",
  primarySoft: "rgba(65,169,113,0.16)",
  primaryBorder: "rgba(65,169,113,0.30)",
  accent: "#64C892",
  text: "#EBF5EE",
  textSecondary: "#BDD1C3",
  textMuted: "#8AA393",
  textLight: "#5D7566",
  border: "rgba(235,245,238,0.10)",
  borderStrong: "rgba(235,245,238,0.20)",
  danger: "#F07971",
  dangerSoft: "rgba(240,121,113,0.16)",
  warning: "#F0B95A",
  warningSoft: "rgba(240,185,90,0.16)",
  info: "#6BB5E8",
  infoSoft: "rgba(107,181,232,0.16)",
  success: "#59C98A",
  successSoft: "rgba(89,201,138,0.16)",
  white: "#FFFFFF",
  isDark: true,
};

// Backwards-compatible static reference (prefer useTheme() in components)
export const colors = lightColors;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  full: 999,
};

export const shadow = {
  card: {
    shadowColor: "#174B32",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  soft: {
    shadowColor: "#174B32",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
};
