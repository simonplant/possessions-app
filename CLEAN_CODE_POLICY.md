# Clean Code Policy

## ⚠️ IMPORTANT: This is a NEW prototype application

### Core Principles

1. **NO BACKWARDS COMPATIBILITY** unless explicitly requested
   - This is a greenfield project
   - No legacy code
   - No migration scripts for non-existent old systems
   - No dual-schema support

2. **CLEAN, MINIMAL CODE ONLY**
   - Implement features perfectly and simply
   - No "just in case" code
   - No premature abstraction
   - Delete unused code immediately

3. **SINGLE SOURCE OF TRUTH**
   - One schema, one way to do things
   - No parallel implementations
   - No deprecated methods kept "for compatibility"

4. **EXPLICIT REQUESTS ONLY**
   - Only add backwards compatibility if user explicitly asks
   - Only add migration support if migrating from real existing system
   - Only add dual-write if specifically requested

## What NOT to Do

❌ **Don't add backwards compatibility layers**

- No old schema support
- No "legacy" code paths
- No migration scripts unless migrating real data

❌ **Don't keep unused code**

- Delete old implementations
- Remove deprecated methods
- No commented-out code

❌ **Don't assume legacy requirements**

- This is a NEW app
- Start fresh, stay fresh
- No baggage from imaginary old systems

## What TO Do

✅ **Implement clean, modern solutions**

- Latest best practices
- Minimal, elegant code
- Well-documented when necessary

✅ **Ask before adding complexity**

- "Should we support migration from X?"
- "Do you need backwards compatibility?"
- "Is there existing data to migrate?"

✅ **Keep it simple**

- One schema
- One implementation
- One source of truth

## Applied to This Project

This Possessions App is a **brand new prototype**:

- No existing users
- No existing data
- No old system to migrate from
- **Clean schema from day one**

### Schema

✅ **CORRECT**:

- `properties` - Unified property model
- `locations` - Fixed areas
- `containers` - Movable units
- `items` - With clean state enum

❌ **WRONG** (removed):

- ~~`homes` and `rooms` tables~~
- ~~`storageUnits` and `boxes` tables~~
- ~~Dual-schema support~~
- ~~Migration scripts~~
- ~~Legacy field references~~

## Remember

**When in doubt, ask the user:**

- "Is this a new app or are you migrating from something?"
- "Do you have existing data that needs to be preserved?"
- "Should we support the old system alongside the new one?"

**Default assumption: CLEAN, NEW, SIMPLE**

---

_This policy ensures the codebase stays maintainable, understandable, and production-ready without unnecessary complexity._
