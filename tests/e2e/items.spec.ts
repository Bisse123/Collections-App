import { expect, test, type Page } from '@playwright/test';

import {
  acceptNextDialog,
  addItem,
  choosePhoto,
  createCollection,
  dismissNextDialog,
  openHome,
  rows,
  saveForm,
  PHOTO,
  visibleText,
} from './helpers';

/**
 * Finds an item row in the open collection.
 * @param page The page, showing a collection.
 * @param title The item's title.
 * @returns The row's locator.
 */
function itemRow(page: Page, title: string) {
  return page.getByRole('link', { name: title, exact: true });
}

test.describe('items', () => {
  test.beforeEach(async ({ page }) => {
    await openHome(page);
    await createCollection(page, 'Cards');
  });

  test('adds an item with every field', async ({ page }) => {
    await addItem(page, { title: 'Charizard', description: 'Base set, holo', photo: PHOTO });

    const row = itemRow(page, 'Charizard');
    await expect(row).toContainText('Base set, holo');
    await expect(row.locator('img')).toBeVisible();

    await row.click();
    await expect(page.getByRole('heading', { name: 'Charizard' })).toBeVisible();
    await expect(visibleText(page, 'Base set, holo')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Photo of Charizard' })).toBeVisible();

    await openHome(page);
    await expect(page.getByRole('link', { name: 'Cards' })).toContainText('1 item');
  });

  test('cannot save an item without a title', async ({ page }) => {
    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByLabel('Description').fill('No title');
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  test('edits an item', async ({ page }) => {
    await addItem(page, { title: 'Charizard', description: 'Old text', photo: PHOTO });
    await itemRow(page, 'Charizard').click();
    await expect(page.getByRole('heading', { name: 'Charizard' })).toBeVisible();
    await page.getByRole('button', { name: 'Edit' }).click();

    await expect(page.getByLabel('Title')).toHaveValue('Charizard');
    await page.getByLabel('Title').fill('Charizard (graded)');
    await page.getByLabel('Description').fill('New text');
    await page.getByRole('button', { name: 'Remove photo' }).click();
    await saveForm(page);

    await expect(page.getByRole('heading', { name: 'Charizard (graded)' })).toBeVisible();
    await expect(visibleText(page, 'New text')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Photo of Charizard (graded)' })).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Charizard (graded)' })).toBeVisible();
  });

  test('adds a photo to an existing item', async ({ page }) => {
    await addItem(page, { title: 'Mew' });
    await itemRow(page, 'Mew').click();
    await expect(page.getByRole('heading', { name: 'Mew' })).toBeVisible();
    await page.getByRole('button', { name: 'Edit' }).click();
    await choosePhoto(page);
    await saveForm(page);

    await expect(page.getByRole('img', { name: 'Photo of Mew' })).toBeVisible();
  });

  test('deletes an item after confirming', async ({ page }) => {
    await addItem(page, { title: 'Charizard' });
    await addItem(page, { title: 'Pikachu' });
    await itemRow(page, 'Charizard').click();

    const cancelled = dismissNextDialog(page);
    await page.getByRole('button', { name: 'Delete item' }).click();
    expect(await cancelled).toContain('Delete "Charizard"?');
    await expect(page.getByRole('heading', { name: 'Charizard' })).toBeVisible();

    const confirmed = acceptNextDialog(page);
    await page.getByRole('button', { name: 'Delete item' }).click();
    await confirmed;

    await expect(itemRow(page, 'Pikachu')).toBeVisible();
    await expect(itemRow(page, 'Charizard')).toHaveCount(0);
  });

  test('lists items alphabetically by title, numbers by value', async ({ page }) => {
    for (const title of ['pikachu', 'Card 10', 'Ánorith', 'Charizard', 'Card 2']) {
      await addItem(page, { title });
    }
    await expect(rows(page)).toHaveText([/Ánorith/, /Card 2/, /Card 10/, /Charizard/, /pikachu/]);

    await itemRow(page, 'Card 10').click();
    await expect(page.getByRole('heading', { name: 'Card 10' })).toBeVisible();
    await page.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Title').fill('Zubat');
    await saveForm(page);
    await page.goBack();
    await expect(rows(page)).toHaveText([/Ánorith/, /Card 2/, /Charizard/, /pikachu/, /Zubat/]);
  });

  test('searches items by title and description', async ({ page }) => {
    await addItem(page, { title: 'Charizard', description: 'fire' });
    await addItem(page, { title: 'Blastoise' });
    await addItem(page, { title: 'Pikachu' });

    await page.getByPlaceholder('Search items').fill('fire');
    await expect(rows(page)).toHaveText([/Charizard/]);
    await expect(visibleText(page, 'Showing 1 of 3')).toBeVisible();

    await page.getByPlaceholder('Search items').fill('zzz');
    await expect(visibleText(page, 'No matches')).toBeVisible();

    await page.getByPlaceholder('Search items').fill('');
    await expect(rows(page)).toHaveCount(3);
  });

  test('shrinks large photos before saving them', async ({ page }) => {
    const dataUrl = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 3000;
      canvas.height = 2000;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#3a7';
      context.fillRect(0, 0, 3000, 2000);
      return canvas.toDataURL('image/png');
    });
    const big = { name: 'big.png', mimeType: 'image/png', buffer: Buffer.from(dataUrl.split(',')[1], 'base64') };

    await addItem(page, { title: 'Poster', photo: big });
    await itemRow(page, 'Poster').click();

    const photo = page.getByRole('img', { name: 'Photo of Poster' });
    await expect(photo).toBeVisible();
    await expect
      .poll(() =>
        photo.evaluate((element) => {
          const img = (element.tagName === 'IMG' ? element : element.querySelector('img')) as HTMLImageElement;
          return [img.naturalWidth, img.naturalHeight];
        }),
      )
      .toEqual([1280, 853]);
  });
});
