# Rak materi: ready-made materials by field

| Attribute | Value |
|---|---|
| **Version** | v0.0.34 |
| **Date** | 2026-12-02 |
| **Status** | In Progress |
| **Author** | Sulthan Adam Rahmadi |
| **Type** | Feature |
| **Area** | frontend / backend / shared / docs |
| **Branch** | `adam/material-library` |

## Why
A new user had to upload material before Deep Notes could do anything. The library gives every field of study a
starting shelf, so a student can open a workspace and ask Bubi questions within seconds.

## Changes
- Library of 66 openly licensed materials in 22 fields (kedokteran, keperawatan dan kesehatan masyarakat, farmasi,
  psikologi, biologi, kimia, fisika, matematika dan statistika, pemrograman, kecerdasan buatan, keamanan siber,
  arsitektur, teknik sipil, teknik elektro, manajemen, akuntansi, ekonomi, hukum, pendidikan, pertanian,
  komunikasi, desain). Each field has three: Indonesian Wikipedia articles (CC BY-SA 4.0) and, in 19 fields, an
  English open-access journal article (CC BY 4.0). Text is stored page by page, so answers cite pages.
- New page "Rak materi" (`/library`): search (title, summary, field, author), field filter, a card per material
  with summary, language, page count, licence and a link to the original. "Buat workspace dari rak ini" creates a
  private workspace with the field's three materials; materials can also be picked across fields (up to 10) to start
  a new workspace or to add to an existing one.
- In a workspace, "Rak materi" sits next to "Pilih file" in the sources panel and marks materials already added.
- Links from "Workspace saya", the new-workspace page, the top bar and the phone menu; Bubi has a line for the page.
- API: `GET /library`, `POST /library/workspaces`, `POST /notebooks/:id/library` (editor). A material another
  workspace already imported is copied from its stored passages, so only the first import costs AI calls. Migration
  0009 adds `sources.library_item` (add column only).
- Question suggestions wait until every source in the workspace is read, instead of asking the AI once per
  material as they finish.

## Verification
Backend tests (`tests/library.test.ts`): catalog shape and licences, workspace from a field with ready sources and a
cited answer, the copy path for a second student, adding single materials, skip of duplicates, viewer refused,
invalid requests. Docs test, type checks and lint pass. On the local app (`agents/library/library_ui.py`): browse,
search, field filter, workspace from the architecture shelf (read in about 10 s, then copied in 2 s for the next
workspace), Bubi answered "arsitektur vernakular" from the Indonesian article with page citations and an Indonesian
question from the English paper, picking across fields, the sources-panel picker, phone layout without overflow,
no browser errors. Not checked: the deployed site.
