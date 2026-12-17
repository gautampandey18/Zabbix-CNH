# Builds one Node service from the monorepo:  --build-arg SERVICE=services/aiops-engine
FROM node:20-alpine AS build
WORKDIR /repo
ARG SERVICE
COPY package.json package-lock.json* ./
COPY packages ./packages
COPY services ./services
COPY API/package.json API/package.json
COPY UI/package.json UI/package.json
RUN npm install --no-audit --no-fund --workspaces --include-workspace-root
RUN npm run build -w ${SERVICE}

FROM node:20-alpine
WORKDIR /app
ARG SERVICE
ENV NODE_ENV=production
COPY --from=build /repo/${SERVICE}/dist ./dist
COPY --from=build /repo/${SERVICE}/package.json ./package.json
# Only the external runtime deps (workspace packages are bundled by esbuild).
RUN node -e "const p=require('./package.json');for(const k of Object.keys(p.dependencies||{}))if(k.startsWith('@zabbix-cnh/'))delete p.dependencies[k];require('fs').writeFileSync('package.json',JSON.stringify(p))" \
 && npm install --omit=dev --no-audit --no-fund
USER node
CMD ["node", "dist/index.js"]
