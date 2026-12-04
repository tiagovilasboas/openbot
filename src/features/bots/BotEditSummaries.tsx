"use client";

import type { Language } from "@/features/language/language.ts";
import {
  useBotMemory,
  useMemoryEnabled,
} from "@/features/memory/use-memory.ts";
import { useRoutines } from "@/features/routines/client/use-routines.ts";
import { SummaryText } from "./BotEditTabs.tsx";
import { getBotEditSectionsCopy } from "./bot-edit-sections-copy.ts";

/** "Memory · 3", or "· off" while the global switch is off. */
export function MemorySummary({
  botId,
  language,
}: {
  botId: string;
  language: Language;
}) {
  const { entries } = useBotMemory(botId);
  const { enabled } = useMemoryEnabled();
  const copy = getBotEditSectionsCopy(language);
  return <SummaryText>{enabled ? entries.length : copy.off}</SummaryText>;
}

/** "Routines · 2 active" once the list has loaded. */
export function RoutinesSummary({
  botId,
  language,
}: {
  botId: string;
  language: Language;
}) {
  const { state } = useRoutines(botId);
  if (state.status !== "ready") return null;
  const active = state.routines.filter((routine) => routine.enabled).length;
  return (
    <SummaryText>
      {getBotEditSectionsCopy(language).activeRoutines(active)}
    </SummaryText>
  );
}
