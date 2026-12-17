FROM node:20-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json* ./
COPY packages ./packages
COPY API ./API
COPY services/aiops-engine/package.json services/aiops-engine/package.json
COPY services/ws-gateway/package.json services/ws-gateway/package.json
COPY services/zabbix-simulator/package.json services/zabbix-simulator/package.json
COPY services/local-stack/package.json services/local-stack/package.json
COPY UI/package.json UI/package.json
RUN npm install --no-audit --no-fund --workspaces --include-workspace-root
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w @zabbix-cnh/api

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
# Next "standalone" output contains a minimal server + traced node_modules.
COPY --from=build /repo/API/.next/standalone ./
COPY --from=build /repo/API/.next/static ./API/.next/static
USER node
ENV PORT=6200 HOSTNAME=0.0.0.0
EXPOSE 6200
CMD ["node", "API/server.js"]
