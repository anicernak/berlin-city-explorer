FROM node:25-alpine AS base 

ARG NEXT_PUBLIC_MAPBOX_TOKEN
ENV NEXT_PUBLIC_MAPBOX_TOKEN=$NEXT_PUBLIC_MAPBOX_TOKEN

ARG NEXT_PUBLIC_BACKEND_URL
ENV NEXT_PUBLIC_BACKEND_URL=$NEXT_PUBLIC_BACKEND_URL

# Set working directory
WORKDIR /usr/src/app

# Copy app source
COPY ./nextjs /usr/src/app

# Install dependencies and build the app
RUN npm ci
RUN npm run build

# Set startup command
CMD ["npm", "start"]
