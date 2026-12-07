import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

type FitBoxProps = { width: number; height: number; mode?: "contain" | "cover"; className?: string; children: ReactNode };

/** Draws its content at its own size, scaled to fit (or cover) the box and centred. */
export function FitBox({ width, height, mode = "contain", className = "", children }: FitBoxProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => {
      const box = node.getBoundingClientRect();
      const x = box.width / width, y = box.height / height;
      setScale(mode === "cover" ? Math.max(x, y) : Math.min(x, y));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [width, height, mode]);
  return <span ref={ref} className={`p-fit ${className}`} aria-hidden="true">
    <span className="p-fit-inner" style={{ width, height, transform: `translate(-50%, -50%) scale(${scale})` }}>{children}</span>
  </span>;
}
