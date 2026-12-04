import type { Language } from "../../language/language.ts";
import type { ToolLevel } from "../tool-policy.ts";
import type { ToolSource } from "./tool-source.ts";

/** Copy for the per-tool level list in Settings, one entry per language. */
export interface LevelsCopy {
  title: string;
  description: string;
  loadFailed: string;
  actionFailed: string;
  levels: Record<ToolLevel, string>;
  /** Why a level is not offered for a tool (tooltip beside its select). */
  noAllowHint: string;
  groups: Record<ToolSource, string>;
  /** {allow} and {block} count the tools moved off "ask". */
  changedSummary: string;
  /** Every tool in the group is still on "ask". */
  defaultSummary: string;
}

export const levelsCopy: Record<Language, LevelsCopy> = {
  pt: {
    title: "Nível de cada ferramenta",
    description:
      "Perguntar pede permissão a cada uso; Permitir roda sem perguntar; Bloquear nunca roda.",
    loadFailed: "Não foi possível carregar os níveis.",
    actionFailed: "Não foi possível salvar o nível. Tente de novo.",
    levels: { ask: "Perguntar", allow: "Permitir", block: "Bloquear" },
    noAllowHint: "Esta ferramenta não pode ser liberada sem perguntar.",
    groups: {
      github: "GitHub",
      web: "Web",
      workspace: "Workspace",
      bots: "Bots",
      mcp: "Servidores MCP",
      general: "Geral",
    },
    changedSummary: "{allow} permitida(s), {block} bloqueada(s)",
    defaultSummary: "todas perguntam",
  },
  en: {
    title: "Level of each tool",
    description:
      "Ask requests permission on every use; Allow runs without asking; Block never runs.",
    loadFailed: "Could not load the levels.",
    actionFailed: "Could not save the level. Try again.",
    levels: { ask: "Ask", allow: "Allow", block: "Block" },
    noAllowHint: "This tool cannot be allowed without asking.",
    groups: {
      github: "GitHub",
      web: "Web",
      workspace: "Workspace",
      bots: "Bots",
      mcp: "MCP servers",
      general: "General",
    },
    changedSummary: "{allow} allowed, {block} blocked",
    defaultSummary: "all ask",
  },
  es: {
    title: "Nivel de cada herramienta",
    description:
      "Preguntar pide permiso en cada uso; Permitir se ejecuta sin preguntar; Bloquear nunca se ejecuta.",
    loadFailed: "No se pudieron cargar los niveles.",
    actionFailed: "No se pudo guardar el nivel. Inténtalo de nuevo.",
    levels: { ask: "Preguntar", allow: "Permitir", block: "Bloquear" },
    noAllowHint: "Esta herramienta no se puede permitir sin preguntar.",
    groups: {
      github: "GitHub",
      web: "Web",
      workspace: "Workspace",
      bots: "Bots",
      mcp: "Servidores MCP",
      general: "General",
    },
    changedSummary: "{allow} permitida(s), {block} bloqueada(s)",
    defaultSummary: "todas preguntan",
  },
};
