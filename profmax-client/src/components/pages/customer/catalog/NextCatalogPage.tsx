import { useEffect, useRef, type ButtonHTMLAttributes } from 'react';

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  onMore: () => void;
  automatic?: boolean;
}

export default function NextCatalogPage({ onMore, automatic = true, disabled, ...button }: Props) {
  const ref = useRef<HTMLButtonElement>(null);
  const requested = useRef(false);
  const action = useRef(onMore);
  useEffect(() => { action.current = onMore; }, [onMore]);

  function requestPage() {
    if (requested.current) return;
    requested.current = true;
    action.current();
  }

  useEffect(() => {
    const target = ref.current;
    if (!target || disabled) return;
    requested.current = false;
    if (!automatic || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) requestPage();
    }, { rootMargin: '0px 0px 320px 0px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [automatic, disabled]);

  return <button {...button} ref={ref} type="button" disabled={disabled} onClick={requestPage} />;
}
