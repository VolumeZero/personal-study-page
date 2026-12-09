FROM node:22-alpine AS frontend-build

WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci
COPY frontend/notes-editor-entry.js ./frontend/notes-editor-entry.js
RUN npm run build:notes-editor

FROM python:3.13-alpine

RUN apk add --no-cache libreoffice-writer ttf-liberation
RUN pip install --no-cache-dir 'Pillow>=11,<13'

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
COPY backend/server.py backend/default_quiz.py ./backend/
COPY AI.md ./AI.md
COPY frontend ./frontend
COPY --from=frontend-build /build/frontend/notes-editor.bundle.js ./frontend/notes-editor.bundle.js

EXPOSE 8000
CMD ["python", "backend/server.py"]
