# A "receita" para criar a caixa (imagem) onde a app corre.
# Tem duas fases: na 1.ª compila-se o site; na 2.ª fica só o que é preciso para correr.

# ---------- Fase 1: compilar o site (React + Vite) ----------
FROM node:22-slim AS compilar
WORKDIR /app
# Copiamos só o package.json, de propósito (sem o package-lock.json). O lock foi criado no teu computador
# (Windows ou Mac) e, no Linux do Docker, o npm às vezes não instala a parte do Vite feita para Linux.
COPY package.json ./
RUN npm install
COPY . .
RUN npm run build

# ---------- Fase 2: a imagem final ----------
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
RUN npm install --omit=dev
COPY server ./server
COPY --from=compilar /app/dist ./dist

# As pastas onde o servidor guarda as publicações e as imagens (o docker-compose.yml liga-as a volumes).
# Fica tudo a pertencer ao utilizador "node", para a app não correr como administrador.
RUN mkdir -p server/data server/uploads && chown -R node:node server/data server/uploads
USER node

EXPOSE 3000
CMD ["node", "server/index.js"]
