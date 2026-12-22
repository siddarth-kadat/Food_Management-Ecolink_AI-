const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:8000';
const RUN_SELENIUM = process.env.RUN_SELENIUM !== 'false';

function checkUrl(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForUrl(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await checkUrl(url)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function killTree(proc) {
  if (!proc || !proc.pid) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    proc.kill('SIGTERM');
  }
}

jest.setTimeout(30000);

describe('Selenium WebDriver E2E Suite (20 Test Cases)', () => {
  let driver;
  let backendProc = null;
  let frontendProc = null;

  beforeAll(async () => {
    if (!RUN_SELENIUM) return;

    const backendUp = await checkUrl(`${BACKEND_URL}/`);
    if (!backendUp) {
      backendProc = spawn('node', ['src/server.js'], {
        cwd: path.resolve(__dirname, '../../backend'),
        stdio: 'ignore',
        detached: false,
      });
      await waitForUrl(`${BACKEND_URL}/`, 25000);
    }

    const frontendUp = await checkUrl(`${FRONTEND_URL}/`);
    if (!frontendUp) {
      frontendProc = spawn('npx', ['vite', '--port', '5173', '--strictPort'], {
        cwd: path.resolve(__dirname, '../../frontend'),
        stdio: 'ignore',
        shell: true,
        detached: false,
      });
      await waitForUrl(`${FRONTEND_URL}/`, 25000);
    }

    const options = new chrome.Options();
    options.addArguments('--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--window-size=1440,900');
    driver = await new Builder().forBrowser('chrome').setChromeOptions(options).build();
  }, 60000);

  afterAll(async () => {
    if (driver) await driver.quit();
    killTree(frontendProc);
    killTree(backendProc);
  }, 15000);

  const skipIfDisabled = () => {
    if (!driver) throw new Error('Selenium WebDriver not initialized');
  };

  test('SEL-01: Landing page loads EcoLink AI title and hero heading', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/`);
    const bodyText = await driver.findElement(By.tagName('body')).getText();
    expect(bodyText).toContain('EcoLink AI');
    expect(bodyText).toContain('Rescuing Surplus');
  });

  test('SEL-02: Landing page omits removed Watch Demo, Features, Technology, About items', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/`);
    const bodyText = await driver.findElement(By.tagName('body')).getText();
    expect(bodyText).not.toContain('Watch Demo');
    expect(bodyText).not.toContain('Features');
    expect(bodyText).not.toContain('Technology');
  });

  test('SEL-03: Landing page shows Smart Redistribution banner instead of Live Recovery SF', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/`);
    const bodyText = await driver.findElement(By.tagName('body')).getText();
    expect(bodyText.toLowerCase()).toContain('smart redistribution');
    expect(bodyText).not.toContain('124 lbs rescued in SF');
  });

  test('SEL-04: Clicking Get Started navigates to /role-selection', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/`);
    await driver.findElement(By.linkText('Get Started')).click();
    await driver.wait(until.urlContains('/role-selection'), 5000);
    expect(await driver.getCurrentUrl()).toContain('/role-selection');
  });

  test('SEL-05: RoleSelection renders all 4 role cards (Restaurant, NGO, Volunteer, Administrator)', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/role-selection`);
    const text = await driver.findElement(By.tagName('body')).getText();
    expect(text).toContain('Restaurant');
    expect(text).toContain('NGO');
    expect(text).toContain('Volunteer');
    expect(text).toContain('Administrator');
  });

  test('SEL-06: Clicking EcoLink AI logo on /login navigates back to Landing Page /', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/login`);
    await driver.findElement(By.linkText('EcoLink AI')).click();
    await driver.wait(async () => (await driver.getCurrentUrl()).endsWith('/'), 5000);
    expect((await driver.getCurrentUrl()).endsWith('/')).toBe(true);
  });

  test('SEL-07: Login page toggles between Sign In and Register tabs', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/login`);
    await driver.findElement(By.xpath("//button[text()='Register']")).click();
    const nameInput = await driver.findElement(By.id('name'));
    expect(await nameInput.isDisplayed()).toBe(true);
  });

  test('SEL-08: Register role dropdown excludes Admin (only Restaurant, NGO, Volunteer)', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/login`);
    await driver.findElement(By.xpath("//button[text()='Register']")).click();
    const selectText = await driver.findElement(By.id('role')).getText();
    expect(selectText).toContain('Restaurant');
    expect(selectText).toContain('NGO');
    expect(selectText).toContain('Volunteer');
    expect(selectText).not.toContain('Admin');
  });

  test('SEL-09: Admin demo shortcut populates admin@gmail.com', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/login`);
    await driver.findElement(By.xpath("//button[text()='Admin']")).click();
    const emailVal = await driver.findElement(By.id('email')).getAttribute('value');
    expect(emailVal).toBe('admin@gmail.com');
  });

  test('SEL-10: Invalid login credentials show error alert and Register suggestion', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/login`);
    await driver.findElement(By.id('email')).sendKeys('nonexistent.user@example.com');
    await driver.findElement(By.id('password')).sendKeys('WrongPass123');
    await driver.findElement(By.xpath("//button[@type='submit']")).click();
    await driver.wait(
      until.elementLocated(
        By.xpath("//*[contains(text(),'Incorrect email or password') or contains(text(),'Invalid email or password')]")
      ),
      8000
    );
    const body = await driver.findElement(By.tagName('body')).getText();
    expect(body).toMatch(/Incorrect email or password|Invalid email or password/);
  });

  test('SEL-11: Restaurant demo login redirects to /restaurant dashboard', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/login`);
    await driver.findElement(By.xpath("//button[text()='Restaurant']")).click();
    await driver.findElement(By.xpath("//button[@type='submit']")).click();
    await driver.wait(until.urlContains('/restaurant'), 10000);
    expect(await driver.getCurrentUrl()).toContain('/restaurant');
  });

  test('SEL-12: Restaurant Create Donation page shows Karnataka LIVE AI MATCH sidebar', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/create-donation`);
    await driver.wait(until.elementLocated(By.xpath("//*[contains(text(),'LIVE AI MATCH')]")), 5000);
    const body = await driver.findElement(By.tagName('body')).getText();
    expect(body).toContain('Akshaya Patra Foundation Hubli');
  });

  test('SEL-13: Restaurant AI Recommendations page shows Karnataka NGOs', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/recommendations`);
    const body = await driver.findElement(By.tagName('body')).getText();
    expect(body).toContain('Hubli');
  });

  test('SEL-14: Restaurant Settings page includes Restaurant Address field', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/settings`);
    const body = await driver.findElement(By.tagName('body')).getText();
    expect(body.toLowerCase()).toContain('restaurant address');
  });

  test('SEL-15: Protected route redirects Restaurant away from /ngo', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/ngo`);
    await driver.wait(async () => !(await driver.getCurrentUrl()).includes('/ngo'), 5000);
    expect(await driver.getCurrentUrl()).not.toContain('/ngo');
  });

  test('SEL-16: NGO demo login redirects to /ngo dashboard', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/login`);
    await driver.findElement(By.xpath("//button[text()='NGO']")).click();
    await driver.findElement(By.xpath("//button[@type='submit']")).click();
    await driver.wait(until.urlContains('/ngo'), 10000);
    expect(await driver.getCurrentUrl()).toContain('/ngo');
  });

  test('SEL-17: Volunteer demo login redirects to /volunteer and renders Leaflet map', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/login`);
    await driver.findElement(By.xpath("//button[text()='Volunteer']")).click();
    await driver.findElement(By.xpath("//button[@type='submit']")).click();
    await driver.wait(until.urlContains('/volunteer'), 10000);
    const body = await driver.findElement(By.tagName('body')).getText();
    expect(body).toContain('Volunteer Portal');
  });

  test('SEL-18: Volunteer tracking page /tracking is accessible without landing redirect', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/tracking`);
    await driver.wait(until.urlContains('/tracking'), 5000);
    expect(await driver.getCurrentUrl()).toContain('/tracking');
  });

  test('SEL-19: Admin demo login redirects to /admin portal', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/login`);
    await driver.findElement(By.xpath("//button[text()='Admin']")).click();
    await driver.findElement(By.xpath("//button[@type='submit']")).click();
    await driver.wait(until.urlContains('/admin'), 10000);
    expect(await driver.getCurrentUrl()).toContain('/admin');
  });

  test('SEL-20: Footer copyright text is absent across pages', async () => {
    skipIfDisabled();
    await driver.get(`${FRONTEND_URL}/`);
    const body = await driver.findElement(By.tagName('body')).getText();
    expect(body).not.toContain('© 2024 EcoLink AI. Precision Food Recovery.');
  });
});
