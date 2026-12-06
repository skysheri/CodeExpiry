# Prior art and positioning

Research date: 2026-12-06. The project does not claim to invent expiring TODOs.

- TODO Expiry: https://marketplace.visualstudio.com/items?itemName=sonu8212.todo-expiry — deadline-based editor highlighting.
- Expiring TODO Comments Action: https://github.com/marketplace/actions/expiring-todo-comments-action — expiry enforcement in CI.
- ESLint Unicorn: https://github.com/sindresorhus/eslint-plugin-unicorn/blob/main/docs/rules/expiring-todo-comments.md — expiring comment lint rule.
- VS Code extension API: https://code.visualstudio.com/api
- Packaging: https://code.visualstudio.com/api/working-with-extensions/publishing-extension

CodeExpiry's intended differentiator is a lightweight workflow across the editor
and CI: an explicit, source-controlled renewal count, a configurable budget,
an editor quick fix that increments the counter, owner metadata, and JSON
reporting. Similar features may exist in other tools. Name and publisher
availability must be checked before Marketplace publication.
