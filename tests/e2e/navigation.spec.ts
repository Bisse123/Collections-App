import { expect, test, type Page } from '@playwright/test';

import { addItem, createCollection, openHome, rows, saveForm } from './helpers';

/**
 * Presses the header's back arrow.
 * @param page The page.
 * @returns Resolves once the arrow has been pressed.
 */
async function pressBack(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Go back' }).click();
}

/**
 * Waits for the home screen to show a collection.
 * @param page The page.
 * @param name The collection's name.
 * @returns Resolves once the collection's card is visible.
 */
async function expectHome(page: Page, name: string): Promise<void> {
  await expect(page.getByRole('button', { name: 'New collection' })).toBeVisible();
  await expect(page.getByRole('link', { name })).toBeVisible();
}

test.describe('back arrow after a reload', () => {
  test.beforeEach(async ({ page }) => {
    await openHome(page);
    await createCollection(page, 'Cards');
  });

  test('a collection goes back to the home screen', async ({ page }) => {
    await page.reload();
    await expect(page.getByRole('button', { name: 'Add item' })).toBeVisible({ timeout: 30_000 });
    await pressBack(page);
    await expectHome(page, 'Cards');
  });

  test('the new item form goes back to its collection, then home', async ({ page }) => {
    await page.getByRole('button', { name: 'Add item' }).click();
    await expect(page.getByLabel('Title')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Title')).toBeVisible({ timeout: 30_000 });

    await pressBack(page);
    await expect(page.getByRole('button', { name: 'Add item' })).toBeVisible();
    await pressBack(page);
    await expectHome(page, 'Cards');
  });

  test('saving the reloaded item form shows the collection', async ({ page }) => {
    await page.getByRole('button', { name: 'Add item' }).click();
    await expect(page.getByLabel('Title')).toBeVisible();
    await page.reload();
    await page.getByLabel('Title').fill('Pikachu', { timeout: 30_000 });
    await saveForm(page);

    await expect(rows(page)).toHaveText([/Pikachu/]);
    await pressBack(page);
    await expectHome(page, 'Cards');
  });

  test('an item goes back to its collection', async ({ page }) => {
    await addItem(page, { title: 'Pikachu' });
    await page.getByRole('link', { name: 'Pikachu' }).click();
    await expect(page.getByRole('heading', { name: 'Pikachu' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Pikachu' })).toBeVisible({ timeout: 30_000 });

    await pressBack(page);
    await expect(rows(page)).toHaveText([/Pikachu/]);
  });

  test('the collection form goes back to the home screen', async ({ page }) => {
    await openHome(page);
    await page.getByRole('button', { name: 'New collection' }).click();
    await expect(page.getByLabel('Name', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Name', { exact: true })).toBeVisible({ timeout: 30_000 });

    await pressBack(page);
    await expectHome(page, 'Cards');
  });
});
