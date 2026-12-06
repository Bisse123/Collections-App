import { expect, test, type Browser, type Page } from '@playwright/test';

import { buildArchive, parseArchive, type CollectionArchive } from '../../src/lib/archive';
import {
  acceptNextDialog,
  addItem,
  chooseImportFile,
  createCollection,
  exportOpenCollection,
  openHome,
  openItem,
  PHOTO,
  rows,
  saveForm,
  stubShareSheet,
  visibleText,
} from './helpers';

/**
 * Sets up a collection with three items (one with a description, one with a photo) and exports it.
 * @param page The page, showing the home screen.
 * @returns The collection's id, the exported file and its parsed contents. The page ends on the
 * collection screen.
 */
async function createAndExport(page: Page) {
  const id = await createCollection(page, 'Cards', PHOTO);
  await addItem(page, { title: 'Alpha', description: 'First' });
  await addItem(page, { title: 'Beta' });
  await addItem(page, { title: 'Gamma', photo: PHOTO });
  const file = await exportOpenCollection(page);
  return { id, file, archive: parseArchive(file.bytes) };
}

/**
 * Opens a second, empty browser profile, like another device visiting the site.
 * @param browser The test's browser.
 * @param baseURL The site's address.
 * @returns A page on the home screen of the new profile.
 */
async function openOtherDevice(browser: Browser, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({ baseURL });
  const page = await context.newPage();
  await openHome(page);
  return page;
}

/**
 * Finds an item in an archive by title.
 * @param archive The archive.
 * @param title The item's title.
 * @returns The item.
 */
function itemByTitle(archive: CollectionArchive, title: string) {
  const item = archive.items.find((candidate) => candidate.title === title);
  if (!item) {
    throw new Error(`No item called ${title}`);
  }
  return item;
}

/**
 * Writes a collection and an item in the format the first website version saved, with tags and
 * without custom fields, then reloads the home screen.
 * @param page Page: showing the home screen, so the database exists.
 * @returns Promise<void>: resolves once the home screen shows the collection.
 */
async function saveLegacyCollection(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('collections-app');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction(['collections', 'items'], 'readwrite');
          const now = Date.now();
          transaction
            .objectStore('collections')
            .put({ id: 'legacy-collection', name: 'Old cards', imageId: null, createdAt: now, updatedAt: now });
          transaction.objectStore('items').put({
            id: 'legacy-item',
            collectionId: 'legacy-collection',
            title: 'Old item',
            description: null,
            imageId: null,
            tags: ['rare'],
            createdAt: now,
            updatedAt: now,
          });
          transaction.oncomplete = () => {
            db.close();
            resolve();
          };
          transaction.onerror = () => reject(transaction.error);
        };
      }),
  );
  await openHome(page);
  await expect(page.getByRole('link', { name: 'Old cards' })).toBeVisible();
}

test.describe('export', () => {
  test.beforeEach(async ({ page }) => {
    await stubShareSheet(page);
    await openHome(page);
  });

  test('exports a ZIP with the collection, its items and photos', async ({ page }) => {
    const { id, file, archive } = await createAndExport(page);

    expect(file.name).toBe('Cards.collection.zip');
    expect(archive.collection.id).toBe(id);
    expect(archive.collection.name).toBe('Cards');
    expect(archive.collection.imageId).not.toBeNull();
    expect(archive.items.map((item) => item.title).sort()).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(itemByTitle(archive, 'Alpha')).toMatchObject({ description: 'First' });
    expect(itemByTitle(archive, 'Gamma').imageId).not.toBeNull();
    expect(archive.images.size).toBe(2);
    for (const image of archive.images.values()) {
      expect(image.mimeType).toBe('image/jpeg');
      expect([...image.bytes.slice(0, 2)]).toEqual([0xff, 0xd8]);
    }
  });

  test('exports and re-imports a collection saved before custom fields existed', async ({ page }) => {
    await saveLegacyCollection(page);
    await page.getByRole('link', { name: 'Old cards' }).click();
    await expect(page.getByRole('link', { name: 'Old item' })).toBeVisible();

    const file = await exportOpenCollection(page);
    const archive = parseArchive(file.bytes);
    expect(archive.collection).toMatchObject({ id: 'legacy-collection', name: 'Old cards', fields: [] });
    expect(archive.items).toEqual([expect.objectContaining({ id: 'legacy-item', title: 'Old item', values: {} })]);

    await openHome(page);
    await chooseImportFile(page, file.name, file.bytes);
    await expect(visibleText(page, /already up to date/)).toBeVisible();
  });

  test('downloads on computers and opens the share sheet on phones', async ({ page, isMobile }) => {
    await createCollection(page, 'Cards');
    const file = await exportOpenCollection(page);
    expect(file.via).toBe(isMobile ? 'share' : 'download');
    if (isMobile) {
      expect(file.shareKeys).toEqual(['files']);
    }
  });
});

test.describe('import', () => {
  test.beforeEach(async ({ page }) => {
    await stubShareSheet(page);
    await openHome(page);
  });

  test('imports a new collection on another device, keeping its id', async ({ page, browser, baseURL }) => {
    const { id, file } = await createAndExport(page);
    const other = await openOtherDevice(browser, baseURL);

    await chooseImportFile(other, file.name, file.bytes);
    await expect(visibleText(other, 'This is a new collection. Importing adds it with 3 items.')).toBeVisible();
    await other.getByRole('button', { name: 'Import collection' }).click();

    await expect(other).toHaveURL(new RegExp(`/collection/${id}$`));
    await expect(rows(other)).toHaveCount(3);
    await expect(other.getByRole('link', { name: 'Alpha' })).toContainText('First');
    await expect(other.getByRole('link', { name: 'Gamma' }).locator('img')).toBeVisible();

    await openHome(other);
    const card = other.getByRole('link', { name: 'Cards' });
    await expect(card).toContainText('3 items');
    await expect(card.locator('img')).toBeVisible();
    await other.context().close();
  });

  test('importing the same file again changes nothing', async ({ page }) => {
    const { file } = await createAndExport(page);
    await openHome(page);

    await chooseImportFile(page, file.name, file.bytes);
    await expect(visibleText(page, /already up to date/)).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('link', { name: 'Cards' })).toContainText('3 items');
  });

  test('recognises the collection by id and shows the differences', async ({ page }) => {
    const { file, archive } = await createAndExport(page);
    const later = Date.now() + 60_000;
    const alpha = itemByTitle(archive, 'Alpha');
    const changed = buildArchive({
      ...archive,
      collection: { ...archive.collection, name: 'Cards v2', updatedAt: later },
      items: [
        { ...alpha, title: 'Alpha (graded)', description: 'Graded PSA 9', updatedAt: later },
        itemByTitle(archive, 'Beta'),
        { ...alpha, id: 'new-item-delta', title: 'Delta', description: null, createdAt: later, updatedAt: later },
      ],
    });
    await openHome(page);

    await chooseImportFile(page, file.name, changed);

    await expect(page.getByRole('heading', { name: 'Collection details' })).toBeVisible();
    await expect(visibleText(page, 'Name: "Cards" → "Cards v2"')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'New items (1)' })).toBeVisible();
    await expect(visibleText(page, 'Delta')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Changed items (1)' })).toBeVisible();
    await expect(visibleText(page, 'Title: "Alpha" → "Alpha (graded)"')).toBeVisible();
    await expect(visibleText(page, 'Description changed')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Only on this device (1)' })).toBeVisible();
    await expect(visibleText(page, 'Gamma')).toBeVisible();
    await expect(visibleText(page, '1 item unchanged.')).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: /Version of/ })).toHaveCount(0);
  });

  test('"keep them" adds new items, updates changed ones and keeps the rest', async ({ page }) => {
    const { id, file, archive } = await createAndExport(page);
    const later = Date.now() + 60_000;
    const changed = buildArchive({
      ...archive,
      collection: { ...archive.collection, name: 'Cards v2', updatedAt: later },
      items: [
        { ...itemByTitle(archive, 'Alpha'), title: 'Alpha (graded)', updatedAt: later },
        { ...itemByTitle(archive, 'Beta'), id: 'new-item-delta', title: 'Delta', createdAt: later, updatedAt: later },
      ],
    });
    await openHome(page);

    await chooseImportFile(page, file.name, changed);
    await expect(page.getByRole('radio', { name: 'Keep them' })).toBeChecked();
    await page.getByRole('button', { name: 'Update collection' }).click();

    await expect(page).toHaveURL(new RegExp(`/collection/${id}$`));
    await expect(visibleText(page, 'Cards v2')).toBeVisible();
    await expect(rows(page)).toHaveCount(4);
    for (const title of ['Alpha (graded)', 'Beta', 'Gamma', 'Delta']) {
      await expect(page.getByRole('link', { name: title })).toBeVisible();
    }
  });

  test('"remove them" makes the collection match the file', async ({ page }) => {
    const { file, archive } = await createAndExport(page);
    const onlyAlpha = buildArchive({ ...archive, items: [itemByTitle(archive, 'Alpha')] });
    await openHome(page);

    await chooseImportFile(page, file.name, onlyAlpha);
    await expect(page.getByRole('heading', { name: 'Only on this device (2)' })).toBeVisible();
    await page.getByRole('radio', { name: 'Remove them' }).click();
    const confirm = acceptNextDialog(page);
    await page.getByRole('button', { name: 'Update collection' }).click();
    expect(await confirm).toContain('Delete 2 items?');

    await expect(rows(page)).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Alpha' })).toBeVisible();
  });

  test('lets the user pick when this device has the newer edit', async ({ page }) => {
    const { file, archive } = await createAndExport(page);
    await openItem(page, 'Beta');
    await page.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Title').fill('Beta (mine)');
    await saveForm(page);

    const older = buildArchive({
      ...archive,
      items: archive.items.map((item) => (item.title === 'Beta' ? { ...item, title: 'Beta (theirs)' } : item)),
    });
    await openHome(page);
    await chooseImportFile(page, file.name, older);

    const picker = page.getByRole('radiogroup', { name: 'Version of Beta (theirs)' });
    await expect(picker).toBeVisible();
    await expect(visibleText(page, /^Edited on this device .*, after the file's version/)).toBeVisible();
    await expect(picker.getByRole('radio', { name: "Keep this device's" })).toBeChecked();
    await page.getByRole('button', { name: 'Update collection' }).click();
    await expect(page.getByRole('link', { name: 'Beta (mine)' })).toBeVisible();

    await openHome(page);
    await chooseImportFile(page, file.name, older);
    await page.getByRole('radiogroup', { name: 'Version of Beta (theirs)' }).getByRole('radio', { name: "Use the file's" }).click();
    await page.getByRole('button', { name: 'Update collection' }).click();
    await expect(page.getByRole('link', { name: 'Beta (theirs)' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Beta (mine)' })).toHaveCount(0);
  });

  test('imported photos survive the round trip', async ({ page, browser, baseURL }) => {
    const { file } = await createAndExport(page);
    const other = await openOtherDevice(browser, baseURL);
    await chooseImportFile(other, file.name, file.bytes);
    await other.getByRole('button', { name: 'Import collection' }).click();
    await expect(rows(other)).toHaveCount(3);

    await stubShareSheet(other);
    const again = await exportOpenCollection(other);
    const original = parseArchive(file.bytes);
    const roundTripped = parseArchive(again.bytes);
    expect(roundTripped.collection).toEqual(original.collection);
    expect(roundTripped.items.map((item) => item.id).sort()).toEqual(original.items.map((item) => item.id).sort());
    for (const [imageId, image] of original.images) {
      expect(roundTripped.images.get(imageId)?.bytes).toEqual(image.bytes);
    }
    await other.context().close();
  });

  test('imports a CSV file from the old app as a new collection with custom fields', async ({ page }) => {
    const csv = [
      '"Stempel nr";"Motiv";"Designer";"Bemærkinger"',
      '"COL1365";"I Love Chocolate";"Marianne Design";"Passer sammen med Dies COL1365"',
      '"COL1343";"Cool Dude,\r\nHandy Man";"Marianne Design";""',
      '"CLBP51";"Dråbe mønster";"Crea Nest";""',
    ].join('\r\n');
    const utf8 = new TextEncoder().encode(`﻿${csv}`);
    const doubleEncoded = new TextEncoder().encode(String.fromCharCode(...utf8));

    await chooseImportFile(page, 'Stempler.csv', doubleEncoded, 'text/csv');
    await expect(visibleText(page, 'New collection from a CSV file')).toBeVisible();
    await expect(page.getByLabel('Collection name')).toHaveValue('Stempler');
    await expect(
      page.getByRole('radiogroup', { name: 'Type of Motiv' }).getByRole('radio', { name: 'Multi-line text' }),
    ).toBeChecked();
    await expect(
      page.getByRole('radiogroup', { name: 'Type of Bemærkinger' }).getByRole('radio', { name: 'Single-line text' }),
    ).toBeChecked();

    await page.getByRole('radiogroup', { name: 'Title column' }).getByRole('radio', { name: 'Motiv' }).click();
    await expect(page.getByRole('radiogroup', { name: 'Type of Stempel nr' })).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'Type of Motiv' })).toHaveCount(0);
    await expect(visibleText(page, 'Dråbe mønster')).toBeVisible();
    await page.getByLabel('Collection name').fill('Mine stempler');
    await page.getByRole('button', { name: 'Import collection' }).click();

    await expect(page).toHaveURL(/\/collection\/[0-9a-f-]{36}$/);
    await expect(visibleText(page, 'Mine stempler')).toBeVisible();
    await expect(rows(page)).toHaveText([/Cool Dude, Handy Man/, /Dråbe mønster/, /I Love Chocolate/]);
    await page.getByRole('link', { name: 'Dråbe mønster' }).click();
    await expect(visibleText(page, 'Stempel nr')).toBeVisible();
    await expect(visibleText(page, 'CLBP51')).toBeVisible();
    await expect(visibleText(page, 'Crea Nest')).toBeVisible();
  });

  test('lets each CSV column become a field of a chosen type', async ({ page }) => {
    const csv = [
      'Stempel nr;Motiv;Designer;Antal',
      'COL1365;I Love Chocolate;Marianne Design;2',
      '"COL1343";"Cool Dude,\nHandy Man";"Marianne Design";"mange"',
      'CLBP51;Dråbe mønster;Crea Nest;1',
    ].join('\n');

    await chooseImportFile(page, 'Stempler.csv', new TextEncoder().encode(csv), 'text/csv');
    const motiv = page.getByRole('radiogroup', { name: 'Type of Motiv' });
    await expect(motiv.getByRole('radio', { name: 'Multi-line text' })).toBeChecked();
    await expect(page.getByRole('radiogroup', { name: 'Type of Designer' }).getByRole('radio', { name: 'Single-line text' })).toBeChecked();
    await expect(motiv.getByRole('radio', { name: 'Image' })).toHaveCount(0);

    await motiv.getByRole('radio', { name: 'Multi select' }).click();
    await expect(visibleText(page, /^4 entries in the list · 3 of 3 items have a value\. Each line/)).toBeVisible();
    await page.getByRole('radiogroup', { name: 'Type of Designer' }).getByRole('radio', { name: 'Single select' }).click();
    await expect(visibleText(page, '2 entries in the list · 3 of 3 items have a value.')).toBeVisible();
    await page.getByRole('radiogroup', { name: 'Type of Antal' }).getByRole('radio', { name: 'Number' }).click();
    await expect(visibleText(page, /1 cell is not a number and will be left empty/)).toBeVisible();
    await page.getByRole('button', { name: 'Import collection' }).click();

    await expect(page).toHaveURL(/\/collection\/[0-9a-f-]{36}$/);
    await page.getByRole('link', { name: 'COL1343' }).click();
    await expect(page.getByRole('heading', { name: 'COL1343' })).toBeVisible();
    for (const text of ['Cool Dude', 'Handy Man', 'Marianne Design']) {
      await expect(visibleText(page, text)).toBeVisible();
    }
    await page.goBack();
    await page.getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByRole('button', { name: 'Remove Crea Nest from Designer' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove Dråbe mønster from Motiv' })).toBeVisible();
  });

  test('rejects a file that is not a collection export', async ({ page }) => {
    const message = acceptNextDialog(page);
    await chooseImportFile(page, 'notes.zip', new TextEncoder().encode('just some text'));
    expect(await message).toContain('This is not a collection file');
    await expect(page.getByRole('button', { name: 'New collection' })).toBeVisible();
  });
});
