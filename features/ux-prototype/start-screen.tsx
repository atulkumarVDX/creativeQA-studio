import { useState } from "react";
import { CircleAlert, Info, LoaderCircle, Upload } from "lucide-react";
import { MAX_PACKAGE_SIZE_BYTES } from "@/config/package";

type StartScreenProps = {
  loading: boolean;
  error: string;
  onChoose: () => void;
  onDropFile: (file: File | undefined) => void;
};

const STEPS = [
  { title: "Open the ZIP", text: "Checks run automatically in about a minute." },
  { title: "Review the creative", text: "Click through it like the live ad. Issues are pinned on it." },
  { title: "Decide and share", text: "Mark each issue, then download the report." },
];
const LIMIT_MB = Math.round(MAX_PACKAGE_SIZE_BYTES / 1024 / 1024);

/** First screen: one obvious action and what happens next (approved canvas, board 1). */
export function StartScreen({ loading, error, onChoose, onDropFile }: StartScreenProps) {
  const [over, setOver] = useState(false);
  if (loading) {
    return <section className="p-start" role="status">
      <LoaderCircle className="spin" aria-hidden="true" />
      <h1>Opening your package…</h1>
      <p className="p-muted">Reading the layers and running the checks. This usually takes about a minute.</p>
    </section>;
  }
  return <section className="p-start">
    <div className="p-start-lead">
      <h1>Ship every creative with confidence</h1>
      <p>Catch copy, asset and layout issues before handoff. Drop in your export ZIP and review the live creative in about a minute, with every issue pinned right where it appears.</p>
    </div>
    <div className={`p-drop${over ? " over" : ""}`}
      onDragOver={event => { event.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={event => { event.preventDefault(); setOver(false); onDropFile(event.dataTransfer.files?.[0]); }}>
      <span className="p-drop-icon" aria-hidden="true"><Upload /></span>
      <strong className="p-drop-title">Drop the export ZIP here</strong>
      <span className="p-muted">or</span>
      <button type="button" className="p-btn primary large" onClick={onChoose}>Choose ZIP file</button>
      <span className="p-muted p-small">Up to {LIMIT_MB} MB · Must contain export.json</span>
    </div>
    {error && <div className="p-alert" role="alert"><CircleAlert aria-hidden="true" /><span>{error}</span></div>}
    <ol className="p-steps">
      {STEPS.map((step, index) => <li key={step.title}><span className="p-step-no" aria-hidden="true">{index + 1}</span>
        <span><strong>{step.title}</strong><br /><span className="p-muted">{step.text}</span></span></li>)}
    </ol>
    <p className="p-note"><Info aria-hidden="true" />Files never leave your browser. Review marks are saved on this device and come back when you reopen the same ZIP.</p>
  </section>;
}
