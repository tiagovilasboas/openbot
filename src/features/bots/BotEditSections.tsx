"use client";

import type { ChatLanguage } from "@/features/chat/respond-to-message.ts";
import { BotSkillsEditor } from "@/features/skills/BotSkillsEditor.tsx";
import { getSkillsCopy } from "@/features/skills/skills-copy.ts";
import type { SkillDefinition } from "@/features/skills/skill-types.ts";
import { FormField } from "@/shared/ui/FormField.tsx";
import { AutoTextarea } from "./AutoTextarea.tsx";
import { BotBackupModelsField } from "./BotBackupModelsField.tsx";
import {
  BotEditTabs,
  SummaryText,
  type BotEditTabItem,
} from "./BotEditTabs.tsx";
import {
  savedSectionItems,
  type SavedSectionsProps,
} from "./BotEditSavedSections.tsx";
import { BotGoalSection } from "./BotGoalSection.tsx";
import type { GoalDraft } from "./bot-goal.ts";
import { getBotGoalCopy } from "./bot-goal-copy.ts";
import { getBotEditSectionsCopy } from "./bot-edit-sections-copy.ts";
import { getBotsCopy } from "./bots-copy.ts";

interface BotEditSectionsProps {
  language: ChatLanguage;
  /** The saved bot's id; absent while a new bot is being created. */
  botId?: string;
  modelId: string;
  workspaceContext: string;
  onWorkspaceContext: (value: string) => void;
  backupModelsText: string;
  /** How many valid backup models the text holds; null while it is invalid. */
  backupCount: number | null;
  onBackupModelsText: (value: string) => void;
  skills: readonly SkillDefinition[];
  onSkills: (skills: SkillDefinition[]) => void;
  goalDraft: GoalDraft;
  onGoalDraft: (draft: GoalDraft) => void;
  /** What only a saved bot has; absent for a new one. */
  saved?: SavedSectionsProps;
}

/**
 * Everything beyond the bot's core fields, as one strip of chips with a
 * read-out each and one panel open at a time.
 */
export function BotEditSections(props: BotEditSectionsProps) {
  const { language, botId, saved } = props;
  const sections = getBotEditSectionsCopy(language);
  const copy = getBotsCopy(language);
  const goalCopy = getBotGoalCopy(language);
  const { goalDraft, backupCount } = props;

  const items: BotEditTabItem[] = [
    {
      id: "context",
      title: sections.context,
      summary: props.workspaceContext.trim() ? (
        <SummaryText>{sections.filled}</SummaryText>
      ) : undefined,
      content: (
        <FormField label={copy.workspaceLabel}>
          {(control) => (
            <AutoTextarea
              {...control}
              minRows={2}
              maxRows={8}
              value={props.workspaceContext}
              onChange={props.onWorkspaceContext}
              placeholder={copy.workspacePlaceholder}
            />
          )}
        </FormField>
      ),
    },
    {
      id: "advancedModel",
      title: sections.advancedModel,
      summary:
        backupCount === null ? (
          <SummaryText tone="danger">{sections.invalid}</SummaryText>
        ) : backupCount > 0 ? (
          <SummaryText>{backupCount}</SummaryText>
        ) : undefined,
      content: (
        <BotBackupModelsField
          value={props.backupModelsText}
          language={language}
          onChange={props.onBackupModelsText}
        />
      ),
    },
    {
      id: "skills",
      title: getSkillsCopy(language).sectionTitle,
      summary: <SummaryText>{props.skills.length}</SummaryText>,
      content: (
        <BotSkillsEditor
          language={language}
          skills={props.skills}
          onChange={props.onSkills}
          botId={botId}
          modelId={props.modelId}
        />
      ),
    },
    {
      id: "goal",
      title: goalCopy.section,
      summary: goalDraft.title.trim() ? (
        <SummaryText>{goalCopy.statuses[goalDraft.status]}</SummaryText>
      ) : undefined,
      content: (
        <BotGoalSection
          draft={goalDraft}
          language={language}
          onChange={props.onGoalDraft}
          botId={botId}
        />
      ),
    },
    ...(saved ? savedSectionItems(saved) : []),
  ];

  return (
    <BotEditTabs
      items={items}
      label={sections.tabsLabel}
      initialOpenId={backupCount === null ? "advancedModel" : null}
    />
  );
}
