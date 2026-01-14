'use client';

import * as React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';

interface KeyboardShortcutsHelpProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ShortcutGroup {
  title: string;
  shortcuts: Array<{
    keys: string[];
    description: string;
  }>;
}

/**
 * Keyboard shortcuts help dialog.
 * Displays all available keyboard shortcuts organized by category.
 * Meets WCAG AC8: "Keyboard shortcuts documented and shown in UI (tooltips)"
 */
export function KeyboardShortcutsHelp({ open, onOpenChange }: KeyboardShortcutsHelpProps) {
  const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);
  const modKey = isMac ? '⌘' : 'Ctrl';

  const shortcutGroups: ShortcutGroup[] = [
    {
      title: 'Navigation',
      shortcuts: [
        { keys: [modKey, 'K'], description: 'Focus search' },
        { keys: ['g', 'h'], description: 'Go to Home' },
        { keys: ['g', 'i'], description: 'Go to Items' },
        { keys: ['g', 'p'], description: 'Go to Buildings' },
        { keys: ['g', 'c'], description: 'Go to Containers' },
        { keys: ['g', 's'], description: 'Go to Settings' },
      ],
    },
    {
      title: 'Actions',
      shortcuts: [
        { keys: ['Alt', 'N'], description: 'New item' },
        { keys: ['Tab'], description: 'Move to next element' },
        { keys: ['Shift', 'Tab'], description: 'Move to previous element' },
      ],
    },
    {
      title: 'Modals & Dialogs',
      shortcuts: [
        { keys: ['Escape'], description: 'Close modal/dialog' },
        { keys: ['Enter'], description: 'Confirm/Submit' },
        { keys: ['Space'], description: 'Activate button/checkbox' },
      ],
    },
    {
      title: 'Menus & Dropdowns',
      shortcuts: [
        { keys: ['↑', '↓'], description: 'Navigate menu items' },
        { keys: ['Enter'], description: 'Select menu item' },
        { keys: ['Escape'], description: 'Close menu' },
      ],
    },
    {
      title: 'Help',
      shortcuts: [
        { keys: [modKey, '/'], description: 'Show this help' },
        { keys: ['?'], description: 'Show this help' },
      ],
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-lg max-h-[80vh] overflow-y-auto"
        aria-describedby="keyboard-shortcuts-description"
      >
        <DialogHeader>
          <DialogTitle>Keyboard Shortcuts</DialogTitle>
          <DialogDescription id="keyboard-shortcuts-description">
            Use these keyboard shortcuts to navigate the app without a mouse.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 mt-4">
          {shortcutGroups.map((group) => (
            <div key={group.title}>
              <h3 className="text-sm font-semibold text-muted-foreground mb-3">{group.title}</h3>
              <ul className="space-y-2" role="list">
                {group.shortcuts.map((shortcut) => (
                  <li
                    key={`${shortcut.keys.join('-')}-${shortcut.description}`}
                    className="flex items-center justify-between py-1"
                    role="listitem"
                  >
                    <span className="text-sm">{shortcut.description}</span>
                    <div className="flex items-center gap-1">
                      {shortcut.keys.map((key, i) => (
                        <React.Fragment key={key}>
                          <Kbd>{key}</Kbd>
                          {i < shortcut.keys.length - 1 && (
                            <span className="text-muted-foreground text-xs mx-0.5">+</span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-6 pt-4 border-t text-center">
          <p className="text-xs text-muted-foreground">
            Press <Kbd>Escape</Kbd> to close this dialog
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
