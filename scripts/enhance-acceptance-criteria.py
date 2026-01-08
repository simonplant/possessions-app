#!/usr/bin/env python3
"""
Enhance acceptance criteria in backlog.json based on category and best practices.

Adds:
- Universal criteria for API, UI, and data items
- Security criteria for auth/data operations
- Accessibility criteria for UI items
- Error handling and edge cases
- Measurable specifics to replace vague language
"""

import json
from pathlib import Path

# Universal criteria by category
UNIVERSAL_CRITERIA = {
    "foundation": [
        "All code passes TypeScript strict mode without errors",
        "Unit test coverage meets minimum 80% for new code",
    ],
    "data": [
        "Operation works correctly in offline mode or queues for sync",
        "All mutations create audit trail in history table",
        "Invalid input returns 400 with field-level error messages",
        "Concurrent modifications are handled without data loss",
    ],
    "ui": [
        "Screen renders correctly on viewports from 320px to 1920px",
        "All interactive elements have minimum 44px touch targets",
        "Screen reader announces dynamic content changes",
        "Keyboard navigation works (Tab, Enter, Escape)",
        "Loading states show within 100ms of action",
        "Error states provide clear message and recovery action",
    ],
    "capture": [
        "Captured data is preserved if process is interrupted",
        "Permission denial shows explanation and alternative path",
        "Works on iOS Safari 15+ and Chrome 90+",
    ],
    "ai": [
        "API timeout set to 30 seconds with graceful fallback",
        "API errors do not block user from completing task manually",
        "Token usage is tracked for cost monitoring",
        "Response is validated before use (malformed JSON handled)",
    ],
    "workflow": [
        "Workflow state persists across app restarts",
        "Incomplete workflow can be resumed later",
        "User can cancel workflow with confirmation",
        "Progress indicator shows current step and total steps",
    ],
    "integration": [
        "External API failures are handled with retry and fallback",
        "API keys are stored securely (not in client code)",
        "Rate limits are respected with backoff strategy",
        "Integration can be disabled without breaking core app",
    ],
    "export": [
        "Export includes all user data for the selected scope",
        "Large exports (>1000 items) show progress indicator",
        "Export file is downloadable on mobile and desktop",
        "Export format is documented for user understanding",
    ],
    "hardware": [
        "Feature degrades gracefully when hardware unavailable",
        "Hardware permissions requested with clear purpose explanation",
        "Battery impact is minimized for background operations",
    ],
    "admin": [
        "Admin actions require confirmation for destructive operations",
        "Changes are logged with actor and timestamp",
        "Settings persist across sessions",
    ],
}

# Security criteria for specific patterns
SECURITY_CRITERIA = {
    "auth": [
        "Passwords are never logged or exposed in error messages",
        "Session tokens expire after 24 hours of inactivity",
        "Failed login attempts are rate-limited (5 per minute)",
        "Password reset tokens expire after 1 hour",
    ],
    "api": [
        "All endpoints require authentication except public routes",
        "User can only access their own data (ownership verified)",
        "Rate limiting applied: 100 requests/minute per user",
        "Input is sanitized to prevent injection attacks",
    ],
    "payment": [
        "No payment card data stored locally or in database",
        "Payment webhooks verify Stripe signature",
        "Subscription status checked server-side, not client-side",
    ],
    "export": [
        "Exports are scoped to authenticated user's data only",
        "Sensitive data (passwords, tokens) excluded from exports",
    ],
}

# Replacements for vague language
VAGUE_REPLACEMENTS = {
    "displays correctly": "displays all content without truncation or overlap",
    "works correctly": "completes successfully and returns expected result",
    "handles gracefully": "shows user-friendly error message with recovery option",
    "appropriate feedback": "shows toast notification for 3 seconds with action",
    "works as expected": "returns correct data matching input parameters",
    "responds quickly": "responds within 200ms for cached data, 2s for network",
    "user-friendly": "uses plain language, no technical jargon or error codes",
    "intuitive": "requires no explanation; follows platform conventions",
    "seamless": "completes without page reload or jarring transitions",
    "robust": "handles edge cases without crashing or losing data",
}

# Edge case criteria to add based on keywords
EDGE_CASE_CRITERIA = {
    "delete": [
        "Deletion of non-existent resource returns 404",
        "Deletion is prevented if resource has dependent children (or cascades with warning)",
    ],
    "create": [
        "Duplicate creation returns 409 Conflict with existing resource reference",
        "Creation with missing required fields returns 400 with field list",
    ],
    "update": [
        "Update of non-existent resource returns 404",
        "Partial update only modifies specified fields",
        "Update with invalid field values returns 400 with validation details",
    ],
    "list": [
        "Empty list returns 200 with empty array, not 404",
        "List supports pagination for large result sets (>50 items)",
    ],
    "search": [
        "Empty search query returns recent/popular items, not error",
        "Special characters in search are escaped properly",
        "No results state provides helpful next action",
    ],
    "upload": [
        "Upload of unsupported file type returns 400 with allowed types",
        "Upload size limit enforced with clear error message",
        "Interrupted upload can be retried without duplicate",
    ],
    "sync": [
        "Sync conflict shows both versions for user resolution",
        "Sync failure preserves local changes for retry",
        "Partial sync failure reports which items failed",
    ],
}


def enhance_criteria(item: dict) -> dict:
    """Enhance acceptance criteria for a single backlog item."""
    criteria = item.get("acceptanceCriteria", [])
    category = item.get("category", "")
    description = item.get("description", "").lower()
    item_id = item.get("id", "")

    # Track what we've added to avoid duplicates
    criteria_lower = [c.lower() for c in criteria]

    def add_if_new(criterion: str):
        if criterion.lower() not in criteria_lower:
            criteria.append(criterion)
            criteria_lower.append(criterion.lower())

    # 1. Add universal criteria for category (select most relevant, not all)
    if category in UNIVERSAL_CRITERIA:
        universal = UNIVERSAL_CRITERIA[category]
        # Add first 2-3 most relevant universal criteria
        for criterion in universal[:3]:
            # Skip if similar criterion already exists
            if not any(criterion.lower()[:30] in existing for existing in criteria_lower):
                add_if_new(criterion)

    # 2. Add security criteria based on description/category
    if any(word in description for word in ["auth", "login", "sign", "password", "session"]):
        for criterion in SECURITY_CRITERIA.get("auth", [])[:2]:
            add_if_new(criterion)

    if "api" in category or "route" in description or "endpoint" in description:
        for criterion in SECURITY_CRITERIA.get("api", [])[:2]:
            add_if_new(criterion)

    if "payment" in description or "stripe" in description or "pay" in item_id.lower():
        for criterion in SECURITY_CRITERIA.get("payment", []):
            add_if_new(criterion)

    # 3. Add edge case criteria based on operation type
    for keyword, edge_criteria in EDGE_CASE_CRITERIA.items():
        if keyword in description:
            for criterion in edge_criteria[:2]:  # Add up to 2 edge cases
                add_if_new(criterion)

    # 4. Replace vague language in existing criteria
    updated_criteria = []
    for criterion in criteria:
        updated = criterion
        for vague, specific in VAGUE_REPLACEMENTS.items():
            if vague in criterion.lower():
                # Only replace if it makes the criterion more specific
                updated = criterion.replace(vague, specific)
                updated = updated.replace(vague.title(), specific)
        updated_criteria.append(updated)

    # 5. Add error handling criterion if none exists
    error_words = ["error", "fail", "invalid", "missing", "denied", "timeout"]
    has_error_handling = any(any(word in c.lower() for word in error_words) for c in updated_criteria)
    if not has_error_handling and category in ["data", "api", "integration", "capture"]:
        add_if_new("Error conditions return appropriate status code with actionable message")

    # 6. Add negative test if only happy paths exist
    negative_words = ["cannot", "must not", "prevents", "rejects", "denies", "fails", "invalid"]
    has_negative = any(any(word in c.lower() for word in negative_words) for c in updated_criteria)
    if not has_negative:
        if "auth" in description or "permission" in description:
            add_if_new("Unauthenticated requests return 401 Unauthorized")
        elif category == "data" and "crud" in description.lower():
            add_if_new("Access to other users' data returns 404 (not 403, to prevent enumeration)")

    item["acceptanceCriteria"] = updated_criteria
    return item


def process_backlog(input_path: str, output_path: str):
    """Process entire backlog file."""
    with open(input_path, 'r') as f:
        data = json.load(f)

    # Enhance each item
    enhanced_count = 0
    for item in data.get("backlog", []):
        original_count = len(item.get("acceptanceCriteria", []))
        item = enhance_criteria(item)
        new_count = len(item.get("acceptanceCriteria", []))
        if new_count > original_count:
            enhanced_count += 1

    # Update meta
    data["meta"]["version"] = "1.3"
    data["meta"]["acceptanceCriteriaEnhanced"] = True
    data["meta"]["enhancedAt"] = "2026-01-07"

    # Write output
    with open(output_path, 'w') as f:
        json.dump(data, f, indent=2)

    print(f"Enhanced {enhanced_count} items")
    print(f"Output written to {output_path}")


if __name__ == "__main__":
    script_dir = Path(__file__).parent
    project_root = script_dir.parent
    input_file = project_root / "plan" / "backlog.json"
    output_file = project_root / "plan" / "backlog.json"

    process_backlog(str(input_file), str(output_file))
