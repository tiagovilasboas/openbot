import { useCallback, useState } from "react";
import type { BotProfile } from "@/features/bots/bot-types.ts";

/** Which bot the edit modal shows; no bot means a new one is being made. */
export function useBotEditor() {
  const [botToEdit, setBotToEdit] = useState<BotProfile | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const openNew = useCallback(() => {
    setBotToEdit(null);
    setIsOpen(true);
  }, []);

  const openFor = useCallback((bot: BotProfile) => {
    setBotToEdit(bot);
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
    setBotToEdit(null);
  }, []);

  return {
    botToEdit,
    isOpen,
    openNew,
    openFor,
    close,
  };
}
