import type { ApplicationService } from '@adonisjs/core/types'

import { EmailGuard } from '../src/email_guard.js'
import type { EmailGuardConfig } from '../src/types.js'

declare module '@adonisjs/core/types' {
  export interface ContainerBindings {
    emailGuard: EmailGuard
  }
}

export default class EmailGuardProvider {
  constructor(protected app: ApplicationService) {}

  register(): void {
    this.app.container.singleton('emailGuard', async (resolver) => {
      const config = this.app.config.get<EmailGuardConfig>('email_guard', {})
      const db = await resolver.make('lucid.db')
      const logger = await resolver.make('logger')
      return new EmailGuard(config, db, logger)
    })
  }

  async boot(): Promise<void> {
    const config = this.app.config.get<EmailGuardConfig>('email_guard', {})
    if (config.autoCreateTable === false) return

    const guard = await this.app.container.make('emailGuard')
    const logger = await this.app.container.make('logger')

    try {
      await guard.ensureTable()
    } catch (err) {
      logger.error(
        { err },
        'adonis-email-guard: failed to ensure suppression table exists. Disable autoCreateTable or create the table manually.'
      )
    }
  }
}
