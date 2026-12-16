"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Gender } from "@/lib/custom-made";
import { garmentFit } from "@/lib/garment-fit";
import type { GarmentTemplate } from "@/lib/garments";
import { loadStudioImage } from "./GarmentCanvas";

export function GarmentThumbnail({ template, gender, alt, className }: {
  template: GarmentTemplate;
  gender: Gender;
  alt: string;
  className: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fit = useMemo(() => garmentFit(template, gender), [template, gender]);
  const [failed, setFailed] = useState(false);
  const height = 192;
  const width = Math.round(height * template.w / template.h);

  useEffect(() => {
    const target = canvas.current;
    if (!fit || !target) return;
    let cancelled = false;
    // Sample a small copy of the photo without preparing full-size fabric
    // and lighting masks for every unselected style in the picker.
    loadStudioImage(template.image).then((img) => {
      if (cancelled) return;
      const ctx = target.getContext("2d", { willReadFrequently: true })!;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const source = new Uint32Array(ctx.getImageData(0, 0, width, height).data.buffer);
      const frame = ctx.createImageData(width, height);
      const pixels = new Uint32Array(frame.data.buffer);
      for (let y = 0; y < height; y++) {
        const sourceX = fit((y + 0.5) / height);
        for (let x = 0; x < width; x++) {
          const sx = Math.floor(sourceX((x + 0.5) / width) * width);
          pixels[y * width + x] = source[y * width + Math.max(0, Math.min(width - 1, sx))];
        }
      }
      ctx.putImageData(frame, 0, 0);
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [template.image, fit, width]);

  if (!fit || failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={template.image} alt={alt} loading="lazy" className={className} />;
  }
  return <canvas ref={canvas} width={width} height={height} className={className}
    role={alt ? "img" : undefined} aria-label={alt || undefined} aria-hidden={!alt} />;
}
