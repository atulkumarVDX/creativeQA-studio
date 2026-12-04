import type { DictionaryId } from "@/config/spell-check";

type StyleValue = { _value?: string | number };
type PhotoshopTextStyle = {
  autoKern?: StyleValue;
  baseline?: StyleValue;
  baselineShift?: StyleValue;
  fontName?: unknown;
  fontPostScriptName?: unknown;
  [key: string]: unknown;
};
type PhotoshopTextRange = { from?: number; to?: number; textStyle?: PhotoshopTextStyle };
type PhotoshopParagraphStyle = {
  baseParentStyle?: PhotoshopParagraphStyle;
  [key: string]: unknown;
};
type PhotoshopParagraphRange = {
  from?: number;
  to?: number;
  paragraphStyle?: PhotoshopParagraphStyle;
};
type PhotoshopTextKey = {
  textKey?: string;
  textShape?: Array<{ char?: { _value?: string } }>;
  textStyleRange?: PhotoshopTextRange[];
  paragraphStyleRange?: PhotoshopParagraphRange[];
  [key: string]: unknown;
};

/** Known fields used by analysis, with an open boundary for versioned PSD descriptors. */
export type Layer = {
  layerID?: number;
  parentLayerID?: number;
  name?: string;
  visible?: boolean;
  artboard?: unknown;
  layerKind?: number;
  layerSection?: { _value?: string };
  textKey?: PhotoshopTextKey;
  smartObject?: { linked?: boolean; fileReference?: string; link?: { _path?: string } };
  smartObjectMore?: { transform?: number[]; size?: { width?: number; height?: number }; [key: string]: unknown };
  [key: string]: unknown;
};

export type LayerContext = {
  layer: Layer;
  artboard: string;
  tab: string;
  slide: string;
  path: string[];
  excluded: boolean;
};

export type ZipAsset = {
  name: string;
  durationSeconds?: number;
  compressedSize?: number;
  uncompressedSize?: number;
};

/** Dictionary lookups used by the spell check rule. */
export type Speller = {
  correct(word: string): boolean;
  suggest(word: string): string[];
};

/** Loaded spell check dictionaries, by dictionary id (see config/spell-check.ts). */
export type SpellerSet = Partial<Record<DictionaryId, Speller>>;

/** One grammar problem a grammar checker found in a piece of copy. */
export type GrammarIssue = {
  /** Position in the normalized layer text (UTF-16 offsets). */
  start: number;
  end: number;
  /** The checker's category, such as Grammar, Agreement or Punctuation. */
  kind: string;
  message: string;
  suggestions: string[];
};

/** Grammar issues by normalized layer text, as produced before analysis. */
export type GrammarResults = ReadonlyMap<string, readonly GrammarIssue[]>;
