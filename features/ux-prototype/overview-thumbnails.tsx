import { Play } from "lucide-react";
import { pickStillTeaserSize, TeaserStill } from "@/components/teaser-preview";
import type { TeaserMedia, TeaserPackageLayouts } from "@/features/teasers/types";
import { FitBox } from "@/features/ux-prototype/fit-box";
import type { MainUnitThumbnail } from "@/features/ux-prototype/use-main-unit-thumbnail";

/** The capture frame's own size: room for a 970-wide ad at 1×. */
const FRAME_WIDTH = 1200;
const FRAME_HEIGHT = 760;
const SANDBOX = "allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads";

export function PlayBadge() {
  return <span className="p-thumb-play" aria-hidden="true"><Play /></span>;
}

/** A still fitted into the card, with the same still blurred behind it to fill the rest (as the teaser bokeh). */
export function BlurredStill({ src, dim = false }: { src: string; dim?: boolean }) {
  return <>
    {/* eslint-disable-next-line @next/next/no-img-element -- Vite app: the still is a local data URL. */}
    <img src={src} alt="" className="p-thumb-backdrop" aria-hidden="true" />
    {/* eslint-disable-next-line @next/next/no-img-element -- Vite app: the still is a local data URL. */}
    <img src={src} alt="" className={`p-thumb-contain${dim ? " p-thumb-dim" : ""}`} />
  </>;
}

/** The Main Unit card's picture: the still once taken, until then the live capture frame. */
export function MainUnitThumb({ thumbnail, fallback }: { thumbnail: MainUnitThumbnail; fallback: string }) {
  const { snapshot, frameKey, srcDoc, frameRef } = thumbnail;
  // The box has the snapshot's own shape (Desktop Expandable 970x546), so the still fills it.
  // eslint-disable-next-line @next/next/no-img-element -- Vite app: the still is a local data URL.
  if (snapshot) return <img src={snapshot.dataUrl} alt="" className="p-thumb-fill" />;
  if (!frameKey) return <span className="p-thumb-note">Main Unit · {fallback}</span>;
  return <>
    <FitBox width={FRAME_WIDTH} height={FRAME_HEIGHT} className="p-thumb-dim">
      <iframe key={frameKey} ref={frameRef} title="Main Unit snapshot" srcDoc={srcDoc} sandbox={SANDBOX} tabIndex={-1} width={FRAME_WIDTH} height={FRAME_HEIGHT} className="p-thumb-frame" />
    </FitBox>
    <span className="p-thumb-over"><span className="p-indeterminate" aria-hidden="true"><span /></span></span>
  </>;
}

/** The Teaser card's picture: the chosen teaser size held on its first frame, blurred behind to fill the card. */
export function TeaserThumb({ artboards, media, layouts }: { artboards: string[]; media: TeaserMedia; layouts: TeaserPackageLayouts }) {
  const size = pickStillTeaserSize(artboards);
  if (!size) return <span className="p-thumb-note">Teaser preview</span>;
  return <>
    <FitBox width={size.width} height={size.height} mode="cover" className="p-thumb-backdrop"><TeaserStill size={size} media={media} layouts={layouts} /></FitBox>
    <FitBox width={size.width} height={size.height}><TeaserStill size={size} media={media} layouts={layouts} /></FitBox>
    <PlayBadge />
  </>;
}
