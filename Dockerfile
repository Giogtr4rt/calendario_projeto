# Build Next.js standalone output.
FROM node:22-slim AS dependencias
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-slim AS compilar
WORKDIR /app
COPY --from=dependencias /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-slim AS executar
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=compilar /app/.next/standalone ./
COPY --from=compilar /app/.next/static ./.next/static
COPY --from=compilar /app/public ./public
COPY --from=compilar /app/scripts ./scripts

RUN mkdir -p server/data server/uploads && chown -R node:node server/data server/uploads
USER node

EXPOSE 3000
ENV PORT=3000
CMD ["node", "server.js"]
