import { Check, MoreVertical } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Theme } from "@/features/studio-session/use-studio-session";
import { PREVIEW_VERSION } from "@/features/studio-session/studio-config";

type PrototypeHeaderProps = {
  hasPackage: boolean;
  captureBusy: boolean;
  auditReady: boolean;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
  onDownloadReport: () => void;
  onScreenshots: () => void;
  onRunAudit: () => void;
  onReplace: () => void;
  onFeedback: () => void;
};

/** App name, build and the app menu: every package-wide action lives in the menu (approved canvas). */
export function PrototypeHeader(props: PrototypeHeaderProps) {
  const { hasPackage, captureBusy, auditReady, theme } = props;
  return <header className="p-header">
    <div className="p-brand">
      <span className="p-brand-mark" aria-hidden="true"><Check /></span>
      <span className="p-brand-name">
        <strong>Turbo QA Studio</strong>
        <span className="p-build" title="Preview engine build">Build {PREVIEW_VERSION}</span>
      </span>
    </div>
    <span className="p-spacer" />
    <DropdownMenu>
      <DropdownMenuTrigger asChild><button type="button" className="p-btn icon p-menu-trigger" aria-label="App menu"><MoreVertical /></button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="p-menu">
        {hasPackage && <>
          <DropdownMenuItem onSelect={props.onDownloadReport}>Download report</DropdownMenuItem>
          <DropdownMenuItem disabled={captureBusy} onSelect={props.onScreenshots}>Screenshots and review PDF</DropdownMenuItem>
          <DropdownMenuItem disabled={!auditReady} onSelect={props.onRunAudit} className="p-menu-split">
            Run layout audit <span className="p-pill fyi">{auditReady ? "Beta" : "Preparing…"}</span>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={captureBusy} onSelect={props.onReplace}>Replace ZIP…</DropdownMenuItem>
        </>}
        <DropdownMenuItem onSelect={props.onFeedback}>Report feedback</DropdownMenuItem>
        <DropdownMenuSeparator />
        <div className="p-menu-split p-menu-row">
          <span>Theme</span>
          <span className="p-seg" role="group" aria-label="Theme">
            {(["dark", "light"] as const).map(value => <button type="button" key={value} aria-pressed={theme === value} onClick={() => props.onThemeChange(value)}>{value === "dark" ? "Dark" : "Light"}</button>)}
          </span>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  </header>;
}
