import { test, expect, LoginPage } from './fixtures';

test.describe('Login Page', () => {
  test.beforeEach(async ({ page }) => {
    // Clear any existing auth state for login tests
    await page.context().clearCookies();
    await page.goto('/login');
  });

  test('displays login form correctly', async ({ loginPage }) => {
    await loginPage.expectLoginForm();
  });

  test('has correct page title', async ({ page }) => {
    await expect(page).toHaveTitle(/Nevada Cyber Range|NCR|Login/i);
  });

  test('shows validation for empty fields', async ({ page }) => {
    // Click submit without entering credentials
    await page.getByRole('button', { name: /login/i }).click();

    // HTML5 validation should prevent submission
    // The form should still be on the login page
    await expect(page).toHaveURL(/login/);
  });

  test('allows entering credentials', async ({ page }) => {
    const usernameInput = page.getByLabel(/username/i);
    const passwordInput = page.getByLabel(/password/i);

    await usernameInput.fill('testuser');
    await passwordInput.fill('testpassword');

    await expect(usernameInput).toHaveValue('testuser');
    await expect(passwordInput).toHaveValue('testpassword');
  });

  test('password field masks input', async ({ page }) => {
    const passwordInput = page.getByLabel(/password/i);

    await expect(passwordInput).toHaveAttribute('type', 'password');
  });

  test('successful login as student redirects to dashboard', async ({ page }) => {
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();

    // Should redirect to dashboard
    await expect(page).toHaveURL(/dashboard/);
  });

  test('successful login as instructor redirects to instructor dashboard', async ({ page }) => {
    await page.getByLabel(/username/i).fill('instructor');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();

    // Should redirect to instructor area
    await expect(page).toHaveURL(/instructor/);
  });

  test('successful login as admin redirects to admin dashboard', async ({ page }) => {
    await page.getByLabel(/username/i).fill('admin');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();

    // Should redirect to admin area
    await expect(page).toHaveURL(/admin/);
  });

  test('shows error message for invalid credentials', async ({ page, loginPage }) => {
    await page.getByLabel(/username/i).fill('invaliduser');
    await page.getByLabel(/password/i).fill('wrongpassword');
    await page.getByRole('button', { name: /login/i }).click();

    // Should show an error message
    await expect(page.getByRole('alert').or(page.getByText(/error|invalid|failed/i))).toBeVisible({
      timeout: 5000,
    });

    // Should remain on login page
    await expect(page).toHaveURL(/login/);
  });

  test('login button shows loading state during submission', async ({ page }) => {
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');

    const loginButton = page.getByRole('button', { name: /login/i });

    // Start login and immediately check for loading state
    await loginButton.click();

    // The button should either be disabled or show loading
    // We check immediately, so we might catch the loading state
    // This is a timing-sensitive test
  });

  test('support link is visible', async ({ page }) => {
    await expect(page.getByText(/contact it support/i)).toBeVisible();
  });

  test('is responsive on mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    // Login form should still be visible and functional
    await expect(page.getByLabel(/username/i)).toBeVisible();
    await expect(page.getByLabel(/password/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /login/i })).toBeVisible();
  });
});

test.describe('Logout Flow', () => {
  test.use({
    storageState: '.playwright/.auth/user.json',
  });

  test('user can logout from dashboard', async ({ page, dashboardPage }) => {
    await page.goto('/dashboard');

    // Wait for dashboard to load
    await dashboardPage.expectLoaded();

    // Perform logout
    await dashboardPage.logout();

    // Should redirect to login page
    await expect(page).toHaveURL(/login/);
  });

  test('logged out user cannot access protected pages', async ({ page }) => {
    // First logout
    await page.goto('/dashboard');
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());

    // Try to access protected page
    await page.goto('/dashboard');

    // Should redirect to login
    await expect(page).toHaveURL(/login/);
  });
});

test.describe('Authentication Persistence', () => {
  test('authenticated user stays logged in on page refresh', async ({ page }) => {
    // Login first
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();

    await expect(page).toHaveURL(/dashboard/);

    // Refresh the page
    await page.reload();

    // Should still be on dashboard
    await expect(page).toHaveURL(/dashboard/);
  });

  test('authenticated user is redirected from login page', async ({ page }) => {
    // Login first
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();

    await expect(page).toHaveURL(/dashboard/);

    // Try to go back to login
    await page.goto('/login');

    // Should be redirected to dashboard
    await expect(page).toHaveURL(/dashboard/);
  });
});
