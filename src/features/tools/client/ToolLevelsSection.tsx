"use client";

import { useEffect, useState } from "react";
import { ChevronRightIcon } from "@/shared/ui/FieldIcons.tsx";
import type { ChatLanguage } from "../../chat/respond-to-message.ts";
import type { ToolLevel } from "../tool-policy.ts";
import { fetchLevels, saveLevel, type ToolLevelEntry } from "./levels-api.ts";
import { levelsCopy } from "./levels-copy.ts";
import { ToolLevelRow } from "./ToolLevelRow.tsx";
import {
  COLLAPSE_ABOVE,
  countChanged,
  groupTools,
  type ToolGroup,
} from "./tool-source.ts";

function GroupSummary({
  group,
  language,
}: {
  group: ToolGroup;
  language: ChatLanguage;
}) {
  const copy = levelsCopy[language];
  const { allow, block } = countChanged(group.tools);
  const state =
    allow + block === 0
      ? copy.defaultSummary
      : copy.changedSummary
          .replace("{allow}", String(allow))
          .replace("{block}", String(block));
  return (
    <>
      <span className="text-sm font-medium">
        {copy.groups[group.source]} ({group.tools.length})
      </span>
      <span className="ms-auto min-w-0 truncate text-xs text-subtle">
        {state}
      </span>
    </>
  );
}

/**
 * One level per tool, for every bot: ask, allow or block. The levels live on
 * the server, where the tool turn reads them on every call. A tool that does
 * not opt in to running without asking is not offered "allow". Tools are
 * grouped by source; a long list starts with the groups collapsed.
 */
export function ToolLevelsSection({ language }: { language: ChatLanguage }) {
  const copy = levelsCopy[language];
  const [tools, setTools] = useState<ToolLevelEntry[] | null>(null);
  const [failure, setFailure] = useState<"load" | "action" | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    void fetchLevels().then((list) => {
      if (!current) return;
      setTools(list);
      setFailure(list ? null : "load");
    });
    return () => {
      current = false;
    };
  }, []);

  // The selects stay enabled while a save is out, so keyboard focus is kept;
  // a second change is ignored until the first one answers.
  async function choose(name: string, level: ToolLevel) {
    if (busy) return;
    setBusy(true);
    const list = await saveLevel(name, level);
    setBusy(false);
    if (list) {
      setTools(list);
      setFailure(null);
    } else {
      setFailure("action");
    }
  }

  const collapsed = (tools?.length ?? 0) > COLLAPSE_ABOVE;

  return (
    <section aria-labelledby="levels-title" className="flex flex-col gap-1">
      <div>
        <h3 id="levels-title" className="text-sm font-semibold md:text-[15px]">
          {copy.title}
        </h3>
        <p className="text-xs text-subtle md:text-[13px]">{copy.description}</p>
      </div>

      {failure && (
        <p role="alert" className="text-[13px] text-danger">
          {failure === "load" ? copy.loadFailed : copy.actionFailed}
        </p>
      )}

      {tools &&
        groupTools(tools).map((group) => {
          const rows = (
            <ul aria-busy={busy} className="flex flex-col">
              {group.tools.map((tool) => (
                <ToolLevelRow
                  key={tool.name}
                  tool={tool}
                  language={language}
                  onChoose={(name, level) => void choose(name, level)}
                />
              ))}
            </ul>
          );
          if (!collapsed) {
            return (
              <div key={group.source} className="rounded-2xl bg-surface px-3">
                <h4 className="pt-2 text-xs font-semibold text-subtle">
                  {copy.groups[group.source]}
                </h4>
                {rows}
              </div>
            );
          }
          return (
            <details
              key={group.source}
              className="group rounded-2xl bg-surface px-3"
            >
              <summary className="flex min-h-10 md:min-h-9 cursor-pointer list-none items-center gap-2 rounded-lg [&::-webkit-details-marker]:hidden">
                <ChevronRightIcon className="size-4 shrink-0 transition-transform group-open:rotate-90" />
                <GroupSummary group={group} language={language} />
              </summary>
              {rows}
            </details>
          );
        })}
    </section>
  );
}
