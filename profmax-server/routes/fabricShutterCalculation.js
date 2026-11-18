"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fabricWidth = fabricWidth;
exports.calculateShutter = calculateShutter;
// Widths of the fabrics and no-surcharge height from Valko 16.09.2026, sheet «ролети», rows 160, 188–199.
function fabricWidth(name) {
    const m = name.toUpperCase().match(/\b(DN|BL|[A-I])\s*(\d+)\b/);
    if (!m)
        return null;
    const n = Number(m[2]);
    switch (m[1]) {
        case 'A': return [6, 10, 12, 13].includes(n) ? 2 : 1.8;
        case 'B': return 1.8;
        case 'C': return n <= 4 ? 1.95 : 1.8;
        case 'D': return 2;
        case 'G': return n >= 5 ? 2.3 : 2.8;
        case 'BL': return n >= 301 ? 2.3 : 2.8;
        case 'I': return 2.4;
        default: return 2.8;
    }
}
function calculateShutter(width, height, rate, name) {
    const parse = (v) => /^\d+(?:[.,]\d+)?$/.test(v.trim()) ? Number(v.trim().replace(',', '.')) : NaN;
    if (!width.trim() || !height.trim())
        return { error: 'Вкажіть ширину та висоту в сантиметрах.' };
    const w = parse(width) / 100, h = parse(height) / 100;
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0)
        return { error: 'Введіть додатні числові розміри в сантиметрах.' };
    if (Math.abs(w * 1000 - Math.round(w * 1000)) > 1e-7 || Math.abs(h * 1000 - Math.round(h * 1000)) > 1e-7)
        return { error: 'Вкажіть розміри з точністю до 1 мм (0,1 см).' };
    const area = Number((w * h).toFixed(8));
    if (rate.limits) {
        const [maxW, maxH, maxArea] = rate.limits;
        if (w > maxW || h > maxH || area > maxArea)
            return { error: `Для цієї системи максимум: ${maxW * 100} × ${maxH * 100} см, площа ${maxArea} м². Оберіть іншу систему або зверніться до менеджера.` };
    }
    else {
        if (h > 2.3)
            return { error: 'Висота понад 230 см потребує окремого прорахунку менеджера.' };
        const maxW = fabricWidth(name);
        if (maxW !== null && w > maxW)
            return { error: `Ширина тканини — до ${maxW * 100} см. Для більшого вікна менеджер запропонує інше рішення.` };
    }
    const billedArea = Math.max(area, rate.minArea);
    const cents = Math.round(rate.rate * 100);
    return { area, billedArea, total: Math.round(cents * billedArea + 1e-8) / 100 };
}
