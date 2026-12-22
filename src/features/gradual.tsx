// Long lists draw their first screens at once and the rest as you scroll.

import { useCallback, useEffect, useRef, useState } from "react";

const PAGE = 40;

/** How many rows to draw. Starts over when `key` changes. */
export function useGradual(key: string) {
  const [state, setState] = useState({ key, shown: PAGE });
  if (state.key !== key) setState({ key, shown: PAGE });
  const showMore = useCallback(() => setState((s) => ({ ...s, shown: s.shown + PAGE })), []);
  return { shown: state.shown, showMore };
}

/** Sits after the last drawn row and asks for more before it scrolls into view. */
export function More({ left, show }: { left: number; show: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (left <= 0 || !ref.current) return;
    // Made again after every page, so a tall window keeps filling.
    const seen = new IntersectionObserver((e) => e[0].isIntersecting && show(), { root: ref.current.closest("main"), rootMargin: "900px" });
    seen.observe(ref.current);
    return () => seen.disconnect();
  }, [left, show]);
  if (left <= 0) return null;
  return <button ref={ref} type="button" onClick={show} className="block w-full cursor-pointer py-3 text-center text-[0.85rem] text-muted">Show {left} more</button>;
}
