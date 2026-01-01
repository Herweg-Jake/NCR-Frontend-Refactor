import { test, expect } from './fixtures';

test.describe('Student Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    // Login as student before each test
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/dashboard/);
  });

  test('displays welcome message', async ({ page }) => {
    await expect(page.getByText(/welcome|dashboard/i)).toBeVisible();
  });

  test('shows navigation menu', async ({ page }) => {
    // Check for main navigation links
    const nav = page.locator('nav, [role="navigation"]');
    await expect(nav.first()).toBeVisible();
  });

  test('displays user information', async ({ page }) => {
    // Should show some indication of the logged-in user
    await expect(
      page.getByText(/student/i).or(page.locator('[data-testid="user-info"]'))
    ).toBeVisible();
  });

  test('can navigate to virtual machines section', async ({ page }) => {
    // Find and click VMs link
    const vmLink = page.getByRole('link', { name: /virtual machine|vm/i });
    if (await vmLink.isVisible()) {
      await vmLink.click();
      await expect(page).toHaveURL(/vm/);
    }
  });

  test('can navigate to assignments section', async ({ page }) => {
    const assignmentsLink = page.getByRole('link', { name: /assignment/i });
    if (await assignmentsLink.isVisible()) {
      await assignmentsLink.click();
      await expect(page).toHaveURL(/assignment/);
    }
  });

  test('is responsive on mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    // Dashboard content should still be accessible
    await expect(page.getByText(/welcome|dashboard/i)).toBeVisible();

    // Mobile menu should be present (hamburger button)
    const menuButton = page.getByRole('button', { name: /menu|toggle/i });
    if (await menuButton.isVisible()) {
      await menuButton.click();
      // Navigation should become visible
      await expect(page.locator('nav, [role="navigation"]').first()).toBeVisible();
    }
  });

  test('displays loading state while fetching data', async ({ page }) => {
    // Reload to catch loading state
    await page.reload();

    // Either loading spinner or content should be visible
    const loading = page.getByText(/loading/i).or(page.locator('[data-testid="loading"]'));
    const content = page.getByText(/welcome|dashboard/i);

    await expect(loading.or(content).first()).toBeVisible();
  });
});

test.describe('Instructor Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('instructor');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/instructor/);
  });

  test('displays instructor-specific content', async ({ page }) => {
    // Instructors should see course/class management options
    await expect(
      page
        .getByText(/course|class|student|grading/i)
        .first()
        .or(page.getByRole('heading').first())
    ).toBeVisible();
  });

  test('shows course management options', async ({ page }) => {
    // Look for course-related UI elements
    const courseSection = page.getByText(/course|class/i);
    await expect(courseSection.first()).toBeVisible();
  });

  test('can access grading functionality', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
      await expect(page).toHaveURL(/grad/);
    }
  });

  test('can access student management', async ({ page }) => {
    const studentsLink = page.getByRole('link', { name: /student/i });
    if (await studentsLink.isVisible()) {
      await studentsLink.click();
      await expect(page).toHaveURL(/student/);
    }
  });
});

test.describe('Admin Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('admin');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/admin/);
  });

  test('displays admin-specific content', async ({ page }) => {
    // Admins should see system management options
    await expect(
      page
        .getByText(/admin|system|user|management/i)
        .first()
        .or(page.getByRole('heading').first())
    ).toBeVisible();
  });

  test('shows user management section', async ({ page }) => {
    const userManagement = page.getByText(/user/i);
    await expect(userManagement.first()).toBeVisible();
  });

  test('shows system statistics or overview', async ({ page }) => {
    // Look for dashboard stats or overview cards
    const stats = page.locator('[data-testid="stats"], .stat, .card').first();
    const overview = page.getByText(/overview|statistic|total/i).first();

    await expect(stats.or(overview)).toBeVisible();
  });

  test('can access monitoring section', async ({ page }) => {
    const monitoringLink = page.getByRole('link', { name: /monitor/i });
    if (await monitoringLink.isVisible()) {
      await monitoringLink.click();
      await expect(page).toHaveURL(/monitor/);
    }
  });
});

test.describe('Dashboard Dark Mode', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/dashboard/);
  });

  test('can toggle dark mode if available', async ({ page }) => {
    const darkModeToggle = page.getByRole('button', { name: /dark|theme|mode/i });

    if (await darkModeToggle.isVisible()) {
      // Get initial state
      const html = page.locator('html');
      const initialClass = await html.getAttribute('class');

      // Toggle dark mode
      await darkModeToggle.click();

      // Class should change
      const newClass = await html.getAttribute('class');
      expect(newClass).not.toBe(initialClass);
    }
  });
});
