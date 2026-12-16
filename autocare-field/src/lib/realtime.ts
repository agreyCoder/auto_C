// Every effect setup gets its own channel, including StrictMode and hot reloads.
const clientInstance = Math.random().toString(36).slice(2);
let sequence = 0;
export function freshChannelName(prefix: string) {
  sequence += 1;
  return `ac-field-${prefix}-${clientInstance}-${sequence}`;
}
