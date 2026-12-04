declare module "*.html?raw" {
  const content: string;
  export default content;
}

interface Document {
  readonly modelContext?: {
    registerTool(
      tool: {
        name: string;
        title?: string;
        description: string;
        inputSchema: Record<string, unknown>;
        annotations?: { readOnlyHint?: boolean; untrustedContentHint?: boolean };
        execute(input: unknown): unknown | Promise<unknown>;
      },
      options?: { signal?: AbortSignal },
    ): void | Promise<void>;
  };
}

declare module "nspell" {
  type NSpell = {
    correct(word: string): boolean;
    suggest(word: string): string[];
    add(word: string): NSpell;
  };
  export default function nspell(aff: string, dic?: string): NSpell;
}
