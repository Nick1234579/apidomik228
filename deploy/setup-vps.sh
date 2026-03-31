#!/usr/bin/env bash
set -euo pipefail

##############################################################
# Апи Домик — VPS setup script for Ubuntu 22.04
# Usage: bash setup-vps.sh
##############################################################

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

info()    { echo -e "${GREEN}[INFO]${NC} $*"; }
warn()    { echo -e "${YELLOW}[WARN]${NC} $*"; }
error()   { echo -e "${RED}[ERROR]${NC} $*"; exit 1; }

require_root() {
  [[ $EUID -eq 0 ]] || error "Run this script as root (sudo bash setup-vps.sh)"
}

require_root

DOMAIN="${DOMAIN:-your-domain.ru}"
PROJECT_DIR="/opt/apidome"
COMPOSE_PROJECT="apidome"

##############################################################
# 1. System update
##############################################################
info "Updating system packages..."
apt-get update -y
apt-get upgrade -y
apt-get install -y \
  curl wget git unzip gnupg lsb-release ca-certificates \
  software-properties-common apt-transport-https

##############################################################
# 2. Install Docker
##############################################################
if ! command -v docker &>/dev/null; then
  info "Installing Docker..."
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
    | gpg --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg

  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
    https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" \
    > /etc/apt/sources.list.d/docker.list

  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  systemctl enable --now docker
  info "Docker installed: $(docker --version)"
else
  info "Docker already installed: $(docker --version)"
fi

##############################################################
# 3. Install nginx and certbot
##############################################################
info "Installing nginx and certbot..."
apt-get install -y nginx certbot python3-certbot-nginx

systemctl enable nginx
systemctl stop nginx || true   # nginx will be managed by Docker in production
                               # but certbot needs it for http-01 challenge initially

##############################################################
# 4. Configure firewall (ufw)
##############################################################
info "Configuring UFW firewall..."
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow ssh
ufw allow 80/tcp
ufw allow 443/tcp
# Optionally allow direct backend access (comment out if not needed)
# ufw allow 3000/tcp
ufw --force enable
ufw status verbose

##############################################################
# 5. Clone / upload project
##############################################################
info "Setting up project directory at $PROJECT_DIR..."
mkdir -p "$PROJECT_DIR"

if [[ -d "$PROJECT_DIR/.git" ]]; then
  info "Git repo already present, pulling latest..."
  git -C "$PROJECT_DIR" pull
else
  # If GIT_REPO is set, clone; otherwise assume files are uploaded manually
  if [[ -n "${GIT_REPO:-}" ]]; then
    info "Cloning from $GIT_REPO..."
    git clone "$GIT_REPO" "$PROJECT_DIR"
  else
    warn "GIT_REPO is not set."
    warn "Upload project files to $PROJECT_DIR manually (scp -r . root@SERVER:$PROJECT_DIR)"
    warn "Then re-run this script or continue from step 6."
    # If the current directory already contains project files, copy them
    if [[ -f "$(pwd)/docker-compose.yml" ]]; then
      info "Found docker-compose.yml in current directory, copying files..."
      cp -r "$(pwd)/." "$PROJECT_DIR/"
    fi
  fi
fi

##############################################################
# 6. Create .env file template (if not exists)
##############################################################
ENV_FILE="$PROJECT_DIR/.env"
if [[ ! -f "$ENV_FILE" ]]; then
  info "Creating .env template at $ENV_FILE..."
  cat > "$ENV_FILE" <<'ENVTEMPLATE'
# ============================================================
# Апи Домик — Production environment variables
# Fill in all CHANGEME values before starting!
# ============================================================

# ----- PostgreSQL -----
POSTGRES_DB=apidome
POSTGRES_USER=apidome
POSTGRES_PASSWORD=CHANGEME_strong_db_password_here

# ----- Redis -----
REDIS_PASSWORD=CHANGEME_strong_redis_password_here

# ----- MinIO -----
MINIO_ROOT_USER=apidome
MINIO_ROOT_PASSWORD=CHANGEME_strong_minio_password_here
MINIO_BUCKET=apidome-media

# ----- JWT secrets (generate with: openssl rand -hex 64) -----
JWT_SECRET=CHANGEME_jwt_secret_64_chars
JWT_REFRESH_SECRET=CHANGEME_jwt_refresh_secret_64_chars

# ----- URLs (replace with your real domain) -----
FRONTEND_URL=https://your-domain.ru
WS_URL=wss://your-domain.ru
MINIO_PUBLIC_URL=https://your-domain.ru/media

# ----- VAPID keys for Web Push -----
# Generate with: npx web-push generate-vapid-keys
VAPID_PUBLIC_KEY=CHANGEME_vapid_public_key
VAPID_PRIVATE_KEY=CHANGEME_vapid_private_key

# ----- Node environment -----
NODE_ENV=production
ENVTEMPLATE
  chmod 600 "$ENV_FILE"
  warn "IMPORTANT: Edit $ENV_FILE and replace all CHANGEME values!"
else
  info ".env file already exists, skipping template creation."
fi

##############################################################
# 7. Create systemd service for docker compose
##############################################################
info "Creating systemd service apidome.service..."
cat > /etc/systemd/system/apidome.service <<SERVICE
[Unit]
Description=Апи Домик — docker compose stack
Requires=docker.service
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=${PROJECT_DIR}
EnvironmentFile=${PROJECT_DIR}/.env
ExecStart=/usr/bin/docker compose -p ${COMPOSE_PROJECT} --profile production up -d --remove-orphans
ExecStop=/usr/bin/docker compose -p ${COMPOSE_PROJECT} --profile production down
ExecReload=/usr/bin/docker compose -p ${COMPOSE_PROJECT} --profile production pull && \
           /usr/bin/docker compose -p ${COMPOSE_PROJECT} --profile production up -d --remove-orphans
StandardOutput=journal
StandardError=journal
TimeoutStartSec=300

[Install]
WantedBy=multi-user.target
SERVICE

systemctl daemon-reload
systemctl enable apidome.service

##############################################################
# 8. Obtain SSL certificate via certbot
##############################################################
info "Attempting to obtain SSL certificate for $DOMAIN..."
# Temporarily start nginx to serve ACME challenge
systemctl start nginx 2>/dev/null || true

# Remove default nginx site if it conflicts
if [[ -f /etc/nginx/sites-enabled/default ]]; then
  rm -f /etc/nginx/sites-enabled/default
fi

# Create a minimal nginx config for certbot challenge
cat > /etc/nginx/sites-available/apidome-certbot <<NGINXCERTBOT
server {
    listen 80;
    server_name ${DOMAIN} www.${DOMAIN};

    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }

    location / {
        return 200 'Апи Домик — configuring SSL...';
        add_header Content-Type text/plain;
    }
}
NGINXCERTBOT

ln -sf /etc/nginx/sites-available/apidome-certbot /etc/nginx/sites-enabled/apidome-certbot
nginx -t && systemctl reload nginx

mkdir -p "$PROJECT_DIR/certbot/www" "$PROJECT_DIR/certbot/conf"

if certbot certonly \
    --webroot \
    --webroot-path /var/www/html \
    --non-interactive \
    --agree-tos \
    --email "admin@${DOMAIN}" \
    -d "${DOMAIN}" \
    -d "www.${DOMAIN}" 2>/dev/null; then
  info "SSL certificate obtained for $DOMAIN"
  # Copy certs to project certbot directory (symlink letsencrypt)
  ln -sfn /etc/letsencrypt "$PROJECT_DIR/certbot/conf"
else
  warn "Certbot failed. This is normal if DNS is not yet configured."
  warn "After pointing DNS A record to this server's IP, run:"
  warn "  certbot certonly --webroot --webroot-path /var/www/html -d ${DOMAIN} -d www.${DOMAIN}"
  warn "Then restart: systemctl restart apidome"
fi

# Stop system nginx — Docker nginx will take over ports 80/443
systemctl stop nginx
systemctl disable nginx

##############################################################
# 9. Set up certbot auto-renewal
##############################################################
info "Setting up certbot auto-renewal timer..."
systemctl enable certbot.timer 2>/dev/null || \
  (crontab -l 2>/dev/null; echo "0 3 * * * certbot renew --quiet --post-hook 'docker exec apidome_nginx nginx -s reload'") | crontab -

##############################################################
# 10. Start the stack
##############################################################
cd "$PROJECT_DIR"

if grep -q "CHANGEME" "$ENV_FILE" 2>/dev/null; then
  warn "===================================================="
  warn ".env still contains CHANGEME placeholders!"
  warn "Edit $ENV_FILE before starting the stack."
  warn "===================================================="
  warn "To start manually after editing .env:"
  warn "  cd $PROJECT_DIR"
  warn "  docker compose -p apidome --profile production up -d"
else
  info "Starting docker compose stack..."
  docker compose -p "$COMPOSE_PROJECT" --profile production up -d --build
fi

##############################################################
# 11. Final status
##############################################################
echo ""
echo -e "${GREEN}========================================${NC}"
echo -e "${GREEN}  Апи Домик — Setup Complete!${NC}"
echo -e "${GREEN}========================================${NC}"
echo ""
echo "Project directory : $PROJECT_DIR"
echo "Environment file  : $ENV_FILE"
echo "Systemd service   : apidome.service"
echo "Domain            : $DOMAIN"
echo ""
echo "Useful commands:"
echo "  systemctl status apidome"
echo "  docker compose -p apidome --profile production ps"
echo "  docker compose -p apidome --profile production logs -f"
echo "  docker compose -p apidome --profile production logs -f backend"
echo ""
echo "Firewall status:"
ufw status
echo ""
echo "Docker containers:"
docker compose -p "$COMPOSE_PROJECT" --profile production ps 2>/dev/null || true
echo ""
info "Done!"
