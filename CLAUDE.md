# CLAUDE.md

Agent orientation for this repository: an AI-driven job search and application pipeline built on Claude Code and the
Playwright MCP. It finds working-student and junior data/AI/ML roles in Germany, tracks them in Markdown, and fills out
application forms in a real browser.

Personal notes for the person running it go in `CLAUDE.local.md` (gitignored; Claude Code loads it automatically).
Template: `CLAUDE.local.example.md`.

## Where Things Are

| What | Where |
|------|-------|
| Candidate details, ATS credentials, standing answers, documents | `profile/candidate.md` (gitignored; template `candidate.example.md`) |
| CV source (single source of truth for profile content) | `resume/cv_4.tex` (gitignored; example `cv_example.tex`) |
| Agent rules: search methods, apply workflow, ATS playbook | `applications/JOB_APPLICATION_AGENT.md` |
| Copy-paste prompts and script usage (main entry point) | `applications/USAGE.md` |
| Trackers, working-student track | `applications/working student applications/` |
| Trackers, full-time track | `applications/full time applications/` |
| Company notes (shared by both tracks) | `applications/notes.md` |
| Reusable answers | `applications/answers/application_answers.md` |
| Cover letters | `applications/cover_letters/` (template + build script tracked, letters gitignored) |
| Upload copies of documents | `applications/documents/` (gitignored except README) |
| Encrypted secrets (Gmail App Password, portal passwords) | `secrets/secrets.json` (gitignored), via `get-secret.ps1` / `set-secret.ps1` |

## Personal Files vs. Templates

Everything that holds personal data is gitignored. Each one has a tracked template, and
`applications/scripts/setup.sh` creates any missing personal file from it (it never overwrites):

| Personal file (gitignored) | Template (tracked) |
|----------------------------|--------------------|
| `CLAUDE.local.md` | `CLAUDE.local.example.md` |
| `profile/candidate.md` | `profile/candidate.example.md` |
| `resume/cv_4.tex` | `resume/cv_example.tex` |
| `applications/*/positions.md`, `applied.md`, `needs_manual_email.md` | `*.template.md` in the same folder |
| `applications/notes.md` | `applications/notes.template.md` |
| `applications/answers/application_answers.md` | `application_answers.template.md` |
| `applications/cover_letters/candidate_header.tex` | `candidate_header.example.tex` |
| `secrets/secrets.json` | `secrets/secrets.example.json` |

Also gitignored, no template: `applications/documents/*`, generated cover letters, `applications/reports/*`,
`applications/misc/`, `applications/scripts/.work/`, `.playwright-mcp/`, compiled PDFs, `.claude/settings.local.json`.

## Common Tasks

- **First-time setup:** `bash applications/scripts/setup.sh`, then fill in `profile/candidate.md`, `resume/cv_4.tex` and
  `applications/cover_letters/candidate_header.tex`.
- **Update the CV:** edit `resume/cv_4.tex`, then run `resume/build.sh` (Git Bash on Windows). Copy the PDF into
  `applications/documents/` afterwards.
- **Search / apply / triage:** follow `applications/USAGE.md`.
- **Batch apply:** `applications/scripts/batch-apply.sh --parallel N` (add `--fulltime` for the full-time track).
- **Search StepStone + Indeed:** `node applications/scripts/boards/boards.js status`, then `search --track ft|ws --hours N
  --out DIR` (its own signed-in Chrome profile; run `npm install` in `applications/scripts/boards/` once).
- **Check dead listings:** `applications/scripts/check-listings.sh` (`--fulltime` for the full-time track).
- **Email-only applications:** `applications/scripts/send_email.py` (Gmail SMTP with attachments, USAGE.md 3B).

## Rules for Agents

- Read `profile/candidate.md` before filling any form. Never invent a candidate detail; ask instead.
- Never misrepresent a checkable qualification (language level, degree, experience, residence).
- Check `applied.md` before applying, and record each application there immediately after submitting.
- Upload documents straight from `applications/documents/`; never copy them elsewhere.
- **Never commit personal data.** Before any commit, check `git status` / `git diff --cached` for names, emails, phone
  numbers, addresses, passwords and tracker content. Keep personal values in the gitignored files above and refer to
  them from tracked files (e.g. "the standard ATS password from `profile/candidate.md`").
- `applications/documents/` is the only documents folder and holds the originals: never edit or delete a file there unless asked; outdated versions go to `applications/misc/archiv/` and are never uploaded.

## Environment Notes

- Windows: shell scripts are bash and need Git Bash. `pdflatex` comes from MiKTeX (TeX Live elsewhere).
- Python 3 is used by `update-counters.sh`, `check-listings.sh`, `send_email.py` and the LinkedIn search helpers
  (`pip install -r requirements.txt`).
- Paths contain spaces (`working student applications/`); always quote them.
- `secrets/*.ps1` use Windows DPAPI (current user only), so `secrets.json` cannot be decrypted on another machine.
