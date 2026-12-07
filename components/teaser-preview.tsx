"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, LoaderCircle, Sparkles, Volume2, VolumeX } from "lucide-react";
import { mobileInstreamMotion } from "@/lib/teaser-layout";
import { orderByMainUnitArtboards } from "@/lib/teaser-order";
import type { TeaserMedia, TeaserPackageLayout, TeaserPackageLayouts } from "@/features/teasers/types";

export type TeaserSize = {
  id: string;
  label: string;
  product: string;
  width: number;
  height: number;
  mainUnit: string;
  kind?: "instream" | "adhesion";
};

const SIZES: TeaserSize[] = [
  { id: "desktop-expandable", label: "970×250", product: "Desktop expandable", width: 970, height: 250, mainUnit: "970x546" },
  { id: "300x250", label: "300×250", product: "Desktop", width: 300, height: 250, mainUnit: "300x250" },
  { id: "300x600", label: "300×600", product: "Desktop", width: 300, height: 600, mainUnit: "300x600" },
  { id: "160x600", label: "160×600", product: "Desktop", width: 160, height: 600, mainUnit: "160x600" },
  { id: "728x90", label: "728×90", product: "Desktop", width: 728, height: 90, mainUnit: "728x90" },
  { id: "desktop-inframe", label: "970×250", product: "Desktop in-frame", width: 970, height: 250, mainUnit: "970x250" },
  { id: "mobile-adhesion", label: "320×50", product: "Mobile adhesion", width: 320, height: 50, mainUnit: "428x622", kind: "adhesion" },
  { id: "mobile-instream", label: "970×546", product: "Mobile instream", width: 970, height: 546, mainUnit: "mobile-instream", kind: "instream" },
];

const MOBILE_INSTREAM_DISPLAY_SCALE = 0.5;

function TeaserWarning({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="teaser-warning finding-row warning" role="status">
    <div className="finding-icon"><AlertTriangle aria-hidden="true" /></div>
    <div className="finding-copy"><div className="finding-title"><strong>{title}</strong></div><p>{children}</p></div>
  </div>;
}

function TeaserCard({ size, media, layout, fit, muted, showBranding, showPrequal, onMute, onOpen, still = false }: {
  size: TeaserSize;
  media: TeaserMedia;
  layout: TeaserPackageLayout | null;
  fit: "cover" | "contain";
  muted: boolean;
  showBranding: boolean;
  showPrequal: boolean;
  onMute: () => void;
  onOpen: () => void;
  /** A still: the first frame, nothing plays and nothing is interactive. */
  still?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const backdropRef = useRef<HTMLVideoElement>(null);
  const generatedInstream = size.kind === "instream" && !media.instreamVideo && Boolean(media.video && media.generatedFrame);
  const video = size.kind === "instream" ? media.instreamVideo || media.video : media.video;
  const poster = size.kind === "instream" ? media.instreamPoster || media.generatedFrame || media.poster : media.poster;
  const effectiveFit = fit;
  const creative = layout?.creative || { top: 0, left: 0, width: size.width, height: size.height };
  const prequal = showPrequal
    ? ((layout?.isi ? layout.prequalWithIsi : layout?.prequal) || layout?.prequal || layout?.prequalWithIsi)
    : null;
  const creativeStyle = {
    top: `${creative.top / size.height * 100}%`,
    left: `${creative.left / size.width * 100}%`,
    width: `${creative.width / size.width * 100}%`,
    height: `${creative.height / size.height * 100}%`,
  };

  useEffect(() => {
    const node = videoRef.current;
    if (!node || still) return;
    const observer = new IntersectionObserver(entries => {
      for (const player of [node, backdropRef.current]) {
        if (!player) continue;
        if (entries[0]?.isIntersecting) void player.play().catch(() => {});
        else player.pause();
      }
    }, { threshold: 0.5 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [video, effectiveFit, showPrequal, still]);

  useEffect(() => { if (videoRef.current) videoRef.current.muted = muted; }, [muted]);

  useEffect(() => {
    const node = videoRef.current;
    if (!node || !generatedInstream || still) return;
    let frame = 0;
    const update = () => {
      const motion = mobileInstreamMotion(node.currentTime, node.duration);
      const target = media.generatedVideoTarget;
      if (target) {
        const scaleX = 1 + (target.width / size.width - 1) * motion.reveal;
        const scaleY = 1 + (target.height / size.height - 1) * motion.reveal;
        const translateX = target.left * motion.reveal;
        const translateY = target.top * motion.reveal;
        node.style.transformOrigin = "left top";
        node.style.transform = `matrix(${scaleX}, 0, 0, ${scaleY}, ${translateX}, ${translateY})`;
      } else {
        node.style.transform = `scale(${motion.scale})`;
      }
      node.dataset.peekPhase = motion.phase;
      frame = window.requestAnimationFrame(update);
    };
    frame = window.requestAnimationFrame(update);
    return () => {
      window.cancelAnimationFrame(frame);
      node.style.removeProperty("transform");
      node.style.removeProperty("transform-origin");
      delete node.dataset.peekPhase;
    };
  }, [generatedInstream, media.generatedVideoTarget, size.height, size.width, video, still]);
  const videoSrc = still && video ? `${video}#t=0.1` : video || undefined;

  const stage = <div className={`teaser-stage teaser-fit-${effectiveFit}${size.kind === "instream" ? " teaser-instream" : ""}`}
      style={{ width: size.width, aspectRatio: `${size.width} / ${size.height}` }}>
      {layout?.isi && layout.disclaimerSrcDoc && <iframe
        className="teaser-isi-frame"
        style={{ top: `${layout.isi.top / size.height * 100}%`, left: `${layout.isi.left / size.width * 100}%`, width: `${layout.isi.width / size.width * 100}%`, height: `${layout.isi.height / size.height * 100}%` }}
        title={`${size.label} ${size.product} Important Safety Information`}
        srcDoc={layout.disclaimerSrcDoc}
        sandbox="allow-same-origin"
      />}
      <div className="teaser-creative" style={creativeStyle}>
        {generatedInstream && media.generatedFrame && <img className="teaser-generated-frame" src={media.generatedFrame} alt="Rendered mobile instream main-unit screen" />}
        {video ? <>
          {effectiveFit === "contain" && !generatedInstream && <video ref={backdropRef} className="teaser-video-backdrop" src={videoSrc} muted autoPlay={!still} loop playsInline aria-hidden="true" tabIndex={-1} />}
          <video ref={videoRef} className={`teaser-video${generatedInstream ? " teaser-generated-video" : ""}`} src={videoSrc} poster={poster || undefined} muted={muted} autoPlay={!still} loop playsInline preload="metadata" onTimeUpdate={event => {
            const backdrop = backdropRef.current;
            if (backdrop && Math.abs(backdrop.currentTime - event.currentTarget.currentTime) > 0.12) backdrop.currentTime = event.currentTarget.currentTime;
          }} />
        </> : <div className="teaser-media-missing">{size.kind === "instream" ? "teaserVideo.mp4 is missing from this package" : "video1.mp4 is missing from this package"}</div>}
        {prequal && <img className="teaser-prequal" src={prequal} alt={`${size.label} pre-qualifier`} />}
        {!still && <button className="teaser-open" type="button" aria-label={`Open ${size.mainUnit} main unit from ${size.label} ${size.product} teaser`} onClick={onOpen} />}
        <div className={`teaser-peel${size.kind === "adhesion" ? " teaser-peel-adhesion" : ""}`}>
          {media.logo ? <div className="teaser-peel-logo"><img src={media.logo} alt="" /></div> : media.peelLogo ? <img className="teaser-peel-logo-art" src={media.peelLogo} alt="" /> : <div className="teaser-peel-logo"><span>Teaser logo missing</span></div>}
          <img className="teaser-peel-frame" src={media.peel || "/teaser-peel-frame.png"} alt="" />
          <div className="teaser-peel-footer"><span className={showBranding ? "" : "teaser-peel-message"}>{showBranding ? "VDX.TV" : size.kind === "adhesion" || size.kind === "instream" ? "TAP TO EXPLORE" : "ROLL OVER TO EXPLORE"}</span>{!still && <button type="button" disabled={!video} aria-label={video ? muted ? `Unmute ${size.label} teaser` : `Mute ${size.label} teaser` : `${size.label} teaser sound unavailable`} onClick={event => { event.stopPropagation(); onMute(); }}>{muted ? <VolumeX /> : <Volume2 />}</button>}</div>
        </div>
      </div>
    </div>;

  if (still) return stage;
  return <article className={`teaser-card teaser-card-${size.id}`}>
    <div className="teaser-card-heading"><strong>{size.label}</strong><span>{size.product}</span></div>
    {size.kind === "instream" ? <div
      className="teaser-stage-viewport-mobile-instream"
      style={{ width: size.width * MOBILE_INSTREAM_DISPLAY_SCALE, height: size.height * MOBILE_INSTREAM_DISPLAY_SCALE }}
    >{stage}</div> : stage}
    <p className="teaser-card-destination">Opens {size.mainUnit} main unit</p>
  </article>;
}

/** The teaser a still stands for: Desktop expandable when the package has it, else the first teaser size. */
export function pickStillTeaserSize(artboards: string[]): TeaserSize | null {
  const sizes = orderByMainUnitArtboards(artboards, SIZES);
  return sizes.find(size => size.id === "desktop-expandable") ?? sizes.find(size => size.kind !== "instream") ?? null;
}

/** One teaser size, drawn as in the Teasers page but held on its first frame. */
export function TeaserStill({ size, media, layouts }: { size: TeaserSize; media: TeaserMedia; layouts: TeaserPackageLayouts }) {
  return <TeaserCard size={size} media={media} layout={layouts[size.label.replace("×", "x")] || null} fit="contain" muted showBranding showPrequal={false} onMute={() => {}} onOpen={() => {}} still />;
}

export function TeaserPreview({ artboards, media, layouts, onOpen, generationStatus = "idle" }: {
  artboards: string[];
  media: TeaserMedia;
  layouts: TeaserPackageLayouts;
  onOpen: (size: string) => void;
  generationStatus?: "idle" | "rendering" | "ready" | "error";
}) {
  const [fit, setFit] = useState<"cover" | "contain">("contain");
  const [unmuted, setUnmuted] = useState<string | null>(null);
  const [showBranding, setShowBranding] = useState(true);
  const [showPrequal, setShowPrequal] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => setShowBranding(value => !value), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const sizes = orderByMainUnitArtboards(artboards, SIZES);
  const mobileInstreamDisplayWidth = (sizes.find(size => size.kind === "instream")?.width || 970) * MOBILE_INSTREAM_DISPLAY_SCALE;
  const hasPrequal = Object.values(layouts).some(layout => layout.prequal || layout.prequalWithIsi);
  const ordered = new Map(sizes.map(size => [size.id, size]));
  const renderCards = (ids: string[]) => ids.flatMap(id => {
    const size = ordered.get(id);
    return size ? [<TeaserCard key={size.id} size={size} media={media} layout={size.kind === "instream" ? null : layouts[size.label.replace("×", "x")] || null} fit={fit} muted={unmuted !== size.id} showBranding={showBranding} showPrequal={showPrequal} onMute={() => setUnmuted(current => current === size.id ? null : size.id)} onOpen={() => onOpen(size.mainUnit)} />] : [];
  });
  const expandableCards = renderCards(["desktop-expandable"]);
  const inframeCards = renderCards(["desktop-inframe"]);
  const mosaicCards = renderCards(["160x600", "300x600", "300x250"]);
  const mobileInstreamCards = renderCards(["mobile-instream"]);
  const bannerCards = renderCards(["728x90"]);
  const adhesionCards = renderCards(["mobile-adhesion"]);
  const instreamReady = generationStatus === "ready" && !media.instreamVideo;
  const showInstreamStatus = generationStatus === "rendering" || instreamReady;
  const mobileInstreamStatus = showInstreamStatus && <div className={`teaser-generation-status${instreamReady ? " ready" : ""}`} role="status">
    {instreamReady ? <Sparkles /> : <LoaderCircle className="spin" />}
    <div>
      <strong>{instreamReady ? "Generated from export.json" : "Generating mobile instream teaser"}</strong>
      <span>{instreamReady ? "The preview uses video1.mp4 and the rendered mobile-instream canvas with a 1s shrink, 1s reveal, and 1s expansion." : "Rendering the exported mobile canvas and building the 3-second peek-a-boo sequence…"}</span>
    </div>
  </div>;

  return <div className="teaser-page">
    <div className="teaser-page-header">
      {hasPrequal && <div className="teaser-fit-control" role="group" aria-label="Pre-qualifier preview"><span>Pre-qual</span><button type="button" className={!showPrequal ? "active" : ""} aria-pressed={!showPrequal} onClick={() => setShowPrequal(false)}>Off</button><button type="button" className={showPrequal ? "active" : ""} aria-pressed={showPrequal} onClick={() => setShowPrequal(true)}>On</button></div>}
      <div className="teaser-fit-control" role="group" aria-label="Teaser video fit"><span>Video fit</span><button type="button" className={fit === "contain" ? "active" : ""} aria-pressed={fit === "contain"} onClick={() => setFit("contain")}>Bokeh ON</button><button type="button" className={fit === "cover" ? "active" : ""} aria-pressed={fit === "cover"} onClick={() => setFit("cover")}>Cropped Teaser</button></div>
    </div>
    {!media.video && <TeaserWarning title="Teaser video missing">This package has no video1.mp4, so its teaser video cannot be previewed.</TeaserWarning>}
    {sizes.some(size => size.kind === "instream") && !media.instreamVideo && generationStatus === "error" && <TeaserWarning title="Mobile instream generation unavailable">The package needs a mobile-instream artboard and video1.mp4, or authored teaserVideo.mp4 and teaserVideo.jpg assets.</TeaserWarning>}
    <div className="teaser-gallery-viewport" role="region" aria-label="Full-size teaser previews; scroll horizontally to view the complete gallery" tabIndex={0}>
      <div className="teaser-gallery">
        {expandableCards}
        {inframeCards}
        {(mosaicCards.length > 0 || mobileInstreamCards.length > 0 || mobileInstreamStatus) && <div className="teaser-gallery-mosaic">
          {mosaicCards}
          {mobileInstreamCards.length > 0
            ? <div className="teaser-gallery-instream-stack" style={{ width: mobileInstreamDisplayWidth }}>{mobileInstreamCards}{mobileInstreamStatus}</div>
            : mobileInstreamStatus}
        </div>}
        {(bannerCards.length > 0 || adhesionCards.length > 0) && <div className="teaser-gallery-secondary">
          {bannerCards}
          {adhesionCards}
        </div>}
      </div>
    </div>
    {!sizes.length && <TeaserWarning title="No teaser sizes found">This package has no supported teaser sizes.</TeaserWarning>}
  </div>;
}
