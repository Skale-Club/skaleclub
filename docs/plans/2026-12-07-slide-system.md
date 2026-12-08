# Slide system for estimates and presentations (plan, 2026-12-07, revised)

Status: proposed, waiting for the owner's approval.

## 1. Goal and success criteria

Estimates (`/e/:slug`) and presentations (`/p/:slug`) become easy to edit by hand and by MCP.

Done means all of these are true:
- Any text, price, image, link or slide order changes through the admin or MCP and is live in seconds, with no deploy.
- A slide can have or not have a price, images in several positions, and links in any text.
- No content ever sits under the arrows, dots, counter or language switch, on phone or laptop.
- A slide taller than the screen scrolls inside itself; reaching its end never changes the slide.
- An agent can build a full estimate through MCP and get back a list of problems (overflow, missing PT, banned words) without opening a browser.
- A sent estimate cannot be broken by an edit: there is history and undo.

## 2. What is wrong today (from the code)

- **Fixed estimate shape.** Every estimate slide is kicker, title, required price headline and bullets (`shared/schema/estimates.ts`). The comparison is exactly 2 columns. A slide holds at most one reference.
- **Hard-coded slides.** Cover, About and closing are built in code in `client/src/pages/EstimateViewer.tsx` (`total = 2 + services + 1`), so they can't be edited.
- **Guessed labels.** "Option x of y" is guessed from slide position.
- **Weak presentation model.** Presentations use 12 flat layouts (`shared/schema/presentations.ts`). Images only work as `style.bgImageUrl`. There are no links in text.
- **Two renderers.** `SlideRenderer.tsx` and the `EstimateViewer` sections each handle padding, nav clearance and scrolling on their own.
- **MCP gaps.** Presentations can only replace the whole slide array. Neither system can report overflow.
- **Unsafe edits.** Edits go live immediately on an estimate the client may already have open. There is no history or undo (only `updatedAt`).
- **Fragile page turns.** On a tall slide, a scroll at the end turns the page, and the last line sits under the counter.
- **Slow deploys.** The deploy waits for the full 3-browser e2e run, about 10 minutes.
- **Translator rule.** `server/lib/estimate-translator.ts` maps "one-time" to "pagamento único", which the owner never wants.

## 3. Design decisions

1. **Shared model and renderer, separate tables.** `estimates` and `presentations` stay separate, so URLs, views, live sharing and contracts are unchanged. Both store `slides` in one shared schema and render with one shared component.
2. **Slide = preset + header + blocks.** (As built in phase 2: kicker, title and subtitle are slide fields, not blocks; a `service` kind covers priced items of estimates without alternatives; a `video` block covers background video.) Each slide has a `kind`:
   - kinds: cover, option, info, comparison, terms, media, quote, stats, closing.
   - The kind picks a tested layout preset.
   - Blocks fill the preset's slots, so slides stay consistent and nobody designs freely.
   - Block types:
     - heading;
     - text (markdown subset: bold, italic, links);
     - bullets (items can link);
     - price;
     - image;
     - reference card;
     - comparison (2 to 4 columns, price row at the bottom);
     - stats;
     - quote;
     - button.
3. **Images.**
   - Positions: left, right, top, background or full. Each image also has a fit, a focal point for crops, alt text, a caption and an optional link.
   - Upload goes through the existing storage adapter (`server/storage/storageAdapter.ts`), or the image can be fetched from a URL by MCP.
   - Images are resized to web sizes and lazy-loaded.
4. **Links.** Only http, https, mailto and tel are allowed. External links open in a new tab with `noopener`. Validation is shared with `parseEstimateWebUrl`.
5. **Bilingual.** Every text field is `{ en, pt }`. A missing PT falls back to EN and is flagged by `validate`.
6. **`SlideFrame` owns the safe area and scrolling.**
   - Laptop: content fits the frame.
   - Phone: a tall slide scrolls inside the frame, with bottom padding that clears the controls.
   - The page turns only on arrows, dots or keys, or on a deliberate extra gesture after the end of the slide is reached.
7. **Declared options.** `kind: option` drives labels like "Option 1 of 2". Nothing is guessed.
8. **Reusable slides.**
   - Cover, About, "How it works", hosting and closing come from a library and are copied into the estimate when it is created.
   - A copied slide is the estimate's own: editing the library never changes an estimate already sent.
9. **History.**
   - Every save writes a revision (who, when, MCP or admin), and any revision can be restored.
   - Optional "draft / published" state, so big edits are not visible to the client until published.
   - Open question for the owner, see §6.
10. **Concurrency.** Every update carries the revision it is based on. A stale write is rejected, so admin and MCP never overwrite each other silently.
11. **Migration.**
   - Old estimates and presentations keep rendering through a converter.
   - A backfill script converts them, first on the dev database with fake data, then in production with a backup and the owner's OK.
   - A per-document `renderer` flag lets each one switch to the new renderer only after it is checked.
12. **Print and live mode.** Estimate print CSS and live presentation sync (`LiveSlide.tsx`) are covered by the shared renderer and tested, not left behind.

## 4. Phases

Each phase ends deployable and checked. The Surface is in critical memory mode, so phases 2 to 6 run on the desktop, or one subagent at a time with targeted tests only. Model routing: the session model plans and reviews, Sonnet implements, and every diff is reviewed before merge.

| # | Phase | Done when | Size |
|---|---|---|---|
| 1 | CI split. Typecheck, unit tests and build gate the deploy. E2E runs right after, with a smoke test and a one-command rollback. Needs the owner's OK. | Code fix live in about 5 min instead of 12 | ~1 h |
| 2 | Shared schema, converter from the old shapes, revision table, `validate` function | Unit tests convert every existing estimate and presentation shape without loss | ~1 day |
| 3 | `SlideFrame` and shared renderer for all kinds and blocks, including scroll, safe area and print. Estimates switch first, behind the flag. | Visual check of every kind at phone, tablet and laptop sizes; `e2e/estimates.e2e.ts` updated and green | ~2 days |
| 4 | MCP for both systems: get, slide add/update/move/remove/duplicate, block patch, image from URL, `validate`, revision list/restore, preview link. Guidelines updated; translator rule fixed. | An agent builds a full estimate through MCP with zero browser checks and `validate` clean | ~1 day |
| 5 | Shared admin editor: slide list with drag reorder, block forms, image position picker, link fields, live preview at phone and laptop sizes, slide library, history panel | The owner edits the MG estimate end to end in the admin without help | ~2–3 days |
| 6 | Presentations switch to the new renderer; backfill in production with backup and OK; old renderer removed | All production documents render on the new renderer; old code deleted | ~1 day |

Order rationale:
- Phase 1 speeds up every later phase.
- Estimates go before presentations because they bring in money.
- MCP (phase 4) comes before the admin editor because agents produce most estimates.

## 5. Risks

- **Too much freedom gives ugly slides.** Mitigation: kind presets, slot limits and `validate` length budgets.
- **Deploy before e2e can ship a bug.** Mitigation: smoke test right after deploy plus a fast rollback, and e2e still runs on every push.
- **Migration loses content.** Mitigation: converter tests on every shape, dev database first, backup and per-document flag in production.
- **Scope creep.** Mitigation: new block types are out of scope unless listed here. A new block type still needs code; content never does.

## 6. Decisions for the owner

1. Approve phase 1 (deploy no longer waits for e2e).
2. History only, or history plus "draft / published"? Recommended: history now, publish state later if needed.
3. Library slides copied into each estimate (recommended), or linked live?
4. Phase order as above, estimates first?
