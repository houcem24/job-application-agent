# Candidate Profile

> Copy this file to `profile/candidate.md` and fill it in. `candidate.md` is gitignored because it holds
> personal data and the ATS account password. Every agent and batch worker reads it as the single source of
> truth for who they are applying as. Detailed CV content (projects, bullet points) comes from `resume/cv_4.tex`.

## Contact Details

| Field | Value |
|-------|-------|
| **Full Name** | Jane Doe |
| **Email** | jane.doe@example.com (must be the inbox connected to the Gmail MCP, used for OTP codes) |
| **Phone** | +49 170 0000000 (national format without prefix: 1700000000) |
| **Date of Birth** | 01 January 2000 (01-01-2000 / DD-MM-YYYY; 01/01/2000 in MM/DD/YYYY forms) |
| **Place of Birth** | City, Country |
| **Location** | City, Germany (open to relocate anywhere in Germany) |
| **Address** | Street 1, 12345 City, Germany |
| **GitHub** | https://github.com/your-username |
| **LinkedIn** | https://www.linkedin.com/in/your-profile/ |
| **Website** | None |

## ATS Account Credentials

Used to log in to or create accounts on company ATS platforms (Workday, SuccessFactors, Softgarden, Greenhouse, ...).
Use a password that is unique to job portals, never your email or LinkedIn password.

| Field | Value |
|-------|-------|
| **Email** | jane.doe@example.com |
| **Password** | CHANGE_ME |

Password rules seen on strict portals: 10-32 characters, upper + lower + digit + special character, and no more than
2 identical consecutive characters.

## Form Values (exact strings for scripted fills)

`JOB_APPLICATION_AGENT.md` uses these placeholders in its form-filling snippets.

| Placeholder used in JOB_APPLICATION_AGENT.md | Value |
|------|-------|
| `<PHONE_E164 from profile/candidate.md>` | +491700000000 |
| `<PHONE_NATIONAL from profile/candidate.md>` | 1700000000 (when the country code is a separate field) |
| `<ADDRESS from profile/candidate.md>` | Street 1, 12345 City, Germany |
| `<CITY from profile/candidate.md>` | City, Germany |
| `<LINKEDIN_URL from profile/candidate.md>` | https://www.linkedin.com/in/your-profile/ |
| softgarden username | Firstname.Lastname (softgarden logins use a username, not the email) |
| Date of birth for typed date pickers | `1. Jan 2000` |
| Self-reported personality type | XXXX |

## Education

- **MSc in Artificial Intelligence** -- University Name, Germany (Oct 2024 -- Present), current GPA X.X, expected completion Month YYYY
- **Bachelor / Engineering Degree in Data Science** -- University Name, Country (Sep 2018 -- Oct 2023), GPA X.X (German scale X.X)
- **School-leaving certificate** -- Diploma name, Year, grade X (German scale X,X). Only used when a form explicitly asks for it.

## Experience (most recent first)

1. **Working Student Data Analyst** -- Company, City, Germany (Feb 2023 -- Aug 2025)
2. **Teaching Assistant** -- University, City, Germany (Dec 2022 -- Mar 2023)
3. **Data Science Intern** -- Company, City, Country (Aug -- Sep 2022)

Most recent employer (for "current/most recent employer" questions): Company

## Languages

English (C1), German (B2), ...

Never claim a higher level than listed here. A hard requirement above it is a genuine blocker, not a judgment call.

## References

| # | Name | Title | Company | Relationship | Contact |
|---|------|-------|---------|--------------|---------|
| 1 | Name | Title | Company | Line manager | email / phone |

If a form needs a direct contact that is not listed here, ask the candidate -- never invent one.

## Work Authorization & Availability

- **Citizenship:** Country
- **Authorized to work in Germany:** Yes / No (describe permit type)
- **Requires visa/employer sponsorship:** No
- **Work-permit paragraph (only if a form asks):** e.g. §16b Abs. 1 AufenthG
- **Authorization for countries other than Germany:** STOP and ask
- **Open to relocation:** Yes, anywhere in Germany
- **Open to remote work:** Yes
- **Open to travel:** Yes
- **Available full-time:** Yes (even for working-student/internship roles)
- **Currently enrolled as a student:** Yes, expected completion Month YYYY
- **Available from:** Immediately
- **Lives in/near a given city:** answer factually; if free text is allowed, add "open to relocating for the right role"

## Standing Answers

| Question | Answer |
|----------|--------|
| Salary expectation (working student) | Open to discussion |
| Salary expectation (full-time, text) | EUR 45,000 gross per year |
| Salary expectation (full-time, numeric field) | 45000 |
| Earliest start date | Immediately |
| Notice period | 2 weeks |
| Driving licence | Yes (Class B) |
| Relation to a government official | No |
| Relative working at the employer | No |
| First-generation university student | No |
| Previously worked at the company | No |
| Signed a non-compete | No |
| Self-reported personality type (only when a form asks you to type one in) | XXXX |

## Voluntary Disclosure (EEO) Fields

- **Gender:** ...
- **Disability:** No / Prefer not to answer
- **Veteran status:** Not applicable
- **Ethnicity/Race:** Prefer not to answer
- **Nationality:** Country

## Documents

All documents live in `applications/documents/` (gitignored; see the README there), outdated versions in `applications/misc/archiv/`. Rules for when each one is attached are in `applications/JOB_APPLICATION_AGENT.md`, Key Files. Record the
personal facts the agent needs about each document here:

| Document | Path | Notes |
|----------|------|-------|
| Transcript | `applications/documents/houssem_ouerdiane_notenspiegel_master.pdf` | Current grade average |
| Reference letter | `applications/documents/houssem_ouerdiane_reference_magna.pdf` | Who wrote it, period covered |
| Enrollment certificate | `applications/documents/houssem_ouerdiane_studienverlaufsbescheinigung.pdf` | Semester it covers; renew each semester |
| Residence/work permit scan | `applications/documents/houssem_ouerdiane_permit_front.jpg`, `..._back.jpg` | Permit type, legal paragraph, validity |
| School-leaving certificate | `applications/documents/houssem_ouerdiane_baccalaureate.pdf` | Original grade and German-scale conversion |
| Language certificates | `applications/documents/houssem_ouerdiane_ielts_c1.pdf` | Test, date, score, CEFR level |

The file names above are the ones the agent instructions use; keep them, or rename them and update
`JOB_APPLICATION_AGENT.md`, `batch-apply.sh` and `applications/documents/README.md` together.
