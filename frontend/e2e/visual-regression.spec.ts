import { test, expect } from '@playwright/test';

/**
 * Visual Regression Tests
 *
 * These tests capture screenshots of key pages and compare them against
 * baseline images to detect unintended visual changes.
 *
 * To update baselines: npx playwright test --update-snapshots
 */

test.describe('Visual Regression - Login Page', () => {
  test('login page matches snapshot', async ({ page }) => {
    await page.goto('/login');

    // Wait for page to be fully loaded
    await page.waitForLoadState('networkidle');

    // Take full page screenshot
    await expect(page).toHaveScreenshot('login-page.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });

  test('login page on mobile matches snapshot', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('login-page-mobile.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });

  test('login error state matches snapshot', async ({ page }) => {
    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    // Trigger an error by submitting invalid credentials
    await page.getByLabel(/username/i).fill('invalid');
    await page.getByLabel(/password/i).fill('invalid');
    await page.getByRole('button', { name: /login/i }).click();

    // Wait for error message
    await page.waitForTimeout(1000);

    await expect(page).toHaveScreenshot('login-page-error.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });
});

test.describe('Visual Regression - Student Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/dashboard/);
  });

  test('student dashboard matches snapshot', async ({ page }) => {
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('student-dashboard.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });

  test('student dashboard on tablet matches snapshot', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('student-dashboard-tablet.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });

  test('student dashboard on mobile matches snapshot', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('student-dashboard-mobile.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });
});

test.describe('Visual Regression - VM List', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('VM list page matches snapshot', async ({ page }) => {
    await page.goto('/vms');
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('vm-list.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });

  test('VM list on mobile matches snapshot', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/vms');
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('vm-list-mobile.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });
});

test.describe('Visual Regression - Assignments', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('assignments list matches snapshot', async ({ page }) => {
    await page.goto('/assignments');
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('assignments-list.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });

  test('assignments list on mobile matches snapshot', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/assignments');
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('assignments-list-mobile.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });
});

test.describe('Visual Regression - Instructor Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('instructor');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/instructor/);
  });

  test('instructor dashboard matches snapshot', async ({ page }) => {
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('instructor-dashboard.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });

  test('instructor dashboard on mobile matches snapshot', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('instructor-dashboard-mobile.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });
});

test.describe('Visual Regression - Admin Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('admin');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/admin/);
  });

  test('admin dashboard matches snapshot', async ({ page }) => {
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('admin-dashboard.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });

  test('admin dashboard on mobile matches snapshot', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('admin-dashboard-mobile.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });

  test('user management page matches snapshot', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
      await page.waitForLoadState('networkidle');

      await expect(page).toHaveScreenshot('admin-users.png', {
        fullPage: true,
        animations: 'disabled',
      });
    }
  });
});

test.describe('Visual Regression - Dark Mode', () => {
  test('login page dark mode matches snapshot', async ({ page }) => {
    // Set dark mode preference
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('login-page-dark.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });

  test('dashboard dark mode matches snapshot', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/dashboard/);
    await page.waitForLoadState('networkidle');

    await expect(page).toHaveScreenshot('dashboard-dark.png', {
      fullPage: true,
      animations: 'disabled',
    });
  });
});

test.describe('Visual Regression - Components', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('loading spinner matches snapshot', async ({ page }) => {
    // Capture during page load
    await page.goto('/vms');

    // Try to capture loading state (timing dependent)
    const loading = page.locator('[data-testid="loading"]').or(page.getByText(/loading/i));
    if (await loading.isVisible({ timeout: 1000 }).catch(() => false)) {
      await expect(loading).toHaveScreenshot('loading-spinner.png', {
        animations: 'disabled',
      });
    }
  });

  test('empty state matches snapshot', async ({ page }) => {
    await page.goto('/vms');
    await page.waitForLoadState('networkidle');

    const emptyState = page.getByText(/no virtual machines/i);
    if (await emptyState.isVisible({ timeout: 2000 }).catch(() => false)) {
      await expect(emptyState.locator('..')).toHaveScreenshot('empty-state.png', {
        animations: 'disabled',
      });
    }
  });
});
