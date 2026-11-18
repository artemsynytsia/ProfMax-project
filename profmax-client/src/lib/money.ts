export type Currency = 'UAH' | 'USD' | 'EUR';
export type CurrencyTotals = Partial<Record<Currency, number>>;
export function currencyOf(value?: string | null): Currency {
  if (value == null || value === 'UAH') return 'UAH';
  if (value === 'USD' || value === 'EUR') return value;
  throw new Error('Непідтримувана валюта');
}
export function formatMoney(value: number | string, currency: Currency = 'UAH'): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Уточнюється';
  return new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 }).format(amount) + (currency === 'EUR' ? ' €' : currency === 'USD' ? ' USD' : ' ₴');
}
export function totalsByCurrency(items: { price: number | string; quantity: number; currency?: string | null }[]): CurrencyTotals {
  const cents: CurrencyTotals = {};
  for (const item of items) {
    const currency = currencyOf(item.currency), price = Number(item.price);
    if (!Number.isFinite(price) || price < 0 || !Number.isSafeInteger(item.quantity) || item.quantity <= 0) throw new Error('Некоректна сума товару');
    cents[currency] = (cents[currency] ?? 0) + Math.round(price * 100) * item.quantity;
  }
  return Object.fromEntries(Object.entries(cents).map(([currency, amount]) => [currency, amount! / 100]));
}
export function formatCurrencyTotals(totals: CurrencyTotals): string {
  return (['UAH', 'USD', 'EUR'] as const).filter(currency => totals[currency] != null).map(currency => formatMoney(totals[currency]!, currency)).join(' + ') || formatMoney(0);
}
