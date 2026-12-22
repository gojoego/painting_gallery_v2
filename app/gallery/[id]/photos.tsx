'use client';

/* eslint-disable @next/next/no-img-element */
import { useState } from 'react';

export function Photos({ id, title, images }: { id: string; title: string; images: string[] }) {
  const [current, setCurrent] = useState(0);
  const index = current < images.length ? current : 0;
  const source = (n: number) => images[n] ? `/artwork/${id}?photo=${images[n]}` : `/artwork/${id}`;
  return (
    <div>
      <div className="detail-canvas">
        <img src={source(index)} alt={`${title}, photograph ${index + 1}`} />
      </div>
      {images.length > 1 && (
        <div className="mt-4 flex flex-wrap gap-3" role="group" aria-label="Choose photograph">
          {images.map((image, n) => (
            <button key={image} type="button" aria-label={`Photograph ${n + 1} of ${images.length}`}
              aria-pressed={index === n} onClick={() => setCurrent(n)}
              className="size-16 bg-[#efeee7] p-1 aria-pressed:ring-2 aria-pressed:ring-[#676c46]">
              <img loading="lazy" className="size-full object-contain" src={source(n)} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
