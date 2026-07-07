import { useEffect, useMemo, useRef, useState } from 'react';
import { computeWordCloudLayout } from '../lib/wordCloudLayout.js';

const PALETTE = [
  '#0f766e', '#2563eb', '#9333ea', '#db2777', '#ea580c', '#16a34a', '#047857', '#0ea5e9', '#7c3aed', '#ef4444'
];

function normalizeKeywords(keywords) {
  return keywords.map((item, index) => ({
    label: item.text,
    count: item.count,
    color: PALETTE[index % PALETTE.length]
  }));
}

function useResizeObserver(ref) {
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    function updateSize() {
      const rect = element.getBoundingClientRect();
      setSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
    }
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return size;
}

export default function WordCloud({ keywords, shape = 'ellipse', rotationMode = 'mixed', seed = 1234 }) {
  const wrapperRef = useRef(null);
  const size = useResizeObserver(wrapperRef);
  const words = useMemo(() => normalizeKeywords(keywords), [keywords]);
  const layout = useMemo(() => {
    if (!size.width || !size.height) return [];
    return computeWordCloudLayout({ words, width: size.width, height: size.height, shape, rotationMode, seed });
  }, [words, size.width, size.height, shape, rotationMode, seed]);

  return (
    <section className="cloud-card">
      <div className="cloud-meta">
        <div>
          <strong>Mapa de Palavras-Chave Consolidado</strong>
          <p>50 grupos semânticos · Keywords de autores · indexação · 464 artigos</p>
        </div>
        <div className="cloud-badges">
          <span className="cloud-badge">Elipse</span>
          <span className="cloud-badge active">Misto</span>
          <span className="cloud-badge">Horizontal</span>
        </div>
      </div>
      <div ref={wrapperRef} className="cloud-canvas">
        {layout.map((word) => (
          <span
            key={`${word.label}-${word.count}`}
            className="cloud-word"
            style={{
              left: `${word.x}px`,
              top: `${word.y}px`,
              fontSize: `${word.fontSize}px`,
              color: word.color,
              transform: `translate(-50%, -50%) rotate(${word.rotation}deg)`,
              whiteSpace: 'nowrap'
            }}
          >
            {word.label}
          </span>
        ))}
      </div>
    </section>
  );
}
