import type { Language } from "../language/language.ts";

export interface ThemesCopy {
  title: string;
  groupLabel: string;
  builtinNames: Record<string, string>;
  /** "{path}" is the folder the theme files are read from. */
  folderHint: string;
  lowContrast: string;
  skipped: string;
  loadError: string;
  selected: string;
}

const COPY: Record<Language, ThemesCopy> = {
  pt: {
    title: "Tema de cores",
    groupLabel: "Temas disponíveis",
    builtinNames: {
      "true-black": "Preto puro",
      graphite: "Grafite",
      light: "Claro",
    },
    folderHint:
      "Coloque arquivos .json na pasta {path} para criar seus temas. Veja docs/themes.md.",
    lowContrast: "Contraste baixo: algum texto pode ficar difícil de ler.",
    skipped: "{count} arquivo(s) de tema ignorado(s) por serem inválidos.",
    loadError: "Não foi possível ler a pasta de temas.",
    selected: "selecionado",
  },
  en: {
    title: "Color theme",
    groupLabel: "Available themes",
    builtinNames: {
      "true-black": "True black",
      graphite: "Graphite",
      light: "Light",
    },
    folderHint:
      "Put .json files in {path} to add your own themes. See docs/themes.md.",
    lowContrast: "Low contrast: some text may be hard to read.",
    skipped: "{count} theme file(s) ignored because they are invalid.",
    loadError: "Could not read the themes folder.",
    selected: "selected",
  },
  es: {
    title: "Tema de colores",
    groupLabel: "Temas disponibles",
    builtinNames: {
      "true-black": "Negro puro",
      graphite: "Grafito",
      light: "Claro",
    },
    folderHint:
      "Pon archivos .json en la carpeta {path} para crear tus temas. Mira docs/themes.md.",
    lowContrast: "Contraste bajo: algún texto puede ser difícil de leer.",
    skipped: "{count} archivo(s) de tema ignorado(s) por no ser válidos.",
    loadError: "No se pudo leer la carpeta de temas.",
    selected: "seleccionado",
  },
};

export function getThemesCopy(language: Language): ThemesCopy {
  return COPY[language];
}
