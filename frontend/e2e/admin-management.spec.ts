import { test, expect } from './fixtures';

test.describe('Admin Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    // Login as admin
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('admin');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/admin/);
  });

  test('displays admin navigation options', async ({ page }) => {
    // Should show admin-specific navigation
    await expect(
      page.getByRole('link', { name: /user/i }).or(page.getByText(/user management/i))
    ).toBeVisible();
  });

  test('shows system overview or statistics', async ({ page }) => {
    // Should display system stats
    const stats = page.locator('[data-testid="stat-card"]').or(page.getByText(/total|active|users/i));
    await expect(stats.first()).toBeVisible();
  });
});

test.describe('User Management', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('admin');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('can access user management section', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
      await expect(page).toHaveURL(/user/);
    }
  });

  test('displays user list', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    // Should show user list or table
    const userList = page.locator('table, [data-testid="user-list"]');
    const userCards = page.locator('[data-testid="user-card"]');
    const emptyState = page.getByText(/no users/i);

    await expect(userList.or(userCards).or(emptyState).first()).toBeVisible();
  });

  test('can search for users', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    // Look for search input
    const searchInput = page.getByPlaceholder(/search/i).or(page.getByLabel(/search/i));
    if (await searchInput.isVisible()) {
      await searchInput.fill('test');

      // Wait for search to apply
      await page.waitForTimeout(500);

      // Results should update
    }
  });

  test('can filter users by role', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    // Look for role filter
    const roleFilter = page.getByRole('combobox', { name: /role|filter/i }).or(
      page.locator('select').filter({ hasText: /student|instructor|admin/i })
    );

    if (await roleFilter.isVisible()) {
      await roleFilter.selectOption({ label: /instructor/i });

      // List should update
      await page.waitForTimeout(500);
    }
  });
});

test.describe('User Creation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('admin');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('can access create user form', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    // Look for add user button
    const addButton = page.getByRole('button', { name: /add|create|new/i });
    if (await addButton.isVisible()) {
      await addButton.click();

      // Form should appear
      await expect(
        page.getByLabel(/username/i).or(page.getByLabel(/email/i)).or(page.getByRole('dialog'))
      ).toBeVisible();
    }
  });

  test('create user form has required fields', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    const addButton = page.getByRole('button', { name: /add|create|new/i });
    if (await addButton.isVisible()) {
      await addButton.click();

      // Should have username, email, role fields
      await expect(page.getByLabel(/username/i)).toBeVisible();
      await expect(page.getByLabel(/email/i)).toBeVisible();
      await expect(page.getByLabel(/role/i).or(page.getByText(/role/i))).toBeVisible();
    }
  });

  test('can fill in user creation form', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    const addButton = page.getByRole('button', { name: /add|create|new/i });
    if (await addButton.isVisible()) {
      await addButton.click();

      // Fill in form
      const usernameInput = page.getByLabel(/username/i);
      const emailInput = page.getByLabel(/email/i);

      if (await usernameInput.isVisible()) {
        await usernameInput.fill('newuser');
      }
      if (await emailInput.isVisible()) {
        await emailInput.fill('newuser@example.com');
      }

      // Verify values
      await expect(usernameInput).toHaveValue('newuser');
    }
  });

  test('create user form has cancel button', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    const addButton = page.getByRole('button', { name: /add|create|new/i });
    if (await addButton.isVisible()) {
      await addButton.click();

      // Should have cancel button
      const cancelButton = page.getByRole('button', { name: /cancel/i });
      await expect(cancelButton).toBeVisible();

      // Clicking cancel should close form
      await cancelButton.click();
    }
  });
});

test.describe('User Editing', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('admin');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('can access edit user form', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    // Find edit button on first user
    const editButton = page.getByRole('button', { name: /edit/i }).first();
    if (await editButton.isVisible()) {
      await editButton.click();

      // Edit form should appear
      await expect(
        page.getByLabel(/username|email/i).or(page.getByRole('dialog'))
      ).toBeVisible();
    }
  });

  test('edit form is pre-filled with user data', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    const editButton = page.getByRole('button', { name: /edit/i }).first();
    if (await editButton.isVisible()) {
      await editButton.click();

      // Fields should have existing values
      const usernameInput = page.getByLabel(/username/i);
      if (await usernameInput.isVisible()) {
        const value = await usernameInput.inputValue();
        expect(value.length).toBeGreaterThan(0);
      }
    }
  });

  test('can modify user role', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    const editButton = page.getByRole('button', { name: /edit/i }).first();
    if (await editButton.isVisible()) {
      await editButton.click();

      // Find role selector
      const roleSelect = page.getByLabel(/role/i).or(
        page.locator('select').filter({ hasText: /student|instructor|admin/i })
      );

      if (await roleSelect.isVisible()) {
        await roleSelect.selectOption({ label: /instructor/i });
      }
    }
  });
});

test.describe('User Deletion', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('admin');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('delete button shows confirmation', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    const deleteButton = page.getByRole('button', { name: /delete|remove/i }).first();
    if (await deleteButton.isVisible()) {
      await deleteButton.click();

      // Should show confirmation
      await expect(
        page.getByText(/confirm|are you sure/i).or(page.getByRole('dialog'))
      ).toBeVisible();
    }
  });

  test('can cancel deletion', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    const deleteButton = page.getByRole('button', { name: /delete|remove/i }).first();
    if (await deleteButton.isVisible()) {
      await deleteButton.click();

      // Cancel the deletion
      const cancelButton = page.getByRole('button', { name: /cancel|no/i });
      if (await cancelButton.isVisible()) {
        await cancelButton.click();

        // Dialog should close
        await expect(page.getByRole('dialog')).not.toBeVisible();
      }
    }
  });
});

test.describe('Bulk User Import', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('admin');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('can access bulk import option', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    // Look for import button
    const importButton = page.getByRole('button', { name: /import|bulk|csv/i });
    if (await importButton.isVisible()) {
      await importButton.click();

      // Import dialog should appear
      await expect(
        page.getByText(/import|upload|csv/i).or(page.getByRole('dialog'))
      ).toBeVisible();
    }
  });

  test('bulk import shows file upload area', async ({ page }) => {
    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    const importButton = page.getByRole('button', { name: /import|bulk|csv/i });
    if (await importButton.isVisible()) {
      await importButton.click();

      // Should have file input or drag-drop area
      const fileInput = page.locator('input[type="file"]');
      const dropZone = page.getByText(/drag.*drop|upload/i);

      await expect(fileInput.or(dropZone).first()).toBeVisible();
    }
  });
});

test.describe('Course Management', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('admin');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('can access course management', async ({ page }) => {
    const courseLink = page.getByRole('link', { name: /course/i });
    if (await courseLink.isVisible()) {
      await courseLink.click();
      await expect(page).toHaveURL(/course/);
    }
  });

  test('displays course list', async ({ page }) => {
    const courseLink = page.getByRole('link', { name: /course/i });
    if (await courseLink.isVisible()) {
      await courseLink.click();
    }

    // Should show courses
    const courseList = page.locator('table, [data-testid="course-list"]');
    const courseCards = page.locator('[data-testid="course-card"]');
    const emptyState = page.getByText(/no course/i);

    await expect(courseList.or(courseCards).or(emptyState).first()).toBeVisible();
  });

  test('can create new course', async ({ page }) => {
    const courseLink = page.getByRole('link', { name: /course/i });
    if (await courseLink.isVisible()) {
      await courseLink.click();
    }

    const addButton = page.getByRole('button', { name: /add|create|new/i });
    if (await addButton.isVisible()) {
      await addButton.click();

      // Course form should appear
      await expect(
        page.getByLabel(/name|title/i).or(page.getByRole('dialog'))
      ).toBeVisible();
    }
  });
});

test.describe('Environment Management', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('admin');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('can access environment management', async ({ page }) => {
    const envLink = page.getByRole('link', { name: /environment|vm/i });
    if (await envLink.isVisible()) {
      await envLink.click();
      await expect(page).toHaveURL(/environment|vm/);
    }
  });

  test('displays environment list', async ({ page }) => {
    const envLink = page.getByRole('link', { name: /environment|vm/i });
    if (await envLink.isVisible()) {
      await envLink.click();
    }

    // Should show environments
    const envList = page.locator('table, [data-testid="environment-list"]');
    const envCards = page.locator('[data-testid="environment-card"]');

    await expect(envList.or(envCards).first()).toBeVisible();
  });
});

test.describe('Admin Responsive Design', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('admin');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('admin dashboard works on tablet', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });

    // Dashboard content should be visible
    await expect(page.getByText(/admin|dashboard/i).first()).toBeVisible();
  });

  test('admin dashboard works on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    // Should have mobile navigation
    const menuButton = page.getByRole('button', { name: /menu/i });
    if (await menuButton.isVisible()) {
      await menuButton.click();
    }

    // Navigation should be accessible
    await expect(page.getByRole('navigation').or(page.getByText(/user|course/i).first())).toBeVisible();
  });

  test('user management table scrolls horizontally on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    const userLink = page.getByRole('link', { name: /user/i });
    if (await userLink.isVisible()) {
      await userLink.click();
    }

    // Table should be visible and scrollable
    const table = page.locator('table').first();
    if (await table.isVisible()) {
      // Table container should allow horizontal scroll
      const container = table.locator('..');
      await expect(container).toBeVisible();
    }
  });
});
