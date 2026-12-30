const { _electron } = require('playwright-core')
const { mkdtemp, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const assert = require('node:assert/strict')

async function run() {
  const folder = await mkdtemp(join(tmpdir(), 'velora-ui-'))
  async function session(task) {
    const instance = await _electron.launch({
      executablePath: require('electron'),
      args: [join(__dirname, '..'), '--user-data-dir=' + folder, '--velora-test-hidden'],
      timeout: 15000,
    })
    try {
      const page = await instance.firstWindow({ timeout: 10000 })
      page.setDefaultTimeout(6000)
      assert.equal(await instance.evaluate(({ app }) => app.getPath('userData')), folder)
      await instance.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].webContents.setBackgroundThrottling(false),
      )
      await page.locator('.workspace').waitFor({ state: 'attached' })
      const click = (name) =>
        page
          .getByRole('button', { name, exact: true })
          .last()
          .evaluate((el) => el.click())
      await task(page, click)
    } finally {
      await instance.close()
    }
  }
  try {
    await session(async (page, click) => {
      const closed = () => page.locator('dialog').waitFor({ state: 'detached' })
      const openAccount = async () => {
        await click('Добавить аккаунт')
        await page.locator('#label').waitFor()
      }
      await click('Новая категория')
      await page.locator('#category-name').fill('Учёба')
      await click('Создать категорию')
      await closed()
      await click('Новый сервис')
      await page.locator('#name').fill('Example')
      await click('Новая категория')
      await page.locator('#category-name').fill(' учёба ')
      await click('Создать категорию')
      await page.getByRole('alert').waitFor()
      await page.locator('#category-name').fill('Мои проекты')
      await click('Создать категорию')
      assert.equal(await page.locator('#category').inputValue(), 'Мои проекты')
      assert.equal(await page.locator('#name').inputValue(), 'Example')
      await click('Создать сервис')
      await closed()
      const fields = {
        label: 'Основа',
        email: 'test@example.org',
        password: 'Sample!123',
        notes: 'Строка 1\nСтрока 2',
      }
      await openAccount()
      for (const [id, value] of Object.entries(fields)) await page.locator('#' + id).fill(value)
      await page.mouse.click(32, 140)
      await closed()
      assert.equal(await page.locator('article').count(), 0)
      await click('Новый сервис')
      await page.locator('#name').fill('Second')
      await page.locator('#category').selectOption({ label: 'Учёба' })
      await click('Создать сервис')
      await closed()
      await openAccount()
      for (const id of Object.keys(fields)) assert.equal(await page.locator('#' + id).inputValue(), '')
      await page.locator('#label').fill('Другой черновик')
      await page.keyboard.press('Escape')
      await closed()
      await page.getByLabel('Фильтр по категории').selectOption({ label: 'Мои проекты' })
      assert.equal(await page.locator('.service-list button').count(), 1)
      await openAccount()
      for (const [id, value] of Object.entries(fields))
        assert.equal(await page.locator('#' + id).inputValue(), value)
      assert.equal(await page.locator('#password').getAttribute('type'), 'password')
      await click('Сбросить')
      await closed()
      await openAccount()
      assert.equal(await page.locator('#password').inputValue(), '')
      await click('Отмена')
      await closed()
      for (const label of ['Первый', 'Второй']) {
        await openAccount()
        assert.equal(await page.locator('#password').inputValue(), '')
        await page.locator('#label').fill(label)
        await page.locator('#email').fill('name@example.org')
        await click('Генератор паролей')
        await click('Использовать пароль')
        await page.mouse.click(32, 140)
        await closed()
        await openAccount()
        assert.equal((await page.locator('#password').inputValue()).length, 20)
        await click('Добавить аккаунт')
        await closed()
      }
    })
    await session(async (page, click) => {
      assert.equal(await page.locator('article').count(), 2)
      assert.equal(await page.locator('.meta .truncate').textContent(), 'Мои проекты')
      await page.keyboard.press('Control+k')
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Поиск')
      await page.locator('.searchbox input').fill('второй')
      assert.equal(await page.locator('article').count(), 1)
      await click('Показать пароль')
      assert.equal((await page.locator('.plain').textContent()).length, 20)
      await click('Добавить аккаунт')
      await page.locator('#email').fill('draft@example.org')
      await page.keyboard.press('Escape')
      await page.locator('dialog').waitFor({ state: 'detached' })
      await page.keyboard.press('Control+l')
      await page.locator('.lock-screen').waitFor({ state: 'attached' })
      assert.equal(await page.locator('article').count(), 0)
      await click('Открыть хранилище')
      await page.locator('.cards').waitFor({ state: 'attached' })
      assert.equal(await page.locator('article').count(), 2)
      await click('Добавить аккаунт')
      assert.equal(await page.locator('#email').inputValue(), '')
    })
    console.log(
      'Windows auto-open, categories, per-service drafts, account grouping, restart, search, reveal and lock: OK',
    )
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 3 })
  }
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
