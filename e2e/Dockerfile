# La etiqueta debe ser la misma versión que @playwright/test: trae sus navegadores
FROM mcr.microsoft.com/playwright:v1.63.0-noble

WORKDIR /e2e
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
CMD ["npx", "playwright", "test"]
