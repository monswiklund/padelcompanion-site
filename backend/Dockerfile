FROM node:24-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY backend ./backend
COPY src/lib/tournament/scoring/playerReports.ts src/lib/tournament/scoring/scoreValidation.ts ./src/lib/tournament/scoring/

ENV NODE_ENV=production
EXPOSE 8787

CMD ["npm", "run", "api"]
