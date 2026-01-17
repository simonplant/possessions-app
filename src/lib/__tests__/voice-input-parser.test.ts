import { parseVoiceInput, findMatchingLocation } from '../voice-input-parser';

describe('voice-input-parser', () => {
  describe('parseVoiceInput', () => {
    describe('standard patterns', () => {
      it('should parse "Add [item] to [location]" pattern', () => {
        const result = parseVoiceInput('Add toaster to kitchen');

        expect(result.itemName).toBe('toaster');
        expect(result.locationName).toBe('Kitchen');
        expect(result.hasLocation).toBe(true);
        expect(result.confidence).toBeGreaterThanOrEqual(0.95);
        expect(result.originalTranscript).toBe('Add toaster to kitchen');
      });

      it('should parse "Put [item] in [location]" pattern', () => {
        const result = parseVoiceInput('Put the red blanket in the bedroom');

        expect(result.itemName).toBe('red blanket');
        expect(result.locationName).toBe('Bedroom');
        expect(result.hasLocation).toBe(true);
        expect(result.confidence).toBeGreaterThanOrEqual(0.95);
      });

      it('should parse "Add [item] in [location]" pattern', () => {
        const result = parseVoiceInput('Add coffee maker in pantry');

        expect(result.itemName).toBe('coffee maker');
        expect(result.locationName).toBe('Pantry');
        expect(result.hasLocation).toBe(true);
        expect(result.confidence).toBeGreaterThanOrEqual(0.9);
      });

      it('should parse "[item] to [location]" without verb', () => {
        const result = parseVoiceInput('laptop to office');

        expect(result.itemName).toBe('laptop');
        expect(result.locationName).toBe('Office');
        expect(result.hasLocation).toBe(true);
        expect(result.confidence).toBeGreaterThanOrEqual(0.8);
      });

      it('should parse "[item] in [location]" without verb', () => {
        const result = parseVoiceInput('books in living room');

        expect(result.itemName).toBe('books');
        expect(result.locationName).toBe('Living Room');
        expect(result.hasLocation).toBe(true);
      });
    });

    describe('item only patterns', () => {
      it('should parse "Add [item]" without location', () => {
        const result = parseVoiceInput('Add microwave');

        expect(result.itemName).toBe('microwave');
        expect(result.locationName).toBeNull();
        expect(result.hasLocation).toBe(false);
        expect(result.confidence).toBeGreaterThanOrEqual(0.7);
      });

      it('should parse "Put [item]" without location', () => {
        const result = parseVoiceInput('Put vacuum cleaner');

        expect(result.itemName).toBe('vacuum cleaner');
        expect(result.locationName).toBeNull();
        expect(result.hasLocation).toBe(false);
      });

      it('should parse plain item name', () => {
        const result = parseVoiceInput('coffee maker');

        expect(result.itemName).toBe('coffee maker');
        expect(result.locationName).toBeNull();
        expect(result.hasLocation).toBe(false);
        expect(result.confidence).toBe(0.5);
      });
    });

    describe('article removal', () => {
      it('should remove "a" from item name', () => {
        const result = parseVoiceInput('Add a toaster to kitchen');

        expect(result.itemName).toBe('toaster');
      });

      it('should remove "an" from item name', () => {
        const result = parseVoiceInput('Add an umbrella to hallway');

        expect(result.itemName).toBe('umbrella');
      });

      it('should remove "the" from item name', () => {
        const result = parseVoiceInput('Put the blender in kitchen');

        expect(result.itemName).toBe('blender');
      });

      it('should remove "my" from item name', () => {
        const result = parseVoiceInput('Add my laptop to office');

        expect(result.itemName).toBe('laptop');
      });

      it('should remove "the" from location', () => {
        const result = parseVoiceInput('Add toaster to the kitchen');

        expect(result.locationName).toBe('Kitchen');
      });
    });

    describe('multi-word items and locations', () => {
      it('should handle multi-word item names', () => {
        const result = parseVoiceInput('Add electric stand mixer to kitchen');

        expect(result.itemName).toBe('electric stand mixer');
        expect(result.locationName).toBe('Kitchen');
      });

      it('should handle multi-word location names', () => {
        const result = parseVoiceInput('Add lamp to living room');

        expect(result.locationName).toBe('Living Room');
      });

      it('should handle both multi-word', () => {
        const result = parseVoiceInput('Put the winter jacket in the front closet');

        expect(result.itemName).toBe('winter jacket');
        expect(result.locationName).toBe('Front Closet');
      });
    });

    describe('edge cases', () => {
      it('should handle empty input', () => {
        const result = parseVoiceInput('');

        expect(result.itemName).toBe('');
        expect(result.locationName).toBeNull();
        expect(result.confidence).toBe(0);
        expect(result.hasLocation).toBe(false);
      });

      it('should handle whitespace only input', () => {
        const result = parseVoiceInput('   ');

        expect(result.itemName).toBe('');
        expect(result.confidence).toBe(0);
      });

      it('should trim extra whitespace', () => {
        const result = parseVoiceInput('  Add   toaster   to   kitchen  ');

        expect(result.itemName).toBe('toaster');
        expect(result.locationName).toBe('Kitchen');
      });

      it('should remove trailing punctuation', () => {
        const result = parseVoiceInput('Add toaster to kitchen.');

        expect(result.itemName).toBe('toaster');
        expect(result.locationName).toBe('Kitchen');
      });

      it('should be case insensitive', () => {
        const result = parseVoiceInput('ADD TOASTER TO KITCHEN');

        expect(result.itemName).toBe('TOASTER');
        expect(result.locationName).toBe('Kitchen');
      });
    });

    describe('confidence boosting', () => {
      it('should boost confidence for known location words', () => {
        const kitchenResult = parseVoiceInput('Add item to kitchen');
        const unknownResult = parseVoiceInput('Add item to random place');

        expect(kitchenResult.confidence).toBeGreaterThan(unknownResult.confidence);
      });
    });
  });

  describe('findMatchingLocation', () => {
    const locations = [
      { id: '1', name: 'Kitchen' },
      { id: '2', name: 'Master Bedroom' },
      { id: '3', name: 'Living Room' },
      { id: '4', name: 'Home Office' },
      { id: '5', name: 'Garage' },
    ];

    it('should find exact match (case-insensitive)', () => {
      const result = findMatchingLocation('kitchen', locations);

      expect(result).toEqual({ id: '1', name: 'Kitchen' });
    });

    it('should find exact match with different casing', () => {
      const result = findMatchingLocation('KITCHEN', locations);

      expect(result).toEqual({ id: '1', name: 'Kitchen' });
    });

    it('should find partial match when location contains search', () => {
      const result = findMatchingLocation('bedroom', locations);

      expect(result).toEqual({ id: '2', name: 'Master Bedroom' });
    });

    it('should find partial match when search contains location', () => {
      const result = findMatchingLocation('the living room area', locations);

      expect(result).toEqual({ id: '3', name: 'Living Room' });
    });

    it('should find word overlap match', () => {
      const result = findMatchingLocation('office', locations);

      expect(result).toEqual({ id: '4', name: 'Home Office' });
    });

    it('should return null when no match found', () => {
      const result = findMatchingLocation('bathroom', locations);

      expect(result).toBeNull();
    });

    it('should return null for empty search', () => {
      const result = findMatchingLocation('', locations);

      expect(result).toBeNull();
    });

    it('should return null for null search', () => {
      const result = findMatchingLocation(null, locations);

      expect(result).toBeNull();
    });

    it('should return null for empty locations array', () => {
      const result = findMatchingLocation('kitchen', []);

      expect(result).toBeNull();
    });

    it('should handle multi-word searches', () => {
      const result = findMatchingLocation('living room', locations);

      expect(result).toEqual({ id: '3', name: 'Living Room' });
    });
  });

  describe('integration scenarios', () => {
    const locations = [
      { id: '1', name: 'Kitchen' },
      { id: '2', name: 'Master Bedroom' },
      { id: '3', name: 'Living Room' },
    ];

    it('should parse and match "Add toaster to kitchen"', () => {
      const parsed = parseVoiceInput('Add toaster to kitchen');
      const matched = findMatchingLocation(parsed.locationName, locations);

      expect(parsed.itemName).toBe('toaster');
      expect(matched).toEqual({ id: '1', name: 'Kitchen' });
    });

    it('should parse and match "Put blanket in the bedroom"', () => {
      const parsed = parseVoiceInput('Put blanket in the bedroom');
      const matched = findMatchingLocation(parsed.locationName, locations);

      expect(parsed.itemName).toBe('blanket');
      expect(matched).toEqual({ id: '2', name: 'Master Bedroom' });
    });

    it('should parse and not match unknown location', () => {
      const parsed = parseVoiceInput('Add book to library');
      const matched = findMatchingLocation(parsed.locationName, locations);

      expect(parsed.itemName).toBe('book');
      expect(parsed.locationName).toBe('Library');
      expect(matched).toBeNull();
    });
  });
});
