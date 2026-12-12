import type { Notification } from '@patchyard/shared'
import { Link } from '@tanstack/react-router'
import { type RefObject, useEffect } from 'react'
import { formatAge } from '../lib/format'

interface Props {
  data: { notifications: Notification[]; unread: number } | undefined
  panelRef: RefObject<HTMLDivElement>
  onClose: () => void
  onMarkAll: () => void
}

export function NotificationsPanel({ data, panelRef, onClose, onMarkAll }: Props) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div ref={panelRef} className="notifications-panel" role="dialog" aria-label="Notifications">
      <div className="panel-header">
        <strong>Notifications</strong>
        <div className="panel-actions">
          <button type="button" className="text-button" onClick={onMarkAll}>
            Mark all read
          </button>
          <button type="button" className="text-button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      {!data || data.notifications.length === 0 ? (
        <p className="empty-copy">
          No notifications yet. Watchlists match new items on the next scheduled run.
        </p>
      ) : (
        <ul className="notification-list">
          {data.notifications.map((notification) => (
            <li key={notification.id} className={notification.read ? 'read' : ''}>
              <div className="notification-title">{notification.title}</div>
              <div className="notification-meta">
                <span>{notification.kind}</span>
                <span>{formatAge(notification.createdAt)}</span>
              </div>
              <Link to="/feed" onClick={onClose} className="text-button">
                Open feed
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="notifications-footer">
        <Link to="/settings" hash="notifications" onClick={onClose} className="text-button">
          Notification settings
        </Link>
      </div>
    </div>
  )
}
