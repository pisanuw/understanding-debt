# CHANGES

2026-11-11 [scope] Defined understanding debt (gap between developer mental model and AI-written code). Team target, standalone CLI over git, product, numeric scores OK.
2026-11-11 [decision] Measure by prediction questions graded against code, not by provenance. Unmeasured = 0 understanding. Confident-wrong scores negative. Blackbox scope excludes a unit.
2026-11-11 [decision] Understanding decays 0.9 per commit touching the unit since last verified. Importance = 0.6*centrality + 0.4*churn.
2026-11-11 [code] Vertical slice: udebt init/map/units/scope/quiz/status/dig. claude CLI backend with --json-schema and read-only tools; FakeLLM for offline tests. 12 tests.
2026-11-11 [note] Real run on this repo: map 9 units in 23s, questions verified against code, grading caught a partial answer, dig found silent no-record when CHECK QUESTION missing. Fixed; mapper cap now enforced.
2026-11-12 [decision] Commit .udebt/records/ by default (one file per developer). Keep 5 questions per quiz session.
2026-11-12 [scope] Primary use is an existing repo with mixed human/AI history: make sure the developer understands the decisions that shaped it. Testbed digitalme, stress test dsa-instructor.
2026-11-12 [code] Provenance classifier (ai/assisted/human, data-driven signatures), history mining for decision commits, history-aware map, own-commit prior (cap 0.5), identity aliases, `udebt history`, ai%/you% in status.
2026-11-12 [plan] ROADMAP.md: 5 phases (contributors+commit weight, units+responsibility, time series+local dashboard, hosted Netlify/Render/Supabase, validity). 8 open questions. Research: Substrate Collapse, DOK/DOA, Osmani, Storey, Assisted-by trailers.
2026-11-12 [decision] Owner answered the 8 roadmap questions: org API key hosted, owner-assigned visibility roles, advisory gating with opt-in soft block, seeded+curated responsibility, refine top 40, metadata-only AI heuristics, Py/JS-TS/C++/Rust/Java, live dashboard+sync+export.
2026-11-12 [code] Phase 1: commit weights (heuristic + LLM refine, cached), weighted churn/decay/provenance/prior with per-unit line share, `contributors` with AI/joint/human/bot/most-likely labels, `risk` (min over units, advisory), `hook install`, `map --rescore`.
2026-11-12 [code] Structural discovery: import graph (Python ast, JS/TS regex; one function per language), co-change graph (<=30-file commits), stdlib Louvain, sub-clusters; docs attach to clusters.
2026-11-12 [decision] Line share for unit attribution ignores lockfile and generated lines: the June digitalme refactor no longer lands most of its weight in the frontend through package-lock.json.
2026-11-12 [code] Map v3: clusters feed the prompt; units get up to 6 sub-units (`parent/child`). Sub-units split the parent's importance, inherit half its quiz, roll quizzes up. --deep views.
2026-11-12 [code] Responsibility sets in .udebt/responsibility.json: seed from CODEOWNERS (handles via config or noreply, else pending) or human footprint; lead curates; index over set + touching.
2026-11-12 [decision] Scope is per developer by default (`--for <dev>`; `--team` writes the map). Risk adds OUTSIDE (outside your set, mass >= 0.1, und < 0.6) as its strongest level.
2026-11-12 [decision] Footprint ignores AI-authored commits and counts assisted ones in full: responsibility is human. A unit only agents touched is in nobody's set until a lead assigns it.
2026-11-12 [decision] Team view checks a bus target per unit (config bus_target, default 2) and lists units below it with who is responsible. Parents roll up sub-unit quizzes only, not their priors.
2026-11-12 [note] Real runs: digitalme 12 units/3 sub-units in 37s; dsa-instructor 12/9 in 62s (graph 4s). risk on dsa b194175 flags teachback OUTSIDE. Agent-only units are in nobody's set.
2026-11-12 [decision] Testbeds: count every agent, not only Claude. Starter set huggingface_hub, sentry-javascript, mlflow + servo control; no team contacts, so validate via reverts; Py/TS first.
2026-11-12 [doc] TESTBEDS.md + testbeds.json: 34 public repos screened from metadata, pinned shas; built-in signatures miss Assisted-by, Devin, claude[bot], OpenCode, Generated-by.
2026-11-12 [decision] Owner: merge testbeds branch; Phase 1.1 (missing agent signatures, case-insensitive emails, bot class out of human share/decay, PR grouping for squash bias); synthetic developers + reverts as validation, first experiment after 1.1.
2026-11-12 [code] Phase 1.1 classifier: Assisted-by/Generated-by/Made-with naming an AI, Devin, claude[bot], OpenCode, Jules, Codex connector, Amazon Q, vscode Copilot footer; case-insensitive.
2026-11-12 [decision] Fourth class `bot` (bot signatures + config bot_signatures) lands no mass: out of churn, decay, prior, risk, co-change and share denominators. Bot + agent trailer = ai.
2026-11-12 [decision] Directed agent work (config `directed`, `udebt directed add`): a matched ai commit stays ai but counts as the developer's assisted work (half) in share, prior, footprint.
2026-11-12 [decision] A file listed by k units gives each 1/k of its lines (top level, then among the parent's sub-units); one Membership index per map feeds every attribution.
2026-11-12 [decision] Prior cap stays 0.5. Team view without any quiz says 'no quiz evidence yet; holders need a quiz score >= threshold' and labels the holder column `quizzed`.
2026-11-12 [decision] Squash bias: a merged branch (second-parent chain, <= group_max_commits 50) is weighed once as if squashed, shared by effective lines. commits.json v2.
2026-11-12 [note] Grouping cuts total mass: digitalme 83.9 -> 69.7, dsa-instructor 991.9 -> 541.2, go-git 1388 -> 898; squash-merging repos (prefect) unchanged.
2026-11-12 [code] `udebt experiment synthetic --at <rev>`: claude quizzed from an old worktree snapshot (3 calls), graded on HEAD; report in .udebt/experiments/, nothing in records/.
2026-11-12 [note] First synthetic run, digitalme at 44f520b, 12 units: 0 correct, Spearman(mass since, wrongness) -0.27 (p 0.81). No support for decay; floor effect and confidence term.
2026-11-12 [note] Dogfood .udebt regenerated: commits.json v2, map rescored, both sessions directed by pisan@uw.edu, whose seeded set is now all 12 units (index 74.9).
2026-11-12 [note] Starter-set offline run on ba564e2 (TESTBEDS.md): servo 0 AI in 59k commits; human-cut version bumps weigh >=0.7 (244 in sentry-js); servo weigh 18 min.
2026-11-12 [decision] Version-only manifest/version-file edits (own version or pins) are a `version` kind: no +0.3, out of line share; a commit of only bumps weighs 0.03. commits.json v3.
2026-11-12 [decision] Parsed-commit cache .udebt/commits-parsed.json(.gz): new shas parsed via rev-list, unreachable dropped, classes recomputed; gitignored, commits.json committed.
2026-11-12 [note] Cache on dsa-instructor: contributors 4.8 -> 0.26 s, weigh 5.2 (14.6 recompute) -> 0.30 s warm; prefect 4.1 -> 0.28, 4.2 (9.4) -> 0.29 s. Cold costs as before.
2026-11-12 [code] risk --staged reads staged version bumps, and its line share now uses the staged per-file line counts it already computed (it fell back to file counts).
2026-11-12 [code] experiment synthetic: --snapshots (one shared HEAD question set), --per-unit 2, decision/behaviour questions, edited-vs-new split, paired counts, --suggest, --resume.
2026-11-12 [note] Synthetic rerun, digitalme, snapshots at mass 2.3/25.7/50.4: score 1.00/0.46/0.21, 30 of 31 pairs worse; within-snapshot rho 0.39, 0.00. Decay over time, not units.
2026-11-12 [decision] No model change from one synthetic run: decay looks faster than 0.9/mass and spills past unit paths; wait for human quizzes (BRIEFING open questions).
2026-11-12 [note] First map on huggingface_hub (12 units, 45 s): decision_candidates misses the AI era; 22 of 40 touch no file alive at HEAD; ties go to oldest.
2026-11-12 [code] Phase 1.3 history mining: score = commit weight + new dir/renames/keyword bonuses, x share of files alive at HEAD (renames followed); none alive drops it unless founding.
2026-11-12 [decision] Candidates: 4 equal-mass periods get 5 of 40 slots each (config history_periods, history_quota); ties go to the newer commit. `udebt history --candidates` lists them, no LLM.
2026-11-12 [note] huggingface_hub 2c61ae8: last-12-month candidates 1 -> 25, none alive 22 -> 0, AI-involved 2 -> 18; map history links 9 (7 to one release) -> 31 on 30 commits, 22 recent.
2026-11-12 [decision] Owner: a pin moved to a new major (0.x: the minor) is a dependency change (+0.3), not a version bump; own version, patch, minor, calver stay bumps. commits.json v4.
2026-11-12 [note] Major-upgrade rule changes 0 commits on digitalme and dsa-instructor, 4 on huggingface_hub. Dogfood map not re-run: the old miner saw 3 candidates here, the new one 18.
2026-11-12 [note] Synthetic rerun, dsa-instructor, snapshots at mass 4.5/25.2/50.6: score 0.98/0.94/0.96, paired 4 worse 4 better; ceiling. Mean share since 0.10 at mass 50 vs 0.70 on digitalme.
2026-11-12 [decision] No model change from it; across both repos the score tracks a unit's share changed, not absolute mass. Decay by share is an open question (BRIEFING, ROADMAP Phase 5).
2026-11-12 [decision] History quota 10 of 40 per period (4 periods): slots proportional to mass. huggingface_hub periods 8/5/5/22 -> 10/10/10/10, last 12 months 25 -> 16.
2026-11-12 [decision] Decay by share changed: exp(-k x weighted changed lines since / unit size in lines), k = ln 4 (fit 1.37 on both synthetic runs). decay_model "mass" keeps 0.9/mass.
2026-11-12 [code] Unit sizes from git ls-tree + cat-file --batch, cached per blob in gitignored .udebt/sizes.json. A merged branch's lines carry the branch's weight. Prior erodes by share too.
2026-11-12 [code] TOML dependency tables ([dependencies.x] version = ...) are pins: git labels -U0 hunks with the table. commits.json v5, ver v3. No testbed commit changes.
2026-11-12 [note] Fit: exp RMSE 0.229, (1-s)^k 0.226, 0.9^mass 0.265, mass share 0.165. Per repo k 2.39 (digitalme) vs 0.14 (dsa): the line share does not unify the two repos.
2026-11-12 [note] dsa-instructor at mass share 0.30/0.70 (5 calls): observed 0.85/0.40, share model 0.40/0.11, 0.9^mass 0.57/0.33; 12 of 12 pairs worse. Model over-decays here; not retuned.
2026-11-12 [code] compute_scores takes an explicit Cutoff (commits landed on the first-parent line, evidence by then, that tree's sizes); a per-map Ledger holds each commit's landing per unit.
2026-11-12 [decision] Replay: current map's units against the past (absent until touched, importance from churn so far), weekly points on the first-parent line, branches land with their merge.
2026-11-12 [decision] Snapshots in one committed .udebt/snapshots.json, one point per line, append-only and fingerprinted (map, decay, interval); --rebuild recomputes. Config snapshot_every.
2026-11-12 [code] udebt snapshot, timeline (table/csv/json), export (udebt-export v1, CSV tables, no answers unless --with-answers), risk --history, dashboard (self-contained HTML).
2026-11-12 [decision] Risk events from history: each developer commit with weight >= 0.1, assessed against their understanding at the step before it landed; stored with the series.
2026-11-12 [note] digitalme 12 points, 312 events (4 HIGH), 184 KB; dsa-instructor 19 points, 240 events (143 HIGH), 5.1 s cold, 306 KB. June refactor: index 51.8 -> 56.3. No quiz drop yet.
2026-11-12 [note] e2485d4 runs: map paths unvalidated (hf: 104/105 package-relative, 0 files matched); synthetic hf share vs wrongness rho 0.82 p 0.002; sentry-js, mlflow mapped.
2026-11-12 [code] Map paths resolved against tracked files: exact, else a unique suffix, else dropped to `unresolved`; coverage < 50% or an empty unit retries once (`--no-retry`), then `warnings`.
2026-11-12 [decision] A commit's changed lines in a unit are capped at the unit's size just after it (running sum of its growth); a deletion counts its size once. chroma-integration 43.9 -> 1.32.
2026-11-12 [decision] k refit on 108 unit-snapshots plus hf's summary, shares capped: pooled 1.00 (per repo 2.72, 0.42, ~0.6). Config `decay_k` = 1.0 replaces share_decay_rate (ln 4).
2026-11-12 [code] Parsed-commit cache format 2 keeps per-file deletions; replay fingerprint gains a rules version; synthetic rows add lines_uncapped; status prints the decay rule.
2026-11-12 [decision] CAUTION raised only by the own-commit prior is muted: replay drops it, live `risk` names it in a line; HIGH, OUTSIDE stay. Events: digitalme 312 -> 12, dsa-instructor 240 -> 144.
2026-11-12 [code] Synthetic report's pooled section also correlates share changed and mass share; optional config decay_floor (floor + (1 - floor) x exp(-k s)), default 0.
2026-11-12 [code] Dashboard draws at most eight developers (most debt now) plus a dashed "others" mean; the selector swaps a developer in. Checked at 1280/390 px, light and dark, 378-dev hf.
2026-11-12 [note] hf map 2c61ae8: 87/87 paths exact, coverage 78%, no retry; offline, prefix-stripped paths resolve 84 by suffix, 6 exact, 3 dropped. Refit: pooled k 1.02, floor fit 0.35 not adopted.
2026-11-12 [doc] README, BRIEFING (path rules, caps, k = 1.0, muted CAUTION, line cap), ROADMAP Phase 3.1 and the Phase 5 refit with question-set variance, TESTBEDS Phase 3.1 re-check.
2026-11-12 [note] Synthetic replication, 6 runs on 3 repos: share changed predicts wrongness every time (rho 0.57-0.82, p<0.03); raw mass once; 0.9^mass far too steep.
2026-11-12 [decision] Phase 3.2 question ladder: 1 purpose and placement, 2 decision, 3 consequence across units (no identifiers), 4 failure, 5 implementation. Start at 1; correct unlocks the next.
2026-11-12 [decision] Ladder progression from records: next = depth + 1 (levels 1..n passed by their latest sitting); partial/wrong/unknown repeat; a confident wrong at n >= 2 asks n - 1 first.
2026-11-12 [decision] Ladder score: verified = (v1+v2+v3)/3 + 0.1(v4+v5), latest sitting per level; und = min(1, verified x fade), so depth is headroom. evidence_model flat keeps the old mean.
2026-11-12 [code] Records store `level` (`forced` under quiz --level N); pre-ladder records are level 5 and never move the ladder. quiz --preview prints Markdown, records nothing; status shows depth.
2026-11-12 [code] Orientation before a unit's first level 1 question: purpose, decision, 2-3 paths, who shaped it; one batched call per quiz, cached on the unit in map.json; dig opens with it.
2026-11-12 [code] Replayed points carry depth per unit; timeline --dev/--unit, the dashboard unit table and breakdown and the export show it; evidence exports its level. Replay rules 3: rebuild.
2026-11-12 [decision] experiment synthetic asks every question at one explicit ladder level (--level, default 3) recorded in the report (v3); a resume at another level writes a new question set.
2026-11-12 [note] digitalme ladder sample (2 calls, 38 s): 5 units at level 1 with orientations; no level 1 question names an identifier (by hand and ladder.identifiers_in). -v logs to stderr.
2026-11-12 [doc] BRIEFING (Phase 3.2 decisions: confident-wrong drop, cap after fade, window kept for flat, orientation rules; 7 open questions), ROADMAP Phase 3.2 done, question-set variance.
2026-11-14 [code] Orientation shown before every level 1 question until level 1 passes (an earlier unknown switched it off); a unit the reply misses gets its map entry.
2026-11-14 [code] One question, one fact: compound questions (two ?, "and what/which", "; ", inventories at 1-3) replaced by a variant from the same reply, else trimmed.
2026-11-14 [code] Reveal on miss at levels 1-2 (blank at once, wrong after grading), recorded `revealed` with `variants`; the next sitting asks the same fact in other words.
2026-11-14 [code] Estimated vs measured: `basis` in status, timeline and export (from `quizzed`); quiz prints why the index moved when answers replace the prior.
2026-11-14 [code] udebt tour (one cached call, order and connections from the unit graph) and udebt path (prerequisites first, then importance x debt; minutes, next action).
2026-11-14 [code] dig shows the code: TASK: walkthrough steps rendered with real lines (tracked files, 25 max), checks per level; cached on the unit by its files' contents.
2026-11-14 [code] udebt review (SM-2 per unit and level from the first miss, a stored variant, one call), teachback (level 2, type teachback), decisions write (opt-in ADRs).
2026-11-14 [decision] Learning order is prerequisites-first by priority, not Kahn's: on digitalme Kahn put the two least important isolated units first and chat-flow third.
2026-11-14 [note] digitalme validation, 4 calls: five one-fact level 1 questions (none compound), tour 12 units 2,255 words, chat-flow walkthrough 5 steps, a half-right teach-back graded.
2026-11-14 [doc] README Teaching section, BRIEFING Phase 3.3 decisions and open questions, ROADMAP Phase 3.3; samples digitalme-teaching.md and digitalme-tour.md.
2026-11-14 [code] udebt serve: 127.0.0.1, per-run token, Host check, JSON POSTs; eight tabs over the CLI machinery; tutor turns via claude --session-id, then --resume, read tools only.
2026-11-14 [decision] Quiz questions pooled in map.json per unit and level; serve asks a stored variant of a missed question, then a pooled one, before a new call.
2026-11-14 [note] Tutor smoke test on digitalme auth-rbac, 3 calls: --session-id then --resume worked, the tutor read the code and asked back; its check graded and recorded.
2026-11-14 [code] serve fixes from 52 screenshots: tutor Markdown rendered (escaped), a stale series replayed in memory, full-bleed dashboard tab; tutor reattaches by URL.
2026-11-14 [doc] README `udebt serve`, BRIEFING serve decisions and open questions, ROADMAP Phase 3.3 done and what Phase 4 reuses from serve; Handoff statuses final.
2026-11-15 [note] Level-3 synthetic, 3 question sets on hf bb3d3b55: 0.81/0.88/0.96, no decay signal (pooled rho 0.29 p 0.18); same-day reports overwrite.
2026-11-15 [decision] Phase 3.4: partial answers at levels 1-2 reveal the reference; teach-back is graded at the developer's next ladder level (1 with no evidence).
2026-11-15 [code] dig rotates its check: missed-question variant, own check, unasked pooled, least recent; walkthrough checks join the pool; an exhausted pool gets one new question.
2026-11-15 [code] Tutor sessions persist in gitignored .udebt/tutor/<dev>/<unit>.json; a restart reattaches; a saved conversation offers resume or start over.
2026-11-15 [code] Browser quiz and review graded in one call per sitting (/api/answers); "I don't know" reveals at levels 1-2 with no call (/api/dontknow).
2026-11-15 [decision] Unit graph ignores files more than two units list (connections only, not mass). digitalme uses edges 30 -> 20, co-change pairs 64 -> 59; tour rewritten.
2026-11-15 [code] udebt digest and a Digest tab: per unit below threshold, commits since last evidence (or --since, else 30 days), one cached call; risk links to it.
2026-11-15 [note] digitalme digest --since 2026-07-01: 11 units, 66 commits, 1 call of 32 s, 6 decisions held, 5 extended. Sample in .udebt/samples/digitalme-digest.md.
2026-11-15 [doc] README digest section, serve batch grading and tutor persistence, why reference answers stay in map.json; BRIEFING and ROADMAP Phase 3.4.
2026-11-15 [code] Synthetic reports are named <shas>-<date>-<HHMMSS>.json, with a counter after that, and a new run never overwrites one (two hf runs were lost).
2026-11-15 [code] Leakage guard: synthetic questions, answers and grades read temporary worktrees without .udebt/ (clean_worktree: true); every claude call is denied .udebt/.
2026-11-15 [decision] Phase 4a re-scoped: hosting moves to the HintWise platform (HOSTING.md); build only the platform-agnostic core, park the Starlette API draft.
2026-11-15 [code] udebt/contract.py: contract v1 for map, records, snapshots, commits, responsibility, export and import; udebt validate; exports carry contract and fingerprint.
2026-11-15 [code] udebt worker run: transient clone within limits, offline core, export, sanitized map and specs with walkthrough excerpts, manifest; the clone always deleted.
2026-11-15 [code] supabase/migrations app_udebt: shared repositories and analyses, own-row records, authenticated only; SQLite twin; udebt worker sql loads an analysis.
2026-11-15 [code] udebt push and pull over the contract (POST /import, GET /pull), token from env or a 0600 file, idempotent both ways; tested on a stdlib stub.
2026-11-15 [code] checks.py and webhooks.py: advisory check runs, opt-in soft block cleared by a lead's label or /udebt ack, a pure webhook router; udebt risk --check-run.
2026-11-15 [note] Contract holds for digitalme, dsa-instructor, huggingface_hub exports; worker 2 s on digitalme, 38 s on dsa-instructor; RLS verified on Postgres 16.
2026-11-15 [doc] README Hosted section, docs/DEPLOY.md (deployment follows HOSTING.md), BRIEFING Phase 4a, ROADMAP Phase 4a done and 4b pending, Handoff.
2026-11-15 [plan] HOSTING.md: hosted udebt on the HintWise platform (Google/email via Supabase, gateway or BYOK, option B footer), 3 cached samples, 7 owner decisions.
2026-11-15 [note] Level-5 synthetic on hf bb3d3b55, 3 isolated sets: pooled share vs wrongness rho 0.74 p 0.005 (level 3: 0.29); the L3-L5 gap tracks share (rho 0.80): decay per level.
2026-11-15 [doc] HOSTING.md checked with Plabs: udebt footer sha256, SHARED_TABLES for shared rows, worker at udebt-api.hintwise.org, no stored code (references + fetch at sha).
2026-11-15 [decision] Phase 3.5: each ladder level fades by exp(-k_n x share) before levels combine; k 0.2 at 1-3, 1.0 at 4-5 (decay_k_by_level); prior and flat model at level 5's k.
2026-11-15 [code] Status notes name levels and k; export settings.decay adds by_level, prior_rate; dashboard header, serve tile; synthetic predicts at its level; replay rules 4.
2026-11-15 [note] Level 3 on hf bd209e71 (share 1.00), b60bdd6c (1.50), 2 sets each, 10 calls: 0.69/0.63, 0.88/0.90; oldest scored highest (no code there: reasoned from the question).
2026-11-15 [decision] Fits: k_low 0.20 (RMSE 0.212, 95% 0.13-0.28; free-ceiling slope not distinct from 0), k_high 0.97 (RMSE 0.232). Defaults 0.2 and 1.0; digitalme prior-only status unchanged.
2026-11-15 [doc] README model table and decay text, BRIEFING Phase 3.5, ROADMAP Phase 3.5 and Phase 5 fits, TESTBEDS Phase 3.5 re-check; dogfood series and dashboard rebuilt.
2026-11-15 [decision] Hosted: UDebt session builds; udebt.hintwise.org, repo not renamed; gateway quizzes, user key for new repos; Render free; public only; shared analyses.
2026-11-15 [decision] Phase 4a answers (15-min rule): no own-commit prior in the hosted app v1; soft-block ack carries over a PR until its touched units change; specs store line ranges not code; digest default 30 days; co-change density left as is.
2026-11-15 [code] web/: the HintWise app from the platform template: sign-in, repositories, specs and units, walkthroughs with code from GitHub at the sha, quiz ladder, debt, settings, add.
2026-11-15 [code] Ladder and scoring ported to TypeScript (decay per level, no prior) and checked case by case against the Python core (web/test/fixtures/parity.json, tests/test_hosted_parity.py).
2026-11-15 [code] Netlify functions /api/questions, /api/grade (gateway with the person's token; records the sitting) and /api/excerpt (a line range at a sha, never cached); BYOK in the browser.
2026-11-15 [decision] Prompt rules shared with the CLI as prompts.py constants exported to web/src/core/prompt-parts.json; hosted quizzes read code excerpts, 60,000 characters a call at most.
2026-11-15 [code] udebt.hosted.worker_service on Render (stdlib http.server): public GitHub repos, the person's own key, a tool loop over a Messages API, rows written with the person's token.
2026-11-15 [decision] Worker limits for 512 MB: 6000 commits, 200 MB, one job at a time, no replay or export; measured locally at 135 MB peak for dsa-instructor (2,510 commits, 81 MB pack).
2026-11-15 [code] Migrations: 4a file renamed 0001_app_udebt.sql (unapplied, unchanged); 0002_hosted.sql: shared analyses kept unowned on account deletion, GitHub URLs only, jobs, gateway row.
2026-11-15 [code] udebt worker sql --dialect json, --public, --url; udebt worker run --no-export; python -m udebt.hosted.samples checks the three outputs and writes their public SQL.
2026-11-15 [note] Local end-to-end with fakes: sign in, digitalme sample, two-question level-1 quiz, debt index falls from 100.0; 52 screenshots at 1280/390 px, light/dark; no CSP violation.
2026-11-15 [doc] docs/DEPLOY.md rewritten for HintWise (owner and Plabs steps, env vars, caps estimate, untested parts), supabase/README.md, README hosted section, BRIEFING and ROADMAP Phase 4b.

2026-11-15 [decision] Phase 4b answers (15-minute rule): shared analyses stay labelled, $0.25/day default cap, self-assessment records, large repos as samples or local run + push, review queue ported next.
2026-11-15 [note] Three hosted samples made (15 calls each) and checked; load SQL in samples/ for Plabs. Usage and limits in HOSTING.md 'Measured on the samples'.
2026-11-15 [note] Security: udebt's claude -p calls run the analysed repo's .claude hooks (sentry-javascript ran pnpm install + build). Fix flags in TESTBEDS.md; code fix is UDebt's, needs owner's yes.
2026-11-15 [code] web/src/core/review.ts: udebt review's SM-2 queue in TypeScript, checked case by case against udebt/review.py (tests/test_hosted_review_parity.py writes the fixture).
2026-11-15 [code] Hosted review: each record carries data.review; /api/grade takes source review and folds it from earlier records; Review tab with due list, badge, one-call sittings.
2026-11-15 [decision] Hosted review: no schema change (records.data), port in web/src/core beside ladder and scoring (brief said src/model), no quiz_sessions row for a review sitting.
2026-11-15 [note] Review tested with fakes: vitest 218 tests (98.2% statements, 88.4% branches), Playwright 11 with a miss due next day on the fake clock; 28 hosted-review screenshots.

2026-11-15 [code] ClaudeCLI isolation (15-minute rule): every claude call adds --setting-sources user --strict-mcp-config, read calls --tools Read Glob Grep; a clone's hooks and MCP config no longer run.

2026-11-15 [decision] Owner: cheaper gateway model as the hosted default (web DEFAULT_MODEL, supabase/ops/udebt-llm-caps.sql); directory fallback for file-less units; production steps approved.
2026-11-15 [decision] Owner: yes to the llm.py isolation fix (f294414), udebt default_model = cheaper model with default caps, Plabs loads samples/*.sql (after app_udebt migrations).
2026-11-15 [note] Plabs loaded the 3 samples into production (migrate, expose-schema, 3 sql, check-schema passed; claude-built-apps 6ff0efc). Owner told Plabs: yes to all DEPLOY.md steps.
2026-11-15 [code] Tree fallback: udebt/topfiles.py picks a directory-only unit's top files; the worker records them as `files` (specs, no contract change).
2026-11-15 [code] web: /api/tree lists the tree at the sha (one GitHub call per repo and sha, refusals respected); the page keeps listings per session.
2026-11-15 [code] web: refsForUnit uses `files`, then the tree; graded questions show their evidence files linked at the sha; the fake gateway cites its excerpts.
2026-11-15 [note] mlflow at the pin: all 12 file-less units now get 4 source files (Python and TypeScript agree); samples need no reload.

2026-11-15 [doc] DEPLOY.md: Plabs steps 1, 2 and 7 marked done (migrations, SHARED_TABLES, the three sample loads in production); step 8 waits on the owner's yes to Plabs; owner steps still open.

2026-11-15 [code] .udebt/map.json refreshed (12 units, 7 sub-units, 98% of clustered source; covers web/, udebt/hosted/, supabase/) so this repository can be the fourth hosted sample at this pin.

2026-11-15 [code] udebt/hosted/samples.py: understanding-debt registered as the fourth sample at e9c1c8c (no licence); the other session makes its analysis at that pin.
2026-11-15 [decision] Owner: understanding-debt as a 4th sample, site usable without login (progress in browser). Options chosen under the 15-minute rule: HOSTING.md decisions 9-10.
2026-11-15 [note] Fourth sample made at e9c1c8c (19 units, 12 walkthroughs, 14 calls, 328 s; checks pass, no emails): samples/understanding-debt.sql. Production load needs owner's yes.

2026-11-15 [code] Samples as static JSON for visitors without an account: python -m udebt.hosted.static_samples derives web/public/samples/ from samples/*.sql (loadsql.rows_from_sql).
2026-11-15 [code] udebt worker quizzes: advance questions per unit, levels 1-3, with the hosted prompt (Python port, parity fixture); contract kind quizzes added, CONTRACT stays 1.
2026-11-15 [code] web: no login needed for samples; answers in localStorage, self-checked advance quizzes and reviews, excerpt/tree open at sample pins, copy offer at sign-in.
2026-11-15 [decision] No-login choices (15-minute rule): functions not browser for excerpts, self-checked at full weight, off-mode users get advance quizzes too; BRIEFING open questions.

2026-11-15 [decision] Owner on use without signing in: advance quizzes for everybody (model quiz one choice away); self-checked at full weight; copies keep browser answers and their review states; no excerpt caching yet; 51 calls stand.
2026-11-15 [note] Advance quizzes (levels 1-3) for all four samples: 719 of 738 planned questions, 51 calls on the subscription ($5.82 CLI-reported); index.json lists them.

2026-11-15 [doc] README: use a plain or depth-1 clone for `udebt worker quizzes`, never a treeless one; DEPLOY.md: the fourth sample is loaded in production (4 repositories, 4 analyses).

2026-11-15 [code] web: advance quizzes for everybody: a quiz-kind choice when a model is in use (default advance, DEFAULT_QUIZ_KIND; kept per browser); signed-in self-checked rows labelled.
2026-11-15 [decision] Review checks each item the way its latest miss was (self-checked, or by the model in use); one kind per sitting, a button each; BRIEFING open questions.

2026-11-15 [note] Hosted app live at udebt.hintwise.org (main dc75449), worker at udebt-api.hintwise.org; post-deploy checks pass. Build session archived; the "UDebt: Nov 12" session continues.
2026-11-15 [code] HintWise key is the default for signed-in users (model quiz first); /api/allowance (gateway check mode) shows a used-up allowance clearly and falls back to advance quizzes.
2026-11-15 [decision] Owner raised udebt's gateway caps: $1.00/person/day, app $5/day, $20/week, $40/month (Plabs sql run 43732364337); udebt-llm-caps.sql updated to match.
2026-11-15 [code] Buttons: 'Check Answer and Grade', 'Check Answer'. A 401 from /api refreshes the session once and retries; refusals say which check (database or gateway) and its message.
2026-11-15 [code] Quiz tab: when the allowance check is refused even after a refresh (session ended elsewhere), say so up front, keep advance quizzes, offer sign in again.
2026-11-15 [note] Root cause of the grading 401: Netlify SUPABASE_ANON_KEY is wrong (PostgREST 'Invalid API key'); a wrong key now answers 503, and token refreshes no longer redraw a sitting.
2026-11-15 [code] Model use without sign-in, owner's choice A: udebt side built behind VITE_UDEBT_ANON_MODEL (off), visitors share one allowance on the samples; gateway part is Plabs'.
2026-11-15 [code] Visitor model calls follow Plabs' anonymous-mode spec: anon-key bearer plus x-hintwise-app-key (HINTWISE_APP_KEY, Netlify secret); refused or missing key answers 503.
2026-11-15 [decision] Owner: no Turnstile on visitors' model calls for now (the stand-in's $1.00/day bounds abuse); add it if the shared allowance is drained.
2026-11-15 [code] Visitors' HintWise key turned on: VITE_UDEBT_ANON_MODEL=1 in netlify.toml (page); functions turn on with HINTWISE_APP_KEY (netlify.toml never reaches them).
2026-11-15 [note] Visitors' HintWise key live (main 770ecec): tokenless /api/allowance answered 200, anonymous: true, user-day cap $1.00; non-sample commits refused.
2026-11-15 [code] Landing page: text draws at once, sample cards load in parallel (was one after another), samples index preloaded; ~1s blank wait gone.
2026-11-15 [code] netlify.toml: /assets/* (content-hashed scripts and styles) cached a year, immutable, so repeat visits skip revalidation.

2026-11-16 [code] sign-in links wait for a "Finish signing in" click (Plabs, same fix as the HintWise template): mail scanners were spending single-use links on page load

2026-11-17 [code] HintWise first-party analytics on branch analytics (owner: "add analytics to the rest of the apps but do not deploy"): web/public/hw-events.js (pinned copy), a screen event per hash route (name and tab only), a line under What udebt stores; not merged

2026-11-23 [decision] Owner, 23 Nov: "Merge all the apps": the analytics branch brought onto main (branch analytics-on-main; deploys the site on merge, origin https://udebt.hintwise.org registered by claude-built-apps shared/0016); What udebt stores now names every field the analytics sends (referring site, screen and tab, script errors, the daily visitor code)

2026-11-26 [code] web: VISITS (What udebt stores) says the server keeps a device class from the user agent and that the daily salt is deleted once the next day's first visit is counted; countScreen swallows any throw from the analytics script (test makes track and window.hintwise throw)
2026-11-26 [note] Correction to the 2026-11-23 line: the branch merged as PR #1 was analytics-merge (e056268), not analytics-on-main
2026-11-26 [doc] web: VISITS after review r1: the salt changes each UTC day, serves every HintWise app, goes at a later UTC day's first visit; errors per page viewed; redaction only as far as the script can tell
2026-12-03 [code] web: sign in with the emailed 6-digit code (owner, 21 Nov: "it should send a 6 digit code like upvoteme, so all hintwise apps have the same approach"): lib/auth.ts, signin-styles.ts and account.ts copied byte for byte from claude-built-apps platform/templates/app (auth.ts sha256 d047fd3b...; udebt's own "Finish signing in" change is in it now), test/auth.test.ts from its test; the controls stay where udebt mounts them (the home and sign-in cards, Settings' Account) and styles.css lays the template's top-bar look out in a card (left-aligned, labels kept on a phone, the panel opening in place in the card's colours); signed in, "Delete my account" is in the address's panel; the preview's fake "Email code" takes any 6 digits; netlify.toml's CSP carries the new style block's hash; e2e/signin.spec.ts walks the code at 1280 and 390 px
2026-12-03 [code] web: sign-in code, after review r1 (APPROVE): docs/DEPLOY.md's hand check uses the link of a second email, since an email's code and link share one single-use sign-in (RUDC.1-1); e2e/signin.spec.ts checks the phone label's width (the template's clipped box passed toBeVisible) and runs at 1280 px light and 390 px dark (RUDC.1-2); in the cards the code box's invalid border is --critical and the pill buttons' focus ring --accent, 3:1 or more on the dark card, checked by the spec (RUDC.1-3); web/public/hw-events.js is the platform's new copy (canonical path before the mask, claude-built-apps #47 b2dce6d, sha256 60a5d0f1...), in its own commit, pinned in web/test/csp.test.ts
2026-12-04 [doc] web: "What udebt stores" (signed in or not; SIGN_IN_NOTES in settings.ts) and the README's "What is stored, and where" name the sign-in's two localStorage notes, hintwise.browserId (a random id sent with each sign-in email request and code, for the per-browser limits and so a code works only in the browser that asked) and hintwise.signInCodeAt (only the time a code was last asked, so the panel can lead back to the code box for 10 minutes) (owner, 4 Dec: "codebox yes a"; RUDC.1-4)
2026-12-10 [code] web: sign-in template copied from claude-built-apps fix/platform-sign-in-template-recheck at fdc2716 (lib/auth.ts byte for byte, test/auth.test.ts with the slug): "Finish signing in" names no address, since the link's email_hint is not tied to its token, and after a sign-in by link the panel stays open on the real address (TR-udebt-1); a lost connection says "Could not reach the sign-in service" and keeps the link on offer (TR-udebt-4); vitest.config.ts blanks VITE_SUPABASE_*, so the tests reach no real host whatever the shell or web/.env holds (TR-udebt-2); the template's new inPlace option is used below
2026-12-10 [doc] web: "What udebt stores" (signed in or not; SIGN_IN_SERVICES in settings.ts) and the README's "What is stored, and where" name who else handles email sign-in, in the owner's words for photo2pgn's privacy page (7 Dec, item 6, option 1; the same gap here): "Cloudflare: only when the sign-in service asks for a check, Cloudflare Turnstile checks that a person is asking." and "Resend: sends the sign-in email."; test/link.test.ts ties them to the Turnstile script, the policy and the sign-in-link function
2026-12-10 [code] web: a sign-in link leaves the address bar when the app starts (ui/link.ts holdSignInLink, history.replaceState) and waits in memory for the next sign-in panel, so a signed-in visitor no longer keeps a working token in the address bar and history until Settings is opened (TR-udebt-3); the cards pass the template's inPlace, so a click elsewhere on the page leaves the code box open, and only Escape and its button close it (TR-udebt-5); RUDC.1-6 (a link offered to one panel only) stays open

2026-12-12 [code] web: the footer's "More apps" link points to https://hintwise.org/ (was studio.hintwise.org): web/index.html carries footerHtml("udebt") again (2217 bytes) and test/csp.test.ts pins its new sha256.
2026-12-17 [decision] web and README: the Cloudflare line of "What udebt stores" and "What is stored, and where" becomes "Cloudflare: carries the traffic to HintWise's sign-in service, and when that service asks for a check, Cloudflare Turnstile checks that a person is asking." (was "Cloudflare: only when the sign-in service asks for a check, ..."), because auth.hintwise.org answers through Cloudflare's network; the owner's "14dec06:46 yes all" (14 December, decision 3); copy only, test/link.test.ts pins the new line
2026-12-31 [code] web: every call made for a signed-in person (the store, /api questions, grades, allowance, excerpts and trees, the analysis service) goes out with that person's own session or not at all (web/src/data/person.ts: the session's user and its token's sub are both compared), because the page's one sign-in client follows whoever is signed in in this browser, so a call from Ann's page could land in Bob's account after Bob signed in in another tab; a screen keeps the person it was drawn for (web/src/ui/scope.ts); a visitor's calls carry no session; the refusal (SESSION_MOVED) never says to reload; "Delete my account" is the template's and unchanged
