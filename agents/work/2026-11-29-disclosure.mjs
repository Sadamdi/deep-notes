// Adds Codex to the AI disclosure and removes the AI tool from document author fields.
import fs from "node:fs";
const edit = (f, from, to) => {
  const s = fs.readFileSync(f, "utf8");
  if (!s.includes(from)) throw new Error(`not found in ${f}: ${from}`);
  fs.writeFileSync(f, s.replace(from, to));
};
for (const f of ["docs/version/v20261125-bubi-expressions.md", "docs/version/v20261125-frontend-deep-notes.md"])
  edit(f, "| **Author** | Codex + Deep Notes team |", "| **Author** | Deep Notes team |");
const d = "docs/AI_DISCLOSURE.md";
const row = "| Development and submission | Claude Code";
edit(d, row, "| Frontend development | Codex (AI coding assistant) | drafting frontend code, mascot expression and motion work, tests and frontend notes | the team reviews, understands and takes responsibility for all submitted work |\n" + row);
