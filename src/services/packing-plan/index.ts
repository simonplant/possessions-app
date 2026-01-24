import { Database } from '@/db/client';
import { areas, containers, items, movingProjects } from '@/db/schema';
import { eq, and, count } from 'drizzle-orm';
import { jsPDF } from 'jspdf';
import 'jspdf-autotable';

// Extend jsPDF type for autotable
declare module 'jspdf' {
  interface jsPDF {
    autoTable: (options: {
      head?: string[][];
      body?: (string | number)[][];
      startY?: number;
      margin?: { left?: number; right?: number; top?: number; bottom?: number };
      styles?: Record<string, unknown>;
      headStyles?: Record<string, unknown>;
      columnStyles?: Record<number, Record<string, unknown>>;
      theme?: string;
      didDrawPage?: (data: { pageNumber: number; pageCount: number }) => void;
    }) => jsPDF;
    lastAutoTable: {
      finalY: number;
    };
  }
}

/**
 * Pack priority levels (1 = pack first, 5 = pack last)
 * Lower numbers should be packed earlier
 */
export type PackPriority = 1 | 2 | 3 | 4 | 5;

/**
 * Pack priority descriptions
 */
export const PACK_PRIORITY_LABELS: Record<PackPriority, string> = {
  1: 'Pack First (rarely used items)',
  2: 'Pack Early (seasonal/storage items)',
  3: 'Pack Mid (general items)',
  4: 'Pack Late (daily use items)',
  5: 'Pack Last (essentials)',
};

/**
 * Packing state stored in moving project notes
 */
export interface PackingPlanState {
  areaPriorities: Record<string, PackPriority>; // areaId -> priority
  completedAreas: string[]; // array of completed areaIds
  lastUpdated: string; // ISO timestamp
}

/**
 * Area packing info for a room/area
 */
export interface AreaPackingInfo {
  id: string;
  name: string;
  type: string | null;
  floor: string | null;
  packPriority: PackPriority;
  itemCount: number;
  packedItemCount: number;
  containerCount: number;
  estimatedBoxes: number;
  isComplete: boolean;
  progressPercent: number;
}

/**
 * Packing plan for a moving project
 */
export interface PackingPlan {
  projectId: string;
  projectName: string;
  locationId: string;
  locationName: string;
  areas: AreaPackingInfo[];
  totalItems: number;
  totalPacked: number;
  overallProgress: number;
  generatedAt: Date;
}

/**
 * Checklist item for packing
 */
export interface PackingChecklistItem {
  areaId: string;
  areaName: string;
  packPriority: PackPriority;
  items: {
    id: string;
    name: string;
    category: string | null;
    isPacked: boolean;
    containerName: string | null;
  }[];
  isComplete: boolean;
}

/**
 * PackingPlanService
 *
 * Generates packing plans based on rooms/areas with priorities.
 * Features:
 * - Room-by-room packing strategy
 * - Pack priority assignment (1=pack first, 5=pack last/essentials)
 * - Container count estimation per room
 * - Printable PDF checklist
 * - Progress tracking by room
 */
export class PackingPlanService {
  constructor(private db: Database) {}

  // ========================================
  // Packing State Management
  // ========================================

  /**
   * Parse packing state from project notes
   */
  private parsePackingState(notes: string | null): PackingPlanState {
    if (!notes) {
      return {
        areaPriorities: {},
        completedAreas: [],
        lastUpdated: new Date().toISOString(),
      };
    }

    try {
      const parsed = JSON.parse(notes);
      if (parsed.packingPlan) {
        return parsed.packingPlan;
      }
      return {
        areaPriorities: {},
        completedAreas: [],
        lastUpdated: new Date().toISOString(),
      };
    } catch {
      return {
        areaPriorities: {},
        completedAreas: [],
        lastUpdated: new Date().toISOString(),
      };
    }
  }

  /**
   * Save packing state to project notes
   */
  private async savePackingState(projectId: string, state: PackingPlanState): Promise<void> {
    const project = await this.db.query.movingProjects.findFirst({
      where: eq(movingProjects.id, projectId),
    });

    let existingNotes: Record<string, unknown> = {};
    if (project?.notes) {
      try {
        existingNotes = JSON.parse(project.notes);
      } catch {
        // If notes aren't JSON, start fresh
      }
    }

    const updatedNotes = {
      ...existingNotes,
      packingPlan: {
        ...state,
        lastUpdated: new Date().toISOString(),
      },
    };

    await this.db
      .update(movingProjects)
      .set({
        notes: JSON.stringify(updatedNotes),
        updatedAt: new Date(),
      })
      .where(eq(movingProjects.id, projectId));
  }

  // ========================================
  // Packing Plan Generation
  // ========================================

  /**
   * Generate a packing plan for a moving project
   */
  async generatePackingPlan(projectId: string): Promise<PackingPlan> {
    // Get the project with location info
    const project = await this.db.query.movingProjects.findFirst({
      where: eq(movingProjects.id, projectId),
      with: {
        fromLocation: true,
      },
    });

    if (!project) {
      throw new Error('Project not found');
    }

    if (!project.fromLocationId) {
      throw new Error('Project has no source location');
    }

    const packingState = this.parsePackingState(project.notes);

    // Get all areas at the source location
    const locationAreas = await this.db.query.areas.findMany({
      where: eq(areas.locationId, project.fromLocationId),
    });

    // Get item counts and packed counts per area
    const areaPackingInfo: AreaPackingInfo[] = [];
    let totalItems = 0;
    let totalPacked = 0;

    for (const area of locationAreas) {
      // Count items in this area
      const [itemCountResult] = await this.db
        .select({ count: count() })
        .from(items)
        .where(eq(items.currentAreaId, area.id));
      const itemCount = itemCountResult?.count ?? 0;

      // Count packed items in this area
      const [packedCountResult] = await this.db
        .select({ count: count() })
        .from(items)
        .where(and(eq(items.currentAreaId, area.id), eq(items.state, 'PACKED')));
      const packedItemCount = packedCountResult?.count ?? 0;

      // Count containers in this area
      const [containerCountResult] = await this.db
        .select({ count: count() })
        .from(containers)
        .where(eq(containers.currentAreaId, area.id));
      const containerCount = containerCountResult?.count ?? 0;

      // Get or assign priority (default to 3 - middle priority)
      const packPriority = (packingState.areaPriorities[area.id] ?? 3) as PackPriority;
      const isComplete = packingState.completedAreas.includes(area.id);

      // Estimate boxes needed: ~5 items per box
      const estimatedBoxes = Math.max(1, Math.ceil(itemCount / 5));

      // Calculate progress
      const progressPercent = itemCount > 0 ? Math.round((packedItemCount / itemCount) * 100) : 0;

      areaPackingInfo.push({
        id: area.id,
        name: area.name,
        type: area.type,
        floor: area.floor,
        packPriority,
        itemCount,
        packedItemCount,
        containerCount,
        estimatedBoxes,
        isComplete,
        progressPercent,
      });

      totalItems += itemCount;
      totalPacked += packedItemCount;
    }

    // Sort by pack priority (lowest first = pack first)
    areaPackingInfo.sort((a, b) => a.packPriority - b.packPriority);

    const overallProgress = totalItems > 0 ? Math.round((totalPacked / totalItems) * 100) : 0;

    return {
      projectId,
      projectName: project.name,
      locationId: project.fromLocationId,
      locationName: project.fromLocation?.name ?? 'Unknown Location',
      areas: areaPackingInfo,
      totalItems,
      totalPacked,
      overallProgress,
      generatedAt: new Date(),
    };
  }

  // ========================================
  // Priority Management
  // ========================================

  /**
   * Set pack priority for an area
   */
  async setAreaPriority(
    projectId: string,
    areaId: string,
    priority: PackPriority
  ): Promise<void> {
    const project = await this.db.query.movingProjects.findFirst({
      where: eq(movingProjects.id, projectId),
    });

    if (!project) {
      throw new Error('Project not found');
    }

    const state = this.parsePackingState(project.notes);
    state.areaPriorities[areaId] = priority;
    await this.savePackingState(projectId, state);
  }

  /**
   * Set pack priorities for multiple areas at once
   */
  async setAreaPriorities(
    projectId: string,
    priorities: Record<string, PackPriority>
  ): Promise<void> {
    const project = await this.db.query.movingProjects.findFirst({
      where: eq(movingProjects.id, projectId),
    });

    if (!project) {
      throw new Error('Project not found');
    }

    const state = this.parsePackingState(project.notes);
    state.areaPriorities = { ...state.areaPriorities, ...priorities };
    await this.savePackingState(projectId, state);
  }

  // ========================================
  // Progress Tracking
  // ========================================

  /**
   * Mark a room as completely packed
   */
  async markAreaComplete(projectId: string, areaId: string): Promise<void> {
    const project = await this.db.query.movingProjects.findFirst({
      where: eq(movingProjects.id, projectId),
    });

    if (!project) {
      throw new Error('Project not found');
    }

    const state = this.parsePackingState(project.notes);
    if (!state.completedAreas.includes(areaId)) {
      state.completedAreas.push(areaId);
    }
    await this.savePackingState(projectId, state);
  }

  /**
   * Unmark a room as complete
   */
  async markAreaIncomplete(projectId: string, areaId: string): Promise<void> {
    const project = await this.db.query.movingProjects.findFirst({
      where: eq(movingProjects.id, projectId),
    });

    if (!project) {
      throw new Error('Project not found');
    }

    const state = this.parsePackingState(project.notes);
    state.completedAreas = state.completedAreas.filter((id) => id !== areaId);
    await this.savePackingState(projectId, state);
  }

  /**
   * Get packing progress for a project
   */
  async getPackingProgress(projectId: string): Promise<{
    areasComplete: number;
    totalAreas: number;
    itemsPacked: number;
    totalItems: number;
    overallPercent: number;
  }> {
    const plan = await this.generatePackingPlan(projectId);

    const areasComplete = plan.areas.filter((a) => a.isComplete).length;

    return {
      areasComplete,
      totalAreas: plan.areas.length,
      itemsPacked: plan.totalPacked,
      totalItems: plan.totalItems,
      overallPercent: plan.overallProgress,
    };
  }

  // ========================================
  // Checklist Generation
  // ========================================

  /**
   * Generate a packing checklist organized by room
   */
  async generateChecklist(projectId: string): Promise<PackingChecklistItem[]> {
    const project = await this.db.query.movingProjects.findFirst({
      where: eq(movingProjects.id, projectId),
      with: {
        fromLocation: true,
      },
    });

    if (!project || !project.fromLocationId) {
      throw new Error('Project not found or has no source location');
    }

    const packingState = this.parsePackingState(project.notes);

    // Get all areas at the source location
    const locationAreas = await this.db.query.areas.findMany({
      where: eq(areas.locationId, project.fromLocationId),
    });

    const checklist: PackingChecklistItem[] = [];

    for (const area of locationAreas) {
      // Get items in this area with their container info
      const areaItems = await this.db.query.items.findMany({
        where: eq(items.currentAreaId, area.id),
        with: {
          currentContainer: true,
        },
        orderBy: (items, { asc }) => [asc(items.name)],
      });

      const packPriority = (packingState.areaPriorities[area.id] ?? 3) as PackPriority;
      const isComplete = packingState.completedAreas.includes(area.id);

      checklist.push({
        areaId: area.id,
        areaName: area.name,
        packPriority,
        items: areaItems.map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          isPacked: item.state === 'PACKED',
          containerName: item.currentContainer?.name ?? null,
        })),
        isComplete,
      });
    }

    // Sort by pack priority (lowest first = pack first)
    checklist.sort((a, b) => a.packPriority - b.packPriority);

    return checklist;
  }

  // ========================================
  // PDF Generation
  // ========================================

  /**
   * Generate a printable PDF packing checklist
   */
  async generatePDFChecklist(projectId: string): Promise<ArrayBuffer> {
    const plan = await this.generatePackingPlan(projectId);
    const checklist = await this.generateChecklist(projectId);

    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 15;

    // === COVER PAGE ===
    // Title
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text('Packing Checklist', pageWidth / 2, 40, { align: 'center' });

    // Project info
    doc.setFontSize(14);
    doc.setFont('helvetica', 'normal');
    doc.text(plan.projectName, pageWidth / 2, 55, { align: 'center' });

    doc.setFontSize(11);
    doc.setTextColor(100, 100, 100);
    doc.text(`From: ${plan.locationName}`, pageWidth / 2, 65, { align: 'center' });
    doc.text(
      `Generated: ${this.formatDate(plan.generatedAt)}`,
      pageWidth / 2,
      72,
      { align: 'center' }
    );
    doc.setTextColor(0, 0, 0);

    // Summary box
    const boxY = 85;
    doc.setDrawColor(229, 231, 235);
    doc.setFillColor(249, 250, 251);
    doc.roundedRect(margin, boxY, pageWidth - margin * 2, 40, 3, 3, 'FD');

    // Summary stats
    const colWidth = (pageWidth - margin * 2) / 3;
    const statsY = boxY + 18;

    // Rooms
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(plan.areas.length.toString(), margin + colWidth / 2, statsY, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Rooms', margin + colWidth / 2, statsY + 8, { align: 'center' });

    // Items
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(plan.totalItems.toString(), margin + colWidth + colWidth / 2, statsY, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Items', margin + colWidth + colWidth / 2, statsY + 8, { align: 'center' });

    // Boxes (estimated)
    const totalBoxes = plan.areas.reduce((sum, a) => sum + a.estimatedBoxes, 0);
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(20);
    doc.setFont('helvetica', 'bold');
    doc.text(`~${totalBoxes}`, margin + colWidth * 2 + colWidth / 2, statsY, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Est. Boxes', margin + colWidth * 2 + colWidth / 2, statsY + 8, { align: 'center' });
    doc.setTextColor(0, 0, 0);

    // Packing order summary
    let currentY = boxY + 55;
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('Packing Order', margin, currentY);
    currentY += 8;

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    for (const area of plan.areas) {
      const priorityLabel = PACK_PRIORITY_LABELS[area.packPriority];
      const checkbox = area.isComplete ? '☑' : '☐';
      doc.text(
        `${checkbox} ${area.name} - ${area.itemCount} items (~${area.estimatedBoxes} boxes) - ${priorityLabel}`,
        margin + 5,
        currentY
      );
      currentY += 6;
      if (currentY > pageHeight - 30) break;
    }

    // Footer
    this.addPageFooter(doc, pageWidth, pageHeight, margin);

    // === ROOM PAGES ===
    for (const room of checklist) {
      if (room.items.length === 0) continue;

      doc.addPage();

      // Room header
      doc.setFontSize(16);
      doc.setFont('helvetica', 'bold');
      doc.text(room.areaName, margin, margin + 5);

      // Priority badge
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 100, 100);
      doc.text(`Priority ${room.packPriority}: ${PACK_PRIORITY_LABELS[room.packPriority]}`, margin, margin + 12);
      doc.text(`${room.items.length} items`, margin, margin + 18);
      doc.setTextColor(0, 0, 0);

      // Items table with checkboxes
      const tableHead = [['☐', 'Item', 'Category', 'Container']];
      const tableBody = room.items.map((item) => [
        item.isPacked ? '☑' : '☐',
        item.name,
        item.category ?? '-',
        item.containerName ?? '-',
      ]);

      doc.autoTable({
        head: tableHead,
        body: tableBody,
        startY: margin + 25,
        margin: { left: margin, right: margin },
        styles: {
          fontSize: 9,
          cellPadding: 3,
        },
        headStyles: {
          fillColor: [59, 130, 246],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 65 },
          2: { cellWidth: 40 },
          3: { cellWidth: 50 },
        },
        theme: 'striped',
        didDrawPage: () => {
          this.addPageFooter(doc, pageWidth, pageHeight, margin);
        },
      });
    }

    return doc.output('arraybuffer');
  }

  /**
   * Format date for display
   */
  private formatDate(date: Date): string {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  }

  /**
   * Add page footer
   */
  private addPageFooter(
    doc: jsPDF,
    pageWidth: number,
    pageHeight: number,
    margin: number
  ): void {
    const footerY = pageHeight - 10;

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(150, 150, 150);

    const pageNumber = doc.getCurrentPageInfo().pageNumber;
    doc.text(`Page ${pageNumber}`, pageWidth / 2, footerY, { align: 'center' });
    doc.text('Possessions App - Packing Checklist', margin, footerY);

    doc.setTextColor(0, 0, 0);
  }

  // ========================================
  // Container Estimation
  // ========================================

  /**
   * Estimate containers needed for a specific area
   */
  async estimateContainersForArea(areaId: string): Promise<{
    areaId: string;
    areaName: string;
    itemCount: number;
    estimatedBoxes: {
      small: number;
      medium: number;
      large: number;
      total: number;
    };
  }> {
    const area = await this.db.query.areas.findFirst({
      where: eq(areas.id, areaId),
    });

    if (!area) {
      throw new Error('Area not found');
    }

    // Count items
    const [result] = await this.db
      .select({ count: count() })
      .from(items)
      .where(eq(items.currentAreaId, areaId));
    const itemCount = result?.count ?? 0;

    // Estimate boxes: ~5 items per box
    // Distribution: 30% small, 40% medium, 30% large
    const totalBoxes = Math.max(1, Math.ceil(itemCount / 5));
    const small = Math.ceil(totalBoxes * 0.3);
    const medium = Math.ceil(totalBoxes * 0.4);
    const large = Math.ceil(totalBoxes * 0.3);

    return {
      areaId,
      areaName: area.name,
      itemCount,
      estimatedBoxes: {
        small,
        medium,
        large,
        total: small + medium + large,
      },
    };
  }
}
