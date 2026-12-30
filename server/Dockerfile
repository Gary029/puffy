FROM node:24-alpine
WORKDIR /app
COPY package.json main.js worker.js ./
USER node
CMD ["node", "main.js"]
