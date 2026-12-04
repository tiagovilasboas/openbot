"use client";

import { useId } from "react";
import { OptionSelect } from "@/shared/ui/OptionSelect.tsx";
import { isLanguage, LANGUAGES, type Language } from "./language.ts";

/** Each language written in itself, so it is readable whatever is active. */
const NAMES: Record<Language, string> = {
  pt: "Português",
  en: "English",
  es: "Español",
};

interface LanguageSelectProps {
  language: Language;
  label: string;
  onChange: (language: Language) => void;
}

/** The interface language as a compact labelled select menu. */
export function LanguageSelect({
  language,
  label,
  onChange,
}: LanguageSelectProps) {
  const labelId = useId();
  return (
    <section className="flex min-w-0 flex-col gap-1.5">
      <h3
        id={labelId}
        className="flex min-h-6 items-center text-sm font-semibold text-foreground"
      >
        {label}
      </h3>
      <OptionSelect
        labelledBy={labelId}
        placeholder={label}
        options={LANGUAGES.map((id) => ({ id, name: NAMES[id] }))}
        selectedId={language}
        onSelect={(id) => {
          if (isLanguage(id)) onChange(id);
        }}
      />
    </section>
  );
}
