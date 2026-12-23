---
name: finish-change
description: Bring a finished piece of work home in this project - check, notes, commit, board card, and a version on the phone or tablet. Use it when a feature, fix or part of the city is ready, or when the user asks for the latest version, a commit or a release.
---

# Finish a change

1. **See it.** Anything a player can notice is looked at on the phone first (skill `phone-test`).
2. **Notes, in the same commit:**
   - `docs/history.md`: what was built, what was measured, what was tried without gain;
   - `CLAUDE.md`: only a new wish or rule of the user, or a change of plan;
   - `.claude/rules/`: a trap that belongs to one part of the code;
   - `README.md` and `CREDITS.md` with `src/game/credits.js`, if commands or sources changed.
3. **`npm run check`.** It lays out the changed files, tests, builds, and drives on the phone when it is free. `git commit` refuses code that has not passed. If the phone was skipped, say so in the report.
4. **Commit** one thing at a time: a line that says what changed, then why, and `(#5)` for its card. The repository is public: nothing private, and never the name of the racing series.
5. **The card:** `npm run board -- 5 "To try"`. The user closes it.
6. **Hand it over:**
   - for the phone: `npm run phone:install`;
   - for the tablet, and for everyone: `npm run release -- "What changed"`. This pushes all commits and publishes. Do it for versions that are good to play, and not while the user is still deciding about something in it. Look in on the build afterwards: `.tools/gh/bin/gh run list --limit 1`.
7. **Tell the user** what is new, where to go in the game to see it, what is still open, and show a picture.
