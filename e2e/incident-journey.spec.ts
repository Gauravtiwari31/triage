import { expect, test, type Page } from '@playwright/test';
import { DEMO_DEV_PASSWORDS, DEMO_USERS } from '../server/scripts/demo-seed.js';

// The two workflows that matter most (docs/REQUIREMENTS.md, W1 and W2), through the real app:
// a responder handles an incident, and a customer with no account sees only what is public.

const TITLE = 'Order emails are not being sent';
const UPDATE = 'The mail provider has a stuck queue. We are switching to the backup.';
const NOTE = 'Provider says their queue is stuck, do not tell customers yet';

async function changeStatus(page: Page, status: string, message: string) {
  await page.getByRole('button', { name: 'Change status' }).click();
  const dialog = page.getByRole('dialog', { name: 'Change status' });
  await dialog.getByLabel('Status').selectOption(status);
  await dialog.getByLabel('Message').fill(message);
  await dialog.getByRole('button', { name: 'Change status' }).click();
}

test('a responder declares an incident and customers see it on the status page', async ({
  page,
  browser,
}) => {
  await test.step('sign in from a deep link and land on that page', async () => {
    await page.goto('/incidents/new');
    await page.getByLabel('Email').fill(DEMO_USERS.responder.email);
    await page.getByLabel('Password').fill(DEMO_DEV_PASSWORDS.responder);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Declare an incident' })).toBeVisible();
  });

  await test.step('an empty form is refused, field by field', async () => {
    await page.getByRole('button', { name: 'Declare incident' }).click();
    await expect(page.getByText('Use at least 5 characters')).toBeVisible();
    await expect(page.getByText('Choose how bad it is')).toBeVisible();
    await expect(page.getByText('Choose at least one service')).toBeVisible();
  });

  await test.step('declare it, and acknowledge', async () => {
    await page.getByLabel('Title').fill(TITLE);
    await page.getByLabel(/^SEV2/).check();
    await page.getByLabel('Notifications').check();
    await page.getByRole('button', { name: 'Declare incident' }).click();

    await expect(page.getByRole('heading', { name: TITLE })).toBeVisible();
    await expect(page.getByText('INC-0041', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Acknowledge' }).click();
    await expect(page.getByRole('button', { name: 'Acknowledge' })).toBeHidden();
  });

  await test.step('add an internal note', async () => {
    await page.getByLabel('Add a note').fill(NOTE);
    await page.getByRole('button', { name: 'Add note' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: NOTE })).toBeVisible();
  });

  await test.step('change the status, with a message for customers', async () => {
    await changeStatus(page, 'Identified', UPDATE);
    await expect(page.getByText('Status changed to Identified')).toBeVisible();
  });

  await test.step('find it in the list by its number', async () => {
    await page.getByRole('link', { name: 'Incidents', exact: true }).click();
    await page.getByLabel('Search').fill('INC-41');
    await page.getByLabel('Search').press('Enter');
    await expect(page.getByText('1 incident', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: TITLE })).toBeVisible();
    await expect(page).toHaveURL('/incidents?q=INC-41');
  });

  // A new browser context has no session cookie, like someone who never signed in.
  const customer = await browser.newContext();
  const statusPage = await customer.newPage();

  await test.step('a customer sees the outage and the message, and nothing internal', async () => {
    await statusPage.goto('/status');

    await expect(statusPage.getByRole('heading', { name: TITLE })).toBeVisible();
    await expect(
      statusPage.getByRole('listitem').filter({ hasText: 'Notifications' }).last(),
    ).toContainText('Partial outage');
    await expect(statusPage.getByText(UPDATE)).toBeVisible();
    await expect(statusPage.locator('body')).not.toContainText(NOTE);
    await expect(statusPage.locator('body')).not.toContainText(DEMO_USERS.responder.name);
  });

  await test.step('once it is resolved, it leaves the status page', async () => {
    await page.getByRole('link', { name: TITLE }).click();
    await changeStatus(page, 'Resolved', 'Emails are going out again.');
    await expect(page.getByText('Status changed to Resolved')).toBeVisible();

    await statusPage.reload();
    await expect(statusPage.getByRole('heading', { name: 'Services' })).toBeVisible();
    await expect(statusPage.getByRole('heading', { name: TITLE })).toBeHidden();
  });

  await customer.close();
});
