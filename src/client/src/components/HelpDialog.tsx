import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { SHORTCUTS } from '../lib/shortcuts'

interface Props {
  onClose: () => void
}

export function HelpDialog({ onClose }: Props) {
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent showCloseButton={false} className="dialog">
        <div className="panel-header">
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <Button variant="ghost" size="sm" className="text-button" onClick={onClose}>
            Close
          </Button>
        </div>
        <DialogDescription className="sr-only">
          Keyboard shortcuts available across Patchyard.
        </DialogDescription>
        <dl className="shortcut-grid">
          {SHORTCUTS.map(([keys, description]) => (
            <div key={keys}>
              <dt>
                {keys.split(' / ').map((key) => (
                  <kbd key={key}>{key}</kbd>
                ))}
              </dt>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  )
}
