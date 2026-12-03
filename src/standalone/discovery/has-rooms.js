import { signal } from '@preact/signals';

/** True once the user has a recent campaign or a room that holds one. */
export const hasRoomsSignal = signal(false);
