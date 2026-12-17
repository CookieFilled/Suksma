FROM python:3.11-slim

# System dependencies:
# - libgomp1: OpenMP runtime required by PySCF (libcint/libxc) and NumPy/SciPy
# - curl, ca-certificates, gnupg: Node.js 22 repository setup
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgomp1 \
    curl \
    ca-certificates \
    gnupg \
 && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
 && apt-get install -y --no-install-recommends nodejs \
 && rm -rf /var/lib/apt/lists/*

# Hugging Face Spaces runs containers as non-root UID 1000
RUN useradd -m -u 1000 user
WORKDIR /app

# 1. Install Python PySCF microservice dependencies
COPY pyscf-service/requirements.txt ./pyscf-service/requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
 && pip install --no-cache-dir -r pyscf-service/requirements.txt

# 2. Install Node.js dependencies (include devDependencies for vite & tsx)
COPY package*.json ./
RUN npm install --no-audit --no-fund

# 3. Copy source, build Vite production bundle, and normalize start.sh
COPY . .
RUN npm run build \
 && sed -i 's/\r$//' /app/start.sh \
 && chmod +x /app/start.sh \
 && chown -R user:user /app

USER user

ENV NODE_ENV=production \
    PORT=7860 \
    PYSCF_SERVICE_URL=http://127.0.0.1:8000 \
    PYSCF_ALLOW_FALLBACK=true \
    PYSCF_MAX_MEMORY=2000 \
    PYSCF_MAX_CONCURRENCY=2 \
    OMP_NUM_THREADS=1 \
    OPENBLAS_NUM_THREADS=1

EXPOSE 7860

CMD ["bash", "/app/start.sh"]
