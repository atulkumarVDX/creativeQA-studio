import { useCallback, useEffect, useMemo, useState, type RefObject } from "react";
import type { Finding } from "@/lib/qa-engine";
import type { FindingIssue } from "@/features/findings/issue-model";
import { buildIssuePins, issuesInView, issueTarget, numberIssues, pinKeysOf, pinLabel } from "@/features/findings/issue-pins";
import type { ReviewMark, ReviewMarks } from "@/features/findings/review-marks";
import { nextOpenIssue, stepIssue } from "@/features/findings/review-queue";
import { useReviewBridge, type ReviewKey } from "@/features/review-panel/use-review-bridge";

export type ReviewPane = "findings" | "component";

type ReviewPanelOptions = {
  iframeRef: RefObject<HTMLIFrameElement | null>;
  bridgeToken: string;
  active: boolean;
  issues: FindingIssue[];
  marks: ReviewMarks;
  setMark: (issueId: string, mark: ReviewMark | null) => void;
  clearMarks: () => void;
  onOpenFinding: (finding: Finding) => void;
};

export function useReviewPanel({ iframeRef, bridgeToken, active, issues, marks, setMark, clearMarks, onOpenFinding }: ReviewPanelOptions) {
  const [open, setOpen] = useState(true);
  const [pane, setPane] = useState<ReviewPane>("findings");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [elementKey, setElementKey] = useState<string | null>(null);
  const [showPins, setShowPins] = useState(true);
  const [inspecting, setInspecting] = useState(false);
  const [inspectedLayerId, setInspectedLayerId] = useState<number | null>(null);
  const numbered = useMemo(() => numberIssues(issues), [issues]);

  // Each issue is reached from the pin, the list or the keyboard alike.
  const select = useCallback((issueId: string | null) => {
    setSelectedId(issueId);
    setPane("findings");
    setOpen(true);
  }, []);

  const bridge = useReviewBridge({
    iframeRef,
    bridgeToken,
    onPinSelect: key => pinSelected(key),
    onInspectLayer: layerId => { setInspectedLayerId(layerId); setPane("component"); setOpen(true); },
    onReviewKey: key => handleKey(key),
  });
  const { view, visibleKeys, sendPins, showState } = bridge;

  const inView = useMemo(() => issuesInView(numbered, view), [numbered, view]);
  const listed = useMemo(() => elementKey ? inView.filter(issue => pinKeysOf(issue, view).includes(elementKey)) : inView, [elementKey, inView, view]);
  const pins = useMemo(() => buildIssuePins(inView, view, marks), [inView, view, marks]);
  const selected = numbered.find(issue => issue.id === selectedId) || null;
  const selectedKeys = useMemo(() => selected ? pinKeysOf(selected, view) : elementKey ? [elementKey] : [], [elementKey, selected, view]);
  const titles = useMemo(() => new Map(numbered.map(issue => [issue.id, issue.title])), [numbered]);

  useEffect(() => {
    sendPins({
      pins: active ? pins.map(pin => ({
        key: pin.key, layerId: pin.layerId, label: pinLabel(pin), reviewed: pin.reviewed,
        severity: pin.severity === "error" ? "error" : "warning",
        title: pin.issueIds.length === 1 ? `${pin.numbers[0]}. ${titles.get(pin.issueIds[0])}` : `${pin.issueIds.length} issues on this element`,
      })) : [],
      visible: showPins,
      selectedKeys: active ? selectedKeys : [],
      inspect: active && inspecting && pane === "component",
      inspectedLayerId: active && pane === "component" ? inspectedLayerId : null,
    });
  }, [active, inspectedLayerId, inspecting, pane, pins, selectedKeys, sendPins, showPins, titles]);

  /**
   * Bring an issue's element on screen: switch tab and slide in the current
   * view, or open its size; package-level issues live in Compare.
   */
  const reveal = useCallback((issue: FindingIssue) => {
    if (!issue.sizes.length) { showState({ mode: "compare" }); return; }
    const target = issuesInView([issue], view).length ? issueTarget(issue, view) : null;
    if (target) { showState({ tab: target.tab, slide: target.slide }); return; }
    const elsewhere = issue.findings.find(finding => finding.layerId != null && finding.artboard);
    if (elsewhere) onOpenFinding(elsewhere);
  }, [onOpenFinding, showState, view]);

  /** Select an issue from the list, the keyboard or the Findings page, and show it. */
  const openIssue = useCallback((issueId: string | null) => {
    const issue = issueId ? numbered.find(item => item.id === issueId) : undefined;
    if (issue && !listed.some(item => item.id === issue.id)) setElementKey(null);
    select(issue?.id ?? null);
    if (issue) reveal(issue);
  }, [listed, numbered, reveal, select]);

  function pinSelected(key: string) {
    const pin = pins.find(item => item.key === key);
    if (!pin) return;
    if (pin.issueIds.length === 1) { setElementKey(null); select(pin.issueIds[0]); return; }
    setElementKey(key);
    select(null);
  }

  const mark = useCallback((issueId: string, value: ReviewMark | null) => {
    setMark(issueId, value);
    if (!value || issueId !== selectedId) return;
    openIssue(nextOpenIssue(listed, { ...marks, [issueId]: value }, issueId));
  }, [listed, marks, openIssue, selectedId, setMark]);

  function handleKey(key: ReviewKey) {
    if (key === "j" || key === "k") { openIssue(stepIssue(listed, selectedId, key === "j" ? 1 : -1)); return; }
    // I and D set a mark (the buttons toggle), so a repeated key cannot undo it.
    if ((key === "i" || key === "d") && selected) { mark(selected.id, key === "i" ? "intentional" : "to-designer"); return; }
    if (key === "escape") {
      if (selectedId) setSelectedId(null);
      else if (elementKey) setElementKey(null);
      else if (inspecting) setInspecting(false);
    }
  }

  const onScreen = selected ? pinKeysOf(selected, view).some(key => visibleKeys.has(key)) : false;

  return {
    open, setOpen, pane, setPane, view, numbered, inView, listed, selected, onScreen, elementKey,
    showPins, setShowPins, inspecting, setInspecting, inspectedLayerId, marks, clearMarks,
    select, openIssue, clearElement: () => setElementKey(null), mark, handleKey, reveal,
  };
}

export type ReviewPanelState = ReturnType<typeof useReviewPanel>;
