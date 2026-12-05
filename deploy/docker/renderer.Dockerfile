FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    TURBO_PREVIEW_PORT=4177 \
    TURBO_PREVIEW_HOST=0.0.0.0

RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg unzip ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
# The renderer imports sibling modules (feedback service, process supervisor,
# render limits, ...). Copy every top-level script so a new import cannot be
# left out of the image.
COPY --chown=node:node scripts/*.mjs ./scripts/
COPY --chown=node:node preview ./preview

USER node
EXPOSE 4177
CMD ["node", "scripts/ctv-ott-renderer.mjs"]
