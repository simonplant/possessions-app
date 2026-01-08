#!/usr/bin/env python3
"""
Enhance backlog.json acceptance criteria with consistent testing requirements.
Run from project root: python3 scripts/enhance-test-criteria.py
"""

import json
import sys

# Testing criteria templates by category
TESTING_CRITERIA = {
    "foundation": [
        "Unit test coverage meets minimum 80% for new code",
        "All code passes TypeScript strict mode without errors",
    ],
    "ui": [
        "Component renders without errors in unit tests",
        "All interactive elements have minimum 44px touch targets",
        "Screen renders correctly on viewports 320px-1920px",
        "Accessibility: ARIA labels present on interactive elements",
        "All code passes TypeScript strict mode without errors",
    ],
    "data": [
        "Unit test coverage meets minimum 80% for new code",
        "Service methods have corresponding unit tests",
        "All code passes TypeScript strict mode without errors",
        "Invalid input returns appropriate error response",
    ],
    "workflow": [
        "Unit test coverage meets minimum 80% for new code",
        "Workflow state transitions tested with unit tests",
        "All code passes TypeScript strict mode without errors",
        "Edge cases (empty data, invalid state) handled gracefully",
    ],
    "capture": [
        "Unit test coverage meets minimum 80% for new code",
        "Capture flow tested end-to-end with mock data",
        "All code passes TypeScript strict mode without errors",
        "Error states (camera denied, upload failed) handled with user feedback",
    ],
    "ai": [
        "Unit test coverage meets minimum 80% for new code",
        "AI service calls mocked in unit tests",
        "All code passes TypeScript strict mode without errors",
        "Graceful degradation when AI service unavailable",
    ],
    "hardware": [
        "Unit test coverage meets minimum 80% for new code",
        "Hardware APIs mocked in unit tests",
        "All code passes TypeScript strict mode without errors",
        "Fallback behavior when hardware unavailable",
    ],
    "integration": [
        "Unit test coverage meets minimum 80% for new code",
        "External API calls mocked in unit tests",
        "All code passes TypeScript strict mode without errors",
        "Error handling for API failures with user-friendly messages",
    ],
    "export": [
        "Unit test coverage meets minimum 80% for new code",
        "Export format validated against schema in tests",
        "All code passes TypeScript strict mode without errors",
        "Large dataset export tested (1000+ items)",
    ],
    "admin": [
        "Unit test coverage meets minimum 80% for new code",
        "Permission checks verified in unit tests",
        "All code passes TypeScript strict mode without errors",
        "Unauthorized access returns 403 with appropriate message",
    ],
}

# Common criteria that should be on ALL items
COMMON_CRITERIA = [
    "All code passes TypeScript strict mode without errors",
]


def has_test_criteria(criteria_list):
    """Check if item already has testing criteria."""
    keywords = ["unit test", "80%", "typescript strict", "test coverage"]
    text = " ".join(criteria_list).lower()
    return any(kw in text for kw in keywords)


def enhance_criteria(item):
    """Add testing criteria to an item based on its category."""
    category = item.get("category", "foundation")
    existing = item.get("acceptanceCriteria", [])

    if has_test_criteria(existing):
        return existing, False  # Already has tests

    # Get category-specific criteria
    new_criteria = TESTING_CRITERIA.get(category, TESTING_CRITERIA["foundation"])

    # Add criteria that don't already exist
    existing_lower = [c.lower() for c in existing]
    added = []
    for criterion in new_criteria:
        if criterion.lower() not in existing_lower:
            # Check for similar criteria
            is_duplicate = any(
                criterion.lower()[:30] in e for e in existing_lower
            )
            if not is_duplicate:
                added.append(criterion)

    return existing + added, len(added) > 0


def main():
    input_file = "plan/backlog.json"

    with open(input_file, "r") as f:
        data = json.load(f)

    items = data["backlog"]
    enhanced_count = 0

    print(f"Processing {len(items)} backlog items...\n")

    for item in items:
        new_criteria, was_enhanced = enhance_criteria(item)
        if was_enhanced:
            item["acceptanceCriteria"] = new_criteria
            enhanced_count += 1
            print(f"  Enhanced: {item['id']} ({item['category']})")

    print(f"\nEnhanced {enhanced_count} items with testing criteria.")

    # Update metadata
    data["meta"]["testCriteriaEnhanced"] = True
    data["meta"]["testCriteriaEnhancedAt"] = "2026-01-08"

    # Write back
    with open(input_file, "w") as f:
        json.dump(data, f, indent=2)

    print(f"Saved to {input_file}")


if __name__ == "__main__":
    main()
