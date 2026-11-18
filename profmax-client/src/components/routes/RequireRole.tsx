import { Navigate, Outlet } from 'react-router-dom';
import { useUser } from '../../hooks/useUser';
import { AppSkeletonTheme } from '../shared/Skeletons';
import Skeleton from 'react-loading-skeleton';
import type { UserRole } from '../../type/index';

// ============================================================
//  RequireRole — доступ до гілки маршрутів лише для потрібної ролі
//
//  Ключовий момент — стан завантаження. useUser() спершу віддає
//  user: null, поки летить запит /api/auth/me. Якби ми в цю мить уже
//  редіректили, менеджера викидало б із власної панелі при кожному
//  оновленні сторінки — і виглядало б це як «вхід не працює».
// ============================================================

interface Props {
  role: UserRole;
  /** Куди відправити гостя. За замовчуванням — сторінка з формою входу. */
  guestPath?: string;
}

export default function RequireRole({ role, guestPath = '/profile' }: Props) {
  const { user, isLoading } = useUser();

  if (isLoading) {
    return (
      <AppSkeletonTheme>
        <div style={{ maxWidth: 900, margin: '0 auto', padding: '32px 0', display: 'grid', gap: 20 }}>
          <Skeleton height={64} borderRadius={16} />
          <Skeleton height={140} borderRadius={20} />
          <Skeleton height={300} borderRadius={20} />
        </div>
      </AppSkeletonTheme>
    );
  }

  if (!user) return <Navigate to={guestPath} replace />;
  // Чужа роль — на головну, а не на форму входу: людина вже увійшла,
  // і пропонувати їй увійти ще раз було б безглуздо.
  if (user.role !== role) return <Navigate to="/" replace />;

  return <Outlet />;
}
