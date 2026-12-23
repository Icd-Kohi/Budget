import { t } from '../lib/i18n.js';
import { useLayoutEffect, useRef } from 'react';
export default function Tabs({ options, value, onChange, label }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const node = ref.current;
    function update() {
      const active = node.querySelector('[aria-pressed=true]');
      const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = active;
      Object.assign(node.firstElementChild.style, {
        transform: `translate(${x}px,${y + h - 2}px)`,
        width: w + 'px',
      });
    }
    update();
    const observer = new ResizeObserver(update);
    for (const el of [node, ...node.querySelectorAll('button')]) observer.observe(el);
    return () => observer.disconnect();
  }, [value]);
  return (
    <div ref={ref} className="tabs" role="group" aria-label={label}>
      <i aria-hidden="true" />
      {options.map((o) => (
        <button key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {t(o.label)}
        </button>
      ))}
    </div>
  );
}
