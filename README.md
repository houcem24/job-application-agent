# Job Application AI

An AI agent pipeline that searches for jobs, keeps track of them, and fills out application forms for you. It runs on
[Claude Code](https://claude.com/claude-code) and the [Playwright MCP](https://github.com/microsoft/playwright-mcp)
server.

It is set up for **working-student and junior data / AI / ML roles in Germany**. The role scope, filters, and answers
are plain Markdown, so you can change them for another field or country.

---

## What It Does

- **Searches** the four main German job boards on every pass: LinkedIn, StepStone, Indeed and Xing. Pages that block
  plain HTTP are opened in the Playwright browser, plus company career pages as an extra. Each pass filters out
  senior roles, staffing-agency spam, video-interview and personality-test processes, and duplicates. It ends with a
  per-board count.
- **Tracks** every listing in Markdown, in two separate tracks (working student and full-time). Each listing moves
  through *to apply*, *applied*, *need verification*, *skipped*, *manual application required*, or
  *needs manual email*. Every row carries the date it was found.
- **Applies** in a real browser. It logs in or creates ATS accounts, fills the forms, uploads the CV and documents,
  writes a cover letter for each role (LaTeX to PDF), gets email OTP codes through the Gmail MCP, and records the
  result right away.
- **Sends email applications.** When a posting asks for applications by email, `send_email.py` sends the cover letter
  and documents as attachments over Gmail SMTP.
- **Runs in parallel.** `batch-apply.sh` starts several headless or visible `claude -p` workers, each with its own
  browser profile. It merges each worker's result into the trackers as soon as that worker finishes, and it has
  timeouts and usage-limit detection.
- **Learns from failures.** Applications that get stuck are first retried in Playwright and then parked with a short
  reason. A triage prompt reviews them, turns repeated problems into new rules in the agent instructions, and puts
  fixable jobs back in the queue.

## How It Works

```mermaid
flowchart LR
    A[Search prompt] -->|LinkedIn / StepStone / Indeed / Xing| B[positions.md]
    B --> C{batch-apply.sh}
    C -->|worker 1..N<br/>own browser each| D[Company ATS<br/>Workday, SuccessFactors, Personio, ...]
    D -->|APPLIED| E[applied.md]
    D -->|VERIFY| F[Need Verification]
    D -->|EMAIL| G[needs_manual_email.md]
    D -->|DEAD| H[removed]
    G -->|send_email.py| E
    F -->|triage prompt| B
    F -->|new rule| I[JOB_APPLICATION_AGENT.md]
```

The agent's behavior is defined in three files:

| File | Role |
|------|------|
| [`profile/candidate.md`](profile/candidate.example.md) | Who you are: contact details, ATS credentials, education, work authorization, standing answers to screening questions, documents |
| [`applications/JOB_APPLICATION_AGENT.md`](applications/JOB_APPLICATION_AGENT.md) | How to work: search methods for each job board, the apply workflow, an ATS playbook (Workday, SuccessFactors, Greenhouse, Personio, softgarden, iCIMS, ...), honesty rules, writing style |
| [`applications/USAGE.md`](applications/USAGE.md) | What to run: copy-paste prompts and script commands |

## Personal Data Stays Local

Everything that identifies you is **gitignored**: your profile, CV source, trackers, notes, cover letters, documents,
secrets and agent memory. Each of these has a **tracked template** next to it, and `setup.sh` creates the missing
ones:

| Your file (gitignored) | Template (tracked) |
|------------------------|--------------------|
| `profile/candidate.md` | `profile/candidate.example.md` |
| `CLAUDE.local.md` | `CLAUDE.local.example.md` |
| `resume/cv_4.tex` | `resume/cv_example.tex` |
| `applications/<track>/positions.md`, `applied.md`, `needs_manual_email.md` | `*.template.md` in the same folder |
| `applications/notes.md` | `applications/notes.template.md` |
| `applications/answers/application_answers.md` | `applications/answers/application_answers.template.md` |
| `applications/cover_letters/candidate_header.tex` | `applications/cover_letters/candidate_header.example.tex` |
| `secrets/secrets.json` | `secrets/secrets.example.json` |

Tracked files never hold personal values. They point at the gitignored ones instead, for example "the standard ATS
password from `profile/candidate.md`".

## Repository Structure

```
.
├── CLAUDE.md                        # Agent orientation (personal notes go in CLAUDE.local.md)
├── profile/
│   └── candidate.example.md         # Copy to candidate.md (gitignored) and fill in
├── resume/
│   ├── cv_example.tex               # Example CV (the author's); copy to cv_4.tex
│   ├── resume.cls                   # LaTeX class
│   └── build.sh                     # Builds the CV PDF
├── secrets/
│   ├── get-secret.ps1               # Reads one DPAPI-encrypted secret (Windows)
│   ├── set-secret.ps1               # Adds/replaces one secret
│   └── secrets.example.json         # Empty store; copy to secrets.json
└── applications/
    ├── USAGE.md                     # Prompts and commands (start here)
    ├── JOB_APPLICATION_AGENT.md     # Agent instructions
    ├── working student applications/
    │   └── *.template.md            # positions / applied / needs_manual_email
    ├── full time applications/      # Same structure, FT-prefixed IDs
    ├── notes.template.md            # Company notes and search-pass write-ups
    ├── answers/                     # Reusable answers (template)
    ├── cover_letters/               # LaTeX template, header example, build script
    ├── documents/                   # Your upload copies (gitignored, see README)
    ├── reports/                     # Triage reports (gitignored)
    └── scripts/
        ├── setup.sh                 # Creates your personal files from the templates
        ├── batch-apply.sh           # Parallel application orchestrator
        ├── check-listings.sh        # Removes dead listings
        ├── update-counters.sh       # Refreshes tracker counts
        ├── send_email.py            # Email applications with attachments (Gmail SMTP)
        └── linkedin_search/         # Fast LinkedIn guest-API search helpers
```

## Getting Started

### Prerequisites

- [Claude Code](https://docs.claude.com/en/docs/claude-code/overview)
- Node.js (for `npx @playwright/mcp`)
- Python 3 (`pip install -r requirements.txt`)
- A LaTeX distribution with `pdflatex` (TeX Live, MacTeX, or MiKTeX)
- Bash (Git Bash on Windows)
- Optional: the Gmail connector in Claude, so the agent can read verification codes
- Optional: a Gmail App Password, for sending email applications with `send_email.py`

### Setup

1. **Clone the repo and add the Playwright MCP server**

   ```bash
   git clone https://github.com/houcem24/job-application-agent.git
   cd job-application-agent
   claude mcp add playwright -- npx @playwright/mcp@latest
   ```

2. **Create your personal files from the templates**

   ```bash
   bash applications/scripts/setup.sh
   ```

3. **Fill them in**
   - `profile/candidate.md`: contact details, ATS password (use one only for job portals), work authorization,
     standing answers, documents.
   - `resume/cv_4.tex`: your CV (the copy is the author's, as an example). Build it with `./resume/build.sh` and put
     the PDF in `applications/documents/` under the names in [its README](applications/documents/README.md).
   - `applications/cover_letters/candidate_header.tex`: the header for your cover letters.
   - `CLAUDE.local.md`: short facts and preferences every session should know.

4. **Secrets (optional, Windows).** To send email applications, store a Gmail App Password:

   ```powershell
   secrets/set-secret.ps1 -Name gmail_app
   ```

5. **Adjust the targeting (optional).** Edit "Target Roles and Interests" in `JOB_APPLICATION_AGENT.md` and the
   prompts in `USAGE.md` to change roles, seniority, location, or language rules.

### Usage

Start Claude Code in the repo and paste a prompt from [`USAGE.md`](applications/USAGE.md):

1. **Search:** the search prompts fill `positions.md` with new, verified, deduplicated listings from all four boards.
2. **Apply:** apply interactively, or run the batch:

   ```bash
   cd applications
   ./scripts/check-listings.sh                  # remove dead links first
   ./scripts/batch-apply.sh --dry-run           # preview the queue
   ./scripts/batch-apply.sh --max 10 --parallel 3
   ./scripts/batch-apply.sh --fulltime --parallel 3   # full-time track
   ```

3. **Email applications:** prompt 3B sends every entry in `needs_manual_email.md` with `send_email.py`.
4. **Triage:** the triage prompts work through Need Verification in Playwright and write a plain-English report.

## Design Principles

- **Honest by default.** The agent never claims a language level, degree, experience, or residence the candidate does
  not have. It doesn't answer "are you an AI?" checks either; those go to a human.
- **Every job ends in a known state.** Each opened listing ends as Applied, Dead, Need Verification, Manual
  Application Required, or Needs Manual Email. Nothing is dropped silently.
- **No duplicates.** `applied.md` is checked before every application and updated right after each one. Every search
  pass ends with a duplicate sweep.
- **Employer sites first.** Listings are resolved to the employer's own ATS. Board-native flows (LinkedIn Easy Apply,
  Indeed Apply) are only used when the job has no other route.
- **Try before parking.** A stuck application is retried in the real browser before it is parked, and the reason left
  for the human is a short label such as "Needs captcha".
- **No CAPTCHA bypassing.** Real CAPTCHA challenges go to a human.

## Disclaimer

This is a personal productivity tool. You are responsible for every application submitted in your name. Review your
profile and answers carefully, follow each job board's terms of service, and keep parallelism reasonable. Automated
use of some job boards may be restricted by their terms.

## License

[MIT](LICENSE)
