FROM python:3.13-alpine

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1
COPY backend/server.py ./backend/server.py
COPY frontend ./frontend

EXPOSE 8000
CMD ["python", "backend/server.py"]
