// ============================================================
//  greeting.ts — привітання за часом доби
//
//  Правило («до 12-ї ранок, до 18-ї день…») живе тут одне на весь
//  застосунок, а тексти лишаються в словниках сторінок: клієнта вітаємо
//  питанням про замовлення товару, менеджера — про приймання замовлень.
// ============================================================

export interface GreetingSet {
  morning: string;
  day: string;
  evening: string;
  night: string;
}

/** now передається лише в тестах — у застосунку завжди поточний час. */
export function pickGreeting(greetings: GreetingSet, now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 5 && hour < 12) return greetings.morning;
  if (hour >= 12 && hour < 18) return greetings.day;
  if (hour >= 18 && hour < 23) return greetings.evening;
  return greetings.night;
}
