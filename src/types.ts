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
  | (string & {})

export type SuppressionSource = 'manual' | 'validator' | 'webhook' | (string & {})

export type ValidateEmailOptions = {
  checkSmtp?: boolean
  fromAddress?: string
  smtpTimeoutMs?: number
  skipSuppressionCheck?: boolean
}

export type EmailValidationResult = {
  valid: boolean
  email: string
  reason?: string
  checks: {
    syntax: boolean
    mx: boolean
    smtp: boolean | null
    disposable: boolean
    spamTrap: boolean
  }
  suggestion?: string
  mxHost?: string
}

export type SuppressionRow = {
  id: number
  email: string
  reason: SuppressionReason | null
  source: SuppressionSource | null
  metadata: Record<string, unknown> | null
  created_at: Date
  updated_at: Date
}

export type EmailGuardConfig = {
  tableName?: string
  autoCreateTable?: boolean
  connection?: string
  validator?: {
    checkSmtp?: boolean
    fromAddress?: string
    smtpTimeoutMs?: number
  }
  extraDisposableDomains?: string[]
  extraSpamTrapDomains?: string[]
}

export interface EmailGuardService {
  validate(email: string, options?: ValidateEmailOptions): Promise<EmailValidationResult>
  isSuppressed(email: string): Promise<boolean>
  suppress(
    email: string,
    reason?: SuppressionReason,
    source?: SuppressionSource,
    metadata?: Record<string, unknown>
  ): Promise<SuppressionRow>
  unsuppress(email: string): Promise<boolean>
  find(email: string): Promise<SuppressionRow | null>
  check(
    email: string,
    options?: ValidateEmailOptions & { recordFailures?: boolean }
  ): Promise<EmailValidationResult & { suppressed: boolean }>
  ensureTable(): Promise<void>
}
