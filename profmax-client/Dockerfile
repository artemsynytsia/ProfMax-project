# ============================================================
#  Dockerfile клієнта — збірка Vite і роздача через nginx
# ============================================================

FROM node:20-alpine AS build
WORKDIR /app

# Спершу тільки маніфести: доки залежності не змінились, цей шар
# береться з кешу, і збірка не переставляє їх щоразу.
COPY package*.json ./
RUN npm ci

COPY . .

# Адреса бекенда вирішується НА ЗБІРЦІ: Vite вшиває import.meta.env у
# код, і змінна, задана в контейнері під час запуску, вже нічого не
# змінить. Порожнє значення лишає поведінку за замовчуванням — той
# самий хост, порт 5000 (див. src/lib/api.ts).
ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL

RUN npm run build

FROM nginx:alpine

# Без цього конфігу оновлення сторінки на /catalog дає 404: маршрути
# тут клієнтські, і файлу за таким шляхом на диску немає.
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
