import { Button } from './button.jsx';
import { Dialog } from './dialog.jsx';

// Small yes/no modal shared by the patron forms and the directory.
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onConfirm,
  onClose,
}) {
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} className="max-w-md">
      <div className="space-y-4">
        <div className="space-y-1.5">
          <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
          <div className="text-sm leading-relaxed text-ink-muted">{description}</div>
        </div>
        <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={destructive ? 'destructive' : 'default'}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Working…' : confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
