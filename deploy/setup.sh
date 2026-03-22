#!/bin/bash
# АПИ-ДОМИК — Setup script for Ubuntu VDS
# Usage: bash setup.sh

set -e

echo "=== АПИ-ДОМИК Setup ==="

# Install Docker
curl -fsSL https://get.docker.com | sh
usermod -aG docker $USER

# Install Docker Compose
apt-get install -y docker-compose-plugin

# Install Certbot for SSL
apt-get install -y certbot

# Clone / upload project (manual step)
echo "Upload your project to /opt/apidome"

# Get SSL cert
# certbot certonly --standalone -d YOUR_DOMAIN

# Start services
cd /opt/apidome
docker compose -f docker-compose.prod.yml up -d

echo "Done! Site available at https://YOUR_DOMAIN"
