/**
 * What each subscriber to an engine's telemetry wants measured in detail: the effects its open
 * displays show. Several views can watch at once, such as a side panel with pinned effects and
 * an effect's own window, so the engine measures the union of everything watched.
 */
export class Watches<K> {
    private readonly lists = new Map<K, readonly string[]>();

    /** Adds a subscriber, watching nothing yet, or replaces what it watches. */
    set(subscriber: K, ids: readonly string[] = []) {
        this.lists.set(subscriber, ids);
    }

    delete(subscriber: K) {
        this.lists.delete(subscriber);
    }

    /** Whether anyone is listening at all; without listeners the engine measures nothing. */
    get active(): boolean {
        return this.lists.size > 0;
    }

    /** Every effect some subscriber watches, once each. */
    union(): string[] {
        return [...new Set([...this.lists.values()].flat())];
    }
}
