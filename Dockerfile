# Runs the Pramaan web app (React viewer + Express bridge + Python parser) on one port.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pip \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt ./
RUN pip3 install --no-cache-dir --break-system-packages -r requirements.txt
COPY . .
ENV PRAMAAN_PYTHON=python3 NODE_ENV=development
RUN npm install && python3 demo-pack/generate_demo_pdfs.py && npm run build
ENV NODE_ENV=production PRAMAAN_BRIDGE_HOST=0.0.0.0
EXPOSE 8787
CMD ["npm", "run", "start:web"]
