#!/bin/sh
set -e

if [ "${PRISMA_DB_PUSH:-true}" = "true" ]; then
  echo "Syncing Prisma schema with database..."
  npx prisma db push --skip-generate
fi

exec "$@"
