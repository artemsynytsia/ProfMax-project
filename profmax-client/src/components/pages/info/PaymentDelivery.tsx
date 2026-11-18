import { Link } from 'react-router-dom';
import type { Language } from '../../../context/LanguageContext';
import { ONLINE_PAYMENT_ENABLED, SELLER } from '../../../lib/company';

const copy = {
  uk: {
    prices: 'Ціни',
    quote: 'Валюту ціни вказано в картці товару: грн або USD. Для виробів за індивідуальними розмірами менеджер підтверджує остаточну суму після заміру, до оформлення замовлення.',
    method: 'Як можна оплатити',
    cash: 'Готівкою.',
    transfer: 'Переказом на рахунок ФОП. Реквізити надасть менеджер.',
    card: 'Карткою Visa або Mastercard онлайн через monobank. Дані картки ви вводите на захищеній сторінці банку.',
    schedule: 'Коли вносити оплату',
    advance: 'Аванс. Після узгодження замовлення стандартний аванс становить щонайменше 50% від його загальної суми.',
    balance: 'Залишок. Якщо замовлення без монтажу, залишок сплачується після завершення робіт за замовленням. Якщо встановлюємо виріб упродовж місяця після його прибуття на наш склад, ви сплачуєте залишок одразу після монтажу.',
    delayed: 'Якщо виріб уже на складі, а протягом місяця з дня його прибуття монтаж не відбувся, ви сплачуєте залишок за товар. Монтаж оплачуєте окремо після встановлення.',
    visit: 'Замір',
    request: 'Залиште заявку на замір',
    or: ' або ',
    chat: 'напишіть у чат',
    appointment: '. Менеджер погодить з вами час і повідомить вартість виїзду.',
    delivery: 'Доставка й монтаж',
    installation: 'Наші майстри доставляють і встановлюють готові вироби у погоджений з вами час. Вартість монтажу зазначаємо в замовленні окремим рядком.',
  },
  en: {
    prices: 'Prices',
    quote: 'Each product lists its price in UAH or USD. For made-to-measure products, the manager confirms the final amount after measuring and before you place the order.',
    method: 'Payment methods',
    cash: 'Cash.',
    transfer: 'Bank transfer to our sole proprietor (FOP) account. The manager will provide the bank details.',
    card: 'Pay online by Visa or Mastercard through monobank. You enter your card details on the bank’s secure page.',
    schedule: 'When to pay',
    advance: 'Deposit. Once the order is agreed, the standard deposit is at least 50% of the total order amount.',
    balance: 'Balance. If your order does not include installation, the balance is due when work on the order is complete. If we install the product within one month of its arrival at our warehouse, the balance is due immediately after installation.',
    delayed: 'If installation has not taken place within one month of the product arriving at our warehouse, the remaining amount for the goods is due then. You pay separately for installation once it is complete.',
    visit: 'Measurements',
    request: 'Request a measurement visit',
    or: ' or ',
    chat: 'message us in the chat',
    appointment: '. The manager will agree a time with you and confirm the cost of the visit.',
    delivery: 'Delivery and installation',
    installation: 'Our team delivers and installs your products at the agreed time. Your order lists the installation charge separately.',
  },
};

export function PaymentDelivery({ language }: { language: Language }) {
  const t = copy[language];
  const english = language === 'en';
  const tax = SELLER.vatPayer === true
    ? (english ? 'Prices include VAT.' : 'Ціни включають ПДВ.')
    : SELLER.vatPayer === false
    ? (english ? 'The seller is not VAT-registered, so VAT is not added.' : 'Продавець не є платником ПДВ, тому ПДВ до ціни не додається.')
    : (english ? 'Prices include applicable taxes.' : 'Ціни включають передбачені законодавством податки.');

  return (
    <>
      <h2>{t.prices}</h2>
      <p>{t.quote} {tax}</p>
      <h2>{t.method}</h2>
      <ul>
        <li>{t.cash}</li>
        <li>{t.transfer}</li>
        {ONLINE_PAYMENT_ENABLED && <li>{t.card}</li>}
      </ul>
      <h2>{t.schedule}</h2>
      <p>{t.advance}</p>
      <p>{t.balance}</p>
      <p>{t.delayed}</p>
      <h2>{t.visit}</h2>
      <p><Link to="/measurement">{t.request}</Link>{t.or}<Link to="/chat">{t.chat}</Link>{t.appointment}</p>
      <h2>{t.delivery}</h2>
      <p>{t.installation}</p>
    </>
  );
}
