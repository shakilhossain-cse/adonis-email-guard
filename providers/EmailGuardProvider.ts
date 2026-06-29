import type {ApplicationContract} from '@ioc:Adonis/Core/Application';

export default class EmailGuardProvider {
  public static needsApplication = true;

  constructor(protected app: ApplicationContract) {}

  public register(): void {
    this.app.container.singleton('Adonis/Addons/EmailGuard', () => {
      const config = this.app.config.get('email-guard', {});
      const db = this.app.container.use('Adonis/Lucid/Database');
      const logger = this.app.container.use('Adonis/Core/Logger');

      const {EmailGuard} = require('../src/EmailGuard');
      return new EmailGuard(config, db, logger);
    });
  }

  public async boot(): Promise<void> {
    const config = this.app.config.get('email-guard', {});
    if (config.autoCreateTable === false) return;

    const guard = this.app.container.use('Adonis/Addons/EmailGuard');
    const logger = this.app.container.use('Adonis/Core/Logger');

    try {
      await guard.ensureTable();
    } catch (err) {
      logger.error(
        {err},
        'adonis-email-guard: failed to ensure suppression table exists. Disable autoCreateTable or create the table manually.'
      );
    }
  }
}
