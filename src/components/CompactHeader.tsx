import { useEffect, useRef, useState } from 'react';

/**
 * Große Überschrift im iOS-Stil: Sobald der Seitentitel (erstes h1 in
 * main.page) unter der Leiste verschwindet, blendet oben eine schmale Leiste
 * mit dem Titel ein. Antippen scrollt nach oben. Für Screenreader verborgen,
 * denn die echte Überschrift steht weiter auf der Seite.
 */
export default function CompactHeader() {
  const bar = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [show, setShow] = useState(false);

  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      const h1 = document.querySelector<HTMLElement>('main.page h1');
      const t = (h1?.dataset.compact ?? h1?.textContent ?? '').trim();
      const limit = bar.current?.offsetHeight ?? 44;
      const gone = !!h1 && !!t && h1.getBoundingClientRect().bottom < limit - 6;
      if (gone) setText(t);
      setShow(gone && document.body.style.overflow !== 'hidden');
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    // Tab- oder Ansichtswechsel ohne Scroll-Ereignis
    const root = document.getElementById('root');
    const mo = new MutationObserver(schedule);
    if (root) mo.observe(root, { childList: true, subtree: true });
    check();
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      mo.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const toTop = () => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  };
  return (
    <div ref={bar} className={`compact-header${show ? ' show' : ''}`} aria-hidden="true" onClick={toTop}>
      <span className="compact-title">{text}</span>
    </div>
  );
}
