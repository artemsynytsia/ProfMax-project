import Skeleton, { SkeletonTheme } from 'react-loading-skeleton';
import 'react-loading-skeleton/dist/skeleton.css';
import type { ReactNode } from 'react';
import { useTheme } from '../../hooks/useTheme';
import ProductCardSkeleton from '../product/ProductCardSkeleton';
import gridStyles from '../pages/customer/catalog/ProductGrid.module.css';

// Кольори підбираємо під фон карток застосунку, а не типові сірі —
// інакше скелетон виглядає як чужий елемент на теплому фоні ProfMax.
const PALETTE = {
  light: { baseColor: '#ede8e0', highlightColor: '#f6f2ec' },
  dark: { baseColor: '#2a2b2c', highlightColor: '#37383a' },
} as const;

export function AppSkeletonTheme({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const { baseColor, highlightColor } = PALETTE[theme === 'dark' ? 'dark' : 'light'];

  return (
    <SkeletonTheme baseColor={baseColor} highlightColor={highlightColor} borderRadius={12}>
      {children}
    </SkeletonTheme>
  );
}

/** Заглушка під сітку каталогу: картки у формі справжніх, а не просто
 *  сірі прямокутники. Сітку бере той самий CSS-модуль, що й ProductGrid,
 *  тому 3 → 2 → 1 колонка на звуженні лишається однаковою для обох. */
export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <AppSkeletonTheme>
      <div className={gridStyles.grid}>
        {Array.from({ length: count }).map((_, index) => (
          <ProductCardSkeleton key={index} />
        ))}
      </div>
    </AppSkeletonTheme>
  );
}

/** Заглушка під стрічку повідомлень чату: чергуємо свої/чужі бульбашки. */
export function ChatMessagesSkeleton({ count = 3 }: { count?: number }) {
  return (
    <AppSkeletonTheme>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {Array.from({ length: count }).map((_, index) => (
          <div key={index} style={{ alignSelf: index % 2 ? 'flex-end' : 'flex-start', width: '70%' }}>
            <Skeleton height={42} borderRadius={16} />
          </div>
        ))}
      </div>
    </AppSkeletonTheme>
  );
}
