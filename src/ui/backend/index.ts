/** Where the rack runs: the extension's engine for a browser tab, or a local demo page. */

import type { Backend } from './types';
import { ExtensionBackend } from './extension';
import { LocalBackend } from './local';

export type { Backend, BackendStatus } from './types';

function isExtensionPage(): boolean {
    return typeof chrome !== 'undefined' && chrome.runtime?.id !== undefined && !!chrome.tabs;
}

export async function createBackend(): Promise<Backend> {
    return isExtensionPage() ? ExtensionBackend.create() : new LocalBackend();
}
