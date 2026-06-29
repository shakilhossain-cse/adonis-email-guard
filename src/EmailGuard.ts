import type {DatabaseContract} from '@ioc:Adonis/Lucid/Database';
import type {LoggerContract} from '@ioc:Adonis/Core/Logger';
import type {
  EmailGuardConfig,
  EmailGuardContract,
  EmailValidationResult,
  SuppressionListFilters,
  SuppressionReason,
  SuppressionRow,
  SuppressionSource,
  ValidateEmailOptions,
} from '@ioc:Adonis/Addons/EmailGuard';

import {EmailValidator} from './Validator';
import {SuppressionService} from './Suppression';

export class EmailGuard implements EmailGuardContract {
  private readonly validator: EmailValidator;
  private readonly suppression: SuppressionService;

  constructor(
    config: EmailGuardConfig,
    db: DatabaseContract,
    private readonly logger?: LoggerContract
  ) {
    this.validator = new EmailValidator({
      checkSmtp: config.validator?.checkSmtp,
      fromAddress: config.validator?.fromAddress,
      smtpTimeoutMs: config.validator?.smtpTimeoutMs,
      extraDisposableDomains: config.extraDisposableDomains,
      extraSpamTrapDomains: config.extraSpamTrapDomains,
    });

    this.suppression = new SuppressionService(db, {
      tableName: config.tableName ?? 'email_suppressions',
      connection: config.connection,
    });
  }

  public validate(
    email: string,
    options: ValidateEmailOptions = {}
  ): Promise<EmailValidationResult> {
    return this.validator.validate(email, options);
  }

  public isSuppressed(email: string): Promise<boolean> {
    return this.suppression.isSuppressed(email);
  }

  public find(email: string): Promise<SuppressionRow | null> {
    return this.suppression.find(email);
  }

  public suppress(
    email: string,
    reason: SuppressionReason = 'manual',
    source: SuppressionSource = 'manual',
    metadata?: Record<string, unknown>
  ): Promise<SuppressionRow> {
    return this.suppression.suppress(email, reason, source, metadata ?? null);
  }

  public unsuppress(email: string): Promise<boolean> {
    return this.suppression.unsuppress(email);
  }

  public list(filters?: SuppressionListFilters): Promise<SuppressionRow[]> {
    return this.suppression.list(filters);
  }

  public count(
    filters?: Omit<SuppressionListFilters, 'limit' | 'offset'>
  ): Promise<number> {
    return this.suppression.count(filters);
  }

  public ensureTable(): Promise<void> {
    return this.suppression.ensureTable();
  }

  public async check(
    email: string,
    options: ValidateEmailOptions & {recordFailures?: boolean} = {}
  ): Promise<EmailValidationResult & {suppressed: boolean}> {
    let suppressed = false;
    if (!options.skipSuppressionCheck) {
      suppressed = await this.suppression.isSuppressed(email);
    }

    const validation = await this.validator.validate(email, options);

    if (options.recordFailures && !validation.valid && !suppressed) {
      const reason = mapReason(validation);
      try {
        await this.suppression.suppress(email, reason, 'validator', {
          checks: validation.checks,
          reasonText: validation.reason,
        });
        suppressed = true;
      } catch (err) {
        this.logger?.warn(
          {err, email},
          'adonis-email-guard: failed to record validation failure to suppression list'
        );
      }
    }

    return {...validation, suppressed};
  }
}

function mapReason(validation: EmailValidationResult): SuppressionReason {
  if (!validation.checks.syntax) return 'invalid-syntax';
  if (validation.checks.disposable) return 'disposable';
  if (validation.checks.spamTrap) return 'spam-trap';
  if (!validation.checks.mx) return 'no-mx';
  if (validation.checks.smtp === false) return 'smtp-failed';
  return 'invalid-syntax';
}
