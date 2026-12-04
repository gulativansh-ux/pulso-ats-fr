export const OPEN_NOTIFICATIONS_BELL_EVENT = 'app:open-notifications-bell'

export function openNotificationsBell() {
  window.dispatchEvent(new CustomEvent(OPEN_NOTIFICATIONS_BELL_EVENT))
}
