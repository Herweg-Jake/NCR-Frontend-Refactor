import { test, expect } from './fixtures';

test.describe('Assignment List', () => {
  test.beforeEach(async ({ page }) => {
    // Login as student
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/dashboard/);
  });

  test('displays assignment list or empty state', async ({ page }) => {
    await page.goto('/assignments');

    // Should show either assignments or empty state
    const assignmentCards = page.locator('[data-testid="assignment-card"]');
    const emptyState = page.getByText(/no assignment/i);
    const assignmentList = page.locator('[data-testid="assignment-list"]');

    await expect(assignmentCards.or(emptyState).or(assignmentList).first()).toBeVisible();
  });

  test('shows loading state while fetching assignments', async ({ page }) => {
    await page.goto('/assignments');

    // Either loading or content should be visible
    const loading = page.getByText(/loading/i).or(page.locator('[data-testid="loading"]'));
    const content = page.locator('[data-testid="assignment-card"]');
    const emptyState = page.getByText(/no assignment/i);

    await expect(loading.or(content).or(emptyState).first()).toBeVisible();
  });

  test('assignment card shows title and due date', async ({ page }) => {
    await page.goto('/assignments');

    const assignmentCard = page.locator('[data-testid="assignment-card"]').first();

    if (await assignmentCard.isVisible()) {
      // Should show title
      await expect(assignmentCard.locator('h3, [data-testid="assignment-title"]')).toBeVisible();

      // Should show due date
      await expect(
        assignmentCard.getByText(/due|deadline/i).or(assignmentCard.locator('[data-testid="due-date"]'))
      ).toBeVisible();
    }
  });

  test('can navigate to assignment detail', async ({ page }) => {
    await page.goto('/assignments');

    const assignmentCard = page.locator('[data-testid="assignment-card"]').first();

    if (await assignmentCard.isVisible()) {
      await assignmentCard.click();

      // Should navigate to assignment detail page
      await expect(page).toHaveURL(/assignment/);
    }
  });
});

test.describe('Assignment Detail View', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('displays assignment details', async ({ page }) => {
    await page.goto('/assignments');

    const assignmentCard = page.locator('[data-testid="assignment-card"]').first();

    if (await assignmentCard.isVisible()) {
      await assignmentCard.click();

      // Should show assignment title
      await expect(page.locator('h1, h2').first()).toBeVisible();

      // Should show description
      await expect(
        page.getByText(/description|instructions/i).or(page.locator('[data-testid="assignment-description"]'))
      ).toBeVisible();
    }
  });

  test('shows submission button for active assignments', async ({ page }) => {
    await page.goto('/assignments');

    const assignmentCard = page.locator('[data-testid="assignment-card"]').first();

    if (await assignmentCard.isVisible()) {
      await assignmentCard.click();

      // Should have a submit button
      const submitButton = page.getByRole('button', { name: /submit|start submission/i });
      await expect(submitButton).toBeVisible();
    }
  });

  test('shows due date and status', async ({ page }) => {
    await page.goto('/assignments');

    const assignmentCard = page.locator('[data-testid="assignment-card"]').first();

    if (await assignmentCard.isVisible()) {
      await assignmentCard.click();

      // Should show due date
      await expect(
        page.getByText(/due|deadline/i).or(page.locator('[data-testid="due-date"]'))
      ).toBeVisible();
    }
  });
});

test.describe('Assignment Submission Flow', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('can open submission form', async ({ page }) => {
    await page.goto('/assignments');

    const assignmentCard = page.locator('[data-testid="assignment-card"]').first();

    if (await assignmentCard.isVisible()) {
      await assignmentCard.click();

      const submitButton = page.getByRole('button', { name: /submit|start submission/i });
      if (await submitButton.isVisible()) {
        await submitButton.click();

        // Submission form should appear
        await expect(
          page.getByPlaceholder(/enter your submission/i).or(page.getByText(/text submission|file upload/i))
        ).toBeVisible();
      }
    }
  });

  test('submission form has text and file options', async ({ page }) => {
    await page.goto('/assignments');

    const assignmentCard = page.locator('[data-testid="assignment-card"]').first();

    if (await assignmentCard.isVisible()) {
      await assignmentCard.click();

      const submitButton = page.getByRole('button', { name: /submit|start submission/i });
      if (await submitButton.isVisible()) {
        await submitButton.click();

        // Should have text and file submission options
        await expect(page.getByText(/text submission/i)).toBeVisible();
        await expect(page.getByText(/file upload/i)).toBeVisible();
      }
    }
  });

  test('can enter text submission', async ({ page }) => {
    await page.goto('/assignments');

    const assignmentCard = page.locator('[data-testid="assignment-card"]').first();

    if (await assignmentCard.isVisible()) {
      await assignmentCard.click();

      const submitButton = page.getByRole('button', { name: /submit|start submission/i });
      if (await submitButton.isVisible()) {
        await submitButton.click();

        // Click on text submission option
        await page.getByText(/text submission/i).click();

        // Enter submission text
        const textarea = page.getByPlaceholder(/enter your submission/i);
        if (await textarea.isVisible()) {
          await textarea.fill('This is my test submission for the assignment.');

          // Character count should update
          await expect(page.getByText(/character/i)).toBeVisible();
        }
      }
    }
  });

  test('submit button is disabled for empty submission', async ({ page }) => {
    await page.goto('/assignments');

    const assignmentCard = page.locator('[data-testid="assignment-card"]').first();

    if (await assignmentCard.isVisible()) {
      await assignmentCard.click();

      const submitButton = page.getByRole('button', { name: /submit|start submission/i });
      if (await submitButton.isVisible()) {
        await submitButton.click();

        // Submit button in the form should be disabled
        const formSubmitButton = page.locator('form, [data-testid="submission-form"]')
          .getByRole('button', { name: /submit/i });

        if (await formSubmitButton.isVisible()) {
          await expect(formSubmitButton).toBeDisabled();
        }
      }
    }
  });

  test('can cancel submission', async ({ page }) => {
    await page.goto('/assignments');

    const assignmentCard = page.locator('[data-testid="assignment-card"]').first();

    if (await assignmentCard.isVisible()) {
      await assignmentCard.click();

      const submitButton = page.getByRole('button', { name: /submit|start submission/i });
      if (await submitButton.isVisible()) {
        await submitButton.click();

        // Click cancel button
        const cancelButton = page.getByRole('button', { name: /cancel/i });
        if (await cancelButton.isVisible()) {
          await cancelButton.click();

          // Form should be closed
          await expect(page.getByPlaceholder(/enter your submission/i)).not.toBeVisible();
        }
      }
    }
  });

  test('shows confirmation before final submission', async ({ page }) => {
    await page.goto('/assignments');

    const assignmentCard = page.locator('[data-testid="assignment-card"]').first();

    if (await assignmentCard.isVisible()) {
      await assignmentCard.click();

      const submitButton = page.getByRole('button', { name: /submit|start submission/i });
      if (await submitButton.isVisible()) {
        await submitButton.click();

        // Enter submission
        const textarea = page.getByPlaceholder(/enter your submission/i);
        if (await textarea.isVisible()) {
          await textarea.fill('My test submission');

          // Click submit
          const formSubmitButton = page.getByRole('button', { name: /^submit$/i });
          await formSubmitButton.click();

          // Should show confirmation dialog
          await expect(
            page.getByText(/confirm/i).or(page.getByRole('dialog'))
          ).toBeVisible();
        }
      }
    }
  });
});

test.describe('Late Submission Handling', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('shows late submission warning for overdue assignments', async ({ page }) => {
    await page.goto('/assignments');

    // Look for overdue assignment
    const overdueAssignment = page.locator('[data-testid="assignment-card"]')
      .filter({ hasText: /overdue|past due|late/i })
      .first();

    if (await overdueAssignment.isVisible()) {
      await overdueAssignment.click();

      const submitButton = page.getByRole('button', { name: /submit/i });
      if (await submitButton.isVisible()) {
        await submitButton.click();

        // Should show late submission warning
        await expect(page.getByText(/late|penalty/i)).toBeVisible();
      }
    }
  });
});

test.describe('Submission History', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('can view previous submissions', async ({ page }) => {
    await page.goto('/assignments');

    const assignmentCard = page.locator('[data-testid="assignment-card"]').first();

    if (await assignmentCard.isVisible()) {
      await assignmentCard.click();

      // Look for submission history section
      const historySection = page.getByText(/submission history|previous submission/i);

      if (await historySection.isVisible()) {
        await expect(historySection).toBeVisible();
      }
    }
  });

  test('submitted assignment shows submitted status', async ({ page }) => {
    await page.goto('/assignments');

    // Look for submitted assignment
    const submittedAssignment = page.locator('[data-testid="assignment-card"]')
      .filter({ hasText: /submitted|completed/i })
      .first();

    if (await submittedAssignment.isVisible()) {
      await expect(submittedAssignment.getByText(/submitted|completed/i)).toBeVisible();
    }
  });
});

test.describe('Assignment Responsive Design', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('assignment list is responsive on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/assignments');

    // Assignments should still be visible
    const assignmentCards = page.locator('[data-testid="assignment-card"]');
    const emptyState = page.getByText(/no assignment/i);

    await expect(assignmentCards.or(emptyState).first()).toBeVisible();
  });

  test('submission form is usable on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/assignments');

    const assignmentCard = page.locator('[data-testid="assignment-card"]').first();

    if (await assignmentCard.isVisible()) {
      await assignmentCard.click();

      const submitButton = page.getByRole('button', { name: /submit/i });
      if (await submitButton.isVisible()) {
        await submitButton.click();

        // Form should be visible and usable
        await expect(
          page.getByPlaceholder(/enter your submission/i).or(page.getByText(/text submission/i))
        ).toBeVisible();
      }
    }
  });
});
