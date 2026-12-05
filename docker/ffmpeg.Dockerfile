# Mockup hack (#530): ffmpeg and a font, for encoding capture frames into clips and sheets.
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /repo
