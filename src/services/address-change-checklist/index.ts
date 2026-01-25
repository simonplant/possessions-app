import { Database } from '@/db/client';
import { movingProjects } from '@/db/schema/moving-projects';
import { eq, and } from 'drizzle-orm';

/**
 * Address change task types
 */
export type AddressChangeType =
  | 'usps'
  | 'dmv'
  | 'voter'
  | 'bank'
  | 'insurance'
  | 'utility'
  | 'employer'
  | 'custom';

export type AddressChangePriority = 'critical' | 'high' | 'medium' | 'low';

/**
 * An address change checklist item
 */
export interface AddressChangeItem {
  id: string;
  type: AddressChangeType;
  title: string;
  description?: string;
  priority: AddressChangePriority;
  externalUrl?: string;
  externalLinkLabel?: string;
  isCompleted: boolean;
  completedAt?: Date;
  notes?: string;
  stateSpecific?: boolean;
}

/**
 * Complete address change checklist for a move
 */
export interface AddressChangeChecklist {
  projectId: string;
  projectName: string;
  moveDate?: string;
  fromLocation?: { id: string; name: string };
  toLocation?: { id: string; name: string };
  items: AddressChangeItem[];
  completedCount: number;
  totalCount: number;
  progress: number;
}

/**
 * Pagination options
 */
export interface PaginationOptions {
  page?: number;
  limit?: number;
}

/**
 * Paginated response
 */
export interface PaginatedAddressChangeChecklist extends AddressChangeChecklist {
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
    hasMore: boolean;
  };
}

/**
 * AddressChangeChecklistService
 *
 * Generates and manages address change checklists for moving projects:
 * - USPS change of address
 * - DMV/vehicle registration updates
 * - Voter registration updates
 * - Financial institutions
 * - Insurance companies
 * - Utilities
 * - Employer/benefits
 * - Custom items
 */
export class AddressChangeChecklistService {
  constructor(private db: Database) {}

  /**
   * Generate an address change checklist from a project
   */
  async generateChecklist(
    projectId: string,
    userId: string,
    options?: PaginationOptions
  ): Promise<PaginatedAddressChangeChecklist> {
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
      with: {
        fromLocation: true,
        toLocation: true,
      },
    });

    if (!project) {
      return this.createEmptyPaginatedChecklist(projectId, options);
    }

    const items: AddressChangeItem[] = [];

    // 1. USPS Change of Address (Critical - most important)
    items.push({
      id: `usps-forward-${projectId}`,
      type: 'usps',
      title: 'USPS Change of Address',
      description:
        'File official mail forwarding with USPS. Forwards mail for 12 months. Complete online for $1.10 verification fee.',
      priority: 'critical',
      externalUrl: 'https://moversguide.usps.com/mgo/disclaimer',
      externalLinkLabel: 'Start USPS Change',
      isCompleted: false,
    });

    // 2. DMV & Vehicle Registration
    items.push({
      id: `dmv-license-${projectId}`,
      type: 'dmv',
      title: 'Update Driver License Address',
      description:
        'Update your address with your state DMV. Many states require this within 10-30 days of moving.',
      priority: 'critical',
      externalUrl: 'https://www.dmv.org/change-of-address.php',
      externalLinkLabel: 'Find Your State DMV',
      isCompleted: false,
      stateSpecific: true,
    });

    items.push({
      id: `dmv-registration-${projectId}`,
      type: 'dmv',
      title: 'Update Vehicle Registration',
      description:
        'Update vehicle registration address. If moving to a new state, may need to re-register vehicle.',
      priority: 'high',
      externalUrl: 'https://www.dmv.org/vehicle-registration.php',
      externalLinkLabel: 'Vehicle Registration Info',
      isCompleted: false,
      stateSpecific: true,
    });

    // 3. Voter Registration
    items.push({
      id: `voter-registration-${projectId}`,
      type: 'voter',
      title: 'Update Voter Registration',
      description:
        'Register to vote at your new address. Most states allow online registration or updates.',
      priority: 'high',
      externalUrl: 'https://vote.gov/',
      externalLinkLabel: 'Register to Vote',
      isCompleted: false,
      stateSpecific: true,
    });

    // 4. Financial Institutions
    items.push({
      id: `bank-primary-${projectId}`,
      type: 'bank',
      title: 'Update Bank Account Address',
      description:
        'Update your primary bank account address for statements, cards, and tax documents.',
      priority: 'high',
      isCompleted: false,
    });

    items.push({
      id: `bank-credit-cards-${projectId}`,
      type: 'bank',
      title: 'Update Credit Card Addresses',
      description: 'Update billing address for all credit cards to avoid declined transactions.',
      priority: 'high',
      isCompleted: false,
    });

    items.push({
      id: `bank-investment-${projectId}`,
      type: 'bank',
      title: 'Update Investment Account Addresses',
      description:
        'Update addresses for 401k, IRA, brokerage accounts, and other investment accounts.',
      priority: 'medium',
      isCompleted: false,
    });

    // 5. Insurance
    items.push({
      id: `insurance-auto-${projectId}`,
      type: 'insurance',
      title: 'Update Auto Insurance',
      description:
        'Notify auto insurance of address change. Rates may change based on new location.',
      priority: 'critical',
      isCompleted: false,
    });

    items.push({
      id: `insurance-home-${projectId}`,
      type: 'insurance',
      title: 'Update Homeowners/Renters Insurance',
      description:
        'Update or get new homeowners/renters insurance for your new address. Cancel old policy.',
      priority: 'critical',
      isCompleted: false,
    });

    items.push({
      id: `insurance-health-${projectId}`,
      type: 'insurance',
      title: 'Update Health Insurance',
      description:
        'Notify health insurance of address change. Network coverage may differ at new location.',
      priority: 'high',
      isCompleted: false,
    });

    items.push({
      id: `insurance-life-${projectId}`,
      type: 'insurance',
      title: 'Update Life Insurance',
      description: 'Update life insurance policy with new address.',
      priority: 'medium',
      isCompleted: false,
    });

    // 6. Utilities & Services
    items.push({
      id: `utility-electric-${projectId}`,
      type: 'utility',
      title: 'Set Up Electricity',
      description: 'Establish electricity service at new address. Schedule disconnect at old address.',
      priority: 'critical',
      isCompleted: false,
    });

    items.push({
      id: `utility-gas-${projectId}`,
      type: 'utility',
      title: 'Set Up Gas Service',
      description: 'Transfer or establish gas service. Schedule shutoff at old address if applicable.',
      priority: 'critical',
      isCompleted: false,
    });

    items.push({
      id: `utility-water-${projectId}`,
      type: 'utility',
      title: 'Set Up Water/Sewer',
      description: 'Establish water and sewer service at new address.',
      priority: 'critical',
      isCompleted: false,
    });

    items.push({
      id: `utility-internet-${projectId}`,
      type: 'utility',
      title: 'Set Up Internet/Cable',
      description: 'Transfer or establish internet and cable service at new address.',
      priority: 'high',
      isCompleted: false,
    });

    items.push({
      id: `utility-trash-${projectId}`,
      type: 'utility',
      title: 'Set Up Trash/Recycling',
      description: 'Register for trash and recycling pickup at new address.',
      priority: 'medium',
      isCompleted: false,
    });

    // 7. Employer & Benefits
    items.push({
      id: `employer-hr-${projectId}`,
      type: 'employer',
      title: 'Update Address with Employer',
      description: 'Notify HR/payroll of address change for W-2 and benefits documents.',
      priority: 'high',
      isCompleted: false,
    });

    items.push({
      id: `employer-401k-${projectId}`,
      type: 'employer',
      title: 'Update 401k/Retirement Plan Address',
      description: 'Update address with retirement plan administrator if separate from employer.',
      priority: 'medium',
      isCompleted: false,
    });

    items.push({
      id: `employer-hsa-${projectId}`,
      type: 'employer',
      title: 'Update HSA/FSA Address',
      description: 'Update Health Savings Account or Flexible Spending Account address.',
      priority: 'medium',
      isCompleted: false,
    });

    // 8. Additional Common Services
    items.push({
      id: `subscription-amazon-${projectId}`,
      type: 'custom',
      title: 'Update Amazon Delivery Address',
      description: 'Update default shipping address on Amazon and other online shopping accounts.',
      priority: 'medium',
      isCompleted: false,
    });

    items.push({
      id: `subscription-pharmacy-${projectId}`,
      type: 'custom',
      title: 'Transfer Pharmacy Prescriptions',
      description: 'Transfer prescriptions to a pharmacy near your new address.',
      priority: 'high',
      isCompleted: false,
    });

    items.push({
      id: `professional-doctor-${projectId}`,
      type: 'custom',
      title: 'Find New Healthcare Providers',
      description:
        'Research and select new doctors, dentists, and specialists near your new location.',
      priority: 'medium',
      isCompleted: false,
    });

    items.push({
      id: `legal-irs-${projectId}`,
      type: 'custom',
      title: 'Notify IRS of Address Change',
      description:
        'File Form 8822 or update address on next tax return. Important for refunds and notices.',
      priority: 'medium',
      externalUrl: 'https://www.irs.gov/forms-pubs/about-form-8822',
      externalLinkLabel: 'IRS Form 8822',
      isCompleted: false,
    });

    items.push({
      id: `professional-ssa-${projectId}`,
      type: 'custom',
      title: 'Update Social Security Records',
      description: 'Update your address with the Social Security Administration.',
      priority: 'medium',
      externalUrl: 'https://www.ssa.gov/myaccount/',
      externalLinkLabel: 'SSA My Account',
      isCompleted: false,
    });

    // Sort by priority
    items.sort((a, b) => {
      const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });

    const completedCount = items.filter((i) => i.isCompleted).length;

    const checklist: AddressChangeChecklist = {
      projectId: project.id,
      projectName: project.name,
      moveDate: project.moveDate || undefined,
      fromLocation: project.fromLocation
        ? { id: project.fromLocation.id, name: project.fromLocation.name }
        : undefined,
      toLocation: project.toLocation
        ? { id: project.toLocation.id, name: project.toLocation.name }
        : undefined,
      items,
      completedCount,
      totalCount: items.length,
      progress: items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0,
    };

    return this.paginateChecklist(checklist, options);
  }

  /**
   * Mark a checklist item as complete or incomplete
   */
  async updateItem(
    projectId: string,
    itemId: string,
    userId: string,
    updates: { isCompleted?: boolean; notes?: string }
  ): Promise<{ success: boolean }> {
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    if (!project) {
      return { success: false };
    }

    // Get current state
    const currentState = this.parseAddressChangeStateFromNotes(project.notes);
    const completedItems = new Set(currentState?.completedItemIds || []);
    const itemNotes = { ...(currentState?.itemNotes || {}) };

    // Update completion status
    if (updates.isCompleted !== undefined) {
      if (updates.isCompleted) {
        completedItems.add(itemId);
      } else {
        completedItems.delete(itemId);
      }
    }

    // Update notes
    if (updates.notes !== undefined) {
      if (updates.notes) {
        itemNotes[itemId] = updates.notes;
      } else {
        delete itemNotes[itemId];
      }
    }

    // Save state
    const success = await this.saveChecklistState(projectId, userId, {
      completedItemIds: Array.from(completedItems),
      itemNotes,
    });

    return { success };
  }

  /**
   * Get checklist state for persistence
   */
  async getChecklistState(
    projectId: string,
    userId: string
  ): Promise<{ completedItemIds: string[]; itemNotes: Record<string, string> } | null> {
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    if (!project) return null;

    return this.parseAddressChangeStateFromNotes(project.notes);
  }

  /**
   * Save checklist state
   */
  async saveChecklistState(
    projectId: string,
    userId: string,
    state: { completedItemIds: string[]; itemNotes: Record<string, string> }
  ): Promise<boolean> {
    const project = await this.db.query.movingProjects.findFirst({
      where: and(eq(movingProjects.id, projectId), eq(movingProjects.userId, userId)),
    });

    if (!project) return false;

    const stateMarker = `[ADDRESS_CHANGE_STATE:${JSON.stringify(state)}]`;

    let newNotes = project.notes || '';
    const marker = '[ADDRESS_CHANGE_STATE:';
    const startIdx = newNotes.indexOf(marker);

    if (startIdx !== -1) {
      // Find the end of the existing state by counting brackets
      const jsonStart = startIdx + marker.length;
      let bracketCount = 0;
      let jsonEnd = -1;

      for (let i = jsonStart; i < newNotes.length; i++) {
        const char = newNotes[i];
        if (char === '{' || char === '[') {
          bracketCount++;
        } else if (char === '}' || char === ']') {
          bracketCount--;
          if (bracketCount === 0) {
            jsonEnd = i + 2; // +2 to include the closing } and ]
            break;
          }
        }
      }

      if (jsonEnd !== -1) {
        newNotes = newNotes.substring(0, startIdx) + stateMarker + newNotes.substring(jsonEnd);
      } else {
        newNotes = newNotes ? `${newNotes}\n${stateMarker}` : stateMarker;
      }
    } else {
      newNotes = newNotes ? `${newNotes}\n${stateMarker}` : stateMarker;
    }

    await this.db
      .update(movingProjects)
      .set({ notes: newNotes, updatedAt: new Date() })
      .where(eq(movingProjects.id, projectId));

    return true;
  }

  /**
   * Apply saved state to checklist items
   */
  async applyChecklistState(
    checklist: AddressChangeChecklist,
    userId: string
  ): Promise<AddressChangeChecklist> {
    const state = await this.getChecklistState(checklist.projectId, userId);
    if (!state) return checklist;

    const updatedItems = checklist.items.map((item) => ({
      ...item,
      isCompleted: state.completedItemIds.includes(item.id) || item.isCompleted,
      notes: state.itemNotes[item.id] || item.notes,
    }));

    const completedCount = updatedItems.filter((i) => i.isCompleted).length;

    return {
      ...checklist,
      items: updatedItems,
      completedCount,
      progress:
        updatedItems.length > 0 ? Math.round((completedCount / updatedItems.length) * 100) : 0,
    };
  }

  /**
   * Get type labels for display
   */
  static getTypeLabels(): Record<AddressChangeType, string> {
    return {
      usps: 'USPS Mail Forwarding',
      dmv: 'DMV & Vehicle Registration',
      voter: 'Voter Registration',
      bank: 'Financial Institutions',
      insurance: 'Insurance',
      utility: 'Utilities & Services',
      employer: 'Employer & Benefits',
      custom: 'Other Updates',
    };
  }

  /**
   * Get type display order
   */
  static getTypeOrder(): AddressChangeType[] {
    return ['usps', 'dmv', 'voter', 'insurance', 'utility', 'bank', 'employer', 'custom'];
  }

  // ========================================
  // Private Helpers
  // ========================================

  private parseAddressChangeStateFromNotes(
    notes?: string | null
  ): { completedItemIds: string[]; itemNotes: Record<string, string> } | null {
    if (!notes) return null;

    const marker = '[ADDRESS_CHANGE_STATE:';
    const startIdx = notes.indexOf(marker);
    if (startIdx === -1) return null;

    const jsonStart = startIdx + marker.length;
    // Find the matching closing bracket by counting brackets
    let bracketCount = 0;
    let jsonEnd = -1;

    for (let i = jsonStart; i < notes.length; i++) {
      const char = notes[i];
      if (char === '{' || char === '[') {
        bracketCount++;
      } else if (char === '}' || char === ']') {
        bracketCount--;
        if (bracketCount === 0) {
          jsonEnd = i + 1;
          break;
        }
      }
    }

    if (jsonEnd === -1) return null;

    try {
      return JSON.parse(notes.substring(jsonStart, jsonEnd));
    } catch {
      return null;
    }
  }

  private createEmptyPaginatedChecklist(
    projectId: string,
    options?: PaginationOptions
  ): PaginatedAddressChangeChecklist {
    const page = options?.page || 1;
    const limit = options?.limit || 50;

    return {
      projectId,
      projectName: '',
      moveDate: undefined,
      items: [],
      completedCount: 0,
      totalCount: 0,
      progress: 0,
      pagination: {
        page,
        limit,
        totalItems: 0,
        totalPages: 0,
        hasMore: false,
      },
    };
  }

  private paginateChecklist(
    checklist: AddressChangeChecklist,
    options?: PaginationOptions
  ): PaginatedAddressChangeChecklist {
    const page = options?.page || 1;
    const limit = options?.limit || 50;
    const totalItems = checklist.items.length;
    const totalPages = Math.ceil(totalItems / limit);

    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit;
    const paginatedItems = checklist.items.slice(startIndex, endIndex);

    return {
      ...checklist,
      items: paginatedItems,
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
        hasMore: page < totalPages,
      },
    };
  }
}
