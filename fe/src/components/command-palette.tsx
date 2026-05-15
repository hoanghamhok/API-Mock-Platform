import { Link } from 'react-router-dom';
import { Moon, Search, Sun } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { useUiStore } from '@/stores/ui-store';

export function CommandPalette() {
  const open = useUiStore((state) => state.commandPaletteOpen);
  const setOpen = useUiStore((state) => state.setCommandPaletteOpen);
  const darkMode = useUiStore((state) => state.darkMode);
  const toggleDarkMode = useUiStore((state) => state.toggleDarkMode);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogHeader>
        <DialogTitle>Command palette</DialogTitle>
      </DialogHeader>
      <DialogContent>
        <div className="mb-3 flex items-center gap-2 rounded-md border px-3 py-2 text-sm text-muted-foreground">
          <Search className="h-4 w-4" />
          Ctrl+K
        </div>
        <div className="space-y-2">
          <Button asChild variant="ghost" className="w-full justify-start">
            <Link to="/dashboard" onClick={() => setOpen(false)}>Open dashboard</Link>
          </Button>
          <Button variant="ghost" className="w-full justify-start" onClick={toggleDarkMode}>
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            Toggle dark mode
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
