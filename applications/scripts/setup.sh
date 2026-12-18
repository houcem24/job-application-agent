#!/usr/bin/env bash
# Creates every personal (gitignored) file that is missing, from its tracked template.
# Never overwrites an existing file, so it is safe to re-run at any time.
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO"

copy_if_missing() {
  local template="$1" target="$2"
  if [[ -e "$target" ]]; then
    echo "  keep    $target"
  else
    mkdir -p "$(dirname "$target")"
    cp "$template" "$target"
    echo "  created $target"
  fi
}

echo "Setting up personal files in $REPO"
copy_if_missing "CLAUDE.local.example.md"                     "CLAUDE.local.md"
copy_if_missing "profile/candidate.example.md"                "profile/candidate.md"
copy_if_missing "resume/cv_example.tex"                       "resume/cv_4.tex"
copy_if_missing "applications/notes.template.md"              "applications/notes.md"
copy_if_missing "applications/answers/application_answers.template.md" "applications/answers/application_answers.md"
copy_if_missing "applications/cover_letters/candidate_header.example.tex" "applications/cover_letters/candidate_header.tex"
copy_if_missing "secrets/secrets.example.json"                "secrets/secrets.json"
for track in "working student applications" "full time applications"; do
  for f in positions applied needs_manual_email; do
    copy_if_missing "applications/$track/$f.template.md" "applications/$track/$f.md"
  done
done
mkdir -p applications/documents applications/reports

cat <<EOF

Next steps:
  1. Fill in profile/candidate.md (contact details, ATS password, standing answers, documents).
  2. Replace resume/cv_4.tex with your CV and run resume/build.sh; copy the PDF into applications/documents/.
  3. Fill in applications/cover_letters/candidate_header.tex.
  4. Put your other documents in applications/documents/ (see its README.md).
EOF
