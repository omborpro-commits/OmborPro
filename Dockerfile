# OmborPro — Node.js (Express) + Python (ovozli STT)
FROM node:20-bookworm-slim

# Python (ovoz → matn: SpeechRecognition, av, numpy) va asosiy paketlar
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 python3-venv ca-certificates wget \
    && rm -rf /var/lib/apt/lists/*

# Python kutubxonalari alohida venv ichida (Debian PEP 668 cheklovidan qochish)
RUN python3 -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
RUN pip install --no-cache-dir SpeechRecognition av numpy

WORKDIR /app

# Avval faqat package.json — kesh samarali bo'lishi uchun
COPY package*.json ./
RUN npm install --omit=dev

# Qolgan kod
COPY . .

ENV NODE_ENV=production
ENV PYTHON_BIN=/opt/venv/bin/python3
ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
