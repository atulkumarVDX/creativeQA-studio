import type { Finding } from "@/lib/qa-engine";

type FindingDraft = Omit<Finding, "id" | "category" | "suggestedFix" | "reason">;

function findingGuidance(ruleId: string, title: string, message: string) {
  if (ruleId === "assets.image-stretched") return { category: "Assets", suggestedFix: "In Photoshop, check this image at this size. If it looks squashed or stretched, rescale it with the proportions locked (hold Shift), or crop it instead. Solid shapes and plain backgrounds can be ignored." };
  if (ruleId.startsWith("assets.")) return { category: "Assets", suggestedFix: "Add the missing file to the package, then reopen the ZIP and check the preview." };
  if (ruleId === "consistency.copy-variant") return { category: "Cross-size copy", suggestedFix: "Check which wording is approved, then correct the sizes that differ in Photoshop and re-export. If the difference is intentional, mark it Intentional." };
  if (ruleId === "consistency.copy-format") return { category: "Cross-size copy", suggestedFix: "Match capitals, punctuation and symbols (such as ® or ™) to the approved copy on every size, then re-export." };
  if (ruleId === "consistency.copy-missing") return { category: "Cross-size copy", suggestedFix: "Add the copy to this size if it should be there. If this size leaves it out on purpose (for example, a small banner), mark it Intentional." };
  if (["consistency.font", "consistency.color", "consistency.caps", "consistency.trademark"].includes(ruleId)) return { category: "Cross-size typography", suggestedFix: "In Photoshop, apply the same character style as the other sizes, then re-export." };
  if (ruleId.startsWith("consistency.")) return { category: "Cross-size layout", suggestedFix: "Compare this size with the others in the same tab. Change it if the difference is not intentional." };
  if (ruleId.includes("optical-kerning")) return { category: "Typography", suggestedFix: "In Photoshop, change the text to Metrics kerning. Check the preview and adjust the spacing if needed." };
  if (ruleId.includes("trademark")) return { category: "Typography", suggestedFix: "In Photoshop, use Superscript or adjust the mark to match the approved design, then check it at the final display size." };
  if (ruleId === "structure.cta-ignored-image") return { category: "Assets", suggestedFix: "In Photoshop, name button artwork background. If this is the label, restore the lettering as a text layer inside the button group. Re-export and check the published button." };
  if (ruleId === "rendering.cta-mobile-label-review") return { category: "Browser compatibility", suggestedFix: "If the label is missing in production, convert it to point text in Photoshop. Keep the approved copy and styling, then re-export and check the published Mobile Instream unit." };
  if (ruleId.includes("soft-return")) return { category: "Typography", suggestedFix: "Check Space After in Photoshop. If the gap is unintended, adjust it, re-export, and compare with production." };
  if (ruleId.includes("control-character")) return { category: "Hidden characters", suggestedFix: "Replace the hidden character with the intended character in Photoshop, then check the copy in Preview." };
  if (ruleId === "copy.replacement-character") return { category: "Text encoding", suggestedFix: "In Photoshop, replace the black diamond/question-mark symbol with the intended character (for example, •), then export the ZIP again and reopen it in Turbo QA." };
  if (ruleId === "copy.spacing") return { category: "Copy", suggestedFix: "Check the spacing in Photoshop and remove extra spaces or tabs if they are not intentional." };
  if (ruleId === "copy.line-end-spacing") return { category: "Copy", suggestedFix: "In Photoshop, keep the spaces if they help align the line. Otherwise remove the trailing spaces and re-export." };
  if (ruleId === "copy.spelling") return { category: "Spelling", suggestedFix: "Correct the word in Photoshop and re-export. If it is approved brand or product copy, add it to config/spell-terms.ts so it is not flagged again." };
  if (ruleId === "copy.spelling-variant") return { category: "Spelling", suggestedFix: "Use the spelling of the creative's market throughout: US for the USA, British for the UK, Australia, New Zealand, South Africa, India and the UAE. Correct the other words in Photoshop and re-export." };
  if (ruleId === "copy.punctuation-french-spacing") return { category: "Punctuation", suggestedFix: "If the market's house style follows French typography, add a non-breaking space before the mark in Photoshop and re-export." };
  if (ruleId.startsWith("copy.punctuation")) return { category: "Punctuation", suggestedFix: "Fix the punctuation in Photoshop and re-export, unless it is an intentional stylistic choice." };
  if (ruleId === "copy.grammar") return { category: "Grammar", suggestedFix: "Check the sentence and correct it in Photoshop if the suggestion is right, then re-export. Short ad copy is sometimes ungrammatical on purpose." };
  if (ruleId === "copy.spelling-language") return { category: "Spelling", suggestedFix: "Proofread this copy manually. Spell check covers English, French, Spanish, Catalan, Dutch and Arabic." };
  if (ruleId.includes("placeholder")) return { category: "Copy", suggestedFix: "Replace this with approved copy, or confirm that the placeholder is intentional." };
  if (ruleId === "turbo.master-required") return { category: "Package setup", suggestedFix: "Restore the Master artboard from the approved template, then re-export the package." };
  if (ruleId === "turbo.artboards-required") return { category: "Package setup", suggestedFix: "Add at least one supported ad size artboard, then re-export the package." };
  return { category: title.toLowerCase().includes("copy") ? "Copy" : "Package setup", suggestedFix: message };
}

function findingReason(ruleId: string, message: string) {
  if (ruleId === "turbo.master-required") return "No artboard named Master was found in the package.";
  if (ruleId === "turbo.artboards-required") return "No artboard name matched a supported creative size, such as 300x250, or mobile-instream.";
  if (ruleId === "assets.image-stretched") return "Photoshop placed this image with its width and height scaled by different amounts, so it may look squashed or stretched. Template controls and thin lines are ignored.";
  if (ruleId.startsWith("assets.")) return "The creative refers to this file, but the file was not found in the package.";
  if (ruleId === "consistency.copy-variant") return "Copy on this size closely matches copy used on most sizes in this tab, but some words or numbers are different. Matching uses the text itself, not layer names.";
  if (ruleId === "consistency.copy-format") return "The words match the other sizes, but capitals, punctuation or symbols differ.";
  if (ruleId === "consistency.copy-missing") return "This copy appears on at least half of the sizes in this tab and was not found on this one, even when split across text layers.";
  if (ruleId === "consistency.font") return "The same copy uses a different font on this size than on most sizes.";
  if (ruleId === "consistency.color") return "The same copy uses a visibly different text colour on this size than on most sizes.";
  if (ruleId === "consistency.caps") return "The same copy uses a different All Caps or Small Caps setting than on most sizes.";
  if (ruleId === "consistency.trademark") return "The ® or ™ mark is raised on most sizes but not on this one, or the other way round.";
  if (ruleId === "consistency.slide-order") return "Copy that appears on slides in the same order on other sizes appears in a different order on this size. Splitting copy across more slides is not flagged.";
  if (ruleId === "consistency.slide-count") return "This size has a different number of slides from most sizes. This is common for small sizes and is shown for information only.";
  if (ruleId === "consistency.separate-design") return "Most copy on this size in this tab is not shared with other sizes, so a line-by-line comparison would only produce noise.";
  if (ruleId === "structure.cta-ignored-image") return "The PSD export guide (CTA Button, page 6) keeps text, frame, and background layers inside a button. This direct image or Smart Object has another role name and is ignored. Assets Generator and retina suffixes are accounted for.";
  if (ruleId === "rendering.cta-mobile-label-review") return "This is paragraph text directly inside a Mobile Instream button. That setup matched a published label omission with a reported point-text repair. It is a review signal, not proof of disappearance; paragraph-text buttons can work in production.";
  if (ruleId === "rendering.shift-enter-soft-return") return "A paragraph with Space After follows a Shift+Enter break, so production may add an unintended gap between these lines.";
  if (ruleId === "copy.unsupported-control-character") return "The copy contains a non-printing character that could affect how it appears.";
  if (ruleId === "copy.replacement-character") return "The export contains U+FFFD, the Unicode replacement character. This means the original glyph was lost in the text data and may render as a black diamond with a question mark.";
  if (ruleId === "copy.spacing") return "The text contains repeated spaces, a tab, or repeated non-breaking spaces.";
  if (ruleId === "copy.line-end-spacing") return "Photoshop exported whitespace before a line ending. This may be intentional layout padding, so it is a low-priority review note.";
  if (ruleId === "copy.spelling") return "The word is not in the dictionary for this copy's language, the English dictionaries, or the custom term lists. Spell check runs in the browser; acronyms, words with internal capitals, URLs and words with digits are skipped.";
  if (ruleId === "copy.spelling-variant") return "Some words exist only in US English and others only in British English, so the copy mixes two spelling conventions.";
  if (ruleId === "copy.punctuation-space-before") return "A space sits between a word and the punctuation mark that follows it.";
  if (ruleId === "copy.punctuation-space-after") return "A punctuation mark runs straight into the next word without a space.";
  if (ruleId === "copy.punctuation-repeated") return "The same punctuation mark is repeated, or a full stop is doubled instead of a three-dot ellipsis.";
  if (ruleId === "copy.punctuation-unbalanced") return "An opening bracket or quotation mark has no closing partner, or the reverse.";
  if (ruleId === "copy.punctuation-spanish-opening") return "Spanish questions and exclamations open with ¿ or ¡, and this sentence has only the closing mark.";
  if (ruleId === "copy.punctuation-french-spacing") return "French typography places a non-breaking space before ; : ! and ?. Some brands drop it, so this is a note.";
  if (ruleId === "copy.punctuation-grammar" || ruleId === "copy.grammar") return "Harper, an on-device English grammar checker, flagged this. It runs in the browser; copy is not sent anywhere. Grammar checks are English-only.";
  if (ruleId === "copy.spelling-language") return "Most distinct words in the copy are unknown to every bundled dictionary, which usually means a language without a dictionary rather than many typos.";
  if (ruleId === "copy.default-placeholder") return "The text matches a common placeholder phrase, such as “Headline goes here” or “Button text.”";
  if (ruleId === "typography.trademark-superscript") return "The ® or ™ mark is not set to Superscript or raised in its Photoshop text style.";
  if (ruleId === "typography.optical-kerning") return "Photoshop Optical kerning is applied here; browsers may space these letters differently.";
  return message;
}

export function makeFinding(partial: FindingDraft): Finding {
  const key = [partial.ruleId, partial.artboard, partial.tab, partial.slide, partial.layerId, partial.title, partial.message]
    .filter(Boolean)
    .join("|");
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  return { ...partial, ...findingGuidance(partial.ruleId, partial.title, partial.message), reason: findingReason(partial.ruleId, partial.message), id: `f-${(hash >>> 0).toString(36)}` };
}
