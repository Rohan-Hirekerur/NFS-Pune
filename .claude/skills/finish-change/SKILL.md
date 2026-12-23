---
name: finish-change
description: Bring a finished piece of work home in this project - check, notes, commit, board card, the round over all notes before a release, and a version on the phone or tablet. Use it when a feature, fix or part of the city is ready, or when the user asks for the latest version, a commit or a release.
---

# Finish a change

1. **See it.** Anything a player can notice is looked at on the phone first (skill `phone-test`).
2. **Notes, in the same commit:**
   - `docs/history.md`: what was built, what was measured, what was tried without gain;
   - `CLAUDE.md`: only a new wish or rule of the user, or a change of plan;
   - `.claude/rules/`: a trap that belongs to one part of the code;
   - `.claude/skills/`: a step that was wrong or missing;
   - `README.md` and `CREDITS.md` with `src/game/credits.js`, if commands or sources changed.
3. **`npm run check`.** It lays out the changed files, tests, builds, and drives on the phone when it is free. `git commit` refuses code that has not passed. If the phone was skipped, say so in the report.
4. **Commit** one thing at a time: a line that says what changed, then why, and `(#5)` for its card. The repository is public: nothing private, and never the name of the racing series.
5. **The card:** `npm run board -- 5 "To try"`, and tick its boxes. The user closes it.
6. **Before every release, one round over all notes** (asked by the user). `git log --oneline $(git describe --tags --abbrev=0)..HEAD` lists what is new; add what was only decided in talk. Hold against it:
   - `README.md`: what the game can do, screens, controls, commands, sizes;
   - `CLAUDE.md`: "Playable now", wishes and rules of the user. Take out what is no longer true;
   - `docs/history.md`: every "still", "not yet" and "waiting for" that is settled by now;
   - rules, skills and agents: what this work showed to be wrong or missing;
   - the board: each card named in the commits stands in the right column with its boxes ticked, each wish has a card, and each open issue is on the board.

   Correct what is wrong, and add nothing for its own sake. Look at `git status` first: another session may be working in the same folder, so commit only your own files.
7. **Hand it over:**
   - for the phone: `npm run phone:install`;
   - for the tablet, and for everyone: `npm run release -- "What changed"`. This pushes all commits and publishes. Do it for versions that are good to play, and not while the user is still deciding about something in it. What nobody has tried yet goes out with `--experimental`: a pre-release, and the link to the newest release stays on the last good one. When the user says that it is good: `.tools/gh/bin/gh release edit <tag> --prerelease=false --latest --title "Pune Underground <version>"`, and take the word experimental out of its notes. Look in on the build afterwards: `.tools/gh/bin/gh run list --limit 1`.
   - when another session has unfinished files in the folder, the release script refuses. Leave them alone and release from a clean copy of what is committed: `git clone -c user.name="$(git config user.name)" -c user.email="$(git config user.email)" . <scratchpad>/release`, there `git remote set-url origin` with the address on GitHub, then `node tools/release.mjs "What changed"`;
8. **Tell the user** what is new, where to go in the game to see it, what is still open, and show a picture.
