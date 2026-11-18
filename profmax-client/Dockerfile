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

# Ключі Google Maps — теж НА ЗБІРЦІ, з тієї ж причини.
#
# Локально вони лежать у profmax-client/.env, але той файл у
# .dockerignore і в образ не потрапляє — інакше ключ опинився б у
# кожній копії образу. Тому їх треба передати сюди явно, аргументом
# збірки. Без цього збірка проходить успішно, а карта в застосунку
# мовчки не вантажиться: замір, адреса клієнта, картка майстра —
# усе на порожньому місці.
ARG VITE_GOOGLE_MAPS_API_KEY=""
ENV VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY
ARG VITE_GOOGLE_MAPS_MAP_ID=""
ENV VITE_GOOGLE_MAPS_MAP_ID=$VITE_GOOGLE_MAPS_MAP_ID

# Indexing policy must be selected explicitly by the caller.
ARG PROFMAX_BUILD_TARGET
ENV PROFMAX_BUILD_TARGET=$PROFMAX_BUILD_TARGET
RUN npm run build

FROM nginx:alpine

# Без цього конфігу оновлення сторінки на /catalog дає 404: маршрути
# тут клієнтські, і файлу за таким шляхом на диску немає.
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
RUN chmod -R a+rX /usr/share/nginx/html

EXPOSE 80
