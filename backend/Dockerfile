FROM node:24-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts

COPY backend ./backend
COPY src/lib/tournament/scoring/playerReports.ts src/lib/tournament/scoring/scoreValidation.ts ./src/lib/tournament/scoring/
COPY src/lib/tournament/sync/roundByes.ts ./src/lib/tournament/sync/

RUN mkdir -p /app/backend/data && chown -R node:node /app/backend/data

ENV NODE_ENV=production
EXPOSE 8787

USER node

CMD ["node", "--import", "tsx/esm", "backend/src/index.ts"]
