#!/usr/bin/env bash
set -euo pipefail

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL
    SELECT 'CREATE DATABASE internship_platform_test'
    WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'internship_platform_test')\gexec
EOSQL
