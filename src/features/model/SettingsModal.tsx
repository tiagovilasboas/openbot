"use client";

import { useState } from "react";
import {
  ConnectionsPanel,
  useConnectFlow,
} from "@/features/connections/index.ts";
import { SettingsSecuritySection } from "@/features/auth/SettingsSecuritySection.tsx";
import { IntegrationsSection } from "../integrations/client/IntegrationsSection.tsx";
import { AutomationTokenSection } from "@/features/automation/client/AutomationTokenSection.tsx";
import { BackupSection } from "@/features/backup/BackupSection.tsx";
import { ClearDeviceSection } from "@/features/device-cache/ClearDeviceSection.tsx";
import { chatCopy } from "@/features/chat/chat-copy.ts";
import type { ChatLanguage } from "@/features/chat/respond-to-message.ts";
import type { ClientModelConfig } from "./model-config.ts";
import { RoutineNewsSetting } from "@/features/notifications/RoutineNewsSetting.tsx";
import { ThemeSelect } from "@/features/themes/ThemeSelect.tsx";
import { LanguageSelect } from "@/features/language/LanguageSelect.tsx";
import { Disclosure } from "@/shared/ui/Disclosure.tsx";
import { ResponsiveSheet } from "@/shared/ui/ResponsiveSheet.tsx";
import { SettingsForm } from "./SettingsForm.tsx";
import { getSettingsCopy } from "./settings-copy.ts";
import { SettingsTabs, type SettingsTabId } from "./SettingsTabs.tsx";

export interface SettingsModalProps {
  isOpen: boolean;
  language: ChatLanguage;
  onLanguageChange?: (language: ChatLanguage) => void;
  currentConfig: ClientModelConfig | null;
  initialTab?: SettingsTabId;
  hasPassword?: boolean;
  authHint?: string | null;
  onClose: () => void;
  onSave?: (config: ClientModelConfig) => void;
  onReset?: () => void;
  onSetupPassword?: (password: string, hint?: string) => Promise<boolean>;
  onRemovePassword?: (currentPassword: string) => Promise<boolean>;
  onChangePassword?: (
    current: string,
    newPass: string,
    newHint?: string,
  ) => Promise<boolean>;
}

export function SettingsModal({
  isOpen,
  language,
  onLanguageChange,
  currentConfig,
  initialTab = "model",
  hasPassword = false,
  authHint = null,
  onClose,
  onSave,
  onReset,
  onSetupPassword,
  onRemovePassword,
  onChangePassword,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab);
  const [wasOpen, setWasOpen] = useState(isOpen);
  const [seenInitialTab, setSeenInitialTab] = useState(initialTab);
  if (wasOpen !== isOpen || seenInitialTab !== initialTab) {
    setWasOpen(isOpen);
    setSeenInitialTab(initialTab);
    if (isOpen) setActiveTab(initialTab);
  }
  const t = chatCopy[language];
  const s = getSettingsCopy(language);

  // A Connect that starts or ends shows its notice on the Connections tab.
  const connectPhase = useConnectFlow().state.phase;
  const [seenPhase, setSeenPhase] = useState(connectPhase);
  if (seenPhase !== connectPhase) {
    setSeenPhase(connectPhase);
    if (isOpen && connectPhase !== "idle") setActiveTab("connections");
  }

  return (
    <ResponsiveSheet
      isOpen={isOpen}
      onClose={onClose}
      title={t.settingsTitle}
      description={t.settingsSubtitle}
      closeLabel={s.closeSheet}
      subheader={
        <SettingsTabs
          label={s.tabsLabel}
          active={activeTab}
          onChange={setActiveTab}
          tabs={[
            { id: "model", label: s.tabModel },
            { id: "connections", label: s.tabConnections },
            {
              id: "security",
              label: s.tabSecurity,
              badge: hasPassword ? s.securityActive : undefined,
            },
          ]}
        />
      }
    >
      <div
        role="tabpanel"
        id="settings-panel"
        aria-labelledby={`settings-tab-${activeTab}`}
      >
        {activeTab === "model" && (
          <div>
            <div className="mb-3 grid grid-cols-2 gap-3 md:mb-3">
              {onLanguageChange && (
                <LanguageSelect
                  language={language}
                  label={s.sectionLanguage}
                  onChange={onLanguageChange}
                />
              )}
              <ThemeSelect language={language} />
            </div>
            <RoutineNewsSetting language={language} />
            <SettingsForm
              key={
                currentConfig
                  ? `${currentConfig.provider}-${"model" in currentConfig ? currentConfig.model : ""}`
                  : "initial"
              }
              language={language}
              currentConfig={currentConfig}
              isActive
              onClose={onClose}
              onSave={onSave}
              onReset={onReset}
              onOpenConnections={() => setActiveTab("connections")}
            />
          </div>
        )}

        {activeTab === "connections" && (
          <div>
            <ConnectionsPanel
              language={language}
              showSecretLabel={s.showSecret}
              hideSecretLabel={s.hideSecret}
            />
            <IntegrationsSection language={language} />
          </div>
        )}

        {activeTab === "security" && (
          <div>
            <SettingsSecuritySection
              language={language}
              hasPassword={hasPassword}
              hint={authHint}
              onSetupPassword={onSetupPassword || (async () => false)}
              onRemovePassword={onRemovePassword || (async () => false)}
              onChangePassword={onChangePassword || (async () => false)}
            />
            <div className="mt-2 md:mt-3">
              <Disclosure summary={s.sectionAdvanced}>
                <BackupSection language={language} />
                <AutomationTokenSection language={language} />
              </Disclosure>
            </div>
            <div className="mt-2 md:mt-3">
              <ClearDeviceSection language={language} />
            </div>
          </div>
        )}
      </div>
    </ResponsiveSheet>
  );
}
