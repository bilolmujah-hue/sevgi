# Sevgi Shahri o'yini: Railway static servis (sevgi-shahri).
#
# Servis repo ILDIZIDAN build qilinadi, shu fayl esa servis o'zgaruvchisi orqali
# tanlanadi:  RAILWAY_DOCKERFILE_PATH=game/railway.Dockerfile
# Shuning uchun yo'llar "game/..." bilan boshlanadi. (Agar servisda Root Directory=game
# qo'yilsa, bu fayl ishlatilmaydi: o'shanda game/railway.json + Railpack ishlaydi.)

FROM node:22-alpine AS build
WORKDIR /app
COPY game/package.json game/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY game/ ./
RUN npm run build

FROM node:22-alpine
WORKDIR /app
RUN npm install -g serve@14.2.8 --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist ./dist
ENV PORT=3000
EXPOSE 3000
# dist/serve.json: kesh sarlavhalari, papka ro'yxati o'chiq
CMD ["sh", "-c", "serve dist --no-clipboard --listen tcp://0.0.0.0:${PORT}"]
