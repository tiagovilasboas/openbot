"use client";

import type { ChatLanguage } from "../../chat/respond-to-message.ts";
import { TOOL_LEVELS, isToolLevel, type ToolLevel } from "../tool-policy.ts";
import type { ToolLevelEntry } from "./levels-api.ts";
import { levelsCopy } from "./levels-copy.ts";
import { toolLabel } from "./tools-copy.ts";

const SELECT =
  "min-h-10 w-36 shrink-0 cursor-pointer rounded-full border border-border bg-surface ps-3 pe-2 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--bot-accent) md:w-40";

function InfoIcon() {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className="size-4 shrink-0 text-subtle"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    >
      <circle cx="10" cy="10" r="7.5" />
      <path d="M10 9v4.5M10 6.5v.01" />
    </svg>
  );
}

interface ToolLevelRowProps {
  tool: ToolLevelEntry;
  language: ChatLanguage;
  onChoose: (name: string, level: ToolLevel) => void;
}

/**
 * One tool, one line: its name once and its level as a native select. A level
 * the tool cannot take stays in the list, disabled; the info icon says why.
 */
export function ToolLevelRow({ tool, language, onChoose }: ToolLevelRowProps) {
  const copy = levelsCopy[language];
  const labelId = `level-label-${tool.name}`;
  const hintId = `level-hint-${tool.name}`;
  const label = toolLabel(tool.name, language);

  return (
    <li className="flex min-h-10 items-center justify-between gap-2">
      <span id={labelId} title={label} className="min-w-0 truncate text-sm">
        {label}
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        {!tool.canAllow && (
          <span title={copy.noAllowHint} className="flex">
            <InfoIcon />
            <span id={hintId} className="sr-only">
              {copy.noAllowHint}
            </span>
          </span>
        )}
        <select
          aria-labelledby={labelId}
          aria-describedby={tool.canAllow ? undefined : hintId}
          value={tool.level}
          onChange={(event) => {
            const level = event.target.value;
            if (isToolLevel(level)) onChoose(tool.name, level);
          }}
          className={SELECT}
        >
          {TOOL_LEVELS.map((level) => (
            <option
              key={level}
              value={level}
              disabled={
                (level === "allow" && !tool.canAllow) ||
                (level === "ask" && !tool.canAsk)
              }
            >
              {copy.levels[level]}
            </option>
          ))}
        </select>
      </span>
    </li>
  );
}
