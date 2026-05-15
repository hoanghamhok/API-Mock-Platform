import { useEffect } from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { Button } from './ui/button';
import { useUiStore, type Toast } from '@/stores/ui-store';
import { cn } from '@/lib/utils';

const icons = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
};

export function Toaster() {
  const toasts = useUiStore((state) => state.toasts);
  const dismiss = useUiStore((state) => state.dismissToast);

  return (
    <div className="fixed right-4 top-4 z-[80] w-80 space-y-2">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} dismiss={dismiss} />
      ))}
    </div>
  );
}

function ToastItem({ toast, dismiss }: { toast: Toast; dismiss: (id: string) => void }) {
  const Icon = icons[toast.type];

  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(toast.id), 4500);
    return () => window.clearTimeout(timer);
  }, [dismiss, toast.id]);

  return (
    <div
      className={cn(
        'rounded-lg border bg-background p-3 shadow-lg',
        toast.type === 'success' && 'border-emerald-200',
        toast.type === 'error' && 'border-rose-200',
      )}
    >
      <div className="flex gap-3">
        <Icon className={cn('mt-0.5 h-4 w-4', toast.type === 'error' ? 'text-rose-600' : 'text-primary')} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">{toast.title}</p>
          {toast.description ? <p className="mt-1 text-xs text-muted-foreground">{toast.description}</p> : null}
        </div>
        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => dismiss(toast.id)}>
          <X className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}
