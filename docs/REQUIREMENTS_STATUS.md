# Requirements status

Running done / not-done list for the Shop OS requirements doc (tip from section 17). ✅ done in Phase 1, 🟡 partly, ⏳ later phase.

## Users, roles, organization
- ✅ Roles and seed permission matrix (2.1, 2.2) for Phase 1 areas · `src/lib/permissions.ts`
- 🟡 Permissions editable per company by Admin (2.3): matrix is code-level for now
- 🟡 Machine qualification gate (2.3): warning on the scan page; enforcement blocks operations once jobs exist (Phase 2)
- ✅ ORG-1 company/facility on every record, ORG-2 switch facility, ORG-3 company-level catalog and SOPs, ORG-4 location code scheme, ORG-5 managers edit departments, work centers, locations

## QR system
- ✅ QR-1 URL format `/s/TYPE-ID`, QR-2 permanent IDs, QR-3 type prefixes (BIN, ITM, LOC, MCH, WC, EMP live; others reserved)
- ✅ QR-4 human-readable ID + color bands, QR-5 Avery 5163 / 5161 / 4×6 batch printing, QR-6 replace label with retired-code notice; free-text label maker (Labels → Make a label) for shelves and tool spots
- ✅ QR-7 in-browser scanner with continuous mode (restock or signal many bins), QR-8 fast scan pages, QR-9 unknown code + report bad label, QR-10 scan events
- ✅ QR-11 PWA with offline cache of this facility's scan pages, QR-12 offline action queue with banner, QR-13 deltas never overwrite

## Inventory and kanban
- ✅ INV-1 item fields, INV-2 categories, INV-4 item-per-location min/max/reorder
- 🟡 INV-3 unit conversions (single unit per item for now)
- ✅ KAN-1 cards with A/B bins, KAN-2 one-tap signal, KAN-3 status flow and restock-by-scan, KAN-4 both-bins urgent, KAN-5 duplicate protection, KAN-7 board with filters and age, KAN-8 sizing helper, KAN-9 printed cards plus a card designer (size, color, photo, fields, per-bin reorder QR; print on Letter, one per page, or Save as PDF)
- ⏳ KAN-6 supplier-grouped purchase requests (Phase 3 purchasing)
- ✅ STK-1 min/max auto requests, STK-2 take with number pad and presets, STK-3 transfers (same facility), STK-5 full transaction record
- 🟡 STK-4 counts work; scheduled count calendar and variance approval are later
- 🟡 STK-6 on-hand and ledger views; usage/slow-mover reports later
- ⏳ LUM-*, REM-* lumber lots, offcuts (Phase 2+)

## Machines, SOPs, maintenance
- ✅ MCH-1 registry, MCH-2 status driven by tickets
- ✅ SOP-1 types, SOP-2 steps with photo, key point, safety, settings tables, SOP-3 link to machines, SOP-4 versioning, SOP-5 acknowledgment on next sign-in, SOP-6 "this SOP is wrong", SOP-7 step mode, SOP-8 photo-first editor; upload a PDF as steps, photo markup, video links, QR label per SOP, active/inactive switch
- ✅ MNT-1 three-question report, MNT-2 priority and notifications, MNT-3 status flow with reporter updates, MNT-4 downtime clock, MNT-5 cause, notes, labor (parts later), MNT-6 repeat flag
- ⏳ PM-1..5 preventive maintenance (Phase 3)

## Andon, displays, tasks
- ✅ AND-1 andon on every floor screen, AND-2 categories → responder groups, AND-3 two taps with context, AND-4 states, AND-5 escalation, AND-6 one-tap cause
- ✅ VIS-1 kiosk display tokens, VIS-2 Phase 1 board (andons, machines down, kanban signals), VIS-3 color code, VIS-4 no rankings
- ✅ TSK-1 task engine, TSK-2 routing to groups (configurable per facility), TSK-3 escalation, TSK-4 claim, TSK-5 closing source closes tasks
- ✅ NTF-1 in-app + web push, NTF-3 shared tablets get no personal push, NTF-4 every notification links to its record
- ⏳ Email and daily digest, NTF-2 quiet hours

## Daily dashboard (modeled on Kaizenify)
- ✅ Home screen and ☰ menu grouped into Main tools, Shop and Admin, the same for PIN and email sign-in · `src/lib/nav.ts`
- ✅ End-of-day entry (pieces, people, labor hours, optional dollar value, note), daily targets, and charts for pieces, $ per labor hour and minutes per piece · `/dashboard`, `/dashboard/enter`
- ✅ Quality tool: defect and lost-time log with photos, top 3 problems, mark solved, editable lists · `/quality`
- ✅ Training matrix: people by skill, single-person risks, SOP links, requests to learn; machine skills keep the qualified list in step · `/training`
- ✅ Productivity timer: target time per piece or stage, green / yellow / red, averages per piece, jobs on the dashboard and shop TVs · `/timer`
- ✅ Export to Excel from Dashboard, Kanban, Inventory, Quality, Training and Timer · `src/lib/exports.ts`, `/api/export/[kind]`
- ✅ Kanban card to SOP link, on the bin's scan page, the refill board and the card list
- ✅ Trail at the top of every page (Home › Kanban › item) · `src/lib/crumbs.ts`

## Improvement
- ✅ KZN-1 under-a-minute submit with 8-waste buttons, KZN-2 statuses with submitter notified, KZN-3 7-day escalation
- ✅ 5S-6 import shop-walk findings as ideas
- ⏳ Kaizen board, wins board, PDCA, 5S audits, red tags (Phase 3)

## Data and platform
- ✅ DAT-1 ledger-only stock changes (DB trigger), DAT-3 audit log on every change (append-only trigger), DAT-4 idempotent offline writes
- 🟡 DAT-5 facility scope enforced in the app, not yet with Postgres RLS
- ✅ Screens 1-23 from section 13.1
- ✅ UI-1..6 floor-mode rules (big targets, number pads, voice notes, green check + undo)
- ✅ NFR-12 automated tests for ledger, kanban, offline sync, permissions
- ⏳ NFR-8 full CSV export, NFR-9 documented REST API, NFR-11 translation file
- ⏳ Phase 2: work orders, travelers, WIP board, finishing booth board, inspections
