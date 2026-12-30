FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3 python3-numpy poppler-utils ca-certificates tini \
  libnss3 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libgbm1 libasound2 libxrandr2 libxkbcommon0 libxfixes3 libxcomposite1 libxdamage1 libpango-1.0-0 libcairo2 libcups2 fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*
# Command-line tools for the Claude and ChatGPT subscriptions. Raise these on purpose, after testing.
ARG CLAUDE_VERSION=2.1.358
ARG CODEX_VERSION=0.180.0
RUN npm install -g @anthropic-ai/claude-code@${CLAUDE_VERSION} @openai/codex@${CODEX_VERSION}
# Google's own command line, the backup for pictures. Without it the studio still works with ChatGPT alone.
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/* \
  && { curl -fsSL https://antigravity.google/cli/install.sh -o /tmp/agy.sh && bash /tmp/agy.sh --dir /usr/local/bin || echo "The Gemini command line was not installed"; }; rm -f /tmp/agy.sh
# The 3D camera: Blender as a Python module, free software. It needs its own Python and a few graphics libraries.
ARG BPY_VERSION=5.3.1
ARG UV_VERSION=0.14.0
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv libxi6 libxxf86vm1 libxrender1 libsm6 libice6 libgl1 libegl1 libgomp1 && rm -rf /var/lib/apt/lists/* \
  && python3 -m venv /opt/uv && /opt/uv/bin/pip install --no-cache-dir uv==${UV_VERSION} \
  && UV_PYTHON_INSTALL_DIR=/opt/python /opt/uv/bin/uv venv --python 3.13 /opt/film \
  && /opt/uv/bin/uv pip install --no-cache --python /opt/film/bin/python bpy==${BPY_VERSION} \
  && /opt/film/bin/python -c "import bpy; print(bpy.app.version_string)" && rm -rf /root/.cache
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/pw
RUN npx playwright-core install chromium-headless-shell \
  && ln -s "$(find /opt/pw -type f \( -name chrome-headless-shell -o -name headless_shell \) | head -1)" /usr/local/bin/chrome-headless-shell \
  && test -x /usr/local/bin/chrome-headless-shell && mkdir -p /data /library /home/node/.codex /home/node/.gemini /app/node_modules/.cache && chown -R node:node /data /library /home/node /app/workers /app/node_modules/.cache
ENV CHROME_HEADLESS_SHELL=/usr/local/bin/chrome-headless-shell TRI_DATA=/data TRI_LIBRARY=/library FILM_PYTHON=/opt/film/bin/python
USER node
ENTRYPOINT ["tini", "--"]
CMD ["node", "--disable-warning=ExperimentalWarning", "src/gateway.ts"]
