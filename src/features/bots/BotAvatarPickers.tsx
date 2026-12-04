"use client";

import type { Language } from "../language/language.ts";
import { FormField, FIELD_CLASS } from "@/shared/ui/FormField.tsx";
import { getBotsCopy } from "./bots-copy.ts";
import {
  AVATAR_COLORS,
  AVATAR_SHAPES,
  type AvatarColor,
  type AvatarShape,
} from "./bot-types.ts";

interface BotAvatarPickersProps {
  avatarShape: AvatarShape;
  avatarColor: AvatarColor;
  language: Language;
  onSelectShape: (shape: AvatarShape) => void;
  onSelectColor: (color: AvatarColor) => void;
}

/** The avatar's shape and color as two compact dropdowns (two grid cells). */
export function BotAvatarPickers({
  avatarShape,
  avatarColor,
  language,
  onSelectShape,
  onSelectColor,
}: BotAvatarPickersProps) {
  const copy = getBotsCopy(language);

  return (
    <>
      <FormField label={copy.shapeLabel}>
        {(control) => (
          <select
            {...control}
            value={avatarShape}
            onChange={(e) => onSelectShape(e.target.value as AvatarShape)}
            className={FIELD_CLASS}
          >
            {AVATAR_SHAPES.map((shape) => (
              <option key={shape} value={shape}>
                {copy.shapes[shape]}
              </option>
            ))}
          </select>
        )}
      </FormField>
      <FormField label={copy.colorLabel}>
        {(control) => (
          <select
            {...control}
            value={avatarColor}
            onChange={(e) => onSelectColor(e.target.value as AvatarColor)}
            className={FIELD_CLASS}
          >
            {AVATAR_COLORS.map((color) => (
              <option key={color} value={color}>
                {copy.colors[color]}
              </option>
            ))}
          </select>
        )}
      </FormField>
    </>
  );
}
