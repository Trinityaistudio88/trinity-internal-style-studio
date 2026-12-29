FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3 python3-numpy poppler-utils ca-certificates tini \
  libnss3 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libgbm1 libasound2 libxrandr2 libxkbcommon0 libxfixes3 libxcomposite1 libxdamage1 libpango-1.0-0 libcairo2 libcups2 fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*
# Command-line tools for the Claude and ChatGPT subscriptions. Pin exact versions once tested on the server.
ARG CLAUDE_VERSION=latest
ARG CODEX_VERSION=latest
RUN npm install -g @anthropic-ai/claude-code@${CLAUDE_VERSION} @openai/codex@${CODEX_VERSION}
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/pw
RUN npx playwright-core install chromium-headless-shell \
  && ln -s "$(find /opt/pw -type f \( -name chrome-headless-shell -o -name headless_shell \) | head -1)" /usr/local/bin/chrome-headless-shell \
  && test -x /usr/local/bin/chrome-headless-shell && mkdir -p /data /library /home/node/.codex /app/node_modules/.cache && chown -R node:node /data /library /home/node /app/workers /app/node_modules/.cache
ENV CHROME_HEADLESS_SHELL=/usr/local/bin/chrome-headless-shell TRI_DATA=/data TRI_LIBRARY=/library
USER node
ENTRYPOINT ["tini", "--"]
CMD ["node", "--disable-warning=ExperimentalWarning", "src/gateway.ts"]
