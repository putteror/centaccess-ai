# Stage 1: Build React Frontend (Run natively on builder's CPU architecture to avoid QEMU esbuild crash)
FROM --platform=$BUILDPLATFORM node:20-alpine AS frontend-builder
WORKDIR /web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# Stage 2: Python Runtime
FROM python:3.11-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Install minimal runtime dependencies required by opencv-python-headless and curl for weights
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    ca-certificates \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir --retries 10 --timeout 60 uv && \
    uv pip install --system --no-cache -r requirements.txt

COPY weights/ ./weights/
RUN if [ ! -f weights/face/face_detection_yunet_2023mar.onnx ] && [ ! -f weights/face_detection_yunet_2023mar.onnx ]; then \
        bash weights/download_weights.sh; \
    fi

COPY docs/ ./docs/
COPY app/ ./app/
COPY --from=frontend-builder /app/static ./app/static

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]

