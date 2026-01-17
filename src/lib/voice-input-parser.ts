/**
 * Voice Input Parser
 *
 * Parses spoken descriptions into structured item data.
 * Supports patterns like:
 * - "Add [item] to [location]"
 * - "Put [item] in [location]"
 * - "[item] in [location]"
 * - "[item] to [location]"
 * - "[item]" (location optional)
 */

/**
 * Parsed result from voice input
 */
export interface ParsedVoiceInput {
  /** The item name/description */
  itemName: string;
  /** The location name (if detected) */
  locationName: string | null;
  /** The original transcript */
  originalTranscript: string;
  /** Confidence in the parse (0-1) */
  confidence: number;
  /** Whether a location was explicitly mentioned */
  hasLocation: boolean;
}

/**
 * Parse patterns for extracting item and location
 */
const PARSE_PATTERNS: Array<{
  pattern: RegExp;
  itemGroup: number;
  locationGroup: number | null;
  confidence: number;
}> = [
  // "Add [item] to [location]" - highest confidence
  {
    pattern: /^add\s+(.+?)\s+to\s+(?:the\s+)?(.+)$/i,
    itemGroup: 1,
    locationGroup: 2,
    confidence: 0.95,
  },
  // "Put [item] in [location]"
  {
    pattern: /^put\s+(.+?)\s+in\s+(?:the\s+)?(.+)$/i,
    itemGroup: 1,
    locationGroup: 2,
    confidence: 0.95,
  },
  // "Add [item] in [location]"
  {
    pattern: /^add\s+(.+?)\s+in\s+(?:the\s+)?(.+)$/i,
    itemGroup: 1,
    locationGroup: 2,
    confidence: 0.9,
  },
  // "[item] to [location]" - no verb prefix
  {
    pattern: /^(.+?)\s+to\s+(?:the\s+)?(.+)$/i,
    itemGroup: 1,
    locationGroup: 2,
    confidence: 0.8,
  },
  // "[item] in [location]" - no verb prefix
  {
    pattern: /^(.+?)\s+in\s+(?:the\s+)?(.+)$/i,
    itemGroup: 1,
    locationGroup: 2,
    confidence: 0.75,
  },
  // "Add [item]" - no location
  {
    pattern: /^add\s+(.+)$/i,
    itemGroup: 1,
    locationGroup: null,
    confidence: 0.7,
  },
  // "Put [item]" - no location
  {
    pattern: /^put\s+(.+)$/i,
    itemGroup: 1,
    locationGroup: null,
    confidence: 0.7,
  },
];

/**
 * Common location words that should be preserved
 */
const LOCATION_WORDS = new Set([
  'kitchen',
  'bedroom',
  'bathroom',
  'living room',
  'livingroom',
  'garage',
  'basement',
  'attic',
  'office',
  'closet',
  'pantry',
  'laundry',
  'dining room',
  'diningroom',
  'hallway',
  'entryway',
  'mudroom',
  'storage',
  'shed',
  'porch',
  'balcony',
  'deck',
  'patio',
  'yard',
  'garden',
  'nursery',
  'study',
  'den',
  'library',
  'gym',
  'workshop',
  'utility room',
  'guest room',
  'master bedroom',
  'kids room',
  'playroom',
]);

/**
 * Words to remove from the beginning of item names
 */
const ITEM_PREFIX_WORDS = ['a', 'an', 'the', 'my', 'our', 'some'];

/**
 * Clean up extracted text by trimming and normalizing
 */
function cleanText(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ') // Normalize whitespace
    .replace(/[.!?]+$/, ''); // Remove trailing punctuation
}

/**
 * Clean item name by removing common prefix words
 */
function cleanItemName(itemName: string): string {
  let cleaned = cleanText(itemName);

  // Remove prefix words like "a", "the", etc.
  for (const prefix of ITEM_PREFIX_WORDS) {
    const regex = new RegExp(`^${prefix}\\s+`, 'i');
    cleaned = cleaned.replace(regex, '');
  }

  return cleaned;
}

/**
 * Normalize location name for matching
 */
function normalizeLocationName(location: string): string {
  return cleanText(location)
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Capitalize the first letter of each word
 */
function titleCase(text: string): string {
  return text
    .toLowerCase()
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Parse a voice transcript into structured item data
 *
 * @param transcript - The spoken text to parse
 * @returns Parsed voice input with item name and optional location
 *
 * @example
 * ```ts
 * const result = parseVoiceInput('Add toaster to kitchen');
 * // { itemName: 'toaster', locationName: 'Kitchen', confidence: 0.95, ... }
 *
 * const result2 = parseVoiceInput('Put my red blanket in the bedroom');
 * // { itemName: 'red blanket', locationName: 'Bedroom', confidence: 0.95, ... }
 *
 * const result3 = parseVoiceInput('coffee maker');
 * // { itemName: 'coffee maker', locationName: null, confidence: 0.5, ... }
 * ```
 */
export function parseVoiceInput(transcript: string): ParsedVoiceInput {
  const cleanedTranscript = cleanText(transcript);

  if (!cleanedTranscript) {
    return {
      itemName: '',
      locationName: null,
      originalTranscript: transcript,
      confidence: 0,
      hasLocation: false,
    };
  }

  // Try each pattern in order
  for (const { pattern, itemGroup, locationGroup, confidence } of PARSE_PATTERNS) {
    const match = cleanedTranscript.match(pattern);

    if (match) {
      const rawItemName = match[itemGroup];
      const rawLocationName = locationGroup !== null ? match[locationGroup] : null;

      const itemName = cleanItemName(rawItemName);
      let locationName: string | null = null;

      if (rawLocationName) {
        const normalizedLocation = normalizeLocationName(rawLocationName);

        // Check if it's a known location word for better confidence
        const isKnownLocation = LOCATION_WORDS.has(normalizedLocation);

        // Title case the location name
        locationName = titleCase(rawLocationName);

        // Slightly boost confidence for known locations
        const adjustedConfidence = isKnownLocation
          ? Math.min(confidence + 0.05, 1)
          : confidence;

        return {
          itemName,
          locationName,
          originalTranscript: transcript,
          confidence: adjustedConfidence,
          hasLocation: true,
        };
      }

      return {
        itemName,
        locationName,
        originalTranscript: transcript,
        confidence,
        hasLocation: false,
      };
    }
  }

  // No pattern matched - treat entire input as item name
  return {
    itemName: cleanItemName(cleanedTranscript),
    locationName: null,
    originalTranscript: transcript,
    confidence: 0.5,
    hasLocation: false,
  };
}

/**
 * Suggest the best matching location from a list based on the parsed location name
 *
 * @param parsedLocation - The location name from parseVoiceInput
 * @param availableLocations - List of available locations to match against
 * @returns The best matching location or null if no good match
 *
 * @example
 * ```ts
 * const locations = [
 *   { id: '1', name: 'Kitchen' },
 *   { id: '2', name: 'Master Bedroom' },
 * ];
 * const match = findMatchingLocation('kitchen', locations);
 * // { id: '1', name: 'Kitchen' }
 * ```
 */
export function findMatchingLocation<T extends { name: string }>(
  parsedLocation: string | null,
  availableLocations: T[]
): T | null {
  if (!parsedLocation || availableLocations.length === 0) {
    return null;
  }

  const normalizedParsed = normalizeLocationName(parsedLocation);

  // First, try exact match (case-insensitive)
  const exactMatch = availableLocations.find(
    (loc) => normalizeLocationName(loc.name) === normalizedParsed
  );
  if (exactMatch) return exactMatch;

  // Then, try contains match
  const containsMatch = availableLocations.find(
    (loc) =>
      normalizeLocationName(loc.name).includes(normalizedParsed) ||
      normalizedParsed.includes(normalizeLocationName(loc.name))
  );
  if (containsMatch) return containsMatch;

  // Finally, try word overlap match
  const parsedWords = new Set(normalizedParsed.split(' '));
  let bestMatch: T | null = null;
  let bestScore = 0;

  for (const location of availableLocations) {
    const locationWords = normalizeLocationName(location.name).split(' ');
    const matchingWords = locationWords.filter((word) => parsedWords.has(word));
    const score = matchingWords.length / Math.max(locationWords.length, parsedWords.size);

    if (score > bestScore && score >= 0.5) {
      bestScore = score;
      bestMatch = location;
    }
  }

  return bestMatch;
}
