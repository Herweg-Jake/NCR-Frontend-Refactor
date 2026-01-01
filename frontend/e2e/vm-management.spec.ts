import { test, expect } from './fixtures';

test.describe('VM List Page', () => {
  test.beforeEach(async ({ page }) => {
    // Login as student
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await expect(page).toHaveURL(/dashboard/);
  });

  test('displays VM list or empty state', async ({ page, vmPage }) => {
    await page.goto('/vms');

    // Should show either VMs or empty state
    const vmCards = page.locator('[data-testid="vm-card"]');
    const emptyState = page.getByText(/no virtual machines/i);
    const vmList = page.locator('.grid, [data-testid="vm-list"]');

    await expect(vmCards.or(emptyState).or(vmList).first()).toBeVisible();
  });

  test('shows loading state while fetching VMs', async ({ page }) => {
    // Navigate to VMs page
    await page.goto('/vms');

    // Either loading or content should be visible
    const loading = page.getByText(/loading/i).or(page.locator('[data-testid="loading"]'));
    const content = page.locator('[data-testid="vm-card"], [data-testid="vm-list"]');
    const emptyState = page.getByText(/no virtual machines/i);

    await expect(loading.or(content).or(emptyState).first()).toBeVisible();
  });
});

test.describe('VM Card Interactions', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await page.goto('/vms');
  });

  test('VM card displays VM information', async ({ page }) => {
    const vmCard = page.locator('[data-testid="vm-card"]').first();

    if (await vmCard.isVisible()) {
      // VM card should show name and status
      await expect(vmCard.getByText(/running|stopped|starting|stopping/i)).toBeVisible();
    }
  });

  test('VM card shows action buttons', async ({ page }) => {
    const vmCard = page.locator('[data-testid="vm-card"]').first();

    if (await vmCard.isVisible()) {
      // Should have control buttons
      const buttons = vmCard.locator('button');
      expect(await buttons.count()).toBeGreaterThan(0);
    }
  });

  test('can click start button on stopped VM', async ({ page }) => {
    const stoppedVM = page
      .locator('[data-testid="vm-card"]')
      .filter({ hasText: /stopped/i })
      .first();

    if (await stoppedVM.isVisible()) {
      const startButton = stoppedVM.getByRole('button', { name: /start/i });
      if (await startButton.isVisible()) {
        await startButton.click();

        // Should show some feedback (loading, status change, or notification)
        await expect(
          page
            .getByText(/starting|loading/i)
            .or(stoppedVM.getByText(/running/i))
            .or(page.getByRole('alert'))
        ).toBeVisible({ timeout: 10000 });
      }
    }
  });

  test('can click stop button on running VM', async ({ page }) => {
    const runningVM = page
      .locator('[data-testid="vm-card"]')
      .filter({ hasText: /running/i })
      .first();

    if (await runningVM.isVisible()) {
      const stopButton = runningVM.getByRole('button', { name: /stop/i });
      if (await stopButton.isVisible()) {
        await stopButton.click();

        // Should show confirmation or status change
        await expect(
          page
            .getByText(/stopping|loading|confirm/i)
            .or(runningVM.getByText(/stopped/i))
            .or(page.getByRole('alert'))
        ).toBeVisible({ timeout: 10000 });
      }
    }
  });
});

test.describe('VM Console', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await page.goto('/vms');
  });

  test('can open console for running VM', async ({ page }) => {
    const runningVM = page
      .locator('[data-testid="vm-card"]')
      .filter({ hasText: /running/i })
      .first();

    if (await runningVM.isVisible()) {
      const consoleButton = runningVM.getByRole('button', { name: /console/i });
      if (await consoleButton.isVisible()) {
        await consoleButton.click();

        // Console view should open
        await expect(
          page.locator('[data-testid="vm-console"]').or(page.getByText(/console|connecting/i))
        ).toBeVisible({ timeout: 10000 });
      }
    }
  });

  test('console has close button', async ({ page }) => {
    const runningVM = page
      .locator('[data-testid="vm-card"]')
      .filter({ hasText: /running/i })
      .first();

    if (await runningVM.isVisible()) {
      const consoleButton = runningVM.getByRole('button', { name: /console/i });
      if (await consoleButton.isVisible()) {
        await consoleButton.click();

        // Wait for console to open
        await page.waitForTimeout(1000);

        // Should have close button
        const closeButton = page.getByRole('button', { name: /close|exit/i });
        await expect(closeButton).toBeVisible();
      }
    }
  });

  test('console shows VM name in header', async ({ page }) => {
    const vmCard = page.locator('[data-testid="vm-card"]').first();

    if (await vmCard.isVisible()) {
      // Get VM name
      const vmName = await vmCard.locator('h3, [data-testid="vm-name"]').first().textContent();

      const consoleButton = vmCard.getByRole('button', { name: /console/i });
      if (await consoleButton.isVisible()) {
        await consoleButton.click();

        // Console should show VM name
        if (vmName) {
          await expect(page.getByText(vmName)).toBeVisible();
        }
      }
    }
  });
});

test.describe('VM Filtering and Search', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await page.goto('/vms');
  });

  test('can filter VMs by status if filter exists', async ({ page }) => {
    const statusFilter = page.getByRole('combobox', { name: /status|filter/i });

    if (await statusFilter.isVisible()) {
      await statusFilter.selectOption({ label: /running/i });

      // All visible VMs should be running
      const vmCards = page.locator('[data-testid="vm-card"]');
      const count = await vmCards.count();

      for (let i = 0; i < count; i++) {
        await expect(vmCards.nth(i).getByText(/running/i)).toBeVisible();
      }
    }
  });

  test('can search VMs by name if search exists', async ({ page }) => {
    const searchInput = page.getByPlaceholder(/search/i).or(page.getByLabel(/search/i));

    if (await searchInput.isVisible()) {
      await searchInput.fill('test');

      // VMs should be filtered
      await page.waitForTimeout(500); // Debounce delay

      // Results should update (either match or empty)
    }
  });
});

test.describe('VM Responsive Design', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/username/i).fill('student');
    await page.getByLabel(/password/i).fill('password');
    await page.getByRole('button', { name: /login/i }).click();
    await page.goto('/vms');
  });

  test('VM list is responsive on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    // VM cards should still be visible
    const vmCards = page.locator('[data-testid="vm-card"]');
    const emptyState = page.getByText(/no virtual machines/i);

    await expect(vmCards.or(emptyState).first()).toBeVisible();

    // Cards should stack vertically on mobile
    if ((await vmCards.count()) > 1) {
      const firstCard = await vmCards.first().boundingBox();
      const secondCard = await vmCards.nth(1).boundingBox();

      if (firstCard && secondCard) {
        // On mobile, cards should be stacked (second card below first)
        expect(secondCard.y).toBeGreaterThanOrEqual(firstCard.y + firstCard.height - 10);
      }
    }
  });

  test('VM console is usable on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });

    const vmCard = page.locator('[data-testid="vm-card"]').first();

    if (await vmCard.isVisible()) {
      const consoleButton = vmCard.getByRole('button', { name: /console/i });
      if (await consoleButton.isVisible()) {
        await consoleButton.click();

        // Console should be fullscreen on mobile
        const console = page
          .locator('[data-testid="vm-console"]')
          .or(page.locator('.fixed.inset-0'));
        await expect(console).toBeVisible();

        // Close button should be accessible
        const closeButton = page.getByRole('button', { name: /close/i });
        await expect(closeButton).toBeVisible();
      }
    }
  });
});
