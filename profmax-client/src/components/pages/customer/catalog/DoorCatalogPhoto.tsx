import DoorPhoto from '../../../product/DoorPhoto';
import knownFrames from './doorCatalog.frames';

// These supplier originals have verified plain white outer margins. Keep the
// original files; align their visible frames using proportional SVG geometry.
const frames: Record<string, number[]> = knownFrames;
export default function DoorCatalogPhoto({ src, alt, onError }: { src: string; alt: string; onError: () => void }) {
  const key = src.split(/[?#]/)[0].split('/').pop() ?? '';
  const frame = frames[key];
  if (!frame) return <DoorPhoto src={src} alt={alt} onError={onError} />;
  const [width, height, left, top, right, bottom] = frame;
  const scale = Math.min(240 / (bottom - top), 160 / (right - left));
  const visibleWidth = (right - left) * scale;
  const visibleHeight = (bottom - top) * scale;
  return <svg role="img" aria-label={alt} width="100%" height="100%" viewBox="0 0 176 272" preserveAspectRatio="xMidYMid meet">
    <image href={src} x={(176 - visibleWidth) / 2 - left * scale} y={(272 - visibleHeight) / 2 - top * scale} width={width * scale} height={height * scale} onError={onError} />
  </svg>;
}
