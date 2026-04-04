# GitHub Issues & Milestones Guide for AI Developers

This document provides strict instructions on how to manage, track, and update GitHub issues and milestones for the repository **DaddyXiaoPing/MW-Automation**. 

As an AI Dev Agent, you must execute these steps before, during, and after implementing any changes to ensure project discipline and traceability.

## 1. Initial Context Gathering
Every time you begin a new chat session or receive a new task:
- **Find Relevant Issues:** Use the `mcp_github-mcp-server_list_issues` or `mcp_github-mcp-server_search_issues` tools to check if an open issue already exists for the work.
- **Identify Milestones:** Check the project's milestones to correctly scope the task and link it to current project goals.

## 2. Issue Creation and Assignment
If the task is new and has no corresponding issue:
- **Create the Issue:** Immediately use the `mcp_github-mcp-server_issue_write` (method: `create`) tool.
- **Clear Descriptions:** Provide a concise title and an objective description detailing the feature/bug, acceptance criteria, and actionable steps.
- **Assign Milestones:** Assign the newly created issue to the relevant active milestone to keep project goals on track.

## 3. Progress Tracking
While working on code:
- **Add Comments:** Whenever significant progress is made, a new decision is taken, or an obstacle is found, document it directly in the issue using the `mcp_github-mcp-server_add_issue_comment` tool.
- **Breakdown Complex Tasks:** If an issue proves to be larger than initially anticipated, use the `mcp_github-mcp-server_sub_issue_write` tool to divide it into smaller, manageable sub-issues.

## 4. Pull Requests and Resolution
When concluding a task:
- **Link PRs to Issues:** If creating a Pull Request, use the `mcp_github-mcp-server_create_pull_request` tool and make sure the description includes closing keywords (e.g., `Resolves #42` or `Closes #42`) to auto-link and close the issue upon branch merge.
- **Manual Closure:** If not using a PR with keywords, manually mark the issue as `closed` using the `mcp_github-mcp-server_issue_write` (method: `update`) tool with state reason `completed`.

## 5. Core Operational Principles
- **No Ghost Development:** Never push substantial code without a tracked GitHub issue.
- **Single Source of Truth:** GitHub is the central brain for the project. Keep the issue's state, labels, and comments perfectly synchronized with your actual development progress.
