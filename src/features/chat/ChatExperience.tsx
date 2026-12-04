"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";
import { useConnectReturn } from "@/features/connections/index.ts";
import { useConnectGate } from "@/features/onboarding/use-connect-gate.ts";
import { consumeFirstRunConnect } from "@/features/onboarding/first-run-return.ts";
import { FileDropOverlay } from "@/features/attachments/FileDropOverlay.tsx";
import { useComposerAttachments } from "@/features/attachments/use-composer-attachments.ts";
import { useAttention } from "@/features/attention/use-attention.ts";
import { LockScreen } from "@/features/auth/LockScreen.tsx";
import { useLocalAuth } from "@/features/auth/use-local-auth.ts";
import { useRoutineNews } from "@/features/notifications/use-routine-news.ts";
import { useConversationsSync } from "@/features/conversations/sync/use-conversations-sync.ts";
import { useSettingsSync } from "@/features/settings/sync/use-settings-sync.ts";
import { UsageDashboard } from "@/features/usage/UsageDashboard.tsx";
import { useUsageSync } from "@/features/usage/sync/use-usage-sync.ts";
import { visibleBots } from "@/features/bots/bot-visibility.ts";
import { useBots } from "@/features/bots/use-bots.ts";
import { useGitHubToken } from "@/features/github/use-github-token.ts";
import { useContextUsage } from "@/features/context-window/use-context-usage.ts";
import { useModelConfig } from "@/features/model/use-model-config.ts";
import type { SettingsTabId } from "@/features/model/SettingsTabs.tsx";
import { useMigrateLocalKeys } from "@/features/key-vault/use-migrate-local-keys.ts";
import { BotModelNotice } from "@/features/bots/BotModelNotice.tsx";
import { getBotModelPickerCopy } from "@/features/bots/bot-model-picker-copy.ts";
import { ChatDialogs } from "./ChatDialogs.tsx";
import { ChatConversationPane } from "./ChatConversationPane.tsx";
import { ChatHeader } from "./ChatHeader.tsx";
import { ChatSidebar } from "./ChatSidebar.tsx";
import { ChatSyncNotices } from "./ChatSyncNotices.tsx";
import { NewChatUndoNotice } from "./NewChatUndoNotice.tsx";
import { rollbackBlock } from "./roll-back-thread.ts";
import { useOfflineComposerReason } from "@/features/connectivity/use-offline-composer-reason.ts";
import { useActiveModel } from "./use-active-model.ts";
import { useBotEditor } from "./use-bot-editor.ts";
import { useBotMessages } from "./use-bot-messages.ts";
import { useComposerDraft } from "./use-composer-draft.ts";
import { useChatModelPicker } from "./use-chat-model-picker.ts";
import { useChatTurns } from "./use-chat-turns.ts";
import { useDocumentTheme } from "./use-document-theme.ts";
import { useVisualViewport } from "../pwa/use-visual-viewport.ts";
import { useLanguage } from "./use-language.ts";
import { useMessageQueue } from "./use-message-queue.ts";
import { useAgentShortcuts } from "./use-agent-shortcuts.ts";
import { sidebarOrder } from "../bots/bot-folders.ts";
import { useNewChatUndo } from "./use-new-chat-undo.ts";
import { useSidebarCollapse } from "./use-sidebar-collapse.ts";
import { selectThread } from "../threads/thread-selection.ts";
import { ThreadBar } from "../threads/ThreadBar.tsx";
import { useBotThreads } from "../threads/use-bot-threads.ts";

const BotModelPicker = dynamic(
  () =>
    import("@/features/bots/BotModelPicker.tsx").then((m) => m.BotModelPicker),
  { ssr: false },
);

const TasksPanel = dynamic(
  () => import("../tasks/TasksPanel.tsx").then((m) => m.TasksPanel),
  { ssr: false },
);

const SideQuestionPanel = dynamic(
  () =>
    import("../side-question/SideQuestionPanel.tsx").then(
      (m) => m.SideQuestionPanel,
    ),
  { ssr: false },
);

export function ChatExperience() {
  const [language, setLanguage] = useLanguage();
  const attachments = useComposerAttachments();
  const auth = useLocalAuth();
  const { queueCount, enqueue, dequeue, clearQueue, promoteLast } =
    useMessageQueue();

  // Dots / Grok Bot systems
  const botsState = useBots();
  const {
    bots,
    activeBot,
    activeBotId,
    setActiveBotId,
    restoreBot,
    reorderBot,
    mainBotId,
    syncError,
    dismissSyncError,
  } = botsState;
  const { messages, persistMessages, getNextId, clearMessages } =
    useBotMessages(activeBot.id);
  const conversationsSync = useConversationsSync();
  const settingsSync = useSettingsSync();
  const usageSync = useUsageSync();

  // Sidebar & Modals state
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const sidebarCollapse = useSidebarCollapse();
  const [settingsTab, setSettingsTab] = useState<SettingsTabId | null>(null);
  const openSettings = useCallback(() => setSettingsTab("model"), []);
  const [usageOpen, setUsageOpen] = useState(false);
  const openUsage = useCallback(() => setUsageOpen(true), []);
  const closeUsage = useCallback(() => setUsageOpen(false), []);
  const botEditor = useBotEditor();
  const mentionableBots = visibleBots(bots);

  const modelConfig = useModelConfig();
  const gitHubToken = useGitHubToken();

  useVisualViewport();
  useDocumentTheme(language, activeBot);
  const {
    serverModel,
    isConfigured,
    modelStatus,
    recordModelCall,
    activeModelLabel,
  } = useActiveModel(modelConfig, language);
  const gate = useConnectGate(language, isConfigured, serverModel !== null);
  const offlineReason = useOfflineComposerReason(language);
  useMigrateLocalKeys();
  useAgentShortcuts({
    language,
    bots: sidebarOrder(bots, mainBotId),
    locked: gate.locked,
    onSelect: (id) => {
      clearQueue();
      setActiveBotId(id);
    },
  });
  // A provider sending the browser back to finish a Connect opens Settings.
  // (One started from the first-run card returns to the chat instead.)
  useConnectReturn(
    useCallback(() => {
      if (!consumeFirstRunConnect()) openSettings();
    }, [openSettings]),
  );

  const contextUsage = useContextUsage(
    messages,
    modelConfig?.model ?? serverModel?.model,
    activeBot,
    language,
  );

  const { attentionCounts, noteReply } = useAttention(
    activeBot.id,
    bots.map((b) => b.id),
  );

  const {
    busy,
    liveMessages,
    workingBot,
    workingBotIds,
    turnModel,
    sendText,
    cancelTurn,
    steerTurn,
    retryMessage,
    resetConversation,
    toolTurn,
  } = useChatTurns({
    language,
    activeBot,
    bots,
    mainBotId,
    gitHubToken,
    modelConfig,
    contextModel: modelConfig?.model ?? serverModel?.model,
    modelBadge: isConfigured ? activeModelLabel : undefined,
    recordModelCall,
    persistMessages,
    getNextId,
    clearMessages,
    enqueue,
    dequeue,
    clearQueue,
    promoteLast,
    onReply: noteReply,
  });
  const { modelPicker, headerModelLabel, composerModel } = useChatModelPicker({
    language,
    activeBot,
    saveBot: botsState.saveBot,
    turnModel,
    isConfigured,
    activeModelLabel,
    provider: modelConfig?.provider ?? serverModel?.provider,
    onOpenSettings: openSettings,
  });

  const blockedRollback = rollbackBlock(
    workingBotIds.includes(activeBot.id),
    queueCount,
  );

  const { draftStore, sendMessage, rollBack, clearThread } = useComposerDraft({
    language,
    locked: gate.locked,
    attachments,
    messages,
    persistMessages,
    blockedRollback,
    sendText,
    resetConversation,
  });

  const threadList = useBotThreads(activeBot.id, language);
  const threadsLocked = blockedRollback !== null;
  useRoutineNews(activeBot.id, bots, ({ botId, threadId }) => {
    if (gate.locked || threadsLocked) return;
    clearQueue();
    setActiveBotId(botId);
    selectThread(botId, threadId);
  });

  const newChatUndo = useNewChatUndo({
    language,
    botId: activeBot.id,
    messages,
    persistMessages,
    startNewChat: clearThread,
  });

  const closeSettings = useCallback(() => setSettingsTab(null), []);
  const closeMobileSidebar = useCallback(
    () => setIsMobileSidebarOpen(false),
    [],
  );
  const openMobileSidebar = useCallback(() => setIsMobileSidebarOpen(true), []);
  const selectBot = useCallback(
    (id: string) => {
      if (gate.locked) return;
      clearQueue();
      setActiveBotId(id);
      setUsageOpen(false);
    },
    [clearQueue, gate.locked, setActiveBotId],
  );
  const openForBot = botEditor.openFor;
  const openBotEdit = useCallback(
    () => openForBot(activeBot),
    [activeBot, openForBot],
  );
  const branchFromThread = threadList.branchFrom;
  const branch = useMemo(
    () => ({
      running: threadsLocked,
      onBranch: (id: number) => branchFromThread(id, threadsLocked),
    }),
    [branchFromThread, threadsLocked],
  );

  if (auth.hasPassword && auth.isLocked) {
    return (
      <LockScreen language={language} hint={auth.hint} onUnlock={auth.unlock} />
    );
  }

  return (
    <div className="flex h-[var(--vvh,100dvh)] w-full overflow-hidden bg-background text-foreground">
      <ChatSidebar
        language={language}
        bots={bots}
        activeBotId={activeBotId}
        mainBotId={mainBotId}
        workingBotIds={workingBotIds}
        attentionCounts={attentionCounts}
        approvalBotId={toolTurn.paused?.botId}
        onReorderBot={reorderBot}
        isMobileOpen={isMobileSidebarOpen}
        isDesktopCollapsed={sidebarCollapse.isCollapsed}
        hasPassword={auth.hasPassword}
        onLock={auth.lock}
        onToggleDesktopCollapse={sidebarCollapse.toggle}
        onCloseMobile={closeMobileSidebar}
        agentsLockedReason={gate.agentsReason}
        onSelectBot={selectBot}
        onCreateBot={gate.locked ? openSettings : botEditor.openNew}
        onEditBot={botEditor.openFor}
        onRestoreBot={restoreBot}
        onOpenSettings={openSettings}
        onOpenUsage={openUsage}
        onNewChat={newChatUndo.newChatWithUndo}
        canStartNewChat={messages.length > 0}
      />

      {usageOpen && <UsageDashboard language={language} onClose={closeUsage} />}

      <main
        className={`${usageOpen ? "hidden" : "flex"} h-full min-w-0 flex-1 flex-col overflow-hidden`}
      >
        <ChatHeader
          language={language}
          onLanguageChange={setLanguage}
          activeModelLabel={headerModelLabel}
          modelStatus={modelStatus}
          contextUsage={contextUsage}
          onOpenSettings={openSettings}
          hasMessages={messages.length > 0}
          onNewChat={newChatUndo.newChatWithUndo}
          activeBot={activeBot}
          onOpenMobileSidebar={openMobileSidebar}
          isMobileSidebarOpen={isMobileSidebarOpen}
          onOpenBotEdit={openBotEdit}
        />
        <ThreadBar
          language={language}
          threads={threadList.threads}
          activeId={threadList.activeId}
          locked={threadsLocked}
          removed={threadList.removed}
          onSelect={threadList.select}
          onCreate={threadList.create}
          onRename={threadList.rename}
          onTogglePin={threadList.togglePin}
          onRemove={threadList.remove}
          onUndoRemove={threadList.undoRemove}
          trailing={
            <>
              <TasksPanel
                language={language}
                bots={bots}
                workingBotIds={workingBotIds}
                onOpenThread={(botId, threadId) => {
                  if (gate.locked || threadsLocked) return;
                  clearQueue();
                  setActiveBotId(botId);
                  selectThread(botId, threadId);
                }}
              />
              <SideQuestionPanel
                language={language}
                bot={activeBot}
                threadId={threadList.activeId}
                modelConfig={modelConfig}
                isConfigured={isConfigured}
              />
            </>
          }
        />
        <BotModelNotice message={modelPicker.notice} />
        {modelPicker.isOpen && (
          <BotModelPicker
            isOpen
            language={language}
            modelId={activeBot.modelId}
            onChoose={modelPicker.choose}
            onClose={modelPicker.close}
            onOpenSettings={openSettings}
          />
        )}
        <ChatSyncNotices
          language={language}
          bots={{ syncError, dismissSyncError }}
          conversations={conversationsSync}
          settings={settingsSync}
          usage={usageSync}
        />

        <ChatConversationPane
          language={language}
          messages={messages}
          liveMessages={liveMessages}
          activeBot={activeBot}
          workingBot={workingBot}
          mainBotId={mainBotId}
          busy={busy}
          draftStore={draftStore}
          queueCount={queueCount}
          isConfigured={isConfigured}
          activeBotSkills={activeBot.skills}
          mentionableBots={mentionableBots}
          attachments={attachments}
          composerModel={composerModel}
          locked={gate.locked}
          composerLockedReason={gate.composerReason ?? offlineReason}
          connectChecking={gate.checking}
          rollbackBlocked={blockedRollback}
          toolTurn={toolTurn}
          onSend={sendMessage}
          onOpenSettings={openSettings}
          onCancel={cancelTurn}
          onSteer={steerTurn}
          onRetry={retryMessage}
          onRollBack={rollBack}
          branch={branch}
        />
      </main>

      <NewChatUndoNotice
        language={language}
        visible={newChatUndo.canUndo}
        onUndo={newChatUndo.undo}
      />

      <FileDropOverlay language={language} onFiles={attachments.addFiles} />

      <ChatDialogs
        language={language}
        onLanguageChange={setLanguage}
        settingsTab={settingsTab}
        onCloseSettings={closeSettings}
        modelConfig={modelConfig}
        auth={auth}
        bots={botsState}
        botEditor={botEditor}
      />
    </div>
  );
}
