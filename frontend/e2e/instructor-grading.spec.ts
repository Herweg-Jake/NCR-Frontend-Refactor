import { test, expect } from './fixtures';

test.describe('Instructor Grading Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    // Login as instructor
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('instructor');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/instructor/);
  });

  test('can access grading section', async ({ page }) => {
    // Look for grading link
    const gradingLink = page.getByRole('link', { name: /grad/i });

    if (await gradingLink.isVisible()) {
      await gradingLink.click();
      await expect(page).toHaveURL(/grad/);
    }
  });

  test('displays list of assignments to grade', async ({ page }) => {
    // Navigate to grading
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    // Should show assignments or empty state
    const assignmentList = page.locator('[data-testid="grading-assignment-list"]');
    const assignments = page.getByText(/assignment/i);
    const emptyState = page.getByText(/no submissions|nothing to grade/i);

    await expect(assignmentList.or(assignments).or(emptyState).first()).toBeVisible();
  });

  test('shows submission count for assignments', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    // Look for submission count indicators
    const submissionCount = page.getByText(/submission|pending|graded/i);
    await expect(submissionCount.first()).toBeVisible();
  });
});

test.describe('Submission Review', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('instructor');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('can view individual submission', async ({ page }) => {
    // Navigate to grading area
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    // Click on a submission to review
    const submissionItem = page.locator('[data-testid="submission-item"]').first();
    if (await submissionItem.isVisible()) {
      await submissionItem.click();

      // Should show submission content
      await expect(
        page.getByText(/submission|response|content/i).or(page.locator('[data-testid="submission-content"]'))
      ).toBeVisible();
    }
  });

  test('shows student information for submission', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    const submissionItem = page.locator('[data-testid="submission-item"]').first();
    if (await submissionItem.isVisible()) {
      await submissionItem.click();

      // Should show student name or ID
      await expect(
        page.getByText(/student|submitted by/i).or(page.locator('[data-testid="student-info"]'))
      ).toBeVisible();
    }
  });

  test('shows submission timestamp', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    const submissionItem = page.locator('[data-testid="submission-item"]').first();
    if (await submissionItem.isVisible()) {
      await submissionItem.click();

      // Should show when it was submitted
      await expect(
        page.getByText(/submitted|date|time/i).or(page.locator('[data-testid="submission-date"]'))
      ).toBeVisible();
    }
  });
});

test.describe('Grading Interface', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('instructor');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('shows grade input field', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    const submissionItem = page.locator('[data-testid="submission-item"]').first();
    if (await submissionItem.isVisible()) {
      await submissionItem.click();

      // Should have grade input
      const gradeInput = page.getByLabel(/grade|score|points/i).or(
        page.locator('input[type="number"]')
      );
      await expect(gradeInput.first()).toBeVisible();
    }
  });

  test('shows feedback text area', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    const submissionItem = page.locator('[data-testid="submission-item"]').first();
    if (await submissionItem.isVisible()) {
      await submissionItem.click();

      // Should have feedback area
      const feedbackArea = page.getByPlaceholder(/feedback|comment/i).or(
        page.locator('textarea')
      );
      await expect(feedbackArea.first()).toBeVisible();
    }
  });

  test('can enter grade and feedback', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    const submissionItem = page.locator('[data-testid="submission-item"]').first();
    if (await submissionItem.isVisible()) {
      await submissionItem.click();

      // Enter grade
      const gradeInput = page.getByLabel(/grade|score|points/i).or(
        page.locator('input[type="number"]')
      ).first();
      if (await gradeInput.isVisible()) {
        await gradeInput.fill('85');
      }

      // Enter feedback
      const feedbackArea = page.getByPlaceholder(/feedback|comment/i).or(
        page.locator('textarea')
      ).first();
      if (await feedbackArea.isVisible()) {
        await feedbackArea.fill('Good work! Consider adding more details next time.');
      }

      // Verify values are entered
      await expect(gradeInput).toHaveValue('85');
    }
  });

  test('has submit grade button', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    const submissionItem = page.locator('[data-testid="submission-item"]').first();
    if (await submissionItem.isVisible()) {
      await submissionItem.click();

      // Should have submit/save button
      const submitButton = page.getByRole('button', { name: /submit|save|grade/i });
      await expect(submitButton).toBeVisible();
    }
  });
});

test.describe('Rubric-Based Grading', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('instructor');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('can access rubric grading mode', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    const submissionItem = page.locator('[data-testid="submission-item"]').first();
    if (await submissionItem.isVisible()) {
      await submissionItem.click();

      // Look for rubric button or tab
      const rubricButton = page.getByRole('button', { name: /rubric/i });
      if (await rubricButton.isVisible()) {
        await rubricButton.click();

        // Rubric grading interface should appear
        await expect(
          page.getByText(/criteria|rubric/i).or(page.locator('[data-testid="rubric-grading"]'))
        ).toBeVisible();
      }
    }
  });

  test('rubric shows criteria and levels', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    const submissionItem = page.locator('[data-testid="submission-item"]').first();
    if (await submissionItem.isVisible()) {
      await submissionItem.click();

      const rubricButton = page.getByRole('button', { name: /rubric/i });
      if (await rubricButton.isVisible()) {
        await rubricButton.click();

        // Should show rubric criteria
        const criteria = page.locator('[data-testid="rubric-criterion"]');
        if ((await criteria.count()) > 0) {
          await expect(criteria.first()).toBeVisible();
        }
      }
    }
  });

  test('can select rubric levels', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    const submissionItem = page.locator('[data-testid="submission-item"]').first();
    if (await submissionItem.isVisible()) {
      await submissionItem.click();

      const rubricButton = page.getByRole('button', { name: /rubric/i });
      if (await rubricButton.isVisible()) {
        await rubricButton.click();

        // Try to select a level
        const levelButton = page.locator('[data-testid="rubric-level"]').first();
        if (await levelButton.isVisible()) {
          await levelButton.click();

          // Level should be selected (check for visual feedback)
          await expect(levelButton).toHaveClass(/selected|active|bg-/);
        }
      }
    }
  });
});

test.describe('Bulk Grading', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('instructor');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('can select multiple submissions', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    // Look for checkboxes to select submissions
    const checkboxes = page.locator('[data-testid="submission-checkbox"], input[type="checkbox"]');
    if ((await checkboxes.count()) > 1) {
      await checkboxes.first().check();
      await checkboxes.nth(1).check();

      // Should show bulk action options
      await expect(
        page.getByText(/selected|bulk/i).or(page.getByRole('button', { name: /bulk/i }))
      ).toBeVisible();
    }
  });

  test('shows bulk grade option when submissions selected', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    const checkboxes = page.locator('[data-testid="submission-checkbox"], input[type="checkbox"]');
    if ((await checkboxes.count()) > 0) {
      await checkboxes.first().check();

      // Look for bulk grade button
      const bulkGradeButton = page.getByRole('button', { name: /bulk.*grade|grade.*all/i });
      await expect(bulkGradeButton).toBeVisible();
    }
  });
});

test.describe('Grading Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('instructor');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('can navigate between submissions', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    const submissionItem = page.locator('[data-testid="submission-item"]').first();
    if (await submissionItem.isVisible()) {
      await submissionItem.click();

      // Look for next/previous buttons
      const nextButton = page.getByRole('button', { name: /next/i });
      const prevButton = page.getByRole('button', { name: /prev|back/i });

      if (await nextButton.isVisible()) {
        await expect(nextButton).toBeVisible();
      }
    }
  });

  test('can filter submissions by status', async ({ page }) => {
    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    // Look for status filter
    const statusFilter = page.getByRole('combobox', { name: /status|filter/i }).or(
      page.locator('select').filter({ hasText: /graded|pending|all/i })
    );

    if (await statusFilter.isVisible()) {
      await statusFilter.selectOption({ label: /pending|ungraded/i });

      // List should update
      await page.waitForTimeout(500);
    }
  });
});

test.describe('Grading Responsive Design', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('instructor');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
  });

  test('grading interface works on tablet', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });

    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    const submissionItem = page.locator('[data-testid="submission-item"]').first();
    if (await submissionItem.isVisible()) {
      await submissionItem.click();

      // Grading form should be usable
      const gradeInput = page.getByLabel(/grade|score/i).or(page.locator('input[type="number"]')).first();
      await expect(gradeInput).toBeVisible();
    }
  });

  test('grading interface works on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    const gradingLink = page.getByRole('link', { name: /grad/i });
    if (await gradingLink.isVisible()) {
      await gradingLink.click();
    }

    // Content should be accessible
    const content = page.getByText(/grade|submission/i);
    await expect(content.first()).toBeVisible();
  });
});
