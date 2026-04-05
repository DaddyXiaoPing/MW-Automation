# GitHub Issues Workflow Guide for AI Developers

**Project:** MW-Automation
**Objective:** Maintain a rigorous, transparent, and up-to-date history of all work, decisions, and progress.
**PRIME DIRECTIVE:** NO CODE CHANGES ARE COMMITTED WITHOUT A CORRESPONDING GITHUB ISSUE.

## 1. Initialisation

- **Search:** Search for existing issues corresponding to the user's request using the GitHub MCP tools.
- **Create:** If no existing, corresponding issues are found, create a new issue.
- **Update:** If an issue is found but is outdated, update it with the new context.

### Issue Structure Template
When creating an issue, strictly use this structure:

**Title**: `[TYPE] Concise Description`
*(Types include: `bug`, `documentation`, `duplicate`, `enhancement`, `refactor`, `help wanted`, `invalid`, `wontfix`)*

**Body**:
```markdown
## Objective
[Brief description of what needs to be achieved]

## Acceptance Criteria
- [ ] Criterion 1 (e.g., Page loads without error)
- [ ] Criterion 2 (e.g., User can click X)

## Technical Notes
- [Optional brief note on implementation strategy, e.g., using generic-ui library]
```

## 2. Execution (During Work)

- **Branching**: Specific branches should be created for the issue. 
  - Naming convention: `feat/issue-ID-short-description` or `fix/issue-ID-short-description`
- **Commits**: All commits must reference the issue ID. 
  - Format: `[#ISSUE ID] Commit message` (e.g., `[#19] Sync Google Calendar to app CRM`)

## 3. Completion (End of Task)

- **Verification**: Ensure all Acceptance Criteria are met before concluding.
- **Closing**: Close the issue using the GitHub tool.
  - *Tool*: `mcp_github-mcp-server_issue_write` (method: `update`, state: `closed`)
- **Comment**: Add a final comment summarizing the resolution if it wasn't a standard pull request (optional but recommended for complex tasks).

## 4. Standard Labels

Apply these standard labels when creating issues. If the exact label doesn't exist, use the closest one available, but always include the type in the Title of the Issue as defined above:
- `bug` : Something isn't working
- `documentation` : Improvements or additions to documentation
- `duplicate` : This issue or pull request already exists
- `enhancement` : New feature or request
- `refactor` : Code cleanup without logic change
- `help wanted` : Extra attention is needed
- `invalid` : This doesn't seem right
- `wontfix` : This will not be worked on

## 5. Agent Instructions (System Prompt Injection)

**When you (the AI Agent) read this file, you must:**
1. Acknowledge that you will track your work using issues and commit conventions.
2. Ask the user for the specific issue ID if you cannot find one, or ask permission to create it.
3. Update the issue as you progress through the task.
