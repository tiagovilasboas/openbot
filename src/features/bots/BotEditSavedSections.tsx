import { BotTemplateExport } from "@/features/bot-sharing/BotTemplateFileControls.tsx";
import { ChannelsSection } from "@/features/crew/channel/client/ChannelsSection.tsx";
import { getChannelsCopy } from "@/features/crew/channel/client/channels-copy.ts";
import type { Language } from "@/features/language/language.ts";
import { MemorySection } from "@/features/memory/MemorySection.tsx";
import { getMemoryCopy } from "@/features/memory/memory-copy.ts";
import { WorkspaceFilesSection } from "@/features/workspace/client/WorkspaceFilesSection.tsx";
import { getWorkspaceCopy } from "@/features/workspace/client/workspace-copy.ts";
import { RoutinesSection } from "@/features/routines/client/RoutinesSection.tsx";
import { getRoutinesCopy } from "@/features/routines/client/routines-copy.ts";
import type { BotEditTabItem } from "./BotEditTabs.tsx";
import { MemorySummary, RoutinesSummary } from "./BotEditSummaries.tsx";
import { BotHideControl } from "./BotHideControl.tsx";
import { BotFolderControl } from "./BotFolderControl.tsx";
import { BotMainControl } from "./BotMainControl.tsx";
import type { BotProfile } from "./bot-types.ts";
import { getBotEditSectionsCopy } from "./bot-edit-sections-copy.ts";

export interface SavedSectionsProps {
  bot: BotProfile;
  language: Language;
  isMain: boolean;
  canHide: boolean;
  /** Every bot, offered as channel members when this is the main bot. */
  crewBots?: BotProfile[];
  onMakeMain?: (id: string) => void;
  onHide?: (id: string) => void;
  onRestore?: (id: string) => void;
  onMoveToFolder?: (id: string, folder: string) => void;
}

/**
 * What only a saved bot has: memory, routines, files, the crew's channels and
 * the rarely used options, as panels of the editor's chip strip.
 */
export function savedSectionItems({
  bot,
  language,
  isMain,
  canHide,
  crewBots,
  onMakeMain,
  onHide,
  onRestore,
  onMoveToFolder,
}: SavedSectionsProps): BotEditTabItem[] {
  const sections = getBotEditSectionsCopy(language);
  const canToggleHidden = onHide && onRestore && (bot.hidden || canHide);

  const items: BotEditTabItem[] = [
    {
      id: "memory",
      title: getMemoryCopy(language).title,
      summary: <MemorySummary botId={bot.id} language={language} />,
      content: <MemorySection botId={bot.id} language={language} />,
    },
    {
      id: "routines",
      title: getRoutinesCopy(language).title,
      summary: <RoutinesSummary botId={bot.id} language={language} />,
      content: (
        <RoutinesSection
          botId={bot.id}
          language={language}
          goalActive={bot.goal?.status === "active"}
        />
      ),
    },
    {
      id: "files",
      title: getWorkspaceCopy(language).title,
      content: <WorkspaceFilesSection botId={bot.id} language={language} />,
    },
  ];

  if (isMain && crewBots) {
    items.push({
      id: "channels",
      title: getChannelsCopy(language).title,
      content: (
        <ChannelsSection
          leaderBotId={bot.id}
          bots={crewBots}
          language={language}
        />
      ),
    });
  }

  items.push({
    id: "more",
    title: sections.moreOptions,
    content: (
      <>
        {onMakeMain && (
          <BotMainControl
            language={language}
            isMain={isMain}
            onMakeMain={() => onMakeMain(bot.id)}
          />
        )}
        {canToggleHidden && (
          <BotHideControl
            language={language}
            isHidden={bot.hidden === true}
            onHide={() => onHide(bot.id)}
            onRestore={() => onRestore(bot.id)}
          />
        )}
        {onMoveToFolder && !isMain && (
          <BotFolderControl
            language={language}
            folder={bot.folder}
            onSave={(folder) => onMoveToFolder(bot.id, folder)}
          />
        )}
        <BotTemplateExport bot={bot} language={language} />
      </>
    ),
  });
  return items;
}
