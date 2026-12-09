# Delivery: claude-skills

## End state

AzureStackNerd's Claude Code plugins work on a fresh Claude Code install in any repository: everything a skill or
command needs ships in its plugin, and no plugin file leans on one person's setup.

## Backlog

- Adapter: `github`.
- Target: `AzureStackNerd/claude-skills`; stories carry the label `story`, bugs the label `bug`. No GitHub project
  holds a status or estimate field: an open issue is not started until its branch exists, and the estimate goes in a
  comment.
- Hierarchy: flat; an issue has no parent and no sub-issues.
- Who may write: the product owner files, comments and labels issues; closing one waits for the done rule. The
  repository is public: an issue or comment names no memory id, person, customer or private path.

## Commands, paths and rules

```json
{
  "commands": {
    "quick": [
      {
        "name": "all node tests",
        "run": "node --test \"tests/*.test.mjs\" \"plugins/**/*.test.mjs\"",
        "passLine": "^\\S+ pass [1-9]\\d*\\n\\S+ fail 0$"
      },
      { "name": "no untracked script", "untracked": { "extensions": [".mjs", ".js", ".sh", ".ps1"] } }
    ],
    "tests": "node --test {files}",
    "row": "node --test --test-name-pattern=\"{row}\" {files}",
    "suite": {
      "name": "all node tests",
      "run": "node --test \"tests/*.test.mjs\" \"plugins/**/*.test.mjs\"",
      "passLine": "^\\S+ pass [1-9]\\d*\\n\\S+ fail 0$",
      "timeoutMinutes": 5
    }
  },
  "paths": {
    "source": ["plugins/"],
    "tests": ["tests/", "plugins/delivery/skills/delivering-a-story/"],
    "docs": ["README.md", "plugins/"],
    "refinements": "../../../scratch/claude-skills/refinements/",
    "scratch": "../../../scratch/claude-skills-{story}"
  },
  "briefRules": [
    "Tests are node:test files named *.test.mjs, run with Node 24.",
    "No plugin file names a person, an employer, a memory id or a personal path: tests/no-project-specifics.test.mjs fails it.",
    "A release bumps the plugin's version in plugins/<plugin>/.claude-plugin/plugin.json by semver: a fix the patch, a feature the minor."
  ],
  "done": "Its commit is on main and pushed, the plugin's version is bumped, and its issue is closed as completed with a comment naming the commit."
}
```

The Pester tests of the session plugin (`plugins/session/scripts/Test-Handoff.Tests.ps1`) are not in the suite above;
a story that changes `Test-Handoff.ps1` runs them with `pwsh -NoProfile -Command "Invoke-Pester -Path
plugins/session/scripts -CI"`.
