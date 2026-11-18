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

/**
 * Заглушка під СПИСОК ЛЮДЕЙ: обличчя, імʼя, рядок під ним.
 *
 * Окремо від ChatMessagesSkeleton, і це не дрібниця. Доти, поки треди
 * їхали з сервера, менеджер бачив заглушку бульбашок — тобто форму
 * РОЗМОВИ там, де за секунду зʼявиться перелік клієнтів. Скелетон, що
 * показує не те, що приїде, гірший за його відсутність: він обіцяє
 * інший екран.
 *
 * Той самий компонент годиться переліку клієнтів у панелі й списку
 * майстрів у налаштуваннях: рядок там однакового складу.
 */
export function PeopleListSkeleton({
  count = 5,
  rowClassName,
}: {
  count?: number;
  /**
   * Клас рядка від того, хто вставляє заглушку.
   *
   * Потрібен, бо в різних місцях рядок виглядає по-різному: у
   * налаштуваннях це просто ряд, а в списку розмов — картка з рамкою.
   * Заглушка, форма якої не збігається з майбутнім рядком, змушує
   * сторінку стрибнути, щойно дані приїдуть, — тобто робить рівно те,
   * від чого мала б рятувати.
   */
  rowClassName?: string;
}) {
  return (
    <AppSkeletonTheme>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {Array.from({ length: count }).map((_, index) => (
          <div
            key={index}
            className={rowClassName}
            style={{ display: 'flex', alignItems: 'center', gap: 12 }}
          >
            <Skeleton circle width={38} height={38} />
            <div style={{ flex: 1, minWidth: 0 }}>
              {/* Ширина рядків різна: однакові виглядають як таблиця, а
                  не як список живих людей із різними іменами. */}
              <Skeleton height={15} width={`${55 + ((index * 13) % 30)}%`} />
              <Skeleton height={12} width={`${35 + ((index * 17) % 25)}%`} style={{ marginTop: 6 }} />
            </div>
          </div>
        ))}
      </div>
    </AppSkeletonTheme>
  );
}

/** Заглушка під сітку файлів розмови: квадратні плитки того ж розміру. */
export function MediaGridSkeleton({ count = 9 }: { count?: number }) {
  return (
    <AppSkeletonTheme>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))',
          gap: 8,
        }}
      >
        {Array.from({ length: count }).map((_, index) => (
          <Skeleton key={index} height={0} style={{ paddingTop: '100%' }} borderRadius={12} />
        ))}
      </div>
    </AppSkeletonTheme>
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
