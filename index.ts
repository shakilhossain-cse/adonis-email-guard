export { configure } from './configure.js'
export { stubsRoot } from './stubs/main.js'
export { defineConfig } from './src/define_config.js'
export { EmailGuard } from './src/email_guard.js'
export { EmailValidator } from './src/validator.js'
export { SuppressionService } from './src/suppression.js'
export type {
  EmailGuardConfig,
  EmailGuardService,
  EmailValidationResult,
  SuppressionReason,
  SuppressionRow,
  SuppressionSource,
  ValidateEmailOptions,
} from './src/types.js'
