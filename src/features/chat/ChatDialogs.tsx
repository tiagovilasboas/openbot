"use client";

import dynamic from "next/dynamic";
import { canHideBot } from "@/features/bots/bot-visibility.ts";
import type { useBots } from "@/features/bots/use-bots.ts";
import type { useLocalAuth } from "@/features/auth/use-local-auth.ts";
import type { SettingsTabId } from "@/features/model/SettingsTabs.tsx";
import type { useModelConfig } from "@/features/model/use-model-config.ts";
import type { ChatLanguage } from "./respond-to-message.ts";
import type { useBotEditor } from "./use-bot-editor.ts";

const SettingsModal = dynamic(
  () =>
    import("@/features/model/SettingsModal.tsx").then((m) => m.SettingsModal),
  { ssr: false },
);

const BotEditModal = dynamic(
  () => import("@/features/bots/BotEditModal.tsx").then((m) => m.BotEditModal),
  { ssr: false },
);

const BotDeletionNotice = dynamic(
  () =>
    import("@/features/bots/BotDeletionNotice.tsx").then(
      (m) => m.BotDeletionNotice,
    ),
  { ssr: false },
);

const TemplateInstallPrompt = dynamic(
  () =>
    import("../bot-sharing/TemplateInstallPrompt.tsx").then(
      (m) => m.TemplateInstallPrompt,
    ),
  { ssr: false },
);

type ChatDialogsProps = {
  language: ChatLanguage;
  onLanguageChange: (language: ChatLanguage) => void;
  settingsTab: SettingsTabId | null;
  onCloseSettings: () => void;
  modelConfig: ReturnType<typeof useModelConfig>;
  auth: ReturnType<typeof useLocalAuth>;
  bots: ReturnType<typeof useBots>;
  botEditor: ReturnType<typeof useBotEditor>;
};

/** The settings modal, the bot editor and the delete-undo notice. */
export function ChatDialogs({
  language,
  onLanguageChange,
  settingsTab,
  onCloseSettings,
  modelConfig,
  auth,
  bots,
  botEditor,
}: ChatDialogsProps) {
  const editing = botEditor.botToEdit;
  return (
    <>
      {settingsTab !== null && (
        <SettingsModal
          isOpen
          initialTab={settingsTab}
          language={language}
          onLanguageChange={onLanguageChange}
          currentConfig={modelConfig}
          hasPassword={auth.hasPassword}
          authHint={auth.hint}
          onClose={onCloseSettings}
          onSetupPassword={auth.setupPassword}
          onRemovePassword={auth.removePassword}
          onChangePassword={auth.changePassword}
        />
      )}

      {bots.pendingDeletedBot !== null && (
        <BotDeletionNotice
          language={language}
          botName={bots.pendingDeletedBot.name}
          onUndo={bots.undoRemoveBot}
        />
      )}

      {botEditor.isOpen && (
        <BotEditModal
          isOpen
          bot={editing}
          language={language}
          isMain={editing?.id === bots.mainBotId}
          canDelete={bots.bots.length > 1 && editing?.id !== bots.mainBotId}
          onClose={botEditor.close}
          onSave={(updated) =>
            editing ? bots.saveBot(updated) : bots.createAndActivateBot(updated)
          }
          canHide={canHideBot(bots.bots, editing?.id ?? "", bots.mainBotId)}
          onHide={bots.hideBot}
          onRestore={bots.restoreBot}
          onMoveToFolder={bots.moveBotToFolder}
          onDelete={bots.removeBot}
          onMakeMain={bots.makeMainBot}
          crewBots={bots.bots}
        />
      )}

      <TemplateInstallPrompt
        language={language}
        onInstall={(draft) => {
          const created = bots.createAndActivateBot(draft);
          // Fields the quick create leaves out come back on the saved bot.
          bots.saveBot({
            ...created,
            ...(draft.workspaceContext
              ? { workspaceContext: draft.workspaceContext }
              : {}),
            ...(draft.modelId ? { modelId: draft.modelId } : {}),
            ...(draft.backupModelIds
              ? { backupModelIds: draft.backupModelIds }
              : {}),
          });
        }}
      />
    </>
  );
}
