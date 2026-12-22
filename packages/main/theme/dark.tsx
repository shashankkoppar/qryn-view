import { colors } from "./colors";
import {type QrynTheme, type QrynColors } from "./types";
import { createTheme } from "@mui/material";
const defaultTheme = createTheme();

// Kibana (EUI Amsterdam) dark palette
export const dark: QrynColors = {
    background: "#1D1E24",
    shadow: "#25262E",
    activeBg: "#25262E",
    lightActiveBg: "#202128",
    contrast: "#98A2B3",
    lightContrast: "#81858F",
    hardContrast: "#DFE5EF",
    maxContrast: "#FFFFFF",
    accent: "#F68FBE",
    deep: "#16171C",
    ultraDeep: "#141519",
    primary: "#2B88D8",
    primaryLight: "#36A2EF",
    primaryAccent: "#1F6FB5",
    neutral: "#343741",
    lightNeutral: "rgba(83,89,102,0.5)",
    accentNeutral: "#535966",
    contrastNeutral: "#98A2B3",
    alphaNeutral: "rgba(20,21,25,0.4)",
    alphaPlusNeutral: "rgba(83,89,102,0.5)",
    secondaryNeutral: "#25364A",
    bgNeutral: "rgba(52,55,65,0.4)",
};

export const darkTheme : QrynTheme = {
    ...defaultTheme,
    ...dark
}