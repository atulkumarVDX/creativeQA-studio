import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(path) {
  const output = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const loaded = { exports: {} };
  new Function("exports", "module", output)(loaded.exports, loaded);
  return loaded.exports;
}
const { buildIssues, filterIssues, countBuckets, getIssueFacets } = load("features/findings/issue-model.ts");
const { parseReviewMarks, reviewProgress, reviewReport, reviewMarksStorageKey, saveReviewMarks } = load("features/findings/review-marks.ts");
const { diffWords } = load("features/findings/word-diff.ts");

const SIZES = ["970x250", "300x600", "300x250"];
const finding = (overrides = {}) => ({
  id: Math.random().toString(36), ruleId: "typography.optical-kerning", severity: "info", confidence: "high",
  title: "Letter spacing may look different.", message: "This copy uses Optical kerning: “Learn more”.",
  category: "Typography", suggestedFix: "Use Metrics.", reason: "Optical", ...overrides,
});
const ALL = { query: "", bucket: "all", category: "all", tab: "all", size: "all" };

test("merges the same problem on several sizes into one issue with ordered sizes", () => {
  const issues = buildIssues([
    finding({ artboard: "300x250", tab: "tab1", layerId: 3 }),
    finding({ artboard: "970x250", tab: "tab1", layerId: 1 }),
    finding({ artboard: "300x600", tab: "tab1", layerId: 2, message: "This copy uses Optical kerning: “Other”." }),
  ], SIZES);
  assert.equal(issues.length, 2);
  assert.deepEqual(issues[0].sizes, ["970x250", "300x250"]);
  assert.equal(issues[0].findings.length, 2);
});

test("merges by issue key even when per-size messages differ, and size names never split an issue", () => {
  const issues = buildIssues([
    finding({ ruleId: "assets.image-stretched", severity: "warning", artboard: "300x250", message: "12% wider", issueKey: "image-stretched|tab1|hero" }),
    finding({ ruleId: "assets.image-stretched", severity: "warning", artboard: "300x600", message: "40% wider", issueKey: "image-stretched|tab1|hero" }),
    finding({ ruleId: "consistency.separate-design", artboard: "300x250", message: "Most copy on 300x250 is unique" }),
    finding({ ruleId: "consistency.separate-design", artboard: "300x600", message: "Most copy on 300x600 is unique" }),
  ], SIZES);
  assert.deepEqual(issues.map(issue => [issue.ruleId, issue.sizes.length]), [["assets.image-stretched", 2], ["consistency.separate-design", 2]]);
});

test("an issue takes its most serious severity and sorts Must fix first", () => {
  const issues = buildIssues([
    finding({ ruleId: "x.note", severity: "info", artboard: "300x250" }),
    finding({ ruleId: "consistency.copy-variant", severity: "warning", artboard: "300x250", issueKey: "k" }),
    finding({ ruleId: "consistency.copy-variant", severity: "error", artboard: "300x600", issueKey: "k", title: "Numbers differ" }),
  ], SIZES);
  assert.equal(issues[0].bucket, "fix");
  assert.equal(issues[0].title, "Numbers differ");
  assert.deepEqual(countBuckets(issues), { fix: 1, check: 0, fyi: 1 });
});

test("issue ids are stable between runs so saved marks reattach", () => {
  const make = () => buildIssues([finding({ artboard: "300x250", tab: "tab1" })], SIZES)[0].id;
  assert.equal(make(), make());
});

test("issue filters combine bucket, size, tab, category and text search", () => {
  const issues = buildIssues([
    finding({ artboard: "300x250", tab: "tab1" }),
    finding({ ruleId: "consistency.font", severity: "warning", category: "Cross-size typography", artboard: "300x600", tab: "tab2", issueKey: "font|tab2|a|b", comparison: { expected: "Roboto", actual: "Myriad", expectedSizes: ["970x250"] } }),
  ], SIZES);
  assert.equal(filterIssues(issues, { ...ALL, bucket: "check" }).length, 1);
  assert.equal(filterIssues(issues, { ...ALL, size: "300x250" })[0].ruleId, "typography.optical-kerning");
  assert.equal(filterIssues(issues, { ...ALL, query: "MYRIAD" }).length, 1);
  assert.equal(filterIssues(issues, { ...ALL, tab: "tab2", category: "Typography" }).length, 0);
  assert.deepEqual(getIssueFacets(issues).tabs, ["tab1", "tab2"]);
});

test("review marks parse safely and progress counts only Must fix and Check", () => {
  assert.deepEqual(parseReviewMarks("not json"), {});
  assert.deepEqual(parseReviewMarks('{"a":"intentional","b":"bogus","c":"to-designer"}'), { a: "intentional", c: "to-designer" });
  const issues = buildIssues([
    finding({ artboard: "300x250" }),
    finding({ ruleId: "r.check", severity: "warning", artboard: "300x250", issueKey: "1" }),
    finding({ ruleId: "r.fix", severity: "error", artboard: "300x250", issueKey: "2" }),
  ], SIZES);
  const marks = { [issues[0].id]: "to-designer" };
  assert.deepEqual(reviewProgress(issues, marks), { total: 2, reviewed: 1, toDesigner: 1 });
  const report = reviewReport(issues, marks);
  assert.equal(report.issues.length, 3);
  assert.equal(report.issues[0].mark, "to-designer");
  assert.equal(reviewMarksStorageKey("a.zip", 10), "tqa:review-marks:v1:a.zip:10");
});

test("saving no marks removes the package entry; storage errors are reported, not thrown", () => {
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
  assert.equal(saveReviewMarks(storage, "k", { a: "intentional" }), true);
  assert.equal(store.get("k"), '{"a":"intentional"}');
  assert.equal(saveReviewMarks(storage, "k", {}), true);
  assert.equal(store.has("k"), false, "Reset marks leaves no empty record behind");
  const full = { setItem() { throw new Error("QuotaExceededError"); }, removeItem() {} };
  assert.equal(saveReviewMarks(full, "k", { a: "to-designer" }), false);
});

test("word diff highlights only the changed words", () => {
  const diff = diffWords("Take 80 mg daily", "Take 50 mg daily");
  assert.deepEqual(diff.actual.filter(part => part.changed).map(part => part.text), ["50"]);
  assert.deepEqual(diff.expected.filter(part => part.changed).map(part => part.text), ["80"]);
  assert.equal(diff.actual.map(part => part.text).join(""), "Take 50 mg daily");
});
