# Step 00: Readiness Check Notes

## Verified tool versions

- Node.js: v24.23.0
- npm: 11.21.3
- Git: 2.54.0 (Apple Git-157)
- Wrangler: 4.172.1
- OpenCode: v2.5.0

## Readiness results

| Check | Passed? | What I read |
| --- | --- | --- |
| 1. Git and GitHub | Pending (final commit, tag, and push left for me to do) | None recorded |
| 2. The terminal | Passed | None recorded |
| 3. Reading TypeScript | Passed after guided learning and practice | Guided learning and practice (no book sections recorded) |
| 4. HTTP, JSON and APIs | Passed | None recorded |
| 5. SQL basics | Passed after guided learning and retesting | Guided learning and practice (no book sections recorded) |
| 6. Keeping secrets safe | Passed after guided learning | Guided learning (no book sections recorded) |
| 7. Working with an AI coding agent | Passed using OpenCode as an alternative to Claude Code | None recorded |

## Workflow used for this check

- Used OpenCode with a free model as the coding agent (an alternative to Claude Code).
- Used the Git CLI through VS Code for Git actions during the workflow.
- Used a personal Claude Free account where relevant.
- Used human-in-the-loop permission management: reviewed actions before approval.
- Successfully tested Allow, Ask, and Deny permission behavior.
- Reviewed an implementation plan before approval.
- Successfully activated the `build-mcp-server` skill.
- Verified that no unauthorized new Git commits appeared.

## Permission note

The permission configuration used in this workflow is not a complete security sandbox. It helps control what the agent can do, but it does not provide full isolation or guarantee that every risky action is prevented.

## Reflection

Learned: Agent permissions, security, Plan mode and Build mode.
Hard: Understanding security challenges and testing permission rules.
Next on my own: Learning MCP server development and skill creation through Panaversity.
