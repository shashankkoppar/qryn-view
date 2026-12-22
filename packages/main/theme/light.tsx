import { colors } from "./colors";
import { type QrynTheme, type QrynColors } from "./types";
import { createTheme } from "@mui/material";
const defaultTheme = createTheme();

// Kibana (EUI Amsterdam) light palette
export const light: QrynColors = {
    background: "#FFFFFF",
    shadow: "#F1F4FA",
    activeBg: "#F1F4FA",
    lightActiveBg: "#F7F8FC",
    contrast: "#69707D",
    lightContrast: "#98A2B3",
    hardContrast: "#343741",
    maxContrast: "#FFFFFF",
    accent: "#F04E98",
    deep: "#FBFCFD",
    ultraDeep: "#FFFFFF",
    primary: "#0077CC",
    primaryLight: "#1D8FE0",
    primaryAccent: "#006BB8",
    neutral: "#E9EDF3",
    lightNeutral: "#D3DAE6",
    accentNeutral: "#C5CEDB",
    contrastNeutral: "#98A2B3",
    alphaNeutral: "rgba(105,112,125,0.2)",
    alphaPlusNeutral: "rgba(105,112,125,0.35)",
    secondaryNeutral: "#CCE4F5",
    bgNeutral: "rgba(211,218,230,0.4)",
};

export const lightTheme: QrynTheme = {
    ...defaultTheme,
    ...light,
};
