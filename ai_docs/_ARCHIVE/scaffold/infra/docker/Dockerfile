# Base image — replace with your stack
FROM python:3.12-slim
# FROM node:20-alpine

WORKDIR /app

# Install dependencies first (cached layer)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# RUN npm ci

# Copy source
COPY src/ ./src/

EXPOSE 8000

CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]
# CMD ["node", "src/index.js"]
