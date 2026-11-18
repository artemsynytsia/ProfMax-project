import { useEffect, useState } from 'react';
import PhotoViewer from '../../../shared/PhotoViewer';
import type { ViewerItem } from '../../../shared/PhotoViewer';

import vportePhotos from './vporteFullPhotos.json';
type PhotoMap = Record<string, string>;
const vporte: PhotoMap = vportePhotos;
let cached: PhotoMap | undefined;

export default function DoorImageViewer(props: {
  items: ViewerItem[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  label: string;
}) {
  const [originals, setOriginals] = useState(cached);
  const isGrand = props.items.some(item => item.url.startsWith('/grand-vd/'));
  useEffect(() => {
    if (!isGrand || originals) return;
    let mounted = true;
    import('./grandFullPhotos.json').then(({default: files}) => {
      cached = files;
      if (mounted) setOriginals(files);
    }).catch(() => { /* The catalogue image remains available. */ });
    return () => { mounted = false; };
  }, [isGrand, originals]);
  const items = props.items.map(item => ({ ...item, url: originals?.[item.url] ?? vporte[item.url] ?? item.url }));
  return <PhotoViewer {...props} items={items} />;
}
