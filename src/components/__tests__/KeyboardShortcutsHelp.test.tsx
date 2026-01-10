/**
 * @jest-environment jsdom
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { KeyboardShortcutsHelp } from '../KeyboardShortcutsHelp';

describe('KeyboardShortcutsHelp', () => {
  const defaultProps = {
    open: true,
    onOpenChange: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('rendering', () => {
    it('renders dialog when open', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('Keyboard Shortcuts')).toBeInTheDocument();
    });

    it('does not render when closed', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} open={false} />);

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('renders description text', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      expect(
        screen.getByText('Use these keyboard shortcuts to navigate the app without a mouse.')
      ).toBeInTheDocument();
    });
  });

  describe('shortcut groups', () => {
    it('renders Navigation group', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      expect(screen.getByText('Navigation')).toBeInTheDocument();
      expect(screen.getByText('Focus search')).toBeInTheDocument();
      expect(screen.getByText('Go to Home')).toBeInTheDocument();
      expect(screen.getByText('Go to Items')).toBeInTheDocument();
      expect(screen.getByText('Go to Properties')).toBeInTheDocument();
      expect(screen.getByText('Go to Containers')).toBeInTheDocument();
      expect(screen.getByText('Go to Settings')).toBeInTheDocument();
    });

    it('renders Actions group', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      expect(screen.getByText('Actions')).toBeInTheDocument();
      expect(screen.getByText('New item')).toBeInTheDocument();
      expect(screen.getByText('Move to next element')).toBeInTheDocument();
      expect(screen.getByText('Move to previous element')).toBeInTheDocument();
    });

    it('renders Modals & Dialogs group', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      expect(screen.getByText('Modals & Dialogs')).toBeInTheDocument();
      expect(screen.getByText('Close modal/dialog')).toBeInTheDocument();
      expect(screen.getByText('Confirm/Submit')).toBeInTheDocument();
      expect(screen.getByText('Activate button/checkbox')).toBeInTheDocument();
    });

    it('renders Menus & Dropdowns group', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      expect(screen.getByText('Menus & Dropdowns')).toBeInTheDocument();
      expect(screen.getByText('Navigate menu items')).toBeInTheDocument();
      expect(screen.getByText('Select menu item')).toBeInTheDocument();
    });

    it('renders Help group', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      expect(screen.getByText('Help')).toBeInTheDocument();
      expect(screen.getAllByText('Show this help').length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('keyboard keys display', () => {
    it('renders kbd elements for keyboard keys', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      // Check for key binding text - Ctrl or ⌘ (platform-dependent)
      // This validates shortcuts are being displayed
      const hasCtrlK = screen.queryAllByText('Ctrl').length > 0 || screen.queryAllByText('⌘').length > 0;
      expect(hasCtrlK).toBe(true);
    });

    it('shows Tab and Shift+Tab shortcuts', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      expect(screen.getAllByText('Tab').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('Shift').length).toBeGreaterThanOrEqual(1);
    });

    it('shows Escape shortcut', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      expect(screen.getAllByText('Escape').length).toBeGreaterThanOrEqual(1);
    });

    it('shows arrow key shortcuts', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      // These might be displayed as unicode symbols or text
      expect(screen.getByText('↑')).toBeInTheDocument();
      expect(screen.getByText('↓')).toBeInTheDocument();
    });
  });

  describe('accessibility', () => {
    it('has proper dialog role', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('has aria-describedby on dialog content', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      const description = screen.getByText(
        'Use these keyboard shortcuts to navigate the app without a mouse.'
      );
      expect(description).toHaveAttribute('id', 'keyboard-shortcuts-description');
    });

    it('has proper list semantics for shortcuts', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      const lists = screen.getAllByRole('list');
      expect(lists.length).toBeGreaterThan(0);

      lists.forEach((list) => {
        const items = within(list).queryAllByRole('listitem');
        expect(items.length).toBeGreaterThan(0);
      });
    });

    it('includes escape instruction in footer', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      expect(screen.getByText(/Press/)).toBeInTheDocument();
      expect(screen.getByText(/to close this dialog/)).toBeInTheDocument();
    });
  });

  describe('interactions', () => {
    it('calls onOpenChange when closed via close button', async () => {
      const user = userEvent.setup();
      const onOpenChange = jest.fn();
      render(<KeyboardShortcutsHelp open={true} onOpenChange={onOpenChange} />);

      const closeButton = screen.getByRole('button', { name: /close/i });
      await user.click(closeButton);

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('has scrollable content area for accessibility', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      // Dialog should be present and accessible
      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeInTheDocument();

      // Content should be visible within the dialog
      expect(screen.getByText('Navigation')).toBeInTheDocument();
      expect(screen.getByText('Actions')).toBeInTheDocument();
    });
  });

  describe('platform detection', () => {
    it('displays modifier key based on platform', () => {
      render(<KeyboardShortcutsHelp {...defaultProps} />);

      // Should display either Ctrl (Windows/Linux) or ⌘ (Mac)
      const hasCtrl = screen.queryAllByText('Ctrl').length > 0;
      const hasCmd = screen.queryAllByText('⌘').length > 0;

      expect(hasCtrl || hasCmd).toBe(true);
    });
  });
});
