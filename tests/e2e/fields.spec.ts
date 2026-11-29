import { expect, test, type Page } from '@playwright/test';

import { acceptNextDialog, addField, dismissNextDialog, openHome, PHOTO, rows, saveForm, visibleText } from './helpers';

/**
 * Creates a collection with one field of each kind used below: Maker (text), Year (number),
 * Bought (date), Signed (yes/no) and Back (image).
 * @param page The page, showing the home screen.
 * @returns Resolves once the page shows the new, empty collection.
 */
async function createCollectionWithFields(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'New collection' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Stamps');
  await addField(page, 'Maker', 'Single-line text');
  await addField(page, 'Year', 'Number');
  await addField(page, 'Bought', 'Date');
  await addField(page, 'Signed', 'Yes / no');
  await addField(page, 'Back', 'Image');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('button', { name: 'Add item' })).toBeVisible();
}

/**
 * Creates a collection with one select field and opens the new item form.
 * @param page The page, showing the home screen.
 * @param fieldName The select field's name.
 * @param typeLabel "Single select" or "Multi select".
 * @param entries Entries to put on the field's list in the collection form.
 * @returns Resolves once the page shows the empty collection.
 */
async function createSelectCollection(
  page: Page,
  fieldName: string,
  typeLabel: string,
  entries: string[] = [],
): Promise<void> {
  await page.getByRole('button', { name: 'New collection' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Cards');
  await addField(page, fieldName, typeLabel);
  for (const entry of entries) {
    await page.getByLabel(`New entry for ${fieldName}`).fill(entry);
    await page.getByLabel(`New entry for ${fieldName}`).press('Enter');
    await expect(page.getByRole('button', { name: `Remove ${entry} from ${fieldName}` })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByRole('button', { name: 'Add item' })).toBeVisible();
}

test.describe('custom fields', () => {
  test.beforeEach(async ({ page }) => {
    await openHome(page);
  });

  test('a field name must be unique', async ({ page }) => {
    await page.getByRole('button', { name: 'New collection' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Stamps');
    await addField(page, 'Maker', 'Single-line text');
    await page.getByLabel('New field name').fill(' maker ');
    await expect(visibleText(page, 'There is more than one field called "maker".')).toBeVisible();
    await expect(page.getByRole('button', { name: '+ Add field' })).toBeDisabled();

    await page.getByLabel('Name of field 1').fill('');
    await expect(visibleText(page, 'Every field needs a name.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create' })).toBeDisabled();
  });

  test('items fill in, show and search the custom fields', async ({ page }) => {
    await createCollectionWithFields(page);

    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByLabel('Title').fill('Penny Black');
    await page.getByLabel('Maker', { exact: true }).fill('Perkins Bacon');
    await page.getByLabel('Year', { exact: true }).fill('eighteen');
    await expect(visibleText(page, 'Enter a number, such as 12 or 3.5.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
    await page.getByLabel('Year', { exact: true }).fill('1840');
    await page.getByLabel('Bought', { exact: true }).fill('2024-05-31');
    await page.getByRole('switch', { name: 'Signed' }).click();
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Add Back' }).click();
    await (await chooser).setFiles(PHOTO);
    await expect(page.getByRole('button', { name: 'Change Back' })).toBeVisible();
    await saveForm(page);

    const row = page.getByRole('link', { name: 'Penny Black' });
    await expect(row).toContainText('Perkins Bacon · 1840');

    await row.click();
    await expect(page.getByRole('heading', { name: 'Penny Black' })).toBeVisible();
    for (const text of ['Maker', 'Perkins Bacon', 'Year', '1840', 'Signed', 'Yes']) {
      await expect(visibleText(page, text)).toBeVisible();
    }
    await expect(page.getByRole('img', { name: 'Back' })).toBeVisible();

    await page.getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByLabel('Year', { exact: true })).toHaveValue('1840');
    await expect(page.getByLabel('Bought', { exact: true })).toHaveValue('2024-05-31');
    await expect(page.getByRole('switch', { name: 'Signed' })).toBeChecked();
    await page.getByRole('button', { name: 'Remove Back' }).click();
    await saveForm(page);
    await expect(page.getByRole('img', { name: 'Back' })).toHaveCount(0);

    await page.goBack();
    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByLabel('Title').fill('Inverted Jenny');
    await saveForm(page);
    await page.getByPlaceholder('Search items').fill('perkins');
    await expect(rows(page)).toHaveText([/Penny Black/]);
  });

  test('search can be limited to chosen fields, images excluded', async ({ page }) => {
    await createCollectionWithFields(page);
    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByLabel('Title').fill('Penny Black');
    await page.getByLabel('Maker', { exact: true }).fill('Perkins Bacon');
    await page.getByRole('switch', { name: 'Signed' }).click();
    await saveForm(page);
    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByLabel('Title').fill('Perkins');
    await saveForm(page);

    await page.getByPlaceholder('Search items').fill('perkins');
    await expect(rows(page)).toHaveCount(2);

    await page.getByRole('button', { name: 'Choose fields to search' }).click();
    await expect(page.getByRole('checkbox')).toHaveText(['Title', 'Description', 'Maker', 'Year', 'Bought', 'Signed']);
    await page.getByRole('checkbox', { name: 'Maker', exact: true }).click();
    await expect(page.getByRole('checkbox', { name: 'Maker', exact: true })).toBeChecked();
    await expect(rows(page)).toHaveText([/Penny Black/]);
    await expect(visibleText(page, 'Searching only in Maker')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Choose fields to search' })).toHaveText('Fields · 1');

    await page.getByRole('checkbox', { name: 'Title', exact: true }).click();
    await expect(rows(page)).toHaveCount(2);
    await expect(visibleText(page, 'Searching only in Title, Maker')).toBeVisible();
    await page.getByRole('checkbox', { name: 'Maker', exact: true }).click();
    await expect(rows(page)).toHaveText([/Perkins/]);

    await page.getByRole('checkbox', { name: 'Title', exact: true }).click();
    await page.getByRole('checkbox', { name: 'Signed', exact: true }).click();
    await page.getByPlaceholder('Search items').fill('yes');
    await expect(rows(page)).toHaveText([/Penny Black/]);

    await page.getByRole('button', { name: 'Search all fields' }).click();
    await expect(page.getByRole('button', { name: 'Choose fields to search' })).toHaveText('Fields');
    await expect(visibleText(page, 'No matches')).toBeVisible();
  });

  test('renaming a field keeps its values; removing one deletes them', async ({ page }) => {
    await createCollectionWithFields(page);
    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByLabel('Title').fill('Penny Black');
    await page.getByLabel('Maker', { exact: true }).fill('Perkins Bacon');
    await page.getByLabel('Year', { exact: true }).fill('1840');
    await saveForm(page);

    await page.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Name of field 1').fill('Printer');
    const confirm = acceptNextDialog(page);
    await page.getByRole('button', { name: 'Remove field Year' }).click();
    expect(await confirm).toContain('1 item has a value for this field');
    await expect(page.getByRole('button', { name: 'Remove field Year' })).toHaveCount(0);
    await saveForm(page);

    await page.getByRole('link', { name: 'Penny Black' }).click();
    await expect(visibleText(page, 'Printer')).toBeVisible();
    await expect(visibleText(page, 'Perkins Bacon')).toBeVisible();
    await expect(visibleText(page, '1840')).toHaveCount(0);

    await page.getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByLabel('Year', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Printer', { exact: true })).toHaveValue('Perkins Bacon');
  });
});

test.describe('select fields', () => {
  test.beforeEach(async ({ page }) => {
    await openHome(page);
  });

  test('a single select suggests list entries and asks before adding a new one', async ({ page }) => {
    await createSelectCollection(page, 'Colour', 'Single select', ['Red', 'Blue']);
    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByLabel('Title').fill('Charizard');

    const colour = page.getByLabel('Colour', { exact: true });
    await colour.fill('bl');
    await expect(page.getByRole('button', { name: 'Choose Blue' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Choose Red' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Choose Blue' }).click();
    await expect(page.getByRole('button', { name: 'Remove Blue from Colour' })).toBeVisible();
    await expect(colour).toHaveValue('');

    await colour.fill('Green');
    const declined = dismissNextDialog(page);
    await colour.press('Enter');
    expect(await declined).toContain('"Green" is not in the list for Colour yet');
    await expect(page.getByRole('button', { name: 'Remove Green from Colour' })).toHaveCount(0);

    const accepted = acceptNextDialog(page);
    await colour.press('Enter');
    await accepted;
    await expect(page.getByRole('button', { name: 'Remove Green from Colour' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove Blue from Colour' })).toHaveCount(0);
    await saveForm(page);

    await expect(page.getByRole('link', { name: 'Charizard' })).toContainText('Green');
    await page.getByRole('button', { name: 'Edit' }).click();
    for (const entry of ['Red', 'Blue', 'Green']) {
      await expect(page.getByRole('button', { name: `Remove ${entry} from Colour` })).toBeVisible();
    }
  });

  test('a multi select keeps several entries, and removing an entry takes it off items', async ({ page }) => {
    await createSelectCollection(page, 'Sets', 'Multi select');

    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByLabel('Title').fill('Charizard');
    const sets = page.getByLabel('Sets', { exact: true });
    await sets.fill('Base');
    const first = acceptNextDialog(page);
    await sets.press('Enter');
    await first;
    await sets.fill('Jungle');
    const second = acceptNextDialog(page);
    await page.getByRole('button', { name: 'Add Jungle to the list' }).click();
    await second;
    await expect(page.getByRole('button', { name: 'Remove Base from Sets' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove Jungle from Sets' })).toBeVisible();
    await saveForm(page);
    await expect(page.getByRole('link', { name: 'Charizard' })).toContainText('Base, Jungle');

    await page.getByRole('button', { name: 'Add item' }).click();
    await page.getByLabel('Title').fill('Pikachu');
    await page.getByLabel('Sets', { exact: true }).fill('ba');
    await page.getByRole('button', { name: 'Choose Base' }).click();
    await page.getByLabel('Sets', { exact: true }).fill('BASE');
    await page.getByLabel('Sets', { exact: true }).press('Enter');
    await expect(page.getByRole('button', { name: 'Remove Base from Sets' })).toHaveCount(1);
    await saveForm(page);
    await expect(page.getByRole('link', { name: 'Pikachu' })).toContainText('Base');

    await page.getByRole('link', { name: 'Charizard' }).click();
    await expect(page.getByRole('heading', { name: 'Charizard' })).toBeVisible();
    await expect(visibleText(page, 'Jungle')).toBeVisible();
    await page.goBack();

    await page.getByRole('button', { name: 'Edit' }).click();
    const confirm = acceptNextDialog(page);
    await page.getByRole('button', { name: 'Remove Base from Sets' }).click();
    expect(await confirm).toContain('2 items use this entry');
    await saveForm(page);

    await expect(page.getByRole('link', { name: 'Charizard' })).toContainText('Jungle');
    await expect(page.getByRole('link', { name: 'Charizard' })).not.toContainText('Base');
    await expect(page.getByRole('link', { name: 'Pikachu' })).not.toContainText('Base');
  });
});
