import { Database } from '@/db/client';
import { items, homes, rooms, storageUnits, boxes } from '@/db/schema';
import { eq } from 'drizzle-orm';

/**
 * Inventory Service
 * Handles CRUD operations for items, rooms, homes, storage units, and boxes
 */
export class InventoryService {
  constructor(private db: Database) {}

  // Items
  async createItem(data: typeof items.$inferInsert) {
    const [item] = await this.db.insert(items).values(data).returning();
    return item;
  }

  async getItem(id: string) {
    return await this.db.query.items.findFirst({
      where: eq(items.id, id),
    });
  }

  async getUserItems(userId: string) {
    return await this.db.query.items.findMany({
      where: eq(items.userId, userId),
    });
  }

  async updateItem(id: string, data: Partial<typeof items.$inferInsert>) {
    const [updated] = await this.db
      .update(items)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(items.id, id))
      .returning();
    return updated;
  }

  async deleteItem(id: string) {
    await this.db.delete(items).where(eq(items.id, id));
  }

  // Homes
  async createHome(data: typeof homes.$inferInsert) {
    const [home] = await this.db.insert(homes).values(data).returning();
    return home;
  }

  async getUserHomes(userId: string) {
    return await this.db.query.homes.findMany({
      where: eq(homes.userId, userId),
      with: { rooms: true },
    });
  }

  // Storage units
  async createStorageUnit(data: typeof storageUnits.$inferInsert) {
    const [unit] = await this.db.insert(storageUnits).values(data).returning();
    return unit;
  }

  async getUserStorageUnits(userId: string) {
    return await this.db.query.storageUnits.findMany({
      where: eq(storageUnits.userId, userId),
      with: { boxes: true },
    });
  }
}
