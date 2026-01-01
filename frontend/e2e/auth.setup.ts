import { test as setup, expect } from '@playwright/test';
import path from 'path';

const authFile = path.join(__dirname, '../.playwright/.auth/user.json');

/**
 * Authentication setup - runs before other tests to establish auth state
 * This creates a storage state file that other tests can reuse
 */
setup('authenticate as student', async ({ page }) => {
  // Navigate to login page
  await page.goto('/login');

  // Wait for the login form to be visible
  await expect(page.getByText('Nevada Cyber Range')).toBeVisible();

  // Fill in credentials (using mock mode credentials)
  await page.getByLabel(/username/i).fill('student');
  await page.getByLabel(/password/i).fill('password');

  // Click login button
  await page.getByRole('button', { name: /login/i }).click();

  // Wait for successful navigation to dashboard
  await expect(page).toHaveURL(/dashboard/);

  // Verify we're logged in by checking for dashboard content
  await expect(page.getByText(/dashboard/i)).toBeVisible();

  // Save signed-in state to file
  await page.context().storageState({ path: authFile });
});

// Additional auth setups for different roles
setup.describe('role-based auth', () => {
  setup('authenticate as instructor', async ({ page }) => {
    const instructorAuthFile = path.join(__dirname, '../.playwright/.auth/instructor.json');

    await page.goto('/login');
    await page.getByLabel(/username/i).fill('instructor');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();

    await expect(page).toHaveURL(/instructor/);
    await page.context().storageState({ path: instructorAuthFile });
  });

  setup('authenticate as admin', async ({ page }) => {
    const adminAuthFile = path.join(__dirname, '../.playwright/.auth/admin.json');

    await page.goto('/login');
    await page.getByLabel(/username/i).fill('admin');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();

    await expect(page).toHaveURL(/admin/);
    await page.context().storageState({ path: adminAuthFile });
  });
});
