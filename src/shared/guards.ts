/** Whether `value` is a plain object, not `null` or an array, whose fields can be read. */
export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
