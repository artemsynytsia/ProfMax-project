import frames from './handleFrames.json';

interface Props { src: string; alt: string; onError: () => void }

export default function HandlePhoto({ src, alt, onError }: Props) {
  const path = new URL(src, window.location.origin).pathname;
  const frame = (frames as Record<string, number[]>)[path];
  if (!frame) return <img src={src} alt={alt} loading="lazy" onError={onError} />;
  const [width, height, left, top, right, bottom] = frame;
  return (
    <svg role="img" aria-label={alt} viewBox="0 0 160 160">
      <svg x="8" y="8" width="144" height="144"
        viewBox={[left, top, right - left, bottom - top].join(' ')} preserveAspectRatio="xMidYMid meet">
        <image href={src} width={width} height={height} onError={onError} />
      </svg>
    </svg>
  );
}
