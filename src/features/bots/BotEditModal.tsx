"use client";

import type { ChatLanguage } from "@/features/chat/respond-to-message.ts";
import { BotTemplateImport } from "@/features/bot-sharing/BotTemplateFileControls.tsx";
import { parseBackupModelsText } from "@/features/model/backup-models.ts";
import { BotToolsToggle } from "@/features/tools/client/BotToolsToggle.tsx";
import { FormField } from "@/shared/ui/FormField.tsx";
import { ResponsiveSheet } from "@/shared/ui/ResponsiveSheet.tsx";
import { AutoTextarea } from "./AutoTextarea.tsx";
import { buildGoal } from "./bot-goal.ts";
import { BotEditFooter } from "./BotEditFooter.tsx";
import { BotEditIdentity } from "./BotEditIdentity.tsx";
import { BotEditSections } from "./BotEditSections.tsx";
import { BotModelField, isBotModelIdValid } from "./BotModelField.tsx";
import { BotTemplatePicker } from "./BotTemplatePicker.tsx";
import type { BotProfile } from "./bot-types.ts";
import { buildEditedBot } from "./build-edited-bot.ts";
import { getBotsCopy } from "./bots-copy.ts";
import { useBotEditFields } from "./use-bot-edit-fields.ts";
import { PromptBudgetNotice } from "./PromptBudgetNotice.tsx";
import { analyzePromptBudget, promptReserveFor } from "./prompt-budget.ts";

interface BotEditModalProps {
  isOpen: boolean;
  bot: BotProfile | null;
  language: ChatLanguage;
  canDelete: boolean;
  /** Whether this bot is the main one, which leads the crew. */
  isMain?: boolean;
  onClose: () => void;
  onSave: (bot: BotProfile) => void;
  onDelete?: (id: string) => void;
  onMakeMain?: (id: string) => void;
  /** Hiding is offered only where it is allowed (not the main bot). */
  canHide?: boolean;
  onHide?: (id: string) => void;
  onRestore?: (id: string) => void;
  onMoveToFolder?: (id: string, folder: string) => void;
  /** Every bot, offered as channel members when this is the main bot. */
  crewBots?: BotProfile[];
}

type BotEditFormProps = Omit<BotEditModalProps, "isOpen">;

function BotEditForm({
  bot,
  language,
  canDelete,
  isMain = false,
  onClose,
  onSave,
  onDelete,
  onMakeMain,
  canHide = false,
  onHide,
  onRestore,
  onMoveToFolder,
  crewBots,
}: BotEditFormProps) {
  const isEditing = Boolean(bot?.id && bot.id !== "new");
  const copy = getBotsCopy(language);

  const {
    name,
    setName,
    title,
    setTitle,
    description,
    setDescription,
    workspaceContext,
    setWorkspaceContext,
    modelId,
    setModelId,
    backupModelsText,
    setBackupModelsText,
    avatarShape,
    setAvatarShape,
    avatarColor,
    setAvatarColor,
    skills,
    setSkills,
    goalDraft,
    setGoalDraft,
    templateId,
    toolsEnabled,
    setToolsEnabled,
    handleSelectTemplate,
    handleImportFile,
  } = useBotEditFields(bot);

  const budgetReport = analyzePromptBudget(
    {
      id: bot?.id ?? "new",
      name,
      description: description.trim(),
      workspaceContext: workspaceContext.trim() || undefined,
      avatarShape,
      avatarColor,
      skills,
      goal: buildGoal(goalDraft, bot?.goal),
      createdAt: "",
      updatedAt: "",
    },
    language,
    promptReserveFor(isMain, language),
  );

  const backups = parseBackupModelsText(backupModelsText);
  const isValid =
    name.trim().length > 0 && isBotModelIdValid(modelId) && backups.ok;

  function closeAfter<A extends unknown[]>(action: (...a: A) => void, ...a: A) {
    action(...a);
    onClose();
  }

  function handleSave() {
    if (!isValid || !backups.ok) return;
    const text = { name, title, description, workspaceContext, modelId };
    const goal = buildGoal(goalDraft, bot?.goal);
    const look = { avatarShape, avatarColor, skills, toolsEnabled, goal };
    const values = { ...text, ...look, backupModelIds: backups.ids };
    const defaults = { defaultDescription: copy.defaultDescription };
    onSave(buildEditedBot(bot, values, defaults));
    onClose();
  }

  return (
    <form
      className="flex flex-col gap-2 md:gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        handleSave();
      }}
    >
      {!isEditing && (
        <BotTemplatePicker
          language={language}
          selectedId={templateId}
          onSelectTemplate={handleSelectTemplate}
        />
      )}

      {!isEditing && (
        <BotTemplateImport language={language} onImport={handleImportFile} />
      )}

      <BotEditIdentity
        name={name}
        title={title}
        avatarShape={avatarShape}
        avatarColor={avatarColor}
        language={language}
        onName={setName}
        onTitle={setTitle}
        onShape={setAvatarShape}
        onColor={setAvatarColor}
      />

      <FormField label={copy.instructionsLabel}>
        {(control) => (
          <AutoTextarea
            {...control}
            minRows={2}
            maxRows={7}
            value={description}
            onChange={setDescription}
            placeholder={copy.instructionsPlaceholder}
          />
        )}
      </FormField>

      <div
        className={`grid gap-2 md:gap-3 ${isMain ? "" : "md:grid-cols-2 md:items-end"}`}
      >
        <BotModelField
          value={modelId}
          language={language}
          onChange={setModelId}
        />

        {/* The main bot leads the crew, and a crew turn never uses tools. */}
        {!isMain && (
          <BotToolsToggle
            enabled={toolsEnabled}
            language={language}
            onChange={setToolsEnabled}
          />
        )}
      </div>

      <BotEditSections
        language={language}
        botId={isEditing && bot ? bot.id : undefined}
        modelId={modelId}
        workspaceContext={workspaceContext}
        onWorkspaceContext={setWorkspaceContext}
        backupModelsText={backupModelsText}
        backupCount={backups.ok ? backups.ids.length : null}
        onBackupModelsText={setBackupModelsText}
        skills={skills}
        onSkills={setSkills}
        goalDraft={goalDraft}
        onGoalDraft={setGoalDraft}
        saved={
          isEditing && bot
            ? {
                bot,
                language,
                isMain,
                canHide,
                crewBots,
                onMakeMain,
                onHide: onHide && ((id) => closeAfter(onHide, id)),
                onRestore: onRestore && ((id) => closeAfter(onRestore, id)),
                onMoveToFolder:
                  onMoveToFolder &&
                  ((id, folder) => closeAfter(onMoveToFolder, id, folder)),
              }
            : undefined
        }
      />

      <PromptBudgetNotice report={budgetReport} language={language} />

      <BotEditFooter
        language={language}
        isValid={isValid}
        onClose={onClose}
        onSave={handleSave}
        onDelete={
          isEditing && canDelete && onDelete && bot
            ? () => closeAfter(onDelete, bot.id)
            : undefined
        }
      />
    </form>
  );
}

export function BotEditModal(props: BotEditModalProps) {
  const { isOpen, bot, onClose } = props;
  const isEditing = Boolean(bot?.id && bot.id !== "new");
  const copy = getBotsCopy(props.language);

  return (
    <ResponsiveSheet
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? copy.titleEdit : copy.titleNew}
      closeLabel={copy.closeLabel}
      size="lg"
    >
      {isOpen && <BotEditForm key={bot?.id || "new-bot"} {...props} />}
    </ResponsiveSheet>
  );
}
