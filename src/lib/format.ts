const dateTime = new Intl.DateTimeFormat('de-AT', { dateStyle: 'medium', timeStyle: 'short' });

export const formatDateTime = (ms: number | null | undefined) => (ms ? dateTime.format(ms) : 'nie');
