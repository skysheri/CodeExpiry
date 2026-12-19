# CodeExpiry

**Temporary code deserves an expiry date — and a renewal budget.**

![License: MIT](https://img.shields.io/badge/License-MIT-66e2b7.svg)
![Version](https://img.shields.io/badge/version-1.0.0-17283c.svg)
![Dependencies](https://img.shields.io/badge/runtime_dependencies-0-66e2b7.svg)
[![Visual Studio Marketplace](https://img.shields.io/badge/VS%20Code-Marketplace-007ACC.svg)](https://marketplace.visualstudio.com/items?itemName=skysheri.codeexpiry-deadline-guard)

CodeExpiry is a VS Code extension and a companion CLI that make temporary
workarounds visible and discourage endlessly postponed fixes. It is not
another general-purpose TODO list: each marker records a deadline, an optional
owner, a renewal count and the reason the workaround exists.

## Quick start

1. Install [CodeExpiry Deadline Guard](https://marketplace.visualstudio.com/items?itemName=skysheri.codeexpiry-deadline-guard) from the Visual Studio Marketplace, or run the extension from source (F5). To install from a VSIX, use the Extensions menu in VS Code.
2. Add a standalone comment immediately before your temporary code:

```javascript
// @expires 2027-01-15 owner=alex renewals=0: Remove legacy auth fallback
function authenticate(token) {
  return legacyCheck(token);
}
```

3. Open the CodeExpiry activity-bar view to see every marker in the workspace.
4. Use the Problems panel or editor Quick Fix to review or renew a due marker.

No account, server, API key or network connection is needed at runtime.

## Features

- **Expiry diagnostics:** overdue markers appear as warnings, upcoming dates as
  information, malformed markers and renewal-limit violations as errors.
- **Workspace inventory:** grouped by status, with source navigation, owner and
  deadline details in tooltips, and a status bar summary.
- **Renewal budget:** consciously defer a due marker using a Quick Fix. The new
  date is the later of today or the old deadline, plus the renewal interval;
  the inline counter increases by one. After the budget is used, the quick fix
  is unavailable.
- **Insert marker:** choose a date and reason through the Command Palette.
- **Export report:** save the current inventory as JSON.
- **CI gate:** scan a project with the same parser from the terminal.

## Marker syntax

```text
// @expires YYYY-MM-DD [owner=name] [renewals=N]: reason
```

Square brackets above denote optional fields, not literal brackets. Always
specify owner before renewals when both are present. Owner names may contain
ASCII letters, numbers, underscores, dots and hyphens. A reason is required.
If omitted, renewals defaults to zero.

```python
# @expires 2027-01-15 owner=backend: Remove compatibility branch
```

```sql
-- @expires 2027-01-15 renewals=1: Drop migration workaround
```

```html
<!-- @expires 2027-01-15: Remove beta banner -->
```

Dates use UTC calendar days. The deadline remains valid throughout the date
itself; a marker expires the following UTC day. By default, the seven days
before expiry and the deadline itself are reported as due soon.

The renewal count is intentionally stored in source control, so a normal Git
diff can expose changes. It is not tamper-proof; editing the count manually
can bypass the budget. CodeExpiry never edits or deletes executable code
automatically. A Quick Fix only replaces the marker comment.

## Settings

| Setting | Default | Meaning |
| --- | ---: | --- |
| `codeexpiry.warningDays` | 7 | Calendar days before expiry to show information |
| `codeexpiry.maxRenewals` | 2 | Maximum permitted renewals |
| `codeexpiry.renewalDays` | 14 | Days added by the Quick Fix |

Configure these in VS Code user or workspace settings. For example:

```json
{
  "codeexpiry.warningDays": 5,
  "codeexpiry.maxRenewals": 1,
  "codeexpiry.renewalDays": 10
}
```

## CLI and CI

Node.js 18+ is required for the standalone CLI. It has no dependencies.

```bash
node src/cli.js .
node src/cli.js ./my-project --json
node src/cli.js . --warning-days 5 --max-renewals 1
```

Use the same policy values in the CLI and VS Code settings if you change the
defaults. To scan another project, pass its directory path as the first
argument. The JSON report contains file paths, locations, dates, owners,
statuses, counts and reasons.

Exit codes: **0** no blockers, **1** expired/invalid/over-budget markers,
**2** invalid arguments, incomplete scan or I/O error.

Example GitHub Actions step (if CodeExpiry is checked out in the
`tools/CodeExpiry` directory within your repository):

```yaml
- run: node tools/CodeExpiry/src/cli.js .
```

## Development

Required: VS Code 1.85+ and Node.js 18+ (Node 24 for packaging).

```bash
npm test
npm run check
npm run package
```

Open this directory in VS Code and press F5 to launch an Extension Development
Host. The packaging command runs a clean install in `packaging/` with lifecycle
scripts disabled. The lockfile pins VSCE and a patched minimatch. The build
tools stay outside the VSIX. Run `npm audit --prefix packaging` to review
them. The extension and CLI have no runtime dependencies.

Install a packaged extension using **Extensions → … → Install from VSIX** or
the official VS Code CLI.

## Supported scope and limitations

The parser deliberately recognizes standalone, single-line marker comments
beginning with `//`, `#`, `--`, `/*`, `*`, or `<!--` in common source
file extensions. It is not a language-aware parser; a matching line inside a
multiline string may be recognized, and markers after executable code on the
same line are not recognized. Insertion is available for common languages
where an unambiguous comment delimiter is known; for other languages, type
the marker manually.

Both scanners exclude common generated and dependency directories
(`node_modules`, `.git`, `dist`, `build`, `vendor`, etc.) and skip files
larger than 1 MiB or containing NUL bytes. CLI scanning does not follow
symlinks and is not a full Git-ignore implementation. The editor scans up
to 10,000 matching workspace files and rechecks dates every minute. Its report
reflects the last completed scan plus open-document changes. The CLI is the
recommended authoritative CI check on saved files.

## Privacy

All scanning and reporting stay within the local extension host. No telemetry,
sign-in, or external API. JSON reports may contain internal file paths,
usernames, and code comments; review them before sharing.

## License

MIT — see the LICENSE file.

## Screenshot and demo

![CodeExpiry in action](docs/screenshot.png)

[Watch the short demo (MP4)](docs/demo.mp4). The recording uses synthetic example data.

## GitHub Action

Check expiry dates and renewal budgets in CI. Requires Node.js 18+ on an Ubuntu runner. The action prints only a generic outcome, not filenames, source comments, scan matches, or report contents. No uploads, credentials, or repository write access are needed. For details, run the CLI locally. The desktop/extension and CLI versions are unchanged; the Action is introduced in the v1.1.0 repository release.

```yaml
name: CodeExpiry check
on: [push, pull_request]
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: '24'
      - uses: skysheri/CodeExpiry@v1.1.0
        with:
          root: src
          warning-days: '7'
          max-renewals: '2'
```

Adjust the workspace-relative paths to your repository. Pin to a reviewed commit SHA for production CI. Exit status 0 passes, 1 flags a finding or regression, and 2 indicates invalid inputs or a scan error.
