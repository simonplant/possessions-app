import type { Database } from '@/db/client';
import {
  inventoryTemplates,
  InventoryCohort,
  TemplateItem,
  COHORT_DISPLAY_NAMES,
  COHORT_DESCRIPTIONS,
} from '@/db/schema';
import { eq, sql } from 'drizzle-orm';

/**
 * TMPL-001: Inventory Template Service
 * Manages curated inventory templates for life stage cohorts
 */

/**
 * Built-in template data for all 5 cohorts
 * Based on cohortSpec from sprint configuration
 */
export const COHORT_TEMPLATE_DATA: Record<InventoryCohort, TemplateItem[]> = {
  collegeStudent: [
    // Electronics (6 items)
    { name: 'Laptop', category: 'Electronics', suggestedValueLow: 600, suggestedValueHigh: 2000, priority: 'essential' },
    { name: 'Phone', category: 'Electronics', suggestedValueLow: 400, suggestedValueHigh: 1200, priority: 'essential' },
    { name: 'Headphones', category: 'Electronics', suggestedValueLow: 50, suggestedValueHigh: 400, priority: 'recommended' },
    { name: 'Tablet', category: 'Electronics', suggestedValueLow: 300, suggestedValueHigh: 1000, priority: 'optional' },
    { name: 'Chargers & Cables', category: 'Electronics', suggestedValueLow: 30, suggestedValueHigh: 100, priority: 'essential' },
    { name: 'Power Strip', category: 'Electronics', suggestedValueLow: 15, suggestedValueHigh: 40, priority: 'essential' },
    // Bedroom (3 items)
    { name: 'Bedding Set', category: 'Bedroom', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'essential' },
    { name: 'Desk Lamp', category: 'Bedroom', suggestedValueLow: 20, suggestedValueHigh: 80, priority: 'recommended' },
    { name: 'Fan', category: 'Bedroom', suggestedValueLow: 25, suggestedValueHigh: 100, priority: 'optional' },
    // Kitchen (4 items)
    { name: 'Mini Fridge', category: 'Kitchen', suggestedValueLow: 100, suggestedValueHigh: 250, priority: 'recommended' },
    { name: 'Microwave', category: 'Kitchen', suggestedValueLow: 60, suggestedValueHigh: 150, priority: 'recommended' },
    { name: 'Coffee Maker', category: 'Kitchen', suggestedValueLow: 25, suggestedValueHigh: 100, priority: 'optional' },
    { name: 'Dishes & Utensils Set', category: 'Kitchen', suggestedValueLow: 30, suggestedValueHigh: 80, priority: 'essential' },
    // Clothing (3 items)
    { name: 'Winter Coat', category: 'Clothing', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'essential' },
    { name: 'Formal Outfit', category: 'Clothing', suggestedValueLow: 150, suggestedValueHigh: 500, priority: 'recommended' },
    { name: 'Backpack', category: 'Clothing', suggestedValueLow: 40, suggestedValueHigh: 150, priority: 'essential' },
    // Study (3 items)
    { name: 'Textbooks', category: 'Study', suggestedValueLow: 200, suggestedValueHigh: 800, priority: 'essential' },
    { name: 'Desk Organizer', category: 'Study', suggestedValueLow: 15, suggestedValueHigh: 50, priority: 'optional' },
    { name: 'Printer', category: 'Study', suggestedValueLow: 80, suggestedValueHigh: 200, priority: 'optional' },
    // Other (6 items)
    { name: 'Bike', category: 'Other', suggestedValueLow: 200, suggestedValueHigh: 800, priority: 'optional' },
    { name: 'Musical Instrument', category: 'Other', suggestedValueLow: 100, suggestedValueHigh: 2000, priority: 'optional' },
    { name: 'Gaming Console', category: 'Other', suggestedValueLow: 300, suggestedValueHigh: 600, priority: 'optional' },
    { name: 'Desk Chair', category: 'Other', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'recommended' },
    { name: 'Alarm Clock', category: 'Other', suggestedValueLow: 15, suggestedValueHigh: 50, priority: 'recommended' },
    { name: 'Storage Bins', category: 'Other', suggestedValueLow: 20, suggestedValueHigh: 60, priority: 'recommended' },
  ],
  firstApartment: [
    // Living Room (5 items)
    { name: 'Couch', category: 'Living Room', suggestedValueLow: 400, suggestedValueHigh: 1500, priority: 'essential' },
    { name: 'TV', category: 'Living Room', suggestedValueLow: 300, suggestedValueHigh: 1200, priority: 'recommended' },
    { name: 'Coffee Table', category: 'Living Room', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'recommended' },
    { name: 'Bookshelf', category: 'Living Room', suggestedValueLow: 80, suggestedValueHigh: 300, priority: 'optional' },
    { name: 'Floor Lamp', category: 'Living Room', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'recommended' },
    // Bedroom (5 items)
    { name: 'Bed Frame', category: 'Bedroom', suggestedValueLow: 200, suggestedValueHigh: 800, priority: 'essential' },
    { name: 'Mattress', category: 'Bedroom', suggestedValueLow: 300, suggestedValueHigh: 1500, priority: 'essential' },
    { name: 'Dresser', category: 'Bedroom', suggestedValueLow: 150, suggestedValueHigh: 600, priority: 'essential' },
    { name: 'Nightstand', category: 'Bedroom', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'recommended' },
    { name: 'Bedding Set', category: 'Bedroom', suggestedValueLow: 75, suggestedValueHigh: 300, priority: 'essential' },
    // Kitchen (8 items)
    { name: 'Pots & Pans Set', category: 'Kitchen', suggestedValueLow: 80, suggestedValueHigh: 300, priority: 'essential' },
    { name: 'Knife Set', category: 'Kitchen', suggestedValueLow: 50, suggestedValueHigh: 250, priority: 'essential' },
    { name: 'Toaster', category: 'Kitchen', suggestedValueLow: 25, suggestedValueHigh: 80, priority: 'recommended' },
    { name: 'Blender', category: 'Kitchen', suggestedValueLow: 40, suggestedValueHigh: 150, priority: 'optional' },
    { name: 'Dish Set', category: 'Kitchen', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'essential' },
    { name: 'Microwave', category: 'Kitchen', suggestedValueLow: 60, suggestedValueHigh: 150, priority: 'essential' },
    { name: 'Coffee Maker', category: 'Kitchen', suggestedValueLow: 25, suggestedValueHigh: 150, priority: 'recommended' },
    { name: 'Utensil Set', category: 'Kitchen', suggestedValueLow: 30, suggestedValueHigh: 100, priority: 'essential' },
    // Bathroom (3 items)
    { name: 'Towel Set', category: 'Bathroom', suggestedValueLow: 30, suggestedValueHigh: 100, priority: 'essential' },
    { name: 'Shower Curtain', category: 'Bathroom', suggestedValueLow: 15, suggestedValueHigh: 50, priority: 'essential' },
    { name: 'Bath Mat', category: 'Bathroom', suggestedValueLow: 15, suggestedValueHigh: 50, priority: 'recommended' },
    // Office (4 items)
    { name: 'Desk', category: 'Office', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'recommended' },
    { name: 'Office Chair', category: 'Office', suggestedValueLow: 100, suggestedValueHigh: 500, priority: 'recommended' },
    { name: 'Monitor', category: 'Office', suggestedValueLow: 150, suggestedValueHigh: 500, priority: 'optional' },
    { name: 'Desk Lamp', category: 'Office', suggestedValueLow: 25, suggestedValueHigh: 100, priority: 'recommended' },
    // Other (10 items)
    { name: 'Vacuum', category: 'Other', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'essential' },
    { name: 'Iron', category: 'Other', suggestedValueLow: 25, suggestedValueHigh: 80, priority: 'recommended' },
    { name: 'Tool Kit', category: 'Other', suggestedValueLow: 40, suggestedValueHigh: 150, priority: 'essential' },
    { name: 'Trash Cans', category: 'Other', suggestedValueLow: 20, suggestedValueHigh: 60, priority: 'essential' },
    { name: 'Hangers', category: 'Other', suggestedValueLow: 15, suggestedValueHigh: 40, priority: 'essential' },
    { name: 'Laundry Basket', category: 'Other', suggestedValueLow: 15, suggestedValueHigh: 40, priority: 'essential' },
    { name: 'First Aid Kit', category: 'Other', suggestedValueLow: 20, suggestedValueHigh: 50, priority: 'essential' },
    { name: 'Laptop', category: 'Other', suggestedValueLow: 600, suggestedValueHigh: 2000, priority: 'essential' },
    { name: 'Phone', category: 'Other', suggestedValueLow: 400, suggestedValueHigh: 1200, priority: 'essential' },
    { name: 'WiFi Router', category: 'Other', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'essential' },
  ],
  movingInTogether: [
    // Kitchen (8 items)
    { name: 'Dining Table', category: 'Kitchen', suggestedValueLow: 300, suggestedValueHigh: 1000, priority: 'essential' },
    { name: 'Dining Chairs (set)', category: 'Kitchen', suggestedValueLow: 200, suggestedValueHigh: 800, priority: 'essential' },
    { name: 'Full Cookware Set', category: 'Kitchen', suggestedValueLow: 150, suggestedValueHigh: 500, priority: 'essential' },
    { name: 'Nice Dish Set', category: 'Kitchen', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'recommended' },
    { name: 'Stand Mixer', category: 'Kitchen', suggestedValueLow: 200, suggestedValueHigh: 500, priority: 'optional' },
    { name: 'Instant Pot', category: 'Kitchen', suggestedValueLow: 80, suggestedValueHigh: 200, priority: 'recommended' },
    { name: 'Nice Knife Set', category: 'Kitchen', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'recommended' },
    { name: 'Wine Glasses Set', category: 'Kitchen', suggestedValueLow: 40, suggestedValueHigh: 150, priority: 'optional' },
    // Living Room (8 items)
    { name: 'Sectional Sofa', category: 'Living Room', suggestedValueLow: 800, suggestedValueHigh: 2500, priority: 'essential' },
    { name: 'Entertainment Center', category: 'Living Room', suggestedValueLow: 200, suggestedValueHigh: 800, priority: 'recommended' },
    { name: 'Area Rug', category: 'Living Room', suggestedValueLow: 100, suggestedValueHigh: 500, priority: 'recommended' },
    { name: 'Artwork/Decor', category: 'Living Room', suggestedValueLow: 50, suggestedValueHigh: 500, priority: 'optional' },
    { name: 'Side Table', category: 'Living Room', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'recommended' },
    { name: 'Throw Pillows', category: 'Living Room', suggestedValueLow: 40, suggestedValueHigh: 150, priority: 'optional' },
    { name: 'Curtains', category: 'Living Room', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'recommended' },
    { name: 'Plants', category: 'Living Room', suggestedValueLow: 30, suggestedValueHigh: 150, priority: 'optional' },
    // Bedroom (8 items)
    { name: 'Queen/King Bed', category: 'Bedroom', suggestedValueLow: 500, suggestedValueHigh: 2000, priority: 'essential' },
    { name: 'Matching Bedroom Set', category: 'Bedroom', suggestedValueLow: 500, suggestedValueHigh: 2000, priority: 'recommended' },
    { name: 'Quality Bedding', category: 'Bedroom', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'essential' },
    { name: 'His & Hers Nightstands', category: 'Bedroom', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'recommended' },
    { name: 'Full-Length Mirror', category: 'Bedroom', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'recommended' },
    { name: 'Blackout Curtains', category: 'Bedroom', suggestedValueLow: 40, suggestedValueHigh: 150, priority: 'recommended' },
    { name: 'Extra Dresser', category: 'Bedroom', suggestedValueLow: 150, suggestedValueHigh: 600, priority: 'recommended' },
    { name: 'Closet Organizers', category: 'Bedroom', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'recommended' },
    // Shared (16 items)
    { name: 'Shared TV', category: 'Shared', suggestedValueLow: 400, suggestedValueHigh: 1500, priority: 'recommended' },
    { name: 'Sound System', category: 'Shared', suggestedValueLow: 200, suggestedValueHigh: 800, priority: 'optional' },
    { name: 'Gaming Setup', category: 'Shared', suggestedValueLow: 500, suggestedValueHigh: 2000, priority: 'optional' },
    { name: 'Shared Laptop', category: 'Shared', suggestedValueLow: 600, suggestedValueHigh: 2000, priority: 'optional' },
    { name: 'His Phone', category: 'Shared', suggestedValueLow: 400, suggestedValueHigh: 1200, priority: 'essential' },
    { name: 'Her Phone', category: 'Shared', suggestedValueLow: 400, suggestedValueHigh: 1200, priority: 'essential' },
    { name: 'Vacuum Cleaner', category: 'Shared', suggestedValueLow: 150, suggestedValueHigh: 500, priority: 'essential' },
    { name: 'Washer', category: 'Shared', suggestedValueLow: 400, suggestedValueHigh: 1000, priority: 'essential' },
    { name: 'Dryer', category: 'Shared', suggestedValueLow: 400, suggestedValueHigh: 1000, priority: 'essential' },
    { name: 'Joint Bicycle', category: 'Shared', suggestedValueLow: 200, suggestedValueHigh: 1000, priority: 'optional' },
    { name: 'Guest Bedding', category: 'Shared', suggestedValueLow: 75, suggestedValueHigh: 250, priority: 'recommended' },
    { name: 'Pet Supplies', category: 'Shared', suggestedValueLow: 100, suggestedValueHigh: 500, priority: 'optional' },
    { name: 'Shared Desk', category: 'Shared', suggestedValueLow: 150, suggestedValueHigh: 500, priority: 'recommended' },
    { name: 'Shared Office Chair', category: 'Shared', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'recommended' },
    { name: 'Tool Set', category: 'Shared', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'essential' },
    { name: 'Emergency Kit', category: 'Shared', suggestedValueLow: 50, suggestedValueHigh: 150, priority: 'essential' },
  ],
  familyHome: [
    // Kids (10 items)
    { name: 'Crib', category: 'Kids', suggestedValueLow: 150, suggestedValueHigh: 600, priority: 'essential' },
    { name: 'Car Seat', category: 'Kids', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'essential' },
    { name: 'Stroller', category: 'Kids', suggestedValueLow: 150, suggestedValueHigh: 800, priority: 'essential' },
    { name: 'High Chair', category: 'Kids', suggestedValueLow: 80, suggestedValueHigh: 300, priority: 'essential' },
    { name: 'Toy Collection', category: 'Kids', suggestedValueLow: 200, suggestedValueHigh: 1000, priority: 'recommended' },
    { name: 'Kids Bikes', category: 'Kids', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'recommended' },
    { name: 'Bunk Beds', category: 'Kids', suggestedValueLow: 300, suggestedValueHigh: 1000, priority: 'optional' },
    { name: 'Kids Desk & Chair', category: 'Kids', suggestedValueLow: 80, suggestedValueHigh: 300, priority: 'recommended' },
    { name: 'Gaming Console', category: 'Kids', suggestedValueLow: 300, suggestedValueHigh: 600, priority: 'optional' },
    { name: 'Tablets for Kids', category: 'Kids', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'optional' },
    // Kitchen (10 items)
    { name: 'Large Refrigerator', category: 'Kitchen', suggestedValueLow: 800, suggestedValueHigh: 2500, priority: 'essential' },
    { name: 'Dishwasher', category: 'Kitchen', suggestedValueLow: 400, suggestedValueHigh: 1000, priority: 'essential' },
    { name: 'Multiple Dish Sets', category: 'Kitchen', suggestedValueLow: 150, suggestedValueHigh: 500, priority: 'essential' },
    { name: 'Large Cookware Set', category: 'Kitchen', suggestedValueLow: 200, suggestedValueHigh: 600, priority: 'essential' },
    { name: 'Double Oven/Range', category: 'Kitchen', suggestedValueLow: 500, suggestedValueHigh: 2000, priority: 'recommended' },
    { name: 'Large Dining Table', category: 'Kitchen', suggestedValueLow: 400, suggestedValueHigh: 1500, priority: 'essential' },
    { name: 'Extra Storage Pantry', category: 'Kitchen', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'recommended' },
    { name: 'Kitchen Island', category: 'Kitchen', suggestedValueLow: 200, suggestedValueHigh: 1000, priority: 'optional' },
    { name: 'Slow Cooker/Instant Pot', category: 'Kitchen', suggestedValueLow: 60, suggestedValueHigh: 200, priority: 'recommended' },
    { name: 'Kids Dishes & Cups', category: 'Kitchen', suggestedValueLow: 30, suggestedValueHigh: 100, priority: 'essential' },
    // Yard (10 items)
    { name: 'Lawn Mower', category: 'Yard', suggestedValueLow: 200, suggestedValueHigh: 800, priority: 'essential' },
    { name: 'Grill', category: 'Yard', suggestedValueLow: 200, suggestedValueHigh: 1000, priority: 'recommended' },
    { name: 'Outdoor Furniture Set', category: 'Yard', suggestedValueLow: 300, suggestedValueHigh: 1500, priority: 'recommended' },
    { name: 'Adult Bikes', category: 'Yard', suggestedValueLow: 300, suggestedValueHigh: 1500, priority: 'optional' },
    { name: 'Swing Set/Playset', category: 'Yard', suggestedValueLow: 300, suggestedValueHigh: 2000, priority: 'optional' },
    { name: 'Garden Tools Set', category: 'Yard', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'essential' },
    { name: 'Leaf Blower', category: 'Yard', suggestedValueLow: 100, suggestedValueHigh: 300, priority: 'recommended' },
    { name: 'Garden Hose & Sprinkler', category: 'Yard', suggestedValueLow: 50, suggestedValueHigh: 150, priority: 'essential' },
    { name: 'Pool/Hot Tub', category: 'Yard', suggestedValueLow: 500, suggestedValueHigh: 5000, priority: 'optional' },
    { name: 'Patio Umbrella', category: 'Yard', suggestedValueLow: 50, suggestedValueHigh: 300, priority: 'optional' },
    // Safety (6 items)
    { name: 'Baby Monitor', category: 'Safety', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'essential' },
    { name: 'First Aid Kit', category: 'Safety', suggestedValueLow: 30, suggestedValueHigh: 100, priority: 'essential' },
    { name: 'Fire Extinguisher', category: 'Safety', suggestedValueLow: 30, suggestedValueHigh: 80, priority: 'essential' },
    { name: 'Smoke/CO Detectors', category: 'Safety', suggestedValueLow: 50, suggestedValueHigh: 150, priority: 'essential' },
    { name: 'Baby Gates', category: 'Safety', suggestedValueLow: 30, suggestedValueHigh: 100, priority: 'essential' },
    { name: 'Security System', category: 'Safety', suggestedValueLow: 200, suggestedValueHigh: 1000, priority: 'recommended' },
    // Storage (14 items)
    { name: 'Holiday Decorations', category: 'Storage', suggestedValueLow: 100, suggestedValueHigh: 500, priority: 'optional' },
    { name: 'Seasonal Items', category: 'Storage', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'optional' },
    { name: 'Camping Gear', category: 'Storage', suggestedValueLow: 200, suggestedValueHigh: 1000, priority: 'optional' },
    { name: 'Sports Equipment', category: 'Storage', suggestedValueLow: 200, suggestedValueHigh: 800, priority: 'optional' },
    { name: 'Luggage Set', category: 'Storage', suggestedValueLow: 150, suggestedValueHigh: 600, priority: 'recommended' },
    { name: 'Garage Shelving', category: 'Storage', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'essential' },
    { name: 'Storage Bins', category: 'Storage', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'essential' },
    { name: 'Tool Chest', category: 'Storage', suggestedValueLow: 100, suggestedValueHigh: 500, priority: 'recommended' },
    { name: 'Power Tools Collection', category: 'Storage', suggestedValueLow: 300, suggestedValueHigh: 1500, priority: 'recommended' },
    { name: 'Ladder', category: 'Storage', suggestedValueLow: 75, suggestedValueHigh: 300, priority: 'essential' },
    { name: 'Shop Vacuum', category: 'Storage', suggestedValueLow: 100, suggestedValueHigh: 300, priority: 'recommended' },
    { name: 'Outdoor Power Equipment', category: 'Storage', suggestedValueLow: 200, suggestedValueHigh: 1000, priority: 'optional' },
    { name: 'Winter Sports Gear', category: 'Storage', suggestedValueLow: 200, suggestedValueHigh: 1000, priority: 'optional' },
    { name: 'Beach/Pool Supplies', category: 'Storage', suggestedValueLow: 50, suggestedValueHigh: 200, priority: 'optional' },
  ],
  downsizing: [
    // Valuables (8 items)
    { name: 'Jewelry Collection', category: 'Valuables', suggestedValueLow: 500, suggestedValueHigh: 10000, priority: 'essential' },
    { name: 'Art Collection', category: 'Valuables', suggestedValueLow: 200, suggestedValueHigh: 5000, priority: 'essential' },
    { name: 'Antiques', category: 'Valuables', suggestedValueLow: 200, suggestedValueHigh: 5000, priority: 'essential' },
    { name: 'Collectibles', category: 'Valuables', suggestedValueLow: 100, suggestedValueHigh: 2000, priority: 'recommended' },
    { name: 'Fine China', category: 'Valuables', suggestedValueLow: 200, suggestedValueHigh: 2000, priority: 'recommended' },
    { name: 'Silver/Flatware', category: 'Valuables', suggestedValueLow: 100, suggestedValueHigh: 1000, priority: 'recommended' },
    { name: 'Watches', category: 'Valuables', suggestedValueLow: 200, suggestedValueHigh: 5000, priority: 'essential' },
    { name: 'Coins/Stamps Collection', category: 'Valuables', suggestedValueLow: 100, suggestedValueHigh: 3000, priority: 'optional' },
    // Documents (6 items)
    { name: 'Important Documents', category: 'Documents', suggestedValueLow: 0, suggestedValueHigh: 0, priority: 'essential', description: 'Deeds, wills, insurance policies' },
    { name: 'Photo Albums', category: 'Documents', suggestedValueLow: 0, suggestedValueHigh: 0, priority: 'essential', description: 'Irreplaceable family photos' },
    { name: 'Financial Records', category: 'Documents', suggestedValueLow: 0, suggestedValueHigh: 0, priority: 'essential' },
    { name: 'Medical Records', category: 'Documents', suggestedValueLow: 0, suggestedValueHigh: 0, priority: 'essential' },
    { name: 'Birth/Marriage Certificates', category: 'Documents', suggestedValueLow: 0, suggestedValueHigh: 0, priority: 'essential' },
    { name: 'Tax Returns', category: 'Documents', suggestedValueLow: 0, suggestedValueHigh: 0, priority: 'essential' },
    // Sentimental (6 items)
    { name: 'Family Heirlooms', category: 'Sentimental', suggestedValueLow: 100, suggestedValueHigh: 5000, priority: 'essential' },
    { name: 'Memorabilia', category: 'Sentimental', suggestedValueLow: 50, suggestedValueHigh: 500, priority: 'recommended' },
    { name: 'Wedding Items', category: 'Sentimental', suggestedValueLow: 100, suggestedValueHigh: 1000, priority: 'essential' },
    { name: "Children's Keepsakes", category: 'Sentimental', suggestedValueLow: 0, suggestedValueHigh: 0, priority: 'essential', description: 'First drawings, report cards, etc.' },
    { name: 'Military/Career Awards', category: 'Sentimental', suggestedValueLow: 50, suggestedValueHigh: 500, priority: 'recommended' },
    { name: 'Travel Souvenirs', category: 'Sentimental', suggestedValueLow: 50, suggestedValueHigh: 500, priority: 'optional' },
    // Practical (10 items)
    { name: 'Quality Furniture (keepers)', category: 'Practical', suggestedValueLow: 500, suggestedValueHigh: 3000, priority: 'essential' },
    { name: 'Medical Equipment', category: 'Practical', suggestedValueLow: 100, suggestedValueHigh: 1000, priority: 'essential' },
    { name: 'Mobility Aids', category: 'Practical', suggestedValueLow: 100, suggestedValueHigh: 500, priority: 'recommended' },
    { name: 'Quality Bedding', category: 'Practical', suggestedValueLow: 150, suggestedValueHigh: 500, priority: 'essential' },
    { name: 'Essential Kitchen Items', category: 'Practical', suggestedValueLow: 100, suggestedValueHigh: 400, priority: 'essential' },
    { name: 'Comfortable Chair', category: 'Practical', suggestedValueLow: 300, suggestedValueHigh: 1500, priority: 'essential' },
    { name: 'TV & Entertainment', category: 'Practical', suggestedValueLow: 300, suggestedValueHigh: 1000, priority: 'recommended' },
    { name: 'Phone & Tablet', category: 'Practical', suggestedValueLow: 300, suggestedValueHigh: 1000, priority: 'essential' },
    { name: 'Laptop/Computer', category: 'Practical', suggestedValueLow: 400, suggestedValueHigh: 1500, priority: 'recommended' },
    { name: 'Emergency Supplies', category: 'Practical', suggestedValueLow: 100, suggestedValueHigh: 300, priority: 'essential' },
  ],
};

/**
 * Get unique categories from template items
 */
function getCategories(items: TemplateItem[]): string[] {
  return [...new Set(items.map((item) => item.category))];
}

/**
 * Calculate total value range from template items
 */
function calculateTotalValueRange(items: TemplateItem[]): { low: number; high: number } {
  return items.reduce(
    (acc, item) => ({
      low: acc.low + item.suggestedValueLow,
      high: acc.high + item.suggestedValueHigh,
    }),
    { low: 0, high: 0 }
  );
}

/**
 * Summary of a cohort template for display
 */
export interface CohortTemplateSummary {
  cohort: InventoryCohort;
  name: string;
  description: string;
  itemCount: number;
  categoryCount: number;
  categories: string[];
  totalValueLow: number;
  totalValueHigh: number;
  isFeatured: boolean;
}

/**
 * Full cohort template with items
 */
export interface CohortTemplateWithItems extends CohortTemplateSummary {
  items: TemplateItem[];
  itemsByCategory: Record<string, TemplateItem[]>;
}

export class InventoryTemplateService {
  constructor(private db: Database) {}

  /**
   * Get all cohort template summaries for browsing
   */
  getTemplateSummaries(): CohortTemplateSummary[] {
    const cohorts = Object.values(InventoryCohort) as InventoryCohort[];

    return cohorts.map((cohort) => {
      const items = COHORT_TEMPLATE_DATA[cohort];
      const categories = getCategories(items);
      const { low, high } = calculateTotalValueRange(items);

      return {
        cohort,
        name: COHORT_DISPLAY_NAMES[cohort],
        description: COHORT_DESCRIPTIONS[cohort],
        itemCount: items.length,
        categoryCount: categories.length,
        categories,
        totalValueLow: low,
        totalValueHigh: high,
        isFeatured: cohort === 'firstApartment', // Feature first apartment as default
      };
    });
  }

  /**
   * Get a single cohort template with all items
   */
  getTemplateByCohost(cohort: InventoryCohort): CohortTemplateWithItems | null {
    const items = COHORT_TEMPLATE_DATA[cohort];
    if (!items) return null;

    const categories = getCategories(items);
    const { low, high } = calculateTotalValueRange(items);

    // Group items by category
    const itemsByCategory: Record<string, TemplateItem[]> = {};
    for (const item of items) {
      if (!itemsByCategory[item.category]) {
        itemsByCategory[item.category] = [];
      }
      itemsByCategory[item.category].push(item);
    }

    return {
      cohort,
      name: COHORT_DISPLAY_NAMES[cohort],
      description: COHORT_DESCRIPTIONS[cohort],
      itemCount: items.length,
      categoryCount: categories.length,
      categories,
      totalValueLow: low,
      totalValueHigh: high,
      isFeatured: cohort === 'firstApartment',
      items,
      itemsByCategory,
    };
  }

  /**
   * Get template items for a cohort, optionally filtered by category
   */
  getTemplateItems(cohort: InventoryCohort, category?: string): TemplateItem[] {
    const items = COHORT_TEMPLATE_DATA[cohort];
    if (!items) return [];

    if (category) {
      return items.filter((item) => item.category === category);
    }

    return items;
  }

  /**
   * Get all template items grouped by priority
   */
  getTemplateItemsByPriority(
    cohort: InventoryCohort
  ): Record<'essential' | 'recommended' | 'optional', TemplateItem[]> {
    const items = COHORT_TEMPLATE_DATA[cohort] || [];

    return {
      essential: items.filter((item) => item.priority === 'essential'),
      recommended: items.filter((item) => item.priority === 'recommended'),
      optional: items.filter((item) => item.priority === 'optional' || !item.priority),
    };
  }

  /**
   * Search templates by item name across all cohorts
   */
  searchTemplates(query: string): Array<{ cohort: InventoryCohort; item: TemplateItem }> {
    const lowerQuery = query.toLowerCase();
    const results: Array<{ cohort: InventoryCohort; item: TemplateItem }> = [];

    for (const [cohort, items] of Object.entries(COHORT_TEMPLATE_DATA)) {
      for (const item of items) {
        if (
          item.name.toLowerCase().includes(lowerQuery) ||
          item.category.toLowerCase().includes(lowerQuery) ||
          item.description?.toLowerCase().includes(lowerQuery)
        ) {
          results.push({ cohort: cohort as InventoryCohort, item });
        }
      }
    }

    return results;
  }

  /**
   * Track template usage (for analytics)
   */
  async trackTemplateUsage(cohort: InventoryCohort): Promise<void> {
    // Check if template exists in database
    const existing = await this.db
      .select()
      .from(inventoryTemplates)
      .where(eq(inventoryTemplates.cohort, cohort))
      .limit(1);

    if (existing.length > 0) {
      // Increment usage count
      await this.db
        .update(inventoryTemplates)
        .set({
          usageCount: sql`${inventoryTemplates.usageCount} + 1`,
          updatedAt: new Date(),
        })
        .where(eq(inventoryTemplates.id, existing[0].id));
    } else {
      // Create new template record for tracking
      const items = COHORT_TEMPLATE_DATA[cohort];
      const categories = getCategories(items);
      const { low, high } = calculateTotalValueRange(items);

      await this.db.insert(inventoryTemplates).values({
        name: COHORT_DISPLAY_NAMES[cohort],
        cohort,
        description: COHORT_DESCRIPTIONS[cohort],
        items,
        categories,
        itemCount: items.length,
        totalValueLow: low.toString(),
        totalValueHigh: high.toString(),
        usageCount: 1,
      });
    }
  }

  /**
   * Get template usage statistics
   */
  async getTemplateUsageStats(): Promise<
    Array<{ cohort: InventoryCohort; usageCount: number }>
  > {
    const stats = await this.db
      .select({
        cohort: inventoryTemplates.cohort,
        usageCount: inventoryTemplates.usageCount,
      })
      .from(inventoryTemplates)
      .where(eq(inventoryTemplates.isActive, true));

    // Include all cohorts, even those not yet in the database
    const cohorts = Object.values(InventoryCohort) as InventoryCohort[];
    return cohorts.map((cohort) => {
      const existing = stats.find((s) => s.cohort === cohort);
      return {
        cohort,
        usageCount: existing?.usageCount || 0,
      };
    });
  }

  /**
   * Validate a cohort value
   */
  isValidCohort(cohort: string): cohort is InventoryCohort {
    return Object.values(InventoryCohort).includes(cohort as InventoryCohort);
  }

  /**
   * Get estimated total value for a cohort (using midpoint of ranges)
   */
  getEstimatedTotalValue(cohort: InventoryCohort): number {
    const items = COHORT_TEMPLATE_DATA[cohort];
    if (!items) return 0;

    return items.reduce(
      (sum, item) => sum + (item.suggestedValueLow + item.suggestedValueHigh) / 2,
      0
    );
  }

  /**
   * Get count statistics
   */
  getTemplateStats(): {
    totalCohorts: number;
    totalItems: number;
    avgItemsPerCohort: number;
    itemCountByCohort: Record<InventoryCohort, number>;
  } {
    const cohorts = Object.values(InventoryCohort) as InventoryCohort[];
    const itemCountByCohort: Record<string, number> = {};
    let totalItems = 0;

    for (const cohort of cohorts) {
      const count = COHORT_TEMPLATE_DATA[cohort].length;
      itemCountByCohort[cohort] = count;
      totalItems += count;
    }

    return {
      totalCohorts: cohorts.length,
      totalItems,
      avgItemsPerCohort: Math.round(totalItems / cohorts.length),
      itemCountByCohort: itemCountByCohort as Record<InventoryCohort, number>,
    };
  }
}
