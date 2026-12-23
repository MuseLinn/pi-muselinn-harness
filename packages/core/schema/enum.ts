// ============================================================
// JSON Schema string enums for tool parameters (pure).
//
// pi 1.5+ validates tool arguments with pi-schema. pi-ai's StringEnum()
// now returns a pi-schema Schema, which TypeBox's Static<> no longer
// infers — tool execute() params collapse to `{}`. Type.Unsafe keeps
// the Google-compatible `{ type: "string", enum: [...] }` shape and
// restores the union type.
// ============================================================

import { Type } from "typebox";

export function stringEnum<const T extends readonly string[]>(
  values: T,
  options?: { description?: string; default?: T[number] },
) {
  return Type.Unsafe<T[number]>({
    type: "string",
    enum: [...values],
    ...(options?.description ? { description: options.description } : {}),
    ...(options?.default !== undefined ? { default: options.default } : {}),
  });
}
