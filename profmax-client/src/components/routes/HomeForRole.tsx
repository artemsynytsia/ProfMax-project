import { useLayoutEffect } from 'react';
import { useLocation, Navigate } from 'react-router-dom';
import { useUser } from '../../hooks/useUser';
import Home from '../pages/customer/home/Home';

// ============================================================
//  HomeForRole — що показати на «/» залежно від того, хто зайшов
//
//  Баг, який це лікує: менеджер закриває застосунок, відкриває знову —
//  і бачить вітрину магазину. PWA стартує зі start_url «/», а там жив
//  клієнтський Home. Оболонка при цьому бралася менеджерська (RoleLayout
//  дивиться на роль), тож на екрані виходила хімера: шапка менеджера зі
//  стрілкою «назад» над сторінкою покупця. Натиснути «назад» — і все
//  ставало на місця, бо в історії лежала /manager.
//
//  Для менеджера «/» — це не головна, а панель, для майстра — список
//  виїздів. Тому просто ведемо кожного туди.
//
//  Поки роль невідома, показуємо Home, а не порожній екран: гість —
//  найчастіший відвідувач «/», і блимати заглушкою перед ним заради
//  рідкого випадку менеджера не варто. Редірект спрацює за мить, щойно
//  приїде /api/auth/me.
//
//  replace: інакше кнопка «назад» вертала б менеджера на «/», звідки
//  його знову перекидало б у панель — і вийти зі сторінки стало б
//  неможливо.
// ============================================================

export default function HomeForRole() {
  const { user } = useUser();

  const location = useLocation();
  const storefront = location.state?.storefrontHome === true;
  useLayoutEffect(() => {
    if (storefront) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [storefront, location.key]);


  if (user?.role === 'MANAGER') return <Navigate to="/manager" replace />;
  if (user?.role === 'WORKER') return <Navigate to="/worker" replace />;

  return <Home />;
}
