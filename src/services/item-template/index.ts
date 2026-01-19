import { CATEGORY_TAXONOMY } from '@/services/categorization';
import type { Database } from '@/db/client';
import { items } from '@/db/schema';
import { eq, and, isNotNull, sql } from 'drizzle-orm';

/**
 * Item Template - Pre-defined template for common household items
 */
export interface ItemTemplate {
  id: string;
  name: string;
  category: keyof typeof CATEGORY_TAXONOMY;
  subCategory?: string;
  description?: string;
  valueRange: {
    low: number;
    typical: number;
    high: number;
  };
  commonLocations: string[];
  defaultCondition: 'new' | 'excellent' | 'good' | 'fair' | 'poor';
  fieldsToCapture: string[];
  features?: string[];
  keywords: string[]; // For AI matching
}

/**
 * User-specific template created from their inventory patterns
 */
export interface UserTemplate {
  id: string;
  userId: string;
  baseTemplateId?: string;
  name: string;
  category: string;
  subCategory?: string;
  typicalValue: number;
  commonLocationId?: string;
  commonContainerId?: string;
  usageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Template match result from AI analysis
 */
export interface TemplateMatch {
  template: ItemTemplate;
  confidence: number;
  matchedKeywords: string[];
}

/**
 * Built-in item templates organized by category
 * 50+ templates covering common household items
 */
export const ITEM_TEMPLATES: ItemTemplate[] = [
  // ============ ELECTRONICS (15 templates) ============
  {
    id: 'tv-flatscreen',
    name: 'Flat Screen TV',
    category: 'ELECTRONICS',
    subCategory: 'Television',
    description: 'LED/OLED flat panel television',
    valueRange: { low: 200, typical: 600, high: 2500 },
    commonLocations: ['Living Room', 'Bedroom', 'Family Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'screenSize', 'serialNumber'],
    features: ['Smart TV', '4K', 'HDR', 'OLED'],
    keywords: ['tv', 'television', 'screen', 'monitor', 'samsung', 'lg', 'sony', 'vizio', 'tcl'],
  },
  {
    id: 'laptop',
    name: 'Laptop Computer',
    category: 'ELECTRONICS',
    subCategory: 'Computer',
    description: 'Portable laptop or notebook computer',
    valueRange: { low: 300, typical: 1000, high: 3000 },
    commonLocations: ['Office', 'Bedroom', 'Living Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber', 'storage', 'ram'],
    features: ['SSD', 'Touchscreen', 'Gaming', 'Business'],
    keywords: ['laptop', 'notebook', 'macbook', 'chromebook', 'dell', 'hp', 'lenovo', 'asus', 'acer'],
  },
  {
    id: 'desktop-computer',
    name: 'Desktop Computer',
    category: 'ELECTRONICS',
    subCategory: 'Computer',
    description: 'Desktop PC or tower computer',
    valueRange: { low: 400, typical: 1200, high: 4000 },
    commonLocations: ['Office', 'Bedroom'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber', 'storage', 'ram'],
    features: ['Gaming', 'Workstation', 'All-in-One'],
    keywords: ['desktop', 'pc', 'computer', 'tower', 'imac', 'mac mini'],
  },
  {
    id: 'tablet',
    name: 'Tablet',
    category: 'ELECTRONICS',
    subCategory: 'Mobile Device',
    description: 'Tablet device (iPad, Android tablet)',
    valueRange: { low: 150, typical: 500, high: 1500 },
    commonLocations: ['Living Room', 'Bedroom', 'Office'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber', 'storage'],
    features: ['Cellular', 'WiFi Only', 'Pro', 'Mini'],
    keywords: ['tablet', 'ipad', 'galaxy tab', 'surface', 'kindle fire'],
  },
  {
    id: 'smartphone',
    name: 'Smartphone',
    category: 'ELECTRONICS',
    subCategory: 'Mobile Device',
    description: 'Mobile phone / smartphone',
    valueRange: { low: 200, typical: 800, high: 1500 },
    commonLocations: ['Bedroom', 'Office'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber', 'storage', 'imei'],
    features: ['5G', 'Pro', 'Plus', 'Max'],
    keywords: ['phone', 'smartphone', 'iphone', 'samsung galaxy', 'pixel', 'android'],
  },
  {
    id: 'gaming-console',
    name: 'Gaming Console',
    category: 'ELECTRONICS',
    subCategory: 'Gaming',
    description: 'Video game console',
    valueRange: { low: 200, typical: 450, high: 600 },
    commonLocations: ['Living Room', 'Bedroom', 'Family Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber'],
    features: ['Digital Edition', 'Pro', 'Slim'],
    keywords: ['playstation', 'ps5', 'ps4', 'xbox', 'nintendo', 'switch', 'console', 'gaming'],
  },
  {
    id: 'headphones',
    name: 'Headphones',
    category: 'ELECTRONICS',
    subCategory: 'Audio',
    description: 'Over-ear or on-ear headphones',
    valueRange: { low: 30, typical: 150, high: 500 },
    commonLocations: ['Bedroom', 'Office', 'Living Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model'],
    features: ['Wireless', 'Noise Cancelling', 'Gaming', 'Studio'],
    keywords: ['headphones', 'headset', 'airpods max', 'sony wh', 'bose', 'beats'],
  },
  {
    id: 'bluetooth-speaker',
    name: 'Bluetooth Speaker',
    category: 'ELECTRONICS',
    subCategory: 'Audio',
    description: 'Portable bluetooth speaker',
    valueRange: { low: 30, typical: 100, high: 400 },
    commonLocations: ['Living Room', 'Bedroom', 'Kitchen'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model'],
    features: ['Waterproof', 'Portable', 'Party'],
    keywords: ['speaker', 'bluetooth', 'jbl', 'bose', 'sonos', 'marshall', 'ue boom'],
  },
  {
    id: 'smart-speaker',
    name: 'Smart Speaker',
    category: 'ELECTRONICS',
    subCategory: 'Smart Home',
    description: 'Voice-controlled smart speaker',
    valueRange: { low: 30, typical: 100, high: 300 },
    commonLocations: ['Living Room', 'Kitchen', 'Bedroom'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model'],
    features: ['Display', 'Hub', 'Mini'],
    keywords: ['alexa', 'echo', 'google home', 'homepod', 'smart speaker', 'nest'],
  },
  {
    id: 'router',
    name: 'WiFi Router',
    category: 'ELECTRONICS',
    subCategory: 'Networking',
    description: 'Wireless router or mesh system',
    valueRange: { low: 50, typical: 150, high: 500 },
    commonLocations: ['Office', 'Living Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber'],
    features: ['Mesh', 'WiFi 6', 'Gaming'],
    keywords: ['router', 'wifi', 'mesh', 'eero', 'netgear', 'asus', 'linksys', 'tp-link'],
  },
  {
    id: 'camera-dslr',
    name: 'DSLR Camera',
    category: 'ELECTRONICS',
    subCategory: 'Photography',
    description: 'Digital SLR or mirrorless camera',
    valueRange: { low: 400, typical: 1200, high: 4000 },
    commonLocations: ['Office', 'Closet'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber'],
    features: ['Full Frame', 'APS-C', 'Mirrorless'],
    keywords: ['camera', 'dslr', 'mirrorless', 'canon', 'nikon', 'sony alpha', 'fuji'],
  },
  {
    id: 'drone',
    name: 'Drone',
    category: 'ELECTRONICS',
    subCategory: 'Photography',
    description: 'Camera drone / quadcopter',
    valueRange: { low: 200, typical: 800, high: 2500 },
    commonLocations: ['Closet', 'Office', 'Garage'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber'],
    features: ['4K', 'GPS', 'Obstacle Avoidance'],
    keywords: ['drone', 'quadcopter', 'dji', 'mavic', 'phantom', 'mini'],
  },
  {
    id: 'smartwatch',
    name: 'Smartwatch',
    category: 'ELECTRONICS',
    subCategory: 'Wearables',
    description: 'Smart watch or fitness tracker',
    valueRange: { low: 100, typical: 350, high: 800 },
    commonLocations: ['Bedroom', 'Office'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber'],
    features: ['GPS', 'Cellular', 'Fitness'],
    keywords: ['smartwatch', 'apple watch', 'galaxy watch', 'fitbit', 'garmin'],
  },
  {
    id: 'e-reader',
    name: 'E-Reader',
    category: 'ELECTRONICS',
    subCategory: 'Mobile Device',
    description: 'E-book reader device',
    valueRange: { low: 80, typical: 150, high: 350 },
    commonLocations: ['Bedroom', 'Living Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model'],
    features: ['Paperwhite', 'Oasis', 'Color'],
    keywords: ['kindle', 'e-reader', 'kobo', 'nook', 'ebook'],
  },
  {
    id: 'printer',
    name: 'Printer',
    category: 'ELECTRONICS',
    subCategory: 'Office',
    description: 'Inkjet or laser printer',
    valueRange: { low: 50, typical: 200, high: 600 },
    commonLocations: ['Office', 'Bedroom'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber'],
    features: ['All-in-One', 'Laser', 'Photo'],
    keywords: ['printer', 'scanner', 'hp', 'epson', 'brother', 'canon'],
  },

  // ============ FURNITURE (10 templates) ============
  {
    id: 'sofa',
    name: 'Sofa',
    category: 'FURNITURE',
    subCategory: 'Seating',
    description: 'Couch or sofa',
    valueRange: { low: 300, typical: 1200, high: 4000 },
    commonLocations: ['Living Room', 'Family Room', 'Basement'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'material', 'color', 'dimensions'],
    features: ['Sectional', 'Sleeper', 'Leather', 'Fabric'],
    keywords: ['sofa', 'couch', 'sectional', 'loveseat', 'settee'],
  },
  {
    id: 'bed-frame',
    name: 'Bed Frame',
    category: 'FURNITURE',
    subCategory: 'Bedroom',
    description: 'Bed frame (Queen, King, etc.)',
    valueRange: { low: 200, typical: 600, high: 2500 },
    commonLocations: ['Master Bedroom', 'Bedroom', 'Guest Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'size', 'material'],
    features: ['Platform', 'Storage', 'Upholstered', 'Wood'],
    keywords: ['bed', 'bed frame', 'headboard', 'queen', 'king', 'full', 'twin'],
  },
  {
    id: 'mattress',
    name: 'Mattress',
    category: 'FURNITURE',
    subCategory: 'Bedroom',
    description: 'Mattress (various sizes)',
    valueRange: { low: 200, typical: 800, high: 3000 },
    commonLocations: ['Master Bedroom', 'Bedroom', 'Guest Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'size', 'type'],
    features: ['Memory Foam', 'Spring', 'Hybrid', 'Firm', 'Plush'],
    keywords: ['mattress', 'casper', 'purple', 'tempurpedic', 'sealy', 'serta'],
  },
  {
    id: 'dining-table',
    name: 'Dining Table',
    category: 'FURNITURE',
    subCategory: 'Dining',
    description: 'Dining room table',
    valueRange: { low: 150, typical: 600, high: 2500 },
    commonLocations: ['Dining Room', 'Kitchen'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'material', 'dimensions', 'seats'],
    features: ['Extendable', 'Wood', 'Glass', 'Marble'],
    keywords: ['dining table', 'kitchen table', 'table'],
  },
  {
    id: 'office-desk',
    name: 'Office Desk',
    category: 'FURNITURE',
    subCategory: 'Office',
    description: 'Work desk or writing desk',
    valueRange: { low: 100, typical: 400, high: 1500 },
    commonLocations: ['Office', 'Bedroom'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'material', 'dimensions'],
    features: ['Standing', 'L-Shaped', 'With Drawers'],
    keywords: ['desk', 'office desk', 'standing desk', 'writing desk', 'computer desk'],
  },
  {
    id: 'office-chair',
    name: 'Office Chair',
    category: 'FURNITURE',
    subCategory: 'Seating',
    description: 'Ergonomic office chair',
    valueRange: { low: 100, typical: 350, high: 1500 },
    commonLocations: ['Office', 'Bedroom'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'material'],
    features: ['Ergonomic', 'Gaming', 'Executive', 'Mesh'],
    keywords: ['office chair', 'desk chair', 'gaming chair', 'herman miller', 'steelcase'],
  },
  {
    id: 'bookshelf',
    name: 'Bookshelf',
    category: 'FURNITURE',
    subCategory: 'Storage',
    description: 'Bookcase or shelving unit',
    valueRange: { low: 50, typical: 200, high: 800 },
    commonLocations: ['Office', 'Living Room', 'Bedroom'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'material', 'dimensions', 'shelves'],
    features: ['Built-in', 'Ladder', 'Floating', 'Cube'],
    keywords: ['bookshelf', 'bookcase', 'shelves', 'shelving', 'kallax', 'billy'],
  },
  {
    id: 'dresser',
    name: 'Dresser',
    category: 'FURNITURE',
    subCategory: 'Bedroom',
    description: 'Bedroom dresser or chest of drawers',
    valueRange: { low: 150, typical: 450, high: 1500 },
    commonLocations: ['Bedroom', 'Master Bedroom'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'material', 'drawers'],
    features: ['With Mirror', 'Tall', 'Wide', 'Vintage'],
    keywords: ['dresser', 'chest', 'drawers', 'bureau'],
  },
  {
    id: 'coffee-table',
    name: 'Coffee Table',
    category: 'FURNITURE',
    subCategory: 'Living Room',
    description: 'Living room coffee table',
    valueRange: { low: 50, typical: 250, high: 1000 },
    commonLocations: ['Living Room', 'Family Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'material', 'dimensions'],
    features: ['Storage', 'Lift-top', 'Nesting', 'Glass'],
    keywords: ['coffee table', 'cocktail table', 'center table'],
  },
  {
    id: 'nightstand',
    name: 'Nightstand',
    category: 'FURNITURE',
    subCategory: 'Bedroom',
    description: 'Bedside table / nightstand',
    valueRange: { low: 50, typical: 150, high: 500 },
    commonLocations: ['Bedroom', 'Master Bedroom', 'Guest Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'material', 'drawers'],
    features: ['With Drawers', 'Floating', 'With Charging'],
    keywords: ['nightstand', 'bedside table', 'end table', 'night table'],
  },

  // ============ APPLIANCES (10 templates) ============
  {
    id: 'refrigerator',
    name: 'Refrigerator',
    category: 'APPLIANCES',
    subCategory: 'Kitchen',
    description: 'Refrigerator / freezer',
    valueRange: { low: 500, typical: 1500, high: 4000 },
    commonLocations: ['Kitchen', 'Garage'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber', 'capacity'],
    features: ['French Door', 'Side-by-Side', 'Smart', 'Counter-Depth'],
    keywords: ['refrigerator', 'fridge', 'freezer', 'samsung', 'lg', 'whirlpool', 'ge'],
  },
  {
    id: 'washer',
    name: 'Washing Machine',
    category: 'APPLIANCES',
    subCategory: 'Laundry',
    description: 'Clothes washing machine',
    valueRange: { low: 400, typical: 800, high: 1500 },
    commonLocations: ['Laundry Room', 'Basement', 'Garage'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber', 'capacity'],
    features: ['Front Load', 'Top Load', 'HE', 'Steam'],
    keywords: ['washer', 'washing machine', 'laundry'],
  },
  {
    id: 'dryer',
    name: 'Clothes Dryer',
    category: 'APPLIANCES',
    subCategory: 'Laundry',
    description: 'Clothes dryer',
    valueRange: { low: 400, typical: 700, high: 1400 },
    commonLocations: ['Laundry Room', 'Basement', 'Garage'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber', 'capacity'],
    features: ['Electric', 'Gas', 'Heat Pump', 'Steam'],
    keywords: ['dryer', 'clothes dryer', 'tumble dryer'],
  },
  {
    id: 'dishwasher',
    name: 'Dishwasher',
    category: 'APPLIANCES',
    subCategory: 'Kitchen',
    description: 'Automatic dishwasher',
    valueRange: { low: 300, typical: 700, high: 1500 },
    commonLocations: ['Kitchen'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber'],
    features: ['Built-in', 'Portable', 'Quiet', 'Smart'],
    keywords: ['dishwasher', 'dish washer'],
  },
  {
    id: 'microwave',
    name: 'Microwave',
    category: 'APPLIANCES',
    subCategory: 'Kitchen',
    description: 'Microwave oven',
    valueRange: { low: 50, typical: 150, high: 500 },
    commonLocations: ['Kitchen'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'wattage'],
    features: ['Countertop', 'Over-the-Range', 'Convection'],
    keywords: ['microwave', 'microwave oven'],
  },
  {
    id: 'oven-range',
    name: 'Oven/Range',
    category: 'APPLIANCES',
    subCategory: 'Kitchen',
    description: 'Stove with oven',
    valueRange: { low: 400, typical: 1000, high: 3000 },
    commonLocations: ['Kitchen'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber', 'fuelType'],
    features: ['Gas', 'Electric', 'Induction', 'Double Oven'],
    keywords: ['oven', 'range', 'stove', 'cooktop'],
  },
  {
    id: 'vacuum-cleaner',
    name: 'Vacuum Cleaner',
    category: 'APPLIANCES',
    subCategory: 'Cleaning',
    description: 'Vacuum cleaner',
    valueRange: { low: 100, typical: 350, high: 800 },
    commonLocations: ['Closet', 'Laundry Room', 'Garage'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model'],
    features: ['Cordless', 'Robot', 'Upright', 'Canister', 'Handheld'],
    keywords: ['vacuum', 'dyson', 'roomba', 'shark', 'hoover', 'bissell'],
  },
  {
    id: 'air-conditioner',
    name: 'Air Conditioner',
    category: 'APPLIANCES',
    subCategory: 'Climate',
    description: 'Window or portable AC unit',
    valueRange: { low: 150, typical: 400, high: 800 },
    commonLocations: ['Bedroom', 'Living Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'btu'],
    features: ['Window', 'Portable', 'Mini Split', 'Smart'],
    keywords: ['air conditioner', 'ac', 'ac unit', 'window unit'],
  },
  {
    id: 'air-purifier',
    name: 'Air Purifier',
    category: 'APPLIANCES',
    subCategory: 'Climate',
    description: 'Air purifier / air cleaner',
    valueRange: { low: 80, typical: 250, high: 700 },
    commonLocations: ['Bedroom', 'Living Room', 'Office'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model'],
    features: ['HEPA', 'Smart', 'Large Room', 'Compact'],
    keywords: ['air purifier', 'air cleaner', 'dyson', 'blueair', 'coway'],
  },
  {
    id: 'dehumidifier',
    name: 'Dehumidifier',
    category: 'APPLIANCES',
    subCategory: 'Climate',
    description: 'Dehumidifier',
    valueRange: { low: 100, typical: 250, high: 400 },
    commonLocations: ['Basement', 'Bedroom', 'Laundry Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'capacity'],
    features: ['Portable', 'Whole House', 'Energy Star'],
    keywords: ['dehumidifier', 'humidity'],
  },

  // ============ KITCHEN (8 templates) ============
  {
    id: 'coffee-maker',
    name: 'Coffee Maker',
    category: 'KITCHEN',
    subCategory: 'Small Appliances',
    description: 'Coffee maker or espresso machine',
    valueRange: { low: 30, typical: 150, high: 800 },
    commonLocations: ['Kitchen'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model'],
    features: ['Drip', 'Espresso', 'Single Serve', 'French Press'],
    keywords: ['coffee maker', 'espresso', 'keurig', 'nespresso', 'breville', 'cuisinart'],
  },
  {
    id: 'blender',
    name: 'Blender',
    category: 'KITCHEN',
    subCategory: 'Small Appliances',
    description: 'Countertop blender',
    valueRange: { low: 30, typical: 100, high: 500 },
    commonLocations: ['Kitchen'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model'],
    features: ['High-Power', 'Personal', 'Immersion'],
    keywords: ['blender', 'vitamix', 'ninja', 'nutribullet', 'immersion'],
  },
  {
    id: 'toaster',
    name: 'Toaster',
    category: 'KITCHEN',
    subCategory: 'Small Appliances',
    description: 'Toaster or toaster oven',
    valueRange: { low: 20, typical: 60, high: 300 },
    commonLocations: ['Kitchen'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model'],
    features: ['2-Slice', '4-Slice', 'Toaster Oven', 'Air Fryer'],
    keywords: ['toaster', 'toaster oven', 'breville', 'cuisinart'],
  },
  {
    id: 'instant-pot',
    name: 'Instant Pot / Pressure Cooker',
    category: 'KITCHEN',
    subCategory: 'Small Appliances',
    description: 'Multi-cooker or pressure cooker',
    valueRange: { low: 60, typical: 100, high: 200 },
    commonLocations: ['Kitchen'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'size'],
    features: ['Multi-Cooker', 'Pressure Cooker', 'Slow Cooker', 'Air Fryer'],
    keywords: ['instant pot', 'pressure cooker', 'slow cooker', 'crock pot', 'multi-cooker'],
  },
  {
    id: 'stand-mixer',
    name: 'Stand Mixer',
    category: 'KITCHEN',
    subCategory: 'Small Appliances',
    description: 'Kitchen stand mixer',
    valueRange: { low: 150, typical: 350, high: 600 },
    commonLocations: ['Kitchen'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'color'],
    features: ['Tilt-Head', 'Bowl-Lift', 'Attachments'],
    keywords: ['stand mixer', 'kitchenaid', 'mixer', 'kitchen aid'],
  },
  {
    id: 'cookware-set',
    name: 'Cookware Set',
    category: 'KITCHEN',
    subCategory: 'Cookware',
    description: 'Pots and pans set',
    valueRange: { low: 100, typical: 300, high: 1000 },
    commonLocations: ['Kitchen'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'pieces', 'material'],
    features: ['Nonstick', 'Stainless Steel', 'Cast Iron', 'Ceramic'],
    keywords: ['cookware', 'pots', 'pans', 'all-clad', 'calphalon', 'le creuset'],
  },
  {
    id: 'dinnerware-set',
    name: 'Dinnerware Set',
    category: 'KITCHEN',
    subCategory: 'Dining',
    description: 'Plates, bowls, and dishes set',
    valueRange: { low: 50, typical: 150, high: 500 },
    commonLocations: ['Kitchen'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'pieces', 'material', 'pattern'],
    features: ['Porcelain', 'Stoneware', 'Melamine'],
    keywords: ['dinnerware', 'dishes', 'plates', 'bowls'],
  },
  {
    id: 'cutlery-set',
    name: 'Cutlery/Silverware Set',
    category: 'KITCHEN',
    subCategory: 'Dining',
    description: 'Flatware set (forks, knives, spoons)',
    valueRange: { low: 30, typical: 100, high: 400 },
    commonLocations: ['Kitchen'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'pieces', 'material'],
    features: ['Stainless Steel', 'Sterling Silver', 'Gold Accent'],
    keywords: ['cutlery', 'silverware', 'flatware', 'utensils'],
  },

  // ============ TOOLS (5 templates) ============
  {
    id: 'power-drill',
    name: 'Power Drill',
    category: 'TOOLS',
    subCategory: 'Power Tools',
    description: 'Cordless or corded drill',
    valueRange: { low: 50, typical: 150, high: 400 },
    commonLocations: ['Garage', 'Workshop', 'Closet'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'voltage'],
    features: ['Cordless', 'Hammer Drill', 'Impact Driver'],
    keywords: ['drill', 'dewalt', 'makita', 'milwaukee', 'ryobi', 'bosch'],
  },
  {
    id: 'tool-set',
    name: 'Tool Set',
    category: 'TOOLS',
    subCategory: 'Hand Tools',
    description: 'Mechanic or household tool set',
    valueRange: { low: 50, typical: 200, high: 600 },
    commonLocations: ['Garage', 'Workshop', 'Closet'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'pieces'],
    features: ['Mechanic', 'Household', 'Socket Set'],
    keywords: ['tool set', 'tools', 'craftsman', 'stanley', 'socket'],
  },
  {
    id: 'lawn-mower',
    name: 'Lawn Mower',
    category: 'TOOLS',
    subCategory: 'Outdoor Power',
    description: 'Push or riding lawn mower',
    valueRange: { low: 200, typical: 400, high: 3000 },
    commonLocations: ['Garage', 'Shed'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber'],
    features: ['Push', 'Self-Propelled', 'Riding', 'Electric', 'Gas'],
    keywords: ['lawn mower', 'mower', 'toro', 'honda', 'john deere', 'ego'],
  },
  {
    id: 'leaf-blower',
    name: 'Leaf Blower',
    category: 'TOOLS',
    subCategory: 'Outdoor Power',
    description: 'Leaf blower / yard vacuum',
    valueRange: { low: 50, typical: 150, high: 400 },
    commonLocations: ['Garage', 'Shed'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model'],
    features: ['Cordless', 'Gas', 'Electric', 'Backpack'],
    keywords: ['leaf blower', 'blower', 'yard vacuum'],
  },
  {
    id: 'pressure-washer',
    name: 'Pressure Washer',
    category: 'TOOLS',
    subCategory: 'Outdoor Power',
    description: 'Power washer',
    valueRange: { low: 100, typical: 300, high: 800 },
    commonLocations: ['Garage', 'Shed'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'psi'],
    features: ['Electric', 'Gas', 'Portable'],
    keywords: ['pressure washer', 'power washer'],
  },

  // ============ SPORTS & FITNESS (5 templates) ============
  {
    id: 'bicycle',
    name: 'Bicycle',
    category: 'SPORTS',
    subCategory: 'Cycling',
    description: 'Bicycle (road, mountain, hybrid)',
    valueRange: { low: 200, typical: 700, high: 5000 },
    commonLocations: ['Garage', 'Shed', 'Basement'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'size', 'serialNumber'],
    features: ['Road', 'Mountain', 'Hybrid', 'Electric'],
    keywords: ['bicycle', 'bike', 'trek', 'specialized', 'giant', 'cannondale'],
  },
  {
    id: 'treadmill',
    name: 'Treadmill',
    category: 'SPORTS',
    subCategory: 'Fitness Equipment',
    description: 'Home treadmill',
    valueRange: { low: 300, typical: 1000, high: 3000 },
    commonLocations: ['Basement', 'Garage', 'Spare Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model'],
    features: ['Folding', 'Incline', 'Smart', 'Commercial'],
    keywords: ['treadmill', 'nordictrack', 'peloton', 'proform', 'sole'],
  },
  {
    id: 'exercise-bike',
    name: 'Exercise Bike',
    category: 'SPORTS',
    subCategory: 'Fitness Equipment',
    description: 'Stationary exercise bike',
    valueRange: { low: 200, typical: 600, high: 2500 },
    commonLocations: ['Basement', 'Spare Room', 'Bedroom'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model'],
    features: ['Spin', 'Recumbent', 'Upright', 'Smart'],
    keywords: ['exercise bike', 'stationary bike', 'peloton', 'spin bike', 'nordictrack'],
  },
  {
    id: 'golf-clubs',
    name: 'Golf Club Set',
    category: 'SPORTS',
    subCategory: 'Golf',
    description: 'Set of golf clubs with bag',
    valueRange: { low: 200, typical: 800, high: 3000 },
    commonLocations: ['Garage', 'Closet'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'clubs'],
    features: ["Men's", "Women's", 'Complete Set', 'Irons Only'],
    keywords: ['golf clubs', 'golf', 'titleist', 'callaway', 'taylormade', 'ping'],
  },
  {
    id: 'weights-dumbbells',
    name: 'Dumbbells / Weight Set',
    category: 'SPORTS',
    subCategory: 'Fitness Equipment',
    description: 'Free weights or dumbbell set',
    valueRange: { low: 50, typical: 200, high: 800 },
    commonLocations: ['Garage', 'Basement', 'Spare Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'weight'],
    features: ['Adjustable', 'Fixed', 'Rubber', 'Cast Iron'],
    keywords: ['dumbbells', 'weights', 'barbell', 'bowflex', 'powerblock'],
  },

  // ============ ART & DECOR (3 templates) ============
  {
    id: 'painting-artwork',
    name: 'Painting / Artwork',
    category: 'ART',
    subCategory: 'Wall Art',
    description: 'Framed painting or art print',
    valueRange: { low: 50, typical: 300, high: 10000 },
    commonLocations: ['Living Room', 'Bedroom', 'Office', 'Hallway'],
    defaultCondition: 'good',
    fieldsToCapture: ['artist', 'title', 'medium', 'dimensions'],
    features: ['Original', 'Print', 'Canvas', 'Framed'],
    keywords: ['painting', 'artwork', 'art', 'print', 'canvas', 'portrait', 'landscape'],
  },
  {
    id: 'area-rug',
    name: 'Area Rug',
    category: 'ART',
    subCategory: 'Rugs',
    description: 'Decorative area rug',
    valueRange: { low: 50, typical: 300, high: 2000 },
    commonLocations: ['Living Room', 'Bedroom', 'Dining Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'dimensions', 'material', 'pattern'],
    features: ['Wool', 'Synthetic', 'Handmade', 'Machine Made'],
    keywords: ['rug', 'carpet', 'area rug', 'persian', 'oriental'],
  },
  {
    id: 'mirror-decorative',
    name: 'Decorative Mirror',
    category: 'ART',
    subCategory: 'Mirrors',
    description: 'Wall or floor mirror',
    valueRange: { low: 50, typical: 200, high: 800 },
    commonLocations: ['Bedroom', 'Bathroom', 'Hallway', 'Living Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'dimensions', 'frame'],
    features: ['Full-Length', 'Wall-Mounted', 'Vanity', 'Decorative Frame'],
    keywords: ['mirror', 'wall mirror', 'floor mirror', 'vanity'],
  },

  // ============ JEWELRY (3 templates) ============
  {
    id: 'watch-luxury',
    name: 'Watch',
    category: 'JEWELRY',
    subCategory: 'Watches',
    description: 'Wristwatch (dress, sport, luxury)',
    valueRange: { low: 100, typical: 500, high: 15000 },
    commonLocations: ['Bedroom', 'Closet', 'Safe'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber', 'material'],
    features: ['Automatic', 'Quartz', 'Chronograph', 'Dive'],
    keywords: ['watch', 'rolex', 'omega', 'seiko', 'tag heuer', 'citizen'],
  },
  {
    id: 'ring',
    name: 'Ring',
    category: 'JEWELRY',
    subCategory: 'Rings',
    description: 'Ring (engagement, wedding, fashion)',
    valueRange: { low: 100, typical: 1000, high: 20000 },
    commonLocations: ['Bedroom', 'Safe', 'Jewelry Box'],
    defaultCondition: 'good',
    fieldsToCapture: ['material', 'gemstone', 'size'],
    features: ['Diamond', 'Gold', 'Platinum', 'Silver', 'Engagement'],
    keywords: ['ring', 'engagement ring', 'wedding band', 'diamond'],
  },
  {
    id: 'necklace',
    name: 'Necklace',
    category: 'JEWELRY',
    subCategory: 'Necklaces',
    description: 'Necklace or pendant',
    valueRange: { low: 50, typical: 400, high: 5000 },
    commonLocations: ['Bedroom', 'Jewelry Box', 'Safe'],
    defaultCondition: 'good',
    fieldsToCapture: ['material', 'length', 'pendant'],
    features: ['Gold', 'Silver', 'Pearl', 'Diamond', 'Pendant'],
    keywords: ['necklace', 'pendant', 'chain', 'pearl', 'gold chain'],
  },

  // ============ MUSICAL INSTRUMENTS (3 templates) ============
  {
    id: 'guitar',
    name: 'Guitar',
    category: 'MUSIC',
    subCategory: 'String Instruments',
    description: 'Acoustic or electric guitar',
    valueRange: { low: 100, typical: 500, high: 3000 },
    commonLocations: ['Bedroom', 'Living Room', 'Music Room'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'serialNumber'],
    features: ['Acoustic', 'Electric', 'Classical', 'Bass'],
    keywords: ['guitar', 'fender', 'gibson', 'martin', 'taylor', 'acoustic', 'electric'],
  },
  {
    id: 'keyboard-piano',
    name: 'Keyboard / Piano',
    category: 'MUSIC',
    subCategory: 'Keyboard Instruments',
    description: 'Digital keyboard or piano',
    valueRange: { low: 100, typical: 600, high: 5000 },
    commonLocations: ['Living Room', 'Music Room', 'Bedroom'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'keys'],
    features: ['Digital', 'Weighted Keys', 'Portable', 'Stage'],
    keywords: ['keyboard', 'piano', 'digital piano', 'yamaha', 'roland', 'casio'],
  },
  {
    id: 'amplifier',
    name: 'Guitar/Bass Amplifier',
    category: 'MUSIC',
    subCategory: 'Amplifiers',
    description: 'Guitar or bass amplifier',
    valueRange: { low: 100, typical: 400, high: 2000 },
    commonLocations: ['Music Room', 'Garage', 'Bedroom'],
    defaultCondition: 'good',
    fieldsToCapture: ['brand', 'model', 'wattage'],
    features: ['Tube', 'Solid State', 'Combo', 'Head'],
    keywords: ['amplifier', 'amp', 'fender', 'marshall', 'vox', 'orange'],
  },
];

/**
 * ItemTemplateService
 * Manages item templates for quick capture and AI-assisted item creation
 */
export class ItemTemplateService {
  constructor(private db: Database) {}

  /**
   * Get all templates, optionally filtered by category
   */
  getTemplates(category?: keyof typeof CATEGORY_TAXONOMY): ItemTemplate[] {
    if (category) {
      return ITEM_TEMPLATES.filter((t) => t.category === category);
    }
    return ITEM_TEMPLATES;
  }

  /**
   * Get a single template by ID
   */
  getTemplateById(id: string): ItemTemplate | undefined {
    return ITEM_TEMPLATES.find((t) => t.id === id);
  }

  /**
   * Get templates organized by category for UI display
   */
  getTemplatesByCategory(): Record<string, ItemTemplate[]> {
    const byCategory: Record<string, ItemTemplate[]> = {};

    for (const template of ITEM_TEMPLATES) {
      const categoryName = CATEGORY_TAXONOMY[template.category];
      if (!byCategory[categoryName]) {
        byCategory[categoryName] = [];
      }
      byCategory[categoryName].push(template);
    }

    return byCategory;
  }

  /**
   * Search templates by name or keywords
   */
  searchTemplates(query: string): ItemTemplate[] {
    const lowerQuery = query.toLowerCase();
    return ITEM_TEMPLATES.filter(
      (t) =>
        t.name.toLowerCase().includes(lowerQuery) ||
        t.keywords.some((k) => k.includes(lowerQuery)) ||
        (t.subCategory && t.subCategory.toLowerCase().includes(lowerQuery))
    );
  }

  /**
   * Find best matching template for AI-detected item
   * Returns matches sorted by confidence
   */
  findMatchingTemplates(
    itemName: string,
    category?: string,
    features?: string[]
  ): TemplateMatch[] {
    const lowerName = itemName.toLowerCase();
    const lowerFeatures = features?.map((f) => f.toLowerCase()) || [];

    const matches: TemplateMatch[] = [];

    for (const template of ITEM_TEMPLATES) {
      let confidence = 0;
      const matchedKeywords: string[] = [];

      // Check keyword matches
      for (const keyword of template.keywords) {
        if (lowerName.includes(keyword)) {
          confidence += 0.3;
          matchedKeywords.push(keyword);
        }
      }

      // Check name similarity
      if (lowerName.includes(template.name.toLowerCase())) {
        confidence += 0.4;
        matchedKeywords.push(template.name);
      }

      // Check category match
      if (category) {
        const templateCategoryName = CATEGORY_TAXONOMY[template.category].toLowerCase();
        if (category.toLowerCase() === templateCategoryName ||
            category.toLowerCase() === template.category.toLowerCase()) {
          confidence += 0.2;
        }
      }

      // Check feature matches
      if (template.features && lowerFeatures.length > 0) {
        const templateFeatures = template.features.map((f) => f.toLowerCase());
        const featureMatches = lowerFeatures.filter((f) =>
          templateFeatures.some((tf) => tf.includes(f) || f.includes(tf))
        );
        confidence += featureMatches.length * 0.1;
      }

      if (confidence > 0.2) {
        matches.push({
          template,
          confidence: Math.min(confidence, 1),
          matchedKeywords,
        });
      }
    }

    // Sort by confidence descending
    return matches.sort((a, b) => b.confidence - a.confidence);
  }

  /**
   * Get default values from template, adjusted for user's typical price range
   */
  getTemplateDefaults(
    template: ItemTemplate,
    userPriceMultiplier?: number
  ): {
    name: string;
    category: string;
    subCategory?: string;
    value?: number;
    condition: string;
  } {
    // Use typical value, adjusted by user's price multiplier if provided
    const value = userPriceMultiplier
      ? Math.round(template.valueRange.typical * userPriceMultiplier)
      : template.valueRange.typical;

    return {
      name: template.name,
      category: CATEGORY_TAXONOMY[template.category],
      subCategory: template.subCategory,
      value,
      condition: template.defaultCondition,
    };
  }

  /**
   * Calculate user's typical price multiplier based on their inventory
   * Compares their actual item values to template typical values
   * AI-CAP-002: Template values adjust to user's typical price range
   */
  async calculateUserPriceMultiplier(userId: string): Promise<number | undefined> {
    try {
      // Get user's items with values, grouped by category
      const userItems = await this.db
        .select({
          category: items.category,
          avgValue: sql<number>`AVG(CAST(${items.value} AS DECIMAL))`,
          count: sql<number>`COUNT(*)`,
        })
        .from(items)
        .where(
          and(
            eq(items.userId, userId),
            isNotNull(items.value),
            isNotNull(items.category)
          )
        )
        .groupBy(items.category);

      if (userItems.length === 0) {
        return undefined; // No items with values, use defaults
      }

      // Calculate multiplier by comparing user values to template typical values
      let totalRatio = 0;
      let matchCount = 0;

      for (const userCategory of userItems) {
        if (!userCategory.category || !userCategory.avgValue || userCategory.count < 2) {
          continue;
        }

        // Find templates matching this category
        const matchingTemplates = ITEM_TEMPLATES.filter((t) => {
          const templateCategoryName = CATEGORY_TAXONOMY[t.category];
          return (
            templateCategoryName.toLowerCase() === userCategory.category?.toLowerCase() ||
            t.category.toLowerCase() === userCategory.category?.toLowerCase()
          );
        });

        if (matchingTemplates.length > 0) {
          // Calculate average template typical value for this category
          const avgTemplateValue =
            matchingTemplates.reduce((sum, t) => sum + t.valueRange.typical, 0) /
            matchingTemplates.length;

          // Calculate ratio (user's avg value / template typical value)
          const ratio = Number(userCategory.avgValue) / avgTemplateValue;
          totalRatio += ratio;
          matchCount++;
        }
      }

      if (matchCount === 0) {
        return undefined;
      }

      // Return average ratio, clamped to reasonable bounds (0.25x to 4x)
      const multiplier = totalRatio / matchCount;
      return Math.max(0.25, Math.min(4, multiplier));
    } catch {
      return undefined;
    }
  }

  /**
   * Get suggested templates based on user's most frequently added item types
   * AI-CAP-002: Templates learn from user's inventory (if you have 3 TVs, suggest TV template)
   * Returns top templates the user might want to add next
   */
  async getSuggestedTemplates(
    userId: string,
    limit: number = 5
  ): Promise<ItemTemplate[]> {
    try {
      // Get user's most common categories
      const topCategories = await this.db
        .select({
          category: items.category,
          count: sql<number>`COUNT(*)`,
        })
        .from(items)
        .where(
          and(
            eq(items.userId, userId),
            isNotNull(items.category)
          )
        )
        .groupBy(items.category)
        .orderBy(sql`COUNT(*) DESC`)
        .limit(10);

      // Find templates matching user's top categories
      const suggestedTemplates: ItemTemplate[] = [];
      const usedTemplateIds = new Set<string>();

      for (const cat of topCategories) {
        if (!cat.category) continue;

        // Find templates matching this category
        const matching = ITEM_TEMPLATES.filter((t) => {
          if (usedTemplateIds.has(t.id)) return false;
          const templateCategoryName = CATEGORY_TAXONOMY[t.category];
          return (
            templateCategoryName.toLowerCase() === cat.category?.toLowerCase() ||
            t.category.toLowerCase() === cat.category?.toLowerCase()
          );
        });

        // Add top match from this category
        if (matching.length > 0) {
          suggestedTemplates.push(matching[0]);
          usedTemplateIds.add(matching[0].id);
        }

        if (suggestedTemplates.length >= limit) break;
      }

      // If we don't have enough, fill with popular defaults
      if (suggestedTemplates.length < limit) {
        const popularIds = [
          'laptop',
          'smartphone',
          'tv-flatscreen',
          'sofa',
          'coffee-maker',
          'vacuum-cleaner',
          'microwave',
        ];

        for (const id of popularIds) {
          if (usedTemplateIds.has(id)) continue;
          const template = this.getTemplateById(id);
          if (template) {
            suggestedTemplates.push(template);
            usedTemplateIds.add(id);
          }
          if (suggestedTemplates.length >= limit) break;
        }
      }

      return suggestedTemplates.slice(0, limit);
    } catch {
      // Fallback to popular templates on error
      const popularIds = [
        'laptop',
        'smartphone',
        'tv-flatscreen',
        'sofa',
        'coffee-maker',
      ];
      return popularIds
        .map((id) => this.getTemplateById(id))
        .filter((t): t is ItemTemplate => t !== undefined)
        .slice(0, limit);
    }
  }

  /**
   * Get count of templates by category (for UI stats)
   */
  getTemplateCounts(): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const template of ITEM_TEMPLATES) {
      const categoryName = CATEGORY_TAXONOMY[template.category];
      counts[categoryName] = (counts[categoryName] || 0) + 1;
    }
    return counts;
  }
}
