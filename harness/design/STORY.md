# Kalesh: Story and Cast

<!-- Template. Skip what the game does not need (a puzzle game may have no cast); keep the headings that apply. The
content-writer reads this before every dialogue task; the art-director repeats each character's fixed features in every
portrait prompt so the cast stays consistent. -->

## Approved base (read first)

The approved story is `harness/design/STORY_SEED.md` (Anmol, 2026-11-10: "That's a banger story. Let's go ahead with it."). It is the base for every outline, mission and line: the hook, the people, the five acts (Sawari, Paisa, Gaddari, Jalaawatan, Kalesh), the choices, the mysteries and the controversy from systems. No release-driven compromises on the story. The structure (each life leads its own run, the next character introduced inside the current mission, merged missions at each act's peak) and the Act 1 mission list (M01 to M10) are in GAME.md "Structure: chapters with a lead" and "Act 1: Sawari", and in `harness/data/milestones.json`. The slice is M01 to M04, four solo missions. Respect rule in GAME.md applies: invented people, parties, police and gangs; no community, caste or religion as villain.

## Premise

<!-- Three sentences: who, where, what they want, what stands in the way. -->

## Tone

<!-- Two or three references and what to take from each. What the tone is not. Content limits (language, violence). -->

## Structure

<!-- Chapters, worlds or acts, with the milestones in each (ids from harness/data/milestones.json). -->

## Cast

<!-- One block per character: role, fixed look features (silhouette, colours, marks: these never change between images),
voice (how they talk: sentence length, words they use, what they never say), the voice design text for the AI voice tool. -->

### Who is there when a line is said

<!-- Rules so a line is never spoken by someone off screen without a reason (radio, off-screen call). -->

## Terms and second language

**Language of the game (owner 2026-11-16).** Dialogue is mostly Hindi, the way Delhi talks now: like a Hindi film, with English words mixed in naturally ("signal", "traffic", "phone", "sorry", "boss", "file", "case", "duty") and some lines or whole exchanges in English where a character would really speak it (a CP office type, a south Delhi kid, a foreign tourist, a senior officer, a call centre voice). Never textbook Hindi and never translated English; write it the way the character would say it.
- Script: captions are Hinglish only (owner 2026-12-10: "we'll have captions in hinglish only"): Hindi words in Latin letters mixed with English the way people in Delhi talk and text, sentence case, one line of 60 characters or fewer where it fits, never over 90. Each line stores `hinglish` (the caption and the line the voice reads), plus `hi` (Devanagari), `romanized` and `en` as reference data that is never shown. Every new line is written Hinglish first. Code-switched words stay as spoken.
- Voices: by release through dashboard requests; text placeholders until then. Lip sync later (ARCH_OPTIONS.md, LIP1).
- Signs, shop boards and UI follow the same mix as real Delhi: Hindi and English, some Urdu and Punjabi in the old city.
- Only phrases the writer is certain are correct and natural; when unsure, simpler words.

## Story beats by phase end (cutscenes)

<!-- What each phase-end set piece must show. -->
