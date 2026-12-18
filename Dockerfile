# syntax=docker/dockerfile:1

FROM node:24-alpine AS deps
# No usage reporting from the Prisma CLI.
ENV CHECKPOINT_DISABLE=1
WORKDIR /app
COPY package.json package-lock.json ./
# Dependencies may not run install scripts. The only ones we need are
# Prisma's (they fetch the migration engine), so they are run by name.
RUN npm ci --ignore-scripts \
 && npm rebuild prisma @prisma/engines


FROM deps AS build
COPY prisma.config.ts tsconfig.json tsconfig.build.json nest-cli.json ./
COPY prisma ./prisma
COPY src ./src
# The Prisma CLI is an optional peer of @prisma/client, so --omit=dev alone
# keeps it (and TypeScript) in the image although the app never runs it.
RUN npx prisma generate \
 && npm run build \
 && npm prune --omit=dev --omit=optional --ignore-scripts


# One-off job that applies migrations before the app starts.
FROM deps AS migrate
COPY prisma.config.ts ./
COPY prisma ./prisma
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]


FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
# The compiled Prisma client is already in dist.
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
