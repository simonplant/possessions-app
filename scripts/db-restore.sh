#!/bin/bash

# Database Restore Script for Possessions App
# Usage: npm run db:restore -- --file /path/to/backup.sql.gz
#        ./scripts/db-restore.sh --file /path/to/backup.sql.gz
#
# Restores database from a backup file created by db-backup.sh
#
# WARNING: This will DROP all existing data in the database!

set -e

# Default values
BACKUP_FILE=""
SKIP_CONFIRMATION=false
DRY_RUN=false

# Parse command line arguments
while [[ $# -gt 0 ]]; do
  case $1 in
    --file)
      BACKUP_FILE="$2"
      shift 2
      ;;
    --yes|-y)
      SKIP_CONFIRMATION=true
      shift
      ;;
    --dry-run)
      DRY_RUN=true
      shift
      ;;
    --help)
      echo "Usage: $0 --file /path/to/backup.sql.gz [--yes] [--dry-run]"
      echo ""
      echo "Options:"
      echo "  --file FILE     Path to backup file (required)"
      echo "  --yes, -y       Skip confirmation prompt"
      echo "  --dry-run       Verify backup without restoring"
      echo ""
      echo "Environment Variables:"
      echo "  DATABASE_URL    PostgreSQL connection string (required)"
      echo ""
      echo "Examples:"
      echo "  npm run db:restore -- --file ./backups/possessions_20260112_120000.sql.gz"
      echo "  ./scripts/db-restore.sh --file backup.sql.gz --yes"
      echo "  ./scripts/db-restore.sh --file backup.sql.gz --dry-run"
      exit 0
      ;;
    *)
      echo "Unknown option: $1"
      echo "Use --help for usage information"
      exit 1
      ;;
  esac
done

# Check for required arguments
if [ -z "$BACKUP_FILE" ]; then
  echo "Error: --file argument is required"
  echo "Usage: $0 --file /path/to/backup.sql.gz"
  exit 1
fi

# Check if backup file exists
if [ ! -f "$BACKUP_FILE" ]; then
  echo "Error: Backup file not found: $BACKUP_FILE"
  exit 1
fi

# Check for required environment variable
if [ -z "$DATABASE_URL" ]; then
  echo "Error: DATABASE_URL environment variable is not set"
  echo ""
  echo "Set it before running this script:"
  echo "  export DATABASE_URL='postgresql://user:password@host:port/database'"
  exit 1
fi

# Check for psql
if ! command -v psql &> /dev/null; then
  echo "Error: psql is not installed"
  echo ""
  echo "Install PostgreSQL client tools:"
  echo "  macOS: brew install postgresql"
  echo "  Ubuntu: sudo apt-get install postgresql-client"
  exit 1
fi

# Check for gzip/gunzip
if ! command -v gunzip &> /dev/null; then
  echo "Error: gunzip is not installed"
  exit 1
fi

# Get file info
FILE_SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
FILE_DATE=$(stat -c %y "$BACKUP_FILE" 2>/dev/null || stat -f %Sm "$BACKUP_FILE" 2>/dev/null)

echo "============================================"
echo "Possessions Database Restore"
echo "============================================"
echo "Backup file:  $BACKUP_FILE"
echo "File size:    $FILE_SIZE"
echo "File date:    $FILE_DATE"
echo ""

# Verify backup file
echo "Verifying backup file..."
if ! gzip -t "$BACKUP_FILE" 2>/dev/null; then
  echo "Error: Backup file is not a valid gzip file"
  exit 1
fi

# Check if file contains PostgreSQL dump header
if ! gzip -d -c "$BACKUP_FILE" | head -20 | grep -q "PostgreSQL database dump"; then
  echo "Error: File does not appear to be a valid PostgreSQL dump"
  exit 1
fi

echo "Backup file verification: PASSED"
echo ""

# Get some stats from the backup
TABLE_COUNT=$(gzip -d -c "$BACKUP_FILE" | grep -c "^CREATE TABLE" || true)
echo "Tables in backup: $TABLE_COUNT"

# Dry run - just verify
if [ "$DRY_RUN" = true ]; then
  echo ""
  echo "============================================"
  echo "Dry Run Complete"
  echo "============================================"
  echo "Backup file is valid and ready for restore."
  echo "Remove --dry-run to perform actual restore."
  exit 0
fi

# Extract database name from DATABASE_URL for display
DB_NAME=$(echo "$DATABASE_URL" | sed -n 's/.*\/\([^?]*\).*/\1/p')

echo ""
echo "============================================"
echo "WARNING: DESTRUCTIVE OPERATION"
echo "============================================"
echo ""
echo "This will:"
echo "  1. DROP all existing tables in database: $DB_NAME"
echo "  2. Restore from backup: $BACKUP_FILE"
echo ""
echo "ALL EXISTING DATA WILL BE LOST!"
echo ""

# Confirmation prompt
if [ "$SKIP_CONFIRMATION" != true ]; then
  read -p "Are you sure you want to continue? Type 'yes' to confirm: " CONFIRM
  if [ "$CONFIRM" != "yes" ]; then
    echo "Restore cancelled."
    exit 0
  fi
fi

echo ""
echo "Starting restore..."
START_TIME=$(date +%s)

# Restore the database
# The backup file includes DROP statements, so it will clean up existing tables
gzip -d -c "$BACKUP_FILE" | psql "$DATABASE_URL" --quiet --set ON_ERROR_STOP=on

END_TIME=$(date +%s)
DURATION=$((END_TIME - START_TIME))

echo ""
echo "============================================"
echo "Restore Complete!"
echo "============================================"
echo "Duration: ${DURATION} seconds"
echo ""

# Verify restore by checking table count
echo "Verifying restore..."
RESTORED_TABLES=$(psql "$DATABASE_URL" -t -c "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'" | tr -d ' ')
echo "Tables in database: $RESTORED_TABLES"

if [ "$RESTORED_TABLES" -gt 0 ]; then
  echo "Verification: PASSED"
else
  echo "Warning: No tables found after restore. This may indicate an issue."
fi

echo ""
echo "============================================"
echo "Post-Restore Checklist"
echo "============================================"
echo "[ ] Verify application can connect to database"
echo "[ ] Check that users can log in"
echo "[ ] Verify critical data is present"
echo "[ ] Test key features (search, create item, etc.)"
echo ""
