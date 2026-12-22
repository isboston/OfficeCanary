FROM node:24-bookworm-slim
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/browsers
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && ./node_modules/.bin/playwright install --with-deps --only-shell chromium \
    && mkdir reports && chown node:node reports
COPY src ./src
USER node
ENTRYPOINT ["node","src/cli.js"]
CMD ["check"]
