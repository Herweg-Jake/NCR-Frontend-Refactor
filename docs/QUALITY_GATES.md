# Quality Gates & Branch Protection

This document describes the recommended quality gates and branch protection rules for the NCR Platform repository.

## Branch Protection Rules

Configure these settings in GitHub under **Settings > Branches > Branch protection rules**.

### Main Branch Protection

Create a rule for `main` with the following settings:

#### Required Status Checks

Enable "Require status checks to pass before merging" with these checks:

| Check Name | Workflow | Description |
|------------|----------|-------------|
| `lint-frontend` | lint.yml | ESLint and TypeScript checks |
| `lint-backend` | lint.yml | Ruff linting for Python |
| `test-frontend` | test.yml | Vitest unit tests |
| `test-backend` | test.yml | pytest unit tests |
| `codeql` | security.yml | CodeQL security analysis |

#### Required Reviews

- **Require a pull request before merging**: Yes
- **Required approving reviews**: 1 (recommended: 2 for production)
- **Dismiss stale pull request approvals**: Yes
- **Require review from Code Owners**: Optional (set up CODEOWNERS file)

#### Additional Settings

- **Require conversation resolution before merging**: Yes
- **Require signed commits**: Optional (recommended for production)
- **Include administrators**: Recommended
- **Restrict who can push to matching branches**: Team leads only

### Develop Branch Protection (if using)

Similar to main, but with relaxed settings:

- Required status checks: Same as main
- Required reviews: 1
- Allow force pushes: Only for administrators

## Setting Up Status Checks

### 1. Ensure Workflows Run on PRs

All workflow files already include PR triggers:

```yaml
on:
  pull_request:
    branches: [main, develop]
```

### 2. Wait for First Run

Status checks only appear in branch protection settings after the workflow has run at least once. Create a test PR to trigger the workflows.

### 3. Configure Required Checks

After workflows have run:
1. Go to Settings > Branches
2. Click "Add rule" or edit existing rule for `main`
3. Enable "Require status checks to pass"
4. Search for and select each check name

## Deployment Gates

### Staging Environment

Configure GitHub Environment for `staging`:

1. Go to Settings > Environments
2. Create `staging` environment
3. Add deployment protection rules:
   - **Required reviewers**: Optional (for manual approval)
   - **Wait timer**: 0 minutes

### Production Environment

Configure GitHub Environment for `production`:

1. Go to Settings > Environments
2. Create `production` environment
3. Add deployment protection rules:
   - **Required reviewers**: 2 team leads
   - **Wait timer**: 5 minutes (cool-down period)
   - **Deployment branches**: Only `main`

## Code Owners

Create a `CODEOWNERS` file in the repository root:

```
# Default owners for everything
* @team-lead

# Frontend code
/frontend/ @frontend-team

# Backend code
/backend/ @backend-team

# Infrastructure and CI/CD
/.github/ @devops-team
/docker-compose*.yml @devops-team
/Dockerfile @devops-team

# Documentation
/docs/ @team-lead
*.md @team-lead
```

## Security Policies

### Dependency Review

The `security.yml` workflow includes dependency review for PRs:
- Blocks high-severity vulnerabilities
- Denies GPL-3.0 and AGPL-3.0 licenses

### Secret Scanning

Enable in Settings > Code security and analysis:
- **Secret scanning**: Enabled
- **Push protection**: Enabled (blocks commits with secrets)

### Dependabot

Already configured in `.github/dependabot.yml`:
- Weekly updates for npm, pip, and GitHub Actions
- Grouped updates to reduce PR noise

## Test Coverage Requirements

### Minimum Coverage Thresholds

Configure in test runners:

**Frontend (vitest.config.ts)**:
```typescript
export default defineConfig({
  test: {
    coverage: {
      statements: 70,
      branches: 70,
      functions: 70,
      lines: 70,
    }
  }
})
```

**Backend (pytest.ini)**:
```ini
[pytest]
addopts = --cov-fail-under=70
```

### Coverage Reporting

Add coverage reporting to test workflow for visibility in PRs.

## Merge Requirements Checklist

Before merging any PR:

- [ ] All required status checks pass
- [ ] At least 1 approval from code reviewer
- [ ] No unresolved conversations
- [ ] No merge conflicts
- [ ] Branch is up to date with base branch
- [ ] No security vulnerabilities introduced
- [ ] Test coverage maintained or improved

## Emergency Procedures

### Hotfix Process

For critical production issues:

1. Create hotfix branch from `main`
2. Apply minimal fix
3. Create PR with `[HOTFIX]` prefix
4. Require only 1 approval (expedited review)
5. Merge to main
6. Deploy immediately via manual workflow trigger
7. Backport to develop if applicable

### Bypassing Protection (Emergency Only)

Administrators can bypass branch protection in emergencies:
1. Document the reason in the PR
2. Notify team leads
3. Create post-mortem if bypass was due to incident

## Monitoring Compliance

### Weekly Review

Review these metrics weekly:
- PR merge without required reviews (should be 0)
- Failed deployment attempts
- Security alerts not addressed

### Audit Log

GitHub maintains audit logs for:
- Branch protection changes
- Repository permission changes
- Deployment events

Access via Settings > Security > Audit log
