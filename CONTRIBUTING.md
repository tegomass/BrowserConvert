# Contributing

Thanks for helping improve BrowserConvert.

## Reporting a bug or asking for a feature

Open an [issue](../../issues/new/choose). For a bug, include your browser and version, the file type you used and what happened. If you can, attach a sample file that shows the problem, but never one that holds private data.

## Making a change

1. Fork the repository and create a branch from `master`.
2. Run `npm install`, then `npm run dev` to work on it locally.
3. Keep the change focused on one thing.
4. Run `npm run build` and `npm test` before you open a pull request. The build type-checks the code, and the tests check the PDF tools in Chromium, Firefox and WebKit (Safari's engine). Both must succeed. The first time, run `npx playwright install chromium firefox webkit` to get the browsers.
5. Open a pull request that explains what changed and why. Add a screenshot for UI changes.

## Ground rules

- **Files stay on the user's device.** Don't add anything that uploads files, calls a remote API with user data, or adds tracking.
- **Keep dependencies light.** Large libraries should load only when the feature that needs them is used, as HEIC and PDF support already do.
- **Licensing.** New dependencies must have a permissive license (MIT, Apache-2.0, BSD, ISC or similar). By contributing, you agree that your work is released under the [MIT License](LICENSE).
- The UI follows the design notes in [DESIGN.md](DESIGN.md).
