# Contributing to Noname Soccer

## 1. Agree on the change before you start

[Search GitHub issues](https://github.com/hikalkan/noname-soccer/issues) for the idea or bug. Join the discussion if an issue already exists. Otherwise, [open an issue](https://github.com/hikalkan/noname-soccer/issues/new) before writing code.

Describe the problem, what you want to change and how you will test it. For a bug, include steps to reproduce it, the expected and actual results, your browser and the controls you used. A screenshot or a [saved moment](game/docs/saved-moments.md) can help. Keep private room codes, connection cards and credentials out of issues and pull requests.

**Wait for a maintainer to approve the scope in the issue before starting development.** If the scope changes, discuss it there first. We may close pull requests submitted without prior approval.

## 2. Keep the game true to its purpose

Noname Soccer is quick, accessible 11-a-side arcade football. A new player should be able to pick a club, start a match and understand the action at a glance. All clubs start on equal terms. Timing, positioning and decisions should decide the result.

Explain how your proposal fits that experience. For example, making the selected player easier to spot helps everyone read the pitch. Giving one club faster strikers or adding permanent stat upgrades would undermine fair play.

## 3. Make and test a focused change

Fork the repository and work on a branch. Follow the [setup instructions](README.md#run-the-game) using Node.js 24. Edit game sources in `game/` and include the regenerated `play/` files with game changes. Keep unrelated changes out of the pull request.

**Test every change before submitting it.** From the repository root, run the following for game changes.

```sh
npm ci --prefix game
npm run build
npm test
npm run preview
```

For website-only changes, use `npm run site` in place of `npm run build`. For documentation-only changes, preview the Markdown and check the links and any instructions you changed.

- Try the affected behavior in the [local preview](http://127.0.0.1:5190/). For a bug fix, reproduce the bug first and repeat the same steps after the fix.
- Run relevant [game tests](game/README.md#test-commands) and add a regression test when practical. For online changes, try a friendly in two browser windows.
- For visual changes, include before and after screenshots or a short recording.

## 4. Submit the pull request

Link the approved issue, summarize the change and list the checks you ran, their results and any limitations. Include enough detail for a reviewer to repeat the tests. Automated checks on GitHub complement your own testing.

Read [the license](LICENSE), especially section 4, and the [asset notices](ASSETS.md) before submitting. You keep ownership of your work and grant the project owner permission to modify, sublicense and commercially release it as part of Noname Soccer. Identify any third-party material and provide its source and license. Keep your fork for development and review. Publishing a separate playable build requires prior written permission.
