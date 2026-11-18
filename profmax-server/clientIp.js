// ============================================================
//  clientIp.js — справжня адреса відвідувача
//
//  Між відвідувачем і бекендом стоїть до трьох проксі: Cloudflare,
//  Caddy і nginx. req.ip бачить не людину, а котрийсь із них, і
//  залежить від TRUST_PROXY — а його значення відрізняється з
//  Cloudflare і без нього. Ліміти за IP на такій основі або різали всіх
//  відвідувачів разом (усі «приходили» з кількох адрес Cloudflare), або
//  не різали нападника зовсім.
//
//  ЯК ТУТ ВИЗНАЧАЄТЬСЯ АДРЕСА. Останній запис у X-Forwarded-For дописує
//  nginx — це Caddy. Запис перед ним — те, що побачив САМ Caddy, тобто
//  той, хто з ним з'єднався. Підробити цей запис ззовні неможливо: його
//  пише Caddy зі з'єднання, а не з заголовка.
//
//  Якщо той, хто з'єднався, — Cloudflare, адресу людини бере з
//  CF-Connecting-IP: цей заголовок Cloudflare перезаписує сам, і
//  підставити в нього щось своє відвідувач не може. Якщо ж з'єднався хтось
//  інший (напряму на IP сервера, в обхід Cloudflare), заголовку не віримо
//  зовсім — бо його міг дописати сам нападник.
//
//  Діапазони — з https://www.cloudflare.com/ips-v4 та /ips-v6.
// ============================================================

const net = require('net');

const CLOUDFLARE_V4 = [
  '173.245.48.0/20',
  '103.21.244.0/22',
  '103.22.200.0/22',
  '103.31.4.0/22',
  '141.101.64.0/18',
  '108.162.192.0/18',
  '190.93.240.0/20',
  '188.114.96.0/20',
  '197.234.240.0/22',
  '198.41.128.0/17',
  '162.158.0.0/15',
  '104.16.0.0/13',
  '104.24.0.0/14',
  '172.64.0.0/13',
  '131.0.72.0/22',
];

const CLOUDFLARE_V6 = [
  '2400:cb00::/32',
  '2606:4700::/32',
  '2803:f800::/32',
  '2405:b500::/32',
  '2405:8100::/32',
  '2a06:98c0::/29',
  '2c0f:f248::/32',
];

const cloudflare = new net.BlockList();
for (const cidr of CLOUDFLARE_V4) {
  const [address, prefix] = cidr.split('/');
  cloudflare.addSubnet(address, Number(prefix), 'ipv4');
}
for (const cidr of CLOUDFLARE_V6) {
  const [address, prefix] = cidr.split('/');
  cloudflare.addSubnet(address, Number(prefix), 'ipv6');
}

/** Адреса без сміття: «::ffff:1.2.3.4» стає «1.2.3.4», некоректне — null. */
function normalize(address) {
  if (!address) return null;
  let value = String(address).trim();
  if (value.toLowerCase().startsWith('::ffff:') && net.isIPv4(value.slice(7))) {
    value = value.slice(7);
  }
  return net.isIP(value) ? value : null;
}

function isCloudflare(address) {
  const value = normalize(address);
  if (!value) return false;
  return cloudflare.check(value, net.isIPv6(value) ? 'ipv6' : 'ipv4');
}

/** IP людини, яка надіслала запит. Ніколи не порожній рядок. */
function clientIp(req) {
  const hops = String(req.headers?.['x-forwarded-for'] || '')
    .split(',')
    .map(normalize)
    .filter(Boolean);

  // Два й більше записи — стоїть і Caddy, і nginx: беремо передостанній.
  // Один — проксі лише один, і його запис і є відвідувач. Жодного —
  // запит прийшов напряму (розробка на своєму комп'ютері).
  const edge =
    hops.length >= 2
      ? hops[hops.length - 2]
      : hops[0] || normalize(req.socket?.remoteAddress);

  if (edge && isCloudflare(edge)) {
    const visitor = normalize(req.headers?.['cf-connecting-ip']);
    if (visitor) return visitor;
  }

  return edge || 'unknown';
}

module.exports = { clientIp, isCloudflare, CLOUDFLARE_V4, CLOUDFLARE_V6 };
