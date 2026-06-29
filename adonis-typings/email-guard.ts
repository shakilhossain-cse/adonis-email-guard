declare module '@ioc:Adonis/Addons/EmailGuard' {
  export type SuppressionReason =
    | 'bounce'
    | 'complaint'
    | 'manual'
    | 'invalid-syntax'
    | 'no-mx'
    | 'smtp-failed'
    | 'disposable'
    | 'spam-trap'
    | 'unsubscribe'
    | (string & {});

  export type SuppressionSource = 'manual' | 'validator' | 'webhook' | (string & {});

  export type ValidateEmailOptions = {
    /** Run SMTP RCPT-TO probe against MX. Many networks block outbound port 25. */
    checkSmtp?: boolean;
    fromAddress?: string;
    smtpTimeoutMs?: number;
    /** Skip the suppression-list lookup during `check`. */
    skipSuppressionCheck?: boolean;
  };

  export type EmailValidationResult = {
    valid: boolean;
    email: string;
    reason?: string;
    checks: {
      syntax: boolean;
      mx: boolean;
      smtp: boolean | null;
      disposable: boolean;
      spamTrap: boolean;
    };
    suggestion?: string;
    mxHost?: string;
  };

  export type SuppressionRow = {
    id: number;
    email: string;
    reason: SuppressionReason | null;
    source: SuppressionSource | null;
    metadata: Record<string, unknown> | null;
    created_at: Date;
    updated_at: Date;
  };

  export type SuppressionListFilters = {
    reason?: SuppressionReason;
    source?: SuppressionSource;
    search?: string;
    limit?: number;
    offset?: number;
  };

  export type EmailGuardConfig = {
    tableName?: string;
    /** Run `CREATE TABLE IF NOT EXISTS` for the suppression table on app boot. Default true. */
    autoCreateTable?: boolean;
    /** Named Lucid connection. Defaults to the default Database connection. */
    connection?: string;
    validator?: {
      checkSmtp?: boolean;
      fromAddress?: string;
      smtpTimeoutMs?: number;
    };
    /** Extra disposable / spam-trap domains to merge with the built-in lists. */
    extraDisposableDomains?: string[];
    extraSpamTrapDomains?: string[];
  };

  export interface EmailGuardContract {
    validate(email: string, options?: ValidateEmailOptions): Promise<EmailValidationResult>;
    isSuppressed(email: string): Promise<boolean>;
    suppress(
      email: string,
      reason?: SuppressionReason,
      source?: SuppressionSource,
      metadata?: Record<string, unknown>
    ): Promise<SuppressionRow>;
    unsuppress(email: string): Promise<boolean>;
    find(email: string): Promise<SuppressionRow | null>;
    list(filters?: SuppressionListFilters): Promise<SuppressionRow[]>;
    count(filters?: Omit<SuppressionListFilters, 'limit' | 'offset'>): Promise<number>;
    /** Validates and, on failure, optionally records a suppression. Combines validate + isSuppressed. */
    check(
      email: string,
      options?: ValidateEmailOptions & {recordFailures?: boolean}
    ): Promise<EmailValidationResult & {suppressed: boolean}>;
    /** Ensure the suppression table exists (idempotent). Called automatically on boot when autoCreateTable=true. */
    ensureTable(): Promise<void>;
  }

  const EmailGuard: EmailGuardContract;
  export default EmailGuard;
}
