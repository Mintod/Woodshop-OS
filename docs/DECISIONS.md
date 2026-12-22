# Phase 1 decisions and defaults

The requirements doc (section 16) left some questions open. Hunter chose to custom-build; for the rest, these defaults were used so work could start. Each is easy to change.

| Question | Default chosen | How to change |
| --- | --- | --- |
| Hosting | Any Node host + managed Postgres. Recommended: Vercel + Neon or Supabase. | Set env vars on another host; nothing is Vercel-specific except the optional cron. |
| Office sign-in | Email + password per user (bcrypt). Google/Microsoft SSO later. | Add an SSO provider to `src/app/api/auth/`. |
| Shop tablet sign-in | 4-6 digit PIN or employee badge QR, per facility chosen on the tablet. Sign-out after 30 idle minutes. 5 wrong PINs locks that tablet for a minute. | `src/lib/session.ts`, `src/lib/auth.ts`. |
| Builder tablet time app (INT-1..3) | Not integrated yet: Shop OS asks builders to log no time at all in Phase 1. | Needs the app's name and export format; Phase 2 work. |
| Label printers | Avery 5163 (bins, 2×4), Avery 5161 (locations, 1×4) and 4×6 thermal, all printed from the browser. | `src/app/labels/print/page.tsx`. |
| Photos and files | Stored in Postgres (downscaled to ~1280 px on the device). | Move to S3-compatible storage when volume grows (`Attachment` table). |
| Uploaded SOP documents | A PDF is drawn into one picture per page on the device doing the upload, and each page becomes a step. Every tablet can then show it without a PDF viewer. The original PDF is not stored, and Word files must be saved as PDF first. Limit 60 pages. | `src/lib/client/sopFiles.ts`. |
| SOP videos | Links only (YouTube and Vimeo play in the step). Video files are too big to keep in Postgres. | Add file storage (S3/R2) first. |
| Realtime | Boards poll every 4 s, task badges every 15 s. Meets the 5-second andon target without websockets. | Swap to Postgres LISTEN / Supabase Realtime later. |
| Escalation timing | Runs from a 1-minute cron call and from open dashboards/TV boards. | `/api/cron/escalate`. |
| Facility scope (DAT-5) | Enforced in the app layer on every query and action. The ledger and audit log are append-only through database triggers. | Postgres row-level security can be added when more facilities go live. |
| Location codes (ORG-4) | Full code is the joined segments, e.g. `HW-A-3-12` (zone-rack-shelf-bin), matching the printed template pack. | Locations page. |
| Shop-walk audit import (5S-6) | CSV with `code,area,item,status,priority,note`; issues and ideas become improvement ideas (the action-item list is Phase 3). | `src/lib/importer.ts`. |
| PO approval limit, paint colors, ERP | Not needed until purchasing (Phase 3) and finishing scheduling (Phase 2). | — |
| SMS | Not used. In-app inbox + web push. | — |
| Kanban sizing safety factor | 1.5 | `suggestBinQty` in `src/lib/kanban.ts`. |
| Escalation defaults | Andon: lead at 5 min, manager at 30 min. Machine down: manager at 15 min if not acknowledged. Machine issue: lead at 24 h. Both bins empty: leads at once, manager at 2 h. Kaizen: manager at 7 days. | Settings page, per facility. |
| Kanban card designer (KAN-9) | Each card stores its own design (`KanbanCard.design`); cards without one use the company default (`Company.settings.kanbanCardDesign`). Sizes 3×5, 4×6, 2×4 (lines up with Avery 5163) and 5½×8½. Export is the browser's Save as PDF. Each bin's card carries that bin's permanent QR, which opens the bin page with "Bin empty: reorder". | `src/lib/cardDesign.ts`, `/kanban/[id]/design`, `/kanban/print`. |
| Daily numbers | One entry per facility per day. Team leads, shop managers and admins enter them; only people with Settings access change targets. "$" means sales value of finished pieces and is optional. A day keeps the targets it was entered with. Results are for the whole shop, never per person (VIS-4). Not shown on TV boards. | `src/lib/output.ts`, `output.enter` in `src/lib/permissions.ts`. |
| Quality ranking | Open problems rank by dollars (time lost × hourly cost + material) when an hourly cost is set, otherwise by minutes lost. Marking one solved stops its earlier entries counting; if it is logged again it returns, flagged "came back". Only leads and up see who logged an entry. | `rankProblems` in `src/lib/quality.ts`, Quality > Setup. |
| Training levels | 0 not trained, 1 learning, 2 with help, 3 on their own, 4 can teach. Level 3 and up counts as cover; a new skill needs 2 people. Leads and up see everyone, others see their own and who to ask. Only leads, managers and admins set levels. | `src/lib/trainingLevels.ts`, `src/lib/training.ts`. |
| Productivity timer | Per piece or stage, not line takt, because builders make whole pieces. Yellow at 80% of target, red past it. One timer per person. Averages are per piece or stage only; names show to leads on running timers but not on boards or TVs, and there is no per-person report (VIS-4). Separate from the builders' time-tracking app. | `src/lib/timerClock.ts`, `src/lib/timer.ts`. |
| Excel exports | Real .xlsx files written by a small in-house writer, because the common Excel packages are unmaintained or pull in many dependencies. Text is always stored as text, so notes can't run as formulas. Leads and office roles only (`dashboard.view`), not builders. The timer file has no names (VIS-4); the quality file shows who logged an entry only to people who see it on the page. | `src/lib/xlsx.ts`, `EXPORTS` in `src/lib/exports.ts`. |
| SOP on a kanban card | One optional SOP per card. The floor sees the link only while the SOP is active and published. It is not printed on the card; scanning the card opens it. | `KanbanCard.sopId`, `liveSop` in `src/lib/sop.ts`. |
