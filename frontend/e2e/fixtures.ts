import { test as base, expect } from '@playwright/test';

const tourKeyPrefix = 'iso-guia.tour.v1.';

/**
 * By default the guided tour counts as already seen, so its overlay never blocks the other
 * scenarios. Use `test.use({ tourSeen: false })` to exercise the first-visit behaviour.
 */
export const test = base.extend<{ tourSeen: boolean }>({
  tourSeen: [true, { option: true }],
  page: async ({ page, tourSeen }, use) => {
    if (tourSeen) {
      await page.addInitScript((prefix) => {
        const read = Storage.prototype.getItem;
        Storage.prototype.getItem = function (key: string) {
          return key.startsWith(prefix) ? 'seen' : read.call(this, key);
        };
      }, tourKeyPrefix);
    }
    await use(page);
  },
});

export { expect };
