FROM node:22-alpine AS frontend-build

WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci
COPY frontend/notes-editor-entry.js ./frontend/notes-editor-entry.js
RUN npm run build:notes-editor

FROM python:3.13-alpine

ARG APP_VERSION=1.0.0
ENV APP_VERSION=${APP_VERSION}

RUN apk add --no-cache libreoffice-writer ttf-liberation
RUN pip install --no-cache-dir 'Pillow==13.0.0' 'python-pptx==1.0.2' 'XlsxWriter==3.3.5' 'cryptography>=44,<47'

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
COPY backend/server.py ./backend/
COPY AI.md ./AI.md
COPY frontend ./frontend
COPY --from=frontend-build /build/frontend/notes-editor.bundle.js ./frontend/notes-editor.bundle.js

EXPOSE 8000
CMD ["python", "backend/server.py"]
