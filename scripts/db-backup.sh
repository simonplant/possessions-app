#!/bin/bash

# Database Backup Script for Possessions App
# Usage: npm run db:backup
#        ./scripts/db-backup.sh [--output-dir /path/to/backups]
#
# Creates compressed database backup using pg_dump
# Backup files are named: possessions_YYYYMMDD_HHMMSS.sql.gz

set -e

# Default values
OUTPUT_DIR="${BACKUP_OUTPUT_DIR:-./backups}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILENAME="possessions_${TIMESTAMP}.sql.gz"

# Parse command line arguments
while [[ $# -gt 0 ]]; do
  case $1 in
    --output-dir)
      OUTPUT_DIR="$2"
      shift 2
      ;;
    --help)
      echo "Usage: $0 [--output-dir /path/to/backups]"
      echo ""
      echo "Options:"
      echo "  --output-dir DIR  Directory to store backup files (default: ./backups)"
      echo ""
      echo "Environment Variables:"
      echo "  DATABASE_URL      PostgreSQL connection string (required)"
      echo "  BACKUP_OUTPUT_DIR Default output directory (if --output-dir not specified)"
      echo ""
      echo "Examples:"
      echo "  npm run db:backup"
      echo "  ./scripts/db-backup.sh --output-dir /mnt/backups"
      exit 0
      ;;
    *)
      echo "Unknown option: $1"
      echo "Use --help for usage information"
      exit 1
      ;;
  esac
done

# Check for required environment variable
if [ -z "$DATABASE_URL" ]; then
  echo "Error: DATABASE_URL environment variable is not set"
  echo ""
  echo "Set it before running this script:"
  echo "  export DATABASE_URL='postgresql://user:password@host:port/database'"
  exit 1
fi

# Check for pg_dump
if ! command -v pg_dump &> /dev/null; then
  echo "Error: pg_dump is not installed"
  echo ""
  echo "Install PostgreSQL client tools:"
  echo "  macOS: brew install postgresql"
  echo "  Ubuntu: sudo apt-get install postgresql-client"
  exit 1
fi

# Check for gzip
if ! command -v gzip &> /dev/null; then
  echo "Error: gzip is not installed"
  exit 1
fi

# Create output directory if it doesn't exist
mkdir -p "$OUTPUT_DIR"

# Full path to backup file
BACKUP_PATH="${OUTPUT_DIR}/${BACKUP_FILENAME}"

echo "============================================"
echo "Possessions Database Backup"
echo "============================================"
echo "Timestamp:   ${TIMESTAMP}"
echo "Output file: ${BACKUP_PATH}"
echo ""

# Start backup
echo "Starting backup..."
START_TIME=$(date +%s)

# Run pg_dump with compression
# Options:
#   --format=plain     Plain SQL format (most portable)
#   --no-owner         Don't output ownership commands (portable across users)
#   --no-privileges    Don't output privilege commands (portable)
#   --clean            Output DROP commands before CREATE
#   --if-exists        Use IF EXISTS with DROP commands
pg_dump "$DATABASE_URL" \
  --format=plain \
  --no-owner \
  --no-privileges \
  --clean \
  --if-exists \
  | gzip > "$BACKUP_PATH"

# Check if backup was created successfully
if [ ! -f "$BACKUP_PATH" ]; then
  echo "Error: Backup file was not created"
  exit 1
fi

END_TIME=$(date +%s)
DURATION=$((END_TIME - START_TIME))
FILE_SIZE=$(du -h "$BACKUP_PATH" | cut -f1)
UNCOMPRESSED_SIZE=$(gzip -l "$BACKUP_PATH" | tail -1 | awk '{print $2}')
UNCOMPRESSED_SIZE_MB=$(echo "scale=2; $UNCOMPRESSED_SIZE / 1048576" | bc)

echo ""
echo "============================================"
echo "Backup Complete!"
echo "============================================"
echo "File:             ${BACKUP_PATH}"
echo "Compressed size:  ${FILE_SIZE}"
echo "Original size:    ${UNCOMPRESSED_SIZE_MB}MB"
echo "Duration:         ${DURATION} seconds"
echo ""

# Verify backup file is not empty and contains SQL
if [ ! -s "$BACKUP_PATH" ]; then
  echo "Warning: Backup file is empty!"
  exit 1
fi

# Quick verification - check if file contains expected content
if gzip -d -c "$BACKUP_PATH" | head -20 | grep -q "PostgreSQL database dump"; then
  echo "Verification:     PASSED (valid PostgreSQL dump)"
else
  echo "Warning: Backup file may not be valid PostgreSQL dump"
fi

echo ""
echo "To restore this backup:"
echo "  npm run db:restore -- --file ${BACKUP_PATH}"
echo ""
echo "Retention policy reminder:"
echo "  - Keep daily backups for 7 days"
echo "  - Keep weekly backups for 4 weeks"
echo "  - Keep monthly backups for 12 months"

# Clean up old backups (optional - keep last 7 daily backups)
BACKUP_COUNT=$(ls -1 "$OUTPUT_DIR"/possessions_*.sql.gz 2>/dev/null | wc -l)
if [ "$BACKUP_COUNT" -gt 7 ]; then
  echo ""
  echo "Note: You have $BACKUP_COUNT backup files."
  echo "Consider removing old backups to save space."
fi
