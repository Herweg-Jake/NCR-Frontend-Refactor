import { test as base, expect, Page } from '@playwright/test';
import path from 'path';

// Storage state paths for different user roles
const studentAuthFile = path.join(__dirname, '../.playwright/.auth/user.json');
const instructorAuthFile = path.join(__dirname, '../.playwright/.auth/instructor.json');
const adminAuthFile = path.join(__dirname, '../.playwright/.auth/admin.json');

/**
 * Custom test fixtures for NCR E2E tests
 */

// Page object models
export class LoginPage {
  constructor(private page: Page) {}

  async goto() {
    await this.page.goto('/login');
  }

  async login(username: string, password: string) {
    await this.page.getByLabel(/username/i).fill(username);
    await this.page.getByLabel(/password/i).fill(password);
    await this.page.getByRole('button', { name: /login/i }).click();
  }

  async expectLoginForm() {
    await expect(this.page.getByText('Nevada Cyber Range')).toBeVisible();
    await expect(this.page.getByLabel(/username/i)).toBeVisible();
    await expect(this.page.getByLabel(/password/i)).toBeVisible();
  }

  async expectErrorMessage(message: string | RegExp) {
    await expect(this.page.getByText(message)).toBeVisible();
  }
}

export class DashboardPage {
  constructor(private page: Page) {}

  async goto() {
    await this.page.goto('/dashboard');
  }

  async expectLoaded() {
    await expect(this.page.getByRole('heading', { level: 1 })).toBeVisible();
  }

  async navigateToVMs() {
    await this.page.getByRole('link', { name: /virtual machines|vms/i }).click();
  }

  async navigateToAssignments() {
    await this.page.getByRole('link', { name: /assignments/i }).click();
  }

  async logout() {
    // Look for logout button in header or dropdown
    const logoutButton = this.page.getByRole('button', { name: /logout|sign out/i });
    if (await logoutButton.isVisible()) {
      await logoutButton.click();
    } else {
      // Try user menu dropdown first
      const userMenu = this.page.getByRole('button', { name: /user|profile|account/i });
      if (await userMenu.isVisible()) {
        await userMenu.click();
        await this.page.getByRole('menuitem', { name: /logout|sign out/i }).click();
      }
    }
  }
}

export class VMPage {
  constructor(private page: Page) {}

  async goto() {
    await this.page.goto('/vms');
  }

  async expectVMList() {
    // Either VMs are shown or empty state
    const vmCards = this.page.locator('[data-testid="vm-card"]');
    const emptyState = this.page.getByText(/no virtual machines/i);

    await expect(vmCards.or(emptyState).first()).toBeVisible();
  }

  async selectVM(vmName: string) {
    await this.page.getByText(vmName).click();
  }

  async startVM(vmName: string) {
    const vmCard = this.page.locator('[data-testid="vm-card"]').filter({ hasText: vmName });
    await vmCard.getByRole('button', { name: /start/i }).click();
  }

  async stopVM(vmName: string) {
    const vmCard = this.page.locator('[data-testid="vm-card"]').filter({ hasText: vmName });
    await vmCard.getByRole('button', { name: /stop/i }).click();
  }

  async openConsole(vmName: string) {
    const vmCard = this.page.locator('[data-testid="vm-card"]').filter({ hasText: vmName });
    await vmCard.getByRole('button', { name: /console/i }).click();
  }
}

export class AssignmentPage {
  constructor(private page: Page) {}

  async goto() {
    await this.page.goto('/assignments');
  }

  async expectAssignmentList() {
    const assignments = this.page.locator('[data-testid="assignment-card"]');
    const emptyState = this.page.getByText(/no assignments/i);

    await expect(assignments.or(emptyState).first()).toBeVisible();
  }

  async openAssignment(title: string) {
    await this.page.getByText(title).click();
  }

  async submitTextResponse(content: string) {
    await this.page.getByPlaceholder(/enter your submission/i).fill(content);
    await this.page.getByRole('button', { name: /submit/i }).click();
  }
}

// Extended test fixture with page objects
type TestFixtures = {
  loginPage: LoginPage;
  dashboardPage: DashboardPage;
  vmPage: VMPage;
  assignmentPage: AssignmentPage;
};

export const test = base.extend<TestFixtures>({
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  dashboardPage: async ({ page }, use) => {
    await use(new DashboardPage(page));
  },
  vmPage: async ({ page }, use) => {
    await use(new VMPage(page));
  },
  assignmentPage: async ({ page }, use) => {
    await use(new AssignmentPage(page));
  },
});

// Re-export expect for convenience
export { expect };

// Helper functions
export async function waitForNetworkIdle(page: Page, timeout = 5000) {
  await page.waitForLoadState('networkidle', { timeout });
}

export async function takeScreenshot(page: Page, name: string) {
  await page.screenshot({ path: `./e2e/screenshots/${name}.png`, fullPage: true });
}
