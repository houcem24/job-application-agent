#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

TEX_FILE="cv_4.tex"
OUTPUT="houssem_ouerdiane_resume.pdf"
SYNC_WEBSITE=0
WEBSITE_RESUME_REL="../website/public/resume.pdf"
WEBSITE_RESUME_PATH="$SCRIPT_DIR/$WEBSITE_RESUME_REL"

usage() {
  cat <<EOF
Usage: ./build.sh [options]

Options:
  -s, --sync, --sync-website  Sync PDF to website/public/resume.pdf (no-op until a website repo is configured)
      --no-sync               Build resume without syncing to website (default)
  -h, --help                  Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -s|--sync|--sync-website)
      SYNC_WEBSITE=1
      ;;
    --no-sync)
      SYNC_WEBSITE=0
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage
      exit 1
      ;;
  esac
  shift
done

echo "Building resume..."
pdflatex -interaction=nonstopmode "$TEX_FILE"

# Run twice to resolve references
pdflatex -interaction=nonstopmode "$TEX_FILE"

# Clean up auxiliary files
rm -f *.aux *.log *.out

# Rename output to match desired filename
BASE="${TEX_FILE%.tex}"
if [[ "$BASE.pdf" != "$OUTPUT" ]]; then
  mv "$BASE.pdf" "$OUTPUT"
fi

echo "Done: $OUTPUT"

if [[ "$SYNC_WEBSITE" -eq 1 ]]; then
  if [[ -d "$(dirname "$WEBSITE_RESUME_PATH")" ]]; then
    cp "$OUTPUT" "$WEBSITE_RESUME_PATH"
    echo "Synced: $WEBSITE_RESUME_REL"
  else
    echo "Warning: website/public not found, skipping sync." >&2
  fi
fi
