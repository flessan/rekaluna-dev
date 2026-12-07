/**
 * Paper sizes shared by Quick Print and Photo Sheet.
 *
 * Operators print on far more than A4: photo paper (4R/5R/6R) is the daily
 * bread of a photo counter, so those sizes sit next to the ISO ones.
 */

export interface PaperPreset {
  id: string;
  label: string;
  /** width in millimetres, portrait */
  w: number;
  /** height in millimetres, portrait */
  h: number;
  group: "iso" | "photo" | "us";
}

export const PAPER_PRESETS: PaperPreset[] = [
  { id: "A4", label: "A4", w: 210, h: 297, group: "iso" },
  { id: "A3", label: "A3", w: 297, h: 420, group: "iso" },
  { id: "A5", label: "A5", w: 148, h: 210, group: "iso" },
  { id: "F4", label: "F4", w: 215, h: 330, group: "iso" },
  { id: "4R", label: "4R", w: 101.6, h: 152.4, group: "photo" },
  { id: "5R", label: "5R", w: 127, h: 177.8, group: "photo" },
  { id: "6R", label: "6R", w: 152.4, h: 203.2, group: "photo" },
  { id: "8R", label: "8R", w: 203.2, h: 254, group: "photo" },
  { id: "Letter", label: "Letter", w: 215.9, h: 279.4, group: "us" },
  { id: "Legal", label: "Legal", w: 215.9, h: 355.6, group: "us" },
];

export const PAPER_IDS = PAPER_PRESETS.map((paper) => paper.id);

const BY_ID = new Map(PAPER_PRESETS.map((paper) => [paper.id, paper]));

/** Legacy ids stored by earlier versions of the app. */
const LEGACY_IDS: Record<string, string> = {
  "4x6": "4R",
  "5x7": "5R",
  "6x8": "6R",
  "8x10": "8R",
};

export function normalizePaperSize(value: string | undefined | null): string {
  if (!value) return "A4";
  const mapped = LEGACY_IDS[value] ?? value;
  return BY_ID.has(mapped) ? mapped : "A4";
}

export function paperPreset(id: string | undefined | null): PaperPreset {
  const normalized = normalizePaperSize(id);
  return BY_ID.get(normalized) ?? BY_ID.get("A4")!;
}

/** Portrait dimensions for a stored paper id. */
export function paperDimensions(id: string | undefined | null): { w: number; h: number } {
  const preset = paperPreset(id);
  return { w: preset.w, h: preset.h };
}

export const MARGINS = {
  none: 0,
  small: 5,
  normal: 10,
  large: 15,
} as const;

export type MarginKey = keyof typeof MARGINS;
