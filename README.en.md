# PaperMint

An offline PDF organizer for tutors, teachers and anyone preparing small print runs. The interface is currently in Simplified Chinese.

[Releases](https://github.com/Gikl1103/PaperMint/releases/latest) · [中文说明](README.md) · [Contributing](CONTRIBUTING.md)

- **Arrange** PDF, JPG and PNG pages. Drag to reorder, rotate, add blanks, extract ranges or split to a ZIP. Preview the actual output, including A4, two-up and saddle-stitched booklets.
- **Print by class** with separate teacher and student files. Copies are expanded in advance, with blank backs so that a new copy always starts on a fresh sheet. File naming and grade recognition target Chinese classrooms. Invalid, incomplete or conflicting dates require manual confirmation before printing. A separate student export redraws print pixels and omits the original objects and manifest.
- **Compare** old and new worksheets. Mark a region where changes are expected, check differences elsewhere and export a local report. It cannot assess whether an answer is correct.

## Try it offline

Download the `-offline.zip` from Releases and open `PaperMint.html` in a recent desktop Edge or Chrome. Alternatively, extract `-win-x64.zip` on Windows x64 with WebView2 installed and open `PaperMint.exe`. No account is needed. Click **试用样例** to try a synthetic worksheet. No files are uploaded by the app, and no print job is sent automatically.

Keep the original. Use trusted input documents and verify the output. Encrypted files and active forms are out of scope. Annotations may be rasterized. The sharing check cannot catch all answers or personal content. Inspect all pages before sharing. Do not attach personal, student or confidential data to issues.

## Build

Use Node 24, run `npm ci --ignore-scripts --omit=optional`, `npm run build` and `npm test`. Open `build/paper.html`. Run `npm run test:browser` with Microsoft Edge installed. For a Windows build use .NET 10 SDK, `./Build.ps1 -Install -BrowserTest` and `./Pack.ps1 -SelfTest`.

MIT licensed. The release includes third-party notices for the bundled PDF components and platform runtime.
