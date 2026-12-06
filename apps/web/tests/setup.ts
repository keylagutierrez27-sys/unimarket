import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
Object.defineProperty(URL, 'createObjectURL', {
  configurable: true,
  value: () => 'blob:test-image',
});
Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: () => {} });
