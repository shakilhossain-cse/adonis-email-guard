import app from '@adonisjs/core/services/app'
import type { EmailGuard } from '../src/email_guard.js'

let emailGuard: EmailGuard

await app.booted(async () => {
  emailGuard = await app.container.make('emailGuard')
})

export { emailGuard as default }
