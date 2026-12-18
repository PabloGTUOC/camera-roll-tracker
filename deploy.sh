#!/bin/bash
set -e

NAS_USER="root"

if [ -n "${NAS_HOST:-}" ]; then
  RESOLVED_HOST="$NAS_HOST"
else
  RESOLVED_HOST=""
  for candidate in nas 192.168.50.174; do
    if ssh -o BatchMode=yes -o ConnectTimeout=5 "$NAS_USER@$candidate" true 2>/dev/null; then
      RESOLVED_HOST="$candidate"
      break
    fi
  done
  if [ -z "$RESOLVED_HOST" ]; then
    echo "NAS not reachable: connect Tailscale on this Mac or be on the home network" >&2
    exit 1
  fi
fi

echo "→ Deploying to $RESOLVED_HOST"

echo "→ Checking EDIT_TOKEN on NAS..."
if ! ssh -o ConnectTimeout=10 "$NAS_USER@$RESOLVED_HOST" "test -f /root/camera-roll-tracker.env && grep -qE '^EDIT_TOKEN=.+' /root/camera-roll-tracker.env"; then
  echo "Error: /root/camera-roll-tracker.env is missing or does not contain a non-empty EDIT_TOKEN= line on the NAS."
  echo "Create it on the NAS before deploying:"
  echo "  ssh $NAS_USER@$RESOLVED_HOST"
  echo "  printf 'EDIT_TOKEN=your-secret-token\n' > /root/camera-roll-tracker.env && chmod 600 /root/camera-roll-tracker.env"
  exit 1
fi

echo "→ Building frontend image (linux/amd64)..."
docker build --platform linux/amd64 -f Dockerfile.frontend -t camera-roll-frontend:latest .

echo "→ Building backend image (linux/amd64)..."
docker build --platform linux/amd64 -f backend/Dockerfile -t camera-roll-backend:latest ./backend

echo "→ Saving images..."
docker save camera-roll-frontend:latest | gzip > /tmp/camera-roll-frontend.tar.gz
docker save camera-roll-backend:latest | gzip > /tmp/camera-roll-backend.tar.gz

echo "→ Transferring to NAS..."
scp -o ConnectTimeout=10 /tmp/camera-roll-frontend.tar.gz "$NAS_USER@$RESOLVED_HOST:/tmp/"
scp -o ConnectTimeout=10 /tmp/camera-roll-backend.tar.gz "$NAS_USER@$RESOLVED_HOST:/tmp/"

echo "→ Loading and restarting on NAS..."
ssh -o ConnectTimeout=10 "$NAS_USER@$RESOLVED_HOST" << 'EOF'
  docker load < /tmp/camera-roll-frontend.tar.gz
  docker load < /tmp/camera-roll-backend.tar.gz
  docker stop camera-roll-frontend camera-roll-backend
  docker rm camera-roll-frontend camera-roll-backend
  docker run -d \
    --name camera-roll-backend \
    --network docker-composer-camera-roll-tracker_default \
    --restart unless-stopped \
    --env-file /root/camera-roll-tracker.env \
    -e DB_HOST=camera-roll-db \
    -e DB_USER=root \
    -e DB_PASSWORD=root \
    -e DB_NAME=camera_roll_tracker \
    camera-roll-backend:latest
  docker run -d \
    --name camera-roll-frontend \
    --network docker-composer-camera-roll-tracker_default \
    --restart unless-stopped \
    -p 8081:80 \
    camera-roll-frontend:latest
  rm /tmp/camera-roll-frontend.tar.gz /tmp/camera-roll-backend.tar.gz
  echo "✓ Done"
EOF

echo "→ Cleaning up local temp files..."
rm /tmp/camera-roll-frontend.tar.gz /tmp/camera-roll-backend.tar.gz

echo "✓ Deploy complete!"
