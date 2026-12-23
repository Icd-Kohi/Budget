import { t } from '../lib/i18n.js';
import { useEffect, useRef, useState } from 'react';
import { createFlow } from '../lib/inkFlow';

export default function Ink() {
  const ref = useRef(null);
  const playback = useRef(null);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const el = ref.current;
    const parent = el.parentNode;
    const ctx = el.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let flow, frame, last, pointer;
    let frozen = false,
      visible = false;

    function draw(now) {
      frame = requestAnimationFrame(draw);
      const elapsed = now - last;
      if (elapsed < 1000 / 60 - 1) return;
      last = now;
      if (pointer) {
        flow.disturb(pointer.x, pointer.y, pointer.force);
        pointer = null;
      }
      flow.advance(Math.min(0.065, elapsed / 1000) * 0.78);
      ctx.putImageData(flow.render(), 0, 0);
    }
    function stop() {
      cancelAnimationFrame(frame);
      frame = null;
      pointer = null;
    }
    function sync() {
      stop();
      if (!flow || !visible || document.hidden || reduced.matches || frozen) return;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    }
    function resize() {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      const scale = Math.min(devicePixelRatio, 1.6, Math.sqrt(860000 / (w * h)));
      const width = Math.round(w * scale),
        height = Math.round(h * scale);
      if (flow && width === el.width && height === el.height) return;
      el.width = width;
      el.height = height;
      flow = createFlow(width, height);
      ctx.putImageData(flow.render(), 0, 0);
      sync();
    }
    function touch(e) {
      if (!frame || e.target.closest('button')) return;
      const rect = el.getBoundingClientRect();
      pointer = {
        x: ((e.clientX - rect.left) * el.width) / rect.width,
        y: ((e.clientY - rect.top) * el.height) / rect.height,
        force: e.type === 'pointerdown' ? 1.2 : Math.max(pointer?.force || 0, 0.09),
      };
    }
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    const ro = new ResizeObserver(resize);
    io.observe(el);
    ro.observe(el);
    parent.addEventListener('pointermove', touch);
    parent.addEventListener('pointerdown', touch);
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync);
    playback.current = (value) => {
      frozen = value;
      sync();
    };
    return () => {
      stop();
      playback.current = null;
      io.disconnect();
      ro.disconnect();
      parent.removeEventListener('pointermove', touch);
      parent.removeEventListener('pointerdown', touch);
      document.removeEventListener('visibilitychange', sync);
      reduced.removeEventListener('change', sync);
    };
  }, []);
  useEffect(() => playback.current?.(paused), [paused]);
  const label = paused ? t('Retomar animação') : t('Pausar animação');
  return (
    <>
      <canvas aria-hidden="true" ref={ref} />
      <button
        type="button"
        className="wave-toggle"
        aria-label={label}
        title={label}
        onClick={() => setPaused(!paused)}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d={paused ? 'M4 2L14 8 4 14Z' : 'M4 2h2v12H4zm6 0h2v12h-2z'} />
        </svg>
      </button>
    </>
  );
}
