export function shouldAlertForThread(
  thread: { readonly ownerId?: string | null | undefined },
  activeOwnerId?: string | null,
): boolean {
  return thread.ownerId == null || activeOwnerId == null || thread.ownerId === activeOwnerId;
}
