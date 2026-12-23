/** narration cue in scene-local frames; `fallback` seconds @60 fps is used in previews without a timeline */
export const cue = (data: Record<string, unknown> | undefined, name: string, fallback: number): number => {
  const c = (data?.cues as Record<string, { at: number }> | undefined)?.[name]; return c ? c.at : fallback * 60;
};
