# The cinema example API, as an image built from the monorepo root (`pnpm run image`).
FROM node:24.23.0-alpine AS build
WORKDIR /repo
RUN npm install -g pnpm@12.11.2
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/hono-espalier/package.json ./packages/hono-espalier/
COPY examples/cinema/package.json ./examples/cinema/
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY packages/hono-espalier ./packages/hono-espalier
COPY examples/cinema/tsconfig.json examples/cinema/tsconfig.build.json ./examples/cinema/
COPY examples/cinema/src ./examples/cinema/src
RUN pnpm --filter hono-espalier build && pnpm --filter cinema build
RUN pnpm --filter cinema deploy --prod --legacy /prod

FROM node:24.23.0-alpine
ENV NODE_ENV=production
WORKDIR /api
COPY --from=build /prod/package.json ./
COPY --from=build /prod/node_modules ./node_modules
COPY examples/cinema/configs ./configs
COPY --from=build /repo/examples/cinema/dist ./dist
USER node
EXPOSE 8797
ENTRYPOINT ["node", "--enable-source-maps", "--import", "./dist/bin/shared/tracing.js"]
CMD ["dist/bin/serve.js"]
