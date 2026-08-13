import Skeleton, { SkeletonTheme } from 'react-loading-skeleton';
import 'react-loading-skeleton/dist/skeleton.css';
import type { ReactNode } from 'react';
import { useTheme } from '../../hooks/useTheme';

// Кольори підбираємо під фон карток застосунку, а не типові сірі —
// інакше скелетон виглядає як чужий елемент на теплому фоні ProfMax.
const PALETTE = {
  light: { baseColor: '#ede8e0', highlightColor: '#f6f2ec' },
  dark: { baseColor: '#2a2b2c', highlightColor: '#37383a' },
} as const;

export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <AppSkeletonTheme>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '16px' }}>
        {Array.from({ length: count }).map((_, index) => (
          <div key={index} style={{ padding: '12px', borderRadius: '12px' }}>
            <Skeleton height={180} borderRadius={12} />
            <div style={{ marginTop: '12px' }}>
              <Skeleton height={20} width="80%" />
              <Skeleton height={16} width="40%" style={{ marginTop: '8px' }} />
            </div>
          </div>
        ))}
      </div>
    </AppSkeletonTheme>
  );
}

export function AppSkeletonTheme({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const { baseColor, highlightColor } = PALETTE[theme === 'dark' ? 'dark' : 'light'];

  return (
    <SkeletonTheme baseColor={baseColor} highlightColor={highlightColor} borderRadius={12}>
      {children}
    </SkeletonTheme>
  );
}

/** Заглушка під стрічку повідомлень чату: чергуємо свої/чужі бульбашки. */
export function ChatMessagesSkeleton({ count = 6 }: { count?: number }) {
  return (
    <AppSkeletonTheme>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          height: '100%',
          justifyContent: 'space-between', 
          padding: '16px 0',
        }}
      >
        {Array.from({ length: count }).map((_, index) => {
          const isUser = index % 2 === 1;
        
          const widths = ['45%', '65%', '55%', '75%', '35%'];
          const width = widths[index % widths.length];

          return (
            <div
              key={index}
              style={{
                alignSelf: isUser ? 'flex-end' : 'flex-start',
                width,
              }}
            >
              <Skeleton height={48} borderRadius={16} />
            </div>
          );
        })}
      </div>
    </AppSkeletonTheme>
  );
}
