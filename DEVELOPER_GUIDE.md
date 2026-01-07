# Developer Guide - Solo Developer Optimized

## Quick Start Commands

```bash
# Daily development
npm run dev                    # Start app (http://localhost:3000)
npm run workers                # Start background workers
npm run db:studio              # View database (http://localhost:4983)

# Code quality (runs automatically on commit)
npm run validate               # Type check + lint + format check
npm test                       # Run all tests with coverage

# Database
npm run db:push                # Apply schema changes
npm run test:db:setup          # Rebuild test database

# Docker
npm run docker:up              # Start PostgreSQL + Redis
npm run docker:down            # Stop services
```

## Automated Quality Gates

### ✅ Pre-Commit Hook (Fast - ~10s)
Runs automatically when you commit:
- Lints and fixes staged files
- Formats staged files
- Type checks entire project

**Skip if needed (use sparingly):**
```bash
git commit --no-verify -m "message"
```

### ✅ Pre-Push Hook (Comprehensive - ~2s)
Runs automatically when you push:
- Runs all unit tests
- Runs all integration tests
- **Blocks push if tests fail!**

**Skip if needed (NOT recommended):**
```bash
git push --no-verify
```

### ✅ GitHub Actions CI
Runs on pull requests and pushes to main:
- All pre-commit checks
- All pre-push checks
- Build verification
- Coverage reporting

## Development Workflow

### 1. Start Working on a Feature

```bash
# Create branch
git checkout -b feat/my-feature

# Start services if not running
npm run docker:up
npm run dev
npm run workers  # In separate terminal
```

### 2. Write Code

Follow these principles:
- ✅ Write tests first (TDD)
- ✅ Keep functions small and focused
- ✅ Follow CLEAN_CODE_POLICY.md
- ✅ No backwards compatibility unless requested
- ✅ Update tests when changing behavior

### 3. Test Your Changes

```bash
# Watch mode while developing
npm run test:watch

# Run specific test suite
npm run test:unit              # Fast unit tests
npm run test:integration       # Full integration tests

# Full test suite
npm test                       # With coverage
```

### 4. Commit Changes

```bash
# Stage changes
git add .

# Commit (pre-commit hook runs automatically)
git commit -m "feat: add new feature"

# Hooks will:
# 1. Lint and fix your staged files
# 2. Format your staged files
# 3. Type check the project
# 4. Proceed if all pass, abort if any fail
```

### 5. Push Changes

```bash
# Push (pre-push hook runs automatically)
git push origin feat/my-feature

# Hooks will:
# 1. Run all unit tests
# 2. Run all integration tests
# 3. Proceed if pass, abort if fail
```

### 6. Create Pull Request

- Use the PR template (automatically applied)
- CI will run automatically
- Review your own code
- Merge when ready

## Testing Strategy

### Test Pyramid

```
    /\
   /  \     E2E (Future)
  /____\
 /      \   Integration Tests (46 tests)
/________\
|        |  Unit Tests (67 tests)
|________|
```

### When to Write Each Type

**Unit Tests** - Test individual services in isolation
- Use for: Business logic, calculations, data transformations
- Fast execution (~1s)
- File: `src/services/__tests__/unit/service-name.test.ts`

**Integration Tests** - Test real workflows with database
- Use for: API workflows, multi-step processes, data persistence
- Medium execution (~2s)
- File: `src/services/__tests__/integration/api-resource.test.ts`

### Test Coverage Goals

Current thresholds:
- **InventoryService**: 88% statements, 93% functions ✅
- **MovingService**: 100% coverage ✅

Maintain or improve these thresholds.

## Database Workflow

### Making Schema Changes

1. **Edit schema** in `src/db/schema/`
2. **Push to dev database:**
   ```bash
   npm run db:push
   ```
3. **Update test database:**
   ```bash
   npm run test:db:setup
   ```
4. **Run tests to verify:**
   ```bash
   npm test
   ```

### Viewing Data

```bash
# Drizzle Studio
npm run db:studio  # http://localhost:4983

# Raw SQL (PostgreSQL)
docker exec -it possessions-postgres psql -U possessions -d possessions
```

## Common Tasks

### Adding a New Feature

```bash
# 1. Create feature branch
git checkout -b feat/new-feature

# 2. Write tests first (TDD)
# Create test file in __tests__/unit/ or __tests__/integration/

# 3. Implement feature
# Write code in src/services/ or src/app/

# 4. Verify tests pass
npm run test:watch

# 5. Commit and push
git add .
git commit -m "feat: add new feature"
git push origin feat/new-feature
```

### Fixing a Bug

```bash
# 1. Create branch
git checkout -b fix/bug-description

# 2. Write failing test that reproduces bug
# Add to existing test file

# 3. Fix the bug
# Modify code in src/

# 4. Verify test now passes
npm test

# 5. Commit and push
git add .
git commit -m "fix: resolve bug description"
git push origin fix/bug-description
```

### Refactoring Code

```bash
# 1. Ensure tests exist and pass
npm test

# 2. Make refactoring changes
# Modify code while keeping tests green

# 3. Verify tests still pass
npm test

# 4. Commit
git commit -m "refactor: improve code structure"
```

## Troubleshooting

### "Tests are failing locally"

```bash
# 1. Ensure Docker services are running
npm run docker:up
docker ps  # Should see postgres and redis

# 2. Rebuild test database
npm run test:db:setup

# 3. Check for schema changes
npm run db:push

# 4. Run tests with verbose output
npm test -- --verbose
```

### "Pre-commit hook is too slow"

The type-check on every commit can be slow for large projects. Options:

1. **Skip type-check temporarily (commit frequently):**
   Edit `.husky/pre-commit` and comment out `npm run type-check`

2. **Run type-check manually before pushing:**
   ```bash
   npm run type-check
   ```

### "I need to push without running tests"

**Not recommended**, but if you must:
```bash
git push --no-verify
```

Remember: CI will still run tests, so you'll find out eventually!

### "Git hooks aren't running"

```bash
# Reinstall hooks
npm run prepare

# Make sure hooks are executable
chmod +x .husky/pre-commit .husky/pre-push
```

## Performance Tips

### Faster Test Runs

```bash
# Run only unit tests (faster)
npm run test:unit

# Run specific test file
npm test -- inventory.test.ts

# Skip coverage (faster)
npm test -- --coverage=false
```

### Faster Development

```bash
# Use watch mode for instant feedback
npm run test:watch

# Keep Docker services running
# Don't stop/start Docker between sessions
```

## CI/CD Pipeline

### GitHub Actions Workflow

When you push or create a PR:

1. **Test Job** (~30s)
   - Spins up PostgreSQL and Redis
   - Installs dependencies
   - Type checks
   - Lints
   - Formats check
   - Runs full test suite
   - Uploads coverage

2. **Build Job** (~15s)
   - Builds Next.js app
   - Verifies production build succeeds

### Viewing CI Results

- Go to GitHub → Actions tab
- Click on your commit/PR
- View detailed logs for each step
- Fix any failures before merging

## Best Practices

### ✅ DO

- Write tests before code (TDD)
- Commit frequently with clear messages
- Keep commits focused (one logical change)
- Run tests locally before pushing
- Review your own PRs before merging
- Follow CLEAN_CODE_POLICY.md
- Update documentation when adding features

### ❌ DON'T

- Skip tests with `--no-verify` (except emergencies)
- Commit broken code
- Push to main directly (use branches)
- Add backwards compatibility without explicit request
- Leave commented-out code
- Batch many unrelated changes in one commit

## Resources

- **CLAUDE.md** - Project architecture and patterns
- **CLEAN_CODE_POLICY.md** - Coding standards
- **CONTRIBUTING.md** - Full contributing guide
- **README.md** - Project overview
- **.github/ISSUE_TEMPLATE/** - Issue templates

## Getting Help

As a solo developer, document your decisions:

1. **Create issues for features/bugs** using templates
2. **Write clear commit messages** for future you
3. **Keep CLAUDE.md updated** with architectural decisions
4. **Add comments** for complex logic
5. **Update tests** as source of truth for behavior

Future you will thank present you! 🚀
