import { LoaderCircle } from "lucide-react";
import type { StudioSession } from "@/features/studio-session/use-studio-session";

type WorkspaceNavProps = { active: string; session: StudioSession; onSelect: (section: string) => void };

/** The creative's views, in the order a reviewer checks them. */
export function WorkspaceNav({ active, session, onSelect }: WorkspaceNavProps) {
  const { ctvOttWorkflow, teaserWorkflow } = session;
  const showCtv = ctvOttWorkflow.formats.length > 0 || ctvOttWorkflow.status !== "idle";
  const select = (section: string) => section === "ctvOtt" ? session.openCtvOtt() : onSelect(section);
  const items = [
    { id: "overview", label: "Overview" },
    { id: "preview", label: "Main Unit", badge: null },
    { id: "teasers", label: "Teasers", badge: teaserWorkflow.teaserGenerationStatus === "rendering" ? <span className="p-pill"><LoaderCircle className="spin" size={12} aria-hidden="true" />Generating…</span> : null },
    ...(showCtv ? [{ id: "ctvOtt", label: "CTV/OTT", badge: ctvOttWorkflow.status === "rendering" ? <span className="p-pill"><LoaderCircle className="spin" size={12} aria-hidden="true" />Generating…</span> : null }] : []),
  ];
  return <nav className="p-nav" aria-label="Creative views">
    {items.map(item => <button type="button" key={item.id} aria-current={active === item.id ? "page" : undefined} onClick={() => select(item.id)}>
      {item.label}{item.badge}
    </button>)}
  </nav>;
}
