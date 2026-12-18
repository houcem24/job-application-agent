#!/usr/bin/env python3
"""Send an email from the candidate's Gmail account via Gmail SMTP, with file attachments.

Sender name and address come from profile/candidate.md (the **Full Name** and **Email** rows),
or from the APPLICANT_NAME / APPLICANT_EMAIL environment variables.
Uses the Gmail App Password stored as the `gmail_app` secret (secrets/secrets.json, DPAPI).
Attachments are read straight from disk, so any PDF in applications/documents/ works.

Examples:
  python send_email.py --to hr@example.com --subject "Application: Data Analyst" \
      --body-file email.txt \
      --attach ../documents/houssem_ouerdiane_resume.pdf \
      --attach ../documents/houssem_ouerdiane_reference_magna.pdf
  python send_email.py --to me@example.com --subject Test --body "Hi" --dry-run
"""
import argparse
import mimetypes
import os
import re
import smtplib
import subprocess
import sys
from email.message import EmailMessage
from email.utils import formataddr, make_msgid
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
PROFILE = REPO / "profile" / "candidate.md"
GET_SECRET = REPO / "secrets" / "get-secret.ps1"
MAX_TOTAL = 25 * 1024 * 1024


def profile_field(label):
    """Value of a `| **label** | value |` row in profile/candidate.md, or ''."""
    if not PROFILE.is_file():
        return ""
    m = re.search(r"^\|\s*\*\*" + re.escape(label) + r"\*\*\s*\|\s*([^|]+?)\s*\|", PROFILE.read_text(encoding="utf-8"), re.M)
    return m.group(1) if m else ""


SENDER = os.environ.get("APPLICANT_EMAIL") or (profile_field("Email").split() or [""])[0]
SENDER_NAME = os.environ.get("APPLICANT_NAME") or profile_field("Full Name")


def app_password():
    out = subprocess.run(
        ["powershell", "-NoProfile", "-File", str(GET_SECRET), "gmail_app"],
        capture_output=True, text=True,
    )
    pw = out.stdout.strip().replace(" ", "")
    if out.returncode != 0 or not pw:
        sys.exit("ERROR: no 'gmail_app' secret. Store the Gmail App Password with "
                 "secrets/set-secret.ps1 -Name gmail_app")
    return pw


def build(args):
    msg = EmailMessage()
    msg["From"] = formataddr((SENDER_NAME, SENDER))
    msg["To"] = ", ".join(args.to)
    if args.cc:
        msg["Cc"] = ", ".join(args.cc)
    msg["Subject"] = args.subject
    msg["Message-ID"] = make_msgid(domain="gmail.com")
    body = Path(args.body_file).read_text(encoding="utf-8") if args.body_file else (args.body or "")
    msg.set_content(body)

    total = 0
    for p in args.attach or []:
        path = Path(p)
        if not path.is_file():
            sys.exit(f"ERROR: attachment not found: {path}")
        data = path.read_bytes()
        total += len(data)
        ctype, _ = mimetypes.guess_type(path.name)
        maintype, subtype = (ctype or "application/octet-stream").split("/", 1)
        msg.add_attachment(data, maintype=maintype, subtype=subtype, filename=path.name)
    if total > MAX_TOTAL:
        sys.exit(f"ERROR: attachments total {total} bytes, over Gmail's 25MB limit")
    return msg


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap =argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--to", action="append", required=True)
    ap.add_argument("--cc", action="append")
    ap.add_argument("--bcc", action="append")
    ap.add_argument("--subject", required=True)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--body")
    g.add_argument("--body-file")
    ap.add_argument("--attach", action="append", help="file path; repeat for several")
    ap.add_argument("--dry-run", action="store_true", help="build the message and print a summary, don't send")
    args = ap.parse_args()

    if not SENDER:
        sys.exit("ERROR: no sender address. Fill in profile/candidate.md or set APPLICANT_EMAIL.")
    msg = build(args)
    atts = [(a.get_filename(), len(a.get_content())) for a in msg.iter_attachments()]
    print(f"To: {msg['To']}" + (f" | Cc: {msg['Cc']}" if args.cc else ""))
    print(f"Subject: {msg['Subject']}")
    for name, size in atts:
        print(f"Attachment: {name} ({size} bytes)")
    if args.dry_run:
        print("DRY RUN, not sent.")
        return

    recipients = args.to + (args.cc or []) + (args.bcc or [])
    with smtplib.SMTP_SSL("smtp.gmail.com", 465) as s:
        s.login(SENDER, app_password())
        s.send_message(msg, to_addrs=recipients)
    print(f"SENT {msg['Message-ID']}")


if __name__ == "__main__":
    main()
